import React from "react";
import {
  BarChart3,
  BookOpen,
  Bot,
  Box,
  Coins,
  CreditCard,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  Megaphone,
  Package,
  Server,
  Settings,
  Shield,
  ShoppingCart,
  Store,
  Truck,
  Users,
  UsersRound,
} from "lucide-react";
import { hrefIsCurrent, pathnameInModule, splitHref } from "@/config/admin-nav-matching";

export type AdminModuleId =
  | "dashboard"
  | "orders"
  | "products"
  | "customers"
  | "sellers"
  | "marketing"
  | "reports"
  | "settings"
  | "ai";

export type TabShadeGroup = 1 | 2 | 3 | 4 | 5;

export interface AdminNavPill {
  id: string;
  href: string;
  label: string;
  badge?: number;
  group?: TabShadeGroup;
  matchPrefix?: boolean;
}

export interface AdminNavMain {
  id: string;
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  children: AdminNavPill[];
}

export interface AdminNavModule {
  id: AdminModuleId;
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  badgeTone?: "default" | "danger" | "warning";
  inSidebar: boolean;
  mains: AdminNavMain[];
}

export interface AdminNavKpis {
  pending_orders?: number;
  pending_products?: number;
  pending_sellers?: number;
  pending_b2b?: number;
  pending_rfqs?: number;
  pending_withdrawals?: number;
}

export interface ResolvedNavContext {
  module: AdminNavModule;
  main: AdminNavMain;
  pill: AdminNavPill | null;
}

const ico = (Icon: React.ComponentType<{ className?: string }>) =>
  React.createElement(Icon, { className: "h-4 w-4" });

export function buildAdminNavRegistry(isArabic: boolean, k?: AdminNavKpis): AdminNavModule[] {
  const pendingOrders = k?.pending_orders || 0;
  const pendingProducts = k?.pending_products || 0;
  const pendingSellers = k?.pending_sellers || 0;
  const pendingB2b = k?.pending_b2b || 0;
  const pendingRfqs = k?.pending_rfqs || 0;
  const pendingWithdrawals = k?.pending_withdrawals || 0;

  return [
    {
      id: "dashboard",
      href: "/admin/dashboard",
      label: isArabic ? "لوحة التحكم" : "Dashboard",
      icon: ico(LayoutDashboard),
      inSidebar: true,
      mains: [
        {
          id: "dashboard",
          href: "/admin/dashboard",
          label: isArabic ? "لوحة التحكم" : "Dashboard",
          icon: ico(LayoutDashboard),
          children: [],
        },
      ],
    },
    {
      id: "orders",
      href: "/admin/orders",
      label: isArabic ? "الطلبات" : "Orders",
      icon: ico(Package),
      badge: pendingOrders || undefined,
      badgeTone: "danger",
      inSidebar: true,
      mains: [
        {
          id: "sales",
          href: "/admin/orders",
          label: isArabic ? "المبيعات والطلبات" : "Sales",
          icon: ico(Package),
          badge: pendingOrders || undefined,
          children: [
            { id: "orders-all", href: "/admin/orders", label: isArabic ? "جميع الطلبات" : "All Orders", badge: pendingOrders || undefined, group: 1 },
            { id: "orders-inhouse", href: "/admin/orders?source=inhouse", label: isArabic ? "طلبات المتجر" : "Inhouse Orders", group: 2 },
            { id: "orders-seller", href: "/admin/orders?source=seller", label: isArabic ? "طلبات الموردين" : "Seller Orders", group: 3 },
            { id: "orders-unpaid", href: "/admin/orders?payment_status=unpaid", label: isArabic ? "الطلبات غير المدفوعة" : "Unpaid Orders", group: 4 },
          ],
        },
      ],
    },
    {
      id: "products",
      href: "/admin/products",
      label: isArabic ? "المنتجات" : "Products",
      icon: ico(Box),
      badge: pendingProducts || undefined,
      badgeTone: "warning",
      inSidebar: true,
      mains: [
        {
          id: "products-catalog",
          href: "/admin/products",
          label: isArabic ? "المنتجات" : "Products",
          icon: ico(Box),
          badge: pendingProducts || undefined,
          children: [
            { id: "prod-create", href: "/admin/products/create", label: isArabic ? "إضافة منتج جديد" : "Add New Product", group: 1 },
            { id: "prod-all", href: "/admin/products", label: isArabic ? "جميع المنتجات" : "All Products", group: 1 },
            { id: "prod-inhouse", href: "/admin/products?added_by=admin", label: isArabic ? "منتجات المتجر" : "In House Products", group: 1 },
            { id: "prod-seller", href: "/admin/products?added_by=seller", label: isArabic ? "منتجات الموردين" : "Seller Products", group: 1 },
            { id: "prod-categories", href: "/admin/categories", label: isArabic ? "الأقسام" : "Category", group: 2 },
            { id: "prod-discounts", href: "/admin/categories/discounts", label: isArabic ? "خصومات الأقسام" : "Category Based Discount", group: 2 },
            { id: "prod-brands", href: "/admin/brands", label: isArabic ? "الماركات" : "Brand", group: 2 },
            { id: "prod-attributes", href: "/admin/attributes", label: isArabic ? "الخصائص والألوان" : "Attributes & Colors", group: 2 },
            { id: "prod-reviews", href: "/admin/reviews", label: isArabic ? "تقييمات المنتجات" : "Product Reviews", group: 4 },
            { id: "prod-vehicles", href: "/admin/vehicles", label: isArabic ? "توافق المركبات" : "Vehicle Fitment", group: 4 },
            { id: "prod-import", href: "/admin/products/bulk-import", label: isArabic ? "استيراد جماعي" : "Bulk Import", group: 5 },
            { id: "prod-export", href: "/admin/products/bulk-export", label: isArabic ? "تصدير جماعي" : "Bulk Export", group: 5 },
            { id: "prod-meta", href: "/admin/meta-catalog", label: isArabic ? "كتالوج ميتا" : "Meta Catalog Feed", group: 5 },
          ],
        },
        {
          id: "wholesale-products",
          href: "/admin/wholesale-products/all",
          label: isArabic ? "منتجات الجملة" : "Wholesale Products",
          icon: ico(ShoppingCart),
          children: [
            { id: "ws-create", href: "/admin/wholesale-product/create", label: isArabic ? "إضافة منتج جملة" : "Add New Wholesale Product", group: 1 },
            { id: "ws-all", href: "/admin/wholesale-products/all", label: isArabic ? "كل منتجات الجملة" : "All Wholesale Products", group: 1 },
            { id: "ws-inhouse", href: "/admin/wholesale-products/in-house", label: isArabic ? "جملة المتجر" : "In House Wholesale Products", group: 2 },
            { id: "ws-seller", href: "/admin/wholesale-products/seller", label: isArabic ? "جملة الموردين" : "Seller Wholesale Products", group: 3 },
          ],
        },
      ],
    },
    {
      id: "customers",
      href: "/admin/customers",
      label: isArabic ? "العملاء" : "Customers",
      icon: ico(Users),
      badge: pendingB2b + pendingRfqs || undefined,
      badgeTone: "warning",
      inSidebar: true,
      mains: [
        {
          id: "customers-main",
          href: "/admin/customers",
          label: isArabic ? "العملاء والأعمال" : "Customers",
          icon: ico(Users),
          badge: pendingB2b + pendingRfqs || undefined,
          children: [
            { id: "cust-list", href: "/admin/customers", label: isArabic ? "قائمة العملاء" : "Customer List", group: 1 },
            { id: "cust-b2b", href: "/admin/sparegate/b2b?tab=accounts", label: isArabic ? "حسابات B2B والمجموعات" : "B2B Accounts & Groups", badge: pendingB2b || undefined, group: 2 },
            { id: "cust-rfqs", href: "/admin/sparegate/b2b?tab=rfqs", label: isArabic ? "طلبات التسعير RFQ" : "RFQ Requests", badge: pendingRfqs || undefined, group: 3 },
            { id: "cust-b2b-all", href: "/admin/sparegate/b2b?tab=all", label: isArabic ? "عرض B2B الشامل" : "B2B Combined View", group: 4 },
          ],
        },
        {
          id: "support-main",
          href: "/admin/support?tab=tickets",
          label: isArabic ? "الدعم الفني" : "Support",
          icon: ico(LifeBuoy),
          children: [
            { id: "sup-tickets", href: "/admin/support?tab=tickets", label: isArabic ? "التذاكر" : "Ticket", group: 1 },
            { id: "sup-conv", href: "/admin/support?tab=conversations", label: isArabic ? "محادثات المنتجات" : "Product Conversations", group: 2 },
            { id: "sup-queries", href: "/admin/support?tab=queries", label: isArabic ? "استفسارات المنتجات" : "Product Queries", group: 3 },
            { id: "sup-contacts", href: "/admin/support?tab=contacts", label: isArabic ? "رسائل التواصل" : "Contacts", group: 4 },
          ],
        },
      ],
    },
    {
      id: "sellers",
      href: "/admin/sellers",
      label: isArabic ? "الموردون" : "Sellers",
      icon: ico(Store),
      badge: pendingSellers + pendingWithdrawals || undefined,
      badgeTone: "warning",
      inSidebar: true,
      mains: [
        {
          id: "sellers-main",
          href: "/admin/sellers",
          label: isArabic ? "الموردون" : "Sellers",
          icon: ico(Store),
          badge: pendingSellers + pendingWithdrawals || undefined,
          children: [
            { id: "sel-all", href: "/admin/sellers", label: isArabic ? "جميع الموردين" : "All Seller", group: 1 },
            { id: "sel-applied", href: "/admin/sellers?tab=applied", label: isArabic ? "الموردون المتقدمون" : "Applied Seller", badge: pendingSellers || undefined, group: 1 },
            { id: "sel-rating", href: "/admin/sellers?tab=rating-followers", label: isArabic ? "التقييم والمتابعون" : "Seller Rating & Followers", group: 2 },
            { id: "sel-payouts", href: "/admin/sellers?tab=payouts", label: isArabic ? "المدفوعات" : "Payouts", group: 3 },
            { id: "sel-payout-req", href: "/admin/sellers?tab=payout-requests", label: isArabic ? "طلبات السحب" : "Payout Requests", badge: pendingWithdrawals || undefined, group: 3 },
            { id: "sel-comm", href: "/admin/sellers?tab=commission", label: isArabic ? "عمولة الموردين" : "Seller Commission", group: 4 },
            { id: "sel-seller-comm", href: "/admin/sellers?tab=seller-commission", label: isArabic ? "عمولة حسب المورد" : "Seller Based Commission", group: 4 },
            { id: "sel-type-comm", href: "/admin/sellers?tab=seller-type-commission", label: isArabic ? "عمولة حسب نوع المورد" : "Seller Type Based Commission", group: 4 },
            { id: "sel-cat-comm", href: "/admin/sellers?tab=category-commission", label: isArabic ? "عمولة حسب الفئة" : "Category Based Commission", group: 4 },
            { id: "sel-verif", href: "/admin/sellers?tab=verification-form", label: isArabic ? "نموذج توثيق المورد" : "Seller Verification Form", group: 5 },
          ],
        },
      ],
    },
    {
      id: "marketing",
      href: "/admin/marketing",
      label: isArabic ? "التسويق" : "Marketing",
      icon: ico(Megaphone),
      inSidebar: true,
      mains: [
        {
          id: "marketing-main",
          href: "/admin/marketing?tab=flash-deals",
          label: isArabic ? "التسويق" : "Marketing",
          icon: ico(Megaphone),
          children: [
            { id: "mkt-flash", href: "/admin/marketing?tab=flash-deals", label: isArabic ? "العروض السريعة" : "Flash Deals", group: 1 },
            { id: "mkt-coupons", href: "/admin/marketing?tab=coupons", label: isArabic ? "الكوبونات" : "Coupons", group: 2 },
            { id: "mkt-subs", href: "/admin/marketing?tab=subscribers", label: isArabic ? "المشتركون" : "Subscribers", group: 3 },
          ],
        },
        {
          id: "affiliate-main",
          href: "/admin/addons?tab=affiliate",
          label: isArabic ? "نظام التسويق بالعمولة" : "Affiliate System",
          icon: ico(UsersRound),
          children: [
            { id: "aff-config", href: "/admin/addons?tab=affiliate", label: isArabic ? "إعدادات العمولة" : "Affiliate Configurations", group: 1 },
            { id: "aff-users", href: "/admin/addons?tab=affiliate-users", label: isArabic ? "المسوقون" : "Affiliate Users", group: 2 },
          ],
        },
        {
          id: "club-point-main",
          href: "/admin/addons?tab=club-points",
          label: isArabic ? "نظام النقاط" : "Club Point System",
          icon: ico(Coins),
          children: [
            { id: "cp-config", href: "/admin/addons?tab=club-points", label: isArabic ? "إعدادات النقاط" : "Club Point Configurations", group: 1 },
            { id: "cp-users", href: "/admin/addons?tab=user-points", label: isArabic ? "نقاط العملاء" : "User Points", group: 2 },
          ],
        },
        {
          id: "blog-main",
          href: "/admin/blogs",
          label: isArabic ? "نظام المدونة" : "Blog System",
          icon: ico(BookOpen),
          children: [
            { id: "blog-posts", href: "/admin/blogs", label: isArabic ? "جميع المقالات" : "All Posts", group: 1 },
            { id: "blog-cats", href: "/admin/blogs?tab=categories", label: isArabic ? "تصنيفات المدونة" : "Categories", group: 2 },
          ],
        },
      ],
    },
    {
      id: "reports",
      href: "/admin/reports?tab=earnings",
      label: isArabic ? "التقارير" : "Reports",
      icon: ico(BarChart3),
      inSidebar: true,
      mains: [
        {
          id: "reports-main",
          href: "/admin/reports?tab=earnings",
          label: isArabic ? "التقارير" : "Reports",
          icon: ico(BarChart3),
          children: [
            { id: "rep-earnings", href: "/admin/reports?tab=earnings", label: isArabic ? "تقرير الأرباح والمدفوعات" : "Earning Report", group: 1 },
            { id: "rep-inhouse", href: "/admin/reports?tab=inhouse", label: isArabic ? "مبيعات المتجر" : "In House Product Sale", group: 2 },
            { id: "rep-sellers", href: "/admin/reports?tab=sellers", label: isArabic ? "مبيعات الموردين" : "Seller Product Sale", group: 2 },
            { id: "rep-stock", href: "/admin/reports?tab=stock", label: isArabic ? "مخزون المنتجات" : "Products Stock", group: 3 },
            { id: "rep-wishlist", href: "/admin/reports?tab=wishlist", label: isArabic ? "قائمة الأمنيات" : "Products Wishlist", group: 3 },
            { id: "rep-searches", href: "/admin/reports?tab=searches", label: isArabic ? "عمليات بحث المستخدمين" : "User Searches", group: 4 },
            { id: "rep-commission", href: "/admin/reports?tab=commission", label: isArabic ? "سجل العمولات" : "Commission History", group: 4 },
            { id: "rep-orders", href: "/admin/reports?tab=orders", label: isArabic ? "تحليلات الطلبات والعملاء" : "Orders & Revenue Analytics", group: 5 },
          ],
        },
      ],
    },
    {
      id: "settings",
      href: "/admin/languages",
      label: isArabic ? "الإعدادات" : "Settings",
      icon: ico(Settings),
      inSidebar: true,
      mains: [
        {
          id: "setup-main",
          href: "/admin/languages",
          label: isArabic ? "الإعدادات والتهيئة" : "Setup & Configurations",
          icon: ico(Settings),
          children: [
            { id: "set-languages", href: "/admin/languages", label: isArabic ? "اللغات" : "Languages", group: 1 },
            { id: "set-currency", href: "/admin/settings?tab=currency", label: isArabic ? "العملات" : "Currency", group: 1 },
            { id: "set-tax", href: "/admin/settings?tab=tax", label: isArabic ? "الضريبة والقيمة المضافة" : "Vat & TAX", group: 1 },
            { id: "set-smtp", href: "/admin/settings?tab=smtp", label: isArabic ? "إعدادات SMTP" : "SMTP Settings", group: 2 },
            { id: "set-order", href: "/admin/settings?tab=order-configuration", label: isArabic ? "إعدادات الطلبات" : "Order Configuration", group: 2 },
            { id: "set-fs", href: "/admin/settings?tab=file-system", label: isArabic ? "نظام الملفات والكاش" : "File System & Cache Configuration", group: 3 },
            { id: "set-social", href: "/admin/settings?tab=social-logins", label: isArabic ? "تسجيل الدخول الاجتماعي" : "Social media Logins", group: 4 },
            { id: "set-fb", href: "/admin/settings?tab=facebook", label: isArabic ? "فيسبوك" : "Facebook", group: 4 },
            { id: "set-google", href: "/admin/settings?tab=google", label: isArabic ? "جوجل" : "Google", group: 4 },
            { id: "set-general", href: "/admin/settings?tab=general", label: isArabic ? "الإعدادات العامة" : "General Configuration", group: 5 },
          ],
        },
        {
          id: "payments-main",
          href: "/admin/payments?tab=methods",
          label: isArabic ? "بوابات الدفع" : "Payment Gateways",
          icon: ico(CreditCard),
          children: [
            { id: "pay-methods", href: "/admin/payments?tab=methods", label: isArabic ? "طرق الدفع" : "Payment Methods", group: 1 },
            { id: "pay-other", href: "/admin/payments?tab=other", label: isArabic ? "بوابات دولية أخرى" : "Other Gateways", group: 2 },
            { id: "pay-offline", href: "/admin/payments?tab=offline", label: isArabic ? "الدفع اليدوي والبنكي" : "Offline Payment System", group: 3 },
            { id: "pay-curr", href: "/admin/payments?tab=currencies", label: isArabic ? "العملات" : "Currencies", group: 4 },
            { id: "pay-vat", href: "/admin/payments?tab=vat", label: isArabic ? "ضريبة القيمة المضافة" : "VAT & Tax", group: 5 },
          ],
        },
        {
          id: "shipping-main",
          href: "/admin/shipping?tab=providers",
          label: isArabic ? "الشحن" : "Shipping",
          icon: ico(Truck),
          children: [
            { id: "ship-providers", href: "/admin/shipping?tab=providers", label: isArabic ? "مزودو الشحن" : "Shipping Providers", group: 1 },
            { id: "ship-zones", href: "/admin/shipping?tab=zones", label: isArabic ? "مناطق الشحن" : "Shipping Zones", group: 2 },
            { id: "ship-carriers", href: "/admin/shipping?tab=carriers", label: isArabic ? "شركات الشحن" : "Shipping Carriers", group: 2 },
            { id: "ship-config", href: "/admin/shipping?tab=configuration", label: isArabic ? "إعدادات الشحن" : "Shipping Configuration", group: 3 },
            { id: "ship-strategy", href: "/admin/shipping?tab=strategy", label: isArabic ? "اختيار طريقة الشحن" : "Select Shipping Method", group: 3 },
            { id: "ship-countries", href: "/admin/shipping?tab=countries", label: isArabic ? "دول الشحن" : "Shipping Countries", group: 4 },
            { id: "ship-pickup", href: "/admin/shipping?tab=pickup", label: isArabic ? "نقاط الاستلام" : "Pickup Points", group: 5 },
          ],
        },
        {
          id: "website-main",
          href: "/admin/website/select-homepage",
          label: isArabic ? "إعداد الموقع" : "Website Setup",
          icon: ico(LayoutTemplate),
          children: [
            { id: "web-select-home", href: "/admin/website/select-homepage", label: isArabic ? "اختيار الصفحة الرئيسية" : "Select Homepage", group: 1 },
            { id: "web-select-header", href: "/admin/website/select-header", label: isArabic ? "اختيار الهيدر" : "Select Header", group: 1 },
            { id: "web-sg-home", href: "/admin/sparegate/homepage", label: isArabic ? "الصفحة الرئيسية لسبيرجيت" : "Sparegate Homepage", group: 1 },
            { id: "web-home-settings", href: "/admin/website/homepage-settings", label: isArabic ? "إعدادات الصفحة الرئيسية" : "Homepage Settings", group: 2 },
            { id: "web-auth", href: "/admin/website/auth-layout", label: isArabic ? "تخطيط المصادقة" : "Authentication Layout", group: 2 },
            { id: "web-header", href: "/admin/website/header", label: isArabic ? "إعدادات الهيدر" : "Header Settings", group: 3 },
            { id: "web-header-menu", href: "/admin/website/header-menu", label: isArabic ? "قائمة الهيدر" : "Header Menu", group: 3 },
            { id: "web-footer", href: "/admin/website/footer", label: isArabic ? "تذييل الموقع" : "Footer", group: 4 },
            { id: "web-pages", href: "/admin/website/pages", label: isArabic ? "الصفحات" : "Pages", group: 4 },
            { id: "web-appearance", href: "/admin/website/appearance", label: isArabic ? "المظهر" : "Appearance", group: 5 },
          ],
        },
        {
          id: "staff-main",
          href: "/admin/staff",
          label: isArabic ? "الموظفون" : "Staffs",
          icon: ico(Shield),
          children: [
            { id: "staff-all", href: "/admin/staff", label: isArabic ? "جميع الموظفين" : "All Staffs", group: 1 },
            { id: "staff-roles", href: "/admin/staff?tab=roles", label: isArabic ? "صلاحيات الموظفين" : "Staff Permissions", group: 2 },
          ],
        },
        {
          id: "system-main",
          href: "/admin/settings?tab=system",
          label: isArabic ? "النظام" : "System",
          icon: ico(Server),
          children: [
            { id: "sys-status", href: "/admin/settings?tab=system", label: isArabic ? "حالة الخادم والكاش" : "Server Status & Cache", group: 1 },
            { id: "sys-addons", href: "/admin/addons", label: isArabic ? "الإضافات" : "Addons Manager", group: 2 },
          ],
        },
        {
          id: "uploads-main",
          href: "/admin/uploads",
          label: isArabic ? "الملفات المرفوعة" : "Uploaded Files",
          icon: ico(ImageIcon),
          children: [
            { id: "uploads-all", href: "/admin/uploads", label: isArabic ? "الملفات المرفوعة" : "Uploaded Files", group: 1 },
          ],
        },
      ],
    },
    {
      id: "ai",
      href: "/admin/ai",
      label: isArabic ? "الذكاء الاصطناعي" : "AI Management",
      icon: ico(Bot),
      inSidebar: false,
      mains: [
        {
          id: "ai-main",
          href: "/admin/ai",
          label: isArabic ? "إدارة الذكاء الاصطناعي" : "AI Management",
          icon: ico(Bot),
          children: [
            { id: "ai-dashboard", href: "/admin/ai", label: isArabic ? "لوحة الذكاء الاصطناعي" : "AI Dashboard", group: 1 },
            { id: "ai-conv", href: "/admin/ai/conversations", label: isArabic ? "سجل المحادثات" : "AI Chat History", group: 1, matchPrefix: true },
            { id: "ai-reports", href: "/admin/ai/reports", label: isArabic ? "مولد التقارير" : "AI Report Generator", group: 2 },
            { id: "ai-rep-hist", href: "/admin/ai/reports/history", label: isArabic ? "سجل التقارير" : "AI Report History", group: 2 },
            { id: "ai-rep-tpl", href: "/admin/ai/reports/templates", label: isArabic ? "قوالب التقارير" : "Saved Report Templates", group: 2 },
            { id: "ai-providers", href: "/admin/ai/providers", label: isArabic ? "المزودون" : "Provider Settings", group: 3 },
            { id: "ai-models", href: "/admin/ai/models", label: isArabic ? "النماذج" : "Model Management", group: 3 },
            { id: "ai-features", href: "/admin/ai/features", label: isArabic ? "تكوين الميزات" : "AI Feature Configuration", group: 3 },
            { id: "ai-prompts", href: "/admin/ai/prompts", label: isArabic ? "التوجيهات (Prompts)" : "Prompt Management", group: 4 },
            { id: "ai-usage", href: "/admin/ai/usage", label: isArabic ? "الاستخدام والتحليلات" : "Usage & Analytics", group: 4 },
            { id: "ai-logs", href: "/admin/ai/logs", label: isArabic ? "سجلات API" : "API Logs", group: 4 },
            { id: "ai-costs", href: "/admin/ai/costs", label: isArabic ? "التكاليف والميزانية" : "Cost Management", group: 5 },
            { id: "ai-safety", href: "/admin/ai/safety", label: isArabic ? "إعدادات السلامة" : "Safety Configuration", group: 5 },
          ],
        },
      ],
    },
  ];
}

export function pillIsCurrent(pill: AdminNavPill, pathname: string, search: string): boolean {
  if (pill.id === "ai-dashboard") {
    return pathname === "/admin/ai";
  }
  if (pill.id === "ai-reports") {
    return (
      pathname === "/admin/ai/reports" ||
      (pathname.startsWith("/admin/ai/reports/") &&
        !pathname.startsWith("/admin/ai/reports/history") &&
        !pathname.startsWith("/admin/ai/reports/templates"))
    );
  }
  if (pill.matchPrefix) {
    return pathname === pill.href || pathname.startsWith(`${pill.href}/`);
  }
  return hrefIsCurrent(pill.href, pathname, search);
}

export function resolveNavContext(
  pathname: string,
  search: string,
  registry: AdminNavModule[]
): ResolvedNavContext {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const tab = params.get("tab") || "";
  const findMod = (id: AdminModuleId) => registry.find((m) => m.id === id) || registry[0];
  const findMain = (mod: AdminNavModule, id: string) => mod.mains.find((m) => m.id === id) || mod.mains[0];

  // Explicit /admin/addons routing rules (#3)
  if (pathname === "/admin/addons" || pathname.startsWith("/admin/addons/")) {
    if (tab.startsWith("affiliate")) {
      const mod = findMod("marketing");
      const main = findMain(mod, "affiliate-main");
      const pill = main.children.find((c) => pillIsCurrent(c, pathname, search)) || main.children[0] || null;
      return { module: mod, main, pill };
    }
    if (tab.startsWith("club-points") || tab === "user-points") {
      const mod = findMod("marketing");
      const main = findMain(mod, "club-point-main");
      const pill = main.children.find((c) => pillIsCurrent(c, pathname, search)) || main.children[0] || null;
      return { module: mod, main, pill };
    }
    const mod = findMod("settings");
    const main = findMain(mod, "system-main");
    const pill = main.children.find((c) => c.id === "sys-addons") || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Explicit /admin/settings?tab=system -> Settings / System
  if (pathname === "/admin/settings" && tab === "system") {
    const mod = findMod("settings");
    const main = findMain(mod, "system-main");
    const pill = main.children.find((c) => c.id === "sys-status") || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Explicit AI module
  if (pathnameInModule(pathname, "/admin/ai")) {
    const mod = findMod("ai");
    const main = mod.mains[0];
    const pill = main.children.find((c) => pillIsCurrent(c, pathname, search)) || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Exact pill match (path + query)
  for (const mod of registry) {
    for (const main of mod.mains) {
      for (const pill of main.children) {
        if (pillIsCurrent(pill, pathname, search)) {
          return { module: mod, main, pill };
        }
      }
    }
  }

  // Fallback: base path match on pills or mains (handles detail routes like /admin/orders/[id], /admin/products/[id]/edit, /admin/sellers/[id], bare /admin/reports, bare /admin/marketing, bare /admin/settings)
  for (const mod of registry) {
    for (const main of mod.mains) {
      const mainBase = splitHref(main.href).path;
      if (pathname === mainBase || (mainBase !== "/" && pathname.startsWith(`${mainBase}/`))) {
        const defaultPill = main.children[0] || null;
        return { module: mod, main, pill: defaultPill };
      }
      for (const pill of main.children) {
        const pillBase = splitHref(pill.href).path;
        if (pathname === pillBase || (pillBase !== "/" && pathname.startsWith(`${pillBase}/`))) {
          return { module: mod, main, pill };
        }
      }
    }
  }

  const dash = findMod("dashboard");
  return { module: dash, main: dash.mains[0], pill: null };
}
