# Implementation Progress Log

Branch: `feat/product-module-bundles`

## Phase 0–2 (Baseline, Product Core, Pricing & Discounts)
- **Phase 0** (`d039cb3`): Full DB backup (`storage/backups/myecomerce_db_phase0_20261229.sql`), PHPUnit isolated to `myecomerce_db_test`, baseline documented in `docs/phase0_baseline.md`.
- **Phase 1** (`3bd7897`): SVG upload block, V2 seller ownership & HTTP DELETE, B2B groups fix, category delete reassignment/cycle guard, video link & `tax_exempt`, safe variant upsert preserving `product_stocks.id` and wholesale tiers, safe archive vs delete, search/filters, catalog RBAC seeded & assigned.
- **Phase 2**: Unified `PricingService`, `CouponService` (retail-only + revalidation), `TaxCalculator` mixed inclusive+flat fix, non-destructive retail & wholesale category discounts (migration `2026_12_29_171501`), `wholesale_prices.max_qty = NULL` handled everywhere (V1/V2/legacy), Flash Deal 0-discount admin warning. All 49 PHPUnit tests (594 assertions), 5 Vitest tests, and Next.js build green.
  - **Browser check**: Verify `/admin/marketing?tab=flash-deals` amber 0-discount warning banner, `/admin/categories/discounts` separate Retail & Wholesale controls without overwriting `products.discount`, and identical prices across `/search`, `/product/[slug]`, `/cart`, and `/checkout`.
