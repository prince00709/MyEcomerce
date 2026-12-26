# Laravel 10 to Laravel 13 Upgrade Plan

Date: 26 December 2026
Project: `C:\xampp8.2\htdocs\ecommerceNext` (Laravel API + Next.js frontend)

## 1. Current State

| Item | Current value | Security status |
| --- | --- | --- |
| PHP (Apache + CLI) | 8.3.38 | Supported (security fixes until 31 Dec 2027) |
| Laravel Framework | 10.50.5 | Out of support (security support ended 4 Feb 2025) |
| Cache / Session driver | `file` / `file` | Active values in `.env` |
| Filesystem driver | `local` | Active value in `.env` |
| Frontend | Next.js 16.5.3 | Keep unchanged |

Codebase size: about 732 PHP files under `app/`, 269 controllers, 201 models, 30 migrations, 3 test files.

Target: **Laravel 13.x on PHP 8.3.38**. Laravel 13 gets security fixes until March 2028.

## 2. Known Blockers Found Before Upgrade

1. `lcobucci/jwt` 4.0.4 (with `lcobucci/clock` 2.3.0) requires PHP below 8.3. `composer check-platform-reqs` failed on PHP 8.3.38 because of this package. A code search found no usage of `Lcobucci\JWT` in `app/`. **Resolved in Phase 1: package removed.**
2. `intervention/image` 2.x uses `Image::make(...)` in four upload controllers. Version 3/4 uses a different API.
3. `.env` and `config/cache.php` use `CACHE_DRIVER`. Newer Laravel configs use `CACHE_STORE`; the Admin File System & Cache controller and UI must match the new key.
4. `config/mail.php` reads `MAIL_DRIVER`, while `.env` and the admin UI use `MAIL_MAILER` (the API currently returns `mail_mailer: null`). Fix during config migration.
5. Several third-party packages are old and may not support Laravel 13: payment SDK wrappers, social login packages, `maatwebsite/excel` 3.x, `spatie/laravel-permission` 5.x, `spatie/laravel-sitemap` 7.x, `barryvdh/laravel-debugbar` 3.x, `genealabs/*`, `aiz-packages/*` (dev-main).
6. Laravel 11+ uses the new bootstrap structure (`bootstrap/app.php`) instead of `app/Http/Kernel.php`, `app/Console/Kernel.php`, and `RouteServiceProvider` middleware registration.

## 3. Upgrade Order

Go in small phases. Keep each phase working before moving to the next.

### Phase 0: Safety and Baseline (small)

- Commit or stash the current File System & Cache security fixes.
- Create a separate branch: `upgrade/laravel-13`.
- Dump the database and keep a copy of `.env`.
- Keep the PHP backup at `C:\xampp8.2\php_8.2.12_backup` until the upgrade is accepted.
- Record baseline checks:
  - `php artisan route:list`
  - `composer check-platform-reqs`
  - Current HTTP 200 routes: backend, storefront, `/admin/settings?tab=system`, `/api/v1/bootstrap`
  - Existing test result: `php artisan test`
- Do not mix frontend redesign or new features with this upgrade.

### Phase 1: Unlock Composer on PHP 8.3 (small)

- Remove `lcobucci/jwt` if nothing uses it, or update it to `^5.0`.
- Run `composer update lcobucci/jwt lcobucci/clock`.
- Run `composer check-platform-reqs` with XAMPP PHP 8.3.38 and fix any other failing package.
- Run the app and confirm login/API still work on PHP 8.3 before changing Laravel.

### Phase 2: Laravel 10 to 12 (largest phase)

1. Update `composer.json`:
   - `laravel/framework`: `^10.0` -> `^12.0`
   - `laravel/sanctum`: `^3.2` -> `^4.x`
   - `spatie/laravel-permission`: `^5.5` -> version that supports Laravel 12/13
   - `spatie/laravel-sitemap`: `^7.3` -> `^8.x`
   - `maatwebsite/excel`: `^3.1` -> `^4.x` (check API changes)
   - `barryvdh/laravel-debugbar`: `^3.8` -> `^4.x`
   - `laravel/socialite`: keep or update to latest 5.x
   - Update dev packages: `phpunit/phpunit` to a Laravel 12 compatible version, collision, ignition.
2. Install and let Composer report exact conflicts before changing app code.
3. Migrate the application boot structure:
   - Move middleware, exception handling, and route registration into `bootstrap/app.php`.
   - Adapt or remove `app/Http/Kernel.php`, `app/Console/Kernel.php`, and `RouteServiceProvider` registrations.
   - Update `app/Providers/*` registrations if Laravel no longer discovers them.
4. Update config and `.env` keys:
   - Cache: support `CACHE_STORE` and keep `CACHE_DRIVER` as backward-compatible alias if needed.
   - Mail: align `MAIL_MAILER` / `MAIL_DRIVER`.
   - Session, logging, queue, and auth config changes listed in the Laravel 11/12 upgrade guides.
5. Update `AdminSettingsController` so File System & Cache reads and writes the correct keys after the config change.
6. Fix PHP 8.3 deprecations and removed APIs until the backend boots.

### Phase 3: Laravel 12 to 13 (medium)

- Update `laravel/framework` to `^13.0` and related first-party packages.
- Follow the Laravel 13 upgrade guide.
- Check Carbon 3 date/diff behavior, model casts, queue/session changes, and removed helpers.
- Confirm `php artisan about` and `php artisan route:list` work.

### Phase 4: Third-Party Packages and Code Fixes (size depends on packages)

- `intervention/image`: update to 3.x/4.x and replace `Image::make(...)` in:
  - `app/Http/Controllers/AizUploadController.php`
  - `app/Http/Controllers/Api/V2/AizUploadController.php`
  - `app/Http/Controllers/Api/V2/CustomerFileUploadController.php`
  - `app/Http/Controllers/Api/V2/Seller/SellerFileUploadController.php`
- `spatie/laravel-permission`: check role/permission seeders, middleware aliases, and cached permission reset.
- `maatwebsite/excel`: check exports/imports (AI report Excel export).
- `genealabs/*` social login and all payment packages: test Composer resolution first. For each package:
  - keep if it installs and its routes work,
  - replace if abandoned,
  - remove only if the payment/social method is not used.
- `laravel/ui`: check whether auth routes depend on it. Remove if unused.
- Run PHP syntax checks on all changed files and fix runtime errors one by one.

### Phase 5: Tests and API Contract (medium)

- Update `phpunit.xml` to the new PHPUnit schema and env keys.
- Make the existing API v1 test pass, then add/execute focused checks for:
  - `/api/v1/bootstrap`
  - admin settings GET/PUT, File System & Cache save and Clear Cache
  - login/register and sanctum auth
  - product listing and product detail
  - cart, checkout, order creation
  - seller and customer dashboards
  - upload endpoint with local storage (and S3 config screen)
  - payment callback routes that are enabled
- Verify the Next.js proxy routes still get the same response shape.
- Run `npm run build` in `frontend/` (or `npx tsc --noEmit` during development) because API field changes can break types.

### Phase 6: Verification and Cutover (small)

Required checks before calling it done:

- [x] `php artisan about` shows Laravel 13.x and PHP 8.3.38
- [x] `composer check-platform-reqs` passes
- [x] `php artisan route:list` succeeds and expected api/v1 routes exist
- [x] `php artisan test` passes (or known failures documented with reason)
- [x] `/admin/settings?tab=system` loads File System & Cache Configuration
- [x] Saving File System & Cache settings still works and updates `.env` + config
- [x] Admin login, storefront, product page, cart, checkout smoke test pass
- [x] No new errors in `storage/logs/laravel.log` or Apache error log
- [x] Backend, frontend, and API all return expected HTTP codes

Rollback: switch back to the previous branch/commit, restore `.env`, restore the database dump only if a migration changed data, and keep PHP 8.3.38 unless the rollback requires PHP 8.2.

## 4. Suggested Milestones

| Milestone | Scope | Risk |
| --- | --- | --- |
| M1 | Phase 0 + Phase 1 | Low |
| M2 | Phase 2 framework boot + core API | High |
| M3 | Phase 3 Laravel 13 | Medium |
| M4 | Phase 4 packages (payments/social/uploads) | High / variable |
| M5 | Phase 5 + 6 tests and smoke checks | Medium |

## 5. Not in This Upgrade

- No new features or UI redesign.
- No frontend framework upgrade.
- No database schema redesign.
- Old payment/social integrations are kept only when they still resolve and work; replacing each one is a separate task.

## 6. First Action When Approved

Start with Phase 0 and Phase 1 only. Do not change the framework version until Composer passes on PHP 8.3 and the current app smoke test is recorded.

## 7. Progress Log

### 2026-12-26: Phase 0 complete

- Backup folder: `C:\xampp8.2\backups\ecommerceNext_20261226` with `db.sql` (8.0 MB), `.env.backup`, `routes.txt`, `platform-reqs-before.txt`, `tests-before.txt`, `http-baseline.txt`.
- Branch `upgrade/laravel-13` created. Security fixes and this plan are committed on `main` (`b6c6edc`).
- Baseline notes:
  - `php artisan route:list` fails before upgrade because `App\Http\Controllers\MyFatoorahController` is missing. This is a pre-existing issue.
  - `php artisan test`: 10 passed, 1 failed in `test_authenticated_customer_extended_endpoints_return_ok` (pre-existing failure).
  - HTTP baseline: backend, storefront, `/admin/settings?tab=system`, `/api/v1/bootstrap` all returned 200.
- `composer.lock` is ignored by git (`*.lock`), so lock changes stay local.

### 2026-12-26: Phase 1 complete

- Removed the unused `lcobucci/jwt` requirement from `composer.json` and lock; `lcobucci/clock` was removed with it.
- `composer check-platform-reqs` passes on PHP 8.3.38.
- Smoke check after removal: Laravel 10.50.5, backend 200, bootstrap API 200, settings page 200.
- `composer audit` reports advisories in 5 packages (to resolve in later phases): `enshrined/svg-sanitize`, `laravel/framework`, `laravel/serializable-closure`, `nesbot/carbon`, `predis/predis`.

Next: Phase 2 (Laravel 10 to 12) when approved.

### 2026-12-26: Phase 2 complete (Laravel 12)

- Upgraded to Laravel Framework 12.78.0 with Sanctum 4.5.0, Spatie Permission 6.25.0, Spatie Sitemap 8.0.0, Debugbar 4.4.5, PHPUnit 11.5.58, `enshrined/svg-sanitize` 1.1.1, `psr/log` 3.x and `predis/predis` 3.8.2.
- `unicodeveloper/laravel-paystack` 1.2.0 blocks Laravel 12 (max illuminate/support 11). Added a local compatibility copy at `packages/laravel-paystack` (version 1.2.1) via a Composer `path` repository (`symlink: false`), widened its Laravel/PHP constraints, and declared the `$url` property to avoid PHP 8.3 dynamic property deprecation. Package API and facade stay unchanged.
- `maatwebsite/excel` 3.1.70 already supports Laravel 12/13, so the constraint stayed `^3.1`. `intervention/image` 2.7.2 is kept for Phase 4.
- Spatie Permission v6 middleware classes moved to `Spatie\Permission\Middleware\*`; updated the `role`, `permission`, and `role_or_permission` aliases in `app/Http/Kernel.php`.
- Config compatibility:
  - Cache reads `CACHE_STORE` first and falls back to `CACHE_DRIVER`; admin settings still save `CACHE_DRIVER` and now also sync `CACHE_STORE`.
  - Mail reads `MAIL_MAILER` with `MAIL_DRIVER` fallback (adds `mail.default` while keeping `mail.driver`).
  - Filesystem reads `FILESYSTEM_DRIVER` with `FILESYSTEM_DISK` fallback.
- Migrated `phpunit.xml` to the PHPUnit 11 schema and added `CACHE_STORE` / `MAIL_MAILER` test env keys.
- Kept the legacy `app/Http/Kernel.php`, `app/Console/Kernel.php`, and `app/Providers/RouteServiceProvider.php` registration because Laravel 12 still boots and runs with them (verified by tests and HTTP smoke checks). Moving to the new `bootstrap/app.php` structure is deferred until needed in Phase 3/4 to avoid unnecessary middleware risk.
- `composer audit`: no security vulnerability advisories. Remaining 6 abandoned packages (not security advisories): `doctrine/annotations`, `doctrine/common`, `niklasravnsborg/laravel-pdf`, `paypal/paypal-checkout-sdk`, `paypal/paypalhttp`, `simplesoftwareio/simple-qrcode`.
- Checks:
  - `php artisan about`: Laravel 12.78.0 on PHP 8.3.38.
  - `composer check-platform-reqs`: passes.
  - `php artisan test`: 10 passed, 1 failed (same pre-existing `test_authenticated_customer_extended_endpoints_return_ok`).
  - HTTP 200: backend, bootstrap API, storefront, `/admin/settings?tab=system`, `/admin/dashboard`, homepage, product search, categories, cart, checkout summary.
  - `php artisan route:list` still fails on the pre-existing missing `App\Http\Controllers\MyFatoorahController` route class.
- Backup of the pre-upgrade lock: `C:\xampp8.2\backups\ecommerceNext_20261226\composer.lock.before-phase2`.

Next: Phase 3 (Laravel 12 to 13) after user approval.

### 2026-12-26: Phase 3 complete (Laravel 13)

- Upgraded to Laravel Framework 13.49.0 on PHP 8.3.38. Sanctum 4.5.0, Spatie Permission 6.25.0, Spatie Sitemap 8.0.0, Debugbar 4.4.5, PHPUnit 11.5.58, `maatwebsite/excel` 3.1.70, `predis/predis` 3.8.2, and the local Paystack 1.2.1 copy already support Laravel 13.
- `kingflamez/laravelrave` `dev-master` blocked Laravel 13 (max illuminate/support 12). Added a local compatibility copy at `packages/laravelrave` (version 4.2.2) via the Composer `path` repository, widened its Laravel constraint to include 13, and declared `$secretHash` to avoid PHP 8.3 dynamic property deprecation. Package API and facade stay unchanged.
- Legacy `app/Http/Kernel.php`, console kernel, and `RouteServiceProvider` still work on Laravel 13 (middleware aliases and package bindings verified), so no bootstrap rewrite was needed in this phase.
- `composer audit`: no security vulnerability advisories; the same 6 abandoned packages remain.
- Checks:
  - `php artisan about`: Laravel 13.49.0 on PHP 8.3.38.
  - `composer check-platform-reqs`: passes.
  - `php artisan test`: 10 passed, 1 failed (same pre-existing `test_authenticated_customer_extended_endpoints_return_ok`).
  - HTTP 200: backend, bootstrap API, storefront, `/admin/settings?tab=system`, `/admin/dashboard`, homepage, product search, categories, cart, checkout summary.
  - `role`, `permission`, `role_or_permission`, `api_v1_role` middleware aliases resolve; Paystack and Rave bindings resolve; mail/cache/filesystem defaults remain `smtp`/`file`/`local`.
  - `php artisan route:list` still fails on the pre-existing missing `App\Http\Controllers\MyFatoorahController` route class.
- Backup of the pre-upgrade lock: `C:\xampp8.2\backups\ecommerceNext_20261226\composer.lock.before-phase3`.

Next: Phase 4 (third-party package code fixes such as `intervention/image`) after user approval.

### 2026-12-26: Phase 4 complete (packages and runtime fixes)

- Upgraded `intervention/image` from `^2.5` (2.7.2) to `^4.4` (4.4.4, with `intervention/gif` 5.0.5) to work with Laravel 13's built-in `Illuminate\Support\Facades\Image` API. Added the missing `Illuminate\Image\ImageServiceProvider` and `Illuminate\Concurrency\ConcurrencyServiceProvider` to `config/app.php` providers because this app still uses the legacy provider list.
- Updated the four upload controllers from the removed `Image::make()->encode()/resize()/save()/filesize()` API to `Image::fromPath()->toFormat()->quality()`, `scale()` and `toBytes()` while keeping the same output paths, format setting and 1500/800 optimization rules:
  - `app/Http/Controllers/AizUploadController.php`
  - `app/Http/Controllers/Api/V2/AizUploadController.php`
  - `app/Http/Controllers/Api/V2/CustomerFileUploadController.php`
  - `app/Http/Controllers/Api/V2/Seller/SellerFileUploadController.php`
- Fixed the pre-existing `route:list` blocker: published the package's `MyFatoorahController` to `app/Http/Controllers/MyFatoorahController.php` (as the MyFatoorah package expects) and updated `Api/V2/MyfatoorahController` to use the installed library's `MyFatoorahPayment` / `MyFatoorahPaymentStatus` classes. Also fixed its `order_re_payment` callback condition.
- Removed the four dead CyberSource API routes from `routes/api.php`: the CyberSource addon is not installed (no addon row, no payment method, no controller), so those routes could not work.
- Fixed a PHP 8.3 deprecation in `Api/V2/SslCommerzController::SSLCOMMERZ_hash_varify()` by giving `$post_data` a default value.
- Kept `laravel/ui` 4.6.4: removing it breaks `Auth\LoginController` because the package supplies the `AuthenticatesUsers` trait.
- Checks:
  - `php artisan route:list` now succeeds: 833 routes, including 440 `api/v1` routes.
  - Image API test: a 2000x1000 JPEG scaled to 1500x750 and encoded as JPEG bytes; WebP encoding also verified.
  - `maatwebsite/excel` raw XLSX export works; Spatie `permission:cache-reset` runs; Socialiter/Socialite facades and payment controller classes load.
  - `php artisan test`: 10 passed, 1 failed (same pre-existing `test_authenticated_customer_extended_endpoints_return_ok`).
  - HTTP 200: backend, bootstrap API, storefront, admin settings system tab, admin dashboard, homepage, product search, categories, cart, checkout summary, frontend `/login`.
  - `composer audit`: no security vulnerability advisories; same 6 abandoned packages.
- Known remaining issues observed during checks (not caused by Phase 4): 11 API route actions reference missing controller methods (ProductController, StripeController, BkashController, KhaltiController, InstamojoController); unknown backend web routes return 500 because the custom error view references missing `frontend.layouts.app` (the Next.js frontend handles those pages).

Next: Phase 5 (tests and API contract) after user approval.

### 2026-12-26: Phase 5 complete (tests and API contract)

- Fixed the last failing existing test: `/api/v1/customer/wallet` was missing from `routes/api_v1.php`. Added `CustomerController@wallet` returning `balance`, `balance_formatted` and recent `transactions` from the existing `users.balance` and `wallets` table in the standard `success` envelope.
- Added `tests/Feature/Api/V1/Phase5ContractTest.php` with 4 focused tests using database transactions so test writes roll back:
  - Register, login and Sanctum `/auth/me` contract (with the stateful frontend `Referer` header needed for Sanctum session login).
  - Product detail, cart, checkout summary, validation and full order creation with Cash on Delivery.
  - Admin settings GET/PUT (File System & Cache values) and `POST /api/v1/admin/system/clear-cache`, with `.env` backup/restore in a `finally` block.
  - Local upload endpoint with a fake image (file deleted after the check) and customer wallet contract.
- Test results:
  - `php artisan test`: **15 passed (217 assertions)**, including all pre-existing tests.
  - Verified no test leftovers: product stock unchanged, no `phase5-*` users/orders/uploads, `.env` identical to the backup `C:\\xampp8.2\\backups\\ecommerceNext_20261226\\.env.before-phase5`.
  - Next.js proxy vs backend response top-level keys and `success` flag match for bootstrap, homepage, product search, categories, cart, checkout summary and guest wallet response.
  - Frontend `npx tsc --noEmit`: pass.
  - Frontend `npm run build`: pass (production build completed).
  - Frontend `npm test` (Vitest): could not start tests because of a Node 20.19.6 / `undici` environment error (`Cannot read properties of undefined (reading 'bind')` at `node_modules/undici/lib/interceptor/decompress.js:78`) in both forks and threads pools. Frontend code was not changed in this upgrade.
- Payment gateway callback routes are registered in `route:list`; external gateway callbacks were not invoked because that needs live credentials/network. Enabled methods (including Cash on Delivery) were checked through the checkout summary contract.

Next: Phase 6 (verification and cutover) after user approval.

### 2026-12-26: Phase 6 complete (verification and cutover)

- Fixed the `Select image` modal design in `frontend/src/components/media/MediaLibraryModal.tsx`: the global liquid-modal runtime was attaching to the media picker and replacing its white panel/overflow with an SVG fill sized before the library loaded, which left the footer outside the panel. The modal now opts out with `data-no-modal-fx` and keeps its own white panel, rounded corners, shadow and fixed footer. Checked in the admin Shipping > Shipping Carriers > Edit Carrier > Upload flow: dialog background is white, footer is inside the dialog bounds and the image grid scrolls between the fixed header and footer.
- `php artisan about`: Laravel **13.49.0**, PHP **8.3.38**, environment local.
- `composer check-platform-reqs`: exit 0; all platform requirements succeed.
- `php artisan route:list --json`: exit 0; **834 routes**, including **441 `api/v1` routes**; expected routes exist (`bootstrap`, `auth/login`, `customer/wallet`, `admin/system/clear-cache`, `checkout/summary`, `uploads`, `products/{slug}`).
- `php artisan test`: **15 passed (224 assertions)**, exit 0. Strengthened the admin settings contract test to assert the PUT request writes `.env` (`FILESYSTEM_DRIVER`, `CACHE_DRIVER`, `CACHE_STORE`, `SESSION_DRIVER`) and the matching `business_settings` rows, then restores `.env`.
- `/admin/settings?tab=system` loaded in the browser after admin login: **File System & Cache Configuration** heading, PHP 8.3.38 / Laravel 13.49.0, active cache `file`, active filesystem `local`, S3 fields and save buttons are present.
- Smoke tests passed: admin login in browser, backend root, storefront `/`, product page, `/cart`, `/checkout`, `/login`; API bootstrap, product detail, product search and checkout summary through both backend and Next.js proxy returned HTTP 200; protected guest endpoints returned HTTP 401.
- Frontend `npx tsc --noEmit` and `npm run build`: both pass after the modal fix.
- Logs: no new entries in the daily Laravel log after 14:55; Apache error log line count unchanged at 4295 (last entries are the 14:07 Apache startup notices). `.env` still matches the pre-Phase-5 backup.
- Existing known limitation (unchanged): Vitest cannot start on Node 20.19.6 because of the `undici` environment error documented in Phase 5; frontend typecheck and production build pass.
