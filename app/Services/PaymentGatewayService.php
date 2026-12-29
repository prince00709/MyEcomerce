<?php

namespace App\Services;

use App\Models\BusinessSetting;
use App\Models\CombinedOrder;
use App\Models\Currency;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\Str;
use RuntimeException;

class PaymentGatewayService
{
    public const ONLINE_GATEWAYS = ['sslcommerz', 'bkash', 'nagad', 'stripe', 'paypal'];

    public function isOnlineGateway(string $gateway): bool
    {
        return in_array($gateway, self::ONLINE_GATEWAYS, true);
    }

    protected function setting(string $key, string $default = ''): string
    {
        $val = BusinessSetting::where('type', $key)->value('value');
        if ($val !== null && trim((string) $val) !== '') {
            return trim((string) $val);
        }
        $env = env($key);
        if ($env !== null && trim((string) $env) !== '') {
            return trim((string) $env);
        }
        return $default;
    }

    protected function flag(string $key, bool $default = false): bool
    {
        $val = BusinessSetting::where('type', $key)->value('value');
        if ($val === null) {
            return $default;
        }
        return (string) $val === '1';
    }

    protected function frontendUrl(string $path = ''): string
    {
        $base = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/');
        return $path === '' ? $base : $base . '/' . ltrim($path, '/');
    }

    protected function callbackUrl(string $gateway): string
    {
        return rtrim(url('/'), '/') . '/api/v1/payments/callback/' . $gateway;
    }

    protected function storeCurrency(): string
    {
        $code = Currency::where('status', 1)->value('code');
        return strtoupper((string) ($code ?: 'BDT'));
    }

    protected function selectedCurrency(): string
    {
        $session = Session::get('currency_code');
        if ($session) {
            return strtoupper((string) $session);
        }
        return $this->storeCurrency();
    }

    /** Currencies supported directly by each gateway (lowercase ISO codes). */
    protected function supportedCurrencyCodes(string $gateway): array
    {
        return match ($gateway) {
            'stripe' => ['usd', 'eur', 'gbp', 'cad', 'aud', 'jpy', 'sgd', 'hkd', 'nzd', 'chf', 'sek', 'nok', 'dkk', 'pln', 'mxn', 'brl', 'inr', 'myr', 'thb', 'idr', 'php', 'aed', 'sar', 'zar', 'czk', 'huf', 'ron', 'bgn', 'try', 'ils'],
            'paypal' => ['usd', 'eur', 'gbp', 'cad', 'aud', 'jpy', 'nzd', 'hkd', 'sgd', 'chf', 'sek', 'nok', 'dkk', 'pln', 'mxn', 'brl', 'ils', 'myr', 'php', 'thb', 'twd', 'czk', 'huf'],
            default => ['bdt'],
        };
    }

    /**
     * Resolve the currency and rate used for a gateway. When the gateway does not
     * support the store currency (for example BDT on Stripe/PayPal), a defined
     * conversion to USD is used via the configured exchange rates.
     *
     * @return array{code: string, rate: float}
     */
    protected function currencyConversion(string $gateway): array
    {
        $base = get_system_default_currency();
        $baseRate = (float) ($base->exchange_rate ?: 1);
        if (in_array($gateway, ['sslcommerz', 'bkash', 'nagad'], true)) {
            $targetCode = 'BDT';
        } else {
            $selected = $this->selectedCurrency();
            $supported = $this->supportedCurrencyCodes($gateway);
            $targetCode = in_array(strtolower($selected), $supported, true) ? $selected : 'USD';
        }
        $row = Currency::where('code', strtoupper($targetCode))->first();
        if (!$row || (float) $row->exchange_rate <= 0) {
            if (strtoupper($targetCode) === strtoupper((string) $base->code)) {
                return ['code' => strtoupper((string) $base->code), 'rate' => 1.0];
            }
            throw new RuntimeException(str_replace(
                [':gateway', ':currency'],
                [ucfirst($gateway), strtoupper($targetCode)],
                translate(':gateway does not support the store currency and no exchange rate for :currency is configured.')
            ));
        }
        $ratio = ((float) $row->exchange_rate) / $baseRate;
        if ($ratio <= 0) {
            throw new RuntimeException(translate('Invalid exchange rate for payment gateway currency.'));
        }
        return ['code' => strtoupper((string) $row->code), 'rate' => $ratio];
    }

    /** @return array{amount: float, currency: string} */
    protected function gatewayAmount(string $gateway, float $baseAmount): array
    {
        $conversion = $this->currencyConversion($gateway);
        return [
            'amount' => round($baseAmount * $conversion['rate'], 2),
            'currency' => $conversion['code'],
        ];
    }

    protected function expectedAmountForCurrency(float $baseAmount, string $currency): ?float
    {
        $base = get_system_default_currency();
        $baseRate = (float) ($base->exchange_rate ?: 1);
        $row = Currency::where('code', strtoupper($currency))->first();
        if (!$row) {
            return null;
        }
        $ratio = ((float) ($row->exchange_rate ?: 1)) / $baseRate;
        return round($baseAmount * $ratio, 2);
    }

    /** Verify the gateway-reported amount against the combined order total. */
    protected function amountMatches(float $baseAmount, ?string $currency, $received): bool
    {
        if ($received === null || $received === '' || !is_numeric($received)) {
            return true;
        }
        $code = strtoupper((string) ($currency ?: $this->selectedCurrency()));
        $expected = $this->expectedAmountForCurrency($baseAmount, $code);
        if ($expected === null) {
            return abs((float) $received - $baseAmount) <= 0.05;
        }
        return abs((float) $received - $expected) <= 0.05;
    }

    protected function combinedTotal(?int $combinedId): ?float
    {
        if (!$combinedId) {
            return null;
        }
        $combined = CombinedOrder::find($combinedId);
        return $combined ? (float) $combined->grand_total : null;
    }

    /**
     * Returns a human readable error when required gateway credentials are missing.
     */
    public function configurationError(string $gateway): ?string
    {
        $missing = false;
        switch ($gateway) {
            case 'sslcommerz':
                $missing = $this->setting('SSLCOMMERZ_STORE_ID') === '' || $this->setting('SSLCOMMERZ_STORE_PASSWD') === '';
                break;
            case 'bkash':
                $missing = $this->setting('BKASH_APP_KEY') === ''
                    || $this->setting('BKASH_APP_SECRET') === ''
                    || $this->setting('BKASH_USERNAME', (string) env('BKASH_CHECKOUT_USER_NAME', '')) === ''
                    || $this->setting('BKASH_PASSWORD', (string) env('BKASH_CHECKOUT_PASSWORD', '')) === '';
                break;
            case 'nagad':
                $missing = $this->setting('NAGAD_MERCHANT_ID', (string) env('NAGAD_MERCHANT_ID', '')) === ''
                    || $this->setting('NAGAD_MERCHANT_PRIVATE_KEY', (string) env('NAGAD_MERCHANT_PRIVATE_KEY', '')) === ''
                    || $this->setting('NAGAD_PG_PUBLIC_KEY', (string) env('NAGAD_PG_PUBLIC_KEY', '')) === '';
                break;
            case 'stripe':
                $missing = $this->setting('STRIPE_SECRET', (string) env('STRIPE_SECRET', '')) === '';
                break;
            case 'paypal':
                $missing = $this->setting('PAYPAL_CLIENT_ID', (string) env('PAYPAL_CLIENT_ID', '')) === ''
                    || $this->setting('PAYPAL_CLIENT_SECRET', (string) env('PAYPAL_CLIENT_SECRET', '')) === '';
                break;
            default:
                return translate('Unsupported payment gateway.');
        }

        if ($missing) {
            return translate('This payment gateway is not configured yet. Add the credentials in Admin -> Payments.');
        }
        return null;
    }

    /**
     * Start an online payment for a combined order.
     *
     * @return array{redirect_url:string,transaction_id:?string}
     */
    public function initiate(string $gateway, CombinedOrder $combinedOrder, ?User $user): array
    {
        $error = $this->configurationError($gateway);
        if ($error !== null) {
            throw new RuntimeException($error);
        }
        $callback = $this->callbackUrl($gateway);

        return match ($gateway) {
            'sslcommerz' => $this->initiateSslcommerz($combinedOrder, $user, $callback),
            'bkash' => $this->initiateBkash($combinedOrder, $user, $callback),
            'nagad' => $this->initiateNagad($combinedOrder, $callback),
            'stripe' => $this->initiateStripe($combinedOrder, $user, $callback),
            'paypal' => $this->initiatePaypal($combinedOrder, $callback),
            default => throw new RuntimeException(translate('Unsupported payment gateway.')),
        };
    }

    // ---------------------------------------------------------------- SSLCommerz

    protected function sslcommerzBase(): string
    {
        return $this->flag('sslcommerz_sandbox', true)
            ? 'https://sandbox.sslcommerz.com'
            : 'https://securepay.sslcommerz.com';
    }

    protected function initiateSslcommerz(CombinedOrder $co, ?User $user, string $cb): array
    {
        $tranId = 'CO' . $co->id . 'T' . time() . random_int(100, 999);
        $address = is_string($user?->address) ? $user->address : '';
        $charge = $this->gatewayAmount('sslcommerz', (float) $co->grand_total);
        $payload = [
            'store_id' => $this->setting('SSLCOMMERZ_STORE_ID'),
            'store_passwd' => $this->setting('SSLCOMMERZ_STORE_PASSWD'),
            'total_amount' => number_format($charge['amount'], 2, '.', ''),
            'currency' => $charge['currency'],
            'tran_id' => $tranId,
            'success_url' => $cb . '?outcome=success',
            'fail_url' => $cb . '?outcome=fail',
            'cancel_url' => $cb . '?outcome=cancel',
            'ipn_url' => $cb . '?outcome=ipn',
            'cus_name' => $user?->name ?: 'Guest Customer',
            'cus_email' => $user?->email ?: 'guest@example.com',
            'cus_add1' => $address ?: 'Dhaka',
            'cus_city' => $user?->city ?: 'Dhaka',
            'cus_country' => $user?->country ?: 'Bangladesh',
            'cus_phone' => $user?->phone ?: '01700000000',
            'shipping_method' => 'NO',
            'product_name' => 'Order #' . $co->id,
            'product_category' => 'General',
            'product_profile' => 'general',
            'value_a' => (string) $co->id,
            'value_b' => (string) $co->id,
            'value_c' => 'cart_payment',
        ];

        $res = Http::asForm()->timeout(30)->post($this->sslcommerzBase() . '/gwprocess/v4/api.php', $payload);
        $json = $res->json();
        if (!is_array($json) || ($json['status'] ?? '') !== 'SUCCESS' || empty($json['GatewayPageURL'])) {
            $reason = is_array($json) ? ($json['failedreason'] ?? ($json['error'] ?? '')) : '';
            throw new RuntimeException(translate('SSLCommerz could not start the payment.') . ($reason ? ' ' . $reason : ''));
        }

        return ['redirect_url' => (string) $json['GatewayPageURL'], 'transaction_id' => $tranId];
    }

    protected function verifySslcommerz(Request $request): array
    {
        $combinedId = $this->extractCombinedId($request);
        $outcome = (string) $request->query('outcome', '');
        if (in_array($outcome, ['fail', 'cancel'], true)) {
            return $this->callbackResult(false, $combinedId, translate('Payment was cancelled or failed.'), $request->all());
        }

        $valId = (string) $request->input('val_id', '');
        if ($valId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing SSLCommerz validation id.'), $request->all());
        }

        $res = Http::timeout(30)->get($this->sslcommerzBase() . '/validator/api/validationserverAPI.php', [
            'val_id' => $valId,
            'store_id' => $this->setting('SSLCOMMERZ_STORE_ID'),
            'store_passwd' => $this->setting('SSLCOMMERZ_STORE_PASSWD'),
            'format' => 'json',
        ]);
        $json = $res->json();
        $status = is_array($json) ? (string) ($json['status'] ?? '') : '';
        $paid = in_array($status, ['VALID', 'VALIDATED'], true);
        if ($paid && isset($json['value_b']) && $combinedId === null) {
            $combinedId = (int) $json['value_b'];
        }
        if ($paid && $combinedId !== null) {
            $total = $this->combinedTotal($combinedId);
            $expected = $this->gatewayAmount('sslcommerz', (float) $total);
            $currencyOk = strtoupper((string) ($json['currency'] ?? $expected['currency'])) === $expected['currency'];
            if (!$currencyOk || !$this->amountMatches((float) $total, $json['currency'] ?? $expected['currency'], $json['amount'] ?? null)) {
                $paid = false;
            }
        } elseif ($paid) {
            $paid = false;
        }
        return $this->callbackResult(
            $paid,
            $combinedId,
            $paid ? translate('Payment received via SSLCommerz.') : translate('SSLCommerz validation or amount check failed.'),
            is_array($json) ? $json : $request->all()
        );
    }

    // --------------------------------------------------------------------- bKash

    protected function bkashBase(): string
    {
        return $this->flag('bkash_sandbox', true)
            ? 'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/'
            : 'https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/';
    }

    protected function bkashToken(): string
    {
        $res = Http::timeout(30)->withHeaders([
            'Content-Type' => 'application/json',
            'username' => $this->setting('BKASH_USERNAME', (string) env('BKASH_CHECKOUT_USER_NAME', '')),
            'password' => $this->setting('BKASH_PASSWORD', (string) env('BKASH_CHECKOUT_PASSWORD', '')),
        ])->post($this->bkashBase() . 'checkout/token/grant', [
            'app_key' => $this->setting('BKASH_APP_KEY'),
            'app_secret' => $this->setting('BKASH_APP_SECRET'),
        ]);
        $token = $res->json('id_token');
        if (!$token) {
            $msg = $res->json('statusMessage') ?: $res->json('errorMessage') ?: translate('Could not get bKash token.');
            throw new RuntimeException((string) $msg);
        }
        return (string) $token;
    }

    protected function initiateBkash(CombinedOrder $co, ?User $user, string $cb): array
    {
        $token = $this->bkashToken();
        $charge = $this->gatewayAmount('bkash', (float) $co->grand_total);
        $res = Http::timeout(30)->withHeaders([
            'Content-Type' => 'application/json',
            'Authorization' => $token,
            'X-APP-Key' => $this->setting('BKASH_APP_KEY'),
        ])->post($this->bkashBase() . 'checkout/create', [
            'mode' => '0011',
            'payerReference' => $user?->phone ?: ' ',
            'callbackURL' => $cb . '?combined_id=' . $co->id,
            'amount' => (string) $charge['amount'],
            'currency' => $charge['currency'],
            'intent' => 'sale',
            'merchantInvoiceNumber' => 'INV' . $co->id . 'T' . time(),
        ]);
        $json = $res->json();
        if (!is_array($json) || empty($json['bkashURL'])) {
            $msg = is_array($json) ? ($json['statusMessage'] ?? ($json['errorMessage'] ?? '')) : '';
            throw new RuntimeException(translate('bKash could not start the payment.') . ($msg ? ' ' . $msg : ''));
        }
        return ['redirect_url' => (string) $json['bkashURL'], 'transaction_id' => isset($json['paymentID']) ? (string) $json['paymentID'] : null];
    }

    protected function verifyBkash(Request $request): array
    {
        $combinedId = $this->extractCombinedId($request);
        $status = (string) $request->query('status', '');
        if ($status !== 'success') {
            return $this->callbackResult(false, $combinedId, translate('Payment was cancelled or failed.'), $request->all());
        }
        $paymentId = (string) $request->query('paymentID', '');
        if ($paymentId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing bKash payment id.'), $request->all());
        }
        try {
            $token = $this->bkashToken();
            $res = Http::timeout(30)->withHeaders([
                'Content-Type' => 'application/json',
                'Authorization' => $token,
                'X-APP-Key' => $this->setting('BKASH_APP_KEY'),
            ])->post($this->bkashBase() . 'checkout/execute', ['paymentID' => $paymentId]);
            $json = $res->json();
        } catch (\Throwable $e) {
            return $this->callbackResult(false, $combinedId, $e->getMessage(), $request->all());
        }
        $paid = is_array($json)
            && (string) ($json['statusCode'] ?? '') === '0000'
            && (string) ($json['transactionStatus'] ?? '') === 'Completed';
        if ($paid && $combinedId !== null) {
            $total = $this->combinedTotal($combinedId);
            if (!$this->amountMatches((float) $total, $json['currency'] ?? 'BDT', $json['amount'] ?? null)) {
                $paid = false;
            }
        }
        return $this->callbackResult(
            $paid,
            $combinedId,
            $paid ? translate('Payment received via bKash.') : translate('bKash payment could not be completed.'),
            is_array($json) ? $json : $request->all()
        );
    }

    // --------------------------------------------------------------------- Nagad

    protected function nagadHost(): string
    {
        return $this->flag('nagad_sandbox', true)
            ? 'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/'
            : 'https://api.mynagad.com/';
    }

    protected function nagadHeaders(): array
    {
        $ip = request()->ip() ?: '127.0.0.1';
        return [
            'Content-Type' => 'application/json',
            'X-KM-Api-Version' => 'v-0.2.0',
            'X-KM-IP-V4' => $ip,
            'X-KM-Client-Type' => 'PC_WEB',
        ];
    }

    protected function nagadPublicKey(): string
    {
        $raw = $this->setting('NAGAD_PG_PUBLIC_KEY', (string) env('NAGAD_PG_PUBLIC_KEY', ''));
        if (str_contains($raw, 'BEGIN')) {
            return $raw;
        }
        $clean = preg_replace('/\s+/', '', $raw);
        return "-----BEGIN PUBLIC KEY-----\n" . chunk_split($clean, 64, "\n") . "-----END PUBLIC KEY-----\n";
    }

    protected function nagadPrivateKey(): string
    {
        $raw = $this->setting('NAGAD_MERCHANT_PRIVATE_KEY', (string) env('NAGAD_MERCHANT_PRIVATE_KEY', ''));
        if (str_contains($raw, 'BEGIN')) {
            return $raw;
        }
        $clean = preg_replace('/\s+/', '', $raw);
        $rsaPem = "-----BEGIN RSA PRIVATE KEY-----\n" . chunk_split($clean, 64, "\n") . "-----END RSA PRIVATE KEY-----\n";
        if (@openssl_pkey_get_private($rsaPem)) {
            return $rsaPem;
        }
        return "-----BEGIN PRIVATE KEY-----\n" . chunk_split($clean, 64, "\n") . "-----END PRIVATE KEY-----\n";
    }

    protected function nagadEncrypt(string $data): string
    {
        $key = openssl_pkey_get_public($this->nagadPublicKey());
        if (!$key || !openssl_public_encrypt($data, $encrypted, $key)) {
            throw new RuntimeException(translate('Invalid Nagad public key.'));
        }
        return base64_encode($encrypted);
    }

    protected function nagadDecrypt(string $data): string
    {
        $key = openssl_pkey_get_private($this->nagadPrivateKey());
        if (!$key || !openssl_private_decrypt(base64_decode($data), $plain, $key)) {
            throw new RuntimeException(translate('Invalid Nagad merchant private key.'));
        }
        return (string) $plain;
    }

    protected function nagadSign(string $data): string
    {
        $key = openssl_pkey_get_private($this->nagadPrivateKey());
        if (!$key || !openssl_sign($data, $signature, $key, OPENSSL_ALGO_SHA256)) {
            throw new RuntimeException(translate('Invalid Nagad merchant private key.'));
        }
        return base64_encode($signature);
    }

    protected function initiateNagad(CombinedOrder $co, string $cb): array
    {
        $merchantId = $this->setting('NAGAD_MERCHANT_ID', (string) env('NAGAD_MERCHANT_ID', ''));
        $orderId = 'CO' . $co->id . 'T' . time();
        $datetime = date('YmdHis');
        $sensitive = [
            'merchantId' => $merchantId,
            'datetime' => $datetime,
            'orderId' => $orderId,
            'challenge' => Str::random(40),
        ];
        $json = json_encode($sensitive);
        $res = Http::timeout(30)->withHeaders($this->nagadHeaders())->post(
            $this->nagadHost() . 'api/dfs/check-out/initialize/' . $merchantId . '/' . $orderId,
            [
                'accountNumber' => $this->setting('NAGAD_MERCHANT_NUMBER', (string) env('NAGAD_MERCHANT_NUMBER', '')),
                'dateTime' => $datetime,
                'sensitiveData' => $this->nagadEncrypt($json),
                'signature' => $this->nagadSign($json),
            ]
        );
        $data = $res->json();
        if (!is_array($data) || empty($data['sensitiveData']) || empty($data['signature'])) {
            $reason = is_array($data) ? ($data['reason'] ?? ($data['message'] ?? '')) : '';
            throw new RuntimeException(translate('Nagad could not start the payment.') . ($reason ? ' ' . $reason : ''));
        }
        $plain = json_decode($this->nagadDecrypt((string) $data['sensitiveData']), true);
        if (empty($plain['paymentReferenceId']) || empty($plain['challenge'])) {
            throw new RuntimeException(translate('Nagad returned an invalid response.'));
        }

        $charge = $this->gatewayAmount('nagad', (float) $co->grand_total);
        $orderSensitive = [
            'merchantId' => $merchantId,
            'orderId' => $orderId,
            'currencyCode' => '050',
            'amount' => (string) number_format($charge['amount'], 2, '.', ''),
            'challenge' => $plain['challenge'],
        ];
        $orderJson = json_encode($orderSensitive);
        $res2 = Http::timeout(30)->withHeaders($this->nagadHeaders())->post(
            $this->nagadHost() . 'api/dfs/check-out/complete/' . $plain['paymentReferenceId'],
            [
                'sensitiveData' => $this->nagadEncrypt($orderJson),
                'signature' => $this->nagadSign($orderJson),
                'merchantCallbackURL' => $cb . '?combined_id=' . $co->id,
                'additionalMerchantInfo' => (object) ['tnx_id' => (string) $co->id],
            ]
        );
        $data2 = $res2->json();
        if (!is_array($data2) || ($data2['status'] ?? '') !== 'Success' || empty($data2['callBackUrl'])) {
            $reason = is_array($data2) ? ($data2['reason'] ?? ($data2['message'] ?? '')) : '';
            throw new RuntimeException(translate('Nagad could not start the payment.') . ($reason ? ' ' . $reason : ''));
        }
        return ['redirect_url' => (string) $data2['callBackUrl'], 'transaction_id' => $orderId];
    }

    protected function verifyNagad(Request $request): array
    {
        $combinedId = $this->extractCombinedId($request);
        $status = strtolower((string) $request->query('status', ''));
        $ref = (string) $request->query('payment_ref_id', '');
        if (($status !== '' && $status !== 'success') || $ref === '') {
            return $this->callbackResult(false, $combinedId, translate('Payment was cancelled or failed.'), $request->all());
        }
        try {
            $res = Http::timeout(30)->get($this->nagadHost() . 'api/dfs/verify/payment/' . $ref);
            $json = $res->json();
        } catch (\Throwable $e) {
            return $this->callbackResult(false, $combinedId, $e->getMessage(), $request->all());
        }
        $paid = is_array($json) && strtolower((string) ($json['status'] ?? '')) === 'success';
        if ($paid && $combinedId !== null && is_array($json)) {
            $total = $this->combinedTotal($combinedId);
            $receivedAmount = $json['amount'] ?? ($json['paymentAmount'] ?? null);
            if (!$this->amountMatches((float) $total, $json['currency'] ?? 'BDT', $receivedAmount)) {
                $paid = false;
            }
        }
        return $this->callbackResult(
            $paid,
            $combinedId,
            $paid ? translate('Payment received via Nagad.') : translate('Nagad payment could not be verified.'),
            is_array($json) ? $json : $request->all()
        );
    }

    // -------------------------------------------------------------------- Stripe

    protected function stripeSecret(): string
    {
        return $this->setting('STRIPE_SECRET', (string) env('STRIPE_SECRET', ''));
    }

    protected function initiateStripe(CombinedOrder $co, ?User $user, string $cb): array
    {
        $charge = $this->gatewayAmount('stripe', (float) $co->grand_total);
        $currency = strtolower($charge['currency']);
        $amount = (int) round($charge['amount'] * ($currency === 'jpy' ? 1 : 100));
        $payload = array_filter([
            'mode' => 'payment',
            'success_url' => $cb . '?combined_id=' . $co->id . '&outcome=success&session_id={CHECKOUT_SESSION_ID}',
            'cancel_url' => $cb . '?combined_id=' . $co->id . '&outcome=cancel',
            'client_reference_id' => (string) $co->id,
            'customer_email' => $user?->email ?: null,
            'line_items' => [[
                'quantity' => 1,
                'price_data' => [
                    'currency' => $currency,
                    'unit_amount' => $amount,
                    'product_data' => ['name' => 'Order #' . $co->id],
                ],
            ]],
        ], fn ($v) => $v !== null);

        $res = Http::asForm()->withToken($this->stripeSecret())->timeout(30)->post(
            'https://api.stripe.com/v1/checkout/sessions',
            $payload
        );
        $json = $res->json();
        if (!$res->successful() || empty($json['url'])) {
            $msg = is_array($json) ? ($json['error']['message'] ?? '') : '';
            throw new RuntimeException(translate('Stripe could not start the payment.') . ($msg ? ' ' . $msg : ''));
        }
        return ['redirect_url' => (string) $json['url'], 'transaction_id' => isset($json['id']) ? (string) $json['id'] : null];
    }

    protected function verifyStripe(Request $request): array
    {
        $combinedId = $this->extractCombinedId($request);
        $outcome = (string) $request->query('outcome', '');
        if ($outcome === 'cancel') {
            return $this->callbackResult(false, $combinedId, translate('Payment was cancelled.'), $request->all());
        }
        $sessionId = (string) $request->query('session_id', '');
        if ($sessionId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing Stripe session id.'), $request->all());
        }
        $res = Http::withToken($this->stripeSecret())->timeout(30)->get(
            'https://api.stripe.com/v1/checkout/sessions/' . rawurlencode($sessionId)
        );
        $json = $res->json();
        $paid = is_array($json) && ($json['payment_status'] ?? '') === 'paid';
        if ($paid && !empty($json['client_reference_id']) && $combinedId !== null
            && (string) $json['client_reference_id'] !== (string) $combinedId) {
            $paid = false;
        }
        if ($paid && $combinedId === null && !empty($json['client_reference_id'])) {
            $combinedId = (int) $json['client_reference_id'];
        }
        if ($paid && $combinedId !== null) {
            $total = $this->combinedTotal($combinedId);
            $sessionCurrency = strtoupper((string) ($json['currency'] ?? ''));
            $zeroDecimal = in_array(strtolower($sessionCurrency), ['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'], true);
            $amountTotal = isset($json['amount_total']) ? ((float) $json['amount_total'] / ($zeroDecimal ? 1 : 100)) : null;
            if (!$this->amountMatches((float) $total, $sessionCurrency ?: 'USD', $amountTotal)) {
                $paid = false;
            }
        } elseif ($paid) {
            $paid = false;
        }
        return $this->callbackResult(
            $paid,
            $combinedId,
            $paid ? translate('Payment received via Stripe.') : translate('Stripe payment could not be verified.'),
            is_array($json) ? $json : $request->all()
        );
    }

    // -------------------------------------------------------------------- PayPal

    protected function paypalBase(): string
    {
        return $this->flag('paypal_sandbox', true)
            ? 'https://api-m.sandbox.paypal.com'
            : 'https://api-m.paypal.com';
    }

    protected function paypalToken(): string
    {
        $res = Http::asForm()->withBasicAuth(
            $this->setting('PAYPAL_CLIENT_ID', (string) env('PAYPAL_CLIENT_ID', '')),
            $this->setting('PAYPAL_CLIENT_SECRET', (string) env('PAYPAL_CLIENT_SECRET', ''))
        )->timeout(30)->post($this->paypalBase() . '/v1/oauth2/token', ['grant_type' => 'client_credentials']);
        $token = $res->json('access_token');
        if (!$token) {
            $msg = $res->json('error_description') ?: $res->json('error') ?: translate('Could not get PayPal access token.');
            throw new RuntimeException((string) $msg);
        }
        return (string) $token;
    }

    protected function initiatePaypal(CombinedOrder $co, string $cb): array
    {
        $token = $this->paypalToken();
        $res = Http::withToken($token)->timeout(30)->post($this->paypalBase() . '/v2/checkout/orders', [
            'intent' => 'CAPTURE',
            'purchase_units' => [[
                'reference_id' => (string) $co->id,
                'amount' => [
                    'currency_code' => $this->gatewayAmount('paypal', (float) $co->grand_total)['currency'],
                    'value' => number_format($this->gatewayAmount('paypal', (float) $co->grand_total)['amount'], 2, '.', ''),
                ],
            ]],
            'application_context' => [
                'return_url' => $cb . '?combined_id=' . $co->id . '&outcome=success',
                'cancel_url' => $cb . '?combined_id=' . $co->id . '&outcome=cancel',
                'user_action' => 'PAY_NOW',
                'brand_name' => $this->setting('website_name', 'Store'),
            ],
        ]);
        $json = $res->json();
        $approve = null;
        foreach (($json['links'] ?? []) as $link) {
            if (($link['rel'] ?? '') === 'approve') {
                $approve = $link['href'] ?? null;
                break;
            }
        }
        if (!$approve) {
            $msg = is_array($json) ? ($json['message'] ?? ($json['details'][0]['description'] ?? '')) : '';
            throw new RuntimeException(translate('PayPal could not start the payment.') . ($msg ? ' ' . $msg : ''));
        }
        return ['redirect_url' => (string) $approve, 'transaction_id' => isset($json['id']) ? (string) $json['id'] : null];
    }

    protected function verifyPaypal(Request $request): array
    {
        $combinedId = $this->extractCombinedId($request);
        $outcome = (string) $request->query('outcome', '');
        if ($outcome === 'cancel') {
            return $this->callbackResult(false, $combinedId, translate('Payment was cancelled.'), $request->all());
        }
        $orderId = (string) $request->query('token', '');
        if ($orderId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing PayPal order id.'), $request->all());
        }
        try {
            $token = $this->paypalToken();
            $res = Http::withToken($token)->timeout(30)->post(
                $this->paypalBase() . '/v2/checkout/orders/' . rawurlencode($orderId) . '/capture'
            );
            $json = $res->json();
        } catch (\Throwable $e) {
            return $this->callbackResult(false, $combinedId, $e->getMessage(), $request->all());
        }
        $paid = is_array($json) && strtoupper((string) ($json['status'] ?? '')) === 'COMPLETED';
        if ($paid && $combinedId === null) {
            $ref = $json['purchase_units'][0]['reference_id'] ?? null;
            if ($ref) {
                $combinedId = (int) $ref;
            }
        }
        if ($paid && $combinedId !== null) {
            $total = $this->combinedTotal($combinedId);
            $unit = $json['purchase_units'][0] ?? [];
            $ref = $unit['reference_id'] ?? null;
            $paidAmount = $unit['payments']['captures'][0]['amount'] ?? ($unit['amount'] ?? null);
            if ($ref !== null && (string) $ref !== (string) $combinedId) {
                $paid = false;
            }
            if (!$this->amountMatches((float) $total, $paidAmount['currency_code'] ?? null, $paidAmount['value'] ?? null)) {
                $paid = false;
            }
        } elseif ($paid) {
            $paid = false;
        }
        return $this->callbackResult(
            $paid,
            $combinedId,
            $paid ? translate('Payment received via PayPal.') : translate('PayPal payment could not be captured.'),
            is_array($json) ? $json : $request->all()
        );
    }

    // ------------------------------------------------------------------ callbacks

    public function extractCombinedId(Request $request): ?int
    {
        $raw = $request->input('combined_id')
            ?? $request->input('value_b')
            ?? $request->input('value_a');
        return is_numeric($raw) && (int) $raw > 0 ? (int) $raw : null;
    }

    protected function callbackResult(bool $paid, ?int $combinedId, string $message, array $payload): array
    {
        return [
            'paid' => $paid,
            'combined_order_id' => $combinedId,
            'message' => $message,
            'payload' => $payload,
        ];
    }

    /**
     * Verify a gateway callback. Never trusts the browser alone: each gateway is
     * validated against its server API before an order is marked as paid.
     */
    public function verifyCallback(string $gateway, Request $request): array
    {
        $result = match ($gateway) {
            'sslcommerz' => $this->verifySslcommerz($request),
            'bkash' => $this->verifyBkash($request),
            'nagad' => $this->verifyNagad($request),
            'stripe' => $this->verifyStripe($request),
            'paypal' => $this->verifyPaypal($request),
            default => $this->callbackResult(false, $this->extractCombinedId($request), translate('Unsupported payment gateway.'), $request->all()),
        };

        if ($result['paid'] && $result['combined_order_id']) {
            // Never process the same payment twice (webhook + browser callback).
            $alreadyPaid = Order::where('combined_order_id', $result['combined_order_id'])->exists()
                && Order::where('combined_order_id', $result['combined_order_id'])->where('payment_status', '!=', 'paid')->doesntExist();
            if ($alreadyPaid) {
                return $result;
            }
            $this->markCombinedOrderPaid((int) $result['combined_order_id'], $gateway, $result['payload']);
            Log::info('Payment gateway callback marked order paid', [
                'gateway' => $gateway,
                'combined_order_id' => $result['combined_order_id'],
            ]);
        } elseif (!$result['paid'] && $result['combined_order_id']) {
            $outcome = strtolower((string) $request->query('outcome', ''));
            if (in_array($outcome, ['fail', 'failed', 'cancel', 'cancelled'], true) || !empty($result['payload'])) {
                $this->markCombinedOrderFailed((int) $result['combined_order_id'], $gateway, $result['payload']);
            }
        }

        return $result;
    }

    public function markCombinedOrderPaid(int $combinedOrderId, string $gateway, array $payload): void
    {
        $stockService = app(StockService::class);
        DB::transaction(function () use ($combinedOrderId, $gateway, $payload, $stockService) {
            $orders = Order::where('combined_order_id', $combinedOrderId)->lockForUpdate()->get();
            $cartUserId = null;
            foreach ($orders as $order) {
                if ($order->payment_status === 'paid') {
                    continue;
                }
                $wasCancelled = $order->delivery_status === 'cancelled';
                $order->payment_status = 'paid';
                $order->payment_details = json_encode([
                    'gateway' => $gateway,
                    'paid_at' => now()->toDateTimeString(),
                    // Late payment: order was already cancelled/expired before payment arrived.
                    'late_payment' => $wasCancelled,
                    'response' => $payload,
                ]);
                $order->save();
                OrderDetail::where('order_id', $order->id)->update(['payment_status' => 'paid']);

                // Commit active reservations (or fulfill/flag late payment without ever reverting payment_status!)
                $stockService->commitOrderReservations($order);

                if ($order->user_id) {
                    $cartUserId = (int) $order->user_id;
                }
            }

            // Payment succeeded: now clear the customer's cart
            if ($cartUserId) {
                \App\Models\Cart::where('user_id', $cartUserId)->delete();
            }
            $tempUserId = Session::get('temp_user_id');
            if ($tempUserId) {
                \App\Models\Cart::where('temp_user_id', $tempUserId)->delete();
            }
        });
    }

    public function markCombinedOrderFailed(int $combinedOrderId, string $gateway, array $payload = []): void
    {
        $stockService = app(StockService::class);
        DB::transaction(function () use ($combinedOrderId, $gateway, $payload, $stockService) {
            $orders = Order::with('orderDetails')
                ->where('combined_order_id', $combinedOrderId)
                ->lockForUpdate()
                ->get();

            foreach ($orders as $order) {
                if ($order->payment_status === 'paid') {
                    continue;
                }
                $stockService->releaseOrderReservations($order, 'released', null, "Payment {$gateway} failed/cancelled");
                $order->payment_status = 'failed';
                $order->delivery_status = 'cancelled';
                $order->payment_details = json_encode([
                    'gateway' => $gateway,
                    'failed_at' => now()->toDateTimeString(),
                    'response' => $payload,
                ]);
                $order->save();

                foreach ($order->orderDetails as $detail) {
                    $detail->delivery_status = 'cancelled';
                    $detail->save();
                }

                $couponCode = trim((string) ($order->coupon_code ?? ''));
                if ($couponCode !== '' && $order->user_id) {
                    $coupon = \App\Models\Coupon::where('code', $couponCode)->first();
                    if ($coupon) {
                        \App\Models\CouponUsage::where('user_id', $order->user_id)
                            ->where('coupon_id', $coupon->id)
                            ->delete();
                    }
                }
            }
        });
    }
}
