# Implementation Plan: Product Module Hardening, Discounts, Stock, Modules & Group Products (Step 2)

> [!IMPORTANT]
> **Awaiting Approval**: Per your instructions, no code or database changes have been made. Please review this plan and confirm the **Open Business-Rule Questions** in Section 8 before we begin implementation.
> Full investigation findings with file/line citations are in [product_module_audit.md](file:///C:/Users/SAT/.gemini/antigravity/brain/e8629122-a398-49ca-ac57-b7a61da95480/product_module_audit.md).

---

## Guiding Principles
1. **Reuse before adding**: Keep existing `products`, `product_stocks`, `wholesale_prices`, `categories`, `seller_categories`, `stock_movements`, `modules`, `group_products`, `group_product_slots`, `group_product_slot_items`, `carts`, and `order_details` tables and extend them safely.
2. **Zero data loss**: All migrations are purely additive (`ALTER TABLE ... ADD COLUMN/INDEX`, `CREATE TABLE IF NOT EXISTS`, guarded FK repair). Never drop or truncate existing business records.
3. **Single Source of Truth**: Introduce one canonical `PricingService` (pricing + discount priority + wholesale tiers + tax) and one canonical `StockService` (variant stock + reservations + movement ledger + alerts) used everywhere: Catalog, PDP, Quick Order, Cart, Checkout, POS, and Group Products.

---

## Section 1: Product Module End-to-End Hardening

### Objectives
Make create, edit, delete, duplicate, list, search, filter, variants, images, wholesale tiers, and pricing work cleanly and securely end-to-end across Admin, Seller, and Storefront.

### Database Migrations (Safe & Additive)
- `2026_12_31_100001_harden_product_and_category_columns.php`:
  - Widen `products.name` (`varchar(255)`), `products.unit` (`varchar(50)`), `categories.name` (`varchar(191)`) to match validation rules without truncating data.
  - Add composite indexes on `product_stocks(product_id, variant)` and `wholesale_prices(product_stock_id, min_qty, max_qty)`.
  - Allow `wholesale_prices.max_qty` to be `NULL` (meaning "and above" / open-ended top tier), preserving all existing numeric values.
  - Safe data hygiene (optional/confirmable): flag or clean the 24 retail products (#1–#24) that have `wholesale_prices` rows while `wholesale_product = 0` (see Question Q6).

### Backend Files to Change
- **Security & Validation**:
  - [UploadController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/UploadController.php): Remove `svg` from allowed upload MIME types (prevent Stored XSS); add optional `?check_usage=1` / in-use guard on delete so active product/category images aren't silently broken.
  - [V2/Seller/WholesaleProductController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V2/Seller/WholesaleProductController.php) & [routes/api_seller.php](file:///d:/xampp/htdocs/MyEcomerce/routes/api_seller.php): Enforce `user_id === auth()->id()` ownership check on edit/update/delete, change destroy route from `GET` to `DELETE`, and add missing `use App\Services\FrequentlyBoughtProductService;`.
  - [B2BController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/B2BController.php), [AdminExtendedController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php), [AdminOperationsController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php): Fix `customer_groups` queries to use `name_en`/`name_ar` (fixing 500 on `GET /api/v1/b2b/groups`).
- **Product CRUD & Variant Preservation**:
  - [Product.php](file:///d:/xampp/htdocs/MyEcomerce/app/Models/Product.php): Fix `videoLink()` mutator/accessor to safely handle both `array` and JSON `string` inputs without returning `null` or throwing PHP 8 `TypeError`. Add `groupProductSlotItems()` relationship.
  - [AdminCatalogController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminCatalogController.php) & [AdminExtendedController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php):
    - **Upsert variants instead of delete-and-recreate** on `updateProduct()` (match by `id` or `variant` key inside `DB::transaction()` with `lockForUpdate()`). Preserve `product_stocks.id`, preserve `stock_movements.product_stock_id`, log `'adjust_in'`/`'adjust_out'`/`'set'` movements when admin changes variant qty in edit form, and never wipe variants if `variants` key is omitted on partial `PUT`.
    - Support `wholesale_product`, `wholesale_prices` (per-variant AND default stock, allowing `max_qty = null` for open-ended top tiers), `purchase_price`, `stock_tracking`, and `digital`/`file_name`/`file_path` in both `showProduct()` and `updateProduct()` (and `storeProduct()`).
    - Fix `tax_exempt` assignment before `$product->save()`.
    - Validate `discount <= 100` when `discount_type === 'percent'`, `discount_end_date >= discount_start_date`, `exists:uploads,id` for media IDs, and DB-checked unique slug generation.
    - Fix `deleteProduct()` & `bulkProductAction('delete')` to cleanly delete/detach `wholesale_prices`, `product_categories`, `product_taxes`, `wishlists`, `carts`, `flash_deal_products`, `frequently_bought_products`, `product_vehicle_fitments`, and `group_product_slot_items` inside a transaction (while blocking or warning if referenced in active unshipped orders — order history stays intact via `order_details`).
    - Fix `duplicateProduct()` to also clone `wholesale_prices` and `product_translations`.
    - Expand `GET /admin/products` filters: search by `stocks.sku`, `oem_number`, `part_number`, `product_translations.name`; filter by `brand_id`, `digital`, `wholesale`, `stock_status` using real `low_stock_quantity` + `stock_tracking`; return global KPI counts in `meta.summary` (not page-only counts).
    - Fix `deleteCategory()`: instead of `category_id = null` (SQL 1048 crash), either require a `reassign_category_id` or reject deletion with HTTP 422 listing affected product count. Prevent category parent-descendant cycles in `updateCategory()`.
    - Enforce Spatie RBAC permissions on Admin product/category/brand/attribute endpoints (matching `AdminStockController`).
  - [SellerController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/SellerController.php) & [ExtendedPortalController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/ExtendedPortalController.php): Apply same variant upsert (no stock ID wiping), reset `approved=0` on seller edit when `product_approve_by_admin=1`, fix `duplicateSellerProduct` to clone categories/taxes/translations/wholesale tiers.
  - [CatalogController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/CatalogController.php): Apply `filter_products()` to `productDetail()` and `variantPrice()`; fix N+1 `Attribute::find()`; escape `LIKE` wildcards; match categories via both `category_id` and `product_categories` pivot; fix `discount_only` to verify active date windows; return `external_link`, `external_link_btn`, `pdf`, `video_link`, `frequently_bought`, `stock_visibility_state`, `stock_tracking`, and `refund_note`; gate `stocks[].wholesale_prices` on `wholesale_product && ModuleManager::isEnabled('wholesale')`.
  - [AdminCatalogToolsController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminCatalogToolsController.php): Neutralize CSV formula injection (`=`, `+`, `-`, `@`) on export; validate `multi_categories` existence on import; support `discount`, `wholesale_product`, `digital` columns.

### Frontend Files to Change
- [ProductEditorForm.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/components/forms/ProductEditorForm.tsx):
  - Fix "Specific Tax" dropdown using explicit `taxMode: "default" | "specific"` state instead of deriving from `tax > 0`.
  - Add **Wholesale Pricing & Tiers** section (toggle `wholesale_product` + per-tier `min_qty`, optional `max_qty` for "X+", `price`, with preset helper) so wholesale products can be both created AND edited in `/admin/products/[id]/edit` (and link `/admin/wholesale-product/[id]/edit` to it).
  - Fix edit hydration `useEffect` with a `hydratedIdRef` so background `meta` refetches never wipe unsaved edits; scope `localStorage` draft key by `scope` (`admin` vs `seller`).
  - Replace hardcoded `"BDT"` with `baseCurrencyCode()`/`baseCurrencySymbol()`; fix nested `<ToggleSwitch>` inside `<button>`; gate form sections via `isModuleEnabled()`.
- [VariantMatrix.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/components/forms/product-editor/VariantMatrix.tsx):
  - Preserve existing variant `id`, `price`, `sku`, `qty`, `image`, and `wholesale_prices` by normalized key matching; add a **per-variant image picker** column using `MediaLibraryModal`.
- [admin/wholesale-product/create/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(admin)/admin/wholesale-product/create/page.tsx): Allow open-ended `max_qty` (`null` when blank) instead of coercing to `min_qty`, or unify with `ProductEditorForm` (`initialWholesale={true}`).
- [admin/products/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(admin)/admin/products/page.tsx): Add `brand_id` & `digital` filters, use server `meta.summary` for KPI cards, align low-stock badge with `low_stock_quantity`, invalidate queries on bulk import.
- [ProductDetailClient.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(storefront)/product/[slug]/ProductDetailClient.tsx):
  - Switch gallery main image when selecting a variant with `stock.image`.
  - Read wholesale tiers from the **active selected variant's** `stocks[]` entry (not `stocks[0]`).
  - Show variant-specific pre-discount `old_price_formatted` from `variant-price` API; use `AbortController` to prevent out-of-order responses.
  - Respect `stock_visibility_state` (`quantity` / `text` / `hide`) and `stock_tracking=false` (remove `Math.max(1, 0)` cap).
  - Render `external_link`, `pdf`, `video_link`, `frequently_bought` strip, and replace hardcoded `"BDT"` / `"VAT Inclusive (KSA)"` / `"Express KSA Dispatch"` with dynamic currency & store settings.
- [CatalogExplorer.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/components/storefront/CatalogExplorer.tsx): Remove orphaned `GET /vehicles/makes` call; align `part_type` filter options with actual DB values (or hide when unused); fix wheel `useEffect` deps; dynamic currency price presets.
- [checkout/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(storefront)/checkout/page.tsx) & [SideCartDrawer.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/components/layout/SideCartDrawer.tsx):
  - Fix shipping estimation for saved addresses, respect `tax_included` and `shipping_tax`, render `active_carriers` & `pickup_points` selectors, enforce `guest_checkout_enabled` UI banner/login gate, replace hardcoded `formatSar()` (`৳`) with active currency formatter, show discounted total on `SideCartDrawer` checkout button.

### Edge Cases & Testing
- **Edge cases**: Product with 0 variants (simple), product with 20 variants edited to add/remove 1 attribute value (unchanged variants must keep their `id` & `stock_movements`), wholesale product edited in Admin (tiers intact), deleting a category with products (422 unless reassigned), uploading `.svg` (422 rejected), seller trying to edit another seller's wholesale product (403/404).
- **Tests**: PHPUnit feature tests (`tests/Feature/Api/V1/ProductCrudTest.php`, `CategoryDeleteTest.php`, `UploadSecurityTest.php`) + Vitest component tests for `ProductEditorForm` tax toggle & `VariantMatrix` preservation.

---

## Section 2: Module ON/OFF Contract & Non-Destructive Enforcement

### Objectives
Every toggle in `/admin/addons` must cleanly control menus, routes, APIs, cart, and storefront widgets **without deleting data or breaking existing orders/payments/refunds**.

### Complete Toggle Behavior Matrix (Product & Commerce Modules)

| Module Key | Admin/Seller/Customer Menus | Routes (FE) | APIs (BE) | Storefront & Cart | Existing Orders / In-Flight Data |
|---|---|---|---|---|---|
| **`products`** (parent) | Hides Products nav group, Quick-Create button, Seller Products | Blocks `/admin/products*`, `/seller/products*` | 403 `MODULE_DISABLED` on catalog write/search endpoints | Hides catalog browse & search; cart shows empty/paused banner | **Preserved**: Existing orders, invoices, & order details remain viewable/fulfillable in Admin & Customer order history. |
| **`catalog.categories`** | Hides Categories & Category Discounts tabs (leaves Brands/Attributes visible!) | Blocks `/admin/categories*` | 403 on `/admin/categories*`, `/categories/discounts`; runtime ignores category discounts | Hides category mega-menu & `/categories` | Products keep their `category_id` intact in DB; orders unaffected. |
| **`catalog.brands`** | Hides Brands sub-tab; hides Brand selector in `ProductEditorForm` | Blocks `/admin/brands` | 403 on `/admin/brands*` & `GET /brands` | Hides `/brands` nav/footer links & brand filter facet | Products keep `brand_id` intact; existing orders unaffected. |
| **`catalog.attributes`** | Hides Attributes & Colors sub-tab; hides Variant Matrix generator on new products | Blocks `/admin/attributes` | 403 on `/admin/attributes*`, `/admin/colors*` | Existing variant products still selectable in PDP/Cart (read-only) | Existing `product_stocks` variants & order lines stay intact. |
| **`catalog.bulk_tools`** | Hides Bulk Import & Bulk Export sub-tabs (leaves Meta Catalog visible!) | Blocks `/admin/products/bulk-{import,export}` | 403 on `/admin/products/bulk-{import,export}*` | No storefront impact | No impact. |
| **`products.stock`** | Hides Stock menu tab & stock-tracking switches | Blocks `/admin/products/stock*` | 403 on `/admin/products/stock*`; checkout skips stock blocking/deduction (treats all as untracked) | Hides stock quantity badges (shows generic "Available") | `product_stocks` & `stock_movements` history preserved; re-enabling resumes tracking from saved counts. |
| **`products.groups`** *(NEW)* | Hides Group Products & Group Categories tabs | Blocks `/admin/products/groups*` | 403 on `/admin/group-products*` & storefront `/group-products*` | Hides Bundles nav/sections; blocks adding new bundles to cart; **existing bundle cart items can still be removed** (or warned at checkout) | Existing orders containing `combo_id` still render bundle breakdown, invoices, and support cancel/restock/refunds. |
| **`catalog.reviews`** | Hides Reviews tab & Customer Reviews | Blocks `/admin/reviews`, `/customer/reviews` | 403 on `/admin/reviews*` & `/customer/reviews*` | Hides Reviews tab & rating stars on PDP/Cards | Existing reviews preserved in DB. |
| **`catalog.wishlist`** | Hides Wishlist report & Customer Wishlist | Blocks `/customer/wishlist` | 403 on `/customer/wishlist*` | Hides heart icons in Header, Cards, PDP | Saved wishlist rows preserved. |
| **`catalog.compare`** | Hides Compare nav item | Blocks `/compare` | 403 on `/compare*`, `/products/compare` | Hides Compare buttons in Header, Cards, PDP | No impact. |
| **`wholesale`** | Hides Wholesale Products menu, `Wholesale-enabled` sub-tab, & wholesale tier section in `ProductEditorForm` | Blocks `/admin/wholesale-product*` | 403 on `/b2b/*`; `filter_products()` immediately hides `wholesale_product=1` (`addons` cache cleared on toggle!) | Hides wholesale tier tables, wholesale badges, Quick Order, RFQ; cart strips/warns wholesale-only items if toggled mid-session | Existing wholesale orders & invoices remain fully readable/fulfillable; `wholesale_prices` rows preserved. |
| **`b2b_rfq` / `quick_order`** | Hides B2B Accounts/RFQ or Quick Order links | Blocks `/admin/ecomercenext/b2b`, `/rfq`, `/quick-order` | 403 on `/b2b/rfq`, `/b2b/quick-order/*` | Hides header/footer CTA links | Existing RFQs & B2B customer accounts preserved. |
| **`orders`** | Hides Orders nav & Quick Orders button | Blocks `/admin/orders` *(with option to keep read-only archive? See Q5)* | 403 on `POST /cart/items`, `PATCH /cart/items/*`, `POST /checkout/place-order` | Hides Add-to-Cart & Checkout buttons; `DELETE /cart/*` & `GET /customer/orders` stay open | **In-flight protection**: Payment callbacks, pending order tracking, and existing order history NEVER break. |
| **`orders.guest_checkout`** | N/A | N/A | `POST /checkout/place-order` returns 401 for guests | Checkout UI immediately prompts Login/Register instead of showing guest address form | Existing guest orders stay trackable. |
| **`refund_request`** | Hides Refunds tab in `/admin/addons` & new refund button in Customer portal | Blocks `/admin/addons?tab=refunds` only when no pending refunds, or shows pending-only | Blocks `POST /customer/refunds`; keeps `GET /customer/refunds` & `POST /admin/refunds/{id}/status` open so pending refunds finish | Hides "Request Refund" CTA | Pending refund requests complete safely. |
| **`coupons`** | Hides Coupons sub-tab & Seller Coupons | Blocks `/admin/marketing?tab=coupons`, `/seller/coupons` | 403 on coupon CRUD & `POST /cart/coupon` | Hides promo code input in Cart & SideCartDrawer; `DELETE /cart/coupon` stays open | Existing orders with `coupon_code` keep discount snapshot. |
| **`flash_deals`** | Hides Flash Deals tab & Flash Deal section in `ProductEditorForm` | Blocks `/admin/marketing?tab=flash-deals`, `/flash-deals`, `/todays-deal` | 403 on `/admin/flash-deals*`, `/flash-deals*`, `/todays-deal`; `PricingService` skips flash deal layer | Hides Flash Deals nav/footer/homepage band | Flash deal records preserved; existing orders keep price snapshot. |
| **`sellers`** | Hides Sellers menu & Seller registration | Blocks `/admin/sellers*`, `/sellers`, `/shop/*`, `/seller/*` | 403 on `/admin/sellers*`, `/shops*`, `/seller/*`; `filter_products()` checks `ModuleManager::isEnabled('sellers')` to hide seller products | Hides seller storefronts & "Sold by" links on PDP | Existing multi-vendor orders keep seller breakdown & payout history. |
| **`pos` / `product_queries` / `meta_catalog` / `club_point`** | Hides respective tabs, Barcode field (`pos`), Q&A tab (`product_queries`), Club Points field (`club_point`) | Blocks respective admin/seller/customer routes | 403 on respective APIs | Hides Q&A tab on PDP, etc. | All historical records preserved. |

### Files to Change
- [ModuleManager.php](file:///d:/xampp/htdocs/MyEcomerce/app/Services/ModuleManager.php):
  - Add `products.groups` (`parent_key: 'products'`, `dependencies: ['products']`, `settings_route: '/admin/products/groups'`).
  - Clear `Cache::forget('addons')` inside `clearCache()` / `toggle()`.
  - Fix `toggle(..., true)` to also consider/report `previous_activated` dependents (or restore children cleanly and surface dependent re-enable option in preview).
- [Helpers.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Helpers.php): Update `addon_is_activated()` to consult `ModuleManager::isEnabled()` first (with key alias mapping `pos_system` → `pos`), and update `filter_products()` to check `ModuleManager::isEnabled('wholesale')` and `ModuleManager::isEnabled('sellers')`.
- [routes/api_v1.php](file:///d:/xampp/htdocs/MyEcomerce/routes/api_v1.php): Attach missing `module:*` middleware to admin catalog/categories/brands/attributes/bulk-tools/reviews/sellers/group-products and storefront catalog/group-products endpoints (keeping in-flight order/refund/payment callbacks open).
- [module-nav-filter.ts](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/config/module-nav-filter.ts):
  - Add `products.stock` and `products.groups` to `MODULE_ROUTES`.
  - Fix `allowHub` bug so `/admin/addons` with `?tab=refunds|affiliate|club-points` still checks `MODULE_ROUTES` while bare `/admin/addons` stays accessible.
  - Filter 3rd-level `child.subs` in `filterAdminNavByModules()` and fall back `child.href` to the first visible sub-tab (so disabling `catalog.categories` doesn't hide `Brands` and `Attributes`!).
- [admin/layout.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(admin)/admin/layout.tsx), [SellerDashboardShell.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/components/layout/SellerDashboardShell.tsx), [CustomerDashboardShell.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/components/layout/CustomerDashboardShell.tsx):
  - Keep `AdminDashboardShell` chrome around disabled-module fallback; gate header quick-action buttons; add route guards to Seller & Customer shells; add missing `moduleKey`s to `customer-nav-registry.ts` & `seller-nav-registry.ts`.
- Storefront components (`StorefrontHeader.tsx`, `StorefrontFooter.tsx`, `ProductDetailClient.tsx`, `EcomerceNextProductCard.tsx`, `cart/page.tsx`, `SideCartDrawer.tsx`, `checkout/page.tsx`): Gate wishlist, compare, reviews, Q&A, coupons, flash deals, brands, wholesale, bundles, and sellers via `isModuleEnabled()`.

### Edge Cases & Testing
- Toggle `wholesale` OFF → verify `GET /products/search` immediately hides wholesale products (no 24h cache lag!), existing cart with a wholesale item displays a clear notice and blocks checkout for that item while allowing removal, and existing wholesale order detail page still loads cleanly.
- Toggle `catalog.categories` OFF → verify `Brands` and `Attributes` remain visible under `Products → Organize`.
- Toggle `products.stock` OFF → verify `/admin/products/stock` is hidden & guarded, and checkout succeeds for 0-stock items without mutating stock.
- Automated tests: `tests/Feature/Api/V1/ModuleEnforcementTest.php` + Vitest tests for `module-nav-filter.ts`.

---

## Section 3: Retail & Wholesale Category-Wise Discounts & Priority Engine

### Objectives
Replace the destructive `products.discount` bulk-overwrite model with a clean, **runtime-evaluated, non-destructive** discount engine supporting separate **Retail** and **Wholesale** category-wise discounts with deterministic priority rules.

### Database Migrations (Safe & Additive)
- `2026_12_31_100002_add_retail_wholesale_category_discounts.php`:
  - On `categories` (keep existing `discount`, `discount_start_date`, `discount_end_date` as retail fields for backward compatibility):
    - Add `discount_type` (`enum('percent','amount')`, default `'percent'`, after `discount`)
    - Add `wholesale_discount` (`double(20,2)`, default `0.00`)
    - Add `wholesale_discount_type` (`enum('percent','amount')`, default `'percent'`)
    - Add `wholesale_discount_start_date` (`int(11)`, nullable)
    - Add `wholesale_discount_end_date` (`int(11)`, nullable)
    - Add `apply_to_subcategories` (`tinyint(1)`, default `1`)
    - Add `apply_to_seller_products` (`tinyint(1)`, default `0`)
  - On `seller_categories`:
    - Add matching `discount_type`, `wholesale_discount`, `wholesale_discount_type`, `wholesale_discount_start_date`, `wholesale_discount_end_date`.
  - Add a `business_settings` key `discount_priority_mode` (default `'priority_cascade'`, optional `'best_for_customer'` — see Question Q1).

### Pricing & Discount Resolution Order (`App\Services\PricingService`)
Every surface (Catalog Cards, PDP, Variant Price, Quick Order, Cart, Checkout, POS, Group Products) will call `PricingService::resolveLinePrice($product, $stock, $qty, $user, $context)`:

1. **Determine Buyer & Channel Context**:
   - Is this a **Wholesale context**? True when `ModuleManager::isEnabled('wholesale')` AND `$product->wholesale_product == 1` (and optionally buyer is approved B2B or meets wholesale tier `min_qty` — see Question Q2).
   - **Base Unit Price**:
     - Start from `$stock->price` (fallback `$product->unit_price`).
     - If Wholesale context: look up matching `wholesale_prices` tier where `min_qty <= $qty && (max_qty IS NULL || max_qty >= $qty)`. If `$qty` exceeds the highest tier's finite `max_qty`, **fall back to the highest tier** (fixes ceiling jump-back bug!).
2. **Item-Level Promo / Category Discount Layer** *(Non-stacking — single winner by priority)*:
   Evaluate active candidates (verifying `start_date`/`end_date` properly, allowing open-ended `start_date` with `end_date = null` or `start_date = null` with `end_date`):
   - **Priority 1 — Active Flash Deal** (`flash_deals.status=1` within date window & `ModuleManager::isEnabled('flash_deals')`, reading `flash_deal_products.discount` + `discount_type` directly!).
   - **Priority 2 — Product-Level Discount** (`products.discount > 0` within active date window).
   - **Priority 3 — Category-Wise Discount** (`ModuleManager::isEnabled('catalog.categories')`):
     - Check all categories assigned to the product (`category_id` + `product_categories` pivot) and walk up ancestors when `apply_to_subcategories = 1` (nearest/deepest category wins; if multiple sibling categories have active discounts, highest discount wins).
     - For **Retail** items (`!isWholesale`): read `categories.discount` / `discount_type` / dates (or `seller_categories` if seller product and `apply_to_seller_products=1` / seller override).
     - For **Wholesale** items (`isWholesale`): read `categories.wholesale_discount` / `wholesale_discount_type` / dates (completely independent from retail category discount!).
   - Apply the winning discount (clamped: percent capped at `100%`, result clamped to `max(0, $price)`). Return `discount_source` (`'flash_deal' | 'product' | 'category_retail' | 'category_wholesale' | 'none'`) for transparent UI badges!
3. **B2B Customer Group Discount Layer**:
   - If authenticated user `isApprovedB2B()` and `customerGroup->discount_percent > 0`: apply according to configured rule (see Question Q1: stack after item discount vs best-of vs retail-only).
4. **Coupon Layer** (Cart / Checkout only):
   - Always **re-validate and recalculate** dynamically in `CartController::buildCartPayload()` and inside `CheckoutController::placeOrder()` transaction:
     - Check `ModuleManager::isEnabled('coupons')`, `coupon.status == 1`, active date window, `usage_limit` / `per_user_limit` (including guest email/phone check), `min_buy` against live subtotal, `product_base` eligible product IDs, and seller scoping (`coupon.user_id`).
     - Allocate coupon discount **pro-rata by eligible line value** across seller orders (never equal-split by row count!), capped at eligible subtotal.
5. **Tax Layer (`TaxCalculator`)**:
   - Fix `TaxCalculator::unitTax()` mixed inclusive-percent + flat-tax bug (track `inclusive_tax_amount` and `exclusive_tax_amount` separately instead of flipping `$lineIncluded`).

### Files to Change
- **New**: `app/Services/PricingService.php` (centralized engine) + `app/Services/CouponService.php` (live validation & pro-rata allocation).
- **Updated Backend**:
  - [ProductService.php](file:///d:/xampp/htdocs/MyEcomerce/app/Services/ProductService.php) & [AdminCatalogToolsController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminCatalogToolsController.php): Save retail & wholesale category discount rules on `categories`/`seller_categories` **without overwriting `products.discount`**; validate `end_date >= start_date`; support single-sided dates; support clearing/reverting seller category discounts cleanly.
  - [AdminExtendedController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminExtendedController.php): Flash Deal CRUD writes cleanly to `flash_deal_products` without clobbering `products.discount`.
  - [ProductCardResource.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Resources/Api/V1/ProductCardResource.php), [CatalogController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/CatalogController.php), [B2BController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/B2BController.php), [CartController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/CartController.php), [CheckoutController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/CheckoutController.php), [TaxCalculator.php](file:///d:/xampp/htdocs/MyEcomerce/app/Services/TaxCalculator.php), [ExtendedPortalController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/ExtendedPortalController.php) (POS): Route all pricing through `PricingService` & `CouponService`.
- **Updated Frontend**:
  - [admin/categories/discounts/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(admin)/admin/categories/discounts/page.tsx): Upgrade UI with side-by-side **Retail Discount** and **Wholesale Discount** controls (`%` or flat amount, start/end dates, apply-to-subcategories, apply-to-seller-products, clear/reset button, and priority legend).
  - [ProductDetailClient.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(storefront)/product/[slug]/ProductDetailClient.tsx), [cart/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(storefront)/cart/page.tsx): Display discount source badge (Flash Deal / Category Retail / Category Wholesale / B2B Group).

### Edge Cases & Testing
- Category has 10% retail discount and 5% wholesale discount; a child category has 15% retail discount; product A (retail) has 0% product discount → gets 15% child category discount; product B (retail) is in an active 25% Flash Deal → gets 25% Flash Deal (not stacked with 15%); product C (wholesale) gets wholesale tier price + 5% wholesale category discount (not 15% retail discount).
- Coupon exploit test: add qty 10 → apply 20% coupon → update qty to 1 → verify coupon auto-recalculates (or removes if below `min_buy`) and checkout never produces a `$0` exploit.
- Tests: `tests/Feature/Api/V1/PricingAndDiscountPriorityTest.php`, `CouponValidationTest.php`.

---

## Section 4: Detailed & Reliable Stock Management

### Objectives
Guarantee accurate per-variant stock, coherent audit history, manual adjustments with mandatory reasons, actionable low-stock alerts, time-bound stock reservations on online checkout, safe restoration on cancel/return, and **zero overselling under concurrency**.

### Database Migrations (Safe & Additive)
- `2026_12_31_100003_upgrade_stock_management_and_reservations.php`:
  - **`product_stocks`**: Add `reserved_qty` (`int(11)`, default `0`, after `qty`) and `low_stock_threshold` (`int(11)`, nullable, after `reserved_qty` — overrides `products.low_stock_quantity` per variant when set). Available sellable stock = `qty - reserved_qty`.
  - **`stock_movements`**: Add `variant_name` (`varchar(255)`, nullable, after `product_stock_id`), `unit_snapshot_scope` (`varchar(16)`, default `'variant'`), index on `(type, reference)`, index on `created_at`.
  - **`stock_reservations`** *(new table)*: `id`, `product_id`, `product_stock_id`, `order_id` (nullable, indexed), `order_detail_id` (nullable), `user_id` (nullable), `temp_user_id` (nullable), `quantity` (`int`), `status` (`enum('active','committed','released','expired')`, default `'active'`, indexed), `expires_at` (`timestamp`, indexed), `timestamps`.
  - **`refund_requests`** *(safe `CREATE TABLE IF NOT EXISTS`)*: Since live `myecomerce_db` is missing `refund_requests` while `RefundRequest` model & admin/customer APIs query it, create `refund_requests` matching `app/Models/RefundRequest.php` plus `restock_items` (`tinyint(1)` default `1`), `restocked_at` (`timestamp` nullable), `refund_method` (`varchar(30)` default `'wallet'`).

### Architecture & Flows
1. **Variant-Level Stock & Coherent Ledger (`App\Services\StockService` + `App\Models\StockMovement`)**:
   - Create `app/Models/StockMovement.php`.
   - Deprecate/remove product-only `StockService::apply()` (always operate on `product_stocks` row, creating default `variant=''` stock row if a legacy product lacks one).
   - **Standardize `stock_movements`**: `stock_before` and `stock_after` ALWAYS represent the **specific `product_stock_id` variant's `qty`** (never mixing product-total and variant counts). Always record `variant_name`, `actor_id`, `actor_name`, `reason`, `reference`, and `source` (`admin | order | pos | return | reservation | system`).
   - Manual adjustment (`POST /admin/products/stock/{id}/adjust`): Require non-empty `reason` (dropdown preset + custom note), enforce optimistic concurrency `expected_qty` on BOTH `mode=adjust` and `mode=set`, reject `quantity=0` on `adjust`, add bulk CSV/batch adjustment endpoint (`POST /admin/products/stock/bulk-adjust`).
2. **No Overselling (Concurrency & Locking Protocol)**:
   - Inside `CheckoutController::placeOrder()` `DB::transaction()`:
     1. Re-fetch user/guest `carts` rows with `lockForUpdate()` **inside** the transaction (eliminates duplicate double-click orders!). If empty → return `409 Conflict` / `422 Cart is empty`.
     2. Aggregate total requested quantity per `(product_id, product_stock_id)` across all cart rows (including Group Product slots that pick the same SKU!).
     3. Sort unique `product_id`s ascending and lock `products` (`lockForUpdate()`), then sort unique `product_stock_id`s ascending and lock `product_stocks` (`lockForUpdate()`) — **eliminates both overselling races and InnoDB deadlocks**.
     4. For tracked products (`ModuleManager::isEnabled('products.stock') && $product->stock_tracking && !$product->digital`): verify `($stock->qty - $stock->reserved_qty) >= $totalRequestedQty`. If insufficient, rollback and return structured `422` listing exact available qty per SKU.
     5. For untracked products (`!$product->stock_tracking || $product->digital || !ModuleManager::isEnabled('products.stock')`): **allow purchase at `qty=0` and do NOT decrement or log stock movements** (and `OrderStockService` will NOT restock them on cancel — eliminates phantom stock bug!).
3. **Reservation vs Immediate Commit on Order**:
   - **COD / Wallet / Offline / POS (instant order confirmation)**: Commit stock deduction immediately inside the checkout transaction (`product_stocks.qty -= qty`, sync `products.current_stock`, log `type='sale'`).
   - **Online Payment Gateways (SSLCommerz / bKash / Nagad / Stripe / PayPal)**:
     - At checkout, create `stock_reservations` (`status='active'`, `expires_at = now()->addMinutes($holdMinutes)`, default 30 mins) and increment `product_stocks.reserved_qty += qty` (log `type='reserve'`). Do **not** delete cart until payment succeeds (or snapshot & clear cleanly — see Question Q3).
     - On **successful gateway callback** (`PaymentGatewayService::markCombinedOrderPaid()` inside `DB::transaction()` + `lockForUpdate()` on `orders` & `product_stocks`):
       - If reservation is `active`: mark `committed`, decrement `reserved_qty`, decrement `qty`, sync `current_stock`, log `type='sale'`, mark order `paid`, fire commissions/club points/notifications.
       - **Late-payment guard**: If reservation already `expired` / order was `cancelled`, re-check available stock: if available, re-deduct & confirm; if out of stock, flag order `payment_status='paid_out_of_stock'` + alert admin for manual refund/fulfillment (never silently create a zombie order!).
     - On **failed/cancelled gateway callback**: Immediately release reservation (`status='released'`, `reserved_qty -= qty`, log `type='release'`), mark order `cancelled` / `payment_status='failed'`.
     - **Scheduled Expiry (`orders:release-expired-reservations` every 2 minutes + `orders:cancel-unpaid`)**: Atomically release expired reservations (`status='expired'`, `reserved_qty -= qty`, log `type='release'`) and cancel stale unpaid orders inside locked transactions + release `CouponUsage`.
4. **Restore on Cancel & Return/Refund**:
   - **Order State Machine**: Enforce valid transitions in a shared `OrderLifecycleService` (used by Admin, Seller, Customer cancel, and Auto-Cancel). Block invalid transitions (`delivered -> cancelled`, `cancelled -> confirmed/delivered` without explicit admin override + stock re-deduction).
   - **Cancel Restock**: Transactional, locked, idempotent via unique `(type='restock', reference='order_detail:{id}')`, skips untracked/digital products, releases `CouponUsage`, refunds wallet if paid via wallet, and handles `DELETE /admin/orders/{id}` by restocking unfulfilled tracked items before delete (or forbidding delete of active orders).
   - **Return/Refund Restock**: Upgrade `storeCustomerRefund()` (validate `paid` + `delivered`, `refundable`, within `refund_days`, no duplicate active request, accurate net-paid refund calculation excluding double-tax) and `AdminExtendedController::updateRefundStatus()` (transactional: optional `restock=true` flag writes `'return'` stock movement & increments variant stock, credits customer wallet, adjusts `shops.admin_to_pay`, updates `order_details.delivery_status='returned'`).
5. **Low-Stock Thresholds & Alerts**:
   - Single helper `StockService::effectiveThreshold($product, $stock)` = `$stock->low_stock_threshold ?? ($product->low_stock_quantity > 0 ? $product->low_stock_quantity : get_setting('default_low_stock_threshold', 5))`.
   - Use this exact threshold in `AdminStockController`, `AdminDashboardController`, `AdminReportController`, `AdminCatalogController`, and `SellerController`.
   - **Automated Low-Stock Alerts**: Whenever `StockService` causes a tracked variant's available stock (`qty - reserved_qty`) to cross from `> threshold` to `<= threshold` (or `== 0`), dispatch a `LowStockDetected` notification (DB notification visible in Admin/Seller header bell + optional email to admin/seller, deduplicated per variant until restocked above threshold).

### Files to Change
- **New**: `app/Models/StockMovement.php`, `app/Models/StockReservation.php`, `app/Services/OrderLifecycleService.php`, `app/Notifications/LowStockNotification.php`, `app/Console/Commands/ReleaseExpiredStockReservations.php`.
- **Updated Backend**: `app/Services/StockService.php`, `app/Services/OrderStockService.php`, `app/Services/PaymentGatewayService.php`, `app/Console/Commands/CancelUnpaidOrders.php`, `app/Console/Kernel.php`, `app/Http/Controllers/Api/V1/Admin/AdminStockController.php`, `AdminDashboardController.php`, `AdminReportController.php`, `AdminOperationsController.php`, `AdminExtendedController.php`, `CartController.php`, `CheckoutController.php`, `PaymentCallbackController.php`, `CustomerController.php`, `SellerController.php`, `ExtendedPortalController.php`, `AuthController.php`.
- **Updated Frontend**:
  - [admin/products/stock/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(admin)/admin/products/stock/page.tsx): Show **On Hand (`qty`)**, **Reserved (`reserved_qty`)**, **Available (`qty - reserved_qty`)**, per-variant threshold edit, SKU/OEM search, direct Edit link, mandatory reason selector on Adjust, variant name badge in History tab, filter by movement type (`sale`, `reserve`, `release`, `restock`, `return`, `adjust_in`, `adjust_out`, `set`), and a "Low Stock Alerts" quick filter banner.
  - [admin/addons/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(admin)/admin/addons/page.tsx): Add restock checkbox & custom reject reason input to Refunds tab.

### Edge Cases & Testing
- Concurrent checkout test: 2 simultaneous orders for qty 3 when only 5 are available → exactly 1 succeeds, 1 receives HTTP 422, final `qty = 2`, never negative.
- Online payment reservation test: place SSLCommerz/Stripe order → `qty` unchanged, `reserved_qty += 2`, available drops by 2 → simulate failed callback → `reserved_qty` returns to 0 → simulate expired reservation + late webhook → handled safely without zombie oversell.
- Untracked product test: `stock_tracking = 0, qty = 0` → add to cart succeeds → checkout succeeds → cancel order → `qty` stays `0` (no phantom stock).
- Refund approval test: approve refund with `restock=true` → `product_stocks.qty` increments, `stock_movements` records `type='return'`, customer wallet credited.
- Tests: `tests/Feature/Api/V1/StockConcurrencyAndReservationTest.php`, `OrderLifecycleAndRefundTest.php`.

---

## Section 5: Slot-Based Group Products (Bundles)

### Objectives
Build complete end-to-end **Slot-Based Group Products** on top of the existing `group_products`, `group_product_slots`, `group_product_slot_items`, `carts`, and `order_details` schema — where each slot defines its own allowed products and quantity rules (`min_qty`, `max_qty`, `is_required`, `is_free`, discount), with full Admin CRUD, Storefront bundle configurator, Cart/Checkout integration, and per-item stock deduction.

### Database Migrations (Safe & Additive)
- `2026_12_31_100004_upgrade_group_products_schema.php`:
  - **`group_products`**:
    - Add `pricing_mode` (`enum('sum_slots','fixed_bundle_price')`, default `'sum_slots'`, after `bundle_price`) — supports both dynamic sum-of-selected-items (with slot/group discounts & free slots) AND fixed bundle price!
    - Add `wholesale_enabled` (`tinyint(1)`, default `0`) and `photos` (`varchar(2000)`, nullable, after `thumbnail_img`) for gallery images.
    - Add `sku` (`varchar(120)`, nullable, indexed) and `featured` (`tinyint(1)`, default `0`).
  - **`group_product_slots`**:
    - Add `description` (`varchar(500)`, nullable, after `name`).
    - Add `min_quantity` (`int(11)`, default `1`, after `is_free`) — minimum total units customer must pick in this slot (`0` if optional).
    - Add `max_quantity` (`int(11)`, default `1`, after `min_quantity`) — maximum total units allowed in this slot.
    - Add `is_required` (`tinyint(1)`, default `1`, after `max_quantity`).
    - Add `allow_multiple_products` (`tinyint(1)`, default `0`, after `is_required`) — whether customer can mix multiple allowed products to satisfy `min_quantity..max_quantity` (e.g., "Pick any 3 snacks from Slot 1"), or pick 1 product with qty `min..max`.
  - **`group_product_slot_items`**:
    - Add `default_variant` (`varchar(255)`, nullable, after `product_id`) and `min_qty` / `max_qty` (`int(11)`, nullable) for optional per-item caps inside a slot.
  - **`group_product_categories` (FK Repair)**:
    - Safely drop the mismatched `group_product_categories_category_id_foreign` (which pointed to `categories.id` instead of `group_product_categories_standalone.id`), align `category_id` to `BIGINT UNSIGNED` (table has 0 rows), and add FK → `group_product_categories_standalone.id` `ON DELETE CASCADE`. (Or link directly to regular `categories` if preferred — see Question Q4!)
  - **`order_details`**:
    - Widen `group_product_slot_combination_hash` from `varchar(32)` to `varchar(64)` and add index `order_details_combo_hash_index(combo_id, group_product_slot_combination_hash)` so it matches `carts`.
    - Add `combo_name` (`varchar(191)`, nullable) and `combo_slot_name` (`varchar(191)`, nullable) snapshots so order history stays readable even if a bundle or slot is later renamed/edited.
    - Change `carts.group_product_slot_id` FK from `ON DELETE CASCADE` to `ON DELETE SET NULL` (or preserve slot IDs via upsert on edit so active carts are NEVER silently destroyed!).

### Pricing & Discount Rules for Group Products (`App\Services\GroupProductPricingService`)
For a given bundle selection `{ bundle_quantity, slots: [{ slot_id, selections: [{ product_id, variant, qty }] }] }`:
1. **Validate Slot Rules**:
   - Every slot with `is_required = true` must have `sum(selections.qty) >= slot.min_quantity` and `<= slot.max_quantity`.
   - Every optional slot (`is_required = false`) must have `sum == 0` OR `min_quantity <= sum <= max_quantity`.
   - Every selected `product_id` must exist in `group_product_slot_items` for that `slot_id`, be published & approved, and have a valid variant if `variant_product = 1`.
   - If `!allow_multiple_products`, at most 1 distinct `(product_id, variant)` per slot.
2. **Price Each Selected Slot Line**:
   - **If `$slot->is_free`**: line unit price = `0.00` (fixes legacy bug where free slots were charged full price!).
   - **If `pricing_mode === 'sum_slots'`**:
     - Base price = `$stock->price` (or wholesale tier if `groupProduct.wholesale_enabled` & wholesale context; do NOT double-apply standalone product discount unless configured — see Question Q4).
     - Apply slot discount (`flat` or `percent`, capped at 100%, clamped `>= 0`).
     - If `group_products.has_discount = 1`: apply group-level discount (`percentage` or `fixed`, allocated proportionally across paid slot lines).
   - **If `pricing_mode === 'fixed_bundle_price'`**:
     - Total paid bundle price = `group_products.bundle_price` (minus group-level discount if enabled), distributed proportionally across paid slot lines by their retail value weights (so per-line tax, seller split, and refunds remain mathematically exact!).
3. **Tax**: Run each line's final discounted bundle unit price ONCE through `TaxCalculator::unitTax()` (eliminating legacy double-taxation; free slots have `0.00` tax).
4. **Savings Display**: Return `original_total` (sum of standalone prices), `bundle_total`, `total_savings`, and `savings_percent`.

### Cart, Checkout & Stock Deduction for Group Products
- **Cart Hash**: Compute deterministic SHA-256 (`64` chars) over sorted `[{slot_id, product_id, variant, qty}]`.
- **Cart Operations** (`Api/V1/CartController`):
  - `POST /api/v1/cart/group-products` (new): Validate slots + aggregate stock across all selected items + existing cart items → insert all slot rows atomically inside `DB::transaction()`.
  - `POST /api/v1/cart/items` (standalone): Always filter `whereNull('group_product_id')` so standalone items NEVER collide with bundle rows.
  - `PATCH /api/v1/cart/bundles/{hash}` (new): Scale `bundle_quantity` uniformly across all rows sharing `(owner, group_product_id, hash)`, validating aggregate stock for every SKU.
  - `DELETE /api/v1/cart/bundles/{hash}` (new) & `DELETE /api/v1/cart/items/{id}`: Removing any bundle row removes the entire bundle atomically.
  - `GET /api/v1/cart`: Return both `items` (standalone) and `bundles` (grouped by `group_product_id + hash` with slot breakdown, thumbnails, per-slot qty, savings, and bundle qty stepper).
  - `AuthController::mergeGuestCart()`: Merge bundle rows by `(group_product_id, group_product_slot_combination_hash)` separately from standalone rows.
- **Checkout & Stock Deduction** (`Api/V1/CheckoutController`):
  - Recognize `group_product_id != null` rows and re-validate & re-price them via `GroupProductPricingService` inside the checkout transaction (never trusting client/stale cart prices).
  - Aggregate stock across **all** selected bundle items + standalone cart items before locking & deducting/reserving per `(product_id, product_stock_id)` (prevents duplicate-SKU over-allocation when the same product is chosen in Slot 1 and Slot 2!).
  - Persist `combo_id`, `group_product_slot_id`, `group_product_slot_combination_hash`, `combo_name`, `combo_slot_name` on `order_details`.
  - Log `stock_movements` per selected item with `reason = "Bundle order placed ({combo_name} / {slot_name})"`.
  - On order cancellation: `OrderStockService` restores each selected item's variant stock atomically.

### Backend Files to Create / Change
- **New**:
  - `app/Services/GroupProductService.php` (CRUD with non-destructive slot upsert, slug uniqueness, category sync)
  - `app/Services/GroupProductPricingService.php` (slot validation, price/discount/tax computation, savings summary)
  - `app/Http/Controllers/Api/V1/Admin/AdminGroupProductController.php` (`GET/POST/PUT/DELETE /admin/group-products`, `PATCH /flags`, `POST /duplicate`, plus `/admin/group-product-categories*`)
  - `app/Http/Controllers/Api/V1/GroupProductController.php` (Storefront: `GET /group-products`, `GET /group-products/{slug}`, `POST /group-products/{slug}/calculate-price`, `GET /group-product-categories`)
- **Updated**:
  - Models: [GroupProduct.php](file:///d:/xampp/htdocs/MyEcomerce/app/Models/GroupProduct.php), [GroupProductSlot.php](file:///d:/xampp/htdocs/MyEcomerce/app/Models/GroupProductSlot.php), [GroupProductSlotItem.php](file:///d:/xampp/htdocs/MyEcomerce/app/Models/GroupProductSlotItem.php), [OrderDetail.php](file:///d:/xampp/htdocs/MyEcomerce/app/Models/OrderDetail.php) (add `groupProductSlot()` relationship).
  - [routes/api_v1.php](file:///d:/xampp/htdocs/MyEcomerce/routes/api_v1.php): Mount Admin & Storefront Group Product routes under `module:products.groups`.
  - [CartController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/CartController.php), [CheckoutController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/CheckoutController.php), [AuthController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/AuthController.php), [HomepageController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/HomepageController.php), [CustomerController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/CustomerController.php), [AdminOperationsController.php](file:///d:/xampp/htdocs/MyEcomerce/app/Http/Controllers/Api/V1/Admin/AdminOperationsController.php) (expose grouped bundle display on order detail).

### Frontend Files to Create / Change
- **Admin Pages & Components (New)**:
  - `frontend/src/app/(admin)/admin/products/groups/page.tsx` — Group Products list (search, status/deal-type filters, published/active toggle, slot count summary, duplicate, delete).
  - `frontend/src/app/(admin)/admin/products/groups/create/page.tsx` & `[id]/edit/page.tsx` → `frontend/src/components/forms/GroupProductEditorForm.tsx`:
    - General info (name, slug, description, thumbnail + gallery via `MediaUploaderField`, category selector, published/active/featured, refundable + note).
    - Pricing mode (`Sum of Slots` vs `Fixed Bundle Price`), optional bundle-level discount (`%` or fixed), deal preset shortcuts (`Buy 3 Get 1 Free`, `Custom`, etc.).
    - **Interactive Slot Builder**: Drag/reorder slots, name, description, `Required` / `Optional`, `Free Slot` toggle, `Min Qty` / `Max Qty`, `Allow Multiple Products`, per-slot discount (`none` / `flat` / `percent`), and searchable **Allowed Products Picker** (showing live price & stock of each candidate product).
    - Live **Bundle Pricing Preview** panel.
- **Admin Nav**: Add `Group Products` tab under `Products` in [admin-nav-registry.ts](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/config/admin-nav-registry.ts) & [module-nav-filter.ts](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/config/module-nav-filter.ts) (gated by `products.groups`).
- **Storefront Pages & Components (New)**:
  - `frontend/src/app/(storefront)/bundles/page.tsx` — Bundle catalog listing with savings badges & category filter.
  - `frontend/src/app/(storefront)/bundles/[slug]/page.tsx` + `BundleConfiguratorClient.tsx`:
    - Visual step/slot cards showing each slot's rules (e.g., *"Required · Pick 2 items · 15% off"* or *"Free Bonus · Pick 1"*).
    - Allowed product cards per slot with variant selector, stock availability indicator, and per-item qty stepper (respecting `min_quantity..max_quantity`).
    - Sticky live summary bar calling `POST /group-products/{slug}/calculate-price` (original value, bundle total, total savings, bundle qty, `Add Bundle to Cart` CTA).
- **Updated Storefront Cart/Checkout/Order Detail**:
  - [useCartStore.ts](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/stores/useCartStore.ts), [cart/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(storefront)/cart/page.tsx), [SideCartDrawer.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/components/layout/SideCartDrawer.tsx), [checkout/page.tsx](file:///d:/xampp/htdocs/MyEcomerce/frontend/src/app/(storefront)/checkout/page.tsx): Render bundles as cohesive collapsible cards showing all chosen slot items, bundle qty stepper, and atomic remove button.

### Edge Cases & Testing
- Selecting the same product in 2 slots when stock is `3` and ordering `bundle_quantity = 2` (total needed `4 > 3`) → rejected with clear per-SKU stock message.
- Editing a group product in Admin while a customer has it in cart → existing slot IDs preserved, cart NOT wiped.
- Multi-seller bundle: if slots contain products from different sellers, decide whether admin restricts slots to same-seller/in-house or allows splitting across seller orders (see Question Q4).
- Free slot with product tax → line price `0.00` and line tax `0.00`.
- Tests: `tests/Feature/Api/V1/GroupProductCrudAndCheckoutTest.php` + Vitest tests for `BundleConfiguratorClient`.

---

## Section 6: Demo Data (Wholesale & Group Products with Generated Images)

### Image Generation Capability
- **Confirmed available**: We have the built-in `image-generator` subagent (powered by **Nano Banana**), which generates high-resolution PNG/WebP product photography directly into our workspace.
- We will generate clean, cohesive studio product images (matching the existing curated multi-vendor marketplace theme — Electronics, Audio, Fashion, Home & Living) saved under `public/uploads/all/demo/` and registered in the `uploads` table so they work seamlessly with `uploaded_asset()`, `MediaLibraryModal`, and Next.js rendering.

### Planned Idempotent Demo Seeder (`database/seeders/WholesaleAndGroupDemoSeeder.php`)
- **Non-destructive**: Uses `updateOrCreate` by unique `slug` — never truncates or alters existing products/orders.
- **Sample Wholesale Products (6 products across 3 categories)** — with multi-variant options, realistic MOQ, and 3–4 tiered `wholesale_prices` (including open-ended top tier `max_qty = null`), plus generated studio photography:
  1. *ProStudio USB-C GaN 100W Charger (Bulk Pack)* — Electronics (variants: White / Matte Black; tiers: 10–49, 50–199, 200+)
  2. *AcousticPro Wireless ANC Headset (B2B Carton)* — Audio (variants: Obsidian / Silver; tiers: 5–19, 20–99, 100+)
  3. *AeroKnit Cotton Crewneck T-Shirt (Wholesale Pack)* — Fashion (variants: Black-M, Black-L, Navy-M, Navy-L; tiers: 20–49, 50–149, 150+)
  4. *Nordic Thermal Insulated Tumbler 600ml (Corporate Bulk)* — Home & Living (variants: Sage / Charcoal / Cream; tiers: 25–99, 100–499, 500+)
  5. *SmartLED Desk Lamp with Wireless Charging (Reseller Lot)* — Home & Living (tiers: 10–29, 30–99, 100+)
  6. *UltraSpeed NVMe 1TB External SSD (Distributor Pack)* — Electronics (tiers: 5–14, 15–49, 50+)
- **Sample Group Products / Slot-Based Bundles (4 bundles)** — showcasing every slot rule & pricing mode, with generated hero bundle imagery:
  1. **Creator Desk Pro Bundle** (`sum_slots`, 3 slots):
     - Slot 1 (*Core Audio*, required, min 1 / max 1, 10% off) — choice of 3 headphones/earbuds
     - Slot 2 (*Power & Storage*, required, min 1 / max 2, allow multiple, 15% off) — choice of chargers/SSDs
     - Slot 3 (*Free Bonus Accessory*, required, min 1 / max 1, **is_free = true**) — choice of 2 accessories
  2. **Smart Home Coffee & Living Kit** (`fixed_bundle_price`, 3 slots: Main Appliance [req 1], Drinkware [req 2, mixable], Optional Ambient Light [optional 0..1]).
  3. **Buy 3 Get 1 Free Essentials Pack** (`buy_3_get_1_free`, 2 slots: Paid Picks [req 3, allow multiple], Free Gift [req 1, `is_free = true`]).
  4. **B2B Office Starter Kit** (`wholesale_enabled = true`, `sum_slots` with 12% bundle discount, 3 slots for corporate/bulk buyers).
- **Sample Category Discounts**: Set 1–2 example categories with distinct Retail % and Wholesale % discounts (e.g., Electronics: Retail 8%, Wholesale 4%) so the discount priority UI & storefront badges can be verified immediately.

---

## Section 7: Phased Execution Order

| Phase | Scope | Key Deliverables | Verification Gate |
|---|---|---|---|
| **Phase 1** | **DB Migrations & Security Fixes** | Safe additive migrations (`100001`–`100004`), fix SVG XSS, V2 seller IDOR, `b2b/groups` 500, `deleteCategory` 500, `videoLink()` mutator, `tax_exempt` save, `refund_requests` table. | `php artisan migrate`, PHPUnit security & schema tests green. |
| **Phase 2** | **Unified Pricing & Retail/Wholesale Discount Engine** | `PricingService`, `CouponService`, `TaxCalculator` mixed-tax fix, non-destructive Retail & Wholesale category discounts (BE + FE), Flash Deal runtime integration, Cart/Checkout/PDP/Quick-Order/POS alignment. | PHPUnit `PricingAndDiscountPriorityTest` & `CouponValidationTest` green; manual check on `/admin/categories/discounts`. |
| **Phase 3** | **Stock Management, Reservations, Alerts & Order Lifecycle** | `StockMovement` & `StockReservation` models, `StockService` variant ledger, checkout `lockForUpdate()` anti-oversell + gateway hold/release + late-payment guard, `OrderLifecycleService`, low-stock notifications, real refund/restock workflow, upgraded `/admin/products/stock` UI. | PHPUnit `StockConcurrencyAndReservationTest` & `OrderLifecycleAndRefundTest` green. |
| **Phase 4** | **Product Module End-to-End Polish** | Variant upsert on edit, wholesale edit support in `ProductEditorForm`, per-variant image picker in `VariantMatrix`, specific tax fix, PDP variant image/tier/price fixes, Checkout UI shipping/guest/currency fixes, search/filter/export hardening. | End-to-end Admin Product CRUD + Storefront PDP→Cart→Checkout flow verified; Vitest & Next.js build green. |
| **Phase 5** | **Module ON/OFF Enforcement** | Register `products.groups`, clear `addons` cache on toggle, attach missing `module:` middleware, fix `module-nav-filter.ts` (3rd-level subs, `products.stock`, `/admin/addons?tab=*`), add Seller/Customer route guards & Storefront UI checks. | PHPUnit `ModuleEnforcementTest` + toggle-off smoke test verifying zero crashes and intact order history. |
| **Phase 6** | **Slot-Based Group Products (BE + FE)** | `GroupProductService`, `GroupProductPricingService`, Admin & Storefront API v1 controllers, Cart/Checkout/Merge/Order integration, Admin Group Product CRUD + Slot Builder UI, Storefront `/bundles` & `/bundles/[slug]` configurator. | PHPUnit `GroupProductCrudAndCheckoutTest` + full browser walkthrough (create bundle → configure slots → cart → checkout → verify per-item stock deduction & cancel restock). |
| **Phase 7** | **Demo Images & Seeding + Final QA** | Generate studio images via Nano Banana (`image-generator`), run idempotent `WholesaleAndGroupDemoSeeder`, verify `npm run build` + full PHPUnit + Vitest + live browser smoke test. | All automated tests + production build pass; live demo verified at `http://localhost:3000`. |

---

## Section 8: Open Business-Rule Questions (Please Confirm Before Coding)

1. **Q1 — Discount Priority & Stacking Rules**:
   - Between **Flash Deal**, **Product Discount**, and **Category Discount** (retail or wholesale), we propose **non-stacking priority order**: `Flash Deal > Product Discount > Category Discount` (or should it be *"whichever gives the customer the highest single discount"*?).
   - Should a **B2B Customer Group Discount** (`customer_groups.discount_percent`) stack *after* the winning item/category discount (current Cart/Checkout behavior), OR only apply when no wholesale tier/category discount is active?
   - Can a **Coupon** stack on top of discounted retail, wholesale, and group-product items, or should coupons be excluded from wholesale/group products?
2. **Q2 — Who Sees & Gets Wholesale Pricing / Wholesale Category Discounts?**:
   - Should wholesale tier prices & wholesale category discounts apply to **any shopper** who meets the `min_qty` on a `wholesale_product = 1` item (current storefront behavior), OR **only to approved B2B accounts** (`account_type = 'business' && b2b_status = 'approved'`)?
3. **Q3 — Online Payment Reservation Hold Duration & Cart Behavior**:
   - For unpaid online gateway checkouts (SSLCommerz/bKash/Nagad/Stripe/PayPal), is a **30-minute** stock reservation window (configurable in Admin Settings) good?
   - If payment fails/cancels on the gateway, should we preserve the customer's cart items so they can retry easily (clearing the cart only on payment confirmation)?
4. **Q4 — Group Products Scope & Seller/Category Rules**:
   - Should Group Products use the regular store **`categories`** tree (simpler UX, reuses existing categories) OR the separate **`group_product_categories_standalone`** table?
   - Can a Group Product combine items from **multiple sellers** (which splits into multiple seller sub-orders at checkout), or should Admin bundles be restricted to **in-house (or single-seller)** products?
   - When a slot is NOT free and `pricing_mode = sum_slots`, should each chosen item start from its **base `stock.price`** (so only slot/bundle discounts apply) or from its **already-discounted retail/flash price**?
5. **Q5 — Disabling the `orders` Module**:
   - When `orders` is toggled OFF, we will block new Add-to-Cart and Checkout while keeping existing order history, tracking, and payment callbacks working. Should Admin `/admin/orders` remain accessible in **read-only / fulfillment mode** for existing pending orders, or be hidden behind the disabled-module screen?
6. **Q6 — Live Database Hygiene (`myecomerce_db`)**:
   - Currently products `#1–#24` have 72 `wholesale_prices` rows while `wholesale_product = 0`, and products `#89–#91` are leftover `TEST` rows (`TEST Wholesale Bug A 72C97B`, `TEST SALE A-SIMPLE`, `TEST SALE C-NOTRACK`). Should we leave all existing rows untouched, or hide/clean up those 3 `TEST` products? (We will NOT touch existing records unless you explicitly say yes.)
