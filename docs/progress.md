# Implementation Progress Log

Branch: `feat/product-module-bundles`

## Phase 0–2 (Baseline, Product Core, Pricing & Discounts)
- **Phase 0** (`d039cb3`): Full DB backup (`storage/backups/myecomerce_db_phase0_20261229.sql`), PHPUnit isolated to `myecomerce_db_test`, baseline documented in `docs/phase0_baseline.md`.
- **Phase 1** (`3bd7897`): SVG upload block, V2 seller ownership & HTTP DELETE, B2B groups fix, category delete reassignment/cycle guard, video link & `tax_exempt`, safe variant upsert preserving `product_stocks.id` and wholesale tiers, safe archive vs delete, search/filters, catalog RBAC seeded & assigned.
- **Phase 2**: Unified `PricingService`, `CouponService` (retail-only + revalidation), `TaxCalculator` mixed inclusive+flat fix, non-destructive retail & wholesale category discounts (migration `2026_12_29_171501`), `wholesale_prices.max_qty = NULL` handled everywhere (V1/V2/legacy), Flash Deal 0-discount admin warning. All 49 PHPUnit tests (594 assertions), 5 Vitest tests, and Next.js build green.
  - **Browser check**: Verify `/admin/marketing?tab=flash-deals` amber 0-discount warning banner, `/admin/categories/discounts` separate Retail & Wholesale controls without overwriting `products.discount`, and identical prices across `/search`, `/product/[slug]`, `/cart`, and `/checkout`.

## Phase 3 — Stock and Order Lifecycle
- **Migration**: `database/migrations/2026_12_29_173001_phase3_stock_reservations_and_refunds.php` (tested `up -> down -> up` on `myecomerce_db_test`, applied to `myecomerce_db`): adds `product_stocks.reserved_qty`, `low_stock_threshold`, `low_stock_alerted_at`; `stock_movements.variant_name`, `unit_snapshot_scope`, unique `(type, reference)`; `stock_reservations`; `orders.checkout_idempotency_key`, `stock_issue_flag`, `stock_issue_note`; `order_details.stock_deducted`, `returned_qty`; creates `refund_requests`.
- **Changes**: Unified `StockService` with deterministic locking, `reserved_qty` guard on admin adjust & POS, online payment reservations (30-min configurable hold, cart kept until payment succeeds, late-payment `stock_issue_flag` keeping `payment_status='paid'`), checkout idempotency key, `stock_deducted`-gated idempotent cancellation & partial-return restocking, wallet refund crediting, deduplicated `LowStockDetected` notifications, scheduled `orders:release-expired-reservations` (every 2 minutes — run locally with `php artisan schedule:work`), and upgraded `/admin/products/stock` UI (On Hand / Reserved / Available, alerts banner, variant badges, recount warning on re-enabling tracking).
- **Verification**: 55/55 PHPUnit tests (660 assertions), 5/5 Vitest, Next.js build (123/123 routes), both live & test DBs invariant.
- **Browser check**:
  1. Open `http://localhost:3000/admin/products/stock` — verify On Hand, Reserved (`Res`), and Available (`Avail`) counts, Low/Out-of-Stock alert banner, `History` tab variant badges + `Reserved`/`Released` type filters.
  2. Toggle stock tracking OFF then back ON for a product and confirm the recount warning notice appears.
  3. Place a COD order on `/checkout`, verify stock decrements in `/admin/products/stock` History (`Sale`), then cancel the order from `/customer/orders` or `/admin/orders` and confirm stock restores (`Restock`).

## Phase 4 — Product & Wholesale Screens
- **Changes**:
  - Admin Product Editor (`ProductEditorForm.tsx`, `VariantMatrix.tsx`, `product-editor/types.ts`): added `wholesale_product` toggle & dynamic tier editor (`max_qty` blank = open-ended `min_qty+`), per-variant image picker with preview, preserved `variants[].id` on edit, added `purchase_price` & `stock_tracking` toggle.
  - Storefront Product Page (`ProductDetailClient.tsx`): matched active variant's `StockEntry` (swaps main gallery image to variant image when set, loads that variant's wholesale tiers), fixed `max_qty = null` display (`25+ pcs`) and active-tier highlighting, added direct numeric qty input and live line total.
  - Checkout (`checkout/page.tsx`): replaced hardcoded `৳` formatter with active bootstrap currency symbol, fixed grand total to add payable tax (`tax_added`) instead of double-adding inclusive VAT, and attached a stable per-session `idempotency_key` on order placement.
  - Storefront Wholesale Listing (`/wholesale`, `CatalogController::search` `wholesale=1` filter): responsive theme-aware catalog with search, category/brand/sort/in-stock filters, starting wholesale price + min qty badges, empty/module-off states, and header/mega-menu/footer/mobile drawer links.
- **Verification**: 56/56 PHPUnit tests (669 assertions), 5/5 Vitest, Next.js build (124/124 routes), both live & test DBs invariant.
- **Browser check**:
  1. Open `/admin/products/create` and `/admin/products/[id]/edit` — test adding variants with images and enabling Wholesale Tier Pricing with an open-ended top tier (blank Max Qty); save and reload to confirm IDs, images, and tiers persist.
  2. Open `/wholesale` (and via header/footer/mobile menu) — filter/search wholesale products and click into a product page; switch variants and quantities to verify live tier prices and variant image swap.
  3. Add items to cart, open `/checkout`, verify currency symbol, tax/shipping display, and place + cancel a COD order.

## Phase 5 — Module On/Off Guards
- **Changes**:
  - `ModuleManager::clearCache()` now flushes `addons` cache, `HomepageService`, and `PricingService`; toggling `pos` also syncs `pos_system` in `addons`.
  - `Helpers.php`: `addon_is_activated()` consults `ModuleManager::enabledMap()` first (zero 24h stale cache lag); `filter_products()` checks `ModuleManager::isEnabled('wholesale')`, `ModuleManager::isEnabled('sellers')`, and excludes archived products (`archived_at IS NULL`).
  - `routes/api_v1.php`: added `module:orders` to `POST /seller/pos/orders` (so turning `orders` OFF blocks both storefront and POS orders) and module guards on admin catalog endpoints (`products`, `catalog.categories`, `catalog.brands`, `catalog.attributes`, `catalog.bulk_tools`, `catalog.reviews`) while keeping `/admin/orders*`, `/customer/orders*`, `/payments/callback/*`, and `DELETE /cart/*` open.
  - `AdminExtendedController::updateProduct()`: preserves existing product variants untouched when `catalog.attributes` is OFF (Correction #12).
  - `CartController` & `CheckoutController`: flags wholesale items unavailable in cart when `wholesale` is disabled mid-session (still removable) and blocks checkout with 422.
  - `module-nav-filter.ts`: added `products.stock` & `products.groups` guards and kept `/admin/orders` accessible when `orders` is OFF so admins can view and fulfil existing orders.
- **Verification**: 60/60 PHPUnit tests (750 assertions), 5/5 Vitest, Next.js build (124/124 routes), both live & test DBs invariant.
- **Browser check**:
  1. Open `/admin/addons` and toggle `Wholesale & B2B` OFF → confirm `/wholesale` hides, wholesale products disappear immediately from `/search`, and toggling back ON restores them with zero data loss.
  2. Toggle `Orders & Checkout` OFF → confirm adding to cart / checkout / POS order creation are blocked while `/admin/orders` and `/customer/orders` still show existing orders; toggle back ON.
  3. Toggle `Attributes & Colors` OFF → edit an existing variant product in `/admin/products` and confirm its variants remain intact; toggle back ON.

## Phase 6 — Group Products (Slot-Based Bundles)
- **Migration**: `database/migrations/2026_12_29_174001_phase6_group_products_extensions.php` (tested `up -> down -> up` on `myecomerce_db_test`, applied to `myecomerce_db`): adds `category_id` (regular `categories`), `pricing_mode`, `discount_start_date`, `discount_end_date`, `featured` on `group_products`; `min_qty`, `max_qty`, `is_required`, `allow_duplicates` on `group_product_slots`; `product_stock_id`, `override_price` on `group_product_slot_items`.
- **Changes**:
  - Registered `products.groups` module under `products` in `ModuleManager` and synced on live & test DBs.
  - Built `GroupProductService` enforcing single-seller/in-house rule, Correction #10 (fixed-price requires all slots required with `min_qty === max_qty`), Correction #11 (free slots have their own explicit allowed product list), real savings computed against `PricingService` standalone prices, and admin `costs_more_warning`.
  - Built `AdminGroupProductController` (`/api/v1/admin/group-products*`) and `GroupProductController` (`/api/v1/bundles*`, `POST /api/v1/cart/bundles`, `DELETE /api/v1/cart/bundles/{hash}`), wired into `CartController`, `CheckoutController` (persists `combo_id`, `group_product_slot_id`, `group_product_slot_combination_hash`, deducts/reserves per-item stock via `StockService`, cancels & restocks cleanly, blocks coupons on bundle lines), and order detail views.
  - Built Admin CRUD + Slot Builder (`/admin/group-products`), Storefront Bundle Listing (`/bundles`), Storefront Slot-by-Slot Order Page (`/bundles/[slug]`), and header/mega-menu/mobile/footer links gated by `products.groups`.
- **Verification**: 62/62 PHPUnit tests (768 assertions), 5/5 Vitest, Next.js build (126/126 routes), both live & test DBs invariant.
- **Browser check**:
  1. Open `/admin/group-products` → create a bundle with 2 slots (try Fixed Price vs Sum of Slots and a Free Gift slot) and confirm savings & any price warning show cleanly.
  2. Open `/bundles` → click into `/bundles/[slug]`, pick products/variants slot by slot, confirm live total & real savings update, add to cart, checkout, and cancel from `/customer/orders` to verify per-item stock deduction & restock in `/admin/products/stock`.
  3. Toggle `Group Products & Bundles` OFF in `/admin/addons` → confirm `/bundles` and `/admin/group-products` hide/block cleanly while existing bundle orders stay readable; toggle back ON.

## Phase 7 — Homepage Sections (Wholesale & Group Products)
- **Changes**:
  - `HomepageService`: added `ensureCommerceShowcaseSections()` (adds `wholesale_products` & `group_products` rows in `homepage_sections` without modifying existing rows/settings), `resolveSectionData()` support for `source` (`latest | featured | hand_picked`), `limit`, `selected_ids`, `banner_image`, and automatic hiding when disabled, empty, or when `wholesale` / `products.groups` module is OFF.
  - `HomepageController` & `AdminOperationsController`: serialized `wholesale_products` via `ProductCardResource` and `group_products` via `GroupProductController::formatCard()`, and exposed `catalog_meta.wholesale_products` & `catalog_meta.group_products` for the admin hand-picked selector.
  - Extended all 8 storefront homepage themes (`ecomercenext_default`, `ecomercenext_motion`, `napa_pro`, `classic`, `metro`, `minima`, `megamart`, `reclassic`) in `homepage-layouts.ts`, `HomepageSharedBands.tsx`, `HomepageRenderer.tsx`, `HomepageTemplateLayouts.tsx`, `EcomerceNextMotionHomepage.tsx`, and `NapaProHomepage.tsx` with theme-matched shared bands honoring `sort_order`, banner image, title/subtitle, and module/empty-state hiding.
  - Upgraded `HomepageSectionsPanel.tsx` with a Product Source dropdown (`Latest Published`, `Featured Only`, `Hand-Picked Items`) and live searchable item picker for both sections.
- **Verification**: 63/63 PHPUnit tests (801 assertions), 5/5 Vitest, Next.js build (126/126 routes), both live & test DBs invariant.
- **Browser check**:
  1. Open `/admin/website` → `Homepage` tab → locate `Wholesale Products` and `Group Products & Bundles`. Edit title, subtitle, banner image, limit, sort order, and Product Source (`Latest`, `Featured`, or `Hand-Picked`), then save.
  2. Visit `http://localhost:3000/` and preview themes (`/?preview_homepage=metro`, `/?preview_homepage=napa_pro`, `/?preview_homepage=minima`, `/?preview_homepage=ecomercenext_motion`, `/?preview_homepage=classic`, `/?preview_homepage=megamart`, `/?preview_homepage=reclassic`) — confirm both sections reflect admin edits immediately with no rebuild.
  3. Toggle either section OFF in `/admin/website` or toggle `wholesale` / `products.groups` OFF in `/admin/addons` — confirm the section disappears cleanly on every theme.

## Phase 8 — Demo Data, Generated Images & Final Check
- **Migration**: `database/migrations/2026_12_29_175501_phase8_demo_markers.php` (tested `up -> down -> up` on `myecomerce_db_test`, applied to `myecomerce_db`): adds indexed `is_demo` boolean flag on `categories`, `products`, `group_products`, and `uploads` so all demo records can be cleanly identified and removed without touching real data (Correction #13).
- **Bug Fix**: Removed invalid `badge_en` / `badge_ar` columns from `HomepageService::ensureCategoryShowcaseSection()` and `ensureCommerceShowcaseSections()` (caught when running the seeder unguarded against `myecomerce_db`).
- **Idempotent Seeder**: `database/seeders/DemoWholesaleAndGroupProductsSeeder.php` (verified safe to run twice with zero duplicate rows; never modifies discounts on real categories):
  - **2 Demo Categories** (`is_demo = 1`): `Demo Wholesale Deals` (8% retail / 4% wholesale category discount) and `Demo Bundle Deals`.
  - **6 Demo Wholesale Products** (`is_demo = 1`, `wholesale_product = 1`, `featured = 1`, variants + 3 wholesale tiers each including open-ended `max_qty = NULL` top tier): *ProStudio USB-C GaN 100W Charger*, *AcousticPro Wireless ANC Headset*, *AeroKnit Cotton Crewneck T-Shirt*, *Nordic Thermal Insulated Tumbler 600ml*, *SmartLED Desk Lamp with Wireless Charging*, *UltraSpeed NVMe 1TB External SSD*.
  - **4 Demo Group Products / Bundles** (`is_demo = 1`, `published = 1`, `active = 1`, `featured = 1`, all with `real_savings > 0` and `costs_more_warning = false`): *Creator Desk Pro Bundle* (`sum_slots`, 3 slots incl. free bonus), *Smart Home Coffee & Living Kit* (`sum_slots`, 18% off + optional slot — Correction #10), *Buy 3 Get 1 Free Essentials Pack* (`buy_3_get_1_free`, explicit lower-priced gift list on free slot — Correction #11), and *B2B Office Starter Fixed Pack* (`fixed` at `$199`, all 3 slots required with `min_qty === max_qty = 1` — Correction #10).
  - **Images Note**: AI image generation (`gemini-nano-banana-3`) returned HTTP 503 (`No capacity available`). Generated 10 crisp 800×800 studio PNG cards via PHP GD into `public/uploads/demo/` and registered them in `uploads` (`is_demo = 1`); the seeder never overwrites existing files, so replacing those PNGs later updates all products/bundles automatically.
  - **Cleanup**: Run `php artisan tinker --execute="Database\Seeders\DemoWholesaleAndGroupProductsSeeder::cleanup();"` to remove all `is_demo = 1` records cleanly.
- **Verification**: 64/64 PHPUnit tests (856 assertions, including `Phase8DemoDataTest`), 5/5 Vitest tests, Next.js production build (126/126 routes), `myecomerce_db_test` 100% invariant, `myecomerce_db` real rows untouched (`real_prods = 89`, `real_cats = 111`). Automated Chrome DevTools walkthrough could not connect (`DevToolsActivePort` missing — Chrome remote debugging not active); frontend server restarted on `http://localhost:3000`.
- **Browser check**:
  1. Visit `http://localhost:3000/` and preview themes (`/?preview_homepage=metro`, `/?preview_homepage=napa_pro`, `/?preview_homepage=minima`, `/?preview_homepage=ecomercenext_motion`, `/?preview_homepage=classic`, `/?preview_homepage=megamart`, `/?preview_homepage=reclassic`) — confirm **Wholesale Products** and **Bundle Deals & Group Products** sections appear with images.
  2. Visit `http://localhost:3000/wholesale`, open *ProStudio USB-C GaN 100W Charger (Bulk Pack)*, switch variants and set qty to `10` / `200` to verify tier prices update.
  3. Visit `http://localhost:3000/bundles`, open *B2B Office Starter Fixed Pack* and *Buy 3 Get 1 Free Essentials Pack*, select items slot by slot, confirm live total & real savings, add to cart, and verify cart/checkout.
