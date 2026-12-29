# ecommerceNext — Audited Master Plan v8

- **Prepared for:** Prince
- **Date:** 30 December 2026
- **Audited Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (Branch: `main`, HEAD: `8bc4e8e`)
- **Active Database:** `db_ecommerce` (MySQL/MariaDB via XAMPP, 169 tables)
- **Companion Roadmaps:** `docs/ACTIVE_ECOMMERCE_INDEPENDENCE_ROADMAP.md` (progressive IP replacement schedule), `docs/LICENSE_OWNERSHIP_AUDIT.md`, `docs/PHASE0_BASELINE_SNAPSHOT.md`
- **Mode:** Phase 0 audit & preparation complete (Vitest baseline fixed); Phase 1 NOT yet started — awaiting owner approval of revised roadmap.

> **Architectural Independence Rule (Revised 30 Dec 2026):** Active eCommerce licensed-code replacement is **NOT postponed to Step 19**. It runs **progressively across Phases 1–4 and Steps 1–17** (see `docs/ACTIVE_ECOMMERCE_INDEPENDENCE_ROADMAP.md`). Every newly developed feature from Phase 1 onward must use independent `App\Support\*` / `App\Services\*` architecture with zero new coupling to `app/Http/Helpers.php`, `App\Utility\*`, `Aiz*`, or `CoreComponentRepository`. Existing licensed modules are removed **only after** their independent replacements pass functional and regression tests. **Step 19** is the final remaining cleanup and commercial independence verification gate.

---

## 1. Repository Comparison: `C:\xampp8.2\htdocs\ecommerceNext` vs `d:\xampp\htdocs\MyEcomerce`

### Verified Findings
- **`d:\xampp\htdocs\MyEcomerce`:** **Not present on this machine** (`Test-Path "d:\xampp\htdocs\MyEcomerce"` → `False`; likely resides on another/office PC).
- **`C:\xampp8.2\htdocs\ecommerceNext` (`main`):** **Already contains the entire merged `feat/product-module-bundles` branch via PR #1 (`8bc4e8e`)** on top of `0b1c243`, plus all 7 migrations already applied to `db_ecommerce`.

### PR #1 (`feat/product-module-bundles`) Commits Verified Present in `C:\xampp8.2\htdocs\ecommerceNext`
| Commit | Phase / Scope | Present Here? |
| :--- | :--- | :-: |
| `43d9d28` | Baseline stock management & admin UI changes prior to Phase 0 | **Yes** |
| `d039cb3` | `docs(phase-0)`: save plans, baseline report, and isolate PHPUnit test database | **Yes** |
| `3bd7897` | `feat(phase-1)`: security fixes, variant upsert, safe archive/delete, and catalog RBAC | **Yes** |
| `43e159b` | `feat(phase-2)`: unified pricing service, retail/wholesale category discounts, coupons, tax fix, flash deal warnings | **Yes** |
| `e2c9f00` | `feat(phase-3)`: unified stock service, reservations, late-payment guard, partial returns, low-stock alerts, stock UI | **Yes** |
| `de5d46d` | `feat(phase-4)`: product editor wholesale tiers & variant images, PDP/checkout fixes, storefront `/wholesale` | **Yes** |
| `9d92ba0` | `feat(phase-5)`: central module guards, cache flush, wholesale/attributes/orders toggle safety, lifecycle tests | **Yes** |
| `43cae69` | `feat(phase-6)`: slot-based group products (bundles), admin slot builder, `/bundles`, cart/checkout/stock & module guard | **Yes** |
| `6936def` | `feat(phase-7)`: wholesale & group products homepage sections across all 8 themes and admin settings | **Yes** |
| `892e9e1` | `feat(phase-8)`: idempotent wholesale & group bundle demo seeder, demo markers, studio PNGs | **Yes** |
| `6d342b6` | `fix(admin-ui)`: portal modals above topbar, Swal2 confirmations, group-product add/edit & featured toggles | **Yes** |
| `8bc4e8e` | `Merge pull request #1 from prince00709/feat/product-module-bundles` | **Yes (HEAD)** |

### PR #1 Migrations Verified Present & Applied in `db_ecommerce`
1. `2026_12_29_170001_phase1_product_core_hardening.php` — **Present & Applied**
2. `2026_12_29_171501_phase2_retail_wholesale_category_discounts.php` — **Present & Applied**
3. `2026_12_29_173001_phase3_stock_reservations_and_refunds.php` — **Present & Applied**
4. `2026_12_29_174001_phase6_group_products_extensions.php` — **Present & Applied**
5. `2026_12_29_175501_phase8_demo_markers.php` — **Present & Applied**
6. `2026_12_31_000006_create_stock_movements_table.php` — **Present & Applied**
7. `2026_12_31_000007_add_stock_tracking_to_products.php` — **Present & Applied**

### Folder Recommendation
- **Continue exclusively in `C:\xampp8.2\htdocs\ecommerceNext` on `main`.**
- It is the superset containing both `0b1c243` (admin portal redesign, sellers/products tabs, theme studio) and all 11 commits + 7 migrations of `feat/product-module-bundles` (`8bc4e8e`).
- **Confirmed by Owner (30 Dec 2026):** All existing order data is demo data, so nothing needs to be carried over from `d:\xampp\htdocs\MyEcomerce` on the other PC. Still always take full backups before any changes, and **always ask explicit approval before deleting or resetting any data**.
- On the other PC where `d:\xampp\htdocs\MyEcomerce` exists, fast-forward `main` to `origin/main` (`8bc4e8e`) and retire `feat/product-module-bundles` so work never splits across two folders.

---

## 2. Complete v7 Step Audit Matrix (`Done` / `Partial` / `Missing` / `Unverified`)

| Phase / Step | Scope | Status | Verified File & Schema Evidence |
| :--- | :--- | :-: | :--- |
| **Phase 0** | Baseline, DB Reconciliation, Backup & License Audit | **Partial** | `.env` uses `db_ecommerce`; `phpunit.xml:15` still points to `myecomerce_db_test` (missing); `tests/TestCase.php:16` only blocks `myecomerce_db`, NOT `db_ecommerce`; Active eCommerce packages still in `composer.json`. |
| **Phase 1** | Security Hardening & RBAC | **Partial** | 6 Admin V1 controllers (`AdminCatalogController`, `AdminCatalogToolsController`, `AdminExtendedController`, `AdminGroupProductController`, `AdminSettingsController`, `AdminStockController`) have permission checks; **15 Admin V1 controllers have 0 permission checks**; `config/sanctum.php:63` has `'expiration' => null`; `routes/web.php:46-47` exposes `/invoice/{order_id}` & `/aiz-uploader/download/{id}` without auth middleware; `RouteServiceProvider.php:41-43` mounts `api.php` & `api_seller.php` unconditionally; zero 2FA; `/admin/modal-demo` & `/3d-cards` still exist. |
| **Phase 2** | Saudi & Vehicle Complete Cleanup | **Partial** | Earlier migrations (`2026_12_28_000002..000004`) cleaned some seeds, but Saudi remnants remain (`MyfatoorahController.php`, `myfatoorah/laravel-package`, `frontend/src/i18n/sa.json`, `local_ksa` in `AdminExtendedController.php`) and Vehicle remnants remain (`app/Services/AI/*`, `/admin/vehicles`, `VehicleFitmentEditor.tsx`). |
| **Phase 3** | Money Precision (`DECIMAL(20,4)`) & UTF-8 Repair | **Missing** | Verified via `information_schema.COLUMNS` on `db_ecommerce`: 86 numeric columns audited — all core money columns (`orders`, `order_details`, `carts`, `products`, `product_stocks`, `wholesale_prices`, `group_products`, `payments`, `wallets`, `users.balance`, `shops.admin_to_pay`) are still `double(20,2)` / `decimal(10,2)` / `double`; `currencies.decimal_places` does not exist; `currencies.exchange_rate` is `double(10,5)`. |
| **Phase 4** | CI/CD, Design System Cleanup & Staging | **Partial** | `AdminWorkspaceModal`, `AdminViewPrimitives`, `SubTabs` exist, but `frontend/src/app/globals.css` is still 1,625 lines; no unified root verification CI script; staging VPS unverified. |
| **Step 1** | Module Engine & Business Presets | **Partial** | `ModuleManager.php` (60 keys), `/admin/addons`, `tests/Feature/ModuleManagerTest.php`, and `Phase5ModuleToggleLifecycleTest.php` exist. Missing: `warehouses` & `purchases` keys, B2C/B2B/Hybrid/Single-Store presets with diff preview, cleanup of empty `modules/` folders. |
| **Step 2** | Unified Stock Engine | **Partial** | `StockService.php`, `stock_movements`, `stock_reservations`, `AdminStockController`, `/admin/products/stock`, and `Phase3StockAndOrderLifecycleTest.php` exist. Still fragmented with legacy direct stock writes outside `StockService` (needs full consolidation audit). |
| **Step 3** | Product & Catalog Structure | **Partial** | Normal, Variant, Group Bundles (`AdminGroupProductController`, `/admin/group-products`, `/bundles/[slug]`), and Wholesale tiers (`WholesaleProductsListView`, `/wholesale`) exist with `Phase1ProductCoreTest`, `Phase4WholesaleCatalogTest`, `Phase6GroupProductsTest`. Missing: UOM/carton base-unit conversion, bulk price/stock editor `[P1]`, barcode label printing `[P1]`, dry-run idempotent import. |
| **Step 4** | Multi-Warehouse & Inventory Operations | **Missing** | Zero `warehouses`, `warehouse_stocks`, `stock_transfers`, `stock_counts`, or `stock_batches` tables or UI exist. |
| **Step 5** | Purchase, Suppliers & Costing (WAC) | **Missing** | Zero `suppliers`, `purchase_orders`, `goods_receipts`, `purchase_returns`, or `supplier_payments` tables or UI exist. |
| **Step 6** | Pricing, Discount & Tax Engine | **Partial** | `PricingService` & `Phase2PricingAndDiscountsTest.php` exist from PR #1. Still needs full alignment to `DECIMAL(20,4)` (Phase 3), POS parity, and Admin Price Simulator UI. |
| **Step 7** | Storefront PDP & Admin Product 360° | **Partial** | `/product/[slug]`, `/bundles/[slug]`, and `/admin/products/[id]` exist. Missing: PDP Size Guide / Delivery ETA / Order via WhatsApp `[P1]`, and 9-tab Admin Product 360° (warehouse, purchase, price history, permission-gated COGS/margin). |
| **Step 8** | Order Lifecycle FSM & POS Terminal | **Partial** | `OrderService`, `/admin/orders`, `/seller/pos` exist. Missing: strict 3-axis FSM, idempotency keys, Admin POS + shift/cash reconciliation, Order Ops (`staff assignment`, `call notes`, `duplicate warning`, `bulk status & invoice print`) `[P1]`, COD Risk Check Core `[P1]`. |
| **Step 8.5** | **Shared OTP & SMS Verification Service (NEW — moved before Step 9)** | **Partial** | Legacy Blade `OTPController.php` & `OTP/*` SMS drivers exist, but no unified V1 API `OtpService` (rate-limited, hashed OTP, expiry, reusable by COD risk check + passwordless login + phone order tracking). |
| **Step 9** | Checkout, Payments, Returns & B2B/RFQ | **Partial** | `CheckoutController`, `PaymentGatewayService`, `B2BController`, `/checkout`, `/quick-order`, `/rfq` exist. Missing: COD Risk Check gate `[P1]`, Partial Advance on COD `[P1]`, Incomplete Order Capture (with consent) `[P1]`, authenticated PDF invoice, sandbox verification of all 5 gateways. |
| **Step 10** | Customer Portal, Wallet, Loyalty, Affiliate & CRM | **Partial** | 21 `(customer)` pages, `CustomerController`, `CustomerIntelligenceService`, `/admin/customers` & `/admin/customers/[id]` exist. Missing: `/customer/wallet` page, Passwordless OTP Login & Phone+OTP Order Tracking `[P1]`, customer 2FA/session revoke, customer IDOR test suite. |
| **Step 11** | Multi-Vendor / Seller Ecosystem | **Partial** | 20 `(seller)` pages, `SellerController`, `AdminSellerController`, redesigned 4-tab `/admin/sellers` & `/admin/sellers/[id]` exist. Missing: `can:` RBAC on `AdminSellerController`, multi-seller cart splitting & refund commission reversal verification, single-store OFF mode suite. |
| **Step 12** | Marketing & Promotions Suite | **Partial** | `/admin/marketing`, `/admin/meta-catalog`, `/flash-deals`, `/coupons`, `MarketingSuiteTest.php`, and browser `facebook_pixel` exist. Missing: Meta Conversions API (CAPI) + order UTM attribution `[P1]`, Incomplete Order Recovery Queue `[P1]`, monolith split. |
| **Step 13** | CMS, Website Setup, Themes & Blog | **Partial** | 8 homepage templates, `/admin/website/*`, `/admin/blogs`, `HomepageSectionsTest.php`, `Phase7HomepageSectionsTest.php` exist. Missing: Single Product Landing Pages `[P1]`, removal of `/admin/ecomercenext/*` internal naming, full TipTap server sanitization audit. |
| **Step 14** | Support, Messaging & Notifications | **Partial** | `/admin/support`, customer/seller ticket/conversation/query pages, `email_templates`, `notification_types` exist. Missing: SLA/IDOR tests, queued `ShouldQueue` NotificationDispatcher, Email Template editor UI. |
| **Step 15** | Shipping, Carriers & Geo Locations | **Partial** | `/admin/shipping`, 48k cities, and buyer credential forms for Steadfast/Pathao/RedX exist in `AdminExtendedController.php` & `CheckoutController.php`. Missing: live Courier Automation (booking, labels, status sync) `[P1]`, geo composite indexes & paginated lookup, monolith split. |
| **Step 16** | Reports, Analytics & Audit Logs | **Partial** | `AdminReportController`, `AuditLogService`, `/admin/reports` exist. Missing: `can:` RBAC on `AdminReportController`, Courier Money Matching `[P1]`, COGS/valuation/supplier-due reports, `/admin/audit-logs` viewer. |
| **Step 17** | Staff/RBAC, Languages, Media & Settings | **Partial** | `/admin/staff`, `/admin/languages`, `/admin/uploads`, `/admin/settings`, `StaffPermissionsTest.php`, `TrilingualTranslationTest.php` exist. Missing: canonical permission pruning (342 → clean matrix), `sa.json`→`ar.json` & `bd.json`→`bn.json`, upload magic-byte/SVG hardening, secret masking. |
| **Step 18** | AI Suite (General Commerce Pivot) | **Partial** | 13 `/admin/ai/*` pages, `/ai-assistant`, 5 providers, SQL report pipeline exist. Missing: removal of automotive/Saudi coupling, `ai.*` RBAC, SSRF & SQL allowlist automated tests. |
| **Step 19** | Commercialization & White-Label Packaging | **Partial** | `Phase8DemoDataTest.php` & demo markers exist. Missing: Blocker #2 Active eCommerce removal, First-Run Setup Wizard `[P1]`, white-label brand neutrality, safe demo mode, release packaging & docs. |
| **Step 20** | Performance, SEO, Security QA & Release | **Unverified** | `/sitemap.xml` exists, 18 PHPUnit test files exist. Not yet audited: N+1 queries, Redis, CWV (`LCP ≤ 2.5s`, `INP ≤ 200ms`, `CLS ≤ 0.1`), OWASP/load tests, legacy DB table archival & drop. |

---

## 3. Addendum Features Audit & Corrected Priority Counts (`12 P1 · 14 P2 · 1 P3`)

> **Strict Rule:** Every new feature has a module/setting switch, uses **each buyer's own API account/keys**, shares **zero customer data across buyers' stores**, checks provider API terms before build, and **completes + tests all 12 P1 items before starting any P2 item**.

| Priority | Count | Features |
| :--- | :-: | :--- |
| **P1 (Before First Sale)** | **12** | 1. COD risk check (`Step 8, 9`) · 2. Courier automation — Steadfast/Pathao/RedX (`Step 15`) · 3. Courier money matching (`Step 16`) · 4. Incomplete order recovery (`Step 9, 12`) · 5. Single product landing pages (`Step 13`) · 6. Bulk edit price/stock + barcode label printing (`Step 3`) · 7. Orders ops: staff assignment, call notes, duplicate warning, bulk status & invoice print (`Step 8`) · 8. Partial advance on COD (`Step 9`) · 9. Passwordless OTP login + phone & OTP public tracking (`Step 8.5, 10`) · 10. PDP size guide, delivery estimate, order via WhatsApp (`Step 7`) · 11. Meta Pixel + Conversions API (CAPI) + order campaign source (`Step 12`) · 12. First-run setup wizard (`Step 19`) |
| **P2 (First Post-Launch Update)** | **14** | 1. Real profit per order (`Step 16`) · 2. Easy store migration — WooCommerce/Shopify (`Step 19`) · 3. AI EN/BN/AR product drafts (`Step 18`) · 4. Reorder suggestions from sales speed (`Step 4, 5`) · 5. Packing by barcode scan (`Step 8`) · 6. Size/color exchange returns (`Step 9`) · 7. Back-in-stock & price-drop alerts (`Step 10, 14`) · 8. Typo-tolerant EN/BN/Banglish search (`Step 3, 20`) · 9. Free gift, quantity offers & customer referral reward (`Step 12`) · 10. Seller performance score & payout statement (`Step 11`) · 11. Drag-and-drop homepage builder with preview (`Step 13`) · 12. Official WhatsApp API order updates (`Step 14`) · 13. Mobile-installable admin PWA + new order alerts (`Step 17`) · 14. Daily summary by SMS/email/WhatsApp (`Step 16`) |
| **P3 (Later)** | **1** | 1. Expiry & batch tracking for food & cosmetics (`Step 4`) |

*(Audit status of the 27 Addendum items: **0 Existing, 9 Partial, 18 Missing** — full per-item evidence verified in read-only audit.)*

---

## 4. Detailed Spec — Phase 0: Baseline, DB Safety, Backup & License Ownership Check

> **Depends on:** Nothing (Start Here). **Goal:** Lock down a verified, safe local/test environment and complete the Active eCommerce IP/dependency ownership inventory before modifying any feature code.

### 4.1 Active eCommerce / CodeCanyon Files & Dependencies Identified (License Audit Inventory)
Before commercial resale, every item below must be classified (`Keep with License`, `Clean-Room Replace`, or `Delete`) in `docs/LICENSE_OWNERSHIP_AUDIT.md`:
1. **Composer Dependencies (`composer.json`):**
   - `aiz-packages/color-code-converter` (`composer.json:25`)
   - `aiz-packages/combination-generate` (`composer.json:26`)
   - `mehedi-iitdu/core-component-repository` (`composer.json:45`)
   - Legacy regional gateway packages to audit/remove: `myfatoorah/laravel-package` (`L48`), `anandsiddharth/laravel-paytm-wallet` (`L27`), `instamojo/instamojo-php` (`L33`), `iyzico/iyzipay-php` (`L35`), `mercadopago/dx-php` (`L46`), `sebacarrasco93/laravel-payku` (`L55`).
2. **Vendored Packages (`packages/`):**
   - `packages/laravel-paystack/`
   - `packages/laravelrave/`
3. **Legacy Controllers (`app/Http/Controllers/`):**
   - `app/Http/Controllers/AizUploadController.php`
   - `app/Http/Controllers/Api/V2/AizUploadController.php`
   - 24 legacy Blade payment controllers in `app/Http/Controllers/Payment/` (`AamarpayController`, `AuthorizenetController`, `BkashController`, `CashOnDeliveryController`, `InstamojoController`, `IyzicoController`, `KhaltiController`, `MercadopagoController`, `MyfatoorahController`, `NagadController`, `NgeniusController`, `PayhereController`, `PaykuController`, `PaymobController`, `PaypalController`, `PaystackController`, `PaytmController`, `PhonepeController`, `RazorpayController`, `SslcommerzController`, `StripeController`, `TapController`, `ToyyibpayController`, `VoguepayController`).
4. **Legacy Route Files (`routes/`):**
   - 18 unmounted Blade route files: `admin.php` (824L), `seller.php` (176L), `preorder.php` (229L), `affiliate.php`, `african_pg.php`, `auction.php`, `club_points.php`, `cybersource.php`, `delivery_boy.php`, `install.php`, `offline_payment.php`, `otp.php`, `paytm.php`, `pos.php`, `refund_request.php`, `seller_package.php`, `update.php`, `wholesale.php`.
   - 2 legacy V2 mobile route files (currently mounted): `api.php` (472L), `api_seller.php` (166L).
5. **Legacy Database Artifacts:**
   - `sqlupdates/` (117 legacy Active eCommerce SQL upgrade files).
   - Legacy tables to audit for Step 20 removal: `combined_orders`, `customer_packages`, `customer_package_payments`, `customer_products`, `payku_payments`, `proxypay_payments`.

### 4.2 Exact Tasks & Files (Phase 0)
| # | Task | Exact Files / Targets |
| :- | :--- | :--- |
| 0.1 | Confirm `db_ecommerce` as canonical local DB; create `db_ecommerce_test` in MySQL | MySQL (`db_ecommerce_test`), `.env` (verify), `.env.testing` (create if absent) |
| 0.2 | Align PHPUnit to `db_ecommerce_test` | `phpunit.xml` (line 15: `myecomerce_db_test` → `db_ecommerce_test`) |
| 0.3 | Harden TestCase safety guard to refuse ANY DB name not ending in `_test` (blocks `db_ecommerce`, `myecomerce_db`, empty) | `tests/TestCase.php` (lines 14–20) |
| 0.4 | Record DB snapshot (169 tables, row counts, InnoDB check, UTF-8 collation) | `docs/PHASE0_BASELINE_SNAPSHOT.md` |
| 0.5 | Create encrypted off-site backup of `db_ecommerce`, `.env`, and `public/uploads`; rehearse restore into `db_ecommerce_test` | Outside project backup folder (never committed) |
| 0.6 | Write License & Dependency Ownership Report covering all Active eCommerce files/packages above + replacement plan | `docs/LICENSE_OWNERSHIP_AUDIT.md` |
| 0.7 | Run baseline automated suites + git secret scan (`git log` check for leaked keys/secrets) | `C:\xampp8.2\php\php.exe vendor/bin/phpunit`, `frontend`: `npm run test`, `npx tsc --noEmit`, `npm run build` |
| 0.8 | Create annotated baseline git tag (after user approval) | `git tag -a v0-baseline` |

### 4.3 Migrations (Phase 0)
- **None.** Zero schema migrations in Phase 0.

### 4.4 Risks & Mitigations
- **Risk:** Running PHPUnit before fixing `phpunit.xml` / `tests/TestCase.php` could wipe `db_ecommerce`. **Mitigation:** Update `phpunit.xml` & `tests/TestCase.php` FIRST, then verify guard throws `RuntimeException` if pointed at `db_ecommerce`.
- **Risk:** PHP CLI in system PATH is missing `pdo_mysql`. **Mitigation:** Always run `C:\xampp8.2\php\php.exe` for Artisan/PHPUnit.

### 4.5 Automated Tests & Browser Check Steps (Phase 0)
- **Tests:**
  1. Guard negative test: confirm `TestCase::setUp()` rejects `db_ecommerce` and empty string.
  2. Restore verification: `db_ecommerce_test` row counts for `products`, `product_stocks`, `users`, `modules`, `currencies` match `db_ecommerce` 100%, and Bangla/Arabic strings render without corruption.
  3. Full baseline PHPUnit (`18` test files) + Vitest + `tsc --noEmit` + `npm run build` results recorded.
- **Browser Check Steps:**
  1. Open `http://localhost:3000/` (EN, BN, AR RTL) — confirm storefront renders with 0 console errors.
  2. Open `http://localhost:3000/admin/dashboard`, `/admin/products`, `/admin/sellers` — confirm baseline loads cleanly.

### 4.6 Phase 0 Done Criteria (Gate 0)
- [ ] `phpunit.xml` targets `db_ecommerce_test` and `tests/TestCase.php` blocks any non-`_test` database.
- [ ] Full backup created and restore rehearsal into `db_ecommerce_test` verified 100% intact.
- [ ] `docs/LICENSE_OWNERSHIP_AUDIT.md` lists every Active eCommerce package/file with explicit commercial decision (`Replace` / `Delete` / `Licensed`).
- [ ] Baseline PHPUnit, Vitest, `tsc`, and `next build` status documented in `docs/PHASE0_BASELINE_SNAPSHOT.md`.
- [ ] Git history secret scan complete (any exposed credentials rotated).

---

## 5. Detailed Spec — Phase 1: Security Hardening & Granular RBAC

> **Depends on:** Phase 0 Gate Passed. **Goal:** Eliminate all unauthenticated IDORs, gate legacy/V2 routes, enforce granular Spatie `can:` permissions on all 21 Admin V1 controllers, harden Sanctum/2FA/webhooks/uploads, and remove leftover demo pages.

### 5.1 Exact Tasks & Files (Phase 1)
| # | Task | Exact Files to Modify / Create |
| :- | :--- | :--- |
| 1.1 | Write complete route inventory cataloging `api_v1.php`, `api.php`, `api_seller.php`, `web.php`, and 18 unmounted legacy route files | `docs/ROUTE_INVENTORY.md` |
| 1.2 | Gate V2 mobile APIs (`api.php`, `api_seller.php`) behind `ENABLE_V2_MOBILE_API=false` and legacy payment callbacks in `web.php` behind `ENABLE_LEGACY_WEB_ROUTES=false` | `app/Providers/RouteServiceProvider.php` (lines 38–46), `routes/web.php` (lines 60–90), `.env.example` |
| 1.3 | Fix unauthenticated IDORs on `/invoice/{order_id}` and `/aiz-uploader/download/{id}`.<br>**Verified Next.js Invoice Flow:** Frontend downloads invoices via plain `<a href={order.invoice_url} target="_blank">` (proxied by `next.config.ts` `/invoice/:path*` rewrite) in `customer/orders/page.tsx:596,647,688`, `customer/orders/[id]/page.tsx:234`, `admin/orders/page.tsx:724,837`, `admin/orders/[id]/page.tsx:257`, and `seller/orders/[id]/page.tsx:176`, backed by `url('/invoice/' . $order->id)` in `AdminOperationsController`, `CheckoutController`, `CustomerController`, and `SellerController`. Because `<a target="_blank">` does **not** send a Sanctum Bearer token, `web` `auth` middleware would break token-based downloads. **Solution:** Protect `GET /invoice/{order_id}` with Laravel `signed` middleware (`ValidateSignature` — **short-lived, expiring temporary signed URL**, e.g. 15 min TTL, generated via `URL::temporarySignedRoute('invoice.download', now()->addMinutes(15), ['order_id' => $order->id])`), return relative signed `/invoice/{id}?expires=...&signature=...` in `invoice_url` across all 4 V1 controllers, add `GET /api/v1/orders/{order}/invoice-url` for refreshing expired links (enforcing owner/seller/`orders.view` authorization), and update `customer/orders/page.tsx` & `customer/orders/[id]/page.tsx` to always use the signed `invoice_url` (never bare `/invoice/${id}`). For `/aiz-uploader/download/{id}`, allow public assets and require signed URL or authorized owner/admin for private attachments. | `routes/web.php` (lines 46–47), `routes/api_v1.php`, `app/Http/Controllers/InvoiceController.php`, `app/Http/Controllers/AizUploadController.php`, `app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php`, `app/Http/Controllers/Api/V1/CheckoutController.php`, `app/Http/Controllers/Api/V1/CustomerController.php`, `app/Http/Controllers/Api/V1/SellerController.php`, `frontend/src/app/(customer)/customer/orders/page.tsx`, `frontend/src/app/(customer)/customer/orders/[id]/page.tsx` |
| 1.4 | Enforce granular Spatie `can:` middleware/checks on all **15 currently unguarded Admin V1 controllers**: `AdminSellerController`, `AdminReportController`, `AdminWebsiteSetupController`, `AdminModuleController`, `AdminOperationsController`, `AdminLocationController`, `AdminDashboardController`, `AdminCurrencyRateController`, `AdminTranslationController`, `AdminAiDashboardController`, `AdminAiProviderController`, `AdminAiFeatureController`, `AdminAiPromptController`, `AdminAiConversationController`, `AdminAiReportController` | `routes/api_v1.php`, all 15 controllers in `app/Http/Controllers/Api/V1/Admin/`, plus permission seeder alignment |
| 1.5 | Sanctum & Auth hardening: set finite `'expiration' => env('SANCTUM_TOKEN_EXPIRATION', 10080)` (7 days), revoke all tokens on logout/password change/ban, throttle login/register/forgot-password | `config/sanctum.php` (line 63), `app/Http/Controllers/Api/V1/AuthController.php`, `app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php`, `app/Http/Controllers/Api/V1/Admin/AdminSellerController.php` |
| 1.6 | Admin & Staff TOTP 2FA: setup QR + secret (encrypted at rest) + hashed recovery codes + login 2FA challenge + Admin Settings enforcement toggle + **CLI lockout recovery command (`php artisan admin:2fa-reset {email}`)** that clears `two_factor_secret`, `two_factor_recovery_codes`, and `two_factor_confirmed_at`, revokes active tokens, and records an `audit_logs` entry so the owner can never be locked out | New `app/Services/TwoFactorService.php`, `app/Http/Controllers/Api/V1/TwoFactorController.php`, new `app/Console/Commands/ResetAdminTwoFactorCommand.php`, `routes/api_v1.php`, `frontend/src/app/(auth)/login/page.tsx`, Admin profile/security UI |
| 1.7 | Payment webhook & callback security: verify cryptographic signatures / server-to-server verify API, exact amount + currency match, and idempotency lock | `app/Http/Controllers/Api/V1/PaymentCallbackController.php`, `app/Services/PaymentGatewayService.php` |
| 1.8 | Upload, TipTap HTML & HTTP header security: server-side MIME/magic-byte check + **independent MIT/DOMDocument SVG sanitizer (or strict non-SVG image policy) to replace `enshrined/svg-sanitize` (`GPL-2.0`)**, enforce `CmsHtmlSanitizer` on all CMS/Blog/Product HTML writes, add security headers middleware (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `CSP`, `HSTS`) | `app/Http/Controllers/Api/V1/UploadController.php`, `app/Services/CmsHtmlSanitizer.php`, new `app/Http/Middleware/SecurityHeaders.php`, `bootstrap/app.php` (or `app/Http/Kernel.php`), `composer.json` (remove `enshrined/svg-sanitize` after tests pass) |
| 1.9 | **Legacy Isolation & Independent Foundation Facades (`R2` & `R3`):** Replace `routes/web.php` active calls to `Auth\LoginController` (`CoreComponentRepository`), `Auth\VerificationController`, and `AizUploadController` with independent V1 controllers; scaffold `App\Support\Settings`, `App\Support\MediaUrl`, and `App\Support\Translator` so all new Phase 2+ code avoids `app/Http/Helpers.php` | New `app/Support/Settings.php`, `app/Support/MediaUrl.php`, `app/Support/Translator.php`, `app/Http/Controllers/Api/V1/MediaDownloadController.php`, `SocialAuthController.php`, `EmailVerificationController.php`, `routes/web.php` |
| 1.10 | Delete leftover dev/demo pages | Delete `frontend/src/app/(admin)/admin/modal-demo/page.tsx` and `frontend/src/app/(storefront)/3d-cards/page.tsx` |

### 5.2 Additive Migrations (Phase 1 — Tested on `db_ecommerce_test` First)
1. `add_two_factor_columns_to_users_table.php` — adds `two_factor_secret` (TEXT nullable, encrypted), `two_factor_recovery_codes` (TEXT nullable, encrypted), `two_factor_confirmed_at` (TIMESTAMP nullable) to `users`.
2. `create_payment_webhook_events_table.php` — adds idempotency table (`provider`, `event_id` unique, `order_id`, `payload_hash`, `processed_at`) to guarantee duplicate callbacks execute once.

### 5.3 Risks & Mitigations
- **Risk:** Adding `can:` middleware to 15 Admin controllers could lock out existing Staff roles if their role lacks the new permission names. **Mitigation:** Ensure Super Admin bypasses via `Gate::before` / full sync, seed canonical permissions cleanly, and verify with `StaffPermissionsTest.php`.
- **Risk:** Gating `web.php` payment routes could break active checkout redirects if any gateway still points to `web.php` instead of `/api/v1/payments/callback/*`. **Mitigation:** Audit `PaymentGatewayService.php` return URLs first so active gateways use `/api/v1/payments/*`.

### 5.4 Automated Tests (Phase 1)
1. **`tests/Feature/Api/V1/SecurityIdorTest.php`:**
   - Customer A cannot view, cancel, reorder, refund, or download `/invoice/{order_id}` of Customer B (`403`).
   - Seller A cannot view/edit/delete products, orders, withdrawals, or coupons of Seller B (`403`).
   - Unauthenticated / unsigned / expired-signature request to `/invoice/{order_id}` returns `403`; valid signed URL generated for authorized owner/seller/admin returns `200` PDF.
   - Customer A requesting `GET /api/v1/orders/{orderB}/invoice-url` returns `403`.
   - Unauthenticated request to private `/aiz-uploader/download/{id}` returns `401`/`403`.
2. **`tests/Feature/Api/V1/AdminRbacMatrixTest.php`:**
   - Staff user without `sellers.manage`, `reports.view`, `website.manage`, `modules.manage`, `ai.manage` receives `403` on all 15 newly guarded controllers; Super Admin receives `200`.
3. **`tests/Feature/Api/V1/AuthAndTwoFactorTest.php`:**
   - Banned user's existing Sanctum token is immediately revoked (`401`).
   - Password change revokes other tokens.
   - Admin with 2FA enabled must complete TOTP or recovery code challenge before receiving full access token.
   - Running `php artisan admin:2fa-reset {email}` clears 2FA state cleanly, logs an audit entry, and restores login access (zero lockout).
   - Rate limit returns `429` after threshold on `/auth/login`.
4. **`tests/Feature/Api/V1/PaymentWebhookReplayTest.php`:**
   - Duplicate webhook replay executes once; mismatched amount/currency or invalid signature is rejected (`400`/`403`).
5. **`tests/Feature/Api/V1/UploadAndXssSecurityTest.php`:**
   - Spoofed `.php` file disguised as `.jpg` and `<script>` payload in SVG/TipTap HTML are rejected/sanitized.
   - V2 routes (`/api/v2/*`) return `404` when `ENABLE_V2_MOBILE_API=false`.

### 5.5 Browser Check Steps (Phase 1)
1. Login as **Admin** → enable TOTP 2FA in security settings → logout → login again → verify 2FA prompt works with authenticator code and recovery code.
2. Login as **Limited Staff** → verify unauthorized admin routes return graceful 403 / hidden menu items; verify zero JS console errors.
3. Visit `/admin/modal-demo` and `/3d-cards` → confirm `404` (removed).
4. Inspect network response headers on `/` and `/api/v1/bootstrap` → confirm `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` present.
5. Verify EN, BN, and AR (RTL) login + 2FA screens at 390px mobile and 1440px desktop.

### 5.6 Phase 1 Done Criteria (Gate 1)
- [ ] All 21 Admin V1 controllers enforce explicit Spatie permissions (`0` unguarded admin write/read routes).
- [ ] `/invoice/{order_id}` & `/aiz-uploader/download/{id}` enforce strict authorization.
- [ ] `ENABLE_V2_MOBILE_API=false` & `ENABLE_LEGACY_WEB_ROUTES=false` active by default.
- [ ] Sanctum finite expiry + token revocation on logout/ban/password change active.
- [ ] Admin/Staff TOTP 2FA working end-to-end.
- [ ] All Phase 1 PHPUnit security tests + existing 18 test suites + `tsc` + `next build` pass 100%.

---

## 6. Later Phases & Steps — Short Outline with Dependencies

*(Detailed file/migration/test spec for each step will be authored just before starting that step, following the 9-Stage Protocol.)*

### Wave 1 — Foundation & P1 Launch-Ready (Finish & Test All P1 Before Starting P2; Progressive IP Replacement Embedded)
*(Full component-by-component replacement map: `docs/ACTIVE_ECOMMERCE_INDEPENDENCE_ROADMAP.md`.)*
- **Phase 2 — Saudi & Vehicle Cleanup + IP `[R4]`** *(Depends on: Phase 1)*: Remove `MyFatoorahController` (3 copies) + `myfatoorah/laravel-package` (`GPL-3.0-only`), ZATCA/SAR defaults, rename `sa.json`→`ar.json` & `bd.json`→`bn.json`, strip all vehicle/fitment/AI garage code while keeping generic VAT, multi-currency, and Arabic RTL.
- **Phase 3 — Money Precision, UTF-8 Repair + IP `[R5]`** *(Depends on: Phase 2)*: Repair `currencies.symbol` mojibake, add `currencies.decimal_places` (0/2/3), upgrade all monetary columns to `DECIMAL(20,4)` & rates to `DECIMAL(16,6)`, introduce independent `App\Support\Money` & `frontend/src/lib/money.ts`, and migrate all 19 `single_price()` & 3 `get_system_default_currency()` call sites off `app/Http/Helpers.php`.
- **Phase 4 — CI/CD, Design System Cleanup, Anti-Legacy Guard `[R6]` & Staging** *(Depends on: Phase 1)*: Unified verification script, GitHub Actions, CI static guard blocking new `Helpers.php`/`Aiz*`/`CoreComponentRepository`/`App\Utility\*` coupling, Supervisor queue + cron scheduler, split 1,625-line `globals.css`, HTTPS staging VPS.
- **Step 1 — Module Engine, Business Presets + IP `[R7]`** *(Depends on: Phase 3, Phase 4)*: Add `warehouses`, `purchases`, and all P1 addendum toggle keys; B2C/B2B/Hybrid/Single-Store/Multi-Vendor presets with diff preview; migrate all 7 `addon_is_activated()` calls to `ModuleManager::isEnabled()`; remove `mehedi-iitdu/core-component-repository` from `composer.json`; remove empty `modules/` scaffolding.
- **Step 2 — Unified Stock Engine** *(Depends on: Step 1)*: Eliminate all direct stock writes outside independent `App\Services\StockService`, enforce single canonical SKU stock row & opening stock/cost support without Purchase module.
- **Step 3 — Product & Catalog + `[P1]` Bulk Edit & Barcode Labels + IP `[R8]`** *(Depends on: Step 2)*: UOM/carton base-unit conversion, seller bundle isolation, dry-run idempotent import, modular tabbed `ProductEditorForm`, **`[P1]` Bulk Price & Stock Editor**, **`[P1]` Barcode Label Printing**; replace & remove `aiz-packages/combination-generate` and `aiz-packages/color-code-converter` with clean-room `App\Support\VariantCombinationGenerator` & `ColorHelper`.
- **Step 4 — Multi-Warehouse & Inventory Operations** *(Depends on: Step 3)*: Independent `warehouses`, `warehouse_stocks`, default admin/seller warehouses, cost-carrying transfers, cycle counts, damaged stock, kit assembly.
- **Step 5 — Purchase, Suppliers & WAC Costing** *(Depends on: Step 4)*: Independent Suppliers, PO → Approval (`incoming`) → Partial/Full GRN → Weighted Average Cost, purchase returns, supplier bills/payments/dues.
- **Step 6 — Pricing, Discount & Tax Engine** *(Depends on: Step 3, Phase 3)*: Single independent `PricingService` across PDP/Cart/Checkout/POS, strict discount priority stack, clean orphan `wholesale_prices` & `flash_deal_products.discount=0`, Admin Price Simulator.
- **Step 7 — Storefront PDP + `[P1]` Size Guide / ETA / WhatsApp & Admin Product 360°** *(Depends on: Step 6)*: Unified PDP with **`[P1]` Size Guide, Delivery Estimate & Order via WhatsApp**; 9-tab Admin Product 360° with permission-gated COGS/margin.
- **Step 8 — Order Lifecycle FSM, POS + `[P1]` Order Ops + COD Risk Core + IP `[R9]`** *(Depends on: Step 4, Step 6)*: 3-axis FSM, immutable snapshots, idempotency keys, independent Admin & Seller POS (retiring legacy `PosUtility`/`PosController`), **`[P1]` Staff Assignment, Call Notes, Duplicate Order Warning, Bulk Status & Invoice Print**, **`[P1]` COD Risk Check Core (store-local history only)**.
- **Step 8.5 — Shared OTP & SMS Verification Service *(Moved Before Step 9)*** *(Depends on: Step 8)*: Unified independent `OtpService` (hashed codes, TTL, per-phone/IP rate limits, buyer-owned SMS gateway credentials, audit log) — consumed by Step 9 (COD Risk OTP gate) and Step 10 (Passwordless OTP Login & Phone+OTP Order Tracking).
- **Step 9 — Checkout, Payments, Returns, B2B/RFQ + `[P1]` COD Gate / Partial Advance / Incomplete Capture + IP `[R10]`** *(Depends on: Step 8.5)*: 5 sandbox-verified gateways, late-payment review, **non-GPL PDF Invoice engine chosen ONLY AFTER testing both a Bangla (`bn`) and an Arabic RTL (`ar`) invoice PDF** (also migrating `app/Services/AI/Reports/ReportExportService.php` & `config/app.php` before retiring `InvoiceController`, `mpdf/mpdf` `GPL-2.0`, `niklasravnsborg/laravel-pdf`, 24 legacy `Payment/*.php` controllers, `authorizenet` `proprietary`, unused regional payment SDKs, and vendored `packages/laravel-*`), B2B credit/RFQ, partial & bundle returns, **`[P1]` COD Risk Gate (OTP or Partial Advance on COD)**, **`[P1]` Consent-Based Incomplete Order Capture**.
- **Step 10 — Customer Portal (`/customer/wallet`), CRM & `[P1]` OTP Login / Phone Tracking** *(Depends on: Step 8.5, Step 9)*: Build `/customer/wallet`, **`[P1]` Passwordless OTP Login & Public Order Tracking by Phone + OTP**, loyalty/affiliate 4-decimal audit, Customer 360° CRM & IDOR suite.
- **Step 11 — Multi-Vendor / Seller Ecosystem** *(Depends on: Step 9, Step 10)*: Multi-seller split checkout, commission reversal on refund, seller warehouse/POS/bundles, clean Single-Store OFF mode.
- **Step 12 — Marketing Suite + `[P1]` Meta CAPI & Incomplete Order Recovery** *(Depends on: Step 9, Step 10)*: Split `marketing/page.tsx`, coupons/flash deals/popups/Meta feed, **`[P1]` Meta Pixel + Conversions API (buyer-owned keys) & Order Campaign/UTM Attribution**, **`[P1]` Incomplete Order Recovery Queue (Call/SMS/WhatsApp)**.
- **Step 13 — CMS, Website Setup, Blog & `[P1]` Single Product Landing Pages** *(Depends on: Step 10)*: Clean 8 templates & `/admin/ecomercenext/*` routes, TipTap server sanitization, **`[P1]` Single Product Landing Pages (ready templates + short COD order form)**.
- **Step 14 — Support, Messaging, Queued Notifications + IP `[R11]`** *(Depends on: Step 10)*: Ticket SLA/IDOR, conversations, Q&A, contact spam guard, independent queued `NotificationDispatcher` & Email Template editor; **retire all 16 legacy `app/Utility/*.php` files** after regression pass.
- **Step 15 — Shipping, Geo Indexing & `[P1]` BD Courier Automation** *(Depends on: Step 9)*: Split `shipping/page.tsx`, 48k-city composite indexes & paginated API, shipping rate engine, **`[P1]` Steadfast / Pathao / RedX Automation (buyer keys, book from order, print labels, sync status — verify API terms first)**.
- **Step 16 — Reports, Audit Logs & `[P1]` Courier Money Matching** *(Depends on: Step 5, Step 11, Step 15)*: Financial/COGS/valuation/supplier-due reports with exports, `/admin/audit-logs`, **`[P1]` Courier Money Matching (delivered COD orders unpaid by courier)**.
- **Step 17 — Staff/RBAC Matrix, Languages, Media, Modular Settings + IP `[R12]`** *(Depends on: Steps 12–16)*: Prune 342 permissions into clean Role Matrix UI, trilingual `en`/`bn`/`ar` sync, S3/R2 & SVG-safe media library, split `settings/page.tsx` with secret masking; **migrate remaining `Helpers.php` calls across `Api/V1`, `Services`, `Models`, `Middleware`, `Providers`, `Console`, `Notifications`, `Mail`, and `Seeders`, AND remove/decouple all dead legacy controllers & `Api/V2/*` code depending on `Helpers.php` BEFORE removing `app/Http/Helpers.php` (3,483L) & `AizUploadController`**.
- **Step 18 — AI Suite General Commerce Pivot** *(Depends on: Step 16, Step 17)*: Generalize prompts/tools, enforce spend caps, SQL allowlist, SSRF protection, `ai.*` RBAC, confirm zero legacy dependencies.
- **Step 19 — Final Remaining IP Cleanup, Commercial Independence Verification & `[P1]` First-Run Setup Wizard `[R13]`** *(Depends on: Step 17, Step 18)*: **Final sweep & verification (NOT the starting point of replacement)** — delete remaining unmounted legacy Blade routes/controllers/views & `sqlupdates/`, verify `0` Active eCommerce packages/helpers/GPL/proprietary code, generate `THIRD_PARTY_LICENSES.txt`, white-label neutrality, **`[P1]` First-Run Setup Wizard (business type, logo, delivery charge, payment, first product)**, clean install + demo seeder/remover + safe demo mode + buyer docs.
- **Step 20 — Performance, SEO, Security QA & Legacy DB Cleanup** *(Depends on: Step 19)*: N+1/index audit, Redis, CWV targets, OWASP + load test, archive & drop legacy tables → **Commercial v1.0 Launch Gate**.

### Wave 2 — P2 Post-Launch Update #1 *(Starts ONLY After All 12 P1 Items & v1.0 Gate Pass)*
- `Step 16 [P2]`: Real profit per order (sale − COGS − discount − courier − gateway − return loss − ad spend); Daily summary by SMS/email/WhatsApp.
- `Step 8 [P2]`: Packing by barcode scan.
- `Step 9 [P2]`: Exchange for another size or colour.
- `Step 10, 14 [P2]`: Back-in-stock & price-drop alerts.
- `Step 4, 5 [P2]`: Reorder suggestions from sales speed.
- `Step 3, 20 [P2]`: Typo-tolerant EN/BN/Banglish search.
- `Step 18 [P2]`: AI draft of EN/BN/AR product descriptions (reviewed before publish).
- `Step 12 [P2]`: Free gift & quantity offers; customer referral reward.
- `Step 11 [P2]`: Seller performance score & payout statement PDF.
- `Step 13 [P2]`: Drag-and-drop homepage builder with live preview.
- `Step 14 [P2]`: Official WhatsApp Cloud API order updates (buyer-owned WABA keys).
- `Step 17 [P2]`: Mobile-installable Admin PWA + new order alerts.
- `Step 19 [P2]`: Easy store migration (WooCommerce & Shopify CSV/JSON import).

### Wave 3 — P3 Later *(Starts After Wave 2)*
- `Step 4 [P3]`: Expiry & batch tracking for food & cosmetics (FEFO + near-expiry alerts).
- Parked (`docs/LATER.md`): Manufacturing/BOM, Native Mobile App (V2 APIs), Offline-first POS, Serial Numbers, Vector Search, Live Selling, 360° Product Spin.

---

## 7. Core Regression Suite (Mandatory Across Steps)
1. **Last-Unit Concurrency:** 2 simultaneous orders for last 1 unit → 1 succeeds, 1 returns `422`, stock ≥ 0.
2. **Idempotency & Replay:** Duplicate checkout or webhook → 1 order, 1 payment, 1 stock deduction.
3. **Tenant & Role Isolation (IDOR):** Cross-customer, cross-seller, and unauthorized staff access → `403`.
4. **Bundle / Group Integrity:** Sale deducts component stocks; return restores component stocks.
5. **Pricing Parity:** PDP, Cart, Checkout, POS, and Order Creation produce identical totals.
6. **Historical Immutability:** Price/rate/tax edits never alter historical orders or invoices.
7. **Module Enforcement:** Disabled modules hide UI, reject API mutations, skip jobs, preserve history.
8. **Ledger Invariant:** `SUM(warehouse_stocks.on_hand) === product_stock === SUM(stock_movements.delta)` and `wallet_balance === SUM(wallet_ledger)`.
9. **Precision Parity:** `0`, `2`, `3`-decimal currencies calculate & format identically in PHP and TypeScript.
10. **COD Risk, OTP & Partial Advance:** Store-local risk check gates high-risk COD cleanly with zero cross-store data sharing.
11. **Courier & Meta CAPI Idempotency:** No duplicate consignment booking; CAPI `event_id` deduplicates cleanly with browser pixel.
