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

- [ ] `php artisan about` shows Laravel 13.x and PHP 8.3.38
- [ ] `composer check-platform-reqs` passes
- [ ] `php artisan route:list` succeeds and expected api/v1 routes exist
- [ ] `php artisan test` passes (or known failures documented with reason)
- [ ] `/admin/settings?tab=system` loads File System & Cache Configuration
- [ ] Saving File System & Cache settings still works and updates `.env` + config
- [ ] Admin login, storefront, product page, cart, checkout smoke test pass
- [ ] No new errors in `storage/logs/laravel.log` or Apache error log
- [ ] Backend, frontend, and API all return expected HTTP codes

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
