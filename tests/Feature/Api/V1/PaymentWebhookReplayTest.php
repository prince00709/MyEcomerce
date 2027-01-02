<?php

namespace Tests\Feature\Api\V1;

use App\Models\BusinessSetting;
use App\Models\CombinedOrder;
use App\Models\Currency;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\PaymentWebhookEvent;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class PaymentWebhookReplayTest extends TestCase
{
    use DatabaseTransactions;

    private function fakeHttp(array $stubs): void
    {
        Http::swap(new HttpFactory());
        Http::fake($stubs);
    }

    private function setSetting(string $type, string $value): void
    {
        BusinessSetting::updateOrCreate(['type' => $type], ['value' => $value]);
    }

    private function createOrderForGateway(
        string $gateway,
        float $grandTotal = 1000.00,
        ?string $initiatedTransactionId = null,
        ?float $expectedAmount = null,
        ?string $expectedCurrency = null
    ): array {
        $customer = new User();
        $customer->name = 'Buyer ' . Str::random(5);
        $customer->email = 'buyer_' . Str::lower(Str::random(8)) . '@example.test';
        $customer->password = Hash::make('Secret123!');
        $customer->user_type = 'customer';
        $customer->email_verified_at = now();
        $customer->banned = 0;
        $customer->balance = 0;
        $customer->save();

        $combined = new CombinedOrder();
        $combined->user_id = $customer->id;
        $combined->shipping_address = json_encode(['name' => $customer->name]);
        $combined->grand_total = $grandTotal;
        $combined->save();

        $order = new Order();
        $order->combined_order_id = $combined->id;
        $order->user_id = $customer->id;
        $order->seller_id = $customer->id;
        $order->code = 'ORD-' . strtoupper(Str::random(8));
        $order->date = time();
        $order->payment_type = $gateway;
        $order->payment_status = 'unpaid';
        $order->delivery_status = 'pending';
        $order->grand_total = $grandTotal;
        if ($initiatedTransactionId !== null) {
            $order->payment_details = json_encode([
                'initiation' => [
                    'gateway' => $gateway,
                    'transaction_id' => $initiatedTransactionId,
                    'expected_amount' => $expectedAmount ?? $grandTotal,
                    'expected_currency' => $expectedCurrency ?? 'BDT',
                    'initiated_at' => now()->toIso8601String(),
                ],
            ]);
        }
        $order->save();

        return [$combined->fresh(), $order->fresh(), $customer->fresh()];
    }

    private function signSslcommerzPayload(array $fields, string $storePasswd): array
    {
        $verifyKeys = array_keys($fields);
        $fields['verify_key'] = implode(',', $verifyKeys);

        $toSign = ['store_passwd' => md5($storePasswd)];
        foreach ($verifyKeys as $k) {
            $toSign[$k] = (string) $fields[$k];
        }
        ksort($toSign);

        $hashStr = '';
        foreach ($toSign as $k => $v) {
            $hashStr .= $k . '=' . $v . '&';
        }
        $fields['verify_sign'] = md5($hashStr);

        return $fields;
    }

    private function stripeSignatureHeader(string $rawBody, string $secret, ?int $timestamp = null): string
    {
        $t = $timestamp ?? time();
        $sig = hash_hmac('sha256', $t . '.' . $rawBody, $secret);
        return "t={$t},v1={$sig}";
    }

    // ------------------------------------------------------------------
    // 1. SSLCommerz
    // ------------------------------------------------------------------

    public function test_sslcommerz_ipn_verifies_signature_amount_currency_order_and_blocks_replay(): void
    {
        $this->setSetting('SSLCOMMERZ_STORE_ID', 'test_store');
        $this->setSetting('SSLCOMMERZ_STORE_PASSWD', 'test_pass_123');
        $this->setSetting('sslcommerz_sandbox', '1');

        [$combined, $order] = $this->createOrderForGateway('sslcommerz', 1500.00, 'CO_INIT_1', 1500.00, 'BDT');
        $tranId = 'CO' . $combined->id . 'T1700000001';
        $order->payment_details = json_encode([
            'initiation' => [
                'gateway' => 'sslcommerz',
                'transaction_id' => $tranId,
                'expected_amount' => 1500.00,
                'expected_currency' => 'BDT',
            ],
        ]);
        $order->save();

        // 1. Invalid verify_sign rejected (400) and does NOT cancel the pending order
        $badPayload = [
            'val_id' => 'VAL_BAD_1',
            'tran_id' => $tranId,
            'status' => 'VALID',
            'value_b' => (string) $combined->id,
            'verify_key' => 'val_id,tran_id,status,value_b',
            'verify_sign' => md5('forged'),
        ];
        $this->postJson('/api/v1/payments/callback/sslcommerz?outcome=ipn', $badPayload)
            ->assertStatus(400)
            ->assertJsonPath('paid', false);
        $this->assertSame('unpaid', $order->fresh()->payment_status);
        $this->assertSame('pending', $order->fresh()->delivery_status);

        // 2. Wrong amount rejected
        $this->fakeHttp([
            'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php*' => Http::response([
                'status' => 'VALID',
                'val_id' => 'VAL_AMT_1',
                'tran_id' => $tranId,
                'amount' => '999.00',
                'currency_type' => 'BDT',
                'value_b' => (string) $combined->id,
            ], 200),
        ]);
        $signedWrongAmt = $this->signSslcommerzPayload([
            'val_id' => 'VAL_AMT_1',
            'tran_id' => $tranId,
            'status' => 'VALID',
            'value_b' => (string) $combined->id,
        ], 'test_pass_123');
        $this->postJson('/api/v1/payments/callback/sslcommerz?outcome=ipn', $signedWrongAmt)
            ->assertStatus(400)
            ->assertJsonPath('paid', false);
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 3. Wrong currency rejected
        $this->fakeHttp([
            'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php*' => Http::response([
                'status' => 'VALID',
                'val_id' => 'VAL_CUR_1',
                'tran_id' => $tranId,
                'amount' => '1500.00',
                'currency_type' => 'USD',
                'value_b' => (string) $combined->id,
            ], 200),
        ]);
        $signedWrongCur = $this->signSslcommerzPayload([
            'val_id' => 'VAL_CUR_1',
            'tran_id' => $tranId,
            'status' => 'VALID',
            'value_b' => (string) $combined->id,
        ], 'test_pass_123');
        $this->postJson('/api/v1/payments/callback/sslcommerz?outcome=ipn', $signedWrongCur)
            ->assertStatus(400);
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 4. Valid IPN marks order paid and creates processed webhook event
        $this->fakeHttp([
            'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php*' => Http::response([
                'status' => 'VALID',
                'val_id' => 'VAL_GOOD_100',
                'tran_id' => $tranId,
                'amount' => '1500.00',
                'currency_type' => 'BDT',
                'value_b' => (string) $combined->id,
            ], 200),
        ]);
        $signedGood = $this->signSslcommerzPayload([
            'val_id' => 'VAL_GOOD_100',
            'tran_id' => $tranId,
            'status' => 'VALID',
            'value_b' => (string) $combined->id,
        ], 'test_pass_123');
        $this->postJson('/api/v1/payments/callback/sslcommerz?outcome=ipn', $signedGood)
            ->assertOk()
            ->assertJsonPath('paid', true)
            ->assertJsonPath('duplicate', false);
        $this->assertSame('paid', $order->fresh()->payment_status);
        $this->assertDatabaseHas('payment_webhook_events', [
            'provider' => 'sslcommerz',
            'event_id' => 'val:VAL_GOOD_100',
            'combined_order_id' => $combined->id,
            'verification_status' => 'verified',
            'processing_status' => 'processed',
        ]);

        // 5. Duplicate delivery for same order is idempotent
        $this->postJson('/api/v1/payments/callback/sslcommerz?outcome=ipn', $signedGood)
            ->assertOk()
            ->assertJsonPath('paid', true)
            ->assertJsonPath('duplicate', true);
        $this->assertSame(
            1,
            PaymentWebhookEvent::where('provider', 'sslcommerz')->where('event_id', 'val:VAL_GOOD_100')->count()
        );

        // 6. Cross-order replay of VAL_GOOD_100 against another order is blocked (409)
        [$otherCombined, $otherOrder] = $this->createOrderForGateway('sslcommerz', 1500.00);
        $otherTran = 'CO' . $otherCombined->id . 'T1700000099';
        $this->fakeHttp([
            'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php*' => Http::response([
                'status' => 'VALID',
                'val_id' => 'VAL_GOOD_100',
                'tran_id' => $otherTran,
                'amount' => '1500.00',
                'currency_type' => 'BDT',
                'value_b' => (string) $otherCombined->id,
            ], 200),
        ]);
        $replayOther = $this->signSslcommerzPayload([
            'val_id' => 'VAL_GOOD_100',
            'tran_id' => $otherTran,
            'status' => 'VALID',
            'value_b' => (string) $otherCombined->id,
        ], 'test_pass_123');
        $this->postJson('/api/v1/payments/callback/sslcommerz?outcome=ipn', $replayOther)
            ->assertStatus(409)
            ->assertJsonPath('paid', false);
        $this->assertSame('unpaid', $otherOrder->fresh()->payment_status);
    }

    // ------------------------------------------------------------------
    // 2. Stripe (Webhook HMAC-SHA256 + Browser Return + Cancel DoS Protection)
    // ------------------------------------------------------------------

    public function test_stripe_webhook_verifies_hmac_timestamp_amount_currency_replay_and_cancel_protection(): void
    {
        $secret = 'whsec_test_stripe_secret_987654';
        $this->setSetting('STRIPE_SECRET', 'sk_test_dummy');
        $this->setSetting('STRIPE_WEBHOOK_SECRET', $secret);

        [$combined, $order] = $this->createOrderForGateway('stripe', 5000.00, 'cs_test_12345', 50.00, 'USD');

        $eventPayload = [
            'id' => 'evt_stripe_good_1',
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_test_12345',
                    'mode' => 'payment',
                    'payment_status' => 'paid',
                    'client_reference_id' => (string) $combined->id,
                    'currency' => 'usd',
                    'amount_total' => 5000,
                ],
            ],
        ];
        $rawGood = json_encode($eventPayload);

        // 1. Invalid Stripe-Signature rejected (400), order untouched
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => 't=' . time() . ',v1=deadbeef',
        ], $rawGood)->assertStatus(400)->assertJsonPath('paid', false);
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 2. Expired timestamp (>300s old) rejected (400) even with valid HMAC
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->stripeSignatureHeader($rawGood, $secret, time() - 600),
        ], $rawGood)->assertStatus(400)->assertJsonPath('paid', false);

        // 3. Anonymous browser ?outcome=cancel WITHOUT verified session does NOT cancel order!
        $this->get('/api/v1/payments/callback/stripe?combined_id=' . $combined->id . '&outcome=cancel')
            ->assertRedirect();
        $this->assertSame('unpaid', $order->fresh()->payment_status);
        $this->assertSame('pending', $order->fresh()->delivery_status);

        // 4. Wrong amount in signed webhook rejected (400)
        $badAmt = $eventPayload;
        $badAmt['id'] = 'evt_stripe_bad_amt';
        $badAmt['data']['object']['amount_total'] = 2500;
        $rawBadAmt = json_encode($badAmt);
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->stripeSignatureHeader($rawBadAmt, $secret),
        ], $rawBadAmt)->assertStatus(400)->assertJsonPath('paid', false);
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 5. Wrong currency in signed webhook rejected (400)
        $badCur = $eventPayload;
        $badCur['id'] = 'evt_stripe_bad_cur';
        $badCur['data']['object']['currency'] = 'eur';
        $rawBadCur = json_encode($badCur);
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->stripeSignatureHeader($rawBadCur, $secret),
        ], $rawBadCur)->assertStatus(400);
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 6. Valid signed Stripe webhook marks order paid
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->stripeSignatureHeader($rawGood, $secret),
        ], $rawGood)->assertOk()->assertJsonPath('paid', true)->assertJsonPath('duplicate', false);
        $this->assertSame('paid', $order->fresh()->payment_status);

        // 7. Replayed Stripe webhook returns idempotent duplicate
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->stripeSignatureHeader($rawGood, $secret),
        ], $rawGood)->assertOk()->assertJsonPath('paid', true)->assertJsonPath('duplicate', true);

        // 8. Verified checkout.session.expired webhook fails unpaid order cleanly
        [$expCombined, $expOrder] = $this->createOrderForGateway('stripe', 2000.00, 'cs_test_exp_1', 20.00, 'USD');
        $expPayload = json_encode([
            'id' => 'evt_stripe_exp_1',
            'type' => 'checkout.session.expired',
            'data' => [
                'object' => [
                    'id' => 'cs_test_exp_1',
                    'client_reference_id' => (string) $expCombined->id,
                    'payment_status' => 'unpaid',
                ],
            ],
        ]);
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => $this->stripeSignatureHeader($expPayload, $secret),
        ], $expPayload)->assertOk()->assertJsonPath('paid', false);
        $this->assertSame('failed', $expOrder->fresh()->payment_status);
        $this->assertSame('cancelled', $expOrder->fresh()->delivery_status);
    }

    // ------------------------------------------------------------------
    // 3. PayPal (Webhook Verification + Capture + Delayed Already-Captured Fallback)
    // ------------------------------------------------------------------

    public function test_paypal_webhook_and_delayed_capture_enforce_signature_amount_currency_and_idempotency(): void
    {
        $this->setSetting('PAYPAL_CLIENT_ID', 'pp_client');
        $this->setSetting('PAYPAL_CLIENT_SECRET', 'pp_secret');
        $this->setSetting('PAYPAL_WEBHOOK_ID', 'WH_ID_123');
        $this->setSetting('paypal_sandbox', '1');

        [$combined, $order] = $this->createOrderForGateway('paypal', 3000.00, 'PP_ORDER_1', 30.00, 'USD');

        $ppEvent = json_encode([
            'id' => 'WH-EVT-PP-1',
            'event_type' => 'PAYMENT.CAPTURE.COMPLETED',
            'resource' => [
                'id' => 'CAP_1',
                'status' => 'COMPLETED',
                'custom_id' => (string) $combined->id,
                'amount' => ['currency_code' => 'USD', 'value' => '30.00'],
            ],
        ]);

        // 1. Untrusted cert URL rejected (400) before calling PayPal
        $this->call('POST', '/api/v1/payments/webhook/paypal', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_PAYPAL_TRANSMISSION_ID' => 'tx-1',
            'HTTP_PAYPAL_TRANSMISSION_TIME' => now()->toIso8601String(),
            'HTTP_PAYPAL_CERT_URL' => 'https://evil.attacker.test/cert.pem',
            'HTTP_PAYPAL_AUTH_ALGO' => 'SHA256withRSA',
            'HTTP_PAYPAL_TRANSMISSION_SIG' => 'sig-1',
        ], $ppEvent)->assertStatus(400)->assertJsonPath('paid', false);

        // 2. PayPal verify-webhook-signature FAILURE rejected (400)
        $this->fakeHttp([
            'https://api-m.sandbox.paypal.com/v1/oauth2/token' => Http::response(['access_token' => 'pp_tok'], 200),
            'https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature' => Http::response(['verification_status' => 'FAILURE'], 200),
        ]);
        $validHeaders = [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_PAYPAL_TRANSMISSION_ID' => 'tx-1',
            'HTTP_PAYPAL_TRANSMISSION_TIME' => now()->toIso8601String(),
            'HTTP_PAYPAL_CERT_URL' => 'https://api.sandbox.paypal.com/v1/notifications/certs/CERT-1',
            'HTTP_PAYPAL_AUTH_ALGO' => 'SHA256withRSA',
            'HTTP_PAYPAL_TRANSMISSION_SIG' => 'sig-bad',
        ];
        $this->call('POST', '/api/v1/payments/webhook/paypal', [], [], [], $validHeaders, $ppEvent)
            ->assertStatus(400)->assertJsonPath('paid', false);
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 3. Valid PayPal webhook marks order paid and blocks replay
        $this->fakeHttp([
            'https://api-m.sandbox.paypal.com/v1/oauth2/token' => Http::response(['access_token' => 'pp_tok'], 200),
            'https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature' => Http::response(['verification_status' => 'SUCCESS'], 200),
        ]);
        $this->call('POST', '/api/v1/payments/webhook/paypal', [], [], [], $validHeaders, $ppEvent)
            ->assertOk()->assertJsonPath('paid', true)->assertJsonPath('duplicate', false);
        $this->assertSame('paid', $order->fresh()->payment_status);

        $this->call('POST', '/api/v1/payments/webhook/paypal', [], [], [], $validHeaders, $ppEvent)
            ->assertOk()->assertJsonPath('paid', true)->assertJsonPath('duplicate', true);

        // 4. Delayed PayPal browser return (ORDER_ALREADY_CAPTURED -> GET order fallback) succeeds cleanly
        [$delayedCombined, $delayedOrder] = $this->createOrderForGateway('paypal', 4000.00, 'PP_ORDER_DELAYED', 40.00, 'USD');
        $this->fakeHttp([
            'https://api-m.sandbox.paypal.com/v1/oauth2/token' => Http::response(['access_token' => 'pp_tok'], 200),
            'https://api-m.sandbox.paypal.com/v2/checkout/orders/PP_ORDER_DELAYED/capture' => Http::response([
                'details' => [['issue' => 'ORDER_ALREADY_CAPTURED']],
            ], 422),
            'https://api-m.sandbox.paypal.com/v2/checkout/orders/PP_ORDER_DELAYED' => Http::response([
                'id' => 'PP_ORDER_DELAYED',
                'status' => 'COMPLETED',
                'purchase_units' => [[
                    'reference_id' => (string) $delayedCombined->id,
                    'payments' => [
                        'captures' => [['amount' => ['currency_code' => 'USD', 'value' => '40.00']]],
                    ],
                ]],
            ], 200),
        ]);
        $this->get('/api/v1/payments/callback/paypal?combined_id=' . $delayedCombined->id . '&outcome=success&token=PP_ORDER_DELAYED')
            ->assertRedirect();
        $this->assertSame('paid', $delayedOrder->fresh()->payment_status);
    }

    // ------------------------------------------------------------------
    // 4. bKash (Execute + Delayed Status Query + Invoice Binding + Replay)
    // ------------------------------------------------------------------

    public function test_bkash_enforces_invoice_binding_amount_currency_delayed_query_and_idempotency(): void
    {
        $this->setSetting('BKASH_APP_KEY', 'bk_key');
        $this->setSetting('BKASH_APP_SECRET', 'bk_secret');
        $this->setSetting('BKASH_USERNAME', 'bk_user');
        $this->setSetting('BKASH_PASSWORD', 'bk_pass');
        $this->setSetting('bkash_sandbox', '1');

        [$combined, $order] = $this->createOrderForGateway('bkash', 1200.00, 'BK_PAY_1', 1200.00, 'BDT');

        // 1. Wrong merchantInvoiceNumber (cross-order substitution) rejected
        $this->fakeHttp([
            'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/token/grant' => Http::response(['id_token' => 'bk_tok'], 200),
            'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/execute' => Http::response([
                'statusCode' => '0000',
                'transactionStatus' => 'Completed',
                'paymentID' => 'BK_PAY_1',
                'trxID' => 'TRX_WRONG_ORDER',
                'amount' => '1200.00',
                'currency' => 'BDT',
                'merchantInvoiceNumber' => 'INV999999T170000',
            ], 200),
        ]);
        $this->get('/api/v1/payments/callback/bkash?combined_id=' . $combined->id . '&status=success&paymentID=BK_PAY_1')
            ->assertRedirect();
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 2. Delayed execute (statusCode 2062) falls back to checkout/payment/status and completes payment
        $this->fakeHttp([
            'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/token/grant' => Http::response(['id_token' => 'bk_tok'], 200),
            'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/execute' => Http::response([
                'statusCode' => '2062',
                'statusMessage' => 'The payment has already been completed',
            ], 200),
            'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/payment/status' => Http::response([
                'statusCode' => '0000',
                'transactionStatus' => 'Completed',
                'paymentID' => 'BK_PAY_1',
                'trxID' => 'TRX_BK_GOOD_1',
                'amount' => '1200.00',
                'currency' => 'BDT',
                'merchantInvoiceNumber' => 'INV' . $combined->id . 'T170000',
            ], 200),
        ]);
        $this->get('/api/v1/payments/callback/bkash?combined_id=' . $combined->id . '&status=success&paymentID=BK_PAY_1')
            ->assertRedirect();
        $this->assertSame('paid', $order->fresh()->payment_status);
        $this->assertDatabaseHas('payment_webhook_events', [
            'provider' => 'bkash',
            'event_id' => 'trx:TRX_BK_GOOD_1',
            'combined_order_id' => $combined->id,
            'processing_status' => 'processed',
        ]);

        // 3. Anonymous cancel with wrong paymentID does NOT cancel another unpaid order
        [$otherCombined, $otherOrder] = $this->createOrderForGateway('bkash', 900.00, 'BK_PAY_REAL', 900.00, 'BDT');
        $this->get('/api/v1/payments/callback/bkash?combined_id=' . $otherCombined->id . '&status=cancel&paymentID=FORGED')
            ->assertRedirect();
        $this->assertSame('unpaid', $otherOrder->fresh()->payment_status);
        $this->assertSame('pending', $otherOrder->fresh()->delivery_status);

        // 4. Legitimate cancel with matching initiated paymentID marks order failed/cancelled
        $this->get('/api/v1/payments/callback/bkash?combined_id=' . $otherCombined->id . '&status=cancel&paymentID=BK_PAY_REAL')
            ->assertRedirect();
        $this->assertSame('failed', $otherOrder->fresh()->payment_status);
        $this->assertSame('cancelled', $otherOrder->fresh()->delivery_status);
    }

    // ------------------------------------------------------------------
    // 5. Nagad (Merchant Identity + Order Binding + Server-Verified Failure + Late Payment)
    // ------------------------------------------------------------------

    public function test_nagad_verifies_merchant_order_amount_currency_failure_and_late_payment(): void
    {
        $this->setSetting('NAGAD_MERCHANT_ID', '683002007104225');
        $this->setSetting('nagad_sandbox', '1');

        [$combined, $order] = $this->createOrderForGateway('nagad', 2500.00);
        $nagadOrderId = 'CO' . $combined->id . 'T1700000123';
        $order->payment_details = json_encode([
            'initiation' => [
                'gateway' => 'nagad',
                'transaction_id' => $nagadOrderId,
                'expected_amount' => 2500.00,
                'expected_currency' => 'BDT',
            ],
        ]);
        $order->save();

        // 1. Wrong merchantId rejected
        $this->fakeHttp([
            'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs/verify/payment/*' => Http::response([
                'merchantId' => '999999999999999',
                'orderId' => $nagadOrderId,
                'paymentRefId' => 'NAGAD_REF_BAD',
                'amount' => '2500.00',
                'currencyCode' => '050',
                'status' => 'Success',
            ], 200),
        ]);
        $this->get('/api/v1/payments/callback/nagad?combined_id=' . $combined->id . '&status=Success&payment_ref_id=NAGAD_REF_BAD')
            ->assertRedirect();
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        // 2. Wrong order payment_type (e.g., COD order targeted by Nagad callback) rejected
        [$codCombined, $codOrder] = $this->createOrderForGateway('cash_on_delivery', 2500.00);
        $this->fakeHttp([
            'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs/verify/payment/*' => Http::response([
                'merchantId' => '683002007104225',
                'orderId' => 'CO' . $codCombined->id . 'T1700000999',
                'paymentRefId' => 'NAGAD_REF_COD',
                'amount' => '2500.00',
                'currencyCode' => '050',
                'status' => 'Success',
            ], 200),
        ]);
        $this->get('/api/v1/payments/callback/nagad?combined_id=' . $codCombined->id . '&status=Success&payment_ref_id=NAGAD_REF_COD')
            ->assertRedirect();
        $this->assertSame('unpaid', $codOrder->fresh()->payment_status);

        // 3. Valid Nagad verification marks order paid (even when arriving late after cancellation, preserving late_payment flag)
        $order->delivery_status = 'cancelled';
        $order->save();
        $this->fakeHttp([
            'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs/verify/payment/*' => Http::response([
                'merchantId' => '683002007104225',
                'orderId' => $nagadOrderId,
                'paymentRefId' => 'NAGAD_REF_GOOD_1',
                'issuerPaymentRefNo' => 'ISS_777',
                'amount' => '2500.00',
                'currencyCode' => '050',
                'status' => 'Success',
                'additionalMerchantInfo' => json_encode(['tnx_id' => (string) $combined->id]),
            ], 200),
        ]);
        $this->get('/api/v1/payments/callback/nagad?combined_id=' . $combined->id . '&status=Success&payment_ref_id=NAGAD_REF_GOOD_1')
            ->assertRedirect();
        $freshOrder = $order->fresh();
        $this->assertSame('paid', $freshOrder->payment_status);
        $details = json_decode((string) $freshOrder->payment_details, true);
        $this->assertTrue((bool) ($details['late_payment'] ?? false));

        // 4. Server-verified Nagad Aborted status cancels pending order cleanly
        [$abortCombined, $abortOrder] = $this->createOrderForGateway('nagad', 1800.00);
        $abortOrderId = 'CO' . $abortCombined->id . 'T1700000555';
        $this->fakeHttp([
            'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs/verify/payment/*' => Http::response([
                'merchantId' => '683002007104225',
                'orderId' => $abortOrderId,
                'paymentRefId' => 'NAGAD_REF_ABORT',
                'status' => 'Aborted',
            ], 200),
        ]);
        $this->get('/api/v1/payments/callback/nagad?combined_id=' . $abortCombined->id . '&status=Aborted&payment_ref_id=NAGAD_REF_ABORT')
            ->assertRedirect();
        $this->assertSame('failed', $abortOrder->fresh()->payment_status);
        $this->assertSame('cancelled', $abortOrder->fresh()->delivery_status);
    }

    public function test_unconfigured_webhook_secret_fails_safely_with_503(): void
    {
        $this->setSetting('STRIPE_WEBHOOK_SECRET', '');
        $this->call('POST', '/api/v1/payments/webhook/stripe', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_STRIPE_SIGNATURE' => 't=' . time() . ',v1=abc',
        ], '{}')->assertStatus(503)->assertJsonPath('paid', false);
    }
}
