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
