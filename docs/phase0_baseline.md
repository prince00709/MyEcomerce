# Phase 0: Safety, Baseline & Discount Data Report

**Date:** 2026-12-29  
**Git Branch:** `feat/product-module-bundles` (branched from `main`, preserving pre-existing staged stock-management changes cleanly without altering `main`)

---

## 1. Plans Saved
- Original detailed specification: `docs/implementation_plan.md`
- Authoritative final plan: `docs/final_plan.md`

---

## 2. Database Backup & Restore Verification
- **Backup file:** `storage/backups/myecomerce_db_phase0_20261229.sql` (10.02 MB, clean UTF-8 via `mysqldump --single-transaction --routines --triggers --default-character-set=utf8mb4 --result-file=...`; `/storage/backups/` added to `.gitignore`).
- **Restore verification:** Restored cleanly (exit code `0`) into fresh database `myecomerce_db_test`.

| Check | Live (`myecomerce_db`) | Restored (`myecomerce_db_test`) | Match |
|---|---:|---:|:---:|
| Total tables | 167 | 167 | Yes |
| `products` | 89 | 89 | Yes |
| `product_stocks` | 90 | 90 | Yes |
| `stock_movements` | 18 | 18 | Yes |
| `wholesale_prices` | 73 | 73 | Yes |
| `orders` | 13 | 13 | Yes |
| `modules` | 59 | 59 | Yes |

---

## 3. Separate PHPUnit Test Database Isolation
- **`phpunit.xml`**: Added `<env name="DB_CONNECTION" value="mysql" force="true"/>` and `<env name="DB_DATABASE" value="myecomerce_db_test" force="true"/>`.
- **`tests/TestCase.php`**: Added a hard safety guard in `setUp()` that throws a `RuntimeException` if the active test connection ever resolves to `myecomerce_db` or empty string.
- **Post-test live DB verification**: After running all 33 PHPUnit tests, `myecomerce_db` counts remained identical (`products=89, orders=13, stocks=90, movements=18, modules=59, wholesale_prices=73`).

---

## 4. Baseline Test & Build Results

### Backend PHPUnit (`php vendor/bin/phpunit --testdox`)
- **Result:** 33 tests, 430 assertions — **32 passed, 1 pre-existing failure**.
- **Pre-existing failure:**
  - `Tests\Feature\Api\V1\Phase5ContractTest::test_catalog_cart_and_order_creation_contract` (`tests/Feature/Api/V1/Phase5ContractTest.php:107`) — expected `201`, received `422`.
  - **Root cause verified:** Pre-existing cart row `carts.id = 95` for `user_id = 8` (`customer@example.com`) holds `product_id = 90` (`TEST SALE A-SIMPLE`, `current_stock = 0`). When the test logs in as `customer@example.com`, adds product `#1`, and submits checkout without clearing existing cart rows, checkout rejects the order with `422` due to insufficient stock on product `#90`.

### Frontend Vitest (`npm run test` in `frontend/`)
- **Result:** **1 file, 5/5 tests passed** (`src/test/storefront.test.tsx`).
- Non-blocking warning: Vite ESM config notice for `vitest.config.ts`.

### Frontend Production Build (`npm run build` in `frontend/`)
- **Result:** **Passed (exit code 0)** — Next.js 16.5.3 (Turbopack) compiled cleanly, TypeScript passed, 123/123 routes generated.

---

## 5. Correction 2: Discount & Flash Deal Data Report (Live `myecomerce_db`, Untouched)

### 5.1 Category Discounts
- `categories` with `discount > 0`: **0 rows**
- `seller_categories`: **0 rows**
- **Conclusion:** No legacy category discounts are currently active on `categories` or `seller_categories`.

### 5.2 Flash Deals (`flash_deals` & `flash_deal_products`)
Two active flash deals exist, with **8 `flash_deal_products` rows**, **all 8 of which currently have `flash_deal_products.discount = 0` and `discount_type = null`**:

| `fdp.id` | Flash Deal | Status & Window | Product | `fdp.discount` | `products.discount` | `products` dates |
|---:|---|---|---|---:|---:|---|
| 9 | #7 Tech & Audio Flash Drop | Active (`2026-12-27`..`2027-01-27`) | #1 Sony WH-1000XM5 Headphones | `0` (`null`) | `10%` | `null..null` |
| 10 | #7 Tech & Audio Flash Drop | Active (`2026-12-27`..`2027-01-27`) | #2 Bose QuietComfort Ultra Earbuds | `0` (`null`) | `0%` | `null..null` |
| 11 | #7 Tech & Audio Flash Drop | Active (`2026-12-27`..`2027-01-27`) | #3 Canon EOS R50 Camera Kit | `0` (`null`) | `0%` | `null..null` |
| 12 | #7 Tech & Audio Flash Drop | Active (`2026-12-27`..`2027-01-27`) | #4 Apple iPhone 16 Pro Max 256GB | `0` (`null`) | `10%` | `null..null` |
| 13 | #8 Modern Lifestyle Flash Sale | Active (`2026-12-27`..`2027-01-18`) | #5 Samsung Galaxy S25 Ultra 512GB | `0` (`null`) | `0%` | `null..null` |
| 14 | #8 Modern Lifestyle Flash Sale | Active (`2026-12-27`..`2027-01-18`) | #6 Apple iPad Air M3 11-inch | `0` (`null`) | `0%` | `null..null` |
| 15 | #8 Modern Lifestyle Flash Sale | Active (`2026-12-27`..`2027-01-18`) | #7 Apple MacBook Air M3 13.6" | `0` (`null`) | `10%` | `null..null` |
| 16 | #8 Modern Lifestyle Flash Sale | Active (`2026-12-27`..`2027-01-18`) | #8 Logitech MX Master 3S Mouse | `0` (`null`) | `0%` | `null..null` |

> **Note for Phase 2:** Because `flash_deal_products.discount` is `0` on all 8 rows, when `PricingService` evaluates `Flash Deal > Product > Category`, a `0`-discount flash deal entry should NOT suppress a Product or Category discount (only flash deal rows with `discount > 0` should count as an active flash deal discount).

### 5.3 Products with `products.discount > 0` (30 Products)
All 30 rows below have `discount = 10.00`, `discount_type = 'percent'`, `discount_start_date = null`, `discount_end_date = null`, and `wholesale_product = 0`. Under the new priority rule (`Flash Deal > Product > Category`), these 30 products will take their own 10% product discount instead of any category discount unless you approve resetting them.

| ID | Product Name | Category | Unit Price | Product Discount | In Flash Deal? |
|---:|---|---|---:|---:|:---:|
| 1 | Sony WH-1000XM5 Wireless Noise Canceling Headphones | #1 Electronics & Audio | 38,500.00 | 10% (no expiry) | Yes (#7) |
| 4 | Apple iPhone 16 Pro Max 256GB — Natural Titanium | #2 Smartphones & Tablets | 154,000.00 | 10% (no expiry) | Yes (#7) |
| 7 | Apple MacBook Air M3 13.6" 16GB / 512GB | #3 Computers & Laptops | 148,000.00 | 10% (no expiry) | Yes (#8) |
| 10 | Zara Structured Linen Blend Tailored Blazer | #4 Fashion & Apparel | 6,800.00 | 10% (no expiry) | No |
| 13 | Nike Air Zoom Pegasus 41 Running Shoes | #5 Footwear & Sneakers | 14,200.00 | 10% (no expiry) | No |
| 16 | Scandinavian Oak & Bouclé Accent Lounge Chair | #6 Home & Living | 26,500.00 | 10% (no expiry) | No |
| 19 | Philips Essential Digital Airfryer XXL 6.2L | #7 Kitchen & Appliances | 18,900.00 | 10% (no expiry) | No |
| 22 | Apple Watch Series 10 GPS 46mm Aluminum | #9 Watches & Accessories | 54,000.00 | 10% (no expiry) | No |
| 27 | Marshall Stanmore III Home Acoustic Speaker | #1 Electronics & Audio | 42,500.00 | 10% (no expiry) | No |
| 30 | Blue Yeti Pro Studio USB Condenser Microphone | #1 Electronics & Audio | 19,500.00 | 10% (no expiry) | No |
| 31 | Google Pixel 9 Pro XL 256GB Obsidian 5G | #2 Smartphones & Tablets | 128,000.00 | 10% (no expiry) | No |
| 34 | Apple iPhone 16 128GB Ultramarine 5G | #2 Smartphones & Tablets | 109,000.00 | 10% (no expiry) | No |
| 37 | Apple MacBook Pro 14" M4 Pro 24GB / 1TB | #3 Computers & Laptops | 245,000.00 | 10% (no expiry) | No |
| 40 | ASUS ROG Zephyrus G16 RTX 4080 Creator Laptop | #3 Computers & Laptops | 264,000.00 | 10% (no expiry) | No |
| 43 | Zara Merino Wool Crewneck Knit Sweater | #4 Fashion & Apparel | 4,800.00 | 10% (no expiry) | No |
| 46 | Tailored Pleated Charcoal Wool Trousers | #4 Fashion & Apparel | 5,400.00 | 10% (no expiry) | No |
| 49 | Nike Air Force 1 ’07 Triple White Leather | #5 Footwear & Sneakers | 12,900.00 | 10% (no expiry) | No |
| 52 | New Balance 990v6 Made in USA Grey Suede | #5 Footwear & Sneakers | 22,400.00 | 10% (no expiry) | No |
| 55 | Nike Vaporfly 3 Carbon Marathon Racers | #5 Footwear & Sneakers | 26,800.00 | 10% (no expiry) | No |
| 56 | Dyson Purifier Cool Formaldehyde Air Purifier | #6 Home & Living | 72,000.00 | 10% (no expiry) | No |
| 59 | Egyptian Cotton 600-Thread-Count Duvet Set | #6 Home & Living | 11,900.00 | 10% (no expiry) | No |
| 62 | Breville Barista Express Espresso Coffee Machine | #7 Kitchen & Appliances | 76,000.00 | 10% (no expiry) | No |
| 65 | Cast Iron Enameled Dutch Oven 5.5 Quart | #7 Kitchen & Appliances | 14,800.00 | 10% (no expiry) | No |
| 68 | Dyson Airwrap Multi-Styler Complete Long | #8 Beauty & Personal Care | 64,500.00 | 10% (no expiry) | No |
| 71 | Philips Sonicare DiamondClean Smart Toothbrush | #8 Beauty & Personal Care | 18,400.00 | 10% (no expiry) | No |
| 74 | Samsung Galaxy Watch Ultra 47mm Titanium | #9 Watches & Accessories | 68,000.00 | 10% (no expiry) | No |
| 77 | Full-Grain Italian Leather RFID Bifold Wallet | #9 Watches & Accessories | 3,900.00 | 10% (no expiry) | No |
| 80 | Nike Metcon 9 Cross-Training Gym Shoes | #10 Sports & Fitness | 15,400.00 | 10% (no expiry) | No |
| 83 | Insulated Stainless Steel Hydro Flask 1L | #10 Sports & Fitness | 3,200.00 | 10% (no expiry) | No |
| 86 | Cast Iron Powder-Coated Kettlebell 16kg | #10 Sports & Fitness | 5,800.00 | 10% (no expiry) | No |

---

## 6. Existing Odd Data Report (Left Untouched per Rules)
1. **24 retail products (`#1`–`#24`) with `wholesale_prices` rows (`72` rows total) while `wholesale_product = 0`**:
   - Each has 3 tiers (`qty 5..9999`) with legacy low currency prices (`99.90`–`999.00` vs BDT unit prices `3,900`–`154,000`). Left untouched; Phase 1/2 will ensure `wholesale_product = 0` items never display or apply `wholesale_prices`.
2. **3 leftover `TEST` products (`#89`, `#90`, `#91`) & 1 stale cart row (`carts.id = 95`)**:
   - `#89` `TEST Wholesale Bug A 72C97B` (`unit_price=10, stock=7, wholesale=1, variant=1`)
   - `#90` `TEST SALE A-SIMPLE` (`unit_price=10, stock=0, stock_tracking=1`) — referenced by `carts.id = 95` (`user_id = 8`)
   - `#91` `TEST SALE C-NOTRACK` (`unit_price=10, stock=0, stock_tracking=0`)
3. **`stock_movements` duplicate check (Correction 5)**:
   - **0** duplicate `(type, reference)` pairs found in `stock_movements` (18 rows total). Safe for adding a unique key in Phase 3.
4. **Homepage config snapshot**:
   - Active `homepage_select`: `metro`; `header_element`: `1`; `homepage_sections` rows: `15`.
