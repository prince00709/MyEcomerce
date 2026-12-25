# Admin In-Page Tab Bar vs Nav Registry Audit

Comparison performed before hiding any redundant in-page tab strip.

| Page | In-Page Tabs / Hrefs | Registry Pills | Status | Action Taken |
|------|----------------------|----------------|--------|--------------|
| `admin/settings/page.tsx` | `currency`, `tax`, `smtp`, `order-configuration`, `file-system`, `social-logins`, `facebook`, `google`, `general` | Same 9 + `languages` (`/admin/languages`) + `system` (`/admin/settings?tab=system` under System main) | **Match (fixed `system` fallback)** | Mapped `?tab=system` -> `file-system` (Server Status & Cache) so System link works; hid duplicate in-page tab strip |
| `admin/payments/page.tsx` | `methods`, `other`, `offline`, `currencies`, `vat` | Same 5 under Settings -> Payment Gateways | **Match** | Hid duplicate in-page tab strip |
| `admin/shipping/page.tsx` | `providers`, `zones`, `carriers`, `configuration`, `strategy`, `countries`, `pickup` | Same 7 under Settings -> Shipping | **Match** | Hid duplicate in-page tab strip |
| `admin/sellers/page.tsx` | `all`, `applied`, `rating-followers`, `payouts`, `payout-requests`, `commission`, `seller-commission`, `seller-type-commission`, `category-commission`, `verification-form` | Same 10 under Sellers (`all` = `/admin/sellers`) | **Match** | Hid duplicate in-page tab strip |
| `admin/reports/page.tsx` | `earnings`, `inhouse`, `sellers`, `stock`, `wishlist`, `searches`, `commission`, `orders` | Same 8 under Reports | **Match** | Hid duplicate in-page tab strip |
| `admin/ecomercenext/b2b/page.tsx` | `accounts`, `rfqs`, `all` (Combined View) | Added missing `all` (`/admin/ecomercenext/b2b?tab=all`) alongside `accounts` & `rfqs` under Customers | **Match (added missing pill first)** | Added `cust-b2b-all` to registry; hid duplicate in-page tab strip |
| `components/admin/ai/AiAdminNavBar.tsx` (all AI routes) | 11 links (`ai`, `conversations`, `reports`, `providers`, `models`, `features`, `prompts`, `usage`, `logs`, `costs`, `safety`) | All 13 AI routes (also includes `reports/history` and `reports/templates`) | **Match (registry is superset)** | Replaced `AiAdminNavBar` with no-op; shared `AdminModuleTabs` renders all 13 pills |
| `admin/marketing/page.tsx` | No `?tab=` bar (single combined page) | `flash-deals`, `coupons`, `subscribers` | **N/A (no in-page bar)** | Nothing hidden |
| `admin/blogs/page.tsx` | No `?tab=` bar (combined posts + categories) | `All Posts`, `Categories` | **N/A (no in-page bar)** | Nothing hidden |
| `admin/support/page.tsx` | No `?tab=` bar (combined tickets + queries) | `tickets`, `conversations`, `queries`, `contacts` | **N/A (no in-page bar)** | Nothing hidden |
| `admin/addons/page.tsx` | No `?tab=` bar (hub page) | Bare -> Settings/System; `?tab=affiliate*` -> Marketing/Affiliate; `?tab=club-points*`/`user-points` -> Marketing/Club Point | **N/A (no in-page bar)** | Routing handled by `resolveNavContext` |
| `admin/website/*`, `admin/products/[id]`, `admin/vehicles`, `admin/brands` | Local React state section tabs (not module routes) | Not separate routes in registry | **Keep in-page** | Kept local section tabs intact (styled via theme CSS) |
