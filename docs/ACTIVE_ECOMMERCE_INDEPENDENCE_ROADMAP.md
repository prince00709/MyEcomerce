# Active eCommerce License Independence Roadmap

- **Prepared for:** Prince
- **Date:** 30 December 2026
- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ `8bc4e8e`)
- **Companion Docs:** `docs/master_plan_v8.md`, `docs/LICENSE_OWNERSHIP_AUDIT.md`, `docs/PHASE0_BASELINE_SNAPSHOT.md`
- **Rule:** Read-only planning document. **No licensed components are modified or deleted until their replacement passes functional and regression tests in the assigned step.**

---

## 1. Full Codebase Coupling Audit (Error-Free PHP Scan Across All Directories)

Full recursive scan across `app/` (Controllers, Services, Models, Middleware, Providers, Jobs, Console, Events, Notifications, Mail), `config/`, `routes/`, and `database/seeders/` (exit code `0`):

| Directory | PHP Files | `Aiz` / `Mehedi` / Legacy Pkg | `App\Utility\*` | `mpdf` / `laravel-pdf` | `svg-sanitize` | `Helpers.php` fns |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| `app/Http/Controllers/Api/V1` | 36 | **0** | **2** | 0 | 0 | **27** |
| `app/Services` | 82 | **2** | **4** | **1** | 0 | **17** |
| `app/Models` | 203 | 0 | 0 | 0 | 0 | **5** |
| `app/Http/Middleware` | 28 | 0 | 0 | 0 | 0 | **7** |
| `app/Providers` | 6 | 0 | 0 | 0 | 0 | **1** |
| `app/Jobs` | 0 | 0 | 0 | 0 | 0 | 0 |
| `app/Console` | 8 | 0 | 0 | 0 | 0 | **3** |
| `app/Events` | 0 | 0 | 0 | 0 | 0 | 0 |
| `app/Notifications` | 10 | 0 | 0 | 0 | 0 | **8** |
| `app/Mail` | 10 | 0 | 0 | 0 | 0 | **1** |
| `config` | 27 | 0 | 0 | **1** | 0 | 0 |
| `routes` | 24 | **4** | 0 | 0 | 0 | 0 |
| `database/seeders` | 20 | 0 | 0 | 0 | 0 | **1** |
| **Dead / Legacy — `Api/V2`** | 90 | **2** | **12** | **1** | 0 | **64** |
| **Dead / Legacy — Root Controllers** | 97 | **9** | **18** | **2** | **1** | **89** |
| **Dead / Legacy — `Payment/`** | 24 | — | — | — | — | **21** |
| **Dead / Legacy — `Seller/`** | 21 | — | — | — | — | **15** |

### Exact Active-Layer Coupling Files Verified
- **`Api/V1` → `App\Utility\*` (2):** `AdminCatalogController.php`, `CatalogController.php`
- **`Services` → `Aiz` / `CombinationBuilder` (2):** `app/Services/ProductService.php`, `app/Services/ProductStockService.php`
- **`Services` → `App\Utility\*` (4):** `OrderService.php`, `OTP/Mimo.php`, `ProductService.php`, `ProductStockService.php`
- **`Services` + `Config` → `mpdf` / `laravel-pdf` (2):** `app/Services/AI/Reports/ReportExportService.php`, `config/app.php`
- **`Models` → `Helpers.php` (5):** `Blog.php`, `BrandsImport.php`, `HeaderMenuItem.php`, `OrdersExport.php`, `ProductsImport.php`
- **`Middleware` → `Helpers.php` (7):** `ApiV1RoleMiddleware.php`, `CheckForMaintenanceMode.php`, `IsAppUserUnbanned.php`, `isPreorder.php`, `IsUnbanned.php` (+2 more)
- **`Providers` → `Helpers.php` (1):** `app/Providers/ComposerServiceProvider.php`
- **`Console` → `Helpers.php` (3):** `CancelUnpaidOrders.php`, `UpdateCurrencyRates.php`, `Kernel.php`
- **`Notifications` & `Mail` → `Helpers.php` (9):** `AppEmailVerificationNotification.php`, `EmailVerificationNotification.php`, `OrderNotification.php`, `PasswordResetRequest.php`, `PayoutNotification.php` (+3 more), `app/Mail/Concerns/LocalizedMail.php`
- **`Routes` → `Aiz` (4):** `routes/web.php`, `routes/api.php`, `routes/admin.php`, `routes/seller.php`

### Critical Sequencing Findings From This Expanded Audit
1. **`mpdf/mpdf` (`GPL-2.0-only`) is used in 4 places**, not just invoices: `InvoiceController.php`, `PosController.php`, `Api/V2/InvoiceController.php`, AND **`app/Services/AI/Reports/ReportExportService.php`** (plus `config/app.php`). All of them must be migrated — and the replacement PDF engine **must be chosen ONLY after testing both a Bangla (`bn`) and an Arabic RTL (`ar`) invoice PDF** to confirm complex script shaping and RTL ligatures render accurately.
2. **`app/Http/Helpers.php` CANNOT be deleted while 189 dead/legacy/V2 files still reference it** (`LegacyRootCtrl: 89`, `Api/V2: 64`, `Payment/: 21`, `Seller/: 15`) plus `Models (5)`, `Middleware (7)`, `Providers (1)`, `Console (3)`, `Notifications (8)`, `Mail (1)`, `Seeders (1)`. All dead legacy code and V2 code depending on `Helpers.php` must be **removed (or cleanly decoupled if any V2 endpoint is retained) BEFORE removing `Helpers.php` from `composer.json` autoload**.

---

## 2. Classification: What Can Remain vs. What Requires Replacement / Clearance

### 2A. Components That Can Remain Under Existing Permissive OSS Licenses
*(Retain with standard attribution in `THIRD_PARTY_LICENSES.txt` — no replacement required.)*
- **Backend Framework & Core (MIT / Apache-2.0 / ISC):** `laravel/framework`, `laravel/sanctum`, `laravel/socialite`, `laravel/tinker`, `spatie/laravel-permission`, `spatie/laravel-sitemap`, `spatie/db-dumper`, `guzzlehttp/guzzle`, `intervention/image`, `league/flysystem-aws-s3-v3`, `maatwebsite/excel`, `predis/predis`, `simplesoftwareio/simple-qrcode`, `stichoza/google-translate-php`, `stripe/stripe-php`, `paypal/paypal-checkout-sdk` (`Apache-2.0`), `twilio/sdk`, `rmccue/requests` (`ISC`).
- **Frontend Stack (All 35 npm packages — MIT / Apache-2.0 / ISC):** `next`, `react`, `react-dom`, `@tanstack/react-query`, `axios`, `zustand`, `zod`, `react-hook-form`, `@hookform/resolvers`, `framer-motion`, `recharts`, `sweetalert2`, `react-toastify`, `clsx`, `tailwind-merge`, `date-fns`, `@tiptap/*`, `class-variance-authority` (`Apache-2.0`), `lucide-react` (`ISC`).
- **Custom-Built Code (100% Owned):** `frontend/src/**`, `app/Http/Controllers/Api/V1/**`, `app/Services/**`, `database/migrations/2026_12_*.php`.

### 2B. Components Requiring Progressive Replacement
- **Active eCommerce PHP Application Code:** `app/Http/Helpers.php` (3,483L), 97 root legacy controllers, 24 legacy `Payment/` controllers, 21 legacy `Seller/` controllers, 90 legacy `Api/V2/` controllers, 16 `app/Utility/*` classes, `AizUploadController`, `InvoiceController`, 18 unmounted Blade route files, `routes/api.php` & `routes/api_seller.php`, 19 legacy Blade views, `sqlupdates/` (117 SQL files).
- **Active eCommerce Composer & Vendored Packages:** `aiz-packages/color-code-converter`, `aiz-packages/combination-generate`, `mehedi-iitdu/core-component-repository`, `packages/laravel-paystack`, `packages/laravelrave`.
- **GPL Copyleft & Proprietary Backend Packages:** `mpdf/mpdf` (`GPL-2.0-only`), `enshrined/svg-sanitize` (`GPL-2.0-or-later`), `myfatoorah/laravel-package` (`GPL-3.0-only`), `authorizenet/authorizenet` (`proprietary`).
- **Unused Legacy Payment SDKs:** `anandsiddharth/laravel-paytm-wallet`, `instamojo/instamojo-php`, `iyzico/iyzipay-php`, `mercadopago/dx-php`, `sebacarrasco93/laravel-payku`, `kingflamez/laravelrave`, `unicodeveloper/laravel-paystack`, `laracasts/flash`.

### 2C. Components Requiring Owner Legal / Provenance Clearance (Confirmed Before Commercial Sale)
- **Active eCommerce Base Database Schema & Core Eloquent Models (`app/Models/*`):** Owner must confirm license/resale rights or decide on clean-room model/migration consolidation before commercial sale.
- **Bundled Media & Static Assets (`public/uploads/*`, `frontend/public/*`):** Verify commercial redistribution rights for every shipped image/font/demo graphic.

---

## 3. Permanent Architectural Rule (Effective From Phase 1 Onward)

> **No New Legacy Coupling Rule:**
> Every new feature, service, controller, model, middleware, notification, or command written from Phase 1 onward **MUST** use independent `App\Support\*` and `App\Services\*` classes. New code must never call `app/Http/Helpers.php`, `App\Utility\*`, `Aiz*`, `CoreComponentRepository`, or legacy root controllers. An automated CI static check (Phase 4) will enforce this across `app/`, `config/`, and `routes/`.

---

## 4. Component-by-Component Progressive Replacement Schedule

| ID | Legacy Component / Package | Target Step | Priority | Dependencies | Independent Replacement | Affected Files | Required Tests Before Removal | Completion Criteria |
| :- | :--- | :-: | :-: | :--- | :--- | :--- | :--- | :--- |
| **R1** | Legacy V2 Mobile APIs (`routes/api.php`, `routes/api_seller.php`) & Legacy `web.php` Payment Callbacks | **Phase 1** | **Critical (Isolate)** | Phase 0 | Env kill-switches (`ENABLE_V2_MOBILE_API=false`, `ENABLE_LEGACY_WEB_ROUTES=false`) | `app/Providers/RouteServiceProvider.php`, `routes/web.php`, `.env.example` | Feature tests confirming `/api/v2/*` & legacy callbacks return `404` when OFF | Zero unauthenticated legacy routes reachable by default |
| **R2** | `routes/web.php` Legacy Auth/Download Entry Points (`AizUploadController::attachment_download`, `Auth\LoginController`, `Auth\VerificationController`) + `enshrined/svg-sanitize` (`GPL-2.0`) | **Phase 1** | **Critical** | Phase 0 | Independent `Api\V1\MediaDownloadController`, `SocialAuthController`, `EmailVerificationController`; strict raster-only or clean MIT/DOMDocument SVG sanitizer | `routes/web.php`, `routes/api_v1.php`, `UploadController.php`, `composer.json` (remove `enshrined/svg-sanitize` once zero refs) | `SecurityIdorTest`, `UploadAndXssSecurityTest`, OAuth & email verification tests | Active app no longer routes through `AizUploadController` or `CoreComponentRepository`; `enshrined/svg-sanitize` removed |
| **R3** | Independent Foundation Facades (`App\Support\Settings`, `App\Support\MediaUrl`, `App\Support\Translator`) | **Phase 1 → Phase 2** | **High** | Phase 0 | Clean, typed, cache-backed classes replacing `get_setting()`, `uploaded_asset()`, `static_asset()`, `my_asset()`, `translate()` for all new code | New `app/Support/Settings.php`, `app/Support/MediaUrl.php`, `app/Support/Translator.php` | Unit tests covering cache hit/miss, defaults, EN/BN/AR locales, local & S3 URLs | Foundation classes live & tested; all Phase 2+ code uses them exclusively |
| **R4** | `myfatoorah/laravel-package` (`GPL-3.0-only`) & `MyFatoorahController` (3 copies) + `VehicleMakeController` | **Phase 2** | **Critical (GPL)** | Phase 1 | Delete completely (Saudi & Vehicle cleanup); generic VAT/tax & multi-currency remain | `composer.json`, 3 `MyFatoorahController.php` copies, `VehicleMakeController.php` | Full PHPUnit suite + checkout payment method listing test | `myfatoorah/laravel-package` absent from `composer.json` & `composer.lock` |
| **R5** | `single_price()` & `get_system_default_currency()` from `app/Http/Helpers.php` | **Phase 3** | **High** | Phase 2 | Independent `App\Support\Money` (`DECIMAL(20,4)` / `currencies.decimal_places`) | `app/Support/Money.php`, `frontend/src/lib/money.ts`, all `Api/V1`, `Services`, `Models`, `Console`, `Notifications` call sites | Precision parity tests (`0`-dec JPY, `2`-dec BDT/USD, `3`-dec KWD) in PHPUnit & Vitest | `0` calls to `single_price()` or `get_system_default_currency()` outside legacy dead code |
| **R6** | CI Anti-Legacy Guardrail | **Phase 4** | **Medium** | Phase 1 | Automated static check script scanning `app/`, `config/`, `routes/` to block new legacy coupling | `scripts/check-legacy-coupling.php` + CI step | CI test verifying script catches forbidden imports & passes on clean baseline | Enforced automatically on every commit/PR |
| **R7** | `addon_is_activated()` & `mehedi-iitdu/core-component-repository` | **Step 1** | **High** | Phase 4 | Replace all `addon_is_activated()` calls across `Api/V1`, `Services`, `Middleware`, `Providers` with `ModuleManager::isEnabled()`; remove `mehedi-iitdu/core-component-repository` from `composer.json` | All `addon_is_activated()` call sites, `composer.json` | `ModuleManagerTest`, `Phase5ModuleToggleLifecycleTest`, full PHPUnit pass | `mehedi-iitdu/core-component-repository` removed; `0` `addon_is_activated()` calls in active layers |
| **R8** | `aiz-packages/combination-generate`, `aiz-packages/color-code-converter`, and `App\Utility\*` calls in Catalog (`AdminCatalogController`, `CatalogController`, `ProductService`, `ProductStockService`) | **Step 3** | **High** | Step 2 | Clean-room `App\Support\VariantCombinationGenerator`, `ColorHelper`, `CategoryTreeHelper`; remove both `aiz-packages/*` from `composer.json` | `AdminCatalogController.php`, `CatalogController.php`, `ProductService.php`, `ProductStockService.php`, `composer.json` | Cartesian variant generation + color conversion tests + `Phase1ProductCoreTest` | Both `aiz-packages/*` removed from `composer.json`; `0` `App\Utility` calls in catalog layer |
| **R9** | Legacy `PosUtility` & `PosController` (`mpdf` receipt) + `OrderService` `App\Utility` calls | **Step 8** | **High** | Step 4, Step 6 | Independent `App\Services\PosService` + clean 80mm thermal & A4 HTML/CSS receipt renderer | `app/Services/PosService.php`, `app/Services/OrderService.php`, `Api/V1/PosController.php` | POS shift, checkout, stock deduction, cash variance & receipt render tests | Zero dependency on `PosUtility`, legacy `PosController`, or `OrderService` legacy utilities |
| **R10** | Non-GPL PDF Engine (`InvoiceController`, `ReportExportService.php`, `config/app.php`, `mpdf/mpdf` `GPL-2.0-only`, `niklasravnsborg/laravel-pdf`) + 24 Legacy `Payment/*.php` Controllers + `authorizenet` (`proprietary`) & Unused Payment SDKs + Vendored `packages/laravel-*` | **Step 9** *(PDF eval)* → **Step 18** *(`ReportExportService`)* | **Critical (GPL + Proprietary)** | Step 8, Step 8.5 | **First run a real PDF benchmark spike rendering both a Bangla (`bn`, conjunct shaping) and an Arabic RTL (`ar`, RTL + ligatures) invoice** (evaluating headless Chromium/Playwright HTML-to-PDF, WeasyPrint, or DomPDF+HarfBuzz). Choose the winning non-GPL engine based on verified EN/BN/AR output, migrate `InvoicePdfService` (Step 9) AND `app/Services/AI/Reports/ReportExportService.php` (Step 9/18) + `config/app.php`, then remove `mpdf/mpdf` & `niklasravnsborg/laravel-pdf`. Also remove 24 legacy `Payment/*.php`, `authorizenet`, unused SDKs, and `packages/laravel-*`. | `app/Services/InvoicePdfService.php`, `app/Services/AI/Reports/ReportExportService.php`, `config/app.php`, `composer.json`, `app/Http/Controllers/Payment/*.php`, `packages/laravel-*` | **Mandatory EN + Bangla + Arabic RTL invoice PDF rendering test**, signed invoice test, `PaymentWebhookReplayTest`, sandbox gateway tests | `mpdf/mpdf` (`GPL-2.0`) and `authorizenet` (`proprietary`) removed from `composer.json` only after EN/BN/AR PDF visual & automated tests pass |
| **R11** | Remaining `App\Utility\*` (`EmailUtility`, `SmsUtility`, `SendSMSUtility`, `NotificationUtility`, `OTP/Mimo.php` `MimoUtility`) | **Step 14** | **Medium** | Step 8.5, Step 10 | Independent queued `App\Services\Notifications\NotificationDispatcher` + `App\Services\OtpService` | `app/Services/Notifications/*`, `app/Services/OTP/Mimo.php`, delete `app/Utility/*.php` (16 files) once zero active + dead refs remain | Queued email/SMS/DB notification tests + full PHPUnit regression | Zero references to `App\Utility\*` anywhere in `app/` |
| **R12** | **Dead & V2 Code Removal BEFORE Retiring `app/Http/Helpers.php` (3,483L)** | **Step 17** | **Critical** | Steps 1–16 | **Strict Two-Stage Order:**<br>**Stage 12a (Prerequisites):** Migrate all remaining active `Helpers.php` calls across `Api/V1` (27), `Services` (17), `Models` (5), `Middleware` (7), `Providers` (1: `ComposerServiceProvider`), `Console` (3), `Notifications` (8), `Mail` (1: `LocalizedMail`), and `Seeders` (1) to `App\Support\Settings` / `Translator` / `MediaUrl` / `Money`.<br>**Stage 12b (Remove Dead/V2 Consumers First):** Delete all dead legacy controllers (`LegacyRootCtrl` 89, `Payment/` 21, `Seller/` 15, `App\Utility` 16) and remove or explicitly decouple `Api/V2/*` (64 files) + `routes/api.php` / `routes/api_seller.php` **BEFORE** touching `Helpers.php`.<br>**Stage 12c (Retire `Helpers.php`):** Verify static audit shows `0` remaining references across the entire codebase, then remove `"files": ["app/Http/Helpers.php"]` from `composer.json` and delete `app/Http/Helpers.php` & `AizUploadController`. | All remaining `Helpers.php` callers, dead legacy controllers, `Api/V2/*`, `composer.json`, `app/Http/Helpers.php` | Automated repo-wide scan (`0` refs to `Helpers.php` functions) + full PHPUnit + Vitest + `i18n:check` + `tsc` + `next build` | `Helpers.php` deleted only after `0` dead/V2/active consumers remain; zero broken classes or artisan commands |
| **R13** | Final Cleanup & Commercial Independence Verification (Unmounted Blade Routes/Views, `sqlupdates/`, License Manifest, Clean Install) | **Step 19** | **Final Gate** | Steps 1–18 | Delete remaining unmounted Blade route files (`routes/admin.php`, `seller.php`, `preorder.php`, etc.), legacy Blade views, `sqlupdates/v15..v999.sql` (after clean consolidated schema migration); generate `THIRD_PARTY_LICENSES.txt`; run automated commercial cleanliness scan | `routes/*`, `resources/views/*`, `sqlupdates/*`, `docs/THIRD_PARTY_LICENSES.txt` | Blank-server fresh install test + automated scan asserting `0` `aiz`, `CoreComponentRepository`, `GPL`, `proprietary`, `.env`, or demo secrets in release zip | **Step 19 is final verification & sweep — progressive replacement already completed and tested across Phases 1–3 & Steps 1–17.** |
