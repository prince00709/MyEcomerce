# Phase 1 — Group C, Task 1.4: Admin V1 Authorization / RBAC Hardening

- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ baseline `ee03da7f4cb114932629ca7928b4fabe51dc8e49`)
- **Date:** 30 December 2026
- **Scope:** Task 1.4 — Enforcing Spatie RBAC (`permission:` middleware + controller-level dominance, scope, target-safety, and settings-exposure controls) across all `348` Admin V1 endpoints (`21` controllers), including full remediation of all independent security audit findings (`HIGH-1`..`HIGH-3`, `MEDIUM-1`..`MEDIUM-3`, `LOW-1`..`LOW-2`).

---

## 1. Initial Authorization Findings (Pre-Task 1.4 Audit)

Direct inspection of `routes/api_v1.php`, all `21` controllers under `app/Http/Controllers/Api/V1/Admin/`, `app/Providers/AuthServiceProvider.php`, and `db_ecommerce_test.permissions` established:

- **Total Admin V1 Controllers:** `21`
- **Total Admin V1 Endpoints:** `348` (all mounted under `auth:sanctum` + `api_v1_role:admin,staff`)
- **Already Protected Before Task 1.4 (`63` routes):**
  - `AdminTranslationController` (`10` routes) — route-level `ManageTranslationsPermission`.
  - `AdminCatalogController` (`15` of `20` routes) — controller `ChecksAdminPermissions::denyIfCannot` (5 vehicle routes were unguarded).
  - `AdminCatalogToolsController` (`10` routes) — controller `denyIfCannot`.
  - `AdminGroupProductController` (`7` routes) — controller `denyIfCannot`.
  - `AdminStockController` (`5` routes) — controller `allow()`.
  - `AdminExtendedController` (`9` of `110` routes) — controller `denyIfCannot` (product show/update/toggle & attribute/color CRUD; `101` routes were unguarded).
  - `AdminModuleController` (`4` of `7` routes) — admin-only `abort_unless` on write routes (`index`, `logs`, `preview` were unguarded).
  - `AdminSettingsController` (`3` of `14` routes) — admin-only `revealSecret`, `migrationStatus`, `runMigrations` (`11` routes were unguarded).
- **Previously Unguarded Endpoints (`285` routes across `17` controllers, including `13` completely unguarded controllers):**
  - `AdminDashboardController` (3), `AdminReportController` (13), `AdminOperationsController` (37), `AdminSellerController` (22), `AdminWebsiteSetupController` (23), `AdminLocationController` (18), `AdminCurrencyRateController` (4), `AdminAiDashboardController` (6), `AdminAiProviderController` (10), `AdminAiFeatureController` (4), `AdminAiPromptController` (5), `AdminAiReportController` (16), `AdminAiConversationController` (4), plus partial gaps in `AdminExtendedController` (101), `AdminSettingsController` (11), `AdminCatalogController` (5), and `AdminModuleController` (3).

---

## 2. Independent Security Audit Remediation Summary

All 8 findings from the independent read-only audit were remediated strictly within the Group C scope:

| ID | Severity | Finding (Before) | Remediation (After) | Primary Files |
|---|---|---|---|---|
| **HIGH-1** | High | Non-admin staff with `manage_staff` could assign higher-privileged custom roles during `storeStaff`/`updateStaff`, self-escalate via `PUT /staff/{ownId}`, or edit/delete higher-privileged staff/roles; `updateRole` saved `$role->name` before permission validation. | Implemented strict permission-dominance checks (`isPrivilegedAdmin`, `actorHoldsAllPermissions`, `actorDominatesRole`, `actorDominatesStaff`) across all 6 staff/role endpoints; blocked self-modification for non-admin staff; validated all permissions before mutation inside `DB::transaction`. | `app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php` |
| **HIGH-2** | High | Single-record seller endpoints (`update`, `destroy`, `toggleBan`, `toggleSuspicious`) mutated `$shop->user` without verifying `user_type === 'seller'`, risking admin email/password overwrite or ban if an admin owned a `Shop` row. | Added `ensureSellerShopTarget(Shop $shop)` returning `403` whenever `$shop->user` is missing or `$shop->user->user_type !== 'seller'` before validation/mutation in `update`, `destroy`, `toggleBan`, and `toggleSuspicious` (matching `bulkAction` and `impersonate`). | `app/Http/Controllers/Api/V1/Admin/AdminSellerController.php` |
| **HIGH-3** | High | `view_all_manual_payment_methods` was OR-ed into `POST/PUT/DELETE /manual-payments`, letting read-only staff create, edit, and delete manual payment methods. | Allowed `view_all_manual_payment_methods` only on `GET /payments`; split writes per action: `POST` → `add_manual_payment_method`, `PUT` → `edit_manual_payment_method`, `DELETE` → `delete_manual_payment_method` (each alongside `manage_payment_gateways\|payment_methods_configurations`). | `routes/api_v1.php` |
| **MEDIUM-1** | Medium | Broad shipping (`21` routes) and locations (`18` routes) OR-groups let `pickup_point_setup` edit courier credentials, `shipping_country_setting` delete carriers/zones, and `manage_shipping_states` delete areas / seed areas. | Split shipping routes into 6 isolated groups (overview read, provider/config, countries, carriers, zones, pickup points) and locations into 4 groups (summary read, states, cities, areas) while preserving broad `manage_shipping\|manage_shipping_system`. | `routes/api_v1.php` |
| **MEDIUM-2** | Medium | Global `Gate::before` granted `true` for every ability without checking `$user->banned` and could bypass future model policies or custom Gates; registered after Spatie's `PermissionServiceProvider`. | Registered `Gate::before` in `AuthServiceProvider::register()` via `$app->resolving(Gate::class, ...)` so it runs before Spatie: (1) `!empty($user->banned)` returns `false` immediately; (2) `!empty($arguments)` returns `null` (never bypasses model policies); (3) active `admin`/`Super Admin` receives `true` ONLY for recognized Spatie permissions (`ACTIVE_PERMISSIONS` or cached `PermissionRegistrar` DB rows), leaving custom `Gate::define` abilities untouched. | `app/Providers/AuthServiceProvider.php`, `app/Http/Controllers/Api/V1/Admin/AdminSettingsController.php` |
| **MEDIUM-3** | Medium | (A) `GET /settings` returned all 105 keys & infrastructure metadata (`mail_host`, `AWS_*`, `REDIS_*`, `system`) to staff holding any single settings perm (e.g. `manage_languages`); (B) 5 payment toggles (`cash_payment`, `myfatoorah`, `tap_payment`, `stripe_payment`, `paypal_payment`) fell back to `manage_general_settings`; (C) `POST /addons/{id}/toggle` allowed staff while `POST /modules/{key}/toggle` was admin-only. | (A) Filtered `GET /settings` keys and sub-resources (`system`, `taxes`, `currencies`, `languages`, `addons`) per authorized permission group for non-admin staff while keeping full Admin payload; (B) mapped all 5 payment toggle keys to `manage_payment_gateways\|payment_methods_configurations` and added those permissions to `GET/PUT /settings`; (C) enforced strict `user_type === 'admin'` (`403`) on `AdminExtendedController::toggleAddon()` to match `AdminModuleController::toggle()`. | `app/Http/Controllers/Api/V1/Admin/AdminSettingsController.php`, `app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php`, `routes/api_v1.php` |
| **LOW-1** | Low | Permission count documentation double-counted 5 active permissions stored in named sections (`306` vs `303` non-active DB rows). | Corrected exact DB inventory counts (`363` total = `60` active in DB + `303` non-active in DB; `62` active definitions = `60` in DB + `2` unseeded stock permissions). | `docs/PHASE1_GROUP_C_ADMIN_RBAC.md` |
| **LOW-2** | Low | `POST /marketing/bulk-action` route middleware required broad `manage_*` permissions, blocking legitimate granular staff (`edit_coupon`, `delete_coupon`, `edit_flash_deal`, etc.) before controller `denyIfCannot()`. | Expanded `POST /marketing/bulk-action` route middleware to include matching granular write/delete permissions while retaining exact per-entity + per-action controller `denyIfCannot()`. | `routes/api_v1.php` |

---

## 3. Permission Architecture, Dominance Rules & Admin / Super Admin / Staff Behavior

- **Mechanism:** Laravel `Gate` + Spatie `permission:` middleware (`\Spatie\Permission\Middleware\PermissionMiddleware` at `app/Http/Kernel.php:96`) + controller-level `ChecksAdminPermissions::denyIfCannot()` / `allow()` / dominance helpers where route middleware cannot express per-entity, per-action, per-key, or record-scope authorization. Zero new packages introduced.
- **Active Primary Admin (`user_type === 'admin'`, `banned = 0`) & Active Super Admin (`Super Admin` role, `banned = 0`):**
  - Scoped `Gate::before` grants recognized Spatie permissions even if the `Super Admin` pivot table is empty.
  - Sensitive infrastructure controls (`revealSecret`, `migrationStatus`, `runMigrations`, module mutations `AdminModuleController::store/update/destroy/toggle`, and `AdminExtendedController::toggleAddon`) remain restricted strictly to `user_type === 'admin'`.
- **Banned Admin / Banned Super Admin / Banned Staff (`banned = 1`):**
  - Rejected with `false` at callback #0 in `AuthServiceProvider::register()` (running ahead of Spatie's `PermissionRegistrar::registerPermissions()`) and rejected with HTTP `403` by `ApiV1RoleMiddleware`.
- **Role & Staff Permission-Dominance Rules (Non-Admin Staff):**
  1. Every permission on an assigned/created/updated role must already be held by the acting staff user (`actorHoldsAllPermissions`).
  2. Non-admin staff cannot modify their own account/role (`PUT /staff/{ownId}` → `403`) or delete themselves (`422`).
  3. Non-admin staff cannot modify or delete another staff account or role whose existing effective permissions exceed their own (`actorDominatesStaff`, `actorDominatesRole`).
  4. `Super Admin` role and `user_type === 'admin'` accounts cannot be created, renamed to, assigned to staff, modified, or deleted by non-admin staff.
  5. All permission checks execute **before** any DB write and wrap mutations in `DB::transaction`.
- **Settings Exposure Policy (`GET/PUT /api/v1/admin/settings`):**
  - Non-admin staff only receive setting keys in `data.settings` whose permission group in `SETTING_KEY_PERMISSION_GROUPS` (or general fallback) they hold.
  - `data.system` (`php_version`, `laravel_version`, drivers, `app_url`) is `null` unless the caller holds `manage_filesystem_cache|file_system_&_cache_configuration` or general settings permissions.
  - `data.currencies`, `data.languages`, `data.taxes`/`data.tax_usage`, and `data.addons` are returned only when the caller holds the corresponding domain or general settings permission (preserving `/admin/languages` and all settings tabs without cross-domain infrastructure leakage).
  - Secret keys remain masked (`********`); revealing raw secrets via `POST /settings/reveal-secret` remains strictly `user_type === 'admin'`.
- **Addon vs Module Switchboard Decision:**
  - The `/admin/addons` frontend exclusively toggles features through `POST /api/v1/admin/modules/{key}/toggle` (strictly `user_type === 'admin'`).
  - `POST /api/v1/admin/addons/{id}/toggle` now enforces the same `user_type === 'admin'` (`403`) guard so staff with `manage_addons` can inspect `/admin/addons` read-only without bypassing the admin-only switchboard policy.

---

## 4. Exact Permission Inventory & Guard Audit (`db_ecommerce_test`)

Verified directly against `db_ecommerce_test.permissions` (read-only):

| Metric | Verified Count |
|---|---:|
| Total rows in `db_ecommerce_test.permissions` | **`363`** (`100%` `guard_name = 'web'`, `0` non-`web`) |
| — Rows with empty/`NULL` `section` | `57` |
| — Rows with named `section` | `306` |
| Canonical `AdminSettingsController::ACTIVE_PERMISSIONS` definitions | **`62`** |
| — Present in DB (empty/`NULL` `section`) | `55` |
| — Present in DB (named `section` — overlaps the `306` named rows: `view_all_orders`, `view_inhouse_orders`, `view_seller_orders`, `add_new_product`, `manage_addons`) | `5` |
| — **Active permissions present in DB** | **`60`** |
| — **Active permissions missing from DB** (`view_stock`, `adjust_stock`) | **`2`** |
| **Non-active permission records in DB** (`363 - 60`: `2` empty-section [`manage_vehicle_fitment`, `manage_modules`] + `301` named-section) | **`303`** |
| Distinct permissions referenced across Admin V1 routes + `SETTING_KEY_PERMISSION_GROUPS` + `ACTIVE_PERMISSIONS` | **`188`** (`186` in DB with `guard_name = 'web'`; `2` missing: `view_stock`, `adjust_stock`; `0` newly added Group C permissions missing from DB) |

### Provisioning & Fail-Closed Behavior for `view_stock` / `adjust_stock`
- Both permissions are defined in `database/seeders/StockPermissionsSeeder.php` (and `CatalogPermissionsSeeder.php`) and are auto-provisioned via `Permission::firstOrCreate` if assigned through `AdminExtendedController::storeRole`/`updateRole`.
- Neither seeder was executed in Task 1.4 (no DB seeding/migrations authorized).
- Runtime behavior verified: `AdminStockController::allow()` and Spatie's `PermissionMiddleware` evaluate `$user->can()` / `$user->canAny()`, which return `false` (clean HTTP `403`, never HTTP `500` `PermissionDoesNotExist`) for non-admin staff until those two rows are seeded, while active `admin` / `Super Admin` retain access via `ACTIVE_PERMISSIONS` in `AuthServiceProvider`.

---

## 5. Complete Admin V1 Route Authorization Inventory (`348` Routes / `21` Controllers)

| Layer | Route Count | Controllers / Details |
|---|---:|---|
| Route-level Spatie `permission:` middleware | **`289`** | `128` distinct `permission:` middleware expressions across `AdminDashboardController` (3), `AdminReportController` (13), `AdminOperationsController` (37), `AdminSellerController` (22), `AdminWebsiteSetupController` (23), `AdminSettingsController` (11), `AdminExtendedController` (101), `AdminLocationController` (18), `AdminCurrencyRateController` (4), `AdminModuleController` (7), `AdminCatalogController` vehicles (5), `AdminAi*Controller` (45 across 6 controllers) |
| Route-level custom `ManageTranslationsPermission` | **`10`** | `AdminTranslationController` (10) |
| Controller-level only (`denyIfCannot` / `allow` / strict `admin`) | **`49`** | `AdminCatalogController` (15), `AdminCatalogToolsController` (10), `AdminGroupProductController` (7), `AdminStockController` (5), `AdminExtendedController` catalog/attributes (9), `AdminSettingsController` admin-only (`revealSecret`, `migrationStatus`, `runMigrations`) (3) |
| Unprotected Admin V1 routes | **`0`** | — |
| **Total Active Admin V1 Routes** | **`348`** | **`21` controllers** |

### Shipping & Location Domain Split (`39` Routes)
- `GET /shipping` → read-only overview (`manage_shipping|manage_shipping_system|shipping_configuration|manage_carriers|manage_zones|pickup_point_setup|shipping_country_setting`)
- `POST /shipping/{provider-toggle,provider-credentials,strategy,config}` → `manage_shipping|manage_shipping_system|shipping_configuration`
- `/shipping/countries*` (4 routes) → `manage_shipping|manage_shipping_system|shipping_country_setting`
- `/shipping/carriers*` (4 routes) → `manage_shipping|manage_shipping_system|manage_carriers`
- `/shipping/zones*` (4 routes) → `manage_shipping|manage_shipping_system|manage_zones`
- `/shipping/pickup-points*` (4 routes) → `manage_shipping|manage_shipping_system|pickup_point_setup`
- `GET /shipping/locations/summary` → `manage_shipping|manage_shipping_system|manage_shipping_states|manage_shipping_cities|manage_shipping_areas`
- `/shipping/locations/states*` (5 routes) → `manage_shipping|manage_shipping_system|manage_shipping_states`
- `/shipping/locations/cities*` (5 routes) → `manage_shipping|manage_shipping_system|manage_shipping_cities`
- `/shipping/locations/areas*` + `seed-areas` (7 routes) → `manage_shipping|manage_shipping_system|manage_shipping_areas`

---

## 6. Test Coverage Accounting & Honest Limitations

`tests/Feature/Api/V1/AdminRbacMatrixTest.php` (`18` test methods):
- **Total Admin V1 routes inventoried:** `348 / 348` (`100%`)
- **Distinct route-level `permission:` middleware groups directly exercised by HTTP tests:** **`128 / 128` (`100%`)**
- **Individual Admin V1 routes directly exercised by HTTP requests (`METHOD + URI`):** **`168 / 348` (`48.3%`)**
- **Additional routes covered via shared identical route-level `permission:` middleware groups already exercised:** **`128 / 348` (`36.8%`)**
- **Remaining controller/custom-middleware routes not individually hit in `AdminRbacMatrixTest` (`52 / 348`, `14.9%`, covered by existing catalog/stock/bundle/translation feature suites and `SecurityIdorTest`):** **`52`** (`168 + 128 + 52 = 348`).

**Known remaining limitations / out-of-scope risks:**
1. `view_stock` and `adjust_stock` are not yet seeded in `db_ecommerce_test` (or production) until `StockPermissionsSeeder` is authorized to run.
2. `AdminOperationsController::updateOrderStatus()` and `deleteOrder()` enforce route-level `update_order_status` / `delete_orders` permissions without per-order `inhouse`/`seller` scope filtering (existing product behavior; scoped order permissions are read-only `view_inhouse_orders` / `view_seller_orders`).
3. Task 1.5 (Sanctum token expiry), Task 1.6 (Admin/Staff 2FA), Task 1.7 (Payment webhook verification), and Task 1.8 (Upload/XSS hardening) remain untouched and out of scope for Group C.

---

## 7. Files Modified / Created (Exact 9 Group C Files)

1. `app/Providers/AuthServiceProvider.php`
2. `routes/api_v1.php`
3. `app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php`
4. `app/Http/Controllers/Api/V1/Admin/AdminSellerController.php`
5. `app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php`
6. `app/Http/Controllers/Api/V1/Admin/AdminSettingsController.php`
7. `tests/Feature/Api/V1/SecurityIdorTest.php`
8. `tests/Feature/Api/V1/AdminRbacMatrixTest.php`
9. `docs/PHASE1_GROUP_C_ADMIN_RBAC.md`
