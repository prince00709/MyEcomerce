# Complete Route Inventory (`ecommerceNext`)

- **Generated:** 30 December 2026 (Phase 1 — Group A, Task 1.1)
- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ baseline `f7c7267`)
- **Source of Truth:** Extracted directly from Laravel Router (`app('router')->getRoutes()`) + filesystem audit of `routes/*.php`, `frontend/next.config.ts`, `frontend/src/**`, `app/Services/PaymentGatewayService.php`, and `resources/views/**`.

---

## 1. Executive Summary

| Route Group | Registered Count | Source File / Package | Classification | Switch / Behavior When Disabled |
| :--- | :-: | :--- | :--- | :--- |
| **API V1 (Active Headless)** | 523 | `routes/api_v1.php` | **Active (Core)** | **Never gated** (always mounted; powers Next.js storefront, customer, seller & admin portals) |
| **Web Active Headless** | 9 | `routes/web.php` (L37–54) | **Active (Core)** | **Never gated** (`/`, `/refresh-csrf`, `/invoice/{order_id}`, `/aiz-uploader/download/{id}`, `/social-login/*`, `/email/resend`, `/verification-confirmation/{code}`) |
| **Web Legacy Payment Callbacks** | 25 | `routes/web.php` (L58–84) | **Legacy (Unused by V1)** | Gated by `ENABLE_LEGACY_WEB_ROUTES` (default `true`; returns `404` when `false`). All 5 active V1 gateways verified to use `/api/v1/payments/callback/{gateway}`. |
| **API V2 (Mobile Customer)** | 249 | `routes/api.php` | **Legacy Mobile API** | Gated by `ENABLE_V2_MOBILE_API` (default `true`; returns `404` when `false`). Zero references from Next.js frontend. |
| **API V2 Seller (Mobile Seller)** | 88 | `routes/api_seller.php` | **Legacy Mobile API** | Gated by `ENABLE_V2_MOBILE_API` (default `true`; returns `404` when `false`). Zero references from Next.js frontend. |
| **Vendor Auto-Registered** | 22 | `sanctum`, `myfatoorah`, `payku`, `apple`, `debugbar`, `ignition` | **Mixed (Framework + Legacy Vendor)** | `sanctum` active; `myfatoorah` (5) removed in Phase 2; `payku` (6) removed in Step 9; `debugbar`/`ignition` dev-only. |
| **Total Registered** | **916** | **4 mounted files + vendor providers** | — | — |

### Key Findings Verified During Audit
1. **Active Payment Gateways (`PaymentGatewayService.php` verified):** All 5 active online gateways (`sslcommerz`, `bkash`, `nagad`, `stripe`, `paypal`) build their initiate/success/fail/cancel/IPN URLs strictly from `/api/v1/payments/callback/{gateway}` (`PaymentCallbackController@handle`). Zero active gateways depend on `routes/web.php` legacy payment routes.
2. **Next.js Proxy Rewrites (`frontend/next.config.ts`):** Only 4 prefixes are proxied to Laravel: `/api/v1/:path*`, `/sanctum/:path*`, `/invoice/:path*`, and `/social-login/:path*`. Zero references exist in `frontend/src/**` or `resources/views/**` to `/api/v2/*` or legacy `web.php` payment routes.
3. **Route Caching Closures Converted (Task 1.2):** 4 Closure routes (`GET /`, `GET /refresh-csrf`, `GET /api/v2/google-recaptcha`, `GET /api/{fallbackPlaceholder}`) prevented `php artisan route:cache` from succeeding; converted to `HeadlessStatusController@status` (named `headless.status`), `HeadlessStatusController@refreshCsrf` (named `csrf.refresh`), `LegacyRouteHelperController@googleRecaptcha`, and `LegacyRouteHelperController@fallback` without changing responses.
4. **Legacy Controller Side-Effect Discovered:** `app/Http/Controllers/Payment/SslcommerzController.php:20` executes a top-level `session_start();` outside its class definition. Loading that controller via CLI reflection throws `Session cannot be started after headers have already been sent`. Setting `ENABLE_LEGACY_WEB_ROUTES=false` prevents it from being registered.
5. **Existing API Fallback Behavior (`routes/api.php`):**
   - With `ENABLE_V2_MOBILE_API=true` (default), `routes/api.php` registers `Route::fallback` (`GET /api/{fallbackPlaceholder}` → `App\Http\Controllers\Api\V2\LegacyRouteHelperController@fallback`) under the `api` middleware group (which includes `EnsureSystemKey`). As a result, unmatched `GET /api/*` requests (including unmatched `/api/v1/*`) may be intercepted by the V2 fallback/middleware rather than returning Laravel's default 404 response.
   - With `ENABLE_V2_MOBILE_API=false`, `routes/api.php` (including `Route::fallback`) is not mounted, so Laravel handles unmatched API requests with its normal HTTP `404` response.
   - This is pre-existing behavior from `routes/api.php`, not a new behavior or bug introduced by Phase 1 Group A.

---

## 2. Active Web Routes (`routes/web.php` — Always Mounted)

| Method | URI | Controller / Action | Middleware | Auth | Consumers | Classification | Disabled Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | `App\Http\Controllers\Api\V1\HeadlessStatusController@status` | `web` | Public / None | Health checks / backend root probes (route name: `headless.status`) | Active | Never disabled (always active) |
| `GET` | `/refresh-csrf` | `App\Http\Controllers\Api\V1\HeadlessStatusController@refreshCsrf` | `web` | Public / None | CSRF token refresh clients (route name: `csrf.refresh`) | Active | Never disabled (always active) |
| `GET` | `/invoice/{order_id}` | `App\Http\Controllers\InvoiceController@invoice_download` | `web, signed, throttle:60,1` | Signed URL (Group B) | Next.js Customer/Admin/Seller order invoice download via temporary signed URL | Active (Secured in Group B) | Never disabled (always active) |
| `GET` | `/aiz-uploader/download/{id}` | `App\Http\Controllers\Api\V1\MediaDownloadController@download` | `web` | Public / None | Attachment download link (independent V1 controller, path-confined in Group G) | Active (Replaced in Group G) | Never disabled (always active) |
| `GET` | `/social-login/redirect/{provider}` | `App\Http\Controllers\Api\V1\SocialAuthController@redirectToProvider` | `web` | Public / None | Next.js OAuth redirect via `next.config.ts` rewrite | Active (Replaced in Group G) | Never disabled (always active) |
| `GET` | `/social-login/{provider}/callback` | `App\Http\Controllers\Api\V1\SocialAuthController@handleProviderCallback` | `web` | Public / None | External OAuth providers (Google/Facebook/Twitter) | Active (Replaced in Group G) | Never disabled (always active) |
| `POST` | `/apple-callback` | `App\Http\Controllers\Api\V1\SocialAuthController@handleAppleCallback` | `web` | Public / None | Sign in with Apple OAuth callback | Active (Replaced in Group G) | Never disabled (always active) |
| `GET` | `/email/resend` | `App\Http\Controllers\Api\V1\EmailVerificationController@resend` | `web, throttle:6,1` | Authenticated | Email verification resend flow | Active (Replaced in Group G) | Never disabled (always active) |
| `GET` | `/verification-confirmation/{code}` | `App\Http\Controllers\Api\V1\EmailVerificationController@confirm` | `web, throttle:10,1` | Public / Single-use code | Email verification link clicked from user inbox | Active (Replaced in Group G) | Never disabled (always active) |

## 3. Legacy Web Payment Callbacks (`routes/web.php` — Gated by `ENABLE_LEGACY_WEB_ROUTES`)

| Method | URI | Controller / Action | Middleware | Consumers | Classification | Behavior When `ENABLE_LEGACY_WEB_ROUTES=false` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/paypal/payment/done` | `App\Http\Controllers\Payment\PaypalController@getDone` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET` | `/paypal/payment/cancel` | `App\Http\Controllers\Payment\PaypalController@getCancel` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/stripe/success` | `App\Http\Controllers\Payment\StripeController@success` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/stripe/cancel` | `App\Http\Controllers\Payment\StripeController@cancel` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/tap/callback` | `App\Http\Controllers\Payment\TapController@callback` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET` | `/paystack/payment/callback` | `App\Http\Controllers\Payment\PaystackController@handleGatewayCallback` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `POST` | `/razorpay/pay-with-razorpay` | `App\Http\Controllers\Payment\RazorpayController@payment` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `POST` | `/sslcommerz/success` | `App\Http\Controllers\Payment\SslcommerzController@success` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `POST` | `/sslcommerz/fail` | `App\Http\Controllers\Payment\SslcommerzController@fail` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `POST` | `/sslcommerz/cancel` | `App\Http\Controllers\Payment\SslcommerzController@cancel` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `POST` | `/sslcommerz/ipn` | `App\Http\Controllers\Payment\SslcommerzController@ipn` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET` | `/bkash/callback` | `App\Http\Controllers\Payment\BkashController@callback` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET` | `/nagad/callback` | `App\Http\Controllers\Payment\NagadController@verify` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/paymob/callback` | `App\Http\Controllers\Payment\PaymobController@callback` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/iyzico/payment/callback/{payment_type}/{amount?}/{payment_method?}/{combined_order_id?}/{customer_package_id?}/{seller_package_id?}` | `App\Http\Controllers\Payment\IyzicoController@callback` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/mercadopago/payment/done` | `App\Http\Controllers\Payment\MercadopagoController@paymentstatus` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/payhere/checkout/notify` | `App\Http\Controllers\Payment\PayhereController@checkout_notify` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET` | `/instamojo/payment/pay-success` | `App\Http\Controllers\Payment\InstamojoController@success` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `POST` | `/aamarpay/success` | `App\Http\Controllers\Payment\AamarpayController@success` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `POST` | `/aamarpay/fail` | `App\Http\Controllers\Payment\AamarpayController@fail` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/ngenius/cart_payment_callback` | `App\Http\Controllers\Payment\NgeniusController@cart_payment_callback` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/vogue-pay/success/{id}` | `App\Http\Controllers\Payment\VoguepayController@paymentSuccess` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/vogue-pay/failure/{id}` | `App\Http\Controllers\Payment\VoguepayController@paymentFailure` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET` | `/payku/callback/{id}` | `App\Http\Controllers\Payment\PaykuController@callback` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/authorizenet/cardtype` | `App\Http\Controllers\Payment\AuthorizenetController@cardType` | `web` | None in Next.js or `PaymentGatewayService` (only old Blade checkout / pre-headless gateway configs) | Legacy Payment Callback | Route unregistered → HTTP `404` |

## 4. Vendor Auto-Registered Routes

| Method | URI | Controller / Action | Middleware | Classification | Plan Disposition |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/myfatoorah` | `App\Http\Controllers\MyFatoorahController@index` | `—` | Legacy Vendor (GPL-3.0) | Remove package in Phase 2 (`R4`) |
| `GET` | `/myfatoorah/process` | `App\Http\Controllers\MyFatoorahController@process` | `—` | Legacy Vendor (GPL-3.0) | Remove package in Phase 2 (`R4`) |
| `GET` | `/myfatoorah/callback` | `App\Http\Controllers\MyFatoorahController@callback` | `—` | Legacy Vendor (GPL-3.0) | Remove package in Phase 2 (`R4`) |
| `GET` | `/myfatoorah/checkout` | `App\Http\Controllers\MyFatoorahController@checkout` | `—` | Legacy Vendor (GPL-3.0) | Remove package in Phase 2 (`R4`) |
| `POST` | `/myfatoorah/webhook` | `App\Http\Controllers\MyFatoorahController@webhook` | `—` | Legacy Vendor (GPL-3.0) | Remove package in Phase 2 (`R4`) |
| `GET` | `/_debugbar/open` | `Fruitcake\LaravelDebugbar\Controllers\OpenHandlerController@handle` | `Fruitcake\LaravelDebugbar\Middleware\DebugbarEnabled, Fruitcake\LaravelDebugbar\Middleware\StopRecordingTelescope` | Dev Only (APP_DEBUG) | Keep / Dev-only |
| `DELETE` | `/_debugbar/cache` | `Fruitcake\LaravelDebugbar\Controllers\CacheController@delete` | `Fruitcake\LaravelDebugbar\Middleware\DebugbarEnabled, Fruitcake\LaravelDebugbar\Middleware\StopRecordingTelescope` | Dev Only (APP_DEBUG) | Keep / Dev-only |
| `POST` | `/_debugbar/queries/explain` | `Fruitcake\LaravelDebugbar\Controllers\QueriesController@explain` | `Fruitcake\LaravelDebugbar\Middleware\DebugbarEnabled, Fruitcake\LaravelDebugbar\Middleware\StopRecordingTelescope` | Dev Only (APP_DEBUG) | Keep / Dev-only |
| `GET` | `/_debugbar/clockwork/{id}` | `Fruitcake\LaravelDebugbar\Controllers\OpenHandlerController@clockwork` | `Fruitcake\LaravelDebugbar\Middleware\DebugbarEnabled, Fruitcake\LaravelDebugbar\Middleware\StopRecordingTelescope` | Dev Only (APP_DEBUG) | Keep / Dev-only |
| `GET` | `/_debugbar/assets` | `Fruitcake\LaravelDebugbar\Controllers\AssetController@getAssets` | `Fruitcake\LaravelDebugbar\Middleware\DebugbarEnabled, Fruitcake\LaravelDebugbar\Middleware\StopRecordingTelescope` | Dev Only (APP_DEBUG) | Keep / Dev-only |
| `GET` | `/apple/redirect` | `GeneaLabs\LaravelSignInWithApple\Http\Controllers\AppleSignInController@redirect` | `web` | Vendor OAuth (Apple) | Keep / Dev-only |
| `POST` | `/apple/callback` | `GeneaLabs\LaravelSignInWithApple\Http\Controllers\AppleSignInController@callback` | `web` | Vendor OAuth (Apple) | Keep / Dev-only |
| `GET` | `/sanctum/csrf-cookie` | `Laravel\Sanctum\Http\Controllers\CsrfCookieController@show` | `web` | Active (Sanctum SPA CSRF) | Keep (Active) |
| `POST` | `/` | `SebaCarrasco93\LaravelPayku\Http\Controllers\PaykuController@create` | `—` | Legacy Vendor (Unused) | Remove package in Step 9 (`R10`) |
| `GET` | `/return/{order}` | `SebaCarrasco93\LaravelPayku\Http\Controllers\PaykuController@return` | `—` | Legacy Vendor (Unused) | Remove package in Step 9 (`R10`) |
| `GET` | `/notify/{order}` | `SebaCarrasco93\LaravelPayku\Http\Controllers\PaykuController@notify` | `—` | Legacy Vendor (Unused) | Remove package in Step 9 (`R10`) |
| `POST` | `/payku` | `SebaCarrasco93\LaravelPayku\Http\Controllers\PaykuController@create` | `—` | Legacy Vendor (Unused) | Remove package in Step 9 (`R10`) |
| `GET` | `/payku/return/{order}` | `SebaCarrasco93\LaravelPayku\Http\Controllers\PaykuController@return` | `—` | Legacy Vendor (Unused) | Remove package in Step 9 (`R10`) |
| `GET` | `/payku/notify/{order}` | `SebaCarrasco93\LaravelPayku\Http\Controllers\PaykuController@notify` | `—` | Legacy Vendor (Unused) | Remove package in Step 9 (`R10`) |
| `GET` | `/_ignition/health-check` | `Spatie\LaravelIgnition\Http\Controllers\HealthCheckController` | `Spatie\LaravelIgnition\Http\Middleware\RunnableSolutionsEnabled` | Dev Only (APP_DEBUG) | Keep / Dev-only |
| `POST` | `/_ignition/execute-solution` | `Spatie\LaravelIgnition\Http\Controllers\ExecuteSolutionController` | `Spatie\LaravelIgnition\Http\Middleware\RunnableSolutionsEnabled` | Dev Only (APP_DEBUG) | Keep / Dev-only |
| `POST` | `/_ignition/update-config` | `Spatie\LaravelIgnition\Http\Controllers\UpdateConfigController` | `Spatie\LaravelIgnition\Http\Middleware\RunnableSolutionsEnabled` | Dev Only (APP_DEBUG) | Keep / Dev-only |

## 5. Active API V1 Routes (`routes/api_v1.php` — 523 Routes, Always Mounted)

*Consumers: Next.js Storefront (`(storefront)`), Customer Portal (`(customer)`), Seller Portal (`(seller)`), Admin Portal (`(admin)`), and external payment gateway callbacks (`/api/v1/payments/callback/{gateway}`).*

| Method | URI | Controller / Action | Middleware | Auth | Role / Module / Perm | Classification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/bootstrap` | `App\Http\Controllers\Api\V1\BootstrapController@index` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/locale` | `App\Http\Controllers\Api\V1\BootstrapController@setLocale` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/currency` | `App\Http\Controllers\Api\V1\BootstrapController@setCurrency` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/ai/status` | `App\Http\Controllers\Api\V1\AiAssistantController@status` | `api_v1, module:ai.assistant` | Public / None | —Module: ai.assistant | Active V1 |
| `GET` | `/api/v1/ai/conversations` | `App\Http\Controllers\Api\V1\AiAssistantController@listConversations` | `api_v1, module:ai.assistant, throttle:60,1` | Public / None | —Module: ai.assistant | Active V1 |
| `POST` | `/api/v1/ai/conversations` | `App\Http\Controllers\Api\V1\AiAssistantController@createConversation` | `api_v1, module:ai.assistant, throttle:30,1` | Public / None | —Module: ai.assistant | Active V1 |
| `GET` | `/api/v1/ai/conversations/{uuid}` | `App\Http\Controllers\Api\V1\AiAssistantController@showConversation` | `api_v1, module:ai.assistant, throttle:60,1` | Public / None | —Module: ai.assistant | Active V1 |
| `DELETE` | `/api/v1/ai/conversations/{uuid}` | `App\Http\Controllers\Api\V1\AiAssistantController@deleteConversation` | `api_v1, module:ai.assistant, throttle:30,1` | Public / None | —Module: ai.assistant | Active V1 |
| `POST` | `/api/v1/ai/conversations/{uuid}/messages` | `App\Http\Controllers\Api\V1\AiAssistantController@sendMessage` | `api_v1, module:ai.assistant, throttle:20,1` | Public / None | —Module: ai.assistant | Active V1 |
| `POST` | `/api/v1/ai/conversations/{uuid}/messages/stream` | `App\Http\Controllers\Api\V1\AiAssistantController@streamMessage` | `api_v1, module:ai.assistant, throttle:20,1` | Public / None | —Module: ai.assistant | Active V1 |
| `POST` | `/api/v1/ai/identify-image` | `App\Http\Controllers\Api\V1\AiAssistantController@identifyImage` | `api_v1, module:ai.assistant, throttle:12,1` | Public / None | —Module: ai.assistant | Active V1 |
| `POST` | `/api/v1/ai/compatibility/explain` | `App\Http\Controllers\Api\V1\AiAssistantController@explainCompatibility` | `api_v1, module:ai.assistant, throttle:20,1` | Public / None | —Module: ai.assistant | Active V1 |
| `POST` | `/api/v1/ai/compare/explain` | `App\Http\Controllers\Api\V1\AiAssistantController@explainComparison` | `api_v1, module:ai.assistant, throttle:20,1` | Public / None | —Module: ai.assistant | Active V1 |
| `GET` | `/api/v1/ai/garages/recommend` | `App\Http\Controllers\Api\V1\AiAssistantController@recommendGarages` | `api_v1, module:ai.assistant, throttle:30,1` | Public / None | —Module: ai.assistant | Active V1 |
| `POST` | `/api/v1/ai/recommendations/{id}/click` | `App\Http\Controllers\Api\V1\AiAssistantController@trackRecommendationClick` | `api_v1, module:ai.assistant, throttle:60,1` | Public / None | —Module: ai.assistant | Active V1 |
| `GET` | `/api/v1/geo/countries` | `App\Http\Controllers\Api\V1\ExtendedPortalController@countries` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/geo/countries/{countryId}/states` | `App\Http\Controllers\Api\V1\ExtendedPortalController@states` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/geo/states/{stateId}/cities` | `App\Http\Controllers\Api\V1\ExtendedPortalController@cities` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/auth/login` | `App\Http\Controllers\Api\V1\AuthController@login` | `api_v1, throttle:30,1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/auth/register` | `App\Http\Controllers\Api\V1\AuthController@register` | `api_v1, throttle:20,1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/auth/register-b2b` | `App\Http\Controllers\Api\V1\AuthController@registerB2B` | `api_v1, throttle:20,1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/auth/forgot-password` | `App\Http\Controllers\Api\V1\AuthController@forgotPassword` | `api_v1, throttle:10,1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/auth/reset-password` | `App\Http\Controllers\Api\V1\AuthController@resetPassword` | `api_v1, throttle:10,1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/auth/me` | `App\Http\Controllers\Api\V1\AuthController@me` | `api_v1, auth:sanctum` | Sanctum Token/Cookie | — | Active V1 |
| `POST` | `/api/v1/auth/logout` | `App\Http\Controllers\Api\V1\AuthController@logout` | `api_v1, auth:sanctum` | Sanctum Token/Cookie | — | Active V1 |
| `POST` | `/api/v1/auth/stop-impersonation` | `App\Http\Controllers\Api\V1\AuthController@stopImpersonation` | `api_v1, auth:sanctum` | Sanctum Token/Cookie | — | Active V1 |
| `GET` | `/api/v1/homepage` | `App\Http\Controllers\Api\V1\HomepageController@index` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/newsletter/subscribe` | `App\Http\Controllers\Api\V1\HomepageController@subscribe` | `api_v1, module:newsletter` | Public / None | —Module: newsletter | Active V1 |
| `POST` | `/api/v1/contact` | `App\Http\Controllers\Api\V1\HomepageController@contact` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/pages/{slug}` | `App\Http\Controllers\Api\V1\HomepageController@page` | `api_v1, module:cms.pages` | Public / None | —Module: cms.pages | Active V1 |
| `GET` | `/api/v1/blogs` | `App\Http\Controllers\Api\V1\HomepageController@blogs` | `api_v1, module:blog` | Public / None | —Module: blog | Active V1 |
| `GET` | `/api/v1/blogs/{slug}` | `App\Http\Controllers\Api\V1\HomepageController@blogDetail` | `api_v1, module:blog` | Public / None | —Module: blog | Active V1 |
| `GET` | `/api/v1/flash-deals` | `App\Http\Controllers\Api\V1\HomepageController@flashDeals` | `api_v1, module:flash_deals` | Public / None | —Module: flash_deals | Active V1 |
| `GET` | `/api/v1/flash-deals/{slug}` | `App\Http\Controllers\Api\V1\HomepageController@flashDealDetail` | `api_v1, module:flash_deals` | Public / None | —Module: flash_deals | Active V1 |
| `GET` | `/api/v1/todays-deal` | `App\Http\Controllers\Api\V1\ExtendedPortalController@todaysDeal` | `api_v1, module:flash_deals` | Public / None | —Module: flash_deals | Active V1 |
| `GET` | `/api/v1/coupons` | `App\Http\Controllers\Api\V1\ExtendedPortalController@publicCoupons` | `api_v1, module:coupons` | Public / None | —Module: coupons | Active V1 |
| `GET` | `/api/v1/sellers` | `App\Http\Controllers\Api\V1\HomepageController@sellers` | `api_v1, module:sellers` | Public / None | —Module: sellers | Active V1 |
| `GET` | `/api/v1/shops` | `App\Http\Controllers\Api\V1\HomepageController@sellers` | `api_v1, module:sellers` | Public / None | —Module: sellers | Active V1 |
| `POST` | `/api/v1/shops/register` | `App\Http\Controllers\Api\V1\ExtendedPortalController@registerSeller` | `api_v1, throttle:15,1, module:sellers` | Public / None | —Module: sellers | Active V1 |
| `GET` | `/api/v1/shops/{slug}` | `App\Http\Controllers\Api\V1\HomepageController@shopDetail` | `api_v1, module:sellers` | Public / None | —Module: sellers | Active V1 |
| `GET` | `/api/v1/seo/sitemap` | `App\Http\Controllers\Api\V1\HomepageController@seoSitemap` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/feeds/meta-catalog.{format}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@metaCatalogPublicFeed` | `api_v1, module:meta_catalog` | Public / None | —Module: meta_catalog | Active V1 |
| `GET` | `/api/v1/orders/track` | `App\Http\Controllers\Api\V1\ExtendedPortalController@trackOrderGet` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/vehicles/makes` | `App\Http\Controllers\Api\V1\VehicleController@makes` | `api_v1, module:vehicle` | Public / None | —Module: vehicle | Active (Removed in Phase 2) |
| `GET` | `/api/v1/vehicles/makes/{makeId}/models` | `App\Http\Controllers\Api\V1\VehicleController@models` | `api_v1, module:vehicle` | Public / None | —Module: vehicle | Active (Removed in Phase 2) |
| `GET` | `/api/v1/vehicles/models/{modelId}/years` | `App\Http\Controllers\Api\V1\VehicleController@years` | `api_v1, module:vehicle` | Public / None | —Module: vehicle | Active (Removed in Phase 2) |
| `GET` | `/api/v1/vehicles/models/{modelId}/engines` | `App\Http\Controllers\Api\V1\VehicleController@engines` | `api_v1, module:vehicle` | Public / None | —Module: vehicle | Active (Removed in Phase 2) |
| `POST` | `/api/v1/vehicles/select` | `App\Http\Controllers\Api\V1\VehicleController@selectVehicle` | `api_v1, module:vehicle` | Public / None | —Module: vehicle | Active (Removed in Phase 2) |
| `GET` | `/api/v1/categories` | `App\Http\Controllers\Api\V1\CatalogController@categories` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/categories/{slug}` | `App\Http\Controllers\Api\V1\CatalogController@categoryDetail` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/brands` | `App\Http\Controllers\Api\V1\CatalogController@brands` | `api_v1, module:catalog.brands` | Public / None | —Module: catalog.brands | Active V1 |
| `GET` | `/api/v1/products/search` | `App\Http\Controllers\Api\V1\CatalogController@search` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/products/suggestions` | `App\Http\Controllers\Api\V1\CatalogController@suggestions` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/products/compare` | `App\Http\Controllers\Api\V1\ExtendedPortalController@compareByIds` | `api_v1, module:catalog.compare` | Public / None | —Module: catalog.compare | Active V1 |
| `GET` | `/api/v1/products/{slug}` | `App\Http\Controllers\Api\V1\CatalogController@productDetail` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/products/{slug}/variant-price` | `App\Http\Controllers\Api\V1\CatalogController@variantPrice` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/products/{slug}/queries` | `App\Http\Controllers\Api\V1\CatalogController@submitQuery` | `api_v1, auth:sanctum, module:product_queries` | Sanctum Token/Cookie | —Module: product_queries | Active V1 |
| `GET` | `/api/v1/bundles` | `App\Http\Controllers\Api\V1\GroupProductController@index` | `api_v1, module:products.groups` | Public / None | —Module: products.groups | Active V1 |
| `GET` | `/api/v1/bundles/{slug}` | `App\Http\Controllers\Api\V1\GroupProductController@show` | `api_v1, module:products.groups` | Public / None | —Module: products.groups | Active V1 |
| `POST` | `/api/v1/bundles/{slug}/price` | `App\Http\Controllers\Api\V1\GroupProductController@price` | `api_v1, module:products.groups` | Public / None | —Module: products.groups | Active V1 |
| `GET` | `/api/v1/compare` | `App\Http\Controllers\Api\V1\CatalogController@compareList` | `api_v1, module:catalog.compare` | Public / None | —Module: catalog.compare | Active V1 |
| `POST` | `/api/v1/compare/toggle` | `App\Http\Controllers\Api\V1\CatalogController@toggleCompare` | `api_v1, module:catalog.compare` | Public / None | —Module: catalog.compare | Active V1 |
| `POST` | `/api/v1/compare/reset` | `App\Http\Controllers\Api\V1\CatalogController@resetCompare` | `api_v1, module:catalog.compare` | Public / None | —Module: catalog.compare | Active V1 |
| `GET` | `/api/v1/b2b/groups` | `App\Http\Controllers\Api\V1\B2BController@customerGroups` | `api_v1, module:wholesale` | Public / None | —Module: wholesale | Active V1 |
| `GET` | `/api/v1/b2b/quick-order/samples` | `App\Http\Controllers\Api\V1\B2BController@quickOrderSamples` | `api_v1, module:wholesale, module:quick_order` | Public / None | —Module: wholesale | Active V1 |
| `GET` | `/api/v1/b2b/quick-order/lookup` | `App\Http\Controllers\Api\V1\B2BController@quickOrderLookup` | `api_v1, module:wholesale, module:quick_order` | Public / None | —Module: wholesale | Active V1 |
| `POST` | `/api/v1/b2b/quick-order/add-bulk` | `App\Http\Controllers\Api\V1\B2BController@quickOrderAddBulk` | `api_v1, module:wholesale, module:quick_order` | Public / None | —Module: wholesale | Active V1 |
| `POST` | `/api/v1/b2b/rfq` | `App\Http\Controllers\Api\V1\B2BController@storeRfq` | `api_v1, module:wholesale, module:b2b_rfq` | Public / None | —Module: wholesale | Active V1 |
| `GET` | `/api/v1/cart` | `App\Http\Controllers\Api\V1\CartController@index` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/cart/items` | `App\Http\Controllers\Api\V1\CartController@addItem` | `api_v1, module:orders` | Public / None | —Module: orders | Active V1 |
| `PATCH` | `/api/v1/cart/items/{id}` | `App\Http\Controllers\Api\V1\CartController@updateItem` | `api_v1, module:orders` | Public / None | —Module: orders | Active V1 |
| `DELETE` | `/api/v1/cart/items/{id}` | `App\Http\Controllers\Api\V1\CartController@removeItem` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/cart/bundles` | `App\Http\Controllers\Api\V1\GroupProductController@addToCart` | `api_v1, module:products.groups, module:orders` | Public / None | —Module: products.groups | Active V1 |
| `DELETE` | `/api/v1/cart/bundles/{hash}` | `App\Http\Controllers\Api\V1\GroupProductController@removeFromCart` | `api_v1` | Public / None | — | Active V1 |
| `DELETE` | `/api/v1/cart/clear` | `App\Http\Controllers\Api\V1\CartController@clear` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/cart/coupon` | `App\Http\Controllers\Api\V1\CartController@applyCoupon` | `api_v1, module:coupons` | Public / None | —Module: coupons | Active V1 |
| `DELETE` | `/api/v1/cart/coupon` | `App\Http\Controllers\Api\V1\CartController@removeCoupon` | `api_v1` | Public / None | — | Active V1 |
| `GET|POST` | `/api/v1/payments/callback/{gateway}` | `App\Http\Controllers\Api\V1\PaymentCallbackController@handle` | `api_v1` | Public / None | — | Active Payment Webhook/Return (5 Gateways) |
| `GET` | `/api/v1/checkout/summary` | `App\Http\Controllers\Api\V1\CheckoutController@summary` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/checkout/locations/states/{countryId}` | `App\Http\Controllers\Api\V1\CheckoutController@states` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/checkout/locations/cities/{stateId}` | `App\Http\Controllers\Api\V1\CheckoutController@cities` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/checkout/locations/cities-by-country/{countryId}` | `App\Http\Controllers\Api\V1\CheckoutController@citiesByCountry` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/checkout/locations/areas/{cityId}` | `App\Http\Controllers\Api\V1\CheckoutController@areas` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/checkout/locations/districts/{cityId}` | `App\Http\Controllers\Api\V1\CheckoutController@districts` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/checkout/place-order` | `App\Http\Controllers\Api\V1\CheckoutController@placeOrder` | `api_v1, module:orders` | Public / None | —Module: orders | Active V1 |
| `GET` | `/api/v1/checkout/confirmation/{code}` | `App\Http\Controllers\Api\V1\CheckoutController@confirmation` | `api_v1` | Public / None | — | Active V1 |
| `POST` | `/api/v1/checkout/track-order` | `App\Http\Controllers\Api\V1\CheckoutController@trackOrder` | `api_v1` | Public / None | — | Active V1 |
| `GET` | `/api/v1/uploads` | `App\Http\Controllers\Api\V1\UploadController@index` | `api_v1, auth:sanctum` | Sanctum Token/Cookie | — | Active V1 |
| `POST` | `/api/v1/uploads` | `App\Http\Controllers\Api\V1\UploadController@store` | `api_v1, auth:sanctum` | Sanctum Token/Cookie | — | Active V1 |
| `DELETE` | `/api/v1/uploads/{id}` | `App\Http\Controllers\Api\V1\UploadController@destroy` | `api_v1, auth:sanctum` | Sanctum Token/Cookie | — | Active V1 |
| `GET` | `/api/v1/customer/dashboard` | `App\Http\Controllers\Api\V1\CustomerController@dashboard` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `GET` | `/api/v1/customer/wallet` | `App\Http\Controllers\Api\V1\CustomerController@wallet` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `GET` | `/api/v1/customer/orders` | `App\Http\Controllers\Api\V1\CustomerController@orders` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `GET` | `/api/v1/customer/orders/{id}` | `App\Http\Controllers\Api\V1\CustomerController@orderDetail` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `POST` | `/api/v1/customer/orders/{id}/cancel` | `App\Http\Controllers\Api\V1\CustomerController@cancelOrder` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `POST` | `/api/v1/customer/orders/{id}/reorder` | `App\Http\Controllers\Api\V1\CustomerController@reorder` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `GET` | `/api/v1/customer/addresses` | `App\Http\Controllers\Api\V1\CustomerController@addresses` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `POST` | `/api/v1/customer/addresses` | `App\Http\Controllers\Api\V1\CustomerController@storeAddress` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `PUT` | `/api/v1/customer/addresses/{id}` | `App\Http\Controllers\Api\V1\CustomerController@updateAddress` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `POST` | `/api/v1/customer/addresses/{id}/default` | `App\Http\Controllers\Api\V1\CustomerController@setDefaultAddress` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `DELETE` | `/api/v1/customer/addresses/{id}` | `App\Http\Controllers\Api\V1\CustomerController@deleteAddress` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `GET` | `/api/v1/customer/wishlist` | `App\Http\Controllers\Api\V1\CustomerController@wishlist` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:catalog.wishlist` | Sanctum Token/Cookie | Role: customer; Module: catalog.wishlist | Active V1 |
| `POST` | `/api/v1/customer/wishlist/toggle` | `App\Http\Controllers\Api\V1\CustomerController@toggleWishlist` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:catalog.wishlist` | Sanctum Token/Cookie | Role: customer; Module: catalog.wishlist | Active V1 |
| `GET` | `/api/v1/customer/wishlists` | `App\Http\Controllers\Api\V1\CustomerController@wishlist` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:catalog.wishlist` | Sanctum Token/Cookie | Role: customer; Module: catalog.wishlist | Active V1 |
| `POST` | `/api/v1/customer/wishlists/toggle` | `App\Http\Controllers\Api\V1\CustomerController@toggleWishlist` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:catalog.wishlist` | Sanctum Token/Cookie | Role: customer; Module: catalog.wishlist | Active V1 |
| `GET` | `/api/v1/customer/reviews` | `App\Http\Controllers\Api\V1\CustomerController@reviews` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:catalog.reviews` | Sanctum Token/Cookie | Role: customer; Module: catalog.reviews | Active V1 |
| `POST` | `/api/v1/customer/reviews` | `App\Http\Controllers\Api\V1\CustomerController@submitReview` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:catalog.reviews` | Sanctum Token/Cookie | Role: customer; Module: catalog.reviews | Active V1 |
| `GET` | `/api/v1/customer/rfqs` | `App\Http\Controllers\Api\V1\CustomerController@rfqs` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:b2b_rfq` | Sanctum Token/Cookie | Role: customer; Module: b2b_rfq | Active V1 |
| `GET` | `/api/v1/customer/conversations` | `App\Http\Controllers\Api\V1\CustomerController@conversations` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:conversations` | Sanctum Token/Cookie | Role: customer; Module: conversations | Active V1 |
| `POST` | `/api/v1/customer/conversations` | `App\Http\Controllers\Api\V1\CustomerController@startConversation` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:conversations` | Sanctum Token/Cookie | Role: customer; Module: conversations | Active V1 |
| `GET` | `/api/v1/customer/conversations/{id}/messages` | `App\Http\Controllers\Api\V1\CustomerController@conversationMessages` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:conversations` | Sanctum Token/Cookie | Role: customer; Module: conversations | Active V1 |
| `POST` | `/api/v1/customer/conversations/{id}/messages` | `App\Http\Controllers\Api\V1\CustomerController@sendMessage` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:conversations` | Sanctum Token/Cookie | Role: customer; Module: conversations | Active V1 |
| `GET` | `/api/v1/customer/support-tickets` | `App\Http\Controllers\Api\V1\CustomerController@supportTickets` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:support_tickets` | Sanctum Token/Cookie | Role: customer; Module: support_tickets | Active V1 |
| `GET` | `/api/v1/customer/support-tickets/{id}` | `App\Http\Controllers\Api\V1\ExtendedPortalController@customerTicketDetail` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:support_tickets` | Sanctum Token/Cookie | Role: customer; Module: support_tickets | Active V1 |
| `POST` | `/api/v1/customer/support-tickets` | `App\Http\Controllers\Api\V1\CustomerController@storeSupportTicket` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:support_tickets` | Sanctum Token/Cookie | Role: customer; Module: support_tickets | Active V1 |
| `POST` | `/api/v1/customer/support-tickets/{id}/reply` | `App\Http\Controllers\Api\V1\CustomerController@replySupportTicket` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:support_tickets` | Sanctum Token/Cookie | Role: customer; Module: support_tickets | Active V1 |
| `GET` | `/api/v1/customer/queries` | `App\Http\Controllers\Api\V1\CustomerController@queries` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:product_queries` | Sanctum Token/Cookie | Role: customer; Module: product_queries | Active V1 |
| `GET` | `/api/v1/customer/club-points` | `App\Http\Controllers\Api\V1\CustomerController@clubPoints` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:club_point` | Sanctum Token/Cookie | Role: customer; Module: club_point | Active V1 |
| `GET` | `/api/v1/customer/notifications` | `App\Http\Controllers\Api\V1\CustomerController@notifications` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `POST` | `/api/v1/customer/notifications/read-all` | `App\Http\Controllers\Api\V1\CustomerController@markNotificationsRead` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `GET` | `/api/v1/customer/refunds` | `App\Http\Controllers\Api\V1\ExtendedPortalController@customerRefunds` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `POST` | `/api/v1/customer/refunds` | `App\Http\Controllers\Api\V1\ExtendedPortalController@storeCustomerRefund` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:refund_request` | Sanctum Token/Cookie | Role: customer; Module: refund_request | Active V1 |
| `GET` | `/api/v1/customer/followed-sellers` | `App\Http\Controllers\Api\V1\ExtendedPortalController@followedSellers` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:sellers` | Sanctum Token/Cookie | Role: customer; Module: sellers | Active V1 |
| `POST` | `/api/v1/customer/followed-sellers/{shopId}/toggle` | `App\Http\Controllers\Api\V1\ExtendedPortalController@toggleFollowSeller` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:sellers` | Sanctum Token/Cookie | Role: customer; Module: sellers | Active V1 |
| `GET` | `/api/v1/customer/affiliate` | `App\Http\Controllers\Api\V1\ExtendedPortalController@customerAffiliate` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:affiliate_system` | Sanctum Token/Cookie | Role: customer; Module: affiliate_system | Active V1 |
| `POST` | `/api/v1/customer/affiliate/apply` | `App\Http\Controllers\Api\V1\ExtendedPortalController@applyAffiliate` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:affiliate_system` | Sanctum Token/Cookie | Role: customer; Module: affiliate_system | Active V1 |
| `POST` | `/api/v1/customer/affiliate/withdraw` | `App\Http\Controllers\Api\V1\ExtendedPortalController@withdrawAffiliate` | `api_v1, auth:sanctum, api_v1_role:customer,seller, module:affiliate_system` | Sanctum Token/Cookie | Role: customer; Module: affiliate_system | Active V1 |
| `PUT` | `/api/v1/customer/profile` | `App\Http\Controllers\Api\V1\CustomerController@updateProfile` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `POST` | `/api/v1/customer/change-password` | `App\Http\Controllers\Api\V1\CustomerController@changePassword` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `PUT` | `/api/v1/customer/password` | `App\Http\Controllers\Api\V1\CustomerController@changePassword` | `api_v1, auth:sanctum, api_v1_role:customer,seller` | Sanctum Token/Cookie | Role: customer | Active V1 |
| `GET` | `/api/v1/seller/dashboard` | `App\Http\Controllers\Api\V1\SellerController@dashboard` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/products/meta` | `App\Http\Controllers\Api\V1\SellerController@productMeta` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/products` | `App\Http\Controllers\Api\V1\SellerController@products` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/products/{id}` | `App\Http\Controllers\Api\V1\SellerController@showProduct` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/products` | `App\Http\Controllers\Api\V1\SellerController@storeProduct` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/products/bulk-action` | `App\Http\Controllers\Api\V1\SellerController@bulkProductAction` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `PUT` | `/api/v1/seller/products/{id}` | `App\Http\Controllers\Api\V1\SellerController@updateProduct` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/products/{id}/toggle-published` | `App\Http\Controllers\Api\V1\ExtendedPortalController@toggleSellerProductPublished` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/products/{id}/duplicate` | `App\Http\Controllers\Api\V1\ExtendedPortalController@duplicateSellerProduct` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `DELETE` | `/api/v1/seller/products/{id}` | `App\Http\Controllers\Api\V1\SellerController@deleteProduct` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/orders` | `App\Http\Controllers\Api\V1\SellerController@orders` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/orders/{id}` | `App\Http\Controllers\Api\V1\SellerController@orderDetail` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `PUT|PATCH` | `/api/v1/seller/orders/{id}/status` | `App\Http\Controllers\Api\V1\SellerController@updateOrderStatus` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/earnings` | `App\Http\Controllers\Api\V1\SellerController@earnings` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/financial-history` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerFinancialHistory` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/withdrawals` | `App\Http\Controllers\Api\V1\SellerController@withdrawals` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/withdrawals` | `App\Http\Controllers\Api\V1\SellerController@storeWithdrawal` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `DELETE` | `/api/v1/seller/withdrawals/{id}` | `App\Http\Controllers\Api\V1\SellerController@cancelWithdrawal` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/reviews` | `App\Http\Controllers\Api\V1\SellerController@reviews` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/queries` | `App\Http\Controllers\Api\V1\SellerController@queries` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/queries/{id}/reply` | `App\Http\Controllers\Api\V1\SellerController@replyQuery` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/coupons` | `App\Http\Controllers\Api\V1\SellerController@coupons` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:coupons` | Sanctum Token/Cookie | Role: seller; Module: coupons | Active V1 |
| `POST` | `/api/v1/seller/coupons` | `App\Http\Controllers\Api\V1\SellerController@storeCoupon` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:coupons` | Sanctum Token/Cookie | Role: seller; Module: coupons | Active V1 |
| `PUT` | `/api/v1/seller/coupons/{id}` | `App\Http\Controllers\Api\V1\SellerController@updateCoupon` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:coupons` | Sanctum Token/Cookie | Role: seller; Module: coupons | Active V1 |
| `POST` | `/api/v1/seller/coupons/{id}/toggle-status` | `App\Http\Controllers\Api\V1\SellerController@toggleCouponStatus` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:coupons` | Sanctum Token/Cookie | Role: seller; Module: coupons | Active V1 |
| `DELETE` | `/api/v1/seller/coupons/{id}` | `App\Http\Controllers\Api\V1\SellerController@deleteCoupon` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:coupons` | Sanctum Token/Cookie | Role: seller; Module: coupons | Active V1 |
| `GET` | `/api/v1/seller/shop` | `App\Http\Controllers\Api\V1\SellerController@shopSettings` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `PUT` | `/api/v1/seller/shop` | `App\Http\Controllers\Api\V1\SellerController@updateShopSettings` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/conversations` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerConversations` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:conversations` | Sanctum Token/Cookie | Role: seller; Module: conversations | Active V1 |
| `GET` | `/api/v1/seller/conversations/{id}/messages` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerConversationMessages` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:conversations` | Sanctum Token/Cookie | Role: seller; Module: conversations | Active V1 |
| `POST` | `/api/v1/seller/conversations/{id}/messages` | `App\Http\Controllers\Api\V1\ExtendedPortalController@replySellerConversation` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:conversations` | Sanctum Token/Cookie | Role: seller; Module: conversations | Active V1 |
| `GET` | `/api/v1/seller/support-tickets` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerTickets` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:support_tickets` | Sanctum Token/Cookie | Role: seller; Module: support_tickets | Active V1 |
| `GET` | `/api/v1/seller/support-tickets/{id}` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerTicketDetail` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:support_tickets` | Sanctum Token/Cookie | Role: seller; Module: support_tickets | Active V1 |
| `POST` | `/api/v1/seller/support-tickets` | `App\Http\Controllers\Api\V1\ExtendedPortalController@storeSellerTicket` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:support_tickets` | Sanctum Token/Cookie | Role: seller; Module: support_tickets | Active V1 |
| `POST` | `/api/v1/seller/support-tickets/{id}/reply` | `App\Http\Controllers\Api\V1\ExtendedPortalController@replySellerTicket` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:support_tickets` | Sanctum Token/Cookie | Role: seller; Module: support_tickets | Active V1 |
| `GET` | `/api/v1/seller/notifications` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerNotifications` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/notifications/read-all` | `App\Http\Controllers\Api\V1\ExtendedPortalController@markSellerNotificationsRead` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/verification` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerVerification` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:sellers.verification` | Sanctum Token/Cookie | Role: seller; Module: sellers.verification | Active V1 |
| `POST` | `/api/v1/seller/verification` | `App\Http\Controllers\Api\V1\ExtendedPortalController@submitSellerVerification` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:sellers.verification` | Sanctum Token/Cookie | Role: seller; Module: sellers.verification | Active V1 |
| `GET` | `/api/v1/seller/profile` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerProfile` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `PUT` | `/api/v1/seller/profile` | `App\Http\Controllers\Api\V1\ExtendedPortalController@updateSellerProfile` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `POST` | `/api/v1/seller/change-password` | `App\Http\Controllers\Api\V1\ExtendedPortalController@changeSellerPassword` | `api_v1, auth:sanctum, api_v1_role:seller,admin` | Sanctum Token/Cookie | Role: seller | Active V1 |
| `GET` | `/api/v1/seller/pos/products` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerPosProducts` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:pos` | Sanctum Token/Cookie | Role: seller; Module: pos | Active V1 |
| `POST` | `/api/v1/seller/pos/orders` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerPosPlaceOrder` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:pos, module:orders` | Sanctum Token/Cookie | Role: seller; Module: pos | Active V1 |
| `GET` | `/api/v1/seller/packages` | `App\Http\Controllers\Api\V1\ExtendedPortalController@sellerPackages` | `api_v1, auth:sanctum, api_v1_role:seller,admin, module:seller_subscription` | Sanctum Token/Cookie | Role: seller; Module: seller_subscription | Active V1 |
| `GET` | `/api/v1/admin/dashboard` | `App\Http\Controllers\Api\V1\Admin\AdminDashboardController@overview` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/reports` | `App\Http\Controllers\Api\V1\Admin\AdminDashboardController@reports` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/summary` | `App\Http\Controllers\Api\V1\Admin\AdminDashboardController@reports` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/filters-meta` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@filtersMeta` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/earning-payout` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@earningPayout` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/earning-payout/net-sales` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@netSales` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/earning-payout/payouts` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@payoutsBreakdown` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/earning-payout/sale-analytic` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@saleAnalytic` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/earning-payout/payout-analytic` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@payoutAnalytic` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/inhouse-sales` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@inhouseSales` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/seller-sales` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@sellerSales` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/stock` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@stockReport` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/wishlist` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@wishlistReport` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/user-searches` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@userSearches` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/commission-history` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@commissionHistory` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/reports/orders-analytics` | `App\Http\Controllers\Api\V1\Admin\AdminReportController@ordersAnalytics` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:reports` | Sanctum Token/Cookie | Role: admin; Module: reports | Active V1 |
| `GET` | `/api/v1/admin/products` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@products` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `GET` | `/api/v1/admin/products/meta` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@productMeta` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `POST` | `/api/v1/admin/products/bulk-action` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@bulkProductAction` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `GET` | `/api/v1/admin/products/stock` | `App\Http\Controllers\Api\V1\Admin\AdminStockController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.stock` | Sanctum Token/Cookie | Role: admin; Module: products.stock | Active V1 |
| `GET` | `/api/v1/admin/products/stock/history` | `App\Http\Controllers\Api\V1\Admin\AdminStockController@history` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.stock` | Sanctum Token/Cookie | Role: admin; Module: products.stock | Active V1 |
| `POST` | `/api/v1/admin/products/stock/{id}/adjust` | `App\Http\Controllers\Api\V1\Admin\AdminStockController@adjust` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.stock` | Sanctum Token/Cookie | Role: admin; Module: products.stock | Active V1 |
| `POST` | `/api/v1/admin/products/stock/{id}/threshold` | `App\Http\Controllers\Api\V1\Admin\AdminStockController@updateThreshold` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.stock` | Sanctum Token/Cookie | Role: admin; Module: products.stock | Active V1 |
| `POST` | `/api/v1/admin/products/stock/{id}/tracking` | `App\Http\Controllers\Api\V1\Admin\AdminStockController@toggleTracking` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.stock` | Sanctum Token/Cookie | Role: admin; Module: products.stock | Active V1 |
| `GET` | `/api/v1/admin/group-products` | `App\Http\Controllers\Api\V1\Admin\AdminGroupProductController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.groups` | Sanctum Token/Cookie | Role: admin; Module: products.groups | Active V1 |
| `GET` | `/api/v1/admin/group-products/meta` | `App\Http\Controllers\Api\V1\Admin\AdminGroupProductController@meta` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.groups` | Sanctum Token/Cookie | Role: admin; Module: products.groups | Active V1 |
| `GET` | `/api/v1/admin/group-products/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminGroupProductController@show` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.groups` | Sanctum Token/Cookie | Role: admin; Module: products.groups | Active V1 |
| `POST` | `/api/v1/admin/group-products` | `App\Http\Controllers\Api\V1\Admin\AdminGroupProductController@store` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.groups` | Sanctum Token/Cookie | Role: admin; Module: products.groups | Active V1 |
| `PUT` | `/api/v1/admin/group-products/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminGroupProductController@update` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.groups` | Sanctum Token/Cookie | Role: admin; Module: products.groups | Active V1 |
| `POST` | `/api/v1/admin/group-products/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminGroupProductController@toggle` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.groups` | Sanctum Token/Cookie | Role: admin; Module: products.groups | Active V1 |
| `DELETE` | `/api/v1/admin/group-products/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminGroupProductController@destroy` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products.groups` | Sanctum Token/Cookie | Role: admin; Module: products.groups | Active V1 |
| `GET` | `/api/v1/admin/products/bulk-import/meta` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@bulkImportMeta` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.bulk_tools` | Sanctum Token/Cookie | Role: admin; Module: catalog.bulk_tools | Active V1 |
| `GET` | `/api/v1/admin/products/bulk-import/template` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@bulkImportTemplate` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.bulk_tools` | Sanctum Token/Cookie | Role: admin; Module: catalog.bulk_tools | Active V1 |
| `GET` | `/api/v1/admin/products/bulk-import/reference/{type}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@bulkImportReference` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.bulk_tools` | Sanctum Token/Cookie | Role: admin; Module: catalog.bulk_tools | Active V1 |
| `POST` | `/api/v1/admin/products/bulk-import` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@bulkImport` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.bulk_tools` | Sanctum Token/Cookie | Role: admin; Module: catalog.bulk_tools | Active V1 |
| `GET` | `/api/v1/admin/products/bulk-export/count` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@bulkExportCount` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.bulk_tools` | Sanctum Token/Cookie | Role: admin; Module: catalog.bulk_tools | Active V1 |
| `GET` | `/api/v1/admin/products/bulk-export` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@bulkExport` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.bulk_tools` | Sanctum Token/Cookie | Role: admin; Module: catalog.bulk_tools | Active V1 |
| `GET` | `/api/v1/admin/products/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@showProduct` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `POST` | `/api/v1/admin/products` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@storeProduct` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `POST` | `/api/v1/admin/products/{id}/duplicate` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@duplicateProduct` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `PUT` | `/api/v1/admin/products/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateProduct` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `PATCH` | `/api/v1/admin/products/{id}/flags` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@updateProductFlag` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `POST` | `/api/v1/admin/products/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleProductField` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `DELETE` | `/api/v1/admin/products/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@deleteProduct` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:products` | Sanctum Token/Cookie | Role: admin; Module: products | Active V1 |
| `GET` | `/api/v1/admin/categories/discounts` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@categoryDiscounts` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.categories` | Sanctum Token/Cookie | Role: admin; Module: catalog.categories | Active V1 |
| `POST` | `/api/v1/admin/categories/discounts` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@setCategoryDiscount` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.categories` | Sanctum Token/Cookie | Role: admin; Module: catalog.categories | Active V1 |
| `GET` | `/api/v1/admin/categories` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@categories` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.categories` | Sanctum Token/Cookie | Role: admin; Module: catalog.categories | Active V1 |
| `POST` | `/api/v1/admin/categories` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@storeCategory` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.categories` | Sanctum Token/Cookie | Role: admin; Module: catalog.categories | Active V1 |
| `PUT` | `/api/v1/admin/categories/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@updateCategory` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.categories` | Sanctum Token/Cookie | Role: admin; Module: catalog.categories | Active V1 |
| `DELETE` | `/api/v1/admin/categories/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@deleteCategory` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.categories` | Sanctum Token/Cookie | Role: admin; Module: catalog.categories | Active V1 |
| `GET` | `/api/v1/admin/meta-catalog/summary` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@metaCatalogSummary` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:meta_catalog` | Sanctum Token/Cookie | Role: admin; Module: meta_catalog | Active V1 |
| `GET` | `/api/v1/admin/meta-catalog/download/{format}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController@metaCatalogDownload` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:meta_catalog` | Sanctum Token/Cookie | Role: admin; Module: meta_catalog | Active V1 |
| `GET` | `/api/v1/admin/brands` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@brands` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.brands` | Sanctum Token/Cookie | Role: admin; Module: catalog.brands | Active V1 |
| `POST` | `/api/v1/admin/brands` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@storeBrand` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.brands` | Sanctum Token/Cookie | Role: admin; Module: catalog.brands | Active V1 |
| `PUT` | `/api/v1/admin/brands/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@updateBrand` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.brands` | Sanctum Token/Cookie | Role: admin; Module: catalog.brands | Active V1 |
| `DELETE` | `/api/v1/admin/brands/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@deleteBrand` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.brands` | Sanctum Token/Cookie | Role: admin; Module: catalog.brands | Active V1 |
| `GET` | `/api/v1/admin/attributes` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@attributes` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.attributes` | Sanctum Token/Cookie | Role: admin; Module: catalog.attributes | Active V1 |
| `POST` | `/api/v1/admin/attributes` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeAttribute` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.attributes` | Sanctum Token/Cookie | Role: admin; Module: catalog.attributes | Active V1 |
| `POST` | `/api/v1/admin/attributes/{id}/values` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeAttributeValue` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.attributes` | Sanctum Token/Cookie | Role: admin; Module: catalog.attributes | Active V1 |
| `DELETE` | `/api/v1/admin/attributes/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteAttribute` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.attributes` | Sanctum Token/Cookie | Role: admin; Module: catalog.attributes | Active V1 |
| `POST` | `/api/v1/admin/colors` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeColor` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.attributes` | Sanctum Token/Cookie | Role: admin; Module: catalog.attributes | Active V1 |
| `DELETE` | `/api/v1/admin/colors/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteColor` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.attributes` | Sanctum Token/Cookie | Role: admin; Module: catalog.attributes | Active V1 |
| `GET` | `/api/v1/admin/reviews` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@reviews` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.reviews` | Sanctum Token/Cookie | Role: admin; Module: catalog.reviews | Active V1 |
| `POST` | `/api/v1/admin/reviews/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleReview` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:catalog.reviews` | Sanctum Token/Cookie | Role: admin; Module: catalog.reviews | Active V1 |
| `GET` | `/api/v1/admin/vehicles/makes` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@vehicleMakes` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:vehicle` | Sanctum Token/Cookie | Role: admin; Module: vehicle | Active (Removed in Phase 2) |
| `POST` | `/api/v1/admin/vehicles/makes` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@storeVehicleMake` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:vehicle` | Sanctum Token/Cookie | Role: admin; Module: vehicle | Active (Removed in Phase 2) |
| `PUT` | `/api/v1/admin/vehicles/makes/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@updateVehicleMake` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:vehicle` | Sanctum Token/Cookie | Role: admin; Module: vehicle | Active (Removed in Phase 2) |
| `DELETE` | `/api/v1/admin/vehicles/makes/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@deleteVehicleMake` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:vehicle` | Sanctum Token/Cookie | Role: admin; Module: vehicle | Active (Removed in Phase 2) |
| `POST` | `/api/v1/admin/vehicles/makes/{makeId}/models` | `App\Http\Controllers\Api\V1\Admin\AdminCatalogController@storeVehicleModel` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:vehicle` | Sanctum Token/Cookie | Role: admin; Module: vehicle | Active (Removed in Phase 2) |
| `GET` | `/api/v1/admin/orders` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@orders` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/orders/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@orderDetail` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT|PATCH` | `/api/v1/admin/orders/{id}/status` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateOrderStatus` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/orders/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@deleteOrder` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/customers` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@customers` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/customers` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@storeCustomer` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/customers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@showCustomer` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/customers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateCustomer` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/customers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@deleteCustomer` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/customers/{id}/toggle-ban` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@toggleCustomerBan` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/customers/{id}/ban` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@toggleCustomerBan` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/customers/{id}/impersonate` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@impersonateCustomer` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/sellers` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@store` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/bulk-action` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@bulkAction` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/sellers/payouts` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@payouts` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/sellers/commission-settings` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@commissionSettings` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/commission-settings` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@updateCommissionSettings` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/sellers/seller-type-commissions` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@sellerTypeCommissions` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/seller-type-commissions` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@updateSellerTypeCommissions` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/sellers/category-commissions` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@categoryCommissions` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/category-commissions/{categoryId}` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@updateCategoryCommission` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/sellers/verification-form` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@getVerificationForm` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/verification-form` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@saveVerificationForm` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/sellers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@show` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/sellers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@update` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/sellers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@destroy` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PATCH` | `/api/v1/admin/sellers/{id}/approval` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateSellerApproval` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/verify` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@verifySellerAlias` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/approve-registration` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@approveRegistration` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/toggle-ban` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@toggleBan` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/toggle-suspicious` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@toggleSuspicious` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/impersonate` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@impersonate` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/rating-followers` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@updateRatingFollowers` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/commission` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@updateSellerCommission` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/sellers/{id}/pay` | `App\Http\Controllers\Api\V1\Admin\AdminSellerController@paySeller` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/withdrawals` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@withdrawals` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/withdrawals/{id}/approve` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@approveWithdrawal` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/payout-requests` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@withdrawals` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/payout-requests/{id}/approve` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@approveWithdrawal` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/ecomercenext/homepage` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@homepageConfig` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/ecomercenext/homepage-sections` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@homepageSectionsList` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/ecomercenext/homepage/sections/reorder` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@reorderHomepageSections` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/ecomercenext/homepage/sections/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateHomepageSection` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/ecomercenext/homepage-sections/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateHomepageSection` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/ecomercenext/homepage/banners` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@storeTopBanner` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/ecomercenext/homepage/banners/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateTopBanner` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/ecomercenext/homepage/banners/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@deleteTopBanner` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/ecomercenext/homepage/testimonials` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@storeTestimonial` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/ecomercenext/homepage/testimonials/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateTestimonial` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/ecomercenext/homepage/testimonials/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@deleteTestimonial` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/ecomercenext/homepage/partners` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@storePartner` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/ecomercenext/homepage/partners/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updatePartner` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/ecomercenext/homepage/partners/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@deletePartner` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/ecomercenext/b2b` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@b2bOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `GET` | `/api/v1/admin/ecomercenext/b2b-accounts` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@b2bAccountsList` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `POST|PATCH` | `/api/v1/admin/ecomercenext/b2b/accounts/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateB2BAccount` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `POST|PATCH` | `/api/v1/admin/ecomercenext/b2b-accounts/{id}/status` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateB2BAccount` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `GET` | `/api/v1/admin/ecomercenext/rfqs` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@rfqsList` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `POST` | `/api/v1/admin/ecomercenext/rfqs` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@storeRfq` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `PUT|PATCH` | `/api/v1/admin/ecomercenext/b2b/rfqs/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateRfq` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `PUT|PATCH` | `/api/v1/admin/ecomercenext/rfqs/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@updateRfq` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `DELETE` | `/api/v1/admin/ecomercenext/rfqs/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminOperationsController@deleteRfq` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:b2b_rfq` | Sanctum Token/Cookie | Role: admin; Module: b2b_rfq | Active V1 |
| `GET` | `/api/v1/admin/settings` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@settings` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/settings` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@updateSettings` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/settings/reveal-secret` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@revealSecret` | `api_v1, auth:sanctum, api_v1_role:admin,staff, throttle:30,1` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/settings/test-smtp` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@testSmtp` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/select-homepage` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getSelectHomepage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/select-homepage` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateSelectHomepage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/select-header` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getSelectHeader` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/select-header` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateSelectHeader` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/homepage-settings` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getHomepageSettings` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/homepage-settings` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateHomepageSettings` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/auth-layout` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getAuthLayout` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/auth-layout` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateAuthLayout` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/header` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getHeader` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/header` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateHeader` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/header-menu` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getHeaderMenu` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/header-menu` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateHeaderMenu` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/footer` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getFooter` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/footer` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateFooter` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/appearance` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getAppearance` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/appearance` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updateAppearance` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/pages` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getPages` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/website/pages` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@storePage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/website/pages/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@updatePage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/website/pages/{id}/draft` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@savePageDraft` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/website/pages/{id}/revisions` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@getPageRevisions` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/website/pages/{id}/revisions/{revisionId}/restore` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@restorePageRevision` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/website/pages/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController@deletePage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/marketing` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@marketing` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:marketing` | Sanctum Token/Cookie | Role: admin; Module: marketing | Active V1 |
| `GET` | `/api/v1/admin/marketing/affiliate` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@affiliateOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:affiliate_system` | Sanctum Token/Cookie | Role: admin; Module: affiliate_system | Active V1 |
| `PUT` | `/api/v1/admin/marketing/affiliate/config` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateAffiliateConfig` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:affiliate_system` | Sanctum Token/Cookie | Role: admin; Module: affiliate_system | Active V1 |
| `GET` | `/api/v1/admin/marketing/club-points` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@clubPointsOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:club_point` | Sanctum Token/Cookie | Role: admin; Module: club_point | Active V1 |
| `PUT` | `/api/v1/admin/marketing/club-points/config` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateClubPointConfig` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:club_point` | Sanctum Token/Cookie | Role: admin; Module: club_point | Active V1 |
| `POST` | `/api/v1/admin/marketing/club-points/award` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@awardClubPoints` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:club_point` | Sanctum Token/Cookie | Role: admin; Module: club_point | Active V1 |
| `POST` | `/api/v1/admin/marketing/club-points/{id}/redeem` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@redeemClubPoint` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:club_point` | Sanctum Token/Cookie | Role: admin; Module: club_point | Active V1 |
| `POST` | `/api/v1/admin/marketing/bulk-action` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@bulkMarketingAction` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/coupons` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@coupons` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:coupons` | Sanctum Token/Cookie | Role: admin; Module: coupons | Active V1 |
| `POST` | `/api/v1/admin/coupons` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeCoupon` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:coupons` | Sanctum Token/Cookie | Role: admin; Module: coupons | Active V1 |
| `PUT` | `/api/v1/admin/coupons/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateCoupon` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:coupons` | Sanctum Token/Cookie | Role: admin; Module: coupons | Active V1 |
| `POST` | `/api/v1/admin/coupons/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleCoupon` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:coupons` | Sanctum Token/Cookie | Role: admin; Module: coupons | Active V1 |
| `POST` | `/api/v1/admin/coupons/{id}/duplicate` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@duplicateCoupon` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:coupons` | Sanctum Token/Cookie | Role: admin; Module: coupons | Active V1 |
| `DELETE` | `/api/v1/admin/coupons/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteCoupon` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:coupons` | Sanctum Token/Cookie | Role: admin; Module: coupons | Active V1 |
| `GET` | `/api/v1/admin/subscribers` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@subscribers` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:newsletter` | Sanctum Token/Cookie | Role: admin; Module: newsletter | Active V1 |
| `POST` | `/api/v1/admin/subscribers` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeSubscriber` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:newsletter` | Sanctum Token/Cookie | Role: admin; Module: newsletter | Active V1 |
| `PUT` | `/api/v1/admin/subscribers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateSubscriber` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:newsletter` | Sanctum Token/Cookie | Role: admin; Module: newsletter | Active V1 |
| `POST` | `/api/v1/admin/subscribers/bulk-import` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@bulkImportSubscribers` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:newsletter` | Sanctum Token/Cookie | Role: admin; Module: newsletter | Active V1 |
| `POST` | `/api/v1/admin/subscribers/bulk-delete` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@bulkDeleteSubscribers` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:newsletter` | Sanctum Token/Cookie | Role: admin; Module: newsletter | Active V1 |
| `DELETE` | `/api/v1/admin/subscribers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteSubscriber` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:newsletter` | Sanctum Token/Cookie | Role: admin; Module: newsletter | Active V1 |
| `GET` | `/api/v1/admin/pages` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@pages` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:cms.pages` | Sanctum Token/Cookie | Role: admin; Module: cms.pages | Active V1 |
| `POST` | `/api/v1/admin/pages` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@storePage` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:cms.pages` | Sanctum Token/Cookie | Role: admin; Module: cms.pages | Active V1 |
| `PUT` | `/api/v1/admin/pages/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updatePage` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:cms.pages` | Sanctum Token/Cookie | Role: admin; Module: cms.pages | Active V1 |
| `DELETE` | `/api/v1/admin/pages/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deletePage` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:cms.pages` | Sanctum Token/Cookie | Role: admin; Module: cms.pages | Active V1 |
| `GET` | `/api/v1/admin/blogs` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@blogs` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `POST` | `/api/v1/admin/blogs` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeBlog` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `PUT` | `/api/v1/admin/blogs/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateBlog` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `POST` | `/api/v1/admin/blogs/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleBlog` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `DELETE` | `/api/v1/admin/blogs/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteBlog` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `POST` | `/api/v1/admin/blog-categories` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeBlogCategory` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `PUT` | `/api/v1/admin/blog-categories/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateBlogCategory` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `DELETE` | `/api/v1/admin/blog-categories/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteBlogCategory` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:blog` | Sanctum Token/Cookie | Role: admin; Module: blog | Active V1 |
| `GET` | `/api/v1/admin/flash-deals` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@flashDeals` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:flash_deals` | Sanctum Token/Cookie | Role: admin; Module: flash_deals | Active V1 |
| `POST` | `/api/v1/admin/flash-deals` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeFlashDeal` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:flash_deals` | Sanctum Token/Cookie | Role: admin; Module: flash_deals | Active V1 |
| `PUT` | `/api/v1/admin/flash-deals/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateFlashDeal` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:flash_deals` | Sanctum Token/Cookie | Role: admin; Module: flash_deals | Active V1 |
| `POST` | `/api/v1/admin/flash-deals/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleFlashDeal` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:flash_deals` | Sanctum Token/Cookie | Role: admin; Module: flash_deals | Active V1 |
| `POST` | `/api/v1/admin/flash-deals/{id}/featured` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleFlashDealFeatured` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:flash_deals` | Sanctum Token/Cookie | Role: admin; Module: flash_deals | Active V1 |
| `POST` | `/api/v1/admin/flash-deals/{id}/duplicate` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@duplicateFlashDeal` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:flash_deals` | Sanctum Token/Cookie | Role: admin; Module: flash_deals | Active V1 |
| `DELETE` | `/api/v1/admin/flash-deals/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteFlashDeal` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:flash_deals` | Sanctum Token/Cookie | Role: admin; Module: flash_deals | Active V1 |
| `GET` | `/api/v1/admin/shipping` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@shippingOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/provider-toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleShippingProvider` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/provider-credentials` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@saveShippingProviderCredentials` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/strategy` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateShippingStrategy` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/config` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateShippingConfig` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/countries` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeCountry` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/shipping/countries/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateCountry` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/countries/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleCountry` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/countries/bulk-status` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@bulkStatusCountries` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/carriers` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeCarrier` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/shipping/carriers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateCarrier` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/carriers/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleCarrier` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/shipping/carriers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteCarrier` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/zones` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeZone` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/shipping/zones/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateZone` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/zones/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleZone` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/shipping/zones/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteZone` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/pickup-points` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storePickupPoint` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/shipping/pickup-points/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updatePickupPoint` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/pickup-points/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@togglePickupPoint` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/shipping/pickup-points/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deletePickupPoint` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/shipping/locations/summary` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@summary` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/shipping/locations/states` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@states` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/states` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@storeState` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/shipping/locations/states/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@updateState` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/states/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@toggleState` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/states/bulk-status` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@bulkStatusStates` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/shipping/locations/cities` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@cities` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/cities` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@storeCity` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/shipping/locations/cities/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@updateCity` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/cities/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@toggleCity` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/cities/bulk-update` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@bulkUpdateCities` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/shipping/locations/areas` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@areas` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/areas` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@storeArea` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/shipping/locations/areas/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@updateArea` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/areas/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@toggleArea` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/shipping/locations/areas/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@deleteArea` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/areas/bulk-update` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@bulkUpdateAreas` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/shipping/locations/seed-areas` | `App\Http\Controllers\Api\V1\Admin\AdminLocationController@seedStarterAreas` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/payments` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@paymentsOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/payments/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@togglePaymentMethod` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/payments/credentials` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@savePaymentCredentials` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/currencies` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeCurrency` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/currencies/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@updateCurrency` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/currencies/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleCurrency` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/currencies/bulk-status` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@bulkCurrencyStatus` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/currencies/rates/preview` | `App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController@preview` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/currencies/rates/apply` | `App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController@apply` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/currencies/rates/history` | `App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController@history` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/currencies/{id}/lock` | `App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController@toggleLock` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/taxes` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeTax` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/taxes/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@updateTax` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/taxes/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleTax` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/taxes/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteTax` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/manual-payments` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeManualPayment` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/manual-payments/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateManualPayment` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/manual-payments/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteManualPayment` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/support` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@supportOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/support/tickets/{id}/reply` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@replyTicket` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:support_tickets` | Sanctum Token/Cookie | Role: admin; Module: support_tickets | Active V1 |
| `DELETE` | `/api/v1/admin/support/tickets/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteTicket` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:support_tickets` | Sanctum Token/Cookie | Role: admin; Module: support_tickets | Active V1 |
| `POST` | `/api/v1/admin/support/conversations/{id}/reply` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@replyConversation` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:conversations` | Sanctum Token/Cookie | Role: admin; Module: conversations | Active V1 |
| `DELETE` | `/api/v1/admin/support/conversations/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteConversation` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:conversations` | Sanctum Token/Cookie | Role: admin; Module: conversations | Active V1 |
| `POST` | `/api/v1/admin/support/queries/{id}/reply` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@replyQuery` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:product_queries` | Sanctum Token/Cookie | Role: admin; Module: product_queries | Active V1 |
| `DELETE` | `/api/v1/admin/support/queries/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteQuery` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:product_queries` | Sanctum Token/Cookie | Role: admin; Module: product_queries | Active V1 |
| `POST` | `/api/v1/admin/support/contacts/{id}/reply` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@replyContact` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/support/contacts/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteContact` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/uploads` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@uploads` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/uploads/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteUpload` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/languages` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@languages` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/languages` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeLanguage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/languages/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@updateLanguage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/languages/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleLanguage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/languages/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@deleteLanguage` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/translations` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/translations` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@store` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/translations` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@update` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/translations` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@destroy` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/translations/reset` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@reset` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/translations/export` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@export` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/translations/import` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@import` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/translations/drafts` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@drafts` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission, throttle:30,1` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/translations/content` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@content` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/translations/content` | `App\Http\Controllers\Api\V1\Admin\AdminTranslationController@saveContent` | `api_v1, auth:sanctum, api_v1_role:admin,staff, App\Http\Middleware\ManageTranslationsPermission` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/staff` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@rolesAndStaff` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/staff` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeStaff` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/staff/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateStaff` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/staff/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteStaff` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/roles` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@rolesList` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/roles` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@storeRole` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/roles/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateRole` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/roles/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@deleteRole` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/modules` | `App\Http\Controllers\Api\V1\Admin\AdminModuleController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/modules` | `App\Http\Controllers\Api\V1\Admin\AdminModuleController@store` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `PUT` | `/api/v1/admin/modules/{key}` | `App\Http\Controllers\Api\V1\Admin\AdminModuleController@update` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `DELETE` | `/api/v1/admin/modules/{key}` | `App\Http\Controllers\Api\V1\Admin\AdminModuleController@destroy` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/modules/logs` | `App\Http\Controllers\Api\V1\Admin\AdminModuleController@logs` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/modules/{key}/preview` | `App\Http\Controllers\Api\V1\Admin\AdminModuleController@preview` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/modules/{key}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminModuleController@toggle` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/addons` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@addonsOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/addons/{id}/toggle` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@toggleAddon` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/refunds/{id}/status` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateRefundStatus` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/affiliates/{id}/status` | `App\Http\Controllers\Api\V1\Admin\AdminExtendedController@updateAffiliateUser` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:affiliate_system` | Sanctum Token/Cookie | Role: admin; Module: affiliate_system | Active V1 |
| `POST` | `/api/v1/admin/system/clear-cache` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@clearCache` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/system/migrations` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@migrationStatus` | `api_v1, auth:sanctum, api_v1_role:admin,staff` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `POST` | `/api/v1/admin/system/migrations/run` | `App\Http\Controllers\Api\V1\Admin\AdminSettingsController@runMigrations` | `api_v1, auth:sanctum, api_v1_role:admin,staff, throttle:3,1` | Sanctum Token/Cookie | Role: admin | Active V1 |
| `GET` | `/api/v1/admin/ai/dashboard` | `App\Http\Controllers\Api\V1\Admin\AdminAiDashboardController@dashboard` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `PATCH` | `/api/v1/admin/ai/master-toggle` | `App\Http\Controllers\Api\V1\Admin\AdminAiDashboardController@toggleMaster` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/settings` | `App\Http\Controllers\Api\V1\Admin\AdminAiDashboardController@getSettings` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `PUT` | `/api/v1/admin/ai/settings` | `App\Http\Controllers\Api\V1\Admin\AdminAiDashboardController@updateSettings` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/logs` | `App\Http\Controllers\Api\V1\Admin\AdminAiDashboardController@logs` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/safety` | `App\Http\Controllers\Api\V1\Admin\AdminAiDashboardController@safetyOverview` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/providers` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/providers` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@store` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `PUT` | `/api/v1/admin/ai/providers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@update` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `DELETE` | `/api/v1/admin/ai/providers/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@destroy` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/providers/{id}/test` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@testConnection` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/providers/{id}/discover-models` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@discoverModels` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/models` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@listModels` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/models` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@storeModel` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `PUT` | `/api/v1/admin/ai/models/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@updateModel` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `DELETE` | `/api/v1/admin/ai/models/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminAiProviderController@destroyModel` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/features` | `App\Http\Controllers\Api\V1\Admin\AdminAiFeatureController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `PUT` | `/api/v1/admin/ai/features/{featureKey}` | `App\Http\Controllers\Api\V1\Admin\AdminAiFeatureController@update` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/pricing` | `App\Http\Controllers\Api\V1\Admin\AdminAiFeatureController@listPricing` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `PUT` | `/api/v1/admin/ai/pricing/{modelId}` | `App\Http\Controllers\Api\V1\Admin\AdminAiFeatureController@upsertPricing` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/prompts` | `App\Http\Controllers\Api\V1\Admin\AdminAiPromptController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/prompts/{templateId}/versions` | `App\Http\Controllers\Api\V1\Admin\AdminAiPromptController@storeVersion` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/prompts/{templateId}/versions/{versionId}/publish` | `App\Http\Controllers\Api\V1\Admin\AdminAiPromptController@publishVersion` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/prompts/{templateId}/versions/{versionId}/rollback` | `App\Http\Controllers\Api\V1\Admin\AdminAiPromptController@rollbackVersion` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/prompts/{templateId}/versions/{versionId}/test` | `App\Http\Controllers\Api\V1\Admin\AdminAiPromptController@testVersion` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/reports` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/reports/generate` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@generate` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/reports/schema` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@listSchema` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/reports/schema/sync` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@syncSchema` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/reports/templates` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@listTemplates` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/reports/templates` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@storeTemplate` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/reports/templates/{id}/run` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@runTemplate` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `DELETE` | `/api/v1/admin/ai/reports/templates/{id}` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@destroyTemplate` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/reports/{uuid}/progress` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@progress` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/reports/{uuid}/cancel` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@cancel` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `POST` | `/api/v1/admin/ai/reports/{uuid}/follow-up` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@followUp` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `PATCH` | `/api/v1/admin/ai/reports/{uuid}/bookmark` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@toggleBookmark` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/reports/{uuid}/export/pdf` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@exportPdf` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/reports/{uuid}/export/excel` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@exportExcel` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/reports/{uuid}` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@show` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `DELETE` | `/api/v1/admin/ai/reports/{uuid}` | `App\Http\Controllers\Api\V1\Admin\AdminAiReportController@destroy` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai, module:ai.reports` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/conversations` | `App\Http\Controllers\Api\V1\Admin\AdminAiConversationController@index` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/conversations/export` | `App\Http\Controllers\Api\V1\Admin\AdminAiConversationController@export` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `GET` | `/api/v1/admin/ai/conversations/{uuid}` | `App\Http\Controllers\Api\V1\Admin\AdminAiConversationController@show` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |
| `DELETE` | `/api/v1/admin/ai/conversations/{uuid}` | `App\Http\Controllers\Api\V1\Admin\AdminAiConversationController@destroy` | `api_v1, auth:sanctum, api_v1_role:admin,staff, module:ai` | Sanctum Token/Cookie | Role: admin; Module: ai | Active V1 |

## 6. Legacy Mobile API V2 Routes (`routes/api.php` — 249 Routes, Gated by `ENABLE_V2_MOBILE_API`)

*Consumers: Zero references in Next.js frontend. Retained only for future/existing Active eCommerce Flutter mobile apps. Disabled behavior (`ENABLE_V2_MOBILE_API=false`): unregistered → HTTP `404`.*

| Method | URI | Controller / Action | Middleware | Auth |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v2/auth/info` | `App\Http\Controllers\Api\V2\AuthController@getUserInfoByAccessToken` | `api, app_language` | Public / None |
| `POST` | `/api/v2/auth/login` | `App\Http\Controllers\Api\V2\AuthController@login` | `api, app_language` | Public / None |
| `POST` | `/api/v2/auth/signup` | `App\Http\Controllers\Api\V2\AuthController@signup` | `api, app_language` | Public / None |
| `POST` | `/api/v2/auth/social-login` | `App\Http\Controllers\Api\V2\AuthController@socialLogin` | `api, app_language` | Public / None |
| `GET` | `/api/v2/auth/logout` | `App\Http\Controllers\Api\V2\AuthController@logout` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/auth/user` | `App\Http\Controllers\Api\V2\AuthController@user` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/auth/account-deletion` | `App\Http\Controllers\Api\V2\AuthController@account_deletion` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/auth/resend_code` | `App\Http\Controllers\Api\V2\AuthController@resendCode` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/auth/confirm_code` | `App\Http\Controllers\Api\V2\AuthController@confirmCode` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/auth/password/forget_request` | `App\Http\Controllers\Api\V2\PasswordResetController@forgetRequest` | `api, app_language` | Public / None |
| `POST` | `/api/v2/auth/password/confirm_reset` | `App\Http\Controllers\Api\V2\PasswordResetController@confirmReset` | `api, app_language` | Public / None |
| `POST` | `/api/v2/auth/password/resend_code` | `App\Http\Controllers\Api\V2\PasswordResetController@resendCode` | `api, app_language` | Public / None |
| `POST` | `/api/v2/guest-user-account-create` | `App\Http\Controllers\Api\V2\AuthController@guestUserAccountCreate` | `api, app_language` | Public / None |
| `GET` | `/api/v2/auction/products` | `App\Http\Controllers\Api\V2\AuctionProductController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/auction/products/{slug}` | `App\Http\Controllers\Api\V2\AuctionProductController@details_auction_product` | `api, app_language` | Public / None |
| `GET` | `/api/v2/auction/bided-products` | `App\Http\Controllers\Api\V2\AuctionProductController@bided_products_list` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/auction/purchase-history` | `App\Http\Controllers\Api\V2\AuctionProductController@user_purchase_history` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/auction/place-bid` | `App\Http\Controllers\Api\V2\AuctionProductBidController@store` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/earning/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@earning` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/collection/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@collection` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/cancel-request/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@cancel_request` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/earning-summary/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@earning_summary` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/dashboard-summary/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@dashboard_summary` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/collection-summary/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@collection_summary` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/deliveries/assigned/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@assigned_delivery` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/deliveries/completed/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@completed_delivery` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/deliveries/cancelled/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@cancelled_delivery` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/deliveries/picked_up/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@picked_up_delivery` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/delivery-boy/change-delivery-status` | `App\Http\Controllers\Api\V2\DeliveryBoyController@change_delivery_status` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/deliveries/on_the_way/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@on_the_way_delivery` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/purchase-history-details/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@details` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/delivery-boy/purchase-history-items/{id}` | `App\Http\Controllers\Api\V2\DeliveryBoyController@items` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `DELETE` | `/api/v2/carts/{cart}` | `App\Http\Controllers\Api\V2\CartController@destroy` | `api, app_language` | Public / None |
| `POST` | `/api/v2/cart-summary` | `App\Http\Controllers\Api\V2\CartController@summary` | `api, app_language` | Public / None |
| `POST` | `/api/v2/cart-count` | `App\Http\Controllers\Api\V2\CartController@count` | `api, app_language` | Public / None |
| `POST` | `/api/v2/carts/process` | `App\Http\Controllers\Api\V2\CartController@process` | `api, app_language` | Public / None |
| `POST` | `/api/v2/carts/add` | `App\Http\Controllers\Api\V2\CartController@add` | `api, app_language` | Public / None |
| `POST` | `/api/v2/carts/change-quantity` | `App\Http\Controllers\Api\V2\CartController@changeQuantity` | `api, app_language` | Public / None |
| `POST` | `/api/v2/carts` | `App\Http\Controllers\Api\V2\CartController@getList` | `api, app_language` | Public / None |
| `POST` | `/api/v2/guest-customer-info-check` | `App\Http\Controllers\Api\V2\CartController@guestCustomerInfoCheck` | `api, app_language` | Public / None |
| `POST` | `/api/v2/updateCartStatus` | `App\Http\Controllers\Api\V2\CartController@updateCartStatus` | `api, app_language` | Public / None |
| `POST` | `/api/v2/coupon-apply` | `App\Http\Controllers\Api\V2\CheckoutController@apply_coupon_code` | `api, app_language` | Public / None |
| `POST` | `/api/v2/coupon-remove` | `App\Http\Controllers\Api\V2\CheckoutController@remove_coupon_code` | `api, app_language` | Public / None |
| `GET` | `/api/v2/coupon-list` | `App\Http\Controllers\Api\V2\CouponController@couponList` | `api, app_language` | Public / None |
| `GET` | `/api/v2/coupon-products/{id}` | `App\Http\Controllers\Api\V2\CouponController@getCouponProducts` | `api, app_language` | Public / None |
| `POST` | `/api/v2/delivery-info` | `App\Http\Controllers\Api\V2\ShippingController@getDeliveryInfo` | `api, app_language` | Public / None |
| `POST` | `/api/v2/shipping_cost` | `App\Http\Controllers\Api\V2\ShippingController@shipping_cost` | `api, app_language` | Public / None |
| `POST` | `/api/v2/carriers` | `App\Http\Controllers\Api\V2\CarrierController@index` | `api, app_language` | Public / None |
| `POST` | `/api/v2/update-address-in-cart` | `App\Http\Controllers\Api\V2\AddressController@updateAddressInCart` | `api, app_language` | Public / None |
| `POST` | `/api/v2/update-shipping-type-in-cart` | `App\Http\Controllers\Api\V2\AddressController@updateShippingTypeInCart` | `api, app_language` | Public / None |
| `GET` | `/api/v2/payment-types` | `App\Http\Controllers\Api\V2\PaymentTypesController@getList` | `api, app_language` | Public / None |
| `GET` | `/api/v2/digital/purchased-list` | `App\Http\Controllers\Api\V2\PurchaseHistoryController@digital_purchased_list` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/purchased-products/download/{id}` | `App\Http\Controllers\Api\V2\DigitalProductController@download` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/chat/conversations` | `App\Http\Controllers\Api\V2\ChatController@conversations` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/chat/messages/{id}` | `App\Http\Controllers\Api\V2\ChatController@messages` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/chat/insert-message` | `App\Http\Controllers\Api\V2\ChatController@insert_message` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/chat/get-new-messages/{conversation_id}/{last_message_id}` | `App\Http\Controllers\Api\V2\ChatController@get_new_messages` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/chat/create-conversation` | `App\Http\Controllers\Api\V2\ChatController@create_conversation` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/purchase-history` | `App\Http\Controllers\Api\V2\PurchaseHistoryController@index` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/purchase-history-details/{id}` | `App\Http\Controllers\Api\V2\PurchaseHistoryController@details` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/purchase-history-items/{id}` | `App\Http\Controllers\Api\V2\PurchaseHistoryController@items` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/re-order/{id}` | `App\Http\Controllers\Api\V2\PurchaseHistoryController@re_order` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/invoice/download/{id}` | `App\Http\Controllers\Api\V2\InvoiceController@invoice_download` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/classified/own-products` | `App\Http\Controllers\Api\V2\CustomerProductController@ownProducts` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/classified/store` | `App\Http\Controllers\Api\V2\CustomerProductController@store` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/classified/update/{id}` | `App\Http\Controllers\Api\V2\CustomerProductController@update` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `DELETE` | `/api/v2/classified/delete/{id}` | `App\Http\Controllers\Api\V2\CustomerProductController@delete` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/classified/change-status/{id}` | `App\Http\Controllers\Api\V2\CustomerProductController@changeStatus` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/customer/info` | `App\Http\Controllers\Api\V2\CustomerController@show` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/get-home-delivery-address` | `App\Http\Controllers\Api\V2\AddressController@getShippingInCart` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/reviews/submit` | `App\Http\Controllers\Api\V2\ReviewController@submit` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/shop/user/{id}` | `App\Http\Controllers\Api\V2\ShopController@shopOfUser` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/followed-seller` | `App\Http\Controllers\Api\V2\FollowSellerController@index` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/followed-seller/store/{id}` | `App\Http\Controllers\Api\V2\FollowSellerController@store` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/followed-seller/remove/{shopId}` | `App\Http\Controllers\Api\V2\FollowSellerController@remove` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/followed-seller/check/{shopId}` | `App\Http\Controllers\Api\V2\FollowSellerController@checkFollow` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/wishlists-check-product/{product_slug}` | `App\Http\Controllers\Api\V2\WishlistController@isProductInWishlist` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/wishlists-add-product/{product_slug}` | `App\Http\Controllers\Api\V2\WishlistController@add` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/wishlists-remove-product/{product_slug}` | `App\Http\Controllers\Api\V2\WishlistController@remove` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/wishlists` | `App\Http\Controllers\Api\V2\WishlistController@index` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/user/shipping/address` | `App\Http\Controllers\Api\V2\AddressController@addresses` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/user/shipping/create` | `App\Http\Controllers\Api\V2\AddressController@createShippingAddress` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/user/shipping/update` | `App\Http\Controllers\Api\V2\AddressController@updateShippingAddress` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/user/shipping/update-location` | `App\Http\Controllers\Api\V2\AddressController@updateShippingAddressLocation` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/user/shipping/make_default` | `App\Http\Controllers\Api\V2\AddressController@makeShippingAddressDefault` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/user/shipping/delete/{address_id}` | `App\Http\Controllers\Api\V2\AddressController@deleteShippingAddress` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/clubpoint/get-list` | `App\Http\Controllers\Api\V2\ClubpointController@get_list` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/refund-request/get-list` | `App\Http\Controllers\Api\V2\RefundRequestController@get_list` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/refund-request/send` | `App\Http\Controllers\Api\V2\RefundRequestController@send` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/bkash/begin` | `App\Http\Controllers\Api\V2\BkashController@begin` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/nagad/begin` | `App\Http\Controllers\Api\V2\NagadController@begin` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/payments/pay/cod` | `App\Http\Controllers\Api\V2\PaymentController@cashOnDelivery` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/payments/pay/manual` | `App\Http\Controllers\Api\V2\PaymentController@manualPayment` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/order/store` | `App\Http\Controllers\Api\V2\OrderController@store` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/order/cancel/{id}` | `App\Http\Controllers\Api\V2\OrderController@order_cancel` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/profile/counters` | `App\Http\Controllers\Api\V2\ProfileController@counters` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/profile/update` | `App\Http\Controllers\Api\V2\ProfileController@update` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/profile/update-device-token` | `App\Http\Controllers\Api\V2\ProfileController@update_device_token` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/profile/update-image` | `App\Http\Controllers\Api\V2\ProfileController@updateImage` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/profile/image-upload` | `App\Http\Controllers\Api\V2\ProfileController@imageUpload` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/profile/check-phone-and-email` | `App\Http\Controllers\Api\V2\ProfileController@checkIfPhoneAndEmailAvailable` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/file/image-upload` | `App\Http\Controllers\Api\V2\FileController@imageUpload` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/file-all` | `App\Http\Controllers\Api\V2\FileController@index` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/file/upload` | `App\Http\Controllers\Api\V2\CustomerFileUploadController@upload` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/offline/packages-payment` | `App\Http\Controllers\Api\V2\CustomerPackageController@purchase_package_offline` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/free/packages-payment` | `App\Http\Controllers\Api\V2\CustomerPackageController@purchase_package_free` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/all-notification` | `App\Http\Controllers\Api\V2\NotificationController@allNotification` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/unread-notifications` | `App\Http\Controllers\Api\V2\NotificationController@unreadNotifications` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/notifications/bulk-delete` | `App\Http\Controllers\Api\V2\NotificationController@bulkDelete` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/notifications/mark-as-read` | `App\Http\Controllers\Api\V2\NotificationController@notificationMarkAsRead` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/products/last-viewed` | `App\Http\Controllers\Api\V2\ProductController@lastViewedProducts` | `api, app_language, app_user_unbanned, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/online-pay/init` | `App\Http\Controllers\Api\V2\OnlinePaymentController@init` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/online-pay/success` | `App\Http\Controllers\Api\V2\OnlinePaymentController@paymentSuccess` | `api, app_language` | Public / None |
| `GET` | `/api/v2/online-pay/done` | `App\Http\Controllers\Api\V2\OnlinePaymentController@paymentDone` | `api, app_language` | Public / None |
| `GET` | `/api/v2/online-pay/failed` | `App\Http\Controllers\Api\V2\OnlinePaymentController@paymentFailed` | `api, app_language` | Public / None |
| `GET` | `/api/v2/get-search-suggestions` | `App\Http\Controllers\Api\V2\SearchSuggestionController@getList` | `api, app_language` | Public / None |
| `GET` | `/api/v2/languages` | `App\Http\Controllers\Api\V2\LanguageController@getList` | `api, app_language` | Public / None |
| `GET` | `/api/v2/classified/all` | `App\Http\Controllers\Api\V2\CustomerProductController@all` | `api, app_language` | Public / None |
| `GET` | `/api/v2/classified/related-products/{slug}` | `App\Http\Controllers\Api\V2\CustomerProductController@relatedProducts` | `api, app_language` | Public / None |
| `GET` | `/api/v2/classified/product-details/{slug}` | `App\Http\Controllers\Api\V2\CustomerProductController@productDetails` | `api, app_language` | Public / None |
| `GET` | `/api/v2/banners` | `App\Http\Controllers\Api\V2\BannerController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/brands/top` | `App\Http\Controllers\Api\V2\BrandController@top` | `api, app_language` | Public / None |
| `GET` | `/api/v2/all-brands` | `App\Http\Controllers\Api\V2\ProductController@getBrands` | `api, app_language` | Public / None |
| `GET` | `/api/v2/brands` | `App\Http\Controllers\Api\V2\BrandController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/business-settings` | `App\Http\Controllers\Api\V2\BusinessSettingController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/category/info/{slug}` | `App\Http\Controllers\Api\V2\CategoryController@info` | `api, app_language` | Public / None |
| `GET` | `/api/v2/categories/featured` | `App\Http\Controllers\Api\V2\CategoryController@featured` | `api, app_language` | Public / None |
| `GET` | `/api/v2/categories/home` | `App\Http\Controllers\Api\V2\CategoryController@home` | `api, app_language` | Public / None |
| `GET` | `/api/v2/categories/top` | `App\Http\Controllers\Api\V2\CategoryController@top` | `api, app_language` | Public / None |
| `GET` | `/api/v2/categories` | `App\Http\Controllers\Api\V2\CategoryController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/sub-categories/{id}` | `App\Http\Controllers\Api\V2\SubCategoryController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/colors` | `App\Http\Controllers\Api\V2\ColorController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/currencies` | `App\Http\Controllers\Api\V2\CurrencyController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/customers/{customer}` | `App\Http\Controllers\Api\V2\CustomerController@show` | `api, app_language` | Public / None |
| `GET` | `/api/v2/general-settings` | `App\Http\Controllers\Api\V2\GeneralSettingController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/home-categories` | `App\Http\Controllers\Api\V2\HomeCategoryController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/filter/categories` | `App\Http\Controllers\Api\V2\FilterController@categories` | `api, app_language` | Public / None |
| `GET` | `/api/v2/filter/brands` | `App\Http\Controllers\Api\V2\FilterController@brands` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/inhouse` | `App\Http\Controllers\Api\V2\ProductController@inhouse` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/seller/{id}` | `App\Http\Controllers\Api\V2\ProductController@seller` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/category/{slug}` | `App\Http\Controllers\Api\V2\ProductController@categoryProducts` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/sub-category/{id}` | `App\Http\Controllers\Api\V2\ProductController@subCategory` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/sub-sub-category/{id}` | `App\Http\Controllers\Api\V2\ProductController@subSubCategory` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/brand/{slug}` | `App\Http\Controllers\Api\V2\ProductController@brand` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/todays-deal` | `App\Http\Controllers\Api\V2\ProductController@todaysDeal` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/featured` | `App\Http\Controllers\Api\V2\ProductController@featured` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/best-seller` | `App\Http\Controllers\Api\V2\ProductController@bestSeller` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/top-from-seller/{slug}` | `App\Http\Controllers\Api\V2\ProductController@topFromSeller` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/frequently-bought/{slug}` | `App\Http\Controllers\Api\V2\ProductController@frequentlyBought` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/featured-from-seller/{id}` | `App\Http\Controllers\Api\V2\ProductController@newFromSeller` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/search` | `App\Http\Controllers\Api\V2\ProductController@search` | `api, app_language` | Public / None |
| `POST` | `/api/v2/products/variant/price` | `App\Http\Controllers\Api\V2\ProductController@getPrice` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/digital` | `App\Http\Controllers\Api\V2\ProductController@digital` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products` | `App\Http\Controllers\Api\V2\ProductController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/{product}` | `App\Http\Controllers\Api\V2\ProductController@show` | `api, app_language` | Public / None |
| `GET` | `/api/v2/products/{slug}/{user_id}` | `App\Http\Controllers\Api\V2\ProductController@product_details` | `api, app_language` | Public / None |
| `GET` | `/api/v2/customer-packages` | `App\Http\Controllers\Api\V2\CustomerPackageController@customer_packages_list` | `api, app_language` | Public / None |
| `GET` | `/api/v2/reviews/product/{id}` | `App\Http\Controllers\Api\V2\ReviewController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/shops/details/{id}` | `App\Http\Controllers\Api\V2\ShopController@info` | `api, app_language` | Public / None |
| `GET` | `/api/v2/shops/products/all/{id}` | `App\Http\Controllers\Api\V2\ShopController@allProducts` | `api, app_language` | Public / None |
| `GET` | `/api/v2/shops/products/top/{id}` | `App\Http\Controllers\Api\V2\ShopController@topSellingProducts` | `api, app_language` | Public / None |
| `GET` | `/api/v2/shops/products/featured/{id}` | `App\Http\Controllers\Api\V2\ShopController@featuredProducts` | `api, app_language` | Public / None |
| `GET` | `/api/v2/shops/products/new/{id}` | `App\Http\Controllers\Api\V2\ShopController@newProducts` | `api, app_language` | Public / None |
| `GET` | `/api/v2/shops/brands/{id}` | `App\Http\Controllers\Api\V2\ShopController@brands` | `api, app_language` | Public / None |
| `GET` | `/api/v2/shops` | `App\Http\Controllers\Api\V2\ShopController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/sliders` | `App\Http\Controllers\Api\V2\SliderController@sliders` | `api, app_language` | Public / None |
| `GET` | `/api/v2/banners-one` | `App\Http\Controllers\Api\V2\SliderController@bannerOne` | `api, app_language` | Public / None |
| `GET` | `/api/v2/banners-two` | `App\Http\Controllers\Api\V2\SliderController@bannerTwo` | `api, app_language` | Public / None |
| `GET` | `/api/v2/banners-three` | `App\Http\Controllers\Api\V2\SliderController@bannerThree` | `api, app_language` | Public / None |
| `GET` | `/api/v2/policies/seller` | `App\Http\Controllers\Api\V2\PolicyController@sellerPolicy` | `api, app_language` | Public / None |
| `GET` | `/api/v2/policies/support` | `App\Http\Controllers\Api\V2\PolicyController@supportPolicy` | `api, app_language` | Public / None |
| `GET` | `/api/v2/policies/return` | `App\Http\Controllers\Api\V2\PolicyController@returnPolicy` | `api, app_language` | Public / None |
| `POST` | `/api/v2/get-user-by-access_token` | `App\Http\Controllers\Api\V2\UserController@getUserInfoByAccessToken` | `api, app_language` | Public / None |
| `GET` | `/api/v2/cities` | `App\Http\Controllers\Api\V2\AddressController@getCities` | `api, app_language` | Public / None |
| `GET` | `/api/v2/states` | `App\Http\Controllers\Api\V2\AddressController@getStates` | `api, app_language` | Public / None |
| `GET` | `/api/v2/countries` | `App\Http\Controllers\Api\V2\AddressController@getCountries` | `api, app_language` | Public / None |
| `GET` | `/api/v2/areas-by-city/{city_id}` | `App\Http\Controllers\Api\V2\AddressController@getAreasByCity` | `api, app_language` | Public / None |
| `GET` | `/api/v2/cities-by-state/{state_id}` | `App\Http\Controllers\Api\V2\AddressController@getCitiesByState` | `api, app_language` | Public / None |
| `GET` | `/api/v2/cities-by-country/{country_id}` | `App\Http\Controllers\Api\V2\AddressController@getCitiesByCountry` | `api, app_language` | Public / None |
| `GET` | `/api/v2/states-by-country/{country_id}` | `App\Http\Controllers\Api\V2\AddressController@getStatesByCountry` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/stripe` | `App\Http\Controllers\Api\V2\StripeController@stripe` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/stripe/payment/callback` | `App\Http\Controllers\Api\V2\StripeController@callback` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/paypal/payment/url` | `App\Http\Controllers\Api\V2\PaypalController@getUrl` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/amarpay` | `App\Http\Controllers\Api\V2\AamarpayController@pay` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/khalti/payment/pay` | `App\Http\Controllers\Api\V2\KhaltiController@pay` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/razorpay/pay-with-razorpay` | `App\Http\Controllers\Api\V2\RazorpayController@payWithRazorpay` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/razorpay/payment` | `App\Http\Controllers\Api\V2\RazorpayController@payment` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/paystack/init` | `App\Http\Controllers\Api\V2\PaystackController@init` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/iyzico/init` | `App\Http\Controllers\Api\V2\IyzicoController@init` | `api, app_language` | Public / None |
| `GET` | `/api/v2/bkash/api/webpage/{token}/{amount}` | `App\Http\Controllers\Api\V2\BkashController@webpage` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/bkash/api/execute/{token}` | `App\Http\Controllers\Api\V2\BkashController@execute` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/bkash/api/fail` | `App\Http\Controllers\Api\V2\BkashController@fail` | `api, app_language` | Public / None |
| `POST` | `/api/v2/bkash/api/process` | `App\Http\Controllers\Api\V2\BkashController@process` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/nagad/verify/{payment_type}` | `App\Http\Controllers\Api\V2\NagadController@verify` | `api, app_language` | Public / None |
| `POST` | `/api/v2/nagad/process` | `App\Http\Controllers\Api\V2\NagadController@process` | `api, app_language` | Public / None |
| `GET` | `/api/v2/sslcommerz/begin` | `App\Http\Controllers\Api\V2\SslCommerzController@begin` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/flutterwave/payment/url` | `App\Http\Controllers\Api\V2\FlutterwaveController@getUrl` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/paytm/payment/pay` | `App\Http\Controllers\Api\V2\PaytmController@pay` | `api, app_language` | Public / None |
| `GET` | `/api/v2/instamojo/pay` | `App\Http\Controllers\Api\V2\InstamojoController@pay` | `api, app_language` | Public / None |
| `GET` | `/api/v2/payfast/initiate` | `App\Http\Controllers\Api\V2\PayfastController@pay` | `api, app_language` | Public / None |
| `GET` | `/api/v2/myfatoorah/initiate` | `App\Http\Controllers\Api\V2\MyfatoorahController@pay` | `api, app_language` | Public / None |
| `GET` | `/api/v2/phonepe/payment/pay` | `App\Http\Controllers\Api\V2\PhonepeController@pay` | `api, app_language` | Public / None |
| `GET` | `/api/v2/phonepe-credentials` | `App\Http\Controllers\Api\V2\PhonepeController@getPhonePayCredentials` | `api, app_language` | Public / None |
| `POST` | `/api/v2/offline/payment/submit` | `App\Http\Controllers\Api\V2\OfflinePaymentController@submit` | `api, app_language` | Public / None |
| `GET` | `/api/v2/blog-list` | `App\Http\Controllers\Api\V2\BlogController@blog_list` | `api, app_language` | Public / None |
| `GET` | `/api/v2/blog-details/{slug}` | `App\Http\Controllers\Api\V2\BlogController@blog_details` | `api, app_language` | Public / None |
| `GET` | `/api/v2/flash-deals` | `App\Http\Controllers\Api\V2\FlashDealController@index` | `api, app_language` | Public / None |
| `GET` | `/api/v2/flash-deals-banners` | `App\Http\Controllers\Api\V2\FlashDealController@banners` | `api, app_language` | Public / None |
| `GET` | `/api/v2/flash-deals/info/{slug}` | `App\Http\Controllers\Api\V2\FlashDealController@info` | `api, app_language` | Public / None |
| `GET` | `/api/v2/flash-deal-products/{id}` | `App\Http\Controllers\Api\V2\FlashDealController@products` | `api, app_language` | Public / None |
| `GET` | `/api/v2/addon-list` | `App\Http\Controllers\Api\V2\ConfigController@addon_list` | `api, app_language` | Public / None |
| `GET` | `/api/v2/activated-social-login` | `App\Http\Controllers\Api\V2\ConfigController@activated_social_login` | `api, app_language` | Public / None |
| `POST` | `/api/v2/business-settings` | `App\Http\Controllers\Api\V2\ConfigController@business_settings` | `api, app_language` | Public / None |
| `GET` | `/api/v2/pickup-list` | `App\Http\Controllers\Api\V2\ShippingController@pickup_list` | `api, app_language` | Public / None |
| `GET` | `/api/v2/wholesale/all-products` | `App\Http\Controllers\Api\V2\WholesaleProductController@all_wholesale_products` | `api, app_language` | Public / None |
| `GET` | `/api/v2/wholesale/product-details/{id}` | `App\Http\Controllers\Api\V2\WholesaleProductController@wholesale_product_details` | `api, app_language` | Public / None |
| `GET` | `/api/v2/google-recaptcha` | `App\Http\Controllers\Api\V2\LegacyRouteHelperController@googleRecaptcha` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/paypal/payment/done` | `App\Http\Controllers\Api\V2\PaypalController@getDone` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/paypal/payment/cancel` | `App\Http\Controllers\Api\V2\PaypalController@getCancel` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/amarpay/success` | `App\Http\Controllers\Api\V2\AamarpayController@success` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/amarpay/cancel` | `App\Http\Controllers\Api\V2\AamarpayController@fail` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/khalti/payment/success` | `App\Http\Controllers\Api\V2\KhaltiController@paymentDone` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/khalti/payment/cancel` | `App\Http\Controllers\Api\V2\KhaltiController@getCancel` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/razorpay/success` | `App\Http\Controllers\Api\V2\RazorpayController@payment_success` | `api, app_language` | Public / None |
| `POST` | `/api/v2/paystack/success` | `App\Http\Controllers\Api\V2\PaystackController@payment_success` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/iyzico/callback` | `App\Http\Controllers\Api\V2\IyzicoController@callback` | `api, app_language` | Public / None |
| `POST` | `/api/v2/iyzico/success` | `App\Http\Controllers\Api\V2\IyzicoController@payment_success` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/bkash/api/callback` | `App\Http\Controllers\Api\V2\BkashController@callback` | `api, app_language` | Public / None |
| `POST` | `/api/v2/bkash/api/success` | `App\Http\Controllers\Api\V2\BkashController@payment_success` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/bkash/api/checkout/{token}/{amount}` | `App\Http\Controllers\Api\V2\BkashController@checkout` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/stripe/create-checkout-session` | `App\Http\Controllers\Api\V2\StripeController@create_checkout_session` | `api, app_language` | Public / None |
| `GET` | `/api/v2/stripe/success` | `App\Http\Controllers\Api\V2\StripeController@payment_success` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/stripe/cancel` | `App\Http\Controllers\Api\V2\StripeController@cancel` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/sslcommerz/success` | `App\Http\Controllers\Api\V2\SslCommerzController@payment_success` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/sslcommerz/fail` | `App\Http\Controllers\Api\V2\SslCommerzController@payment_fail` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/sslcommerz/cancel` | `App\Http\Controllers\Api\V2\SslCommerzController@payment_cancel` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/flutterwave/payment/callback` | `App\Http\Controllers\Api\V2\FlutterwaveController@callback` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/paytm/payment/callback` | `App\Http\Controllers\Api\V2\PaytmController@callback` | `api, app_language` | Public / None |
| `GET` | `/api/v2/instamojo/success` | `App\Http\Controllers\Api\V2\InstamojoController@success` | `api, app_language` | Public / None |
| `GET` | `/api/v2/instamojo/failed` | `App\Http\Controllers\Api\V2\InstamojoController@failed` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/payfast/notify` | `App\Http\Controllers\Api\V2\PayfastController@payfast_notify` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/payfast/return` | `App\Http\Controllers\Api\V2\PayfastController@payfast_return` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/payfast/cancel` | `App\Http\Controllers\Api\V2\PayfastController@payfast_cancel` | `api, app_language` | Public / None |
| `GET` | `/api/v2/myfatoorah/callback` | `App\Http\Controllers\Api\V2\MyfatoorahController@callback` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/phonepe/redirecturl` | `App\Http\Controllers\Api\V2\PhonepeController@phonepe_redirecturl` | `api, app_language` | Public / None |
| `GET|POST|PUT|PATCH|DELETE|OPTIONS|QUERY` | `/api/v2/phonepe/callbackUrl` | `App\Http\Controllers\Api\V2\PhonepeController@phonepe_callbackUrl` | `api, app_language` | Public / None |
| `GET` | `/api/v2/file/all` | `App\Http\Controllers\Api\V2\CustomerFileUploadController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/file/delete/{id}` | `App\Http\Controllers\Api\V2\CustomerFileUploadController@destroy` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/{fallbackPlaceholder}` | `App\Http\Controllers\Api\V2\LegacyRouteHelperController@fallback` | `api` | Public / None |

## 7. Legacy Mobile Seller API V2 Routes (`routes/api_seller.php` — 88 Routes, Gated by `ENABLE_V2_MOBILE_API`)

*Consumers: Zero references in Next.js frontend. Retained only for legacy Active eCommerce Seller Flutter app. Disabled behavior (`ENABLE_V2_MOBILE_API=false`): unregistered → HTTP `404`.*

| Method | URI | Controller / Action | Middleware | Auth |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v2/seller/top` | `App\Http\Controllers\Api\V2\SellerController@topSellers` | `api, app_language` | Public / None |
| `GET` | `/api/v2/seller/orders` | `App\Http\Controllers\Api\V2\Seller\OrderController@getOrderList` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/orders/details/{id}` | `App\Http\Controllers\Api\V2\Seller\OrderController@getOrderDetails` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/orders/items/{id}` | `App\Http\Controllers\Api\V2\Seller\OrderController@getOrderItems` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/orders/update-delivery-status` | `App\Http\Controllers\Api\V2\Seller\OrderController@update_delivery_status` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/orders/update-payment-status` | `App\Http\Controllers\Api\V2\Seller\OrderController@update_payment_status` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/payment-history` | `App\Http\Controllers\Api\V2\Seller\ShopController@payment_histories` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/commission-list` | `App\Http\Controllers\Api\V2\Seller\ShopController@collection_histories` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/profile` | `App\Http\Controllers\Api\V2\Seller\ShopController@profile` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/dashboard/category-wise-products` | `App\Http\Controllers\Api\V2\Seller\ShopController@category_wise_products` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/dashboard/sales-stat` | `App\Http\Controllers\Api\V2\Seller\ShopController@sales_stat` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/dashboard/top-12-product` | `App\Http\Controllers\Api\V2\Seller\ShopController@top_12_products` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/dashboard/dashboard-counters` | `App\Http\Controllers\Api\V2\Seller\ShopController@app_dashboard_counters` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/shop/info` | `App\Http\Controllers\Api\V2\Seller\ShopController@info` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/package/info` | `App\Http\Controllers\Api\V2\Seller\ShopController@pacakge` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/shop-update` | `App\Http\Controllers\Api\V2\Seller\ShopController@update` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/shop-verify-form` | `App\Http\Controllers\Api\V2\Seller\ShopController@getVerifyForm` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/shop-verify-info-store` | `App\Http\Controllers\Api\V2\Seller\ShopController@store_verify_info` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/refunds` | `App\Http\Controllers\Api\V2\Seller\RefundController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/refunds/approve` | `App\Http\Controllers\Api\V2\Seller\RefundController@request_approval_vendor` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/refunds/reject` | `App\Http\Controllers\Api\V2\Seller\RefundController@reject_refund_request` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/withdraw-request` | `App\Http\Controllers\Api\V2\Seller\WithdrawRequestController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/withdraw-request/store` | `App\Http\Controllers\Api\V2\Seller\WithdrawRequestController@store` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/all` | `App\Http\Controllers\Api\V2\Seller\ProductController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/categories` | `App\Http\Controllers\Api\V2\Seller\ProductController@getCategory` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/brands` | `App\Http\Controllers\Api\V2\Seller\ProductController@getBrands` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/taxes` | `App\Http\Controllers\Api\V2\Seller\ProductController@getTaxes` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/attributes` | `App\Http\Controllers\Api\V2\Seller\ProductController@getAttributes` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/colors` | `App\Http\Controllers\Api\V2\Seller\ProductController@getColors` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/products/add` | `App\Http\Controllers\Api\V2\Seller\ProductController@store` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/edit/{id}` | `App\Http\Controllers\Api\V2\Seller\ProductController@edit` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/products/update/{product}` | `App\Http\Controllers\Api\V2\Seller\ProductController@update` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/product/change-featured` | `App\Http\Controllers\Api\V2\Seller\ProductController@change_featured_status` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/product/change-status` | `App\Http\Controllers\Api\V2\Seller\ProductController@change_status` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/product/duplicate/{id}` | `App\Http\Controllers\Api\V2\Seller\ProductController@duplicate` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/product/delete/{id}` | `App\Http\Controllers\Api\V2\Seller\ProductController@destroy` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/remaining-uploads` | `App\Http\Controllers\Api\V2\Seller\ProductController@remainingUploads` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/reviews` | `App\Http\Controllers\Api\V2\Seller\ProductController@product_reviews` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/product/search` | `App\Http\Controllers\Api\V2\Seller\ProductController@productSearch` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/queries` | `App\Http\Controllers\Api\V2\Seller\ProductQueryController@product_queries` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/products/query-show/{id}` | `App\Http\Controllers\Api\V2\Seller\ProductQueryController@product_queries_show` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/products/query-reply/{id}` | `App\Http\Controllers\Api\V2\Seller\ProductQueryController@product_queries_reply` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/digital-products` | `App\Http\Controllers\Api\V2\Seller\DigitalProductController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/digital-products/categories` | `App\Http\Controllers\Api\V2\Seller\DigitalProductController@getCategory` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/digital-products/store` | `App\Http\Controllers\Api\V2\Seller\DigitalProductController@store` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/digital-products/edit/{id}` | `App\Http\Controllers\Api\V2\Seller\DigitalProductController@edit` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/digital-products/update/{product}` | `App\Http\Controllers\Api\V2\Seller\DigitalProductController@update` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/digital-products/destroy/{id}` | `App\Http\Controllers\Api\V2\Seller\DigitalProductController@destroy` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/digital-products/download/{id}` | `App\Http\Controllers\Api\V2\Seller\DigitalProductController@download` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/wholesale-products` | `App\Http\Controllers\Api\V2\Seller\WholesaleProductController@wholesale_products` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/wholesale-product/create` | `App\Http\Controllers\Api\V2\Seller\WholesaleProductController@product_store` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/wholesale-product/edit/{id}` | `App\Http\Controllers\Api\V2\Seller\WholesaleProductController@product_edit` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/wholesale-product/update/{id}` | `App\Http\Controllers\Api\V2\Seller\WholesaleProductController@product_update` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `DELETE` | `/api/v2/seller/wholesale-product/destroy/{id}` | `App\Http\Controllers\Api\V2\Seller\WholesaleProductController@product_destroy` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/auction-products` | `App\Http\Controllers\Api\V2\Seller\SellerAuctionProductController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/auction-products/create` | `App\Http\Controllers\Api\V2\Seller\SellerAuctionProductController@store` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/auction-products/edit/{id}` | `App\Http\Controllers\Api\V2\Seller\SellerAuctionProductController@edit` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/auction-products/update/{id}` | `App\Http\Controllers\Api\V2\Seller\SellerAuctionProductController@update` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/auction-product-bids/edit/{id}` | `App\Http\Controllers\Api\V2\Seller\SellerAuctionProductController@productBids` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/auction-product-bids/destroy/{id}` | `App\Http\Controllers\Api\V2\Seller\SellerAuctionProductController@bidDestroy` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/auction-products/orders` | `App\Http\Controllers\Api\V2\Seller\SellerAuctionProductController@getAuctionOrderList` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/coupon/all` | `App\Http\Controllers\Api\V2\Seller\CouponController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/coupon/create` | `App\Http\Controllers\Api\V2\Seller\CouponController@store` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/coupon/edit/{id}` | `App\Http\Controllers\Api\V2\Seller\CouponController@edit` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/coupon/delete/{id}` | `App\Http\Controllers\Api\V2\Seller\CouponController@destroy` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/coupon/update/{coupon}` | `App\Http\Controllers\Api\V2\Seller\CouponController@update` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/coupon/for-product` | `App\Http\Controllers\Api\V2\Seller\CouponController@coupon_for_product` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/conversations` | `App\Http\Controllers\Api\V2\Seller\ConversationController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/conversations/show/{id}` | `App\Http\Controllers\Api\V2\Seller\ConversationController@showMessages` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/conversations/message/store` | `App\Http\Controllers\Api\V2\Seller\ConversationController@send_message_to_customer` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/seller-packages-list` | `App\Http\Controllers\Api\V2\Seller\SellerPackageController@seller_packages_list` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/seller-package/offline-payment` | `App\Http\Controllers\Api\V2\Seller\SellerPackageController@purchase_package_offline` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/seller-package/free-package` | `App\Http\Controllers\Api\V2\Seller\SellerPackageController@purchase_free_package` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/file/upload` | `App\Http\Controllers\Api\V2\Seller\SellerFileUploadController@upload` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/file/all` | `App\Http\Controllers\Api\V2\Seller\SellerFileUploadController@index` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/file/delete/{id}` | `App\Http\Controllers\Api\V2\Seller\SellerFileUploadController@destroy` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/pos/products` | `App\Http\Controllers\Api\V2\Seller\PosController@productsList` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/pos/get-customers` | `App\Http\Controllers\Api\V2\Seller\PosController@getCustomers` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/pos/update-session-user` | `App\Http\Controllers\Api\V2\Seller\PosController@updateSessionUser` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/pos/get-shipping_address/{id}` | `App\Http\Controllers\Api\V2\Seller\PosController@getShippingAddress` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/pos/create-shipping-address` | `App\Http\Controllers\Api\V2\Seller\PosController@createShippingAddress` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/pos/add-to-cart` | `App\Http\Controllers\Api\V2\Seller\PosController@addToCart` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/pos/update-cart` | `App\Http\Controllers\Api\V2\Seller\PosController@updateQuantity` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/pos/delete-cart/{id}` | `App\Http\Controllers\Api\V2\Seller\PosController@removeFromCart` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/pos/order-place` | `App\Http\Controllers\Api\V2\Seller\PosController@orderStore` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/pos/user-cart-data` | `App\Http\Controllers\Api\V2\Seller\PosController@getUserCartData` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `GET` | `/api/v2/seller/pos/configuration` | `App\Http\Controllers\Api\V2\Seller\PosController@posConfiguration` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |
| `POST` | `/api/v2/seller/pos/configuration/update` | `App\Http\Controllers\Api\V2\Seller\PosController@posConfigurationUpdate` | `api, app_language, auth:sanctum` | Sanctum Token/Cookie |

## 8. Unmounted Legacy Route Files on Disk (18 Files — Not Loaded by `RouteServiceProvider`)

| File | Lines | Status | Planned Disposition |
| :--- | :-: | :--- | :--- |
| `routes/admin.php` | 824 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/affiliate.php` | 69 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/african_pg.php` | 55 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/auction.php` | 72 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/club_points.php` | 37 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/cybersource.php` | 12 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/delivery_boy.php` | 60 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/install.php` | 28 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/offline_payment.php` | 54 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/otp.php` | 52 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/paytm.php` | 41 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/pos.php` | 62 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/preorder.php` | 229 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/refund_request.php` | 60 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/seller.php` | 176 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/seller_package.php` | 34 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/update.php` | 15 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
| `routes/wholesale.php` | 42 | Unmounted (Legacy Active eCommerce Blade) | Remove in Step 19 (`R13`) after final independence verification |
