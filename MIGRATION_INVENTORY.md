# ecomerceNext Auto Parts — Laravel Blade to Next.js Migration Inventory

**Workspace:** `D:\xampp82\htdocs\ecomercenext`  
**Backend API Base:** `http://localhost/ecommerceNext/api/v1` (proxied same-origin via Next.js `/api/v1/*`)  
**Next.js Frontend:** `D:\xampp82\htdocs\ecomercenext\frontend` (`http://localhost:3000`)  
**Blade Views Policy:** All legacy Laravel Blade views (`resources/views/**`) and legacy `/api/v2/*` routes remain **intact** until final user verification and sign-off.

---

## 1. Laravel Backend Architecture (`/api/v1/*`)

- **CORS & Stateful Sanctum:**
  - `config/cors.php` (`supports_credentials => true`, `api/*`, `sanctum/csrf-cookie`)
  - `app/Http/Kernel.php` (`HandleCors` global middleware; `api_v1` middleware group with `EnsureFrontendRequestsAreStateful`, `throttle:api`, `SubstituteBindings`, `CheckForMaintenanceMode`, `ApiV1LocaleMiddleware`; `api_v1_role` middleware alias; legacy `api` group with `EnsureSystemKey` untouched)
  - `app/Http/Traits/ApiResponseTrait.php` (standardized `{ success, message, data, meta, errors }` contract)
  - `app/Exceptions/Handler.php` (JSON `401/403/404/422/429/500` responses for `/api/v1/*`)
  - `routes/api_v1.php` registered in `app/Providers/RouteServiceProvider.php`

### API v1 Controllers (`app/Http/Controllers/Api/V1/`)
| Controller | Scope |
|---|---|
| `BootstrapController` | `/bootstrap`, `/locale`, `/currency`, `/geo/countries`, `/geo/countries/{id}/states`, `/geo/states/{id}/cities` |
| `AuthController` | `/auth/me`, `/auth/login`, `/auth/register`, `/auth/register-b2b`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password` |
| `HomepageController` | `/homepage` (14 dynamic sections via `App\Services\HomepageService`), `/newsletter/subscribe`, `/contact` |
| `VehicleController` | `/vehicles/makes`, `/vehicles/makes/{id}/models`, `/vehicles/models/{id}/years`, `/vehicles/models/{id}/engines`, `/vehicles/select` |
| `CatalogController` | `/categories`, `/brands`, `/products/search`, `/products/autocomplete`, `/products/compare`, `/compare/toggle`, `/products/{slug}`, `/products/{slug}/variant-price`, `/products/{id}/reviews`, `/products/{id}/queries`, `/flash-deals`, `/flash-deals/{slug}`, `/todays-deal`, `/shops`, `/shops/{slug}`, `/blogs`, `/blogs/{slug}`, `/pages/{slug}`, `/orders/track` |
| `B2BController` | `/b2b/groups`, `/b2b/quick-order/samples`, `/b2b/quick-order/lookup`, `/b2b/quick-order/add-bulk`, `/b2b/rfq` |
| `CartController` | `/cart`, `/cart/items`, `/cart/items/{id}`, `/cart/clear`, `/cart/coupon` |
| `CheckoutController` | `/checkout/summary`, `/checkout/place-order` |
| `UploadController` | `/uploads` (authenticated media uploads + library) |
| `CustomerController` | `/customer/*` (dashboard, orders, reorder, cancel, addresses, wishlists, reviews, rfqs, conversations, support-tickets, club-points, notifications, profile, password) |
| `SellerController` | `/seller/*` (dashboard + 14-day sales chart, products CRUD & toggle, orders & status, withdrawals, coupons, reviews, queries & reply, shop settings) |
| `Admin\AdminDashboardController` | `/admin/dashboard` (KPIs + 30-day revenue analytics + recent orders) |
| `Admin\AdminCatalogController` | `/admin/products`, `/admin/categories`, `/admin/brands`, `/admin/vehicles/makes` |
| `Admin\AdminOperationsController` | `/admin/orders`, `/admin/customers`, `/admin/sellers`, `/admin/payout-requests`, `/admin/ecomercenext/homepage-sections`, `/admin/ecomercenext/b2b-accounts`, `/admin/ecomercenext/rfqs` |
| `Admin\AdminSettingsController` | `/admin/coupons`, `/admin/subscribers`, `/admin/pages`, `/admin/reports/summary`, `/admin/staff`, `/admin/roles`, `/admin/settings`, `/admin/system/clear-cache` |

---

## 2. Next.js App Router Routes (`frontend/src/app/`)

- **Storefront (`(storefront)`):** `/`, `/search`, `/category/[slug]`, `/brand/[slug]`, `/product/[slug]`, `/categories`, `/brands`, `/flash-deals`, `/flash-deal/[slug]`, `/todays-deal`, `/sellers`, `/shop/[slug]`, `/compare`, `/blogs`, `/blogs/[slug]`, `/business/register`, `/quick-order`, `/rfq`, `/cart`, `/checkout`, `/checkout/order-confirmed`, `/track-your-order`, `/contact`, `/[slug]` (dynamic CMS: `about-us`, `faq`, `terms`, `privacy-policy`, `return-policy`, `seller-policy`, `support-policy`)
- **Authentication (`(auth)`):** `/login`, `/register`, `/forgot-password`, `/reset-password` (with legacy redirects from `/users/login`, `/seller/login`, `/admin/login`)
- **Customer Portal (`(customer)/customer/`):** `dashboard`, `orders`, `orders/[id]`, `addresses`, `wishlist`, `rfqs`, `reviews`, `conversations`, `support-tickets`, `club-points`, `notifications`, `profile`
- **Seller Portal (`(seller)/seller/`):** `dashboard`, `products`, `orders`, `orders/[id]`, `earnings`, `coupons`, `reviews`, `queries`, `settings`
- **Admin Console (`(admin)/admin/`):** `dashboard`, `products`, `categories`, `brands`, `vehicles`, `orders`, `customers`, `sellers`, `ecomercenext/homepage`, `ecomercenext/b2b`, `marketing`, `reports`, `staff`, `settings`
- **SEO & System:** `/sitemap.xml`, `/robots.txt`, global `error.tsx`, `loading.tsx`, `not-found.tsx`

---

## 3. Automated Verification Results

- **Next.js TypeScript & Production Build (`npx tsc --noEmit && npm run build`):** Passed (0 errors, 60/60 routes built)
- **Laravel PHPUnit (`php artisan test tests/Feature/Api/V1/EcomerceNextApiV1Test.php`):** Passed (5 tests, 54 assertions)
- **Frontend Vitest + RTL (`npm test`):** Passed (5 tests)

---

## 4. Blade Retirement Readiness Checklist (Do Not Delete Until Signed Off)

When ready to retire legacy Blade views after final UAT:
1. Verify all payment gateway live callbacks (`MyFatoorah`, `Tap`, `Paytm`) route back to `NEXT_PUBLIC_SITE_URL/checkout/order-confirmed`.
2. Switch reverse proxy / Apache virtual host so web traffic serves Next.js (`:3000`) while `/api/v1/*`, `/sanctum/*`, `/invoice/*`, and `/public/uploads/*` continue routing to Laravel.
3. Archive and remove legacy `resources/views/frontend/*`, `resources/views/seller/*`, and `resources/views/backend/*` (keeping `resources/views/emails/*` and PDF invoice templates `resources/views/backend/invoices/*` required by Laravel mailers & DomPDF).
