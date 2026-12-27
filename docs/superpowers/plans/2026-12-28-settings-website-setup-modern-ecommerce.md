# Settings, Website Setup & Modern E-Commerce Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver instant Settings tab switching backed by MySQL indexing, repair every Payment Gateway and Shipping bug, remove all automotive/spare-parts remnants in favor of a modern multi-vendor e-commerce identity (`ecomerceNext`), redesign all 10 Website Setup admin pages with SweetAlert2 and layout-connected Homepage controls, and redesign the storefront Headers, Footers, Auth Layouts, CMS/Policy/Contact pages, and all non-selected Homepage templates while strictly preserving the currently active `metro` homepage.

**Architecture:** Six incremental, independently verifiable phases: (1) MySQL indexing migration + missing `manual_payment_methods` table + shallow/prefetched Settings tab navigation; (2) Payment Gateways & Shipping backend/frontend bug fixes with Admin↔Checkout parity; (3) DB/backend/frontend de-automotive cleanup and rich multilingual system-page seeding; (4) shared Website Setup design primitives, layout-capability registry (`homepage-layouts.ts`), live interactive previews, and full SweetAlert2 redesign of all 10 Website Setup admin pages; (5) storefront Header polish, Footer redesign, Auth Layout redesign, and modern admin-grade CMS/Policy/Contact pages; (6) redesign of all 7 non-selected Homepage templates while preserving `metro` untouched, followed by full-stack verification.

**Tech Stack:** Laravel 11 + PHP 8.3 (`c:\xampp8.2\php\php.exe`) + MySQL (`db_ecommerce`), Next.js 16.5.3 + React 19 + TypeScript + Tailwind CSS v4 + TanStack Query + Framer Motion + SweetAlert2 (`frontend/src/lib/alert.js`).

**Spec:** User brief + live database/codebase audit conducted 2026-12-28 (`business_settings.homepage_select = 'metro'`, `header_element = '1'`, `authentication_layout_select = 'boxed'`, 10 system rows in `pages` with 9 having `content_len = 0`, 47,940-row `cities` and 40,559-row `translations` tables lacking secondary indexes, and missing `manual_payment_methods` table).

## Global Constraints

- **Preserve Active Homepage (`metro`):** `business_settings.homepage_select` is currently `metro`. Do NOT alter `metro`'s Bento hero, `ShopByCategorySection`, `DiagonalWaveItem`, `ScrubbedDriftSection`, `PerspectiveUnfoldItem`, `FlyTowardsYouSection`, `ProductCard3DDemo`, or `PageTurnDeckSection`. Only swap the single `<Wrench />` icon in `StorefrontSharedLowerSections` for `<ShieldCheck />` and honor explicit user toggles without changing default appearance.
- **Zero Automotive / Spare-Parts Copy or Controls:** Target domain is a modern general multi-vendor e-commerce marketplace (Electronics, Fashion, Home & Living, Beauty, Lifestyle, B2B Wholesale). Remove all auto-parts, spare-parts, vehicle finder, VIN decoder, garage, workshop, NAPA, OEM/OES auto, brake/oil/filter, Motorsport, Riyadh/KSA-only phone (`+966`) & `mada` defaults from Homepage, Website Setup, Headers, Footers, Auth, Storefront Pages, Demo Data, and API defaults.
- **Design & Motion Craft Floor (`impeccable` + `frontend-design` + `emil-design-eng` + `choreograph` + `animation-performance`):**
  - Admin pages use **Operate** mode (scanability, admin CSS variables `--admin-card`, `--admin-line`, `--admin-ink`, `--admin-muted`, `--admin-accent`, `--admin-accent-strong`, `admin-card`, `admin-accent-btn` — compatible with live Color Presets; zero hardcoded `#E31824` overrides on admin controls).
  - Policy/Legal pages use **Read** mode (`65–75ch` reading measure, structured TOC, ≥4.5:1 text contrast, calm spacing).
  - Storefront Homepages, Headers, Footers, Auth, and Contact use **Persuade / Experience** modes (distinct visual point of view per template, active-voice UX copy, no AI cliché eyebrows/nested card soup).
  - Motion rules: composite-only `transform`/`opacity` (zero layout-property animation), UI transitions `<250ms` using `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (drawers `cubic-bezier(0.32, 0.72, 0, 1)`), tactile `:active` `scale(0.97)`, entry `scale(0.96) -> 1` (never `scale(0)`), origin-aware popovers, full `prefers-reduced-motion` support.
- **SweetAlert2 Everywhere in Website Setup, Payments & Shipping:** Every save, apply, toggle, add, edit, reorder, reset, and delete action MUST use `confirmAction`, `notifySuccess`, and `notifyError` from `frontend/src/lib/alert.js`. Never use `window.confirm()` or legacy `notify.success/error` toasts in these pages.
- **Environment & Git Rules:** Shell is Windows PowerShell 5.1 (use `;`, never `&&`/`||`). Always execute PHP via `c:\xampp8.2\php\php.exe`. Build on existing uncommitted admin motion/color-preset files without overwriting or reverting them. Do NOT commit until user approves.

## Review Focus

1. **Selected Homepage Preservation (`metro`):** Saving Homepage Settings, reordering Homepage Sections, or running the de-automotive DB migration must leave `/` rendering `metro` identically with zero broken media, missing sections, or layout shift. (Pinned in Tasks 5, 8, 12.)
2. **Offline Payments & Gateway Admin↔Checkout Parity:** Creating/editing/deleting manual payment methods must persist in MySQL and appear in `/api/v1/checkout/summary` when `offline_payment` is active; toggling any gateway (SSLCommerz, bKash, Nagad, Bank Transfer, COD, Stripe, PayPal) must match between `/admin/payments` and `/checkout`; saving credentials with masked `'********'` must never overwrite stored secrets. (Pinned in Tasks 1, 3.)
3. **Instant Settings Tab Switching & Browser History Sync:** Clicking any Settings sub-tab (`Languages`, `Currency`, `VAT & Tax`, `SMTP`, `Order Config`, `Social Logins`, `Facebook`, `Google`, `General`, `Color Presets`, `Payment Methods`, `Offline Payments`, all 7 `Shipping` tabs, all 10 `Website Setup` routes, `Staffs`, `System`, `Uploaded Files`) must respond immediately with zero full-page skeleton flash, accurate active indicator, and working browser Back/Forward navigation. (Pinned in Task 2.)
4. **System CMS Pages & `/contact-us` Route Parity:** Every preview link from `/admin/website/pages` (`/`, `/seller-policy`, `/return-policy`, `/support-policy`, `/terms`, `/privacy-policy`, `/contact-us`, `/seller-legal-notice`, `/seller-withdrawal-policy`, `/seller-terms-and-conditions`) plus custom slugs must render rich modern e-commerce content in EN, AR (RTL), and BD — never empty white boxes, 404 `/page/*` links, or unformatted HTML walls. (Pinned in Tasks 5, 9, 10, 11.)
5. **Backward Compatibility for Legacy Identifiers:** Any existing DB value or preview URL referencing `napa_pro`, `local_ksa`, `SAUDI_BANK_*`, or `header_element = "1"` must resolve seamlessly to the redesigned modern e-commerce templates and labels without 422 validation errors or broken checkout. (Pinned in Tasks 3, 4, 8, 10, 12.)

---

## File Structure Map

| Area | Files Created / Modified | Responsibility |
|---|---|---|
| DB & Cache | `database/migrations/2026_12_28_000001_add_settings_shipping_website_indexes.php` (Create)<br>`database/migrations/2026_12_28_000002_clean_automotive_and_seed_system_pages.php` (Create) | Idempotent secondary indexes on 20 tables, create missing `manual_payment_methods` table, clean automotive DB rows, seed rich EN/AR/BD content for all 9 empty system CMS pages. |
| Instant Tabs | `frontend/src/lib/admin-tab-navigation.ts` (Modify)<br>`frontend/src/lib/admin-settings-prefetch.ts` (Create)<br>`frontend/src/components/admin/shell/AdminModuleTabs.tsx` (Modify)<br>`frontend/src/app/(admin)/admin/settings/page.tsx` (Modify)<br>`frontend/src/app/(admin)/admin/payments/page.tsx` (Modify)<br>`frontend/src/app/(admin)/admin/shipping/page.tsx` (Modify)<br>`frontend/src/app/(admin)/admin/staff/page.tsx` (Modify) | Shallow `pushState` switching for all Settings/Payments/Shipping/Staff tabs, URL change synchronization, hover/focus/idle route + React Query prefetching, `staleTime` + `keepPreviousData` caching. |
| Payments & Shipping Fixes | `app/Http/Controllers/Api/V1/Admin/AdminSettingsController.php` (Modify)<br>`app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php` (Modify)<br>`app/Http/Controllers/Api/V1/Admin/AdminLocationController.php` (Modify)<br>`app/Http/Controllers/Api/V1/CheckoutController.php` (Modify)<br>`frontend/src/components/admin/AdminShippingLocationsTab.tsx` (Modify) | Fix missing `DB` import, surgical cache invalidation, `manual_payment_methods` checkout exposure, Admin↔Checkout gateway parity, shipping provider secret masking, country ISO length/uniqueness, zone deletion cascade, location modal cascading reset. |
| Backend Website & De-Auto | `app/Http/Controllers/Api/V1/Admin/AdminWebsiteSetupController.php` (Modify)<br>`app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php` (Modify)<br>`app/Http/Controllers/Api/V1/BootstrapController.php` (Modify)<br>`app/Http/Controllers/Api/V1/HomepageController.php` (Modify)<br>`app/Services/HomepageService.php` (Modify)<br>`routes/api_v1.php` (Modify) | Layout-capability metadata on homepage endpoints, Testimonial & Partner update routes, modern e-commerce defaults across all 10 Website Setup endpoints + Bootstrap/Homepage APIs, zero automotive/KSA defaults. |
| Website Setup Admin UI (10 Pages) | `frontend/src/config/homepage-layouts.ts` (Create)<br>`frontend/src/components/admin/website/WebsiteSetupPrimitives.tsx` (Modify)<br>`frontend/src/components/admin/website/HomepageTemplatePreview.tsx` (Modify)<br>`frontend/src/components/admin/website/HeaderTemplatePreview.tsx` (Modify)<br>`frontend/src/components/admin/website/AuthLayoutPreview.tsx` (Modify)<br>All 10 admin pages under `frontend/src/app/(admin)/admin/website/*` & `frontend/src/app/(admin)/admin/ecomercenext/homepage/page.tsx` (Modify) | Unified admin-theme Website Setup studio, live iframe/component previews replacing stale automotive PNGs, layout-connected Homepage Settings & Sections, dynamic Header Settings, split-preview CMS Pages editor, SweetAlert2 on every mutation. |
| Storefront Redesigns | `frontend/src/lib/homepage-demo-data.ts` (Modify)<br>`frontend/src/components/layout/StorefrontHeader.tsx` (Modify)<br>`frontend/src/components/layout/MegaMenuBar.tsx` (Modify)<br>`frontend/src/components/layout/StorefrontFooter.tsx` (Modify)<br>`frontend/src/app/(auth)/layout.tsx` & `login/register/forgot-password/reset-password/page.tsx` (Modify)<br>`frontend/src/components/storefront/pages/StorefrontPolicyPage.tsx` (Create)<br>`frontend/src/components/storefront/pages/StorefrontContactPage.tsx` (Create)<br>`frontend/src/components/storefront/pages/StorefrontCustomCmsPage.tsx` (Create)<br>`frontend/src/app/(storefront)/[slug]/CmsPageClient.tsx` & `contact/page.tsx` (Modify)<br>`frontend/src/components/storefront/HomepageRenderer.tsx`, `HomepageTemplateLayouts.tsx`, `EcomerceNextMotionHomepage.tsx`, `NapaProHomepage.tsx`, `WelcomePopup.tsx`, `CatalogExplorer.tsx` & secondary storefront pages (Modify) | Polished animated headers (7 layouts), redesigned footers (5 layouts + live newsletter + fixed policy URLs), modern animated auth layouts (`boxed`/`free`/`focused`), bespoke modern e-commerce system & custom CMS pages + unified `/contact-us` & `/contact`, redesigned 7 non-selected homepages while keeping `metro` intact, complete automotive sweep. |

---

## Phase 1: Database Indexing, Schema Repair & Instant Settings Navigation

### Task 1: MySQL Indexing Migration, `manual_payment_methods` Table & Surgical Cache Invalidation

**Files:**
- Create: `database/migrations/2026_12_28_000001_add_settings_shipping_website_indexes.php`
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminSettingsController.php`
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php`
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminLocationController.php`

**Interfaces:**
- Consumes: Existing MySQL schema in `db_ecommerce` (`translations`, `cities`, `states`, `areas`, `countries`, `languages`, `currencies`, `taxes`, `pages`, `page_translations`, `payment_methods`, `carriers`, `carrier_ranges`, `carrier_range_prices`, `pickup_points`, `pickup_point_translations`, `uploads`, `top_banners`, `testimonials`, `partners`, `staff`).
- Produces:
  - `manual_payment_methods` table (`id`, `type`, `heading`, `description`, `photo`, `bank_info`, `created_at`, `updated_at`, index `idx_mpm_type(type)`).
  - Secondary composite indexes on all 20 audited Settings/Payments/Shipping/Website tables (idempotent helper checking `SHOW INDEX` before adding).
  - Targeted `clearSettingsAndCommerceCaches()` helper replacing destructive `Cache::flush()` calls in `AdminExtendedController` and `AdminLocationController`.

- [ ] **Step 1: Create idempotent migration `database/migrations/2026_12_28_000001_add_settings_shipping_website_indexes.php`**
  - Implement helper `addIndexIfMissing(string $table, string $indexName, string $columnSql)` using `Schema::hasTable($table)` and `DB::select("SHOW INDEX FROM `{$table}` WHERE Key_name = ?", [$indexName])`.
  - Add indexes:
    - `translations`: `idx_translations_lang_key` on `(lang, lang_key(191))`, `idx_translations_lang` on `(lang)`
    - `cities`: `idx_cities_state_status` on `(state_id, status)`, `idx_cities_country_status` on `(country_id, status)`, `idx_cities_status_name` on `(status, name(100))`
    - `states`: `idx_states_country_status` on `(country_id, status)`, `idx_states_status_name` on `(status, name(100))`
    - `areas`: `idx_areas_city_status` on `(city_id, status)`, `idx_areas_status_name` on `(status, name(100))`
    - `countries`: `idx_countries_status_name` on `(status, name)`, `idx_countries_code` on `(code)`, `idx_countries_zone_id` on `(zone_id)`
    - `languages`: `idx_languages_code_status` on `(code, status)`
    - `currencies`: `idx_currencies_code_status` on `(code, status)`
    - `taxes`: `idx_taxes_status` on `(tax_status)`
    - `pages`: `idx_pages_slug` on `(slug(191))`, `idx_pages_type` on `(type)`
    - `page_translations`: `idx_page_trans_page_lang` on `(page_id, lang)`
    - `payment_methods`: `idx_pm_name` on `(name(100))`, `idx_pm_active` on `(active)`
    - `carriers`: `idx_carriers_status` on `(status)`
    - `carrier_ranges`: `idx_cr_carrier_id` on `(carrier_id)`
    - `carrier_range_prices`: `idx_crp_carrier_range_zone` on `(carrier_id, carrier_range_id, zone_id)`, `idx_crp_zone_id` on `(zone_id)`
    - `pickup_points`: `idx_pickup_status` on `(pick_up_status)`
    - `pickup_point_translations`: `idx_pickup_trans_point_lang` on `(pickup_point_id, lang)`
    - `uploads`: `idx_uploads_type_created` on `(type, created_at)`
    - `top_banners`, `testimonials`, `partners`: `(is_active, sort_order)`
    - `staff`: `idx_staff_user_id` on `(user_id)`, `idx_staff_role_id` on `(role_id)`
  - Create `manual_payment_methods` table if `!Schema::hasTable('manual_payment_methods')`.
  - Implement matching `down()` method dropping added indexes safely.

- [ ] **Step 2: Fix missing `DB` import in `AdminSettingsController.php` and optimize query cache invalidation**
  - Add `use Illuminate\Support\Facades\DB;` to `app/Http/Controllers/Api/V1/Admin/AdminSettingsController.php` so `product_taxes` usage query executes cleanly without silent failure.
  - Replace `Cache::flush()` in `AdminExtendedController.php` (shipping, payments, currencies, languages) and `AdminLocationController.php` with targeted `Cache::forget(...)` keys (`business_settings`, `api_v1_bootstrap_currencies_v2`, `api_v1_bootstrap_languages`, `addons`) plus `HomepageService::clearCache()`.

- [ ] **Step 3: Run migration and verify MySQL indexes & query plans**
  - Run: `& "c:\xampp8.2\php\php.exe" artisan migrate --force`
  - Run PHP `EXPLAIN` verification on `cities` (`WHERE state_id = ? AND status = 1 ORDER BY name`), `translations` (`WHERE lang = 'en'`), `pages` (`WHERE slug = 'return-policy'`), and confirm `manual_payment_methods` table exists.
  - Expected: `type = ref/range` (not `ALL`) on `cities`, `states`, `areas`, `translations`, `pages`, and `0` PHP syntax errors via `& "c:\xampp8.2\php\php.exe" -l`.

---

### Task 2: Instant Settings Tab Switching (Shallow Navigation, Prefetching & Zero-Skeleton Caching)

**Files:**
- Modify: `frontend/src/lib/admin-tab-navigation.ts`
- Create: `frontend/src/lib/admin-settings-prefetch.ts`
- Modify: `frontend/src/components/admin/shell/AdminModuleTabs.tsx`
- Modify: `frontend/src/app/(admin)/admin/settings/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/payments/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/shipping/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/staff/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/languages/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/uploads/page.tsx`

**Interfaces:**
- Consumes: `AdminNavModule` / `ResolvedNavContext` from `frontend/src/config/admin-nav-registry.ts`, `apiClient` from `frontend/src/lib/api-client.ts`.
- Produces:
  - `SHALLOW_PATHS` extended with `/admin/settings`, `/admin/payments`, `/admin/shipping`, `/admin/staff`, `/admin/addons`.
  - `navigateAdminTab(event, href): boolean` dispatching a lightweight custom event `"admin:shallow-nav"` after `window.history.pushState` so both `AdminModuleTabs` and active page components update their active tab in the same paint frame (`<16ms`).
  - `useShallowSearchParams()` hook in `frontend/src/lib/admin-tab-navigation.ts` that merges Next.js `useSearchParams()` with `"admin:shallow-nav"` + `popstate` listeners so browser Back/Forward and shallow tab clicks stay 100% synchronized.
  - `prefetchAdminSettingsHref(qc: QueryClient, router: AppRouterInstance, href: string): void` and `prefetchAllSettingsSiblings(qc: QueryClient, router: AppRouterInstance): void` in `frontend/src/lib/admin-settings-prefetch.ts` covering all 7 Settings mains and all 34 sub-tabs (`admin-settings`, `admin-languages`, `admin-settings-languages`, `admin-payments`, `admin-shipping`, `admin-shipping-locations-summary`, `admin-staff`, `admin-uploads`, and all 10 `admin-website-*` + `admin-ecomercenext-homepage` query keys).

- [ ] **Step 1: Extend `frontend/src/lib/admin-tab-navigation.ts` with Settings shallow paths & `useShallowSearchParams()`**
  - Add `/admin/settings`, `/admin/payments`, `/admin/shipping`, `/admin/staff`, `/admin/addons` to `SHALLOW_PATHS`.
  - Dispatch `window.dispatchEvent(new CustomEvent("admin:shallow-nav", { detail: { href: next } }))` inside `navigateAdminTab`.
  - Export `useShallowSearchParams(): URLSearchParams` subscribing to `window` `"admin:shallow-nav"` and `"popstate"` alongside Next.js `useSearchParams()`.

- [ ] **Step 2: Create `frontend/src/lib/admin-settings-prefetch.ts`**
  - Map every Settings-module route (`/admin/languages`, `/admin/settings`, `/admin/color-presets`, `/admin/payments`, `/admin/shipping`, `/admin/website/*`, `/admin/ecomercenext/homepage`, `/admin/staff`, `/admin/uploads`, `/admin/addons`) to its exact React Query `queryKey` + `queryFn` with `staleTime: 60_000`.
  - Export `prefetchAdminSettingsHref` (single-route hover/focus prefetch + `router.prefetch`) and `prefetchSettingsGroupSiblings` (idle-callback batched prefetch of sibling tabs in the active Settings main + primary routes of the other 6 Settings mains, throttled via `requestIdleCallback` so initial render stays unblocked).

- [ ] **Step 3: Enable Settings & global module instant tab switching in `AdminModuleTabs.tsx`**
  - Remove the `if (module.id !== "orders" && module.id !== "products") return;` gate on `handleTabClick`, `onLinkClick`, `onLinkPrefetch`, `prefetchHref`, and `siblingHrefs`.
  - Wire `module.id === "settings"` (and other multi-tab modules) into `prefetchAdminSettingsHref` on mouseenter/focus and `prefetchSettingsGroupSiblings` on mount/idle.
  - Subscribe `AdminModuleTabs` to `"admin:shallow-nav"` so the floating pill indicator glides immediately on shallow clicks.

- [ ] **Step 4: Adopt `useShallowSearchParams()` + `staleTime: 60_000` + `placeholderData: keepPreviousData` in Settings/Payments/Shipping/Staff/Languages/Uploads**
  - Replace `useSearchParams()` tab reads and `router.replace(...)` in-page tab switches in `settings/page.tsx`, `payments/page.tsx`, `shipping/page.tsx`, and `staff/page.tsx` with `useShallowSearchParams()` and shallow `window.history.pushState` + `"admin:shallow-nav"`.
  - Add `staleTime: 60_000` and `placeholderData: (prev) => prev` on the main queries in `settings`, `languages`, `payments`, `shipping`, `staff`, `uploads`, and all 10 Website Setup pages so re-visiting any tab renders instantaneously without `<TableSkeleton />`.

- [ ] **Step 5: Verify TypeScript compilation**
  - Run: `Set-Location "c:\xampp8.2\htdocs\ecommerceNext\frontend"; npx tsc --noEmit`
  - Expected: `0` errors.

---

## Phase 2: Payment Gateways & Shipping Full Audit & Bug Fixes

### Task 3: Payment Gateways End-to-End Repair & Checkout Parity

**Files:**
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php`
- Modify: `app/Http/Controllers/Api/V1/CheckoutController.php`
- Modify: `frontend/src/app/(admin)/admin/payments/page.tsx`

**Interfaces:**
- Consumes: `manual_payment_methods` table from Task 1, `confirmAction`/`notifySuccess`/`notifyError` from `frontend/src/lib/alert.js`.
- Produces:
  - Consistent payment gateway activation resolution across Admin (`paymentsOverview`) and Storefront Checkout (`getAvailablePaymentMethods`), including `manual_payment_methods` returned inside the checkout `offline_payment` payload.
  - Reliable CRUD for Offline / Manual Payment Methods (`POST/PUT/DELETE /admin/manual-payments`).

- [ ] **Step 1: Fix `AdminExtendedController::paymentsOverview()` and `togglePaymentMethod()`**
  - Update `$gatewayKeys` in `paymentsOverview()` to include `'sslcommerz_payment', 'bkash', 'nagad', 'bank_transfer_payment', 'cash_payment', 'stripe_payment', 'paypal_payment', 'offline_payment'`.
  - Ensure `bank_transfer` defaults use clean `ecomerceNext` branding (while reading/writing legacy `SAUDI_BANK_*` setting keys under the hood for zero breaking changes).
  - Return `has_credentials` boolean per gateway so the frontend knows whether secrets are already stored when rendering masked placeholders.

- [ ] **Step 2: Align `CheckoutController::getAvailablePaymentMethods()` with Admin & include Manual Payment Methods**
  - Add `isPaymentMethodActive(string $settingKey, ?string $pmName, bool $default)` matching `AdminExtendedController::isPaymentActive()`.
  - Fix `stripe_payment` and `paypal_payment` default from `true` -> `false` so disabled gateways never leak onto checkout.
  - When `offline_payment` is active and `manual_payment_methods` table exists, load all saved `manual_payment_methods` rows and attach them as `'manual_methods'` on the `offline_payment` gateway (and expose them cleanly in `/checkout`).

- [ ] **Step 3: Fix `frontend/src/app/(admin)/admin/payments/page.tsx` bugs & polish**
  - Update `MethodIcon` to match active gateway keys (`sslcommerz`, `bkash`, `nagad`, `bank_transfer`, `cash_payment`, `stripe`, `paypal`, `offline_payment`).
  - Make secret fields (`secret: true`) non-blocking when already masked (`********`) so admins can toggle Sandbox Mode or edit Store ID without re-entering secrets.
  - Align card borders, buttons, and tabs to `--admin-*` CSS variables and verify every action (Toggle, Save Credentials, Offline Toggle, Add/Edit/Delete Manual Payment) uses SweetAlert2 (`confirmAction`, `notifySuccess`, `notifyError`).

- [ ] **Step 4: End-to-end API verification for Payments**
  - Verify `php -l` on modified controllers.
  - Smoke-test via Laravel tinker/script: create, update, list, and delete a `manual_payment_methods` record; toggle `offline_payment` & `stripe`; verify `/api/v1/checkout/summary` reflects the exact same active gateways and manual methods.

---

### Task 4: Shipping All-7-Tabs Audit & Bug Fixes

**Files:**
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php`
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminLocationController.php`
- Modify: `frontend/src/app/(admin)/admin/shipping/page.tsx`
- Modify: `frontend/src/components/admin/AdminShippingLocationsTab.tsx`

**Interfaces:**
- Consumes: Indexed `countries`, `states`, `cities`, `areas`, `zones`, `carriers`, `carrier_ranges`, `carrier_range_prices`, `pickup_points` tables from Task 1.
- Produces:
  - Masked shipping provider secret API keys (`PATHAO_CLIENT_SECRET`, `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY`, `REDX_API_TOKEN`, `DHL_API_KEY`) with safe masked-value preservation on save.
  - Safe country ISO-2 validation (`size:2` + unique check), cascading zone deletion cleanup, and verified cascading modal dropdowns in `AdminShippingLocationsTab.tsx`.

- [ ] **Step 1: Fix Shipping Providers secret exposure & preservation in `AdminExtendedController.php`**
  - In `shippingOverview()`, mask non-empty values for `PATHAO_CLIENT_SECRET`, `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY`, `REDX_API_TOKEN`, `DHL_API_KEY` as `'********'`.
  - In `saveShippingProviderCredentials()`, skip updating any secret field whose incoming value is `''` or `'********'` so saved credentials are never erased.

- [ ] **Step 2: Fix Shipping Countries ISO validation & Zone deletion cascade in `AdminExtendedController.php`**
  - In `storeCountry()` and `updateCountry()`, enforce `'code' => ['required', 'string', 'size:2', 'alpha', Rule::unique('countries', 'code')->ignore($id)]` (matching MySQL `varchar(2)`) so SQLSTATE 1406 truncation errors are impossible.
  - In `deleteZone(int $id)`, wrap in `DB::transaction()` deleting related `CarrierRangePrice::where('zone_id', $id)` and resetting `Country::where('zone_id', $id)->update(['zone_id' => 0])` before deleting the zone.

- [ ] **Step 3: Audit & fix `AdminLocationController.php` and `AdminShippingLocationsTab.tsx`**
  - In `AdminLocationController::areas()`, return a consistent empty `paginatedResponse` structure if `areas` table is unavailable, and ensure `states()`/`cities()`/`areas()` avoid redundant full-table `whereHas` joins where indexed `country_id`/`state_id` direct predicates apply (e.g., `cities.country_id` when populated, or indexed `states.country_id` join).
  - In `AdminShippingLocationsTab.tsx`, verify Add/Edit modal resets `formStateId` when `formCountryId` changes and resets `formCityId` when `formStateId` changes, and validate `formStateId` / `formCityId` is selected before submitting (showing `notifyError` via SweetAlert2 instead of sending `state_id: 0` or `city_id: 0`).
  - In `shipping/page.tsx`, validate carrier weight/price slabs (`delimiter2 > delimiter1`, non-overlapping warning) and verify ISO input `maxLength={2}` in the Country modal.

- [ ] **Step 4: Functional verification of all 7 Shipping tabs**
  - Verify `php -l` on modified controllers and `npx tsc --noEmit` in `frontend`.
  - Smoke-test all 7 tabs (`configuration`, `providers`, `carriers`, `zones`, `countries`, `locations`, `pickup`) via API/browser check (create, edit, toggle, bulk update, delete, SweetAlert2 feedback).

---

## Phase 3: De-Automotive Cleanup & Modern E-Commerce Data Foundation

### Task 5: Database & Backend De-Automotive Cleanup + Rich Multilingual System Pages Seeding

**Files:**
- Create: `database/migrations/2026_12_28_000002_clean_automotive_and_seed_system_pages.php`
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminWebsiteSetupController.php`
- Modify: `app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php`
- Modify: `app/Http/Controllers/Api/V1/BootstrapController.php`
- Modify: `app/Http/Controllers/Api/V1/HomepageController.php`
- Modify: `app/Services/HomepageService.php`
- Modify: `routes/api_v1.php`

**Interfaces:**
- Consumes: `pages`, `page_translations`, `homepage_sections`, `business_settings` tables.
- Produces:
  - Clean general multi-vendor e-commerce titles/subtitles in `homepage_sections` (with `vehicle_finder` & `vehicle_manufacturers` disabled and filtered out of storefront homepage payloads).
  - Clean `business_settings` (fixes `http://domain.com` links in `header_menu_links` to relative paths `/`, `/flash-deals`, `/blogs`, `/brands`, `/categories`; strips automotive defaults without touching `homepage_select = 'metro'`).
  - Complete, well-structured HTML policy/support/contact content (EN + AR + BD) seeded into the 9 empty system rows in `pages` + `page_translations` (`seller-policy`, `return-policy`, `support-policy`, `terms`, `privacy-policy`, `contact-us`, `seller-legal-notice`, `seller-withdrawal-policy`, `seller-terms-and-conditions`).
  - New admin update endpoints for Homepage Testimonials & Partners (`PUT /admin/ecomercenext/homepage/testimonials/{id}`, `PUT /admin/ecomercenext/homepage/partners/{id}`) + `layout_capabilities` payload on `GET /admin/website/homepage-settings` and `GET /admin/ecomercenext/homepage`.

- [ ] **Step 1: Create `database/migrations/2026_12_28_000002_clean_automotive_and_seed_system_pages.php`**
  - Update `homepage_sections`: disable `vehicle_finder` and `vehicle_manufacturers`; clean `hero`, `featured_products` (fix `"Featured Featured Products"` typo), `parts_manufacturers` ("Shop by Top Brands"), `b2b_cta` ("Wholesale & Business Partnerships"), `newsletter`, and `config` JSON hero slides to modern e-commerce copy (leaving `homepage_select = 'metro'` untouched!).
  - Clean `business_settings`: fix `http://domain.com` URLs in `header_menu_links`, set `show_vehicle_finder = '0'`, `show_vehicle_selector = '0'`, `show_select_vehicle = '0'`, and replace automotive defaults in `website_header_settings` / `website_footer_settings` / `website_homepage_settings` only if they match old automotive strings.
  - Seed rich, structured HTML sections (`<h2>`, `<p>`, `<ul>`) for all 9 system pages (`seller-policy`, `return-policy`, `support-policy`, `terms`, `privacy-policy`, `contact-us`, `seller-legal-notice`, `seller-withdrawal-policy`, `seller-terms-and-conditions`) in `pages.content` (EN) and `page_translations` (`sa` Arabic and `bd` Bangla) whenever `content` is empty or `< 100` chars.

- [ ] **Step 2: Purge all automotive/KSA defaults from `AdminWebsiteSetupController.php`, `BootstrapController.php`, `HomepageService.php`, `HomepageController.php`**
  - Rewrite all template names/descriptions in `getSelectHomepage()`, `getSelectHeader()`, `getFooter()`, `getHomepageSettings()`, `getHeader()`, `getHeaderMenu()`, `getAuthLayout()`, and `getAppearance()` for modern multi-vendor e-commerce (`ecomerceNext`). Keep legacy IDs (`napa_pro` displayed as **Royal Commerce Pro — Navy & Gold**, `mega_bar` displayed as **Obsidian Contrast Bar**) accepted in validation so saved DB settings never break.
  - Remove `show_vehicle_finder`, `show_vehicle_selector`, `show_select_vehicle`, and `/garages` defaults from Website Setup responses & Bootstrap payload.
  - Add `active_homepage` and `layout_section_map` metadata to `getHomepageSettings()` and `AdminOperationsController::homepageConfig()`.
  - Add `updateTestimonial(int $id, Request $request)` and `updatePartner(int $id, Request $request)` in `AdminOperationsController.php` + routes in `routes/api_v1.php` so Homepage Sections has complete Add/View/Edit/Delete across all 4 tabs.
  - Update `HomepageService.php` so `hero` stats return `products_count`, `categories_count`, `brands_count` (keeping `parts_count` alias for safety) without querying `VehicleMake`.

- [ ] **Step 3: Run migration & verify clean DB + API payloads**
  - Run: `& "c:\xampp8.2\php\php.exe" artisan migrate --force`
  - Run quick verification check confirming `homepage_select === 'metro'`, all 9 policy/contact pages have rich non-empty `content`, and `php -l` passes on all modified PHP files.

---

### Task 6: Frontend Demo Data & Storefront Global De-Automotive Sweep

**Files:**
- Modify: `frontend/src/lib/homepage-demo-data.ts`
- Modify: `frontend/src/components/layout/MegaMenuBar.tsx`
- Modify: `frontend/src/components/storefront/WelcomePopup.tsx`
- Modify: `frontend/src/components/storefront/CatalogExplorer.tsx`
- Modify: `frontend/src/app/(storefront)/page.tsx`
- Modify: `frontend/src/app/(storefront)/quick-order/page.tsx`
- Modify: `frontend/src/app/(storefront)/rfq/page.tsx`
- Modify: `frontend/src/app/(storefront)/business/register/page.tsx`
- Modify: `frontend/src/app/(storefront)/seller/register/page.tsx`
- Modify: `frontend/src/app/(storefront)/cart/page.tsx`
- Modify: `frontend/src/app/(storefront)/checkout/page.tsx`
- Modify: `frontend/src/app/(storefront)/compare/page.tsx`
- Modify: `frontend/src/app/(storefront)/brands/page.tsx`
- Modify: `frontend/src/app/(storefront)/categories/page.tsx`
- Modify: `frontend/src/app/(storefront)/sellers/page.tsx`
- Modify: `frontend/src/app/(storefront)/blogs/page.tsx`
- Modify: `frontend/src/app/(storefront)/ai-assistant/page.tsx`

**Interfaces:**
- Consumes: `CategoryItem`, `ProductCardItem` from `frontend/src/types/index.ts`.
- Produces: Clean modern multi-vendor e-commerce exports in `homepage-demo-data.ts` (`DEMO_IMAGES`, `DEMO_CATEGORIES`, `DEMO_PRODUCTS`, `DEMO_BRANDS`, `DEMO_TESTIMONIALS`, `toDemoCategories`, `toDemoProductCards`, keeping `DEMO_GARAGES` deprecated/empty or replaced with `DEMO_STORES` so zero callers break).

- [ ] **Step 1: Rewrite `frontend/src/lib/homepage-demo-data.ts` for modern multi-vendor e-commerce**
  - Replace all brake pad / motor oil / spark plug / shock absorber / alternator / Toyota / Brembo / Riyadh garage mock data with curated modern e-commerce SVG cards & items across Electronics, Audio, Fashion, Smart Home, Wearables, and Beauty (Sony, Apple, Samsung, Nike, Dyson, Philips, Bose, Adidas) and authentic Bangladesh & global verified buyer testimonials.

- [ ] **Step 2: Clean `MegaMenuBar.tsx`, `WelcomePopup.tsx`, `app/(storefront)/page.tsx`, and secondary storefront pages**
  - Remove the vehicle selector button, car icon, and `/garages` links from `MegaMenuBar.tsx`.
  - Clean `app/(storefront)/page.tsx` Organization JSON-LD (`+966`/`SA` -> dynamic `bootstrap.site.contact_phone`, `areaServed: ["BD", "Global"]`, `availableLanguage: ["English", "Bengali", "Arabic"]`).
  - Remove automotive/spare-parts/fitment/workshop/KSA copy from `WelcomePopup.tsx`, `CatalogExplorer.tsx`, `quick-order`, `rfq`, `business/register`, `seller/register`, `cart`, `checkout`, `compare`, `brands`, `categories`, `sellers`, `blogs`, and `ai-assistant`.

- [ ] **Step 3: Run grep & typecheck to verify zero automotive leakage**
  - Run regex scan across target frontend storefront directories confirming zero remaining `spare part`, `auto part`, `brake pad`, `spark plug`, `workshop`, `garage`, `NAPA`, `vehicle finder`, `Riyadh`, `+966` strings.
  - Run `npx tsc --noEmit` in `frontend`.

---

## Phase 4: Shared Layout Registry, SweetAlert2 & Redesign of All 10 Website Setup Admin Pages

### Task 7: Website Setup Shared Primitives, Layout-Capability Registry & Live Preview Components

**Files:**
- Create: `frontend/src/config/homepage-layouts.ts`
- Modify: `frontend/src/components/admin/website/WebsiteSetupPrimitives.tsx`
- Modify: `frontend/src/components/admin/website/HomepageTemplatePreview.tsx`
- Modify: `frontend/src/components/admin/website/HeaderTemplatePreview.tsx`
- Modify: `frontend/src/components/admin/website/AuthLayoutPreview.tsx`

**Interfaces:**
- Consumes: Admin theme tokens (`--admin-*`), `StorefrontHeader` (`previewOverride`), `StorefrontFooter` (`previewOverride`), `confirmAction`/`notifySuccess`/`notifyError`.
- Produces:
  - `HOMEPAGE_LAYOUT_REGISTRY: Record<HomepageTemplateId, HomepageLayoutSpec>` in `frontend/src/config/homepage-layouts.ts` defining for each of the 8 templates:
    - `id`, `name`, `tagline`, `badge`, `preserved?: boolean` (`metro: true`)
    - `supportedSections: string[]` (exact `homepage_sections` keys active in this template)
    - `settingsPanels: Array<"hero_media" | "slider" | "modules" | "banners" | "deals_coupons" | "design_density" | "seo">`
    - `defaultAccent`, `layoutHighlights: string[]`
  - Redesigned `WebsiteSectionCard`, `WebsiteToggleRow`, `WebsiteSaveBar`, `WebsiteTabBar`, `ConnectedLayoutBanner`, and `WebsiteModalShell` in `WebsiteSetupPrimitives.tsx` using `--admin-card`, `--admin-line`, `--admin-ink`, `--admin-muted`, `--admin-accent`, `--admin-accent-strong`, `admin-card`, `admin-accent-btn`, composite-only `<220ms` Emil Kowalski transitions, and `:active` `scale(0.97)`.
  - Upgraded `HomepageTemplateThumbnail` / `HomepageTemplatePreview` (live scaled iframe `/?preview_homepage=${template}&embed=1` with responsive Desktop/Tablet/Mobile viewport switcher + LTR/RTL), `HeaderTemplateThumbnail` / `HeaderTemplatePreview` (live `<StorefrontHeader previewOverride={{ header_element, preview_mode: true }} />`), and `AuthLayoutThumbnail` / `AuthLayoutPreview` (live interactive auth layout miniature + full iframe `/login?preview_auth=${layout}&embed=1`) — completely replacing stale automotive PNG screenshots!

- [ ] **Step 1: Create `frontend/src/config/homepage-layouts.ts`**
  - Define `HomepageTemplateId` (`"metro" | "ecomercenext_default" | "ecomercenext_motion" | "napa_pro" | "classic" | "minima" | "megamart" | "reclassic"`), `HomepageLayoutSpec`, and helper `getHomepageLayoutSpec(id?: string): HomepageLayoutSpec`.
  - Map every template to its exact supported `homepage_sections` keys and Homepage Settings tabs so Homepage Settings and Homepage Sections dynamically adapt to whichever homepage is selected.

- [ ] **Step 2: Redesign `WebsiteSetupPrimitives.tsx` to match the Admin Panel design language**
  - Replace all hardcoded `#E31824` and flat `border-slate-200 bg-white` classes with `admin-card`, `border-[var(--admin-line)]`, `bg-[var(--admin-card)]`, `text-[var(--admin-ink)]`, `text-[var(--admin-muted)]`, and `admin-accent-btn` so changing the admin Color Preset immediately re-themes every Website Setup page!
  - Add `ConnectedLayoutBanner` (shows active homepage/header template, quick switch link, live preview trigger) and `WebsiteSaveBar` with dirty-state indicator, Reset button, and `cubic-bezier(0.23, 1, 0.32, 1)` motion.

- [ ] **Step 3: Replace stale automotive PNG previews in `HomepageTemplatePreview.tsx`, `HeaderTemplatePreview.tsx`, and `AuthLayoutPreview.tsx`**
  - Switch thumbnails and lightbox modals to live scaled previews (using `IntersectionObserver` lazy mounting for iframe cards so rendering 8 cards stays silky 60fps with zero GPU thrash!) + Desktop/Tablet/Mobile + LTR/RTL toggles.

- [ ] **Step 4: Typecheck**
  - Run: `Set-Location "c:\xampp8.2\htdocs\ecommerceNext\frontend"; npx tsc --noEmit`

---

### Task 8: Redesign Select Homepage, Select Header, Homepage Sections & Layout-Connected Homepage Settings (with SweetAlert2)

**Files:**
- Modify: `frontend/src/app/(admin)/admin/website/select-homepage/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/website/select-header/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/ecomercenext/homepage/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/website/homepage-settings/page.tsx`

**Interfaces:**
- Consumes: `HOMEPAGE_LAYOUT_REGISTRY` & `WebsiteSetupPrimitives` from Task 7; `confirmAction`, `notifySuccess`, `notifyError` from `frontend/src/lib/alert.js`; updated backend endpoints from Task 5.
- Produces: 4 completely redesigned, dynamic, admin-themed pages with verified View/Add/Edit/Toggle/Reorder/Delete flows, SweetAlert2 on every action, and real-time connection between Selected Homepage ↔ Homepage Sections ↔ Homepage Settings.

- [ ] **Step 1: Redesign `/admin/website/select-homepage/page.tsx`**
  - Admin-themed card grid with live previews, **"Active Storefront"** badge on current selection (`metro`), layout highlight tags (from `HOMEPAGE_LAYOUT_REGISTRY`), **View** responsive lightbox modal (Desktop/Tablet/Mobile + LTR/RTL), **Open Live**, and **Apply Template** with SweetAlert2 `confirmAction` + `notifySuccess`/`notifyError`.
  - Include direct quick links from the active card to **Configure Layout Settings** (`/admin/website/homepage-settings`) and **Manage Sections** (`/admin/ecomercenext/homepage`).

- [ ] **Step 2: Redesign `/admin/website/select-header/page.tsx`**
  - Admin-themed 2-column showcase rendering live interactive `<StorefrontHeader previewOverride={...} />` cards for all 7 polished headers, LTR/RTL switcher, **View** full modal, **Customize Colors & Topbar** link (`/admin/website/header`), and **Apply Header** with SweetAlert2 `confirmAction` + `notifySuccess`/`notifyError`.

- [ ] **Step 3: Redesign `/admin/ecomercenext/homepage/page.tsx` (Homepage Sections — Connected to Selected Homepage)**
  - Fetch active `homepage_select` alongside `sections`, `banners`, `testimonials`, and `partners`.
  - Render `ConnectedLayoutBanner` displaying the active layout (`Metro`, etc.) and filter/group sections cleanly into **"Used by Active Layout (<Name>)"** vs **"Other Layout Sections"** (hide legacy `vehicle_finder` and `vehicle_manufacturers` completely!).
  - Add smooth drag-and-drop + Up/Down reordering, inline bilingual/trilingual (EN/AR/BD) editor drawer with item limit slider & section-specific config, and full **Add / Edit / Toggle / Delete** for Announcement Banners, Testimonials, and Business Partners (wired to the new `PUT` routes from Task 5!).
  - Replace every `notify.*` with SweetAlert2 `confirmAction` + `notifySuccess` + `notifyError`.

- [ ] **Step 4: Redesign `/admin/website/homepage-settings/page.tsx` (Deeply Customizable & Connected to Selected Homepage)**
  - Display `ConnectedLayoutBanner` with live template preview modal and quick template switcher.
  - Dynamically adapt tabs & badges to `getHomepageLayoutSpec(activeTemplateId)`:
    - **Modules & Visibility**: List / Card / Kanban views showing only relevant modern e-commerce modules (zero `show_vehicle_finder`!), clearly marking which modules render in the currently selected homepage template, with one-click Enable All / Minimal Preset + item-limit sliders (`featured_products_limit`, `best_selling_limit`).
    - **Hero & Slides**: Layout-aware Hero studio — shows Bento/Showcase controls when `metro` is active, Motion Video/Image Hero studio when `ecomercenext_motion` is active, and multi-slide Hero Carousel Builder (image picker, title, subtitle, CTA link, reorder, delete) for `classic`/`megamart`/`reclassic`/`ecomercenext_default`/`napa_pro`.
    - **Deals, Coupons & Promo Banners**: Visual Banner Level 1/2/3 builder with `ImagePickButton`, Today's Deal dark/light card live preview, and Coupon promo bar live preview with custom colors.
    - **Display & Motion**: Product grid density (`compact` / `balanced` / `editorial`), card hover/reveal motion intensity (`subtle` / `standard` / `reduced`), section spacing preset.
    - **SEO & Metadata**: Bilingual EN/AR meta title/description with live Google Search snippet preview and character count meters.
  - Wrap Save and Reset actions in SweetAlert2 `confirmAction` + `notifySuccess` + `notifyError`.

- [ ] **Step 5: Typecheck**
  - Run: `Set-Location "c:\xampp8.2\htdocs\ecommerceNext\frontend"; npx tsc --noEmit`

---

### Task 9: Redesign Auth Layout Admin, Dynamic Header Settings, Header Menu, Footer Studio, CMS Pages Manager & Appearance (with SweetAlert2)

**Files:**
- Modify: `frontend/src/app/(admin)/admin/website/auth-layout/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/website/header/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/website/header-menu/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/website/footer/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/website/pages/page.tsx`
- Modify: `frontend/src/app/(admin)/admin/website/appearance/page.tsx`

**Interfaces:**
- Consumes: `WebsiteSetupPrimitives`, `AuthLayoutPreview`, `StorefrontHeader`, `StorefrontFooter` (`previewOverride`), `confirmAction`/`notifySuccess`/`notifyError` from `frontend/src/lib/alert.js`.
- Produces: Remaining 6 Website Setup admin pages redesigned to the unified admin aesthetic, 100% CRUD-verified, zero automotive copy, and 100% SweetAlert2 confirmation + feedback.

- [ ] **Step 1: Redesign `/admin/website/auth-layout/page.tsx`**
  - Admin-themed 3-layout cards (`Boxed Split`, `Full-Bleed Split`, `Focused Minimal`) with live previews, Desktop/Mobile + LTR/RTL switcher, Login/Register/Forgot-Password preview route switcher, custom artwork uploader cards (no `"Default dark automotive gradient"`), and SweetAlert2 on Apply/Save/Clear Image.

- [ ] **Step 2: Redesign `/admin/website/header/page.tsx` (Dynamic, User-Friendly Header Studio)**
  - Live interactive `<StorefrontHeader previewOverride={...} />` canvas with **Desktop / Mobile viewport toggle** and **LTR / RTL toggle**, sticky preview bar so you watch every change live as you tweak controls below.
  - Modern e-commerce color presets (clean names — remove `"Motorsport Red"`), individual color pickers + hex inputs with automatic WCAG contrast badge, Logo & Helpline manager, Topbar announcement builder (EN/AR + link + live toggle), Controls & Visibility (Language, Currency, Sticky, Wishlist, Compare — removing `show_vehicle_selector`!), plus Search Placeholder & Popular Search Tags editor.
  - SweetAlert2 `confirmAction` + `notifySuccess` + `notifyError` on Save & Reset.

- [ ] **Step 3: Redesign `/admin/website/header-menu/page.tsx`**
  - Admin-themed Visual 4-Level Header & Mega Menu Builder with drag-and-drop pill reordering, Level 2/3/4 visibility toggles, Quick-Add CMS Page (FIXING `/pages/${page.slug}` -> `/${page.slug}`!), Add/Edit/Reorder/Delete custom links, right-side action pills (Shop by Brand, Quick Order, RFQ — removing `show_select_vehicle` & `Car` icon!), and SweetAlert2 on Save, Reset, Show All, and Delete Link.

- [ ] **Step 4: Redesign `/admin/website/footer/page.tsx`**
  - Admin-themed Footer Studio rendering the actual `<StorefrontFooter previewOverride={...} />` live component (matching all 5 redesigned footer templates, including `napa_pro` / Royal Commerce Pro!), modern e-commerce color presets (no `"Motorsport Red"`), Brand/Contact/Business Registration editor, Widget Quick Links builder (Add/Edit/Reorder/Delete), Social & Newsletter toggles, and SweetAlert2 on Apply/Save/Reset/Delete Link.

- [ ] **Step 5: Redesign `/admin/website/pages/page.tsx`**
  - Admin-themed CMS Pages Manager with List & Card views, Type filter (`All` / `System` / `Custom`), search bar, live Preview links (`/` for Home, `/${slug}` for all other pages), and a **Split-View Create / Edit Modal** featuring:
    - EN / AR / BD language tabs for Title & Content
    - Rich formatting toolbar / clean HTML editor + **Live Storefront Preview tab** inside the modal
    - One-click Modern Policy / Contact Template Insert button for fast authoring
    - SEO Meta Title, Description & Keywords with live Google snippet preview
  - Replace native `window.confirm(...)` and `notify.*` with SweetAlert2 `confirmAction`, `notifySuccess`, `notifyError` on Create, Update, and Delete!

- [ ] **Step 6: Polish `/admin/website/appearance/page.tsx`**
  - Align card surfaces, tabs, and save controls to `--admin-*` theme variables; replace automotive theme presets (`"NAPA Blue & Gold"`, `"Emerald OEM"`, `"Amber Torque"`) with modern e-commerce palettes (`"Crimson Commerce"`, `"Royal Cobalt"`, `"Emerald Market"`, `"Obsidian Gold"`, `"Midnight Indigo"`); keep all existing Add-to-Cart, Watermark, SEO, Cookies, Popup, and Custom Code studios working cleanly with SweetAlert2.

- [ ] **Step 7: Typecheck**
  - Run: `Set-Location "c:\xampp8.2\htdocs\ecommerceNext\frontend"; npx tsc --noEmit`

---

## Phase 5: Storefront Redesigns (Headers, Footers, Auth Layouts, CMS Pages & Non-Selected Homepages)

### Task 10: Polish Storefront Headers (7 Layouts) & Redesign Storefront Footers (5 Layouts)

**Files:**
- Modify: `frontend/src/components/layout/StorefrontHeader.tsx`
- Modify: `frontend/src/components/layout/MegaMenuBar.tsx`
- Modify: `frontend/src/components/layout/StorefrontFooter.tsx`

**Interfaces:**
- Consumes: `bootstrap.website.header`, `bootstrap.website.header_element`, `bootstrap.website.footer`, `POST /api/v1/newsletter/subscribe`, `notifySuccess`/`notifyError`.
- Produces:
  - `StorefrontHeader({ previewOverride })` supporting all 7 layouts (`classic`, `compact`, `mega_bar`, `split_search`, `centered_brand`, `glass_floating`, `napa_pro`) with smooth admin-grade motion, zero automotive copy, and zero vehicle selector chrome.
  - `StorefrontFooter({ previewOverride })` supporting all 5 redesigned layouts (`classic_dark`, `modern_newsletter`, `compact_minimal`, `enterprise_b2b`, `napa_pro`) with live preview support, working newsletter signup form, fixed `/${slug}` policy routes (fixing `/page/*` 404s!), and modern Bangladesh + global e-commerce trust/payment badges.

- [ ] **Step 1: Polish all 7 layouts in `StorefrontHeader.tsx` & `MegaMenuBar.tsx`**
  - Replace automotive `POPULAR_SEARCHES` with modern e-commerce terms (`Wireless Headphones`, `Smart Watch`, `Running Shoes`, `Espresso Machine`, `Skincare Set`, `Gaming Monitor`) and clean `+966` fallback phone.
  - Add admin-panel-grade motion polish (following `emil-design-eng` & `animation-performance`):
    - Scroll-aware frosted-glass elevation transition on sticky headers (composite opacity/shadow only, passive scroll listener).
    - Origin-aware animated Search Suggestions & Account dropdown (`scale(0.96) -> 1`, `opacity 0 -> 1`, `180ms cubic-bezier(0.23, 1, 0.32, 1)`).
    - Tactile `:active` `scale(0.97)` press feedback on action pills & icon buttons, subtle cart-count badge scale pop when cart quantity changes.
    - Smooth iOS-curve (`cubic-bezier(0.32, 0.72, 0, 1)`) mobile navigation drawer and hover-intent Mega Menu panel reveal in `MegaMenuBar.tsx`.
    - Full `prefers-reduced-motion: reduce` fallback.

- [ ] **Step 2: Redesign all 5 templates in `StorefrontFooter.tsx`**
  - Export `StorefrontFooterPreviewOverride` and accept optional `previewOverride` prop so `/admin/website/footer` renders the exact live storefront component.
  - Redesign all 5 footer variants (`classic_dark`, `modern_newsletter`, `compact_minimal`, `enterprise_b2b`, `napa_pro` -> Royal Commerce Flagship) with distinct, intentional layout architecture, crisp typography hierarchy, interactive newsletter subscription form (`POST /api/v1/newsletter/subscribe` with SweetAlert2 feedback), social link icons with hover lift, dynamic `bootstrap.footer_pages` & policy links using `/${slug}` (fixing `/page/terms`, `/page/privacy-policy`, `/page/return-policy` 404s!), and modern payment trust badges (`bKash`, `Nagad`, `SSLCommerz`, `Visa`, `Mastercard`, `Stripe`, `PayPal`).
  - Eliminate all automotive/Saudi spare-parts English & Arabic fallback copy.

- [ ] **Step 3: Typecheck**
  - Run: `Set-Location "c:\xampp8.2\htdocs\ecommerceNext\frontend"; npx tsc --noEmit`

---

### Task 11: Redesign Storefront Authentication Layouts & All Storefront CMS / Policy / Contact Pages

**Files:**
- Modify: `frontend/src/app/(auth)/layout.tsx`
- Modify: `frontend/src/app/(auth)/login/page.tsx`
- Modify: `frontend/src/app/(auth)/register/page.tsx`
- Modify: `frontend/src/app/(auth)/forgot-password/page.tsx`
- Modify: `frontend/src/app/(auth)/reset-password/page.tsx`
- Create: `frontend/src/components/storefront/pages/StorefrontPolicyPage.tsx`
- Create: `frontend/src/components/storefront/pages/StorefrontContactPage.tsx`
- Create: `frontend/src/components/storefront/pages/StorefrontCustomCmsPage.tsx`
- Modify: `frontend/src/app/(storefront)/[slug]/CmsPageClient.tsx`
- Modify: `frontend/src/app/(storefront)/contact/page.tsx`

**Interfaces:**
- Consumes: `GET /api/v1/pages/{slug}`, `POST /api/v1/contact`, `POST /api/v1/auth/*`, `bootstrap.website.auth_layout`, `bootstrap.site`.
- Produces:
  - Redesigned animated Auth Shell (`boxed`, `free`, `focused`) + modern Login/Register/Forgot/Reset screens matching the admin panel's liquid-glass tactile quality.
  - Bespoke modern e-commerce page archetypes for ALL 10 system pages under `/admin/website/pages` + any custom CMS page:
    - `StorefrontPolicyPage`: handles `seller-policy`, `return-policy`, `support-policy`, `terms`, `privacy-policy`, `seller-legal-notice`, `seller-withdrawal-policy`, `seller-terms-and-conditions` (auto-parsed sticky Table of Contents, page-specific highlight cards, reading-time & updated badge, `65–75ch` crisp prose, Print/Copy-Link actions, related policies footer strip, help CTA).
    - `StorefrontContactPage`: unified interactive Contact Us page rendered on BOTH `/contact-us` (via `[slug]` dispatch) AND `/contact` (combining CMS intro content + multi-channel contact cards + validated contact form with SweetAlert2 feedback + quick support shortcuts + optional Google Map).
    - `StorefrontCustomCmsPage`: modern editorial landing/article shell for all admin-created custom CMS pages.

- [ ] **Step 1: Redesign `frontend/src/app/(auth)/layout.tsx` and Auth pages (`login`, `register`, `forgot-password`, `reset-password`)**
  - Redesign `boxed`, `free`, and `focused` shells with subtle ambient frosted-glass depth matching the admin panel, modern multi-vendor e-commerce brand storytelling (replacing `"Genuine parts for workshops and wholesale buyers"`), trust highlights (Buyer Protection, Fast Delivery, Verified Sellers), smooth composite entry (`scale(0.97) -> 1`, `opacity 0 -> 1`, `240ms cubic-bezier(0.23, 1, 0.32, 1)`), and clean `?embed=1` support for admin live previews.
  - Polish `login/page.tsx` (animated sliding Customer/Seller/Admin portal selector pill, show/hide password toggle, clean `you@example.com` placeholder, remove duplicate `social_error` banner, remove `"Workshop or wholesale buyer?"` -> `"Selling on ecomerceNext? Open a Seller Store"` + `"Business & Wholesale Buyer"`), plus matching polish on `register`, `forgot-password`, and `reset-password` with SweetAlert2 feedback and full `prefers-reduced-motion` support.

- [ ] **Step 2: Build `StorefrontPolicyPage.tsx`, `StorefrontContactPage.tsx`, and `StorefrontCustomCmsPage.tsx`**
  - **`StorefrontPolicyPage.tsx`**:
    - Map each system slug (`seller-policy`, `return-policy`, `support-policy`, `terms`, `privacy-policy`, `seller-legal-notice`, `seller-withdrawal-policy`, `seller-terms-and-conditions`) to a tailored icon, accent tone, category label, and 3 scannable key-takeaway pills (e.g., Return Policy -> `7–14 Day Easy Returns`, `Fast Wallet/Card Refunds`, `Quality Inspection Guarantee`; Seller Policy -> `Verified Seller Onboarding`, `Transparent Payouts`, `Seller Protection`).
    - Parse `<h2>`/`<h3>` headings from `page.content` into an interactive sticky Table of Contents with active-section highlight and smooth scroll, render rich `65–75ch` typography with clean borders/cards matching the admin aesthetic, include Print + Copy Link buttons, Related Policies switcher cards linking all 8 policy pages, and a Contact Support CTA.
  - **`StorefrontContactPage.tsx`**:
    - Render modern split hero + quick contact info cards (Support Phone, Email, Address, Business Hours — strictly using `bootstrap.site` with modern Bangladesh/Global e-commerce fallbacks, zero Riyadh/parts-desk copy), optional CMS content section from `pages`, interactive validated contact form wired to `POST /api/v1/contact` with SweetAlert2 `notifySuccess`/`notifyError`, helpful self-service cards (Track Order, Return Policy, Support Policy, Become a Seller), and responsive Google Map embed when configured.
  - **`StorefrontCustomCmsPage.tsx`**:
    - Render custom CMS pages created in `/admin/website/pages` with modern hero header, reading-time pill, `65–75ch` editorial card, and subtle entrance motion.

- [ ] **Step 3: Wire `[slug]/CmsPageClient.tsx` and `contact/page.tsx` to the new page archetypes**
  - In `CmsPageClient.tsx`, dispatch `slug === "contact-us"` or `page.type === "contact_us_page"` -> `<StorefrontContactPage cmsPage={page} />`; dispatch all policy/legal slugs & types -> `<StorefrontPolicyPage page={page} />`; dispatch all other custom pages -> `<StorefrontCustomCmsPage page={page} />`.
  - Update `app/(storefront)/contact/page.tsx` to render `<StorefrontContactPage />` so `/contact` and `/contact-us` are 100% unified and consistent.

- [ ] **Step 4: Typecheck**
  - Run: `Set-Location "c:\xampp8.2\htdocs\ecommerceNext\frontend"; npx tsc --noEmit`

---

### Task 12: Redesign All 7 Non-Selected Homepage Templates (Preserve `metro` Intact!) & Final End-to-End Verification

**Files:**
- Modify: `frontend/src/components/storefront/HomepageRenderer.tsx`
- Modify: `frontend/src/components/storefront/HomepageTemplateLayouts.tsx`
- Modify: `frontend/src/components/storefront/EcomerceNextMotionHomepage.tsx`
- Modify: `frontend/src/components/storefront/NapaProHomepage.tsx`

**Interfaces:**
- Consumes: `HomepageSectionEntry[]`, `BootstrapData` (`homepage_settings`, `homepage_select`), `HOMEPAGE_LAYOUT_REGISTRY` toggles, `homepage-demo-data.ts`, `EcomerceNextProductCard`, `ShopByCategorySection`.
- Produces:
  - **`metro` preserved intact** (lines 473–665 of `HomepageTemplateLayouts.tsx` kept visually identical; only replacing `<Wrench />` icon in `StorefrontSharedLowerSections` with `<ShieldCheck />`).
  - **7 redesigned, distinct modern multi-vendor e-commerce homepages** (`ecomercenext_default`, `ecomercenext_motion`, `napa_pro` [Royal Commerce Pro], `classic`, `minima`, `megamart`, `reclassic`) connected live to `homepage_settings` and `homepage_sections` with zero automotive/spare-parts content.

- [ ] **Step 1: Redesign `ecomercenext_default` in `HomepageRenderer.tsx`**
  - Remove `VehicleFinderSection`, `VehicleManufacturersSection`, `FeaturedGaragesSection`, `AuthenticityVerifySection` (OEM scratch code), and all automotive hero defaults.
  - Redesign `HeroSection` into a modern multi-vendor editorial split hero (live dynamic slides from `homepage_settings.home_slides` or `section.data.slides`, instant smart product search + trending category chips + featured flash-deal spotlight card).
  - Polish `CategoriesSection`, `ProductShowcaseSection`, `WholesaleDealsSection`, `PartsManufacturersSection` (renamed cleanly as Top Brands Showcase), `WhyEcomerceNextSection`, `B2BCtaSection`, `TestimonialsSection`, `PartnersSection`, and `NewsletterSection` (using SweetAlert2 feedback) honoring `homepage_settings` visibility, limits, promo banners, and coupon strip.

- [ ] **Step 2: Redesign `ecomercenext_motion` in `EcomerceNextMotionHomepage.tsx`**
  - Remove all Vehicle Finder, 17-Char VIN Decoder, OEM Lookup, and Garages code/queries (`/vehicles/makes`, `/vehicles/models`).
  - Redesign as a kinetic modern e-commerce editorial showcase connected directly to `motion_hero_*` settings (video/image toggle, play/pause, badge, title, subtitle, optional instant search bar), smooth scroll-progress hairline, Framer Motion category rail, interactive tabbed product showcase (`Featured`, `Best Selling`, `New Arrivals`, `Flash Deals`), brand marquee, editorial dual campaign banners, verified shopper reviews, and newsletter signup.

- [ ] **Step 3: Redesign `napa_pro` in `NapaProHomepage.tsx` (Royal Navy & Gold Commerce Flagship)**
  - Remove all NAPA Auto Parts, VIN decoder, vehicle make/model/year/engine dropdowns, and auto-part sublinks (`Oil Filters`, `Brake Pads`, etc.).
  - Rebuild as a crisp high-contrast **Royal Navy (`#0B1B7A`) & Warm Gold (`#F6BE13`) Modern Department Marketplace** with bold split-screen promotional hero, interactive **Quick Department & Budget Finder**, 5-column **Shop by Department** directory using live categories & subcategories, bold diagonal promo band, tabbed best-seller product showcase, verified brand strip, and gold newsletter bar.

- [ ] **Step 4: Redesign `classic`, `minima`, `megamart`, and `reclassic` in `HomepageTemplateLayouts.tsx` — WHILE PRESERVING `metro` UNTOUCHED**
  - **Guardrail:** Keep the `if (template === "metro")` block visually untouched; in `StorefrontSharedLowerSections`, swap `<Wrench />` for `<ShieldCheck />` and honor `homepage_settings.show_promo_banners` (default `true`).
  - Redesign each of the 4 other layouts with a genuinely distinct composition, palette, and restrained motion (respecting `homepage_settings` sliders, level banners, Today's Deal card, coupon bar, and item limits):
    - **`megamart`**: Modern 3-pane Marketplace Superstore (Department sidebar + interactive Hero Carousel + Live Deal-of-the-Day card + multi-tier Promo Banner Levels 1–3 + dense product tabs).
    - **`minima`**: Calm Luxury Editorial Boutique (Asymmetric gallery hero, generous whitespace, curated 3-column product editorial, refined brand directory, clean typographic rhythm).
    - **`classic`**: Balanced Everyday Storefront (Clean structured hero slider, 4-pillar buyer-protection strip, visual category cards, Featured/Best-Selling/New Arrivals grids, coupon promo band).
    - **`reclassic`**: High-Contrast Obsidian & Accent Modern Commerce (Bold dark hero with live Quick Deal & Category Explorer panel, crisp accent trust strip, curated multi-vendor drops).

- [ ] **Step 5: Full-Stack Build & End-to-End Verification**
  - Run PHP lint across all modified PHP files:
    `Get-ChildItem app\Http\Controllers\Api\V1,app\Services,database\migrations -Recurse -Filter "*.php" | ForEach-Object { & "c:\xampp8.2\php\php.exe" -l $_.FullName }`
  - Run TypeScript check and Next.js production build:
    `Set-Location "c:\xampp8.2\htdocs\ecommerceNext\frontend"; npx tsc --noEmit; npm run build`
  - Restart local production server (`next start -H 127.0.0.1 -p 3000`) and verify in live browser across mobile (`390px`), tablet (`768px`), and desktop (`1440px`):
    1. Instant tab switching across Settings (`Languages` -> `Currency` -> `VAT & Tax` -> `SMTP` -> `Payment Gateways` -> `Shipping` -> `Website Setup` -> `Staffs` -> `System` -> `Uploads`) with zero skeleton flash.
    2. Payment Gateways (including Offline / Manual Payment Add/Edit/Delete + Checkout parity) and all 7 Shipping tabs working end-to-end with SweetAlert2.
    3. All 10 Website Setup admin pages redesigned, View/Add/Edit/Delete verified, SweetAlert2 on every action, Homepage Settings & Sections synced to active `metro` homepage.
    4. Active `/` homepage still renders **`metro`** intact; all 7 other homepages (`/?preview_homepage=...`), 7 headers (`/?preview_header=...`), 5 footers (`/?preview_footer=...`), 3 auth layouts (`/login?preview_auth=...`), `/contact-us`, and all 8 policy/legal pages render beautifully with zero console errors, zero broken images, and zero automotive/spare-parts remnants.
  - Report exact before/after metrics, files changed, and verification evidence; **do NOT commit until user approves**.
