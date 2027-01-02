<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class ModuleManager
{
    public const CACHE_KEY = 'platform_modules_registry_v3';

    /**
     * Canonical eCommerce module definitions (General platform — zero Vehicle / Saudi bloat).
     * Languages & Translations and Currency & Exchange Rates cover Arabic/RTL and SAR natively.
     */
    public static function definitions(): array
    {
        return [
            // ======================== CORE PLATFORM (LOCKED ON) ========================
            ['key' => 'core', 'parent_key' => null, 'group_key' => 'core', 'name' => 'Core Platform', 'name_ar' => 'النظام الأساسي', 'description' => 'Authentication, Admin Shell, Settings, Staff, Media, Languages & Modules Hub.', 'icon' => 'Shield', 'is_core' => true, 'is_locked' => true, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/settings?tab=general', 'dependencies' => []],
            ['key' => 'dashboard', 'parent_key' => 'core', 'group_key' => 'core', 'name' => 'Admin Dashboard', 'name_ar' => 'لوحة التحكم', 'description' => 'Executive KPIs, live order analytics, and store overview.', 'icon' => 'LayoutDashboard', 'is_core' => true, 'is_locked' => true, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/dashboard', 'dependencies' => []],
            ['key' => 'system', 'parent_key' => 'core', 'group_key' => 'core', 'name' => 'System & Cache', 'name_ar' => 'النظام والذاكرة المؤقتة', 'description' => 'File system, Redis/cache, migrations, and system health.', 'icon' => 'Settings', 'is_core' => true, 'is_locked' => true, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/settings?tab=system', 'dependencies' => []],
            ['key' => 'addons', 'parent_key' => 'core', 'group_key' => 'core', 'name' => 'Modules & Addons Hub', 'name_ar' => 'مركز الوحدات والإضافات', 'description' => 'Central switchboard and custom module manager.', 'icon' => 'Puzzle', 'is_core' => true, 'is_locked' => true, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/addons', 'dependencies' => []],
            ['key' => 'staff', 'parent_key' => 'core', 'group_key' => 'core', 'name' => 'Staff & Roles', 'name_ar' => 'الموظفون والصلاحيات', 'description' => 'Role-based access control and staff member management.', 'icon' => 'Users', 'is_core' => true, 'is_locked' => true, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/staff', 'dependencies' => []],
            ['key' => 'uploads', 'parent_key' => 'core', 'group_key' => 'core', 'name' => 'Media & Uploads Library', 'name_ar' => 'مكتبة الوسائط', 'description' => 'Centralized image & file storage manager.', 'icon' => 'Image', 'is_core' => true, 'is_locked' => true, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/uploads', 'dependencies' => []],
            ['key' => 'languages', 'parent_key' => 'core', 'group_key' => 'core', 'name' => 'Languages & Translations', 'name_ar' => 'اللغات والترجمة', 'description' => 'Multilingual EN/BN/AR (RTL) translation manager.', 'icon' => 'Globe', 'is_core' => true, 'is_locked' => true, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/languages', 'dependencies' => []],

            // ======================== COMMERCE: PRODUCT & CATALOG ========================
            ['key' => 'products', 'parent_key' => null, 'group_key' => 'commerce', 'name' => 'Product & Catalog', 'name_ar' => 'المنتجات والكتالوج', 'description' => 'Products, categories, brands, attributes, reviews, wishlist and compare.', 'icon' => 'Package', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/products', 'dependencies' => []],
            ['key' => 'catalog.categories', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Categories & Discounts', 'name_ar' => 'الأقسام والخصومات', 'description' => 'Multi-level category tree and category-wide discounts.', 'icon' => 'FolderTree', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/categories', 'dependencies' => ['products']],
            ['key' => 'catalog.brands', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Brands Directory', 'name_ar' => 'العلامات التجارية', 'description' => 'Official brands catalog and storefront brand showcase.', 'icon' => 'Award', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/brands', 'dependencies' => ['products']],
            ['key' => 'catalog.attributes', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Attributes & Colors', 'name_ar' => 'السمات والألوان', 'description' => 'Product variants, colors, measurement points and warranties.', 'icon' => 'Sliders', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/attributes', 'dependencies' => ['products']],
            ['key' => 'catalog.bulk_tools', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Bulk Import & Export', 'name_ar' => 'الاستيراد والتصدير الجماعي', 'description' => 'CSV/Excel bulk product import and export pipelines.', 'icon' => 'Upload', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/products/bulk-import', 'dependencies' => ['products']],
            ['key' => 'catalog.reviews', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Product Reviews & Ratings', 'name_ar' => 'تقييمات المنتجات', 'description' => 'Verified customer ratings and review moderation.', 'icon' => 'Star', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/reviews', 'dependencies' => ['products', 'orders']],
            ['key' => 'catalog.wishlist', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Wishlist', 'name_ar' => 'المفضلة', 'description' => 'Customer saved product wishlists.', 'icon' => 'Heart', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/reports?tab=wishlist', 'dependencies' => ['products', 'customers']],
            ['key' => 'products.stock', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Stock Management', 'name_ar' => 'إدارة المخزون', 'description' => 'Track product stock, adjust quantities, and keep a full audit history.', 'icon' => 'Warehouse', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/products/stock', 'dependencies' => ['products']],
            ['key' => 'products.groups', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Group Products & Bundles', 'name_ar' => 'المنتجات المجمعة والباقات', 'description' => 'Slot-based product bundles with custom pricing, real savings, and per-item stock deduction.', 'icon' => 'Layers', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/group-products', 'dependencies' => ['products']],
            ['key' => 'catalog.compare', 'parent_key' => 'products', 'group_key' => 'commerce', 'name' => 'Product Compare', 'name_ar' => 'مقارنة المنتجات', 'description' => 'Side-by-side product specification comparison.', 'icon' => 'GitCompareArrows', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/website/header', 'dependencies' => ['products']],

            // ======================== COMMERCE: WHOLESALE & B2B ========================
            ['key' => 'wholesale', 'parent_key' => null, 'group_key' => 'commerce', 'name' => 'Wholesale & B2B', 'name_ar' => 'الجملة والأعمال B2B', 'description' => 'Tiered wholesale pricing, B2B accounts, RFQ and Quick Bulk Order.', 'icon' => 'Building2', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/wholesale-products/all', 'dependencies' => ['products']],
            ['key' => 'b2b_rfq', 'parent_key' => 'wholesale', 'group_key' => 'commerce', 'name' => 'B2B Accounts & RFQ', 'name_ar' => 'حسابات الأعمال وطلبات التسعير', 'description' => 'Business buyer approval, customer groups and quote requests.', 'icon' => 'FileText', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ecomercenext/b2b?tab=accounts', 'dependencies' => ['wholesale', 'customers']],
            ['key' => 'quick_order', 'parent_key' => 'wholesale', 'group_key' => 'commerce', 'name' => 'Quick Bulk Order', 'name_ar' => 'الطلب السريع بالجملة', 'description' => 'SKU/table rapid bulk add-to-cart workspace.', 'icon' => 'Zap', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ecomercenext/b2b?tab=rfqs', 'dependencies' => ['wholesale', 'orders']],

            // ======================== COMMERCE: ORDERS & REFUNDS ========================
            ['key' => 'orders', 'parent_key' => null, 'group_key' => 'commerce', 'name' => 'Orders & Checkout', 'name_ar' => 'الطلبات والدفع', 'description' => 'Cart, checkout, order lifecycle, tracking and unpaid auto-cancel.', 'icon' => 'ShoppingCart', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/orders', 'dependencies' => ['products']],
            ['key' => 'orders.guest_checkout', 'parent_key' => 'orders', 'group_key' => 'commerce', 'name' => 'Guest Checkout', 'name_ar' => 'الدفع كزائر', 'description' => 'Allow shoppers to place orders without registering.', 'icon' => 'UserCheck', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/settings?tab=order-configuration', 'dependencies' => ['orders']],
            ['key' => 'orders.auto_cancel', 'parent_key' => 'orders', 'group_key' => 'commerce', 'name' => 'Auto-Cancel Unpaid Orders', 'name_ar' => 'الإلغاء التلقائي للطلبات غير المدفوعة', 'description' => 'Scheduled command to cancel stale unpaid orders.', 'icon' => 'Clock', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/settings?tab=order-configuration', 'dependencies' => ['orders']],
            ['key' => 'refund_request', 'parent_key' => null, 'group_key' => 'commerce', 'name' => 'Return & Refund', 'name_ar' => 'المرتجعات والاسترداد', 'description' => 'Customer refund requests and admin approval workflow (pending refunds always complete).', 'icon' => 'RotateCcw', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/addons?tab=refunds', 'dependencies' => ['orders']],

            // ======================== COMMERCE: CUSTOMERS & LOYALTY ========================
            ['key' => 'customers', 'parent_key' => null, 'group_key' => 'commerce', 'name' => 'Customers & Loyalty', 'name_ar' => 'العملاء والولاء', 'description' => 'Customer accounts, wallet, club points and affiliate program.', 'icon' => 'Users', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/customers', 'dependencies' => []],
            ['key' => 'customers.wallet', 'parent_key' => 'customers', 'group_key' => 'commerce', 'name' => 'Customer Wallet', 'name_ar' => 'محفظة العميل', 'description' => 'Store credit balance and wallet checkout.', 'icon' => 'Wallet', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/customers', 'dependencies' => ['customers']],
            ['key' => 'club_point', 'parent_key' => 'customers', 'group_key' => 'commerce', 'name' => 'Club Points & Rewards', 'name_ar' => 'نقاط الولاء', 'description' => 'Earn points on purchases and convert to wallet balance.', 'icon' => 'Gift', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/marketing?tab=club-points', 'dependencies' => ['customers', 'orders']],
            ['key' => 'affiliate_system', 'parent_key' => 'customers', 'group_key' => 'commerce', 'name' => 'Affiliate Program', 'name_ar' => 'التسويق بالعمولة', 'description' => 'Affiliate partner onboarding, referral links and payouts.', 'icon' => 'Share2', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/marketing?tab=affiliate', 'dependencies' => ['customers', 'orders']],

            // ======================== OPERATIONS: SELLERS & POS ========================
            ['key' => 'sellers', 'parent_key' => null, 'group_key' => 'operations', 'name' => 'Sellers & Multi-Vendor', 'name_ar' => 'البائعون والمتاجر المتعددة', 'description' => 'Vendor storefronts, KYC verification, commissions and payouts.', 'icon' => 'Store', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/sellers', 'dependencies' => ['products', 'orders']],
            ['key' => 'sellers.verification', 'parent_key' => 'sellers', 'group_key' => 'operations', 'name' => 'Seller KYC Verification', 'name_ar' => 'توثيق البائعين', 'description' => 'Merchant identity and store verification workflow.', 'icon' => 'BadgeCheck', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/sellers?tab=verification-form', 'dependencies' => ['sellers']],
            ['key' => 'seller_subscription', 'parent_key' => 'sellers', 'group_key' => 'operations', 'name' => 'Seller Packages & Commissions', 'name_ar' => 'باقات وعمولات البائعين', 'description' => 'Vendor commission tiers and subscription packages.', 'icon' => 'Crown', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/sellers?tab=commission', 'dependencies' => ['sellers', 'payments']],
            ['key' => 'pos', 'parent_key' => null, 'group_key' => 'operations', 'name' => 'POS (Point of Sale)', 'name_ar' => 'نقطة البيع POS', 'description' => 'In-store seller POS terminal with barcode/cart checkout.', 'icon' => 'Monitor', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/seller/pos', 'dependencies' => ['sellers', 'products', 'orders']],

            // ======================== OPERATIONS: PAYMENT GATEWAYS ========================
            ['key' => 'payments', 'parent_key' => null, 'group_key' => 'operations', 'name' => 'Payment Gateways', 'name_ar' => 'بوابات الدفع', 'description' => 'Online gateways, COD and manual offline bank transfers.', 'icon' => 'CreditCard', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=methods', 'dependencies' => ['orders']],
            ['key' => 'payments.cod', 'parent_key' => 'payments', 'group_key' => 'operations', 'name' => 'Cash on Delivery (COD)', 'name_ar' => 'الدفع عند الاستلام', 'description' => 'Pay cash upon order delivery.', 'icon' => 'Banknote', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=methods', 'dependencies' => ['payments']],
            ['key' => 'offline_payment', 'parent_key' => 'payments', 'group_key' => 'operations', 'name' => 'Offline / Manual Payments', 'name_ar' => 'التحويل البنكي اليدوي', 'description' => 'Manual bank transfer and receipt verification.', 'icon' => 'Landmark', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=offline', 'dependencies' => ['payments']],
            ['key' => 'payments.stripe', 'parent_key' => 'payments', 'group_key' => 'operations', 'name' => 'Stripe', 'name_ar' => 'سترايب', 'description' => 'International card payments via Stripe.', 'icon' => 'CreditCard', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=methods', 'dependencies' => ['payments']],
            ['key' => 'payments.paypal', 'parent_key' => 'payments', 'group_key' => 'operations', 'name' => 'PayPal', 'name_ar' => 'باي بال', 'description' => 'PayPal Express checkout gateway.', 'icon' => 'CreditCard', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=methods', 'dependencies' => ['payments']],
            ['key' => 'payments.sslcommerz', 'parent_key' => 'payments', 'group_key' => 'operations', 'name' => 'SSLCommerz', 'name_ar' => 'SSLCommerz', 'description' => 'Multi-channel local & international payment gateway.', 'icon' => 'CreditCard', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=methods', 'dependencies' => ['payments']],
            ['key' => 'payments.bkash', 'parent_key' => 'payments', 'group_key' => 'operations', 'name' => 'bKash', 'name_ar' => 'bKash', 'description' => 'bKash tokenized mobile wallet checkout.', 'icon' => 'Smartphone', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=methods', 'dependencies' => ['payments']],
            ['key' => 'payments.nagad', 'parent_key' => 'payments', 'group_key' => 'operations', 'name' => 'Nagad', 'name_ar' => 'Nagad', 'description' => 'Nagad mobile financial service checkout.', 'icon' => 'Smartphone', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/payments?tab=methods', 'dependencies' => ['payments']],

            // ======================== OPERATIONS: SHIPPING & DELIVERY ========================
            ['key' => 'shipping', 'parent_key' => null, 'group_key' => 'operations', 'name' => 'Shipping & Delivery', 'name_ar' => 'الشحن والتوصيل', 'description' => 'Zones, area rates, carriers, pickup points and currency exchange rates.', 'icon' => 'Truck', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/shipping?tab=configuration', 'dependencies' => ['orders']],
            ['key' => 'shipping.carriers', 'parent_key' => 'shipping', 'group_key' => 'operations', 'name' => 'Carriers & Box Pricing', 'name_ar' => 'شركات الشحن والتسعير', 'description' => 'Carrier weight/price ranges and shipping box dimensions.', 'icon' => 'PackageCheck', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/shipping?tab=carriers', 'dependencies' => ['shipping']],
            ['key' => 'shipping.pickup_points', 'parent_key' => 'shipping', 'group_key' => 'operations', 'name' => 'Pickup Points', 'name_ar' => 'نقاط الاستلام', 'description' => 'Self-pickup branches and click-and-collect locations.', 'icon' => 'MapPin', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/shipping?tab=pickup', 'dependencies' => ['shipping']],
            ['key' => 'shipping.currency_rates', 'parent_key' => 'shipping', 'group_key' => 'operations', 'name' => 'Currency & Exchange Rates', 'name_ar' => 'العملات وأسعار الصرف', 'description' => 'Multi-currency conversion (USD, SAR, BDT, EUR) and scheduled rate refresh.', 'icon' => 'Coins', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/settings?tab=currency', 'dependencies' => []],

            // ======================== OPERATIONS: SUPPORT & MESSAGING ========================
            ['key' => 'support_tickets', 'parent_key' => null, 'group_key' => 'operations', 'name' => 'Support & Messaging', 'name_ar' => 'الدعم والمحادثات', 'description' => 'Support tickets, buyer–seller chats and product Q&A.', 'icon' => 'LifeBuoy', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/support?tab=tickets', 'dependencies' => ['customers']],
            ['key' => 'conversations', 'parent_key' => 'support_tickets', 'group_key' => 'operations', 'name' => 'Buyer–Seller Conversations', 'name_ar' => 'محادثات البائع والمشتري', 'description' => 'Direct messaging inbox between customers and sellers.', 'icon' => 'MessageCircle', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/support?tab=conversations', 'dependencies' => ['support_tickets', 'sellers']],
            ['key' => 'product_queries', 'parent_key' => 'support_tickets', 'group_key' => 'operations', 'name' => 'Product Queries (Q&A)', 'name_ar' => 'استفسارات المنتجات', 'description' => 'Pre-purchase questions asked on product detail pages.', 'icon' => 'HelpCircle', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/support?tab=queries', 'dependencies' => ['support_tickets', 'products']],

            // ======================== GROWTH: MARKETING & PROMOTIONS ========================
            ['key' => 'marketing', 'parent_key' => null, 'group_key' => 'growth', 'name' => 'Marketing & Promotions', 'name_ar' => 'التسويق والعروض', 'description' => 'Coupons, flash deals, newsletters and Meta Catalog.', 'icon' => 'Megaphone', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/marketing?tab=flash-deals', 'dependencies' => []],
            ['key' => 'coupons', 'parent_key' => 'marketing', 'group_key' => 'growth', 'name' => 'Coupons & Vouchers', 'name_ar' => 'الكوبونات والقسائم', 'description' => 'Storewide and seller discount voucher codes.', 'icon' => 'Ticket', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/marketing?tab=coupons', 'dependencies' => ['marketing', 'orders']],
            ['key' => 'flash_deals', 'parent_key' => 'marketing', 'group_key' => 'growth', 'name' => 'Flash Deals & Today\'s Deal', 'name_ar' => 'العروض السريعة', 'description' => 'Time-limited countdown sales and daily deals.', 'icon' => 'Flame', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/marketing?tab=flash-deals', 'dependencies' => ['marketing', 'products']],
            ['key' => 'newsletter', 'parent_key' => 'marketing', 'group_key' => 'growth', 'name' => 'Newsletter & Subscribers', 'name_ar' => 'النشرة البريدية', 'description' => 'Email capture forms and subscriber broadcast lists.', 'icon' => 'Mail', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/marketing?tab=subscribers', 'dependencies' => ['marketing']],
            ['key' => 'meta_catalog', 'parent_key' => 'marketing', 'group_key' => 'growth', 'name' => 'Meta / Facebook Catalog Feed', 'name_ar' => 'كتالوج ميتا وفيسبوك', 'description' => 'Automated XML/CSV product feed sync for Meta Commerce.', 'icon' => 'Globe', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/meta-catalog', 'dependencies' => ['marketing', 'products']],

            // ======================== GROWTH: CMS & WEBSITE SETUP ========================
            ['key' => 'website', 'parent_key' => null, 'group_key' => 'growth', 'name' => 'CMS & Website Setup', 'name_ar' => 'إعدادات الموقع والمحتوى', 'description' => 'Homepage, Header, Footer, Auth Layout, CMS Pages, Appearance & Blog.', 'icon' => 'LayoutTemplate', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/website/select-homepage', 'dependencies' => []],
            ['key' => 'cms.pages', 'parent_key' => 'website', 'group_key' => 'growth', 'name' => 'CMS Pages & Tiptap Editor', 'name_ar' => 'صفحات المحتوى والمحرر', 'description' => 'Document-style CMS page builder with revisions and RTL.', 'icon' => 'FileText', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/website/pages', 'dependencies' => ['website']],
            ['key' => 'blog', 'parent_key' => 'website', 'group_key' => 'growth', 'name' => 'Blog & Editorial', 'name_ar' => 'المدونة والمقالات', 'description' => 'Storefront blog posts and editorial categories.', 'icon' => 'BookOpen', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/blogs', 'dependencies' => ['website']],

            // ======================== GROWTH: AI SUITE, REPORTS & INTEGRATIONS ========================
            ['key' => 'ai', 'parent_key' => null, 'group_key' => 'growth', 'name' => 'AI Suite', 'name_ar' => 'مجموعة الذكاء الاصطناعي', 'description' => 'Master switch for Storefront AI Shopping Assistant, Visual Search, Comparison, Compatibility, Voice, Multilingual & Executive Reports.', 'icon' => 'Bot', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai', 'dependencies' => []],
            ['key' => 'ai.assistant', 'parent_key' => 'ai', 'group_key' => 'growth', 'name' => 'Storefront AI Shopping Assistant', 'name_ar' => 'المساعد الذكي للتسوق', 'description' => 'Conversational shopping chat, natural-language product discovery, and grounded recommendations.', 'icon' => 'Sparkles', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai/features', 'dependencies' => ['ai', 'products']],
            ['key' => 'ai.visual_search', 'parent_key' => 'ai', 'group_key' => 'growth', 'name' => 'AI Visual Product Search', 'name_ar' => 'البحث المرئي بالصور', 'description' => 'Upload product photos to identify items and discover catalog matches.', 'icon' => 'Camera', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai/features', 'dependencies' => ['ai', 'products']],
            ['key' => 'ai.compatibility', 'parent_key' => 'ai', 'group_key' => 'growth', 'name' => 'AI Product & Bundle Compatibility', 'name_ar' => 'توافق المنتجات والباقات', 'description' => 'Attribute, category, and bundle compatibility guidance powered by real catalog data.', 'icon' => 'Layers', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai/features', 'dependencies' => ['ai', 'products']],
            ['key' => 'ai.comparison', 'parent_key' => 'ai', 'group_key' => 'growth', 'name' => 'AI Product Comparison', 'name_ar' => 'مقارنة المنتجات بالذكاء الاصطناعي', 'description' => 'Structured side-by-side product spec, price, stock, and warranty comparison.', 'icon' => 'GitCompareArrows', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai/features', 'dependencies' => ['ai', 'products']],
            ['key' => 'ai.voice', 'parent_key' => 'ai', 'group_key' => 'growth', 'name' => 'AI Voice Assistant', 'name_ar' => 'المساعد الصوتي الذكي', 'description' => 'Voice input controls inside the AI shopping workspace.', 'icon' => 'Mic', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai/features', 'dependencies' => ['ai', 'ai.assistant']],
            ['key' => 'ai.multilingual', 'parent_key' => 'ai', 'group_key' => 'growth', 'name' => 'AI Multilingual (EN/BN/AR)', 'name_ar' => 'الذكاء الاصطناعي متعدد اللغات', 'description' => 'Multilingual EN, Bengali, and Arabic RTL AI shopping responses.', 'icon' => 'Globe', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai/features', 'dependencies' => ['ai', 'ai.assistant']],
            ['key' => 'ai.reports', 'parent_key' => 'ai', 'group_key' => 'growth', 'name' => 'AI Executive Reports', 'name_ar' => 'التقارير الذكية', 'description' => 'Automated natural-language BI reporting, templates, and exports.', 'icon' => 'BarChart3', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/ai/reports', 'dependencies' => ['ai', 'reports']],
            ['key' => 'reports', 'parent_key' => null, 'group_key' => 'growth', 'name' => 'Reports & Analytics', 'name_ar' => 'التقارير والتحليلات', 'description' => 'Sales, inventory, search, wishlist and commission reports.', 'icon' => 'BarChart3', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/reports?tab=earnings', 'dependencies' => ['orders', 'products']],
            ['key' => 'integrations', 'parent_key' => null, 'group_key' => 'growth', 'name' => 'Third-Party Integrations', 'name_ar' => 'التكاملات الخارجية', 'description' => 'Social OAuth, Google Analytics/Maps/reCAPTCHA/FCM & Meta Pixel.', 'icon' => 'Plug', 'is_core' => false, 'is_locked' => false, 'feature_status' => 'exists', 'default_on' => true, 'settings_route' => '/admin/settings?tab=social-logins', 'dependencies' => []],
        ];
    }

    /**
     * Upsert the canonical module tree while preserving existing activation states & custom modules,
     * and pruning removed Saudi/Vehicle suites cleanly.
     */
    public static function syncRegistry(): void
    {
        if (!Schema::hasTable('modules')) {
            return;
        }

        // Remove deprecated Saudi & Vehicle suite rows cleanly
        DB::table('modules')
            ->where('key', 'saudi')
            ->orWhere('key', 'like', 'saudi.%')
            ->orWhere('key', 'vehicle')
            ->orWhere('key', 'like', 'vehicle.%')
            ->orWhere('key', 'catalog.classified_auction')
            ->delete();

        $now = now();
        $existing = DB::table('modules')->get()->keyBy('key');
        $order = 1;

        foreach (self::definitions() as $def) {
            $row = $existing->get($def['key']);
            $data = [
                'parent_key' => $def['parent_key'],
                'name' => $def['name'],
                'name_ar' => $def['name_ar'],
                'description' => $def['description'],
                'icon' => $def['icon'],
                'group_key' => $def['group_key'],
                'dependencies' => json_encode($def['dependencies']),
                'version' => '2.1.0',
                'type' => 'builtin',
                'feature_status' => $def['feature_status'],
                'is_core' => $def['is_core'] ? 1 : 0,
                'is_locked' => $def['is_locked'] ? 1 : 0,
                'settings_route' => $def['settings_route'],
                'sort_order' => $order++,
                'updated_at' => $now,
            ];

            if ($row) {
                $activated = $def['is_locked'] ? 1 : (int) $row->activated;
                $data['activated'] = $activated;
                DB::table('modules')->where('key', $def['key'])->update($data);
            } else {
                $data['key'] = $def['key'];
                $data['activated'] = $def['is_locked'] ? 1 : ($def['default_on'] ? 1 : 0);
                $data['created_at'] = $now;
                DB::table('modules')->insert($data);
            }
        }

        self::clearCache();
    }

    public static function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
        Cache::forget('addons');
        if (class_exists(HomepageService::class)) {
            HomepageService::clearCache();
        }
        if (class_exists(PricingService::class)) {
            PricingService::flush();
        }
        if (class_exists(\App\Services\AI\AiConfigService::class)) {
            \App\Services\AI\AiConfigService::clearCache();
        }
    }

    /**
     * Bidirectional mapping between ModuleManager AI module keys and AiFeatureSetting feature_key values.
     *
     * @var array<string, array<int, string>>
     */
    public const AI_MODULE_FEATURE_MAP = [
        'ai.assistant' => ['ai_shopping_assistant', 'ai_parts_assistant'],
        'ai.visual_search' => ['ai_product_identification'],
        'ai.compatibility' => ['ai_product_compatibility', 'ai_vehicle_compatibility'],
        'ai.comparison' => ['ai_product_comparison'],
        'ai.voice' => ['ai_voice_assistant'],
        'ai.multilingual' => ['ai_multilingual_assistant'],
        'ai.reports' => ['ai_report_generator'],
    ];

    public static function aiModulesStatus(): array
    {
        $map = self::enabledMap();
        $out = ['ai' => (bool) ($map['ai'] ?? true)];
        foreach (array_keys(self::AI_MODULE_FEATURE_MAP) as $modKey) {
            $out[$modKey] = $out['ai'] && (bool) ($map[$modKey] ?? true);
        }
        return $out;
    }

    public static function syncAiFeatureStateFromModule(string $moduleKey, bool $enabled, ?User $actor = null): void
    {
        $now = now();
        if ($moduleKey === 'ai' && Schema::hasTable('ai_settings')) {
            DB::table('ai_settings')->updateOrInsert(
                ['key' => 'ai_enabled'],
                [
                    'value' => $enabled ? '1' : '0',
                    'value_type' => 'boolean',
                    'group' => 'general',
                    'updated_by' => $actor?->id,
                    'updated_at' => $now,
                ]
            );
        }

        if (isset(self::AI_MODULE_FEATURE_MAP[$moduleKey]) && Schema::hasTable('ai_feature_settings')) {
            DB::table('ai_feature_settings')
                ->whereIn('feature_key', self::AI_MODULE_FEATURE_MAP[$moduleKey])
                ->update([
                    'is_enabled' => $enabled ? 1 : 0,
                    'updated_by' => $actor?->id,
                    'updated_at' => $now,
                ]);
        }

        if (class_exists(\App\Services\AI\AiConfigService::class)) {
            \App\Services\AI\AiConfigService::clearCache();
        }
    }

    public static function syncModuleActivationFromAi(string $moduleKey, bool $enabled, ?User $actor = null): void
    {
        if (!Schema::hasTable('modules')) {
            return;
        }

        $exists = DB::table('modules')->where('key', $moduleKey)->exists();
        if (!$exists) {
            self::syncRegistry();
        }

        DB::table('modules')->where('key', $moduleKey)->update([
            'activated' => $enabled ? 1 : 0,
            'updated_by' => $actor?->id,
            'updated_at' => now(),
        ]);

        self::clearCache();
    }

    public static function all(): array
    {
        if (!Schema::hasTable('modules')) {
            return [];
        }

        return Cache::remember(self::CACHE_KEY, 300, function () {
            $rows = DB::table('modules')->orderBy('sort_order')->orderBy('id')->get();
            if ($rows->count() < count(self::definitions())) {
                self::syncRegistry();
                $rows = DB::table('modules')->orderBy('sort_order')->orderBy('id')->get();
            }

            return $rows->map(function ($r) {
                $deps = is_string($r->dependencies ?? null) ? json_decode($r->dependencies, true) : ($r->dependencies ?? []);
                return [
                    'id' => (int) $r->id,
                    'key' => (string) $r->key,
                    'parent_key' => $r->parent_key ? (string) $r->parent_key : null,
                    'name' => (string) $r->name,
                    'name_ar' => (string) ($r->name_ar ?? ''),
                    'description' => (string) ($r->description ?? ''),
                    'icon' => (string) ($r->icon ?? 'Puzzle'),
                    'group_key' => (string) ($r->group_key ?? 'commerce'),
                    'type' => (string) ($r->type ?? 'builtin'),
                    'dependencies' => is_array($deps) ? array_values($deps) : [],
                    'version' => (string) ($r->version ?? '1.0.0'),
                    'feature_status' => (string) ($r->feature_status ?? 'exists'),
                    'is_core' => (bool) ($r->is_core ?? false),
                    'is_locked' => (bool) ($r->is_locked ?? $r->is_core ?? false),
                    'activated' => (bool) $r->activated,
                    'previous_activated' => $r->previous_activated === null ? null : (bool) $r->previous_activated,
                    'settings_route' => $r->settings_route ?: null,
                    'sort_order' => (int) ($r->sort_order ?? 0),
                ];
            })->values()->all();
        });
    }

    public static function enabledMap(): array
    {
        $items = self::all();
        $byKey = [];
        foreach ($items as $item) {
            $byKey[$item['key']] = $item;
        }

        $map = [];
        foreach ($items as $item) {
            $enabled = (bool) $item['activated'];
            if ($enabled && !empty($item['parent_key']) && isset($byKey[$item['parent_key']])) {
                $enabled = (bool) $byKey[$item['parent_key']]['activated'];
            }
            $map[$item['key']] = $enabled;
        }

        return $map;
    }

    public static function isEnabled(string $key): bool
    {
        if (config('app.module_enforcement', true) === false) {
            return true;
        }

        $map = self::enabledMap();
        if (!array_key_exists($key, $map)) {
            return true;
        }

        return (bool) $map[$key];
    }

    public static function previewToggle(string $key, bool $target): array
    {
        $all = self::all();
        $byKey = [];
        foreach ($all as $m) {
            $byKey[$m['key']] = $m;
        }

        if (!isset($byKey[$key])) {
            return ['allowed' => false, 'can_toggle' => false, 'reason' => 'Module not found.'];
        }

        $mod = $byKey[$key];
        if (!$target && ($mod['is_locked'] || $mod['is_core'])) {
            return ['allowed' => false, 'can_toggle' => false, 'reason' => 'Core platform modules are locked ON and cannot be disabled.'];
        }

        $childrenAffected = [];
        $dependentsAffected = [];
        $missingDependencies = [];

        if (!$target) {
            foreach ($all as $m) {
                if ($m['parent_key'] === $key && $m['activated']) {
                    $childrenAffected[] = ['key' => $m['key'], 'name' => $m['name']];
                }
                if (in_array($key, $m['dependencies'], true) && $m['activated'] && $m['parent_key'] !== $key) {
                    $dependentsAffected[] = ['key' => $m['key'], 'name' => $m['name']];
                }
            }
        } else {
            if (!empty($mod['parent_key']) && isset($byKey[$mod['parent_key']]) && !$byKey[$mod['parent_key']]['activated']) {
                $missingDependencies[] = ['key' => $mod['parent_key'], 'name' => $byKey[$mod['parent_key']]['name']];
            }
            foreach ($mod['dependencies'] as $depKey) {
                if (isset($byKey[$depKey]) && !$byKey[$depKey]['activated'] && $depKey !== $mod['parent_key']) {
                    $missingDependencies[] = ['key' => $depKey, 'name' => $byKey[$depKey]['name']];
                }
            }
            foreach ($all as $m) {
                if ($m['parent_key'] === $key && ($m['previous_activated'] === true || $m['previous_activated'] === null)) {
                    $childrenAffected[] = ['key' => $m['key'], 'name' => $m['name']];
                }
            }
        }

        $inFlightNote = 'No data will be deleted. Existing pending orders, payment callbacks, and refund requests will continue to finish safely.';

        return [
            'allowed' => true,
            'can_toggle' => true,
            'module' => $mod,
            'target' => $target,
            'affected_children' => $childrenAffected,
            'children_affected' => $childrenAffected,
            'affected_dependents' => $dependentsAffected,
            'dependents_affected' => $dependentsAffected,
            'missing_dependencies' => $missingDependencies,
            'in_flight_note' => $inFlightNote,
        ];
    }

    public static function toggle(string $key, bool $target, ?User $actor = null): array
    {
        $preview = self::previewToggle($key, $target);
        if (!$preview['allowed']) {
            return ['success' => false, 'message' => $preview['reason']];
        }

        if ($target && count($preview['missing_dependencies']) > 0) {
            $names = implode(', ', array_column($preview['missing_dependencies'], 'name'));
            return [
                'success' => false,
                'message' => "Enable required dependencies first: {$names}.",
                'missing_dependencies' => $preview['missing_dependencies'],
            ];
        }

        $all = self::all();
        $now = now();
        $changedKeys = [];

        DB::transaction(function () use ($key, $target, $all, $actor, $now, &$changedKeys) {
            DB::table('modules')->where('key', $key)->update([
                'activated' => $target ? 1 : 0,
                'updated_by' => $actor?->id,
                'updated_at' => $now,
            ]);
            $changedKeys[] = $key;

            if (!$target) {
                foreach ($all as $m) {
                    if ($m['is_locked'] || $m['is_core'] || $m['key'] === $key) {
                        continue;
                    }
                    $isChild = $m['parent_key'] === $key;
                    $isDependent = in_array($key, $m['dependencies'], true);
                    if ($isChild || ($isDependent && $m['activated'])) {
                        DB::table('modules')->where('key', $m['key'])->update([
                            'previous_activated' => $m['activated'] ? 1 : 0,
                            'activated' => 0,
                            'updated_by' => $actor?->id,
                            'updated_at' => $now,
                        ]);
                        $changedKeys[] = $m['key'];
                    }
                }
            } else {
                foreach ($all as $m) {
                    if ($m['parent_key'] === $key) {
                        $restore = $m['previous_activated'] === null ? ($m['activated'] ? 1 : 0) : ($m['previous_activated'] ? 1 : 0);
                        DB::table('modules')->where('key', $m['key'])->update([
                            'activated' => $restore,
                            'previous_activated' => null,
                            'updated_by' => $actor?->id,
                            'updated_at' => $now,
                        ]);
                        if ($restore) {
                            $changedKeys[] = $m['key'];
                        }
                    }
                }
            }

            if (Schema::hasTable('addons')) {
                $addonKeys = [$key];
                if ($key === 'pos') {
                    $addonKeys[] = 'pos_system';
                }
                DB::table('addons')->whereIn('unique_identifier', $addonKeys)->update([
                    'activated' => $target ? 1 : 0,
                ]);
            }

            if ($key === 'ai' || str_starts_with($key, 'ai.')) {
                self::syncAiFeatureStateFromModule($key, $target, $actor);
            }

            if (Schema::hasTable('module_logs')) {
                DB::table('module_logs')->insert([
                    'module_key' => $key,
                    'action' => $target ? 'enabled' : 'disabled',
                    'user_id' => $actor?->id,
                    'user_name' => $actor?->name,
                    'details' => json_encode([
                        'target' => $target,
                        'affected_keys' => array_values(array_unique($changedKeys)),
                    ]),
                    'created_at' => $now,
                ]);
            }
        });

        self::clearCache();

        return [
            'success' => true,
            'key' => $key,
            'activated' => $target,
            'affected_keys' => array_values(array_unique($changedKeys)),
        ];
    }

    public static function createCustom(array $payload, ?User $actor = null): array
    {
        $rawKey = trim((string) ($payload['key'] ?? ''));
        $key = $rawKey !== '' ? strtolower(preg_replace('/[^a-z0-9._-]+/i', '_', $rawKey)) : Str::slug((string) $payload['name'], '_');
        $key = trim($key, '._-');

        if ($key === '') {
            return ['success' => false, 'message' => 'A valid module key is required.'];
        }

        if (DB::table('modules')->where('key', $key)->exists()) {
            return ['success' => false, 'message' => "A module with key '{$key}' already exists."];
        }

        $parentKey = !empty($payload['parent_key']) ? (string) $payload['parent_key'] : null;
        if ($parentKey && !DB::table('modules')->where('key', $parentKey)->exists()) {
            return ['success' => false, 'message' => "Parent module '{$parentKey}' does not exist."];
        }

        $now = now();
        $maxOrder = (int) DB::table('modules')->max('sort_order');
        $deps = array_values(array_filter(array_map('strval', (array) ($payload['dependencies'] ?? []))));
        if ($parentKey && !in_array($parentKey, $deps, true)) {
            $deps[] = $parentKey;
        }

        DB::table('modules')->insert([
            'key' => $key,
            'parent_key' => $parentKey,
            'name' => trim((string) $payload['name']),
            'name_ar' => trim((string) ($payload['name_ar'] ?? '')),
            'description' => trim((string) ($payload['description'] ?? '')),
            'icon' => trim((string) ($payload['icon'] ?? 'Puzzle')) ?: 'Puzzle',
            'group_key' => in_array($payload['group_key'] ?? 'custom', ['commerce', 'operations', 'growth', 'custom'], true)
                ? (string) $payload['group_key']
                : 'custom',
            'dependencies' => json_encode($deps),
            'version' => trim((string) ($payload['version'] ?? '1.0.0')) ?: '1.0.0',
            'type' => 'custom',
            'feature_status' => 'exists',
            'is_core' => 0,
            'is_locked' => 0,
            'activated' => !empty($payload['activated']) ? 1 : 0,
            'settings_route' => !empty($payload['settings_route']) ? trim((string) $payload['settings_route']) : null,
            'sort_order' => $maxOrder + 1,
            'updated_by' => $actor?->id,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        if (Schema::hasTable('module_logs')) {
            DB::table('module_logs')->insert([
                'module_key' => $key,
                'action' => 'created',
                'user_id' => $actor?->id,
                'user_name' => $actor?->name,
                'details' => json_encode(['name' => $payload['name'], 'parent_key' => $parentKey]),
                'created_at' => $now,
            ]);
        }

        self::clearCache();
        return ['success' => true, 'key' => $key];
    }

    public static function updateCustom(string $key, array $payload, ?User $actor = null): array
    {
        $row = DB::table('modules')->where('key', $key)->first();
        if (!$row) {
            return ['success' => false, 'message' => 'Module not found.'];
        }
        if (($row->type ?? 'builtin') !== 'custom') {
            return ['success' => false, 'message' => 'Only custom modules can be edited.'];
        }

        $deps = array_values(array_filter(array_map('strval', (array) ($payload['dependencies'] ?? []))));
        $now = now();

        DB::table('modules')->where('key', $key)->update([
            'name' => trim((string) ($payload['name'] ?? $row->name)),
            'name_ar' => trim((string) ($payload['name_ar'] ?? $row->name_ar ?? '')),
            'description' => trim((string) ($payload['description'] ?? $row->description ?? '')),
            'icon' => trim((string) ($payload['icon'] ?? $row->icon ?? 'Puzzle')) ?: 'Puzzle',
            'group_key' => in_array($payload['group_key'] ?? $row->group_key, ['commerce', 'operations', 'growth', 'custom'], true)
                ? (string) ($payload['group_key'] ?? $row->group_key)
                : (string) $row->group_key,
            'dependencies' => json_encode($deps),
            'settings_route' => array_key_exists('settings_route', $payload)
                ? (trim((string) $payload['settings_route']) ?: null)
                : $row->settings_route,
            'updated_by' => $actor?->id,
            'updated_at' => $now,
        ]);

        if (Schema::hasTable('module_logs')) {
            DB::table('module_logs')->insert([
                'module_key' => $key,
                'action' => 'updated',
                'user_id' => $actor?->id,
                'user_name' => $actor?->name,
                'details' => json_encode(['name' => $payload['name'] ?? $row->name]),
                'created_at' => $now,
            ]);
        }

        self::clearCache();
        return ['success' => true, 'key' => $key];
    }

    public static function deleteCustom(string $key, ?User $actor = null): array
    {
        $row = DB::table('modules')->where('key', $key)->first();
        if (!$row) {
            return ['success' => false, 'message' => 'Module not found.'];
        }
        if (($row->type ?? 'builtin') !== 'custom' || (bool) ($row->is_core ?? false)) {
            return ['success' => false, 'message' => 'Built-in and core modules cannot be deleted.'];
        }

        DB::transaction(function () use ($key, $row, $actor) {
            // Re-parent any custom children to top-level before deleting
            DB::table('modules')->where('parent_key', $key)->update(['parent_key' => null]);
            DB::table('modules')->where('key', $key)->delete();

            if (Schema::hasTable('module_logs')) {
                DB::table('module_logs')->insert([
                    'module_key' => $key,
                    'action' => 'deleted',
                    'user_id' => $actor?->id,
                    'user_name' => $actor?->name,
                    'details' => json_encode(['name' => $row->name]),
                    'created_at' => now(),
                ]);
            }
        });

        self::clearCache();
        return ['success' => true, 'key' => $key];
    }
}
