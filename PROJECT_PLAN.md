# ecommerceNext — Full Project Roadmap (v2)

Owner: Prince · Stack: Next.js frontend + Laravel API (XAMPP, MySQL `db_ecommerce`) · Domain: Saudi/GCC car & auto-parts store (BDT/other currencies, Bangla/English/Arabic)

Core rule: **one module at a time**. New ideas go to `docs/LATER.md`. No animation before logic is final. No new growth feature before core is stable. AI-slop design cleanup and growth experiments come at the end.

---

## How to use this plan

Every module follows the same 8 steps:
1. Audit (read-only report)
2. Bug fix
3. DB & API (migration, validation, role/owner check, response shape)
4. Approved new features (audit list only)
5. UI + mobile (desktop/tablet/mobile, loading/empty/error/success, Bangla/English/Arabic, currency, dates)
6. Animation (from shared motion rules, reduced-motion safe)
7. Speed + security + tests (queries/indexes, N+1, permission tests, e2e test, typecheck/build)
8. Commit "done" + update roadmap + note in `docs/DONE.md`

Security is checked in **step 7 of every module**, plus a dedicated baseline in Phase 1 and a full hardening phase at the end.

---

## Phase 0 — Lock current state

- [ ] `git status`; commit or revert leftovers. (HEAD `0746eda`, clean at plan time.)
- [ ] Full DB backup: `mysqldump db_ecommerce` -> `database/backups/` (schema + data). Also back up `.env` and `storage/` uploads.
- [ ] End-to-end smoke test with 5 test users (admin, seller A, seller B, customer A, customer B):
  - [ ] product (simple, variant, group/combo) -> storefront -> cart -> checkout -> order in admin/seller/customer
  - [ ] payment (COD + each gateway sandbox), shipping charge, VAT/tax, currency
  - [ ] stock decrement, cancel/refund restore
  - [ ] refund request -> admin approve -> money/stock correct
  - [ ] seller commission + payout + withdraw flow
  - [ ] IDOR checks: seller B cannot read seller A data; customer B cannot read customer A orders/addresses/refunds
- [ ] Write `docs/PHASE0_TEST_REPORT.md`. Blockers fixed before Phase 1.

---

## Phase 1 — Foundations (common, build once)

### 1A. Modules & Addons hub (exists, verify)
- `/admin/addons`, `AdminModuleController`, `ModuleManager`, `Addon`, `CheckModuleEnabled`
- verify: off = API blocked + menu hidden + page blocked; dependencies work; DB/seeder/menu filter in sync.

### 1B. Shared design system
- tokens: color, typography, spacing, radius, shadow, z-index
- components: button, input, select, card, table, modal, drawer, toast, badge, tabs, empty/loading/error/skeleton
- motion rules (duration, easing, reduced-motion) documented, applied later per module
- admin, seller, customer, storefront all use the same base.

### 1C. Database map & hygiene (audit first, clean later)
- Build `docs/DB_SCHEMA_MAP.md`: every table -> owner module -> used by (code/API/page) -> active or candidate-unused. Also list unused columns, duplicate tables, legacy tables.
- Known duplicated/legacy areas to check: group product tables, POS utility, V1 vs V2 controllers, old legacy controllers, `modal-demo` page, automotive seed leftovers.
- Rule: **never drop a table/column** until (a) code references = 0, (b) data backed up, (c) migration is reversible/recorded. Cleanup per module in its step 3; final sweep in Phase 13.
- Add missing DB indexes: per module step 7; baseline slow-query log here.

### 1D. Security baseline
- secrets not in git; `.env` permissions; debug off in production
- auth: Sanctum tokens, token expiry/revocation, logout everywhere, password policy, rate limit on login/OTP/reset
- role middleware: `IsAdmin`, `IsSeller`, `IsCustomer`, `ApiV1RoleMiddleware`, owner checks
- headers: CORS allowlist, CSP, HSTS, X-Frame-Options, nosniff
- uploads: type + size + extension validation, no executable files, random names, private storage where needed
- payment webhooks: signature + replay protection
- logs/audit trail for admin/seller actions
- automated dependency scan (npm audit, composer audit), and a repeatable security test checklist.

### 1E. Technical conventions
- API response shape, error codes, validation messages, pagination/filter/sort standard
- image sizes + AVIF/WebP
- cache rules
- `run-project.cmd` for starting the project; rebuild + restart note.

---

## Phase 2 — Module order (complete, from all sidebars)

| # | Module | Admin sidebar/pages | Seller panel | Customer panel | Storefront |
|---|--------|---------------------|--------------|----------------|------------|
| 1 | **Product, category, inventory, attributes** | Products (all/create/edit), Bulk Import/Export, Categories, Category Discounts, Attributes, Brands, Color Presets, Uploads, Wholesale Products (all/in-house/seller/create) | Products, Add, Edit, Uploads, Color Presets | — | Shop, Category, Brand, Product, Flash deal |
| 1B | **Group product / combo / kit builder** (code + tables exist!) | Product group management (build missing UI), slots/free slots, categories/standalone categories | Seller group product create (if allowed) | — | Product page builder UI, cart/order display |
| 2 | **Search & product page** | Search settings | — | Compare list | Search, product detail (variants, stock, group product, fitment, specs, reviews), compare, quick order, 3d-cards |
| 3 | **Cart & checkout** | — | — | — | Cart, Checkout, Order confirmed, guest checkout, Quick bulk order, RFQ |
| 4 | **Payment, shipping, tax, currency** | Payments (bkash, Nagad, SSLCommerz, Stripe, PayPal, manual, COD), Shipping (carriers, zones, pickup, box pricing), Currency & exchange rates, Taxes | — | — | Checkout payment/shipping step |
| 5 | **Orders, return, refund** | Orders (all/in-house/seller/unpaid), Order detail, Reviews, Support/refunds, auto-cancel unpaid | Shop Orders, Order detail | Orders, Order detail, Refunds & returns | Track your order, order confirmed |
| 6 | **Customer panel** | Customers, Customer detail, Staff & roles (with 7) | — | Dashboard, Profile, Addresses, Notifications, Reviews, Wishlist, Compare, Followed sellers, Support hub (inbox, tickets, Q&A), Coupons, Club points, Affiliate, RFQ, Color presets, Conversations, Refunds | — |
| 7 | **Seller panel + POS + commission** | Sellers, Seller detail, packages/commission settings | Dashboard, Products, Shop Orders, **POS**, Earnings & Payouts, Packages, Coupons, Reviews, Queries, Conversations, Support tickets, Uploads, Settings, KYC, Profile & Bank, Notifications, Color presets | — | Seller store, seller register |
| 8 | **Marketing & promotions** | Marketing, Coupons, Flash deals, Today's deal, Blogs, Meta catalog, Newsletter, Reviews moderation | Coupons | Coupons, Affiliate | Flash deals, Today's deal, Coupons, Blogs |
| 9 | **Website, CMS, languages** | Website (select homepage, homepage settings, header, header menu, select header, appearance, footer, auth layout, pages), Blogs, Languages, Translations, Uploads, B2B page | — | — | Homepage, CMS pages, blogs, contact, business register |
| 10 | **Admin core** | Dashboard, Reports, Staff & roles, Settings, System/cache, Addons, B2B/wholesale/RFQ, modal-demo cleanup | — | — | — |
| 11 | **AI Suite (Admin + Customer)** — Saudi car parts | AI Dashboard, AI Chat History, AI Report Generator, Report History, Templates, Providers, Models, Feature Config, Prompts, Usage & Analytics, API Logs, Cost Management, Safety Config | — | AI chat/history (verify against `customer/conversations` which is seller messaging) | `/ai-assistant`, product-page AI help |
| 12 | **Vehicles & spare-parts fitment (Saudi/GCC)** | Vehicles, spare-part fields, fitment tables | — | — | Vehicle selector + fitment filter on shop/product |

Module notes:
- **Group product was missed earlier; now module 1B.** Found in code: `GroupProduct`, `GroupProductItem`, `GroupProductCategory`, `GroupProductCategoryTranslation`, `GroupProductCategoryStandalone`, `GroupProductSlot`, `GroupProductSlotItem`; migrations 2024-12-20..2025-11-14; used in legacy `ProductController`, `CartController`, `OrderController`, `CategoryController`, `WebsiteController`, `Helpers.php`, `PosUtility.php`, `Cart`, `OrderDetail`, plus `add_group_product_fields_to_order_details_table`. **V1 API + admin/seller/storefront UI are missing** — that is the gap to fill.
- **POS** is part of module 7, done last inside it (needs products, stock, tax, payment, order, seller commission first).
- **Wholesale/B2B/RFQ**: basic flow in modules 1 & 3; full flow in module 10.
- **Saudi/GCC**: Arabic language setup + trilingual seeder + car-parts data already exist; full Saudi context is in modules 11 & 12.
- **DB cleanup**: audit in Phase 1C; safe removals in each module's step 3; final sweep in Phase 13.

---

## Indexing — when

- **DB indexes:** step 7 of every module; baseline slow-query check in Phase 1C.
- **SEO indexing (Google):** after module 9 (URLs/CMS final). Check `robots.ts`, `sitemap.ts`, canonical, meta, Open Graph, Product/Breadcrumb/Organization/Vehicle structured data, `noindex` on admin/seller/customer/cart/checkout/search/order, Search Console sitemap. Never index localhost/staging. Re-check before launch.

## Animation — when

- Phase 1: rules only.
- Each module: step 6, after logic + UI are final.
- Storefront-wide motion polish last (Phase 15), after all page structure is locked.
- Never start a module with animation.

---

## Phase 13 — Security hardening & DB final cleanup

- Full security audit and penetration test checklist (OWASP Top 10): auth/session, IDOR, broken access control, injection, XSS (CMS/blog/product description), CSRF, file upload, payment/webhook, rate limiting, brute force, enumeration, SSRF, dependency CVEs, secrets exposure, admin panel protection (2FA option, login alert, session timeout), audit logs, backup restore drill.
- Fix all P0/P1; add repeatable tests for each fix. Re-audit after fixes.
- Final DB cleanup: drop only verified-unused tables/columns after backup; update schema map; verify all tests pass.

## Phase 14 — Final performance & launch prep

- Laravel: query cache + indexes, eager loading, config/route/view cache, queue for mail/SMS/reports.
- Next.js: image sizes, code splitting, LCP/CLS checks, fonts, caching.
- Load test key flows; error monitoring/logging; backup schedule; deploy checklist.

## Phase 15 — Design finish: "AI slop" cleanup + animation polish + accessibility

- Run the **AI slop skill** here (last, after every module is functional): remove generic AI-looking layouts/patterns, unify visual identity across storefront/admin/seller/customer, final copy polish.
- Animation polish across storefront + panels per shared rules; reduced-motion, keyboard navigation, ARIA, contrast, focus states.
- Final visual QA on desktop/tablet/mobile, Bangla/English/Arabic.

## Phase 16 — Growth & new features backlog (after core is stable)

Pick from this list only after above phases; each item gets its own audit + scope before coding. Write ideas to `docs/LATER.md` meanwhile.

**AI features (module 11 base required first):**
- AI product search: natural language + Bangla/English/Arabic, typo tolerance, semantic search, part-number/OEM/chassis search, "this part fits my car" answers
- Photo search: upload part photo or dashboard warning-light photo -> suggest parts
- AI customer support chat (order status, returns, fitment questions), handoff to human/seller
- AI gift/kit builder using group products
- Admin AI: sales/order insights, fraud/COD-return risk detection, demand forecast + reorder alerts, pricing suggestion, review summary, SEO meta/content generation, product description/translation (Bangla/English/Arabic), seller listing quality checker, image tagging
- Voice search (Bangla/Arabic)

**Social media & order management:**
- Facebook/Instagram catalog sync, Messenger/WhatsApp order bot, TikTok Shop
- Social inbox -> create order/quote directly in admin (orders from DM/comment)
- Social login, share product, influencer/affiliate codes, live selling, social proof
- Automated abandoned-cart recovery via email/SMS/WhatsApp, order updates on WhatsApp

**Customer acquisition / retention:**
- Referral & wallet rewards, spin wheel, tiered loyalty, subscription/reorder reminders, one-click reorder, personalized recommendations, product compare AI, PWA/mobile app, multi-warehouse, offline POS, barcode scanner, courier tracking API.

## Order summary

Phase 0 lock -> Phase 1 foundations (modules hub, design system, DB map, security baseline) -> M1 Product/Catalog/Inventory -> M1B Group product -> M2 Search/Product page -> M3 Cart/Checkout -> M4 Payment/Shipping/Tax -> M5 Orders/Return/Refund -> M6 Customer panel -> M7 Seller panel + POS + commission -> M8 Marketing -> M9 Website/CMS/Languages -> M10 Admin core -> M11 AI Suite -> M12 Vehicles & Fitment -> Phase 13 security + DB cleanup -> Phase 14 performance/launch prep -> Phase 15 AI-slop cleanup + animation + accessibility -> Phase 16 growth features (AI search, social commerce, acquisition).
