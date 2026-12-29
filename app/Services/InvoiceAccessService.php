<?php

namespace App\Services;

use App\Models\Currency;
use App\Models\Language;
use App\Models\Order;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\Facades\URL;
use PDF;

class InvoiceAccessService
{
    public const SIGNED_URL_TTL_MINUTES = 15;

    /**
     * Existing Spatie order permissions that grant invoice access across orders.
     */
    public const STAFF_GLOBAL_ORDER_PERMISSIONS = [
        'view_all_orders',
        'view_order_details',
        'export_order',
    ];

    /**
     * Existing Spatie scoped order permissions that grant invoice access to matching orders.
     */
    public const STAFF_SCOPED_ORDER_PERMISSIONS = [
        'view_inhouse_orders',
        'view_seller_orders',
        'view_pickup_point_orders',
        'view_all_offline_payment_orders',
        'view_all_unpaid_orders',
        'view_auction_product_orders',
        'pos_order',
    ];

    /**
     * Centralized invoice authorization check.
     * Preserves legitimate access for:
     * - Order owner (customer)
     * - Order seller (vendor)
     * - Admin / Super Admin
     * - Staff holding an existing Spatie order permission matching the order
     */
    public function canAccess(?User $user, Order $order): bool
    {
        if (!$user || !empty($user->banned)) {
            return false;
        }

        // Order owner (customer)
        if ($order->user_id !== null && (int) $order->user_id === (int) $user->id) {
            return true;
        }

        // Order seller (vendor)
        if ($order->seller_id !== null && (int) $order->seller_id === (int) $user->id) {
            return true;
        }

        // Admin / Super Admin (aligns with AuthServiceProvider Gate::before)
        if ($user->user_type === 'admin' || $user->hasRole('Super Admin')) {
            return true;
        }

        // Staff must hold an existing order permission matching this order
        if ($user->user_type === 'staff') {
            return $this->staffCanAccessOrder($user, $order);
        }

        return false;
    }

    /**
     * Check whether a staff account holds a global order-viewing permission
     * (i.e., authorized across all orders, not scoped to a subset).
     */
    public function staffHasGlobalOrderPermission(User $user): bool
    {
        if ($user->user_type === 'admin' || $user->hasRole('Super Admin')) {
            return true;
        }

        foreach (self::STAFF_GLOBAL_ORDER_PERMISSIONS as $perm) {
            if ($user->can($perm)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Check whether a staff account holds any order-related permission at all.
     * Used to reject unauthorized staff before querying order existence.
     */
    public function staffHasAnyOrderPermission(User $user): bool
    {
        if ($this->staffHasGlobalOrderPermission($user)) {
            return true;
        }

        foreach (self::STAFF_SCOPED_ORDER_PERMISSIONS as $perm) {
            if ($user->can($perm)) {
                return true;
            }
        }

        return false;
    }

    protected function staffCanAccessOrder(User $user, Order $order): bool
    {
        foreach (self::STAFF_GLOBAL_ORDER_PERMISSIONS as $perm) {
            if ($user->can($perm)) {
                return true;
            }
        }

        if ($user->can('view_inhouse_orders')) {
            $seller = $order->seller_id ? User::select(['id', 'user_type'])->find($order->seller_id) : null;
            if ($order->seller_id === null || $seller?->user_type === 'admin') {
                return true;
            }
        }

        if ($user->can('view_seller_orders')) {
            $seller = $order->seller_id ? User::select(['id', 'user_type'])->find($order->seller_id) : null;
            if ($seller !== null && $seller->user_type === 'seller') {
                return true;
            }
        }

        if ($user->can('view_pickup_point_orders') && $order->shipping_type === 'pickup_point') {
            return true;
        }

        if ($user->can('view_all_unpaid_orders') && $order->payment_status === 'unpaid') {
            return true;
        }

        if ($user->can('view_all_offline_payment_orders') && $this->isOfflinePaymentOrder($order)) {
            return true;
        }

        if ($user->can('pos_order') && ($order->order_from ?? null) === 'pos') {
            return true;
        }

        if ($user->can('view_auction_product_orders') && $order->orderDetails()->whereHas('product', fn ($q) => $q->where('auction_product', 1))->exists()) {
            return true;
        }

        return false;
    }

    /**
     * Offline/manual payment identification aligned with CheckoutController::placeOrder
     * (`payment_type` in ['offline_payment', 'bank_transfer']) and optional `manual_payment` column.
     */
    protected function isOfflinePaymentOrder(Order $order): bool
    {
        if (in_array((string) $order->payment_type, ['offline_payment', 'bank_transfer'], true)) {
            return true;
        }

        return !empty($order->getAttribute('manual_payment'));
    }

    /**
     * Deterministic non-empty binding token for an order (handles nullable orders.code safely).
     */
    public function orderBindingToken(Order $order): string
    {
        $code = trim((string) ($order->code ?? ''));
        if ($code !== '') {
            return $code;
        }

        return 'order-id-' . (int) $order->id;
    }

    /**
     * Generate a temporary Laravel signed download URL bound to order ID and order binding token.
     * Lifetime is strictly clamped to 1..15 minutes.
     *
     * @return array{url: string, expires_in: int, expires_at: string}
     */
    public function createSignedDownloadUrl(Order $order, ?int $ttlMinutes = null): array
    {
        $minutes = $ttlMinutes === null
            ? self::SIGNED_URL_TTL_MINUTES
            : max(1, min(self::SIGNED_URL_TTL_MINUTES, $ttlMinutes));

        $expiresAt = now()->addMinutes($minutes);

        $url = URL::temporarySignedRoute(
            'invoice.download',
            $expiresAt,
            [
                'order_id' => $order->id,
                'code' => $this->orderBindingToken($order),
            ]
        );

        return [
            'url' => $url,
            'expires_in' => $minutes * 60,
            'expires_at' => $expiresAt->toIso8601String(),
        ];
    }

    /**
     * Convenience helper for order serializers: returns a temporary signed URL
     * only when the requesting user is authorized for the order, never an unsigned URL.
     */
    public function signedUrlIfAuthorized(Order $order, ?User $user): ?string
    {
        if (!$this->canAccess($user, $order)) {
            return null;
        }

        return $this->createSignedDownloadUrl($order)['url'];
    }

    /**
     * Verify that the incoming request carries a valid, unexpired Laravel signature
     * bound strictly to the requested order ID and deterministic order binding token.
     */
    public function hasValidSignedOrderBinding(Request $request, Order $order): bool
    {
        if (!$request->hasValidSignature()) {
            return false;
        }

        $signedCode = (string) $request->query('code', '');
        $expectedToken = $this->orderBindingToken($order);

        if ($signedCode === '') {
            return false;
        }

        return hash_equals($expectedToken, $signedCode);
    }

    /**
     * Build a safe downloadable PDF response using the existing invoice template and
     * font/RTL logic, without exposing internal paths or unsafe filenames.
     */
    public function buildDownloadResponse(
        Order $order,
        ?string $currencyCode = null,
        ?string $languageCode = null,
        string $template = 'backend.invoices.invoice'
    ): Response {
        // Hard-lock template to the known invoice view — never accept arbitrary paths.
        if ($template !== 'backend.invoices.invoice' || !view()->exists($template)) {
            Log::error('Invoice template unavailable', ['order_id' => $order->id]);
            abort(404, 'Invoice is currently unavailable.');
        }

        $currency = $this->resolveCurrencyCode($currencyCode);
        $language = $this->resolveLanguageCode($languageCode);
        [$direction, $textAlign, $notTextAlign] = $this->resolveDirection($language);
        $fontFamily = $this->resolveFontFamily($currency, $language);

        $renderOrder = clone $order;
        if (trim((string) ($renderOrder->code ?? '')) === '') {
            $renderOrder->code = $this->orderBindingToken($order);
        }

        try {
            $pdf = PDF::loadView($template, [
                'order' => $renderOrder,
                'font_family' => $fontFamily,
                'direction' => $direction,
                'text_align' => $textAlign,
                'not_text_align' => $notTextAlign,
            ], [], []);

            $binary = (string) $pdf->output();
        } catch (\Throwable $e) {
            Log::error('Invoice PDF generation failed', [
                'order_id' => $order->id,
                'exception' => get_class($e),
            ]);
            abort(500, 'Unable to generate invoice PDF at this time.');
        }

        $safeCode = $this->sanitizeFilenameSegment((string) ($order->code ?: $order->id));
        $filename = 'order-' . $safeCode . '.pdf';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            'Content-Length' => (string) strlen($binary),
            'Cache-Control' => 'private, no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'no-referrer',
        ]);
    }

    public function sanitizeFilenameSegment(string $segment): string
    {
        $clean = preg_replace('/[^A-Za-z0-9._-]/', '-', $segment) ?? '';
        $clean = trim($clean, '.-_');

        return $clean !== '' ? substr($clean, 0, 80) : 'invoice';
    }

    protected function resolveCurrencyCode(?string $explicit = null): string
    {
        if ($explicit !== null && trim($explicit) !== '') {
            return strtoupper(trim($explicit));
        }

        if (Session::has('currency_code')) {
            return strtoupper((string) Session::get('currency_code'));
        }

        $defaultId = get_setting('system_default_currency');
        $currency = $defaultId ? Currency::find($defaultId) : Currency::where('status', 1)->first();

        return strtoupper((string) ($currency?->code ?: 'USD'));
    }

    protected function resolveLanguageCode(?string $explicit = null): string
    {
        $raw = $explicit
            ?: (string) (app()->getLocale() ?: Session::get('locale', Config::get('app.locale')));

        return Localization::normalize($raw) ?: Localization::defaultLanguage();
    }

    /**
     * @return array{0: string, 1: string, 2: string}
     */
    protected function resolveDirection(string $languageCode): array
    {
        $lang = Language::where('code', $languageCode)->first();
        if ($lang && (int) $lang->rtl === 1) {
            return ['rtl', 'right', 'left'];
        }

        return ['ltr', 'left', 'right'];
    }

    protected function resolveFontFamily(string $currencyCode, string $languageCode): string
    {
        if ($currencyCode === 'BDT' || $languageCode === 'bd') {
            return "'Hind Siliguri','freeserif'";
        }
        if ($currencyCode === 'KHR' || $languageCode === 'kh') {
            return "'Hanuman','sans-serif'";
        }
        if ($currencyCode === 'AMD') {
            return "'arnamu','sans-serif'";
        }
        if (
            in_array($currencyCode, ['AED', 'EGP', 'IQD', 'ROM', 'SDG', 'ILS'], true) ||
            in_array($languageCode, ['sa', 'ir', 'om', 'jo'], true)
        ) {
            return 'xbriyaz';
        }
        if ($currencyCode === 'THB') {
            return "'Kanit','sans-serif'";
        }
        if ($currencyCode === 'CNY' || $languageCode === 'zh') {
            return "'sun-exta','gb'";
        }
        if ($currencyCode === 'MMK' || $languageCode === 'mm') {
            return 'tharlon';
        }
        if ($languageCode === 'th') {
            return "'zawgyi-one','sans-serif'";
        }
        if ($currencyCode === 'USD') {
            return "'Roboto','sans-serif'";
        }

        return 'freeserif';
    }
}
