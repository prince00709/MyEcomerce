# Phase 1 — Group B: Secure Invoice Downloads (Task 1.3)

- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ baseline `d54241d`)
- **Date:** 30 December 2026
- **Scope:** Task 1.3 — Temporary signed invoice download URLs, centralized order/invoice authorization, legacy V2 invoice IDOR hardening, V1 controller & frontend updates, and `SecurityIdorTest` coverage.

---

## 1. Existing Architecture & Security Weaknesses Identified

Prior to Task 1.3, invoice downloads had the following verified vulnerabilities and defects:

1. **Unprotected Web Download Route (`routes/web.php`):**
   - `GET /invoice/{order_id}` (`invoice.download` → `App\Http\Controllers\InvoiceController@invoice_download`) had only `web` middleware — no `signed` middleware, no `auth` middleware, and no numeric route constraint.
   - `InvoiceController::invoice_download()` dereferenced `auth()->user()->user_type` without a null check, crashing with HTTP `500` on stateless/headless requests.
   - Every `staff` account bypassed permission checks (`in_array(auth()->user()->user_type, ['admin', 'staff'])`), regardless of Spatie order permissions.
   - Unauthorized fallback called `redirect()->route('home')`, throwing `RouteNotFoundException` because no `home` route exists in the headless backend.
   - `resources/views/errors/403.blade.php` and `404.blade.php` extend the removed legacy `frontend.layouts.app` layout, turning `403`/`404` responses on `/invoice/*` into HTTP `500` crashes.
2. **Legacy V2 API IDOR (`routes/api.php`):**
   - `GET /api/v2/invoice/download/{id}` (`App\Http\Controllers\Api\V2\InvoiceController@invoice_download`) checked `auth:sanctum` only and performed **zero** ownership or role authorization, allowing any authenticated customer to download any order's invoice by incrementing `{id}`.
3. **Permanent Unsigned Invoice URLs in Four V1 Controllers & Frontend:**
   - Four V1 controllers (`CheckoutController`, `CustomerController`, `SellerController`, `AdminOperationsController`) serialized permanent unsigned `url('/invoice/' . $order->id)` links.
   - Five Next.js order pages rendered direct `<a href={order.invoice_url}>` or hardcoded `<a href="/invoice/{id}">` links.
4. **PDF Download Implementation & Filename Safety:**
   - `niklasravnsborg\LaravelPdf\Pdf::download()` invoked mPDF's `Output($filename, 'D')` directly (writing raw PHP headers/output instead of returning a Laravel `Response`), and concatenated `$order->code` unsanitized into the filename.

---

## 2. New API Endpoint

| Field | Value |
|---|---|
| **Method & URI** | `GET /api/v1/orders/{order}/invoice-url` |
| **Route Name** | `api.v1.orders.invoice-url` |
| **Route File** | `routes/api_v1.php` |
| **Controller Action** | `App\Http\Controllers\Api\V1\InvoiceController@signedUrl` |
| **Middleware** | `api_v1`, `auth:sanctum`, `throttle:60,1` |
| **Route Constraint** | `->where('order', '[^/]+')` (strict single-segment constraint; rejects non-numeric/encoded single-segment probes with JSON `404` without broad multi-segment `.*` matching) |

### Response Format (HTTP `200`)
```json
{
  "success": true,
  "message": "Invoice download URL generated.",
  "data": {
    "order_id": 42,
    "order_code": "20261230-123456",
    "invoice_url": "https://.../invoice/42?code=20261230-123456&expires=1798575000&signature=...",
    "expires_in": 900,
    "expires_at": "2026-12-30T02:20:00+06:00"
  }
}
```
- No filesystem paths, storage paths, or template paths are exposed.
- Error codes: `401` (unauthenticated), `403` (banned user or unauthorized staff), `404` (non-numeric, non-existent, or non-owned order — uniform response prevents order existence enumeration).

---

## 3. Signed URL Generation, Expiry & Download Security

- **Service:** `App\Services\InvoiceAccessService`
- **Mechanism:** Laravel's native `URL::temporarySignedRoute('invoice.download', $expiresAt, ['order_id' => $order->id, 'code' => $this->orderBindingToken($order)])`, where `orderBindingToken()` uses the trimmed `$order->code` or deterministic `'order-id-' . $order->id` if nullable `orders.code` is empty.
- **Maximum Lifetime:** Strictly clamped to **15 minutes (`900` seconds)** (`InvoiceAccessService::SIGNED_URL_TTL_MINUTES = 15`).
- **Download Route (`routes/web.php`):**
  - `GET /invoice/{order_id}` (`invoice.download` → `App\Http\Controllers\InvoiceController@invoice_download`)
  - Middleware: `web`, `signed`, `throttle:60,1`
  - Constraint: `->whereNumber('order_id')`
- **Defense-in-Depth Validation:**
  1. `signed` middleware (`ValidateSignature`) verifies HMAC signature and expiry before any database query (eliminating existence oracles on invalid/expired links).
  2. Controller re-verifies `$request->hasValidSignature()`, numeric `order_id`, order existence, and constant-time `hash_equals($order->code, $request->query('code', ''))` order-code binding.
  3. Modifying `order_id`, `code`, `expires`, `signature`, or appending extra parameters (e.g. `?file=../../.env`) invalidates the signature → HTTP `403`.
  4. Valid signed URLs download the PDF directly without requiring a browser API session.
- **File & Header Security:**
  - Template is hard-locked to `'backend.invoices.invoice'` (never read from user input).
  - Download filename segment is sanitized (`[^A-Za-z0-9._-]` stripped/replaced) before setting `Content-Disposition: attachment; filename="order-<safeCode>.pdf"`.
  - PDF response returned as a proper Laravel `Illuminate\Http\Response` via `$pdf->output()` with headers:
    - `Content-Type: application/pdf`
    - `Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0`
    - `Pragma: no-cache`
    - `X-Content-Type-Options: nosniff`
    - `Referrer-Policy: no-referrer`
  - `App\Exceptions\Handler::renderInvoiceException()` handles `InvalidSignatureException` and `/invoice/*` HTTP errors safely (`403` / `404` / `429` / `500`) without depending on removed legacy Blade error layouts or leaking stack traces/paths.
  - Security events are logged with `user_id` / `order_id` only — signed URLs and secrets are never logged.

---

## 4. Centralized Authorization Rules (`InvoiceAccessService::canAccess`)

| Actor | Rule | Result |
|---|---|---|
| Unauthenticated | No user | Denied (`401` on V1 API, `403` on unsigned download) |
| Banned user | `$user->banned` truthy | Denied (`403`) |
| Order owner (Customer) | `(int) $order->user_id === (int) $user->id` | Allowed |
| Order seller (Vendor) | `(int) $order->seller_id === (int) $user->id` | Allowed |
| Admin / Super Admin | `$user->user_type === 'admin'` or `$user->hasRole('Super Admin')` | Allowed |
| Staff (Global order perm) | Spatie `view_all_orders`, `view_order_details`, or `export_order` | Allowed for any order |
| Staff (Scoped order perm) | Spatie `view_inhouse_orders`, `view_seller_orders`, `view_pickup_point_orders`, `view_all_unpaid_orders`, `view_all_offline_payment_orders`, `pos_order`, `view_auction_product_orders` | Allowed only when order matches permission scope |
| Staff (No order perm) | E.g. only `view_dashboard` | Denied (`403`, checked before DB existence leak) |

---

## 5. Four Relevant V1 Controllers Updated

All four V1 controllers that serialized `invoice_url` were identified via repository-wide audit and updated via constructor-injected `InvoiceAccessService`:

1. **`app/Http/Controllers/Api/V1/CheckoutController.php`** (`confirmation`)
   - *Before:* Returned permanent unsigned `url('/invoice/' . $order->id)` even to unauthenticated callers.
   - *After:* Returns `$this->invoiceAccess->signedUrlIfAuthorized($order, $request->user('sanctum') ?? $request->user())` (`null` for unauthenticated/unauthorized callers; 15-minute signed URL for authenticated owner/admin).
2. **`app/Http/Controllers/Api/V1/CustomerController.php`** (`orders`, `orderDetail`)
   - *Before:* Returned permanent unsigned `url('/invoice/' . $o->id)`.
   - *After:* Returns 15-minute signed URL via `signedUrlIfAuthorized()`.
3. **`app/Http/Controllers/Api/V1/SellerController.php`** (`orders`, `orderDetail`)
   - *Before:* Returned permanent unsigned `url('/invoice/' . $o->id)`.
   - *After:* Returns 15-minute signed URL via `signedUrlIfAuthorized()`.
4. **`app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php`** (`orders`, `orderDetail`)
   - *Before:* Returned permanent unsigned `url('/invoice/' . $o->id)` to every admin/staff caller.
   - *After:* Returns 15-minute signed URL via `signedUrlIfAuthorized()`, or `null` for staff lacking order permission.

---

## 6. Legacy Endpoint Compatibility

- **`GET /api/v2/invoice/download/{id}` (`App\Http\Controllers\Api\V2\InvoiceController@invoice_download`):**
  - Preserved for mobile app compatibility when `ENABLE_V2_MOBILE_API=true`, and hardened with `InvoiceAccessService::canAccess()` + `buildDownloadResponse()` so it cannot be abused as an IDOR bypass.
- **`App\Http\Controllers\InvoiceController::invoice_print`:**
  - Not mounted in `routes/web.php`, and hardened with `InvoiceAccessService::canAccess()`.
- **Unmounted legacy files (`routes/seller.php`, `routes/pos.php`, `routes/preorder.php`):**
  - Remain unmounted by `RouteServiceProvider` (verified in Phase 1 Group A) and untouched per Task 1.3 scope.

---

## 7. Frontend Changes

- **New Helper:** `frontend/src/lib/invoice-download.ts` (`downloadOrderInvoice(orderId, options)`):
  - Calls `GET /api/v1/orders/${orderId}/invoice-url` through `apiClient` (preserving Sanctum cookies, CSRF, locale, and currency headers).
  - Deduplicates concurrent clicks per `orderId` using an in-memory `Set<number>`.
  - Triggers a same-window attachment download (`<a href={signedUrl} download rel="noopener noreferrer">`, without `window.open()` or `target="_blank"`) compatible with the backend's `Content-Disposition: attachment` header so SPA navigation is preserved and async popup-blocker suppression is avoided.
  - Surfaces API errors cleanly via toast/alert notifications (covered by `frontend/src/test/invoice-download.test.ts`).
- **Updated Pages (zero hardcoded `/invoice/` hrefs remain):**
  1. `frontend/src/app/(admin)/admin/orders/page.tsx` (table & card views)
  2. `frontend/src/app/(admin)/admin/orders/[id]/page.tsx`
  3. `frontend/src/app/(customer)/customer/orders/page.tsx` (table, grid & kanban views)
  4. `frontend/src/app/(customer)/customer/orders/[id]/page.tsx`
  5. `frontend/src/app/(seller)/seller/orders/[id]/page.tsx`

---

## 8. Security Test Coverage (`tests/Feature/Api/V1/SecurityIdorTest.php` & `frontend/src/test/invoice-download.test.ts`)

12 automated backend feature tests executed against isolated `db_ecommerce_test` plus 4 frontend Vitest tests:
1. Unauthenticated access rejected (`401` on V1 API, `403` on unsigned download).
2. Banned user rejected (`403`).
3. Order owner generates 15-minute signed URL (`expires_in = 900`, zero path leakage) and downloads actual `%PDF-` binary with security headers without browser session auth.
4. Another customer receives uniform `404` (identical to missing order ID — zero existence enumeration) and `403` on unsigned download.
5. Seller can download own sold order invoice; another seller receives `404`.
6. Tampered signature, missing signature, invalid signature, modified `order_id`, modified `code`, injected extra query parameter, modified `expires`, cross-order URL reuse, and expired URL (`> 15 min`) all rejected with `403`.
7. Admin & staff with `view_all_orders` succeed; unprivileged staff AND scoped staff (`view_inhouse_orders`) receive uniform `403` with identical messages for out-of-scope and nonexistent order IDs (eliminating staff existence oracles).
8. Single-segment malformed & encoded traversal probes rejected (`401` unauth, `404` JSON auth); multi-segment paths do not match `api.v1.orders.invoice-url`; deleted order after signing returns safe `404`; filename sanitizer strips traversal characters; arbitrary template path blocked (`404`).
9. Legacy V2 `/api/v2/invoice/download/{id}` blocks unauthorized customer (`404`) and returns uniform `403` for unprivileged and scoped staff on existing vs nonexistent orders, while preserving owner PDF download (`200`).
10. All 4 V1 controllers emit signed URLs for authorized callers and `null` for unauthenticated/unauthorized callers.
11. Valid Laravel signed URL missing the `code` query parameter is rejected (`403`); TTL clamping enforces `1..15` minutes (`9999` → `900s`, `0` → `60s`).
12. Offline-payment staff (`view_all_offline_payment_orders`) allowed for `offline_payment` and `bank_transfer` orders and denied uniformly (`403`) on COD/missing orders; nullable `orders.code` binds deterministically via `order-id-<id>` and renders valid PDF cleanly.
13. Frontend Vitest (`invoice-download.test.ts`): verifies same-window attachment download (no `window.open` / no `target="_blank"`), concurrent duplicate-request deduplication, error handling, and invalid order ID rejection.

---

## 9. Known Limitations & Remaining Risks

1. **Guest Checkout Confirmation (`GET /api/v1/checkout/confirmation/{code}`):** Unauthenticated guests receive `invoice_url: null` so order-code guessing cannot mint signed invoice links. Authenticated customers still receive a signed invoice link. Guest-scoped proof-of-purchase invoice download (e.g. via OTP/email token) is deferred to Step 8.5 / Step 9.
2. **Bearer Capability Semantics:** By design, anyone who holds a valid unexpired signed URL can download that specific order's PDF for up to 15 minutes (standard pre-signed URL trade-off). `Referrer-Policy: no-referrer` and `Cache-Control: private, no-store` minimize accidental leakage.
3. **mPDF Rendering Engine:** Existing mPDF (`niklasravnsborg/laravel-pdf`, GPL-2.0) remains in place per roadmap; independent PDF engine evaluation (Bangla + Arabic RTL) is scheduled in a later phase.
4. **Remaining Admin V1 RBAC & Attachment Downloads:** Broader Admin V1 controller RBAC (Task 1.4) and `/aiz-uploader/download/{id}` hardening (Group F) are intentionally out of scope for Task 1.3 and tracked in their respective Phase 1 groups.
