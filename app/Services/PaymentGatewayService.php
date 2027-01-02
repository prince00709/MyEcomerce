<?php

namespace App\Services;

use App\Models\BusinessSetting;
use App\Models\CombinedOrder;
use App\Models\Currency;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\PaymentWebhookEvent;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\Str;
use RuntimeException;

class PaymentGatewayService
{
    public const ONLINE_GATEWAYS = ['sslcommerz', 'bkash', 'nagad', 'stripe', 'paypal'];
    public const AMOUNT_TOLERANCE = 0.01;
    public const STRIPE_SIGNATURE_TOLERANCE_SECONDS = 300;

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
     * Resolve the currency and rate used for a gateway.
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
    public function gatewayAmount(string $gateway, float $baseAmount): array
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
        if (!$row || (float) $row->exchange_rate <= 0) {
            return null;
        }
        $ratio = ((float) $row->exchange_rate) / $baseRate;
        return round($baseAmount * $ratio, 2);
    }

    /**
     * Strictly verify gateway-reported amount and currency against expected charge.
     * NEVER returns true when amount or currency is missing, non-numeric, or non-positive.
     */
    protected function amountAndCurrencyMatch(
        string $gateway,
        CombinedOrder $combined,
        ?string $reportedCurrency,
        mixed $reportedAmount,
        ?array $initiation = null
    ): bool {
        if ($reportedAmount === null || $reportedAmount === '' || !is_numeric($reportedAmount)) {
            return false;
        }
        $numericAmount = (float) $reportedAmount;
        if ($numericAmount <= 0) {
            return false;
        }

        $normalizedCurrency = strtoupper(trim((string) ($reportedCurrency ?? '')));
        if ($gateway === 'nagad' && $normalizedCurrency === '050') {
            $normalizedCurrency = 'BDT';
        }
        if ($normalizedCurrency === '') {
            return false;
        }

        if ($initiation && !empty($initiation['expected_currency']) && isset($initiation['expected_amount'])) {
            $expectedCurrency = strtoupper((string) $initiation['expected_currency']);
            $expectedAmount = (float) $initiation['expected_amount'];
            return $normalizedCurrency === $expectedCurrency
                && abs($numericAmount - $expectedAmount) <= self::AMOUNT_TOLERANCE;
        }

        try {
            $expectedCharge = $this->gatewayAmount($gateway, (float) $combined->grand_total);
        } catch (\Throwable) {
            return false;
        }

        if ($normalizedCurrency !== strtoupper($expectedCharge['currency'])) {
            return false;
        }

        return abs($numericAmount - (float) $expectedCharge['amount']) <= self::AMOUNT_TOLERANCE;
    }

    /**
     * Verify that the target CombinedOrder exists, has orders, and matches the gateway payment_type.
     *
     * @return array{ok: bool, combined: ?CombinedOrder, initiation: ?array, error: ?string}
     */
    protected function resolveAndValidateOrder(string $gateway, ?int $combinedId): array
    {
        if (!$combinedId || $combinedId <= 0) {
            return ['ok' => false, 'combined' => null, 'initiation' => null, 'error' => 'Missing or invalid order reference.'];
        }

        $combined = CombinedOrder::with('orders')->find($combinedId);
        if (!$combined || $combined->orders->isEmpty()) {
            return ['ok' => false, 'combined' => null, 'initiation' => null, 'error' => 'Order not found.'];
        }

        foreach ($combined->orders as $order) {
            if (strtolower((string) $order->payment_type) !== strtolower($gateway)) {
                return [
                    'ok' => false,
                    'combined' => $combined,
                    'initiation' => null,
                    'error' => 'Payment gateway does not match order payment method.',
                ];
            }
        }

        $initiation = $this->readInitiationMetadata($combined);

        return ['ok' => true, 'combined' => $combined, 'initiation' => $initiation, 'error' => null];
    }

    /**
     * Persist initiation binding metadata on unpaid orders so callbacks can verify exact transaction & charge binding.
     */
    protected function storeInitiationMetadata(
        CombinedOrder $combined,
        string $gateway,
        ?string $transactionId,
        float $expectedAmount,
        string $expectedCurrency
    ): void {
        $meta = [
            'gateway' => $gateway,
            'transaction_id' => $transactionId,
            'expected_amount' => round($expectedAmount, 2),
            'expected_currency' => strtoupper($expectedCurrency),
            'initiated_at' => now()->toIso8601String(),
        ];

        foreach (Order::where('combined_order_id', $combined->id)->get() as $order) {
            if ($order->payment_status === 'paid') {
                continue;
            }
            $existing = json_decode((string) ($order->payment_details ?? ''), true);
            if (!is_array($existing)) {
                $existing = [];
            }
            $existing['initiation'] = $meta;
            $order->payment_details = json_encode($existing);
            $order->save();
        }
    }

    protected function readInitiationMetadata(CombinedOrder $combined): ?array
    {
        $first = $combined->orders->first();
        if (!$first || empty($first->payment_details)) {
            return null;
        }
        $decoded = json_decode((string) $first->payment_details, true);
        if (is_array($decoded) && isset($decoded['initiation']) && is_array($decoded['initiation'])) {
            return $decoded['initiation'];
        }
        return null;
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
        $charge = $this->gatewayAmount($gateway, (float) $combinedOrder->grand_total);

        $init = match ($gateway) {
            'sslcommerz' => $this->initiateSslcommerz($combinedOrder, $user, $callback, $charge),
            'bkash' => $this->initiateBkash($combinedOrder, $user, $callback, $charge),
            'nagad' => $this->initiateNagad($combinedOrder, $callback, $charge),
            'stripe' => $this->initiateStripe($combinedOrder, $user, $callback, $charge),
            'paypal' => $this->initiatePaypal($combinedOrder, $callback, $charge),
            default => throw new RuntimeException(translate('Unsupported payment gateway.')),
        };

        $this->storeInitiationMetadata(
            $combinedOrder,
            $gateway,
            $init['transaction_id'] ?? null,
            (float) $charge['amount'],
            (string) $charge['currency']
        );

        return $init;
    }

    // ---------------------------------------------------------------- SSLCommerz

    protected function sslcommerzBase(): string
    {
        return $this->flag('sslcommerz_sandbox', true)
            ? 'https://sandbox.sslcommerz.com'
            : 'https://securepay.sslcommerz.com';
    }

    protected function initiateSslcommerz(CombinedOrder $co, ?User $user, string $cb, array $charge): array
    {
        $tranId = 'CO' . $co->id . 'T' . time() . random_int(100, 999);
        $address = is_string($user?->address) ? $user->address : '';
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

    /**
     * Official SSLCommerz IPN/callback MD5 hash verification (verify_sign + verify_key + md5(store_passwd)).
     */
    public function verifySslcommerzSignature(Request $request, string $storePasswd): bool
    {
        $verifySign = strtolower(trim((string) $request->input('verify_sign', '')));
        $verifyKey = trim((string) $request->input('verify_key', ''));
        if ($verifySign === '' || $verifyKey === '' || $storePasswd === '') {
            return false;
        }

        $keys = array_filter(array_map('trim', explode(',', $verifyKey)), fn ($k) => $k !== '');
        if (empty($keys)) {
            return false;
        }

        $fields = ['store_passwd' => md5($storePasswd)];
        foreach ($keys as $k) {
            $fields[$k] = (string) $request->input($k, '');
        }
        ksort($fields);

        $hashString = '';
        foreach ($fields as $k => $v) {
            $hashString .= $k . '=' . $v . '&';
        }

        return hash_equals(md5($hashString), $verifySign);
    }

    protected function verifySslcommerz(Request $request, bool $isWebhook = false): array
    {
        $combinedId = $this->extractCombinedId($request);
        $outcome = strtolower((string) $request->query('outcome', ''));
        $isIpn = $isWebhook || $outcome === 'ipn';
        $storeId = $this->setting('SSLCOMMERZ_STORE_ID');
        $storePasswd = $this->setting('SSLCOMMERZ_STORE_PASSWD');

        if ($storeId === '' || $storePasswd === '') {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz is not configured.'), [], null, null, null, null, false, 503);
        }

        $hasVerifySign = trim((string) $request->input('verify_sign', '')) !== ''
            || trim((string) $request->input('verify_key', '')) !== '';
        $signatureValid = false;

        if ($hasVerifySign || $isIpn) {
            $signatureValid = $this->verifySslcommerzSignature($request, $storePasswd);
            if (!$signatureValid) {
                return $this->callbackResult(false, $combinedId, translate('Invalid SSLCommerz signature.'), [], null, null, null, null, false, 400);
            }
        }

        // Verified failure / cancellation path
        $postedStatus = strtoupper(trim((string) $request->input('status', '')));
        if (in_array($outcome, ['fail', 'cancel'], true) || in_array($postedStatus, ['FAILED', 'CANCELLED', 'UNATTEMPTED', 'EXPIRED'], true)) {
            $check = $this->resolveAndValidateOrder('sslcommerz', $combinedId);
            $postedTranId = trim((string) $request->input('tran_id', ''));
            $initiatedTranId = (string) ($check['initiation']['transaction_id'] ?? '');
            $canFailOrder = $check['ok'] && (
                $signatureValid
                || ($initiatedTranId !== '' && $postedTranId !== '' && hash_equals($initiatedTranId, $postedTranId))
            );
            $eventId = $postedTranId !== '' ? ('fail:' . $postedTranId . ':' . ($postedStatus ?: $outcome)) : null;
            return $this->callbackResult(
                false,
                $check['ok'] ? $combinedId : null,
                translate('Payment was cancelled or failed.'),
                $this->sanitizePayload($request->all()),
                $eventId,
                $postedTranId ?: null,
                null,
                null,
                $canFailOrder,
                200
            );
        }

        $valId = trim((string) $request->input('val_id', ''));
        if ($valId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing SSLCommerz validation id.'), [], null, null, null, null, false, 400);
        }

        $res = Http::timeout(30)->get($this->sslcommerzBase() . '/validator/api/validationserverAPI.php', [
            'val_id' => $valId,
            'store_id' => $storeId,
            'store_passwd' => $storePasswd,
            'format' => 'json',
        ]);
        $json = $res->json();
        if (!is_array($json)) {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz validation request failed.'), [], null, null, null, null, false, 502);
        }

        $status = strtoupper((string) ($json['status'] ?? ''));
        if (!in_array($status, ['VALID', 'VALIDATED'], true)) {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz payment status is not valid.'), $this->sanitizePayload($json), null, (string) ($json['tran_id'] ?? ''), null, null, false, 400);
        }

        $serverCombinedId = isset($json['value_b']) && is_numeric($json['value_b'])
            ? (int) $json['value_b']
            : (isset($json['value_a']) && is_numeric($json['value_a']) ? (int) $json['value_a'] : null);

        if ($serverCombinedId === null) {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz response missing order reference.'), $this->sanitizePayload($json), null, null, null, null, false, 400);
        }
        if ($combinedId !== null && $serverCombinedId !== $combinedId) {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz order reference mismatch.'), $this->sanitizePayload($json), null, null, null, null, false, 400);
        }
        $combinedId = $serverCombinedId;

        $check = $this->resolveAndValidateOrder('sslcommerz', $combinedId);
        if (!$check['ok'] || !$check['combined']) {
            return $this->callbackResult(false, $combinedId, $check['error'] ?? translate('Order validation failed.'), $this->sanitizePayload($json), null, null, null, null, false, 400);
        }

        // Verify tran_id binding
        $tranId = trim((string) ($json['tran_id'] ?? ''));
        $initiatedTranId = (string) ($check['initiation']['transaction_id'] ?? '');
        if ($initiatedTranId !== '' && ($tranId === '' || !hash_equals($initiatedTranId, $tranId))) {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz transaction reference mismatch.'), $this->sanitizePayload($json), null, $tranId ?: null, null, null, false, 400);
        }
        if ($initiatedTranId === '' && $tranId !== '' && !str_starts_with($tranId, 'CO' . $combinedId . 'T')) {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz transaction reference does not belong to order.'), $this->sanitizePayload($json), null, $tranId, null, null, false, 400);
        }

        $reportedCurrency = (string) ($json['currency_type'] ?? ($json['currency'] ?? ''));
        $reportedAmount = $json['currency_amount'] ?? ($json['amount'] ?? null);
        if (!$this->amountAndCurrencyMatch('sslcommerz', $check['combined'], $reportedCurrency, $reportedAmount, $check['initiation'])) {
            return $this->callbackResult(false, $combinedId, translate('SSLCommerz amount or currency mismatch.'), $this->sanitizePayload($json), null, $tranId ?: null, is_numeric($reportedAmount) ? (float) $reportedAmount : null, $reportedCurrency ?: null, false, 400);
        }

        return $this->callbackResult(
            true,
            $combinedId,
            translate('Payment received via SSLCommerz.'),
            $this->sanitizePayload($json),
            'val:' . $valId,
            $tranId ?: $valId,
            (float) $reportedAmount,
            strtoupper($reportedCurrency),
            false,
            200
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

    protected function initiateBkash(CombinedOrder $co, ?User $user, string $cb, array $charge): array
    {
        $token = $this->bkashToken();
        $res = Http::timeout(30)->withHeaders([
            'Content-Type' => 'application/json',
            'Authorization' => $token,
            'X-APP-Key' => $this->setting('BKASH_APP_KEY'),
        ])->post($this->bkashBase() . 'checkout/create', [
            'mode' => '0011',
            'payerReference' => $user?->phone ?: ' ',
            'callbackURL' => $cb . '?combined_id=' . $co->id,
            'amount' => number_format((float) $charge['amount'], 2, '.', ''),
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
        if ($this->configurationError('bkash') !== null) {
            return $this->callbackResult(false, $combinedId, translate('bKash is not configured.'), [], null, null, null, null, false, 503);
        }

        $status = strtolower(trim((string) $request->query('status', '')));
        $paymentId = trim((string) $request->query('paymentID', $request->input('paymentID', '')));
        $check = $this->resolveAndValidateOrder('bkash', $combinedId);
        $initiatedPaymentId = (string) ($check['initiation']['transaction_id'] ?? '');

        if ($status !== 'success') {
            // Only cancel order if paymentID matches the order's initiated paymentID (prevents anonymous DoS)
            $canFailOrder = $check['ok']
                && $initiatedPaymentId !== ''
                && $paymentId !== ''
                && hash_equals($initiatedPaymentId, $paymentId);
            return $this->callbackResult(
                false,
                $check['ok'] ? $combinedId : null,
                translate('Payment was cancelled or failed.'),
                $this->sanitizePayload($request->all()),
                $canFailOrder ? ('fail:' . $paymentId . ':' . ($status ?: 'cancel')) : null,
                $paymentId ?: null,
                null,
                null,
                $canFailOrder,
                200
            );
        }

        if ($paymentId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing bKash payment id.'), [], null, null, null, null, false, 400);
        }

        if (!$check['ok'] || !$check['combined']) {
            return $this->callbackResult(false, $combinedId, $check['error'] ?? translate('Order validation failed.'), [], null, $paymentId, null, null, false, 400);
        }

        if ($initiatedPaymentId !== '' && !hash_equals($initiatedPaymentId, $paymentId)) {
            return $this->callbackResult(false, $combinedId, translate('bKash payment reference mismatch.'), [], null, $paymentId, null, null, false, 400);
        }

        try {
            $token = $this->bkashToken();
            $headers = [
                'Content-Type' => 'application/json',
                'Authorization' => $token,
                'X-APP-Key' => $this->setting('BKASH_APP_KEY'),
            ];
            $res = Http::timeout(30)->withHeaders($headers)->post($this->bkashBase() . 'checkout/execute', ['paymentID' => $paymentId]);
            $json = $res->json();

            // Delayed / already-executed payment fallback: query authoritative status
            if (!is_array($json) || (string) ($json['statusCode'] ?? '') === '2062' || empty($json['transactionStatus'])) {
                $queryRes = Http::timeout(30)->withHeaders($headers)->post($this->bkashBase() . 'checkout/payment/status', ['paymentID' => $paymentId]);
                $queryJson = $queryRes->json();
                if (is_array($queryJson) && !empty($queryJson['statusCode'])) {
                    $json = $queryJson;
                }
            }
        } catch (\Throwable $e) {
            return $this->callbackResult(false, $combinedId, $e->getMessage(), [], null, $paymentId, null, null, false, 502);
        }

        $isCompleted = is_array($json)
            && (string) ($json['statusCode'] ?? '') === '0000'
            && (string) ($json['transactionStatus'] ?? '') === 'Completed';

        if (!$isCompleted) {
            $txStatus = strtolower((string) ($json['transactionStatus'] ?? ''));
            $canFailOrder = in_array($txStatus, ['cancelled', 'failed', 'expired'], true);
            return $this->callbackResult(
                false,
                $combinedId,
                translate('bKash payment could not be completed.'),
                is_array($json) ? $this->sanitizePayload($json) : [],
                $canFailOrder ? ('fail:' . $paymentId) : null,
                $paymentId,
                null,
                null,
                $canFailOrder,
                400
            );
        }

        // Verify merchantInvoiceNumber belongs to this combined order (prevents cross-order replay)
        $invoiceNo = trim((string) ($json['merchantInvoiceNumber'] ?? ''));
        if ($invoiceNo === '' || !str_starts_with($invoiceNo, 'INV' . $combinedId . 'T')) {
            return $this->callbackResult(false, $combinedId, translate('bKash invoice reference mismatch.'), $this->sanitizePayload($json), null, $paymentId, null, null, false, 400);
        }

        $reportedCurrency = (string) ($json['currency'] ?? '');
        $reportedAmount = $json['amount'] ?? null;
        if (!$this->amountAndCurrencyMatch('bkash', $check['combined'], $reportedCurrency, $reportedAmount, $check['initiation'])) {
            return $this->callbackResult(false, $combinedId, translate('bKash amount or currency mismatch.'), $this->sanitizePayload($json), null, $paymentId, is_numeric($reportedAmount) ? (float) $reportedAmount : null, $reportedCurrency ?: null, false, 400);
        }

        $trxId = trim((string) ($json['trxID'] ?? ''));
        $eventId = $trxId !== '' ? ('trx:' . $trxId) : ('pay:' . $paymentId);

        return $this->callbackResult(
            true,
            $combinedId,
            translate('Payment received via bKash.'),
            $this->sanitizePayload($json),
            $eventId,
            $trxId ?: $paymentId,
            (float) $reportedAmount,
            strtoupper($reportedCurrency),
            false,
            200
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

    protected function nagadVerifySignature(string $plainData, string $base64Signature): bool
    {
        $key = openssl_pkey_get_public($this->nagadPublicKey());
        $sig = base64_decode($base64Signature, true);
        if (!$key || $sig === false) {
            return false;
        }
        return openssl_verify($plainData, $sig, $key, OPENSSL_ALGO_SHA256) === 1;
    }

    protected function initiateNagad(CombinedOrder $co, string $cb, array $charge): array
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
        $plainRaw = $this->nagadDecrypt((string) $data['sensitiveData']);
        if (!$this->nagadVerifySignature($plainRaw, (string) $data['signature'])) {
            throw new RuntimeException(translate('Nagad response signature verification failed.'));
        }
        $plain = json_decode($plainRaw, true);
        if (empty($plain['paymentReferenceId']) || empty($plain['challenge'])) {
            throw new RuntimeException(translate('Nagad returned an invalid response.'));
        }

        $orderSensitive = [
            'merchantId' => $merchantId,
            'orderId' => $orderId,
            'currencyCode' => '050',
            'amount' => number_format((float) $charge['amount'], 2, '.', ''),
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
        $merchantId = $this->setting('NAGAD_MERCHANT_ID', (string) env('NAGAD_MERCHANT_ID', ''));
        if ($merchantId === '') {
            return $this->callbackResult(false, $combinedId, translate('Nagad is not configured.'), [], null, null, null, null, false, 503);
        }

        $ref = trim((string) $request->query('payment_ref_id', $request->input('payment_ref_id', '')));
        if ($ref === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing Nagad payment reference id.'), [], null, null, null, null, false, 400);
        }

        // Always verify server-to-server with Nagad (never trust browser query status alone)
        try {
            $res = Http::timeout(30)->get($this->nagadHost() . 'api/dfs/verify/payment/' . rawurlencode($ref));
            $json = $res->json();
        } catch (\Throwable $e) {
            return $this->callbackResult(false, $combinedId, $e->getMessage(), [], null, $ref, null, null, false, 502);
        }

        if (!is_array($json)) {
            return $this->callbackResult(false, $combinedId, translate('Nagad verification response invalid.'), [], null, $ref, null, null, false, 502);
        }

        // Verify merchant identity
        $returnedMerchant = trim((string) ($json['merchantId'] ?? ''));
        if ($returnedMerchant === '' || !hash_equals($merchantId, $returnedMerchant)) {
            return $this->callbackResult(false, $combinedId, translate('Nagad merchant identity mismatch.'), $this->sanitizePayload($json), null, $ref, null, null, false, 400);
        }

        // Extract and validate orderId & combinedId
        $nagadOrderId = trim((string) ($json['orderId'] ?? ''));
        $additionalInfo = is_string($json['additionalMerchantInfo'] ?? null)
            ? json_decode($json['additionalMerchantInfo'], true)
            : ($json['additionalMerchantInfo'] ?? null);
        $serverCombinedId = null;
        if (is_array($additionalInfo) && isset($additionalInfo['tnx_id']) && is_numeric($additionalInfo['tnx_id'])) {
            $serverCombinedId = (int) $additionalInfo['tnx_id'];
        } elseif (preg_match('/^CO(\d+)T/', $nagadOrderId, $m)) {
            $serverCombinedId = (int) $m[1];
        }

        if ($serverCombinedId === null) {
            return $this->callbackResult(false, $combinedId, translate('Nagad verification missing order reference.'), $this->sanitizePayload($json), null, $ref, null, null, false, 400);
        }
        if ($combinedId !== null && $serverCombinedId !== $combinedId) {
            return $this->callbackResult(false, $combinedId, translate('Nagad order reference mismatch.'), $this->sanitizePayload($json), null, $ref, null, null, false, 400);
        }
        $combinedId = $serverCombinedId;

        $check = $this->resolveAndValidateOrder('nagad', $combinedId);
        if (!$check['ok'] || !$check['combined']) {
            return $this->callbackResult(false, $combinedId, $check['error'] ?? translate('Order validation failed.'), $this->sanitizePayload($json), null, $ref, null, null, false, 400);
        }

        $initiatedOrderId = (string) ($check['initiation']['transaction_id'] ?? '');
        if ($initiatedOrderId !== '' && ($nagadOrderId === '' || !hash_equals($initiatedOrderId, $nagadOrderId))) {
            return $this->callbackResult(false, $combinedId, translate('Nagad transaction reference mismatch.'), $this->sanitizePayload($json), null, $ref, null, null, false, 400);
        }

        $nagadStatus = strtolower(trim((string) ($json['status'] ?? '')));
        if ($nagadStatus !== 'success') {
            $canFailOrder = in_array($nagadStatus, ['aborted', 'failed', 'cancelled', 'expired'], true);
            return $this->callbackResult(
                false,
                $combinedId,
                translate('Nagad payment was cancelled or failed.'),
                $this->sanitizePayload($json),
                $canFailOrder ? ('fail:' . $ref . ':' . $nagadStatus) : null,
                $ref,
                null,
                null,
                $canFailOrder,
                200
            );
        }

        $reportedCurrency = (string) ($json['currencyCode'] ?? ($json['currency'] ?? ''));
        $reportedAmount = $json['amount'] ?? ($json['paymentAmount'] ?? null);
        if (!$this->amountAndCurrencyMatch('nagad', $check['combined'], $reportedCurrency, $reportedAmount, $check['initiation'])) {
            return $this->callbackResult(false, $combinedId, translate('Nagad amount or currency mismatch.'), $this->sanitizePayload($json), null, $ref, is_numeric($reportedAmount) ? (float) $reportedAmount : null, $reportedCurrency ?: null, false, 400);
        }

        $issuerRef = trim((string) ($json['issuerPaymentRefNo'] ?? ''));
        $eventId = 'ref:' . ($json['paymentRefId'] ?? $ref);

        return $this->callbackResult(
            true,
            $combinedId,
            translate('Payment received via Nagad.'),
            $this->sanitizePayload($json),
            $eventId,
            $issuerRef ?: $ref,
            (float) $reportedAmount,
            $reportedCurrency === '050' ? 'BDT' : strtoupper($reportedCurrency),
            false,
            200
        );
    }

    // -------------------------------------------------------------------- Stripe

    protected function stripeSecret(): string
    {
        return $this->setting('STRIPE_SECRET', (string) env('STRIPE_SECRET', ''));
    }

    protected function stripeWebhookSecret(): string
    {
        return $this->setting('STRIPE_WEBHOOK_SECRET', (string) env('STRIPE_WEBHOOK_SECRET', ''));
    }

    protected function initiateStripe(CombinedOrder $co, ?User $user, string $cb, array $charge): array
    {
        $currency = strtolower($charge['currency']);
        $zeroDecimal = in_array($currency, ['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'], true);
        $amount = (int) round($charge['amount'] * ($zeroDecimal ? 1 : 100));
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

    /**
     * Official Stripe Webhook HMAC-SHA256 signature verification (Stripe-Signature: t=...,v1=...).
     */
    public function verifyStripeSignature(string $rawPayload, string $signatureHeader, string $secret, ?int $now = null): bool
    {
        if ($secret === '' || trim($signatureHeader) === '') {
            return false;
        }

        $timestamp = null;
        $v1Signatures = [];
        foreach (explode(',', $signatureHeader) as $part) {
            $kv = explode('=', trim($part), 2);
            if (count($kv) !== 2) {
                continue;
            }
            if ($kv[0] === 't' && ctype_digit($kv[1])) {
                $timestamp = (int) $kv[1];
            } elseif ($kv[0] === 'v1' && $kv[1] !== '') {
                $v1Signatures[] = $kv[1];
            }
        }

        if ($timestamp === null || empty($v1Signatures)) {
            return false;
        }

        $currentTime = $now ?? time();
        if (abs($currentTime - $timestamp) > self::STRIPE_SIGNATURE_TOLERANCE_SECONDS) {
            return false;
        }

        $expected = hash_hmac('sha256', $timestamp . '.' . $rawPayload, $secret);
        foreach ($v1Signatures as $candidate) {
            if (hash_equals($expected, $candidate)) {
                return true;
            }
        }

        return false;
    }

    protected function verifyStripeWebhook(Request $request): array
    {
        $webhookSecret = $this->stripeWebhookSecret();
        if ($webhookSecret === '') {
            return $this->callbackResult(false, null, translate('Stripe webhook secret is not configured.'), [], null, null, null, null, false, 503);
        }

        $rawBody = $request->getContent();
        $sigHeader = (string) $request->header('Stripe-Signature', '');
        if (!$this->verifyStripeSignature($rawBody, $sigHeader, $webhookSecret)) {
            return $this->callbackResult(false, null, translate('Invalid Stripe webhook signature.'), [], null, null, null, null, false, 400);
        }

        $event = json_decode($rawBody, true);
        if (!is_array($event) || empty($event['id']) || empty($event['type']) || !is_array($event['data']['object'] ?? null)) {
            return $this->callbackResult(false, null, translate('Malformed Stripe webhook event.'), [], null, null, null, null, false, 400);
        }

        $eventId = 'evt:' . (string) $event['id'];
        $eventType = (string) $event['type'];
        $session = $event['data']['object'];

        $combinedId = isset($session['client_reference_id']) && is_numeric($session['client_reference_id'])
            ? (int) $session['client_reference_id']
            : null;
        $sessionId = trim((string) ($session['id'] ?? ''));

        if (in_array($eventType, ['checkout.session.expired', 'checkout.session.async_payment_failed'], true)) {
            $check = $this->resolveAndValidateOrder('stripe', $combinedId);
            return $this->callbackResult(
                false,
                $check['ok'] ? $combinedId : null,
                translate('Stripe checkout session failed or expired.'),
                $this->sanitizePayload($session),
                $eventId,
                $sessionId ?: (string) $event['id'],
                null,
                null,
                $check['ok'],
                200
            );
        }

        if (!in_array($eventType, ['checkout.session.completed', 'checkout.session.async_payment_succeeded'], true)) {
            return $this->callbackResult(false, $combinedId, translate('Stripe event ignored.'), [], $eventId, $sessionId ?: null, null, null, false, 200);
        }

        return $this->validateStripeSessionPayload($session, $combinedId, $eventId);
    }

    protected function verifyStripe(Request $request, bool $isWebhook = false): array
    {
        if ($isWebhook || $request->hasHeader('Stripe-Signature')) {
            return $this->verifyStripeWebhook($request);
        }

        $combinedId = $this->extractCombinedId($request);
        $outcome = strtolower((string) $request->query('outcome', ''));
        $sessionId = trim((string) $request->query('session_id', ''));

        if ($this->stripeSecret() === '') {
            return $this->callbackResult(false, $combinedId, translate('Stripe is not configured.'), [], null, null, null, null, false, 503);
        }

        if ($outcome === 'cancel') {
            // Do not blindly cancel an order on an anonymous ?outcome=cancel query param without verified session proof
            $check = $this->resolveAndValidateOrder('stripe', $combinedId);
            $initiatedSessionId = (string) ($check['initiation']['transaction_id'] ?? '');
            $canFailOrder = false;
            if ($check['ok'] && $initiatedSessionId !== '' && $sessionId !== '' && hash_equals($initiatedSessionId, $sessionId)) {
                $res = Http::withToken($this->stripeSecret())->timeout(30)->get(
                    'https://api.stripe.com/v1/checkout/sessions/' . rawurlencode($sessionId)
                );
                $sJson = $res->json();
                if (is_array($sJson) && in_array((string) ($sJson['status'] ?? ''), ['expired', 'open'], true) && ($sJson['payment_status'] ?? '') !== 'paid') {
                    $canFailOrder = true;
                }
            }
            return $this->callbackResult(
                false,
                $check['ok'] ? $combinedId : null,
                translate('Payment was cancelled.'),
                [],
                $canFailOrder ? ('cancel:' . $sessionId) : null,
                $sessionId ?: null,
                null,
                null,
                $canFailOrder,
                200
            );
        }

        if ($sessionId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing Stripe session id.'), [], null, null, null, null, false, 400);
        }

        $res = Http::withToken($this->stripeSecret())->timeout(30)->get(
            'https://api.stripe.com/v1/checkout/sessions/' . rawurlencode($sessionId)
        );
        $json = $res->json();
        if (!$res->successful() || !is_array($json)) {
            return $this->callbackResult(false, $combinedId, translate('Stripe session lookup failed.'), [], null, $sessionId, null, null, false, 400);
        }

        return $this->validateStripeSessionPayload($json, $combinedId, 'cs:' . $sessionId);
    }

    protected function validateStripeSessionPayload(array $json, ?int $requestedCombinedId, string $eventId): array
    {
        $sessionId = trim((string) ($json['id'] ?? ''));
        $serverCombinedId = isset($json['client_reference_id']) && is_numeric($json['client_reference_id'])
            ? (int) $json['client_reference_id']
            : null;

        if ($serverCombinedId === null) {
            return $this->callbackResult(false, $requestedCombinedId, translate('Stripe session missing order reference.'), $this->sanitizePayload($json), null, $sessionId ?: null, null, null, false, 400);
        }
        if ($requestedCombinedId !== null && $serverCombinedId !== $requestedCombinedId) {
            return $this->callbackResult(false, $requestedCombinedId, translate('Stripe order reference mismatch.'), $this->sanitizePayload($json), null, $sessionId ?: null, null, null, false, 400);
        }

        $combinedId = $serverCombinedId;
        $check = $this->resolveAndValidateOrder('stripe', $combinedId);
        if (!$check['ok'] || !$check['combined']) {
            return $this->callbackResult(false, $combinedId, $check['error'] ?? translate('Order validation failed.'), $this->sanitizePayload($json), null, $sessionId ?: null, null, null, false, 400);
        }

        $initiatedSessionId = (string) ($check['initiation']['transaction_id'] ?? '');
        if ($initiatedSessionId !== '' && ($sessionId === '' || !hash_equals($initiatedSessionId, $sessionId))) {
            return $this->callbackResult(false, $combinedId, translate('Stripe session reference mismatch.'), $this->sanitizePayload($json), null, $sessionId ?: null, null, null, false, 400);
        }

        if (($json['mode'] ?? 'payment') !== 'payment' || ($json['payment_status'] ?? '') !== 'paid') {
            return $this->callbackResult(false, $combinedId, translate('Stripe payment is not completed.'), $this->sanitizePayload($json), null, $sessionId ?: null, null, null, false, 400);
        }

        $sessionCurrency = strtoupper(trim((string) ($json['currency'] ?? '')));
        $zeroDecimal = in_array(strtolower($sessionCurrency), ['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'], true);
        $amountTotal = isset($json['amount_total']) && is_numeric($json['amount_total'])
            ? ((float) $json['amount_total'] / ($zeroDecimal ? 1 : 100))
            : null;

        if (!$this->amountAndCurrencyMatch('stripe', $check['combined'], $sessionCurrency, $amountTotal, $check['initiation'])) {
            return $this->callbackResult(false, $combinedId, translate('Stripe amount or currency mismatch.'), $this->sanitizePayload($json), null, $sessionId ?: null, $amountTotal, $sessionCurrency ?: null, false, 400);
        }

        return $this->callbackResult(
            true,
            $combinedId,
            translate('Payment received via Stripe.'),
            $this->sanitizePayload($json),
            $eventId,
            $sessionId ?: $eventId,
            (float) $amountTotal,
            $sessionCurrency,
            false,
            200
        );
    }

    // -------------------------------------------------------------------- PayPal

    protected function paypalBase(): string
    {
        return $this->flag('paypal_sandbox', true)
            ? 'https://api-m.sandbox.paypal.com'
            : 'https://api-m.paypal.com';
    }

    protected function paypalWebhookId(): string
    {
        return $this->setting('PAYPAL_WEBHOOK_ID', (string) env('PAYPAL_WEBHOOK_ID', ''));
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

    protected function initiatePaypal(CombinedOrder $co, string $cb, array $charge): array
    {
        $token = $this->paypalToken();
        $res = Http::withToken($token)->timeout(30)->post($this->paypalBase() . '/v2/checkout/orders', [
            'intent' => 'CAPTURE',
            'purchase_units' => [[
                'reference_id' => (string) $co->id,
                'custom_id' => (string) $co->id,
                'amount' => [
                    'currency_code' => $charge['currency'],
                    'value' => number_format((float) $charge['amount'], 2, '.', ''),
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

    protected function verifyPaypalWebhook(Request $request): array
    {
        if ($this->configurationError('paypal') !== null || $this->paypalWebhookId() === '') {
            return $this->callbackResult(false, null, translate('PayPal webhook verification is not configured.'), [], null, null, null, null, false, 503);
        }

        $transmissionId = trim((string) $request->header('PAYPAL-TRANSMISSION-ID', ''));
        $transmissionTime = trim((string) $request->header('PAYPAL-TRANSMISSION-TIME', ''));
        $certUrl = trim((string) $request->header('PAYPAL-CERT-URL', ''));
        $authAlgo = trim((string) $request->header('PAYPAL-AUTH-ALGO', ''));
        $transmissionSig = trim((string) $request->header('PAYPAL-TRANSMISSION-SIG', ''));

        if ($transmissionId === '' || $transmissionTime === '' || $certUrl === '' || $authAlgo === '' || $transmissionSig === '') {
            return $this->callbackResult(false, null, translate('Missing PayPal webhook signature headers.'), [], null, null, null, null, false, 400);
        }

        $parsedCert = parse_url($certUrl);
        $certHost = strtolower((string) ($parsedCert['host'] ?? ''));
        if (($parsedCert['scheme'] ?? '') !== 'https' || ($certHost !== 'api.paypal.com' && $certHost !== 'api.sandbox.paypal.com' && !str_ends_with($certHost, '.paypal.com'))) {
            return $this->callbackResult(false, null, translate('Untrusted PayPal certificate URL.'), [], null, null, null, null, false, 400);
        }

        $event = json_decode($request->getContent(), true);
        if (!is_array($event) || empty($event['id']) || empty($event['event_type'])) {
            return $this->callbackResult(false, null, translate('Malformed PayPal webhook payload.'), [], null, null, null, null, false, 400);
        }

        try {
            $token = $this->paypalToken();
            $verifyRes = Http::withToken($token)->timeout(30)->post(
                $this->paypalBase() . '/v1/notifications/verify-webhook-signature',
                [
                    'transmission_id' => $transmissionId,
                    'transmission_time' => $transmissionTime,
                    'cert_url' => $certUrl,
                    'auth_algo' => $authAlgo,
                    'transmission_sig' => $transmissionSig,
                    'webhook_id' => $this->paypalWebhookId(),
                    'webhook_event' => $event,
                ]
            );
            $verifyJson = $verifyRes->json();
        } catch (\Throwable $e) {
            return $this->callbackResult(false, null, $e->getMessage(), [], null, null, null, null, false, 502);
        }

        if (!is_array($verifyJson) || strtoupper((string) ($verifyJson['verification_status'] ?? '')) !== 'SUCCESS') {
            return $this->callbackResult(false, null, translate('Invalid PayPal webhook signature.'), [], null, null, null, null, false, 400);
        }

        $eventId = 'wh:' . (string) $event['id'];
        $eventType = strtoupper((string) $event['event_type']);
        $resource = is_array($event['resource'] ?? null) ? $event['resource'] : [];

        $refRaw = $resource['custom_id']
            ?? ($resource['purchase_units'][0]['reference_id'] ?? ($resource['purchase_units'][0]['custom_id'] ?? null));
        $combinedId = is_numeric($refRaw) && (int) $refRaw > 0 ? (int) $refRaw : null;

        if (in_array($eventType, ['PAYMENT.CAPTURE.DENIED', 'PAYMENT.CAPTURE.DECLINED', 'CHECKOUT.PAYMENT-APPROVAL.REVERSED'], true)) {
            $check = $this->resolveAndValidateOrder('paypal', $combinedId);
            return $this->callbackResult(
                false,
                $check['ok'] ? $combinedId : null,
                translate('PayPal payment failed or was denied.'),
                $this->sanitizePayload($resource),
                $eventId,
                (string) ($resource['id'] ?? $event['id']),
                null,
                null,
                $check['ok'],
                200
            );
        }

        if (!in_array($eventType, ['PAYMENT.CAPTURE.COMPLETED', 'CHECKOUT.ORDER.COMPLETED'], true)) {
            return $this->callbackResult(false, $combinedId, translate('PayPal event ignored.'), [], $eventId, (string) ($resource['id'] ?? ''), null, null, false, 200);
        }

        $check = $this->resolveAndValidateOrder('paypal', $combinedId);
        if (!$check['ok'] || !$check['combined']) {
            return $this->callbackResult(false, $combinedId, $check['error'] ?? translate('Order validation failed.'), $this->sanitizePayload($resource), null, null, null, null, false, 400);
        }

        $status = strtoupper((string) ($resource['status'] ?? ''));
        if ($status !== 'COMPLETED') {
            return $this->callbackResult(false, $combinedId, translate('PayPal payment is not completed.'), $this->sanitizePayload($resource), null, null, null, null, false, 400);
        }

        $amountObj = $resource['amount']
            ?? ($resource['purchase_units'][0]['payments']['captures'][0]['amount'] ?? ($resource['purchase_units'][0]['amount'] ?? null));
        $reportedCurrency = is_array($amountObj) ? (string) ($amountObj['currency_code'] ?? '') : '';
        $reportedAmount = is_array($amountObj) ? ($amountObj['value'] ?? null) : null;

        if (!$this->amountAndCurrencyMatch('paypal', $check['combined'], $reportedCurrency, $reportedAmount, $check['initiation'])) {
            return $this->callbackResult(false, $combinedId, translate('PayPal amount or currency mismatch.'), $this->sanitizePayload($resource), null, (string) ($resource['id'] ?? ''), is_numeric($reportedAmount) ? (float) $reportedAmount : null, $reportedCurrency ?: null, false, 400);
        }

        return $this->callbackResult(
            true,
            $combinedId,
            translate('Payment received via PayPal.'),
            $this->sanitizePayload($resource),
            $eventId,
            (string) ($resource['id'] ?? $event['id']),
            (float) $reportedAmount,
            strtoupper($reportedCurrency),
            false,
            200
        );
    }

    protected function verifyPaypal(Request $request, bool $isWebhook = false): array
    {
        if ($isWebhook || $request->hasHeader('PAYPAL-TRANSMISSION-SIG')) {
            return $this->verifyPaypalWebhook($request);
        }

        $combinedId = $this->extractCombinedId($request);
        if ($this->configurationError('paypal') !== null) {
            return $this->callbackResult(false, $combinedId, translate('PayPal is not configured.'), [], null, null, null, null, false, 503);
        }

        $outcome = strtolower((string) $request->query('outcome', ''));
        $orderId = trim((string) $request->query('token', ''));

        if ($outcome === 'cancel') {
            $check = $this->resolveAndValidateOrder('paypal', $combinedId);
            $initiatedOrderId = (string) ($check['initiation']['transaction_id'] ?? '');
            $canFailOrder = $check['ok'] && $initiatedOrderId !== '' && $orderId !== '' && hash_equals($initiatedOrderId, $orderId);
            return $this->callbackResult(
                false,
                $check['ok'] ? $combinedId : null,
                translate('Payment was cancelled.'),
                [],
                $canFailOrder ? ('cancel:' . $orderId) : null,
                $orderId ?: null,
                null,
                null,
                $canFailOrder,
                200
            );
        }

        if ($orderId === '') {
            return $this->callbackResult(false, $combinedId, translate('Missing PayPal order id.'), [], null, null, null, null, false, 400);
        }

        try {
            $token = $this->paypalToken();
            $res = Http::withToken($token)->timeout(30)->post(
                $this->paypalBase() . '/v2/checkout/orders/' . rawurlencode($orderId) . '/capture'
            );
            $json = $res->json();

            // Delayed/duplicate browser return: if PayPal says ORDER_ALREADY_CAPTURED, query the order state authoritatively
            $issue = is_array($json) ? (string) ($json['details'][0]['issue'] ?? '') : '';
            if (!$res->successful() && $issue === 'ORDER_ALREADY_CAPTURED') {
                $lookup = Http::withToken($token)->timeout(30)->get(
                    $this->paypalBase() . '/v2/checkout/orders/' . rawurlencode($orderId)
                );
                if ($lookup->successful() && is_array($lookup->json())) {
                    $json = $lookup->json();
                }
            }
        } catch (\Throwable $e) {
            return $this->callbackResult(false, $combinedId, $e->getMessage(), [], null, $orderId, null, null, false, 502);
        }

        if (!is_array($json) || strtoupper((string) ($json['status'] ?? '')) !== 'COMPLETED') {
            return $this->callbackResult(false, $combinedId, translate('PayPal payment could not be captured.'), is_array($json) ? $this->sanitizePayload($json) : [], null, $orderId, null, null, false, 400);
        }

        $unit = $json['purchase_units'][0] ?? [];
        $serverRef = $unit['reference_id'] ?? ($unit['custom_id'] ?? null);
        $serverCombinedId = is_numeric($serverRef) && (int) $serverRef > 0 ? (int) $serverRef : null;
        if ($serverCombinedId === null) {
            return $this->callbackResult(false, $combinedId, translate('PayPal response missing order reference.'), $this->sanitizePayload($json), null, $orderId, null, null, false, 400);
        }
        if ($combinedId !== null && $serverCombinedId !== $combinedId) {
            return $this->callbackResult(false, $combinedId, translate('PayPal order reference mismatch.'), $this->sanitizePayload($json), null, $orderId, null, null, false, 400);
        }
        $combinedId = $serverCombinedId;

        $check = $this->resolveAndValidateOrder('paypal', $combinedId);
        if (!$check['ok'] || !$check['combined']) {
            return $this->callbackResult(false, $combinedId, $check['error'] ?? translate('Order validation failed.'), $this->sanitizePayload($json), null, $orderId, null, null, false, 400);
        }

        $initiatedOrderId = (string) ($check['initiation']['transaction_id'] ?? '');
        if ($initiatedOrderId !== '' && !hash_equals($initiatedOrderId, $orderId)) {
            return $this->callbackResult(false, $combinedId, translate('PayPal order token mismatch.'), $this->sanitizePayload($json), null, $orderId, null, null, false, 400);
        }

        $paidAmount = $unit['payments']['captures'][0]['amount'] ?? ($unit['amount'] ?? null);
        $reportedCurrency = is_array($paidAmount) ? (string) ($paidAmount['currency_code'] ?? '') : '';
        $reportedValue = is_array($paidAmount) ? ($paidAmount['value'] ?? null) : null;

        if (!$this->amountAndCurrencyMatch('paypal', $check['combined'], $reportedCurrency, $reportedValue, $check['initiation'])) {
            return $this->callbackResult(false, $combinedId, translate('PayPal amount or currency mismatch.'), $this->sanitizePayload($json), null, $orderId, is_numeric($reportedValue) ? (float) $reportedValue : null, $reportedCurrency ?: null, false, 400);
        }

        return $this->callbackResult(
            true,
            $combinedId,
            translate('Payment received via PayPal.'),
            $this->sanitizePayload($json),
            'order:' . $orderId,
            $orderId,
            (float) $reportedValue,
            strtoupper($reportedCurrency),
            false,
            200
        );
    }

    // ------------------------------------------------------------------ callbacks & idempotency

    public function extractCombinedId(Request $request): ?int
    {
        $raw = $request->input('combined_id')
            ?? $request->input('value_b')
            ?? $request->input('value_a');
        return is_numeric($raw) && (int) $raw > 0 ? (int) $raw : null;
    }

    protected function sanitizePayload(array $payload): array
    {
        $sensitiveKeys = ['store_passwd', 'password', 'app_secret', 'client_secret', 'secret', 'access_token', 'id_token', 'authorization'];
        $clean = [];
        foreach ($payload as $k => $v) {
            if (in_array(strtolower((string) $k), $sensitiveKeys, true)) {
                $clean[$k] = '[REDACTED]';
            } elseif (is_array($v)) {
                $clean[$k] = $this->sanitizePayload($v);
            } else {
                $clean[$k] = $v;
            }
        }
        return $clean;
    }

    protected function callbackResult(
        bool $paid,
        ?int $combinedId,
        string $message,
        array $payload,
        ?string $eventId = null,
        ?string $transactionRef = null,
        ?float $amount = null,
        ?string $currency = null,
        bool $verifiedFailure = false,
        int $httpStatus = 200
    ): array {
        return [
            'paid' => $paid,
            'verified_failure' => $verifiedFailure,
            'combined_order_id' => $combinedId,
            'message' => $message,
            'payload' => $payload,
            'event_id' => $eventId,
            'transaction_ref' => $transactionRef,
            'amount' => $amount,
            'currency' => $currency,
            'http_status' => $httpStatus,
            'duplicate' => false,
        ];
    }

    /**
     * Authoritative entry point for dedicated server-to-server webhook endpoints.
     */
    public function verifyWebhook(string $gateway, Request $request): array
    {
        return $this->processGatewayEvent($gateway, $request, true);
    }

    /**
     * Verify a gateway callback (browser return or IPN/webhook). Never trusts browser parameters alone.
     */
    public function verifyCallback(string $gateway, Request $request): array
    {
        $isWebhook = strtolower((string) $request->query('outcome', '')) === 'ipn'
            || $request->hasHeader('Stripe-Signature')
            || $request->hasHeader('PAYPAL-TRANSMISSION-SIG');

        return $this->processGatewayEvent($gateway, $request, $isWebhook);
    }

    protected function processGatewayEvent(string $gateway, Request $request, bool $isWebhook): array
    {
        $eventType = $isWebhook ? 'webhook' : 'callback';
        $rawBody = $request->getContent();
        $payloadHash = hash('sha256', $rawBody !== '' ? $rawBody : json_encode($request->all()));

        $result = match ($gateway) {
            'sslcommerz' => $this->verifySslcommerz($request, $isWebhook),
            'bkash' => $this->verifyBkash($request),
            'nagad' => $this->verifyNagad($request),
            'stripe' => $this->verifyStripe($request, $isWebhook),
            'paypal' => $this->verifyPaypal($request, $isWebhook),
            default => $this->callbackResult(false, $this->extractCombinedId($request), translate('Unsupported payment gateway.'), [], null, null, null, null, false, 404),
        };

        // Rejected / unverified request: log under non-colliding rejected key so forged events
        // can NEVER poison the real provider event_id slot or cancel a legitimate pending order.
        if (!$result['paid'] && !$result['verified_failure']) {
            $this->logRejectedWebhookEvent($gateway, $eventType, $result, $payloadHash);
            return $result;
        }

        $combinedOrderId = (int) ($result['combined_order_id'] ?? 0);
        if ($combinedOrderId <= 0) {
            return $result;
        }

        $eventId = trim((string) ($result['event_id'] ?? ''));
        if ($eventId === '') {
            $eventId = ($result['paid'] ? 'paid:' : 'fail:') . $combinedOrderId . ':' . substr($payloadHash, 0, 24);
        }

        $hasEventTable = Schema::hasTable('payment_webhook_events');

        return DB::transaction(function () use ($gateway, $eventType, $eventId, $combinedOrderId, $payloadHash, $result, $hasEventTable) {
            $orders = Order::where('combined_order_id', $combinedOrderId)->lockForUpdate()->get();
            $primaryOrderId = $orders->first()?->id;

            if ($hasEventTable) {
                $existing = PaymentWebhookEvent::where('provider', $gateway)
                    ->where('event_id', $eventId)
                    ->lockForUpdate()
                    ->first();

                if ($existing) {
                    // Cross-order replay detection!
                    if ($existing->combined_order_id !== null && (int) $existing->combined_order_id !== $combinedOrderId) {
                        Log::warning('Payment webhook cross-order replay blocked', [
                            'gateway' => $gateway,
                            'event_id' => $eventId,
                            'original_combined_order_id' => $existing->combined_order_id,
                            'attempted_combined_order_id' => $combinedOrderId,
                        ]);
                        $result['paid'] = false;
                        $result['verified_failure'] = false;
                        $result['http_status'] = 409;
                        $result['message'] = translate('Payment event has already been applied to another order.');
                        return $result;
                    }

                    // Idempotent duplicate delivery for the same order
                    $result['duplicate'] = true;
                    $result['http_status'] = 200;
                    $result['paid'] = $orders->isNotEmpty() && $orders->every(fn ($o) => $o->payment_status === 'paid');
                    return $result;
                }

                try {
                    $eventRow = PaymentWebhookEvent::create([
                        'provider' => $gateway,
                        'event_id' => $eventId,
                        'transaction_ref' => $result['transaction_ref'] ?? null,
                        'combined_order_id' => $combinedOrderId,
                        'order_id' => $primaryOrderId,
                        'event_type' => $eventType,
                        'verification_status' => 'verified',
                        'processing_status' => 'processing',
                        'amount' => $result['amount'],
                        'currency' => $result['currency'],
                        'payload_hash' => $payloadHash,
                    ]);
                } catch (QueryException $e) {
                    // Concurrent duplicate insert hit the unique (provider, event_id) constraint
                    $concurrent = PaymentWebhookEvent::where('provider', $gateway)
                        ->where('event_id', $eventId)
                        ->first();
                    if ($concurrent && $concurrent->combined_order_id !== null && (int) $concurrent->combined_order_id !== $combinedOrderId) {
                        $result['paid'] = false;
                        $result['http_status'] = 409;
                        $result['message'] = translate('Payment event has already been applied to another order.');
                        return $result;
                    }
                    $result['duplicate'] = true;
                    $result['http_status'] = 200;
                    $result['paid'] = $orders->isNotEmpty() && $orders->every(fn ($o) => $o->payment_status === 'paid');
                    return $result;
                }
            } else {
                $eventRow = null;
            }

            if ($result['paid']) {
                $alreadyPaid = $orders->isNotEmpty() && $orders->every(fn ($o) => $o->payment_status === 'paid');
                if (!$alreadyPaid) {
                    $this->markCombinedOrderPaid($combinedOrderId, $gateway, $result['payload']);
                    Log::info('Payment gateway callback marked order paid', [
                        'gateway' => $gateway,
                        'combined_order_id' => $combinedOrderId,
                        'event_id' => $eventId,
                    ]);
                } else {
                    $result['duplicate'] = true;
                }
            } elseif ($result['verified_failure']) {
                $this->markCombinedOrderFailed($combinedOrderId, $gateway, $result['payload']);
            }

            if ($eventRow) {
                $eventRow->processing_status = $result['duplicate'] ? 'duplicate' : 'processed';
                $eventRow->processed_at = now();
                $eventRow->save();
            }

            return $result;
        });
    }

    protected function logRejectedWebhookEvent(string $gateway, string $eventType, array $result, string $payloadHash): void
    {
        if (!Schema::hasTable('payment_webhook_events')) {
            return;
        }

        try {
            PaymentWebhookEvent::create([
                'provider' => $gateway,
                'event_id' => 'rejected:' . substr(hash('sha256', $payloadHash . '|' . microtime(true) . '|' . Str::random(8)), 0, 48),
                'transaction_ref' => $result['transaction_ref'] ?? null,
                'combined_order_id' => $result['combined_order_id'] ?? null,
                'event_type' => $eventType,
                'verification_status' => 'rejected',
                'processing_status' => 'ignored',
                'amount' => $result['amount'] ?? null,
                'currency' => $result['currency'] ?? null,
                'payload_hash' => $payloadHash,
                'error_message' => Str::limit((string) ($result['message'] ?? 'Verification failed'), 490),
                'processed_at' => now(),
            ]);
        } catch (\Throwable) {
            // Never fail the callback response because of audit log storage.
        }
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
                $existing = json_decode((string) ($order->payment_details ?? ''), true);
                if (!is_array($existing)) {
                    $existing = [];
                }
                $order->payment_status = 'paid';
                $order->payment_details = json_encode(array_merge($existing, [
                    'gateway' => $gateway,
                    'paid_at' => now()->toDateTimeString(),
                    'late_payment' => $wasCancelled,
                    'response' => $this->sanitizePayload($payload),
                ]));
                $order->save();
                OrderDetail::where('order_id', $order->id)->update(['payment_status' => 'paid']);

                $stockService->commitOrderReservations($order);

                if ($order->user_id) {
                    $cartUserId = (int) $order->user_id;
                }
            }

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
                $existing = json_decode((string) ($order->payment_details ?? ''), true);
                if (!is_array($existing)) {
                    $existing = [];
                }
                $order->payment_status = 'failed';
                $order->delivery_status = 'cancelled';
                $order->payment_details = json_encode(array_merge($existing, [
                    'gateway' => $gateway,
                    'failed_at' => now()->toDateTimeString(),
                    'response' => $this->sanitizePayload($payload),
                ]));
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
