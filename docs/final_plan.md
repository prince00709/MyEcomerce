# Final Implementation Plan: Products, Discounts, Stock, Modules, Bundles

Revision of the Step 2 plan, for the coding agent

## How to use this

Save the original plan as `docs/implementation_plan.md` and this file as `docs/final_plan.md`. The original stays the detailed specification. Where the two differ, this file wins. Do one phase per session, then stop, report, and wait for approval.

## Global rules

- Back up `myecomerce_db` and work on a new git branch before any change.
- PHPUnit must use a separate test database. Verify this before the first test run, so tests can never wipe live data.
- Test each migration on a copy of the database first. Date migration files with the actual creation date, and ship each one in the phase that needs it.
- Do not change or delete existing records without approval.
- Verify each finding in the code before fixing it.

## Business decisions (recommended defaults)

| Topic | Decision |
|---|---|
| Item discounts | No stacking: Flash Deal, then Product, then Category |
| B2B group discount | Applies after the item discount, but not on a matched wholesale tier |
| Coupons | Allowed on retail lines, not on wholesale-tier or bundle lines |
| Wholesale price | Anyone meeting the minimum quantity. Below it, retail price and retail discounts apply |
| Payment hold | 30 minutes, configurable. Cart is kept until payment succeeds |
| Bundle categories | Use the regular `categories` table. Leave the existing pivot foreign key as it is |
| Bundle sellers | All items from in-house or one seller |
| Bundle item price | Start from `stock.price`. Show savings only against what the customer would really pay separately; warn the admin if a bundle costs more |
| Orders module off | No new orders, including POS. Admin can still view and fulfil existing ones |
| Existing odd data | Leave untouched. Report it only |

## Corrections to the original plan

1. **Variant safety comes first.** Editing a product currently recreates variants, which breaks stock history. Fix this before any stock work.
2. **Old category discounts.** They were copied into `products.discount`, so they would override the new category rules. List the affected products and reset them only after approval. Check flash deal overwrites the same way.
3. **Duplicate online orders.** Keeping the cart during payment allows a second order. Add a checkout idempotency key, and reuse or cancel the earlier pending order and release its reservation.
4. **Stock toggle.** Add `order_details.stock_deducted`. Cancel and return restock only when it is true, whatever the current module or product setting is. When stock tracking is re-enabled, warn the admin to recount.
5. **Restock idempotency.** A plain index is not enough. Use a unique key, after checking existing rows for duplicates. Allow separate partial returns.
6. **Late payments.** Keep `payment_status` as `paid` and flag the stock problem in a separate column.
7. **Reserved stock.** Admin adjustments and POS must not take quantity below `reserved_qty`.
8. **Product delete.** If a product appears in any order, archive it instead of deleting it.
9. **Permissions.** Seed and assign roles before enforcing them, so admins are not locked out.
10. **Fixed-price bundles.** Every slot must be required with minimum equal to maximum. Change the Smart Home demo bundle to match, or make it `sum_slots`.
11. **Buy 3 Get 1.** The free slot must have its own allowed list, so a costly item cannot become the free one.
12. **Attributes module off.** Editing an existing product must keep its variants.
13. **Demo data.** Do not set discounts on real categories. Create demo categories and mark all demo records so they can be removed.

## Customer ordering pages

Customers must be able to find and order both wholesale and group products. Check which pages already exist, reuse and complete them, and build only what is missing, in every theme.

| Page | What the customer can do |
|---|---|
| Wholesale listing (`/wholesale`) | Browse, search and filter wholesale products; see starting price and minimum quantity |
| Wholesale product page | Choose variant and quantity, see tier prices update, add to cart, order |
| Bundle listing (`/bundles`) | Browse and filter bundles with price and real savings |
| Bundle order page (`/bundles/[slug]`) | Choose products slot by slot, see the live total, add to cart, order |
| Cart, checkout, order history | Show tier prices and grouped bundle items correctly |

If a suitable route already exists, keep it instead of adding a duplicate. Add header, footer and mobile menu links. All pages must work on mobile, handle empty and out-of-stock states, and follow the module toggles.

## Homepage sections

Add Wholesale Products and Group Products sections to the homepage of every theme, controlled from the admin settings.

- First list all themes and the current homepage settings system. Extend that system; do not build a second one.
- Settings per section: on/off, title, subtitle, banner image, display order, number of items, and product source (latest, featured or hand-picked).
- Settings are saved per theme if the current system works that way.
- Each theme renders the section in its own design, using shared data loading.
- A section is hidden when it is switched off, its module is off, or it has no products.
- Changes in settings appear on the storefront without a code change or rebuild.
- Existing sections and their saved settings stay as they are.

## Phases

### Phase 0: Safety and baseline
Backup, branch, test database, run the existing tests and build, and record what already fails. Produce the discount data report (correction 2).
**Done when:** the backup restores successfully and the baseline is written down.

### Phase 1: Security and product core
SVG upload, seller ownership check, B2B groups error, category delete error, video link, tax exemption, variant upsert, safe delete and duplicate, search and filters, permissions. Keep existing SVG files working.
**Done when:** editing a product keeps its variant IDs and wholesale tiers.

### Phase 2: Pricing and discounts
One pricing service used by catalog, product page, cart, checkout, quick order and POS. Retail and wholesale category discounts, coupon revalidation, tax fix.
**Done when:** the same item shows the same price on every screen and in the saved order.

### Phase 3: Stock and order lifecycle
One stock service, movement history, locking, reservations, cancel and return restock, refunds table, low-stock alerts. Run the scheduler locally with `php artisan schedule:work`.
**Done when:** two simultaneous orders cannot oversell, and failed or expired payments free the stock.

### Phase 4: Product screens
Product editor with wholesale tiers, variant images, storefront variant behavior, checkout and shipping display fixes, and the wholesale listing and product pages for every theme.
**Done when:** create, edit, buy and cancel work in the browser for simple, variant and wholesale products.

### Phase 5: Module on/off
Central check, API middleware, menus, route guards, cache clearing. Payment callbacks and order history stay open.
**Done when:** an automated test turns each module off and on again with no errors and no data loss.

### Phase 6: Group products
Register `products.groups`, then admin CRUD and slot builder, bundle listing and order pages for every theme, cart, checkout, stock and order views.
**Done when:** a bundle can be created, bought and cancelled, each item's stock is correct, and the module toggle works.

### Phase 7: Homepage sections
Wholesale and group product sections for all themes, with admin settings.
**Done when:** in each theme, both sections can be switched on, edited, reordered and switched off from settings, and they hide when their module is off.

### Phase 8: Demo data and final check
6 wholesale products and 4 bundles with generated images, through a seeder that is safe to run twice. If image generation is unavailable, say so. Then run all tests, the build, and a browser walkthrough.
**Done when:** everything passes, demo items show in the homepage sections of every theme, and they can be bought.

## Report after every phase

- What changed, with files and migrations
- Test results, including failures
- Steps for me to check it in the browser
- Anything skipped or still uncertain
