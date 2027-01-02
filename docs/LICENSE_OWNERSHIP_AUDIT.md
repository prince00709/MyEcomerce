# License & Code Ownership Audit (`ecommerceNext`)

- **Date:** 30 December 2026
- **Audited Workspace:** `C:\xampp8.2\htdocs\ecommerceNext` (`main` @ `8bc4e8e`)
- **Disclaimer:** This document is a technical codebase provenance inventory only. **It does not constitute legal advice and does not determine commercial resale rights.** The project owner must verify licensing and resale permissions directly against purchase receipts, vendor license terms, or qualified legal counsel before selling this software commercially.

---

## A. Code Originating from Active eCommerce CMS (Including Core App Code)

Technical inspection (`215` PHP files in `app/` contain direct Active eCommerce CMS signatures such as `aiz`, `CoreComponentRepository`, `CombinationBuilder`, `get_setting()`, `flash()`, or legacy Active eCommerce table/route conventions) confirms that **not only packages, but substantial core Laravel application code** originates from Active eCommerce CMS:

### A1. Core Laravel Application Code
| Area | Count / Size | Exact Evidence & Examples |
| :--- | :--- | :--- |
| **Global Helpers** | `1` file (`3,483` lines) | `app/Http/Helpers.php` (`get_setting`, `translate`, `single_price`, `format_price`, `home_discounted_base_price`, `uploaded_asset`, etc.) |
| **Root Controllers** | `97` files | `app/Http/Controllers/*.php` — overwhelmingly Active eCommerce CMS controllers (`AdminController`, `AizUploadController`, `CartController`, `CheckoutController`, `OrderController`, `ProductController`, `SellerController`, `InvoiceController`, `PosController`, `WholesaleProductController`, `AffiliateController`, `ClubPointController`, `FlashDealController`, `InstallController`, `UpdateController`, `OTPController`, etc.; mixed with a handful of custom additions like `B2BAccountController`, `QuickOrderController`, `RfqController`, `VehicleMakeController`, `MetaCatalogController`) |
| **Legacy Payment Controllers** | `24` files | `app/Http/Controllers/Payment/*.php` (`AamarpayController`, `AuthorizenetController`, `BkashController`, `CashOnDeliveryController`, `InstamojoController`, `IyzicoController`, `KhaltiController`, `MercadopagoController`, `MyfatoorahController`, `NagadController`, `NgeniusController`, `PayhereController`, `PaykuController`, `PaymobController`, `PaypalController`, `PaystackController`, `PaytmController`, `PhonepeController`, `RazorpayController`, `SslcommerzController`, `StripeController`, `TapController`, `ToyyibpayController`, `VoguepayController`) |
| **Legacy Seller Blade Controllers** | `21` files | `app/Http/Controllers/Seller/*.php` |
| **Legacy V2 Mobile API Controllers** | `~95+` files (within `126` under `Api/`) | `app/Http/Controllers/Api/V2/*` (including `Api/V2/AizUploadController.php`, `Api/V2/OrderController.php`, `Api/V2/PaymentTypesController.php`, etc.) |
| **Utility Classes** | `16` files | `app/Utility/*.php` (`CartUtility`, `CategoryUtility`, `EmailUtility`, `FontUtility`, `MimoUtility`, `NagadUtility`, `NgeniusUtility`, `NotificationUtility`, `PayhereUtility`, `PosUtility`, `PreorderNotificationUtility`, `ProductUtility`, `SearchUtility`, `SendSMSUtility`, `SmsUtility`, `TranslationUtility`) |
| **Eloquent Models & Base DB Schema** | `~150+` of `186` models in `app/Models/` | Core schema and models (`Product`, `ProductStock`, `Order`, `OrderDetail`, `CombinedOrder`, `Shop`, `Seller`, `Category`, `Brand`, `Upload`, `BusinessSetting`, `Currency`, `Language`, `Translation`, `ClubPoint`, `CustomerPackage`, `ProxypayPayment`, etc.) originate from Active eCommerce CMS schema. |
| **Route Files** | `20` legacy files | 18 unmounted Blade files (`routes/admin.php` 824L, `routes/seller.php` 176L, `routes/preorder.php` 229L, `affiliate.php`, `african_pg.php`, `auction.php`, `club_points.php`, `cybersource.php`, `delivery_boy.php`, `install.php`, `offline_payment.php`, `otp.php`, `paytm.php`, `pos.php`, `refund_request.php`, `seller_package.php`, `update.php`, `wholesale.php`) + 2 mounted V2 mobile files (`routes/api.php` 472L, `routes/api_seller.php` 166L) + legacy callbacks in `routes/web.php`. |
| **Blade Views & SQL Upgrades** | `19` Blade views, `117` SQL files | `resources/views/backend/*`, `resources/views/emails/*`, `resources/views/errors/*`, `sqlupdates/v15.sql..v999.sql`. |

### A2. Active eCommerce-Specific Composer & Vendored Packages
| Package | Location | Declared License in `installed.json` | Notes |
| :--- | :--- | :--- | :--- |
| `aiz-packages/color-code-converter` | `composer.json:25` | `MIT` | Authored by ActiveITZone (Active eCommerce) |
| `aiz-packages/combination-generate` | `composer.json:26` | `MIT` | Authored by ActiveITZone (Active eCommerce) |
| `mehedi-iitdu/core-component-repository` | `composer.json:45` | `MIT` | Active eCommerce license/component helper |
| `packages/laravel-paystack` | `packages/` (local vendored) | `MIT` *(verify inside folder)* | Bundled by Active eCommerce |
| `packages/laravelrave` | `packages/` (local vendored) | `MIT` *(verify inside folder)* | Bundled by Active eCommerce |

---

## B. Third-Party Open-Source & Vendor Packages (With Exact Verified Licenses)

Extracted directly from `vendor/composer/installed.json` (backend) and `frontend/node_modules/*/package.json` (frontend).

### B1. High-Attention Backend Licenses (Copyleft GPL & Proprietary — Flagged for Owner Review)
| Package | Version | License | Commercial Distribution Note |
| :--- | :--- | :--- | :--- |
| `mpdf/mpdf` | `^8.1` | **`GPL-2.0-only`** | **Strong copyleft (STILL PRESENT).** Used by `niklasravnsborg/laravel-pdf` (`InvoiceController` and `ReportExportService`). Scheduled for non-GPL replacement in `R10` (Step 9 / Step 18) after EN/BN/AR PDF benchmark. |
| `enshrined/svg-sanitize` | ~~`^1.1`~~ | ~~**`GPL-2.0-or-later`**~~ | **REMOVED in Phase 2 Group A (`R4`)** — replaced by clean-room `App\Services\SvgSanitizer` in Phase 1 Group F and uninstalled from `composer.json` / `composer.lock`. |
| `myfatoorah/laravel-package` | ~~`^2.2`~~ | ~~**`GPL-3.0-only`**~~ | **REMOVED in Phase 2 Group A (`R4`)** — all 3 controllers, routes, and Composer package (`myfatoorah/laravel-package` + `myfatoorah/library`) removed from `composer.json` / `composer.lock`. |
| `authorizenet/authorizenet` | `^2.0` | **`proprietary`** | **STILL PRESENT.** Unused legacy payment gateway; scheduled for removal in `R10` (Step 9). |

> **Important Legal Accuracy Note (Updated 2 Jan 2027 — Phase 2 Group A):** Removing `myfatoorah/laravel-package` (`GPL-3.0-only`) and `enshrined/svg-sanitize` (`GPL-2.0-or-later`) eliminates those two GPL packages, **but does NOT establish that the entire application is free of GPL, proprietary, or Active eCommerce CMS licensing obligations.** `mpdf/mpdf` (`GPL-2.0-only`), `authorizenet/authorizenet` (`proprietary`), and remaining Active eCommerce PHP/package components remain tracked in `docs/ACTIVE_ECOMMERCE_INDEPENDENCE_ROADMAP.md` (`R5`–`R13`).

### B2. Permissive Backend Composer Packages (`MIT` / `Apache-2.0` / `ISC`)
- **MIT:** `laravel/framework`, `laravel/sanctum`, `laravel/socialite`, `laravel/tinker`, `laravel/ui`, `guzzlehttp/guzzle`, `intervention/image`, `league/flysystem-aws-s3-v3`, `maatwebsite/excel`, `niklasravnsborg/laravel-pdf`, `predis/predis`, `psr/log`, `simplesoftwareio/simple-qrcode`, `spatie/db-dumper`, `spatie/laravel-permission`, `spatie/laravel-sitemap`, `stichoza/google-translate-php`, `stripe/stripe-php`, `twilio/sdk`, `laracasts/flash`, `genealabs/laravel-sign-in-with-apple`, `genealabs/laravel-socialiter`, `anandsiddharth/laravel-paytm-wallet`, `instamojo/instamojo-php`, `iyzico/iyzipay-php`, `kingflamez/laravelrave`, `mercadopago/dx-php`, `razorpay/razorpay`, `sebacarrasco93/laravel-payku`, `unicodeveloper/laravel-paystack`.
- **Apache-2.0:** `paypal/paypal-checkout-sdk`.
- **ISC:** `rmccue/requests`.

### B3. Frontend Direct npm Packages (All 35 Permissive OSS)
- **MIT (33 packages):** `next`, `react`, `react-dom`, `@tanstack/react-query`, `axios`, `zustand`, `zod`, `react-hook-form`, `@hookform/resolvers`, `framer-motion`, `recharts`, `sweetalert2`, `react-toastify`, `react-loading-skeleton`, `clsx`, `tailwind-merge`, `date-fns`, `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, and all 13 `@tiptap/extension-*` packages.
- **Apache-2.0 (1 package):** `class-variance-authority`.
- **ISC (1 package):** `lucide-react`.

---

## C. Custom-Built & Mixed / Unknown Origin Code

| Area | Origin Assessment | Coupling to Active eCommerce |
| :--- | :--- | :--- |
| **`frontend/src/**`** (`137` Next.js pages, components, admin/seller/customer portals, storefront themes) | **Custom-built** for this project | Independent Next.js React 19 UI; consumes `/api/v1/*` JSON responses and `/invoice/{id}` downloads. |
| **`app/Http/Controllers/Api/V1/**`** (`21` Admin controllers + `Auth`, `Bootstrap`, `Catalog`, `Checkout`, `Customer`, `Seller`, `B2B`, `ExtendedPortal`, `PaymentCallback`, `Upload`, `Ai*`) | **Custom-built / Mixed** | Custom V1 headless API layer, **but** imports and queries Active eCommerce Eloquent models (`Product`, `Order`, `Shop`, `Upload`, etc.) and calls `app/Http/Helpers.php` (`get_setting`, `translate`, `single_price`). |
| **`app/Services/**`** (`ModuleManager`, `StockService`, `PricingService`, `GroupProductService`, `CustomerIntelligenceService`, `PaymentGatewayService`, `CmsHtmlSanitizer`, `AI/*`) | **Custom-built** | References Active eCommerce DB table schema & Eloquent models. |
| **`database/migrations/2026_12_*.php`** (`25` migrations) | **Custom-built** | Additive migrations layered on top of the Active eCommerce base schema. |
| **`public/uploads/**` & generated studio PNGs** (`38` files) | **Mixed / Unknown origin** | Verify commercial license / ownership of every bundled image/font/demo asset before shipping in a commercial release zip. |

---

## D. Owner Legal Confirmation Checklist (Decisions Required by Prince)

Before offering this software for commercial sale or white-label distribution, confirm the following outside of engineering:

1. **Active eCommerce CMS Purchase License Terms:** Review your exact CodeCanyon / ActiveITZone license (Regular vs. Extended). Standard CodeCanyon Regular and Extended licenses typically prohibit reselling a modified script as a competing multi-buyer software product. Determine whether:
   - You have written reseller/white-label rights from ActiveITZone, **OR**
   - You must replace the remaining Active eCommerce core PHP files (`app/Http/Helpers.php`, root controllers, `app/Utility/*`, legacy Blade views, base schema/models) with a clean-room backend before selling commercially.
2. **GPL-2.0 / GPL-3.0 Backend Dependencies:** Confirm with legal counsel whether bundling `mpdf/mpdf` (`GPL-2.0-only`) and `enshrined/svg-sanitize` (`GPL-2.0-or-later`) conflicts with your chosen commercial license — if so, schedule clean replacements before Step 19 (note: `myfatoorah/laravel-package` `GPL-3.0-only` is already scheduled for removal in Phase 2).
3. **Proprietary / Unused Payment SDKs:** Confirm removal of `authorizenet/authorizenet` (`proprietary`) and unused regional payment controllers/packages (`paytm`, `instamojo`, `iyzico`, `mercadopago`, `payku`, `payhere`, `voguepay`, `ngenius`, `african_pg`) in Step 19.
4. **Bundled Media & Font Assets:** Verify commercial redistribution rights for all files in `public/uploads/`, `frontend/public/`, and any bundled web fonts/demo images.
5. **Commercial License Text for Buyers:** Decide the end-user license agreement (EULA) you will ship to your buyers (single-domain vs. multi-domain, support window, redistribution terms).
6. **Third-Party Attribution File (`THIRD_PARTY_LICENSES.txt`):** Include MIT/Apache-2.0/ISC copyright notices for all retained Composer & npm packages in the Step 19 distribution package.
