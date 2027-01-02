import React from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Coins,
  CreditCard,
  FileText,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  Megaphone,
  Package,
  Server,
  Settings,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Store,
  Truck,
  Users,
  UsersRound,
} from "lucide-react";
import { hrefIsCurrent, pathnameInModule, splitHref } from "@/config/admin-nav-matching";
import { tr } from "@/lib/i18n";

export type AdminModuleId =
  | "dashboard"
  | "orders"
  | "products"
  | "customers"
  | "sellers"
  | "marketing"
  | "reports"
  | "staff"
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
  /** Extra route prefixes that also activate this pill (grouped sibling pages). */
  matchPaths?: string[];
  /** Third-level views shown as a sub-tab row when this pill is active. */
  subs?: AdminNavSub[];
}

export interface AdminNavSub {
  id: string;
  href: string;
  label: string;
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

export function buildAdminNavRegistry(isArabic: boolean, k?: AdminNavKpis, isAdmin = false): AdminNavModule[] {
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
      label: tr("Dashboard"),
      icon: ico(LayoutDashboard),
      inSidebar: true,
      mains: [
        {
          id: "dashboard",
          href: "/admin/dashboard",
          label: tr("Dashboard"),
          icon: ico(LayoutDashboard),
          children: [],
        },
      ],
    },
    {
      id: "orders",
      href: "/admin/orders",
      label: tr("Orders"),
      icon: ico(Package),
      badge: pendingOrders || undefined,
      badgeTone: "danger",
      inSidebar: true,
      mains: [
        {
          id: "sales",
          href: "/admin/orders",
          label: tr("Sales"),
          icon: ico(Package),
          badge: pendingOrders || undefined,
          children: [
            { id: "orders-all", href: "/admin/orders", label: tr("All Orders"), badge: pendingOrders || undefined, group: 1 },
            { id: "orders-inhouse", href: "/admin/orders?source=inhouse", label: tr("Inhouse Orders"), group: 2 },
            { id: "orders-seller", href: "/admin/orders?source=seller", label: tr("Seller Orders"), group: 3 },
            { id: "orders-unpaid", href: "/admin/orders?payment_status=unpaid", label: tr("Unpaid Orders"), group: 4 },
          ],
        },
      ],
    },
    {
      id: "products",
      href: "/admin/products",
      label: tr("Products"),
      icon: ico(ShoppingBag),
      badge: pendingProducts || undefined,
      badgeTone: "warning",
      inSidebar: true,
      mains: [
        {
          id: "products-catalog",
          href: "/admin/products",
          label: tr("Products"),
          icon: ico(ShoppingBag),
          badge: pendingProducts || undefined,
          children: [
            {
              id: "prod-all",
              href: "/admin/products",
              label: tr("Catalog"),
              group: 1,
              subs: [
                { id: "sub-all", href: "/admin/products", label: tr("All Products") },
                { id: "sub-inhouse", href: "/admin/products?added_by=admin", label: tr("In House") },
                { id: "sub-seller", href: "/admin/products?added_by=seller", label: tr("Seller Products") },
                { id: "sub-wholesale", href: "/admin/products?wholesale=1", label: tr("Wholesale-enabled") },
              ],
            },
            { id: "prod-create", href: "/admin/products/create", label: tr("Add New Product"), group: 1 },
            {
              id: "prod-organize",
              href: "/admin/categories",
              label: tr("Organize"),
              group: 2,
              matchPaths: ["/admin/categories", "/admin/brands", "/admin/attributes"],
              subs: [
                { id: "sub-categories", href: "/admin/categories", label: tr("Categories") },
                { id: "sub-discounts", href: "/admin/categories/discounts", label: tr("Category Discounts") },
                { id: "sub-brands", href: "/admin/brands", label: tr("Brands") },
                { id: "sub-attributes", href: "/admin/attributes", label: tr("Attributes & Colors") },
              ],
            },
            { id: "prod-stock", href: "/admin/products/stock", label: tr("Stock"), group: 3, matchPaths: ["/admin/products/stock"] },
            { id: "prod-groups", href: "/admin/group-products", label: tr("Group Products"), group: 3, matchPaths: ["/admin/group-products"] },
            { id: "prod-reviews", href: "/admin/reviews", label: tr("Reviews"), group: 3 },
            {
              id: "prod-data",
              href: "/admin/products/bulk-import",
              label: tr("Import & Export"),
              group: 4,
              matchPaths: ["/admin/products/bulk-import", "/admin/products/bulk-export", "/admin/meta-catalog"],
              subs: [
                { id: "sub-import", href: "/admin/products/bulk-import", label: tr("Bulk Import") },
                { id: "sub-export", href: "/admin/products/bulk-export", label: tr("Bulk Export") },
                { id: "sub-meta", href: "/admin/meta-catalog", label: tr("Meta Catalog Feed") },
              ],
            },
          ],
        },
        {
          id: "wholesale-products",
          href: "/admin/wholesale-products/all",
          label: tr("Wholesale Products"),
          icon: ico(ShoppingCart),
          children: [
            {
              id: "ws-all",
              href: "/admin/wholesale-products/all",
              label: tr("Wholesale Catalog"),
              group: 1,
              matchPaths: ["/admin/wholesale-products"],
              subs: [
                { id: "sub-ws-all", href: "/admin/wholesale-products/all", label: tr("All Wholesale") },
                { id: "sub-ws-inhouse", href: "/admin/wholesale-products/in-house", label: tr("In House") },
                { id: "sub-ws-seller", href: "/admin/wholesale-products/seller", label: tr("Seller") },
              ],
            },
            { id: "ws-create", href: "/admin/wholesale-product/create", label: tr("Add Wholesale Product"), group: 1 },
          ],
        },
      ],
    },
    {
      id: "customers",
      href: "/admin/customers",
      label: tr("Customers"),
      icon: ico(Users),
      badge: pendingB2b + pendingRfqs || undefined,
      badgeTone: "warning",
      inSidebar: true,
      mains: [
        {
          id: "customers-main",
          href: "/admin/customers",
          label: tr("Customers"),
          icon: ico(Users),
          badge: pendingB2b + pendingRfqs || undefined,
          children: [
            { id: "cust-list", href: "/admin/customers", label: tr("Customer List"), group: 1 },
            { id: "cust-b2b", href: "/admin/ecomercenext/b2b?tab=accounts", label: tr("B2B Accounts & Groups"), badge: pendingB2b || undefined, group: 2 },
            { id: "cust-rfqs", href: "/admin/ecomercenext/b2b?tab=rfqs", label: tr("RFQ Requests"), badge: pendingRfqs || undefined, group: 3 },
            { id: "cust-b2b-all", href: "/admin/ecomercenext/b2b?tab=all", label: tr("B2B Combined View"), group: 4 },
          ],
        },
        {
          id: "support-main",
          href: "/admin/support?tab=tickets",
          label: tr("Support"),
          icon: ico(LifeBuoy),
          children: [
            { id: "sup-tickets", href: "/admin/support?tab=tickets", label: tr("Ticket"), group: 1 },
            { id: "sup-conv", href: "/admin/support?tab=conversations", label: tr("Product Conversations"), group: 2 },
            { id: "sup-queries", href: "/admin/support?tab=queries", label: tr("Product Queries"), group: 3 },
            { id: "sup-contacts", href: "/admin/support?tab=contacts", label: tr("Contacts"), group: 4 },
          ],
        },
      ],
    },
    {
      id: "sellers",
      href: "/admin/sellers",
      label: tr("Sellers"),
      icon: ico(Store),
      badge: pendingSellers + pendingWithdrawals || undefined,
      badgeTone: "warning",
      inSidebar: true,
      mains: [
        {
          id: "sellers-main",
          href: "/admin/sellers",
          label: tr("Sellers"),
          icon: ico(Store),
          badge: pendingSellers + pendingWithdrawals || undefined,
          children: [
            { id: "sel-directory", href: "/admin/sellers", label: tr("Sellers Directory"), badge: pendingSellers || undefined, group: 1 },
            { id: "sel-payouts", href: "/admin/sellers?tab=payouts", label: tr("Payouts & Requests"), badge: pendingWithdrawals || undefined, group: 2 },
            { id: "sel-commission", href: "/admin/sellers?tab=commission", label: tr("Commissions"), group: 3 },
            { id: "sel-verif", href: "/admin/sellers?tab=verification-form", label: tr("Verification Form"), group: 4 },
          ],
        },
      ],
    },
    {
      id: "marketing",
      href: "/admin/marketing?tab=flash-deals",
      label: tr("Marketing"),
      icon: ico(Megaphone),
      inSidebar: true,
      mains: [
        {
          id: "marketing-main",
          href: "/admin/marketing?tab=flash-deals",
          label: tr("Marketing"),
          icon: ico(Megaphone),
          children: [
            { id: "mkt-flash", href: "/admin/marketing?tab=flash-deals", label: tr("Flash Deals"), group: 1 },
            { id: "mkt-coupons", href: "/admin/marketing?tab=coupons", label: tr("Coupons"), group: 1 },
            { id: "mkt-subs", href: "/admin/marketing?tab=subscribers", label: tr("Subscribers"), group: 2 },
            { id: "mkt-affiliate", href: "/admin/marketing?tab=affiliate", label: tr("Affiliate System"), group: 3 },
            { id: "mkt-club-points", href: "/admin/marketing?tab=club-points", label: tr("Club Points"), group: 3 },
          ],
        },
        {
          id: "blog-main",
          href: "/admin/blogs?tab=posts",
          label: tr("Blog System"),
          icon: ico(BookOpen),
          children: [
            { id: "blog-posts", href: "/admin/blogs?tab=posts", label: tr("All Posts"), group: 1 },
            { id: "blog-cats", href: "/admin/blogs?tab=categories", label: tr("Categories"), group: 2 },
          ],
        },
      ],
    },
    {
      id: "reports",
      href: "/admin/reports?tab=earnings",
      label: tr("Reports"),
      icon: ico(BarChart3),
      inSidebar: true,
      mains: [
        {
          id: "reports-sales-main",
          href: "/admin/reports?tab=earnings",
          label: tr("Sales"),
          icon: ico(BarChart3),
          children: [
            { id: "rep-earnings", href: "/admin/reports?tab=earnings", label: tr("Earning Report"), group: 1 },
            { id: "rep-orders", href: "/admin/reports?tab=orders", label: tr("Orders & Revenue Analytics"), group: 1 },
            {
              id: "rep-product-sales",
              href: "/admin/reports?tab=inhouse",
              label: tr("Product Sales"),
              group: 2,
              subs: [
                { id: "sub-rep-inhouse", href: "/admin/reports?tab=inhouse", label: tr("In House Product Sale") },
                { id: "sub-rep-sellers", href: "/admin/reports?tab=sellers", label: tr("Seller Product Sale") },
              ],
            },
            { id: "rep-commission", href: "/admin/reports?tab=commission", label: tr("Commission History"), group: 2 },
          ],
        },
        {
          id: "reports-catalog-main",
          href: "/admin/reports?tab=stock",
          label: tr("Catalog & Customers"),
          icon: ico(Package),
          children: [
            { id: "rep-stock", href: "/admin/reports?tab=stock", label: tr("Products Stock"), group: 1 },
            { id: "rep-wishlist", href: "/admin/reports?tab=wishlist", label: tr("Products Wishlist"), group: 2 },
            { id: "rep-searches", href: "/admin/reports?tab=searches", label: tr("User Searches"), group: 2 },
          ],
        },
      ],
    },
    {
      id: "ai",
      href: "/admin/ai",
      label: tr("AI Management"),
      icon: ico(Bot),
      inSidebar: true,
      mains: [
        {
          id: "ai-main",
          href: "/admin/ai",
          label: tr("Overview"),
          icon: ico(Bot),
          children: [
            { id: "ai-dashboard", href: "/admin/ai", label: tr("AI Dashboard"), group: 1 },
            { id: "ai-conv", href: "/admin/ai/conversations", label: tr("AI Chat History"), group: 1, matchPrefix: true },
          ],
        },
        {
          id: "ai-reports-main",
          href: "/admin/ai/reports",
          label: tr("Reports"),
          icon: ico(FileText),
          children: [
            { id: "ai-reports", href: "/admin/ai/reports", label: tr("AI Report Generator"), group: 1 },
            { id: "ai-rep-hist", href: "/admin/ai/reports/history", label: tr("AI Report History"), group: 1 },
            { id: "ai-rep-tpl", href: "/admin/ai/reports/templates", label: tr("Saved Report Templates"), group: 1 },
          ],
        },
        {
          id: "ai-config-main",
          href: "/admin/ai/providers",
          label: tr("Configuration"),
          icon: ico(Settings),
          children: [
            { id: "ai-providers", href: "/admin/ai/providers", label: tr("Provider Settings"), group: 1 },
            { id: "ai-models", href: "/admin/ai/models", label: tr("Model Management"), group: 1 },
            { id: "ai-features", href: "/admin/ai/features", label: tr("AI Feature Configuration"), group: 2 },
            { id: "ai-prompts", href: "/admin/ai/prompts", label: tr("Prompt Management"), group: 2 },
            { id: "ai-safety", href: "/admin/ai/safety", label: tr("Safety Configuration"), group: 2 },
          ],
        },
        {
          id: "ai-monitor-main",
          href: "/admin/ai/usage",
          label: tr("Monitoring"),
          icon: ico(Activity),
          children: [
            { id: "ai-usage", href: "/admin/ai/usage", label: tr("Usage & Analytics"), group: 1 },
            { id: "ai-logs", href: "/admin/ai/logs", label: tr("API Logs"), group: 1 },
            { id: "ai-costs", href: "/admin/ai/costs", label: tr("Cost Management"), group: 2 },
          ],
        },
      ],
    },
    {
      id: "staff",
      href: "/admin/staff",
      label: tr("Staff"),
      icon: ico(Shield),
      inSidebar: true,
      mains: [
        {
          id: "staff-main",
          href: "/admin/staff",
          label: tr("Staff"),
          icon: ico(Shield),
          children: [
            { id: "staff-all", href: "/admin/staff", label: tr("All Staffs"), group: 1 },
            { id: "staff-roles", href: "/admin/staff?tab=roles", label: tr("Staff Permissions"), group: 2 },
          ],
        },
      ],
    },
    {
      id: "settings",
      href: "/admin/languages",
      label: tr("Settings"),
      icon: ico(Settings),
      inSidebar: true,
      mains: [
        {
          id: "setup-main",
          href: "/admin/settings?tab=general",
          label: tr("Store & Commerce"),
          icon: ico(Settings),
          children: [
            { id: "set-general", href: "/admin/settings?tab=general", label: tr("General"), group: 1 },
            { id: "set-languages", href: "/admin/languages", label: tr("Languages"), group: 1 },
            { id: "set-currency", href: "/admin/settings?tab=currency", label: tr("Currency"), group: 1 },
            { id: "set-tax", href: "/admin/settings?tab=tax", label: tr("VAT & Tax"), group: 1 },
            { id: "set-order", href: "/admin/settings?tab=order-configuration", label: tr("Order Rules"), group: 1 },
            { id: "set-watermark", href: "/admin/website/appearance?tab=watermark", label: tr("Image Watermark"), group: 2 },
            { id: "set-seo", href: "/admin/website/appearance?tab=seo", label: tr("Global SEO"), group: 2 },
            { id: "set-cookies", href: "/admin/website/appearance?tab=engagement", label: tr("Cookies & Popup"), group: 2 },
            { id: "set-scripts", href: "/admin/website/appearance?tab=custom_code", label: tr("Custom CSS & Scripts"), group: 2 },
            { id: "set-color-presets", href: "/admin/color-presets", label: tr("Color Presets"), group: 3 },
          ],
        },
        {
          id: "integrations-main",
          href: "/admin/settings?tab=smtp",
          label: tr("Mail & Integrations"),
          icon: ico(Globe),
          children: [
            { id: "set-smtp", href: "/admin/settings?tab=smtp", label: tr("SMTP Mail"), group: 1 },
            { id: "set-social", href: "/admin/settings?tab=social-logins", label: tr("Social Logins"), group: 2 },
            { id: "set-google", href: "/admin/settings?tab=google", label: tr("Google & Maps"), group: 3 },
            { id: "set-fb", href: "/admin/settings?tab=facebook", label: tr("Meta / Facebook"), group: 3 },
          ],
        },
        {
          id: "payments-main",
          href: "/admin/payments?tab=methods",
          label: tr("Payment Gateways"),
          icon: ico(CreditCard),
          children: [
            { id: "pay-methods", href: "/admin/payments?tab=methods", label: tr("Payment Methods"), group: 1 },
            { id: "pay-offline", href: "/admin/payments?tab=offline", label: tr("Offline Payments"), group: 2 },
          ],
        },
        {
          id: "shipping-main",
          href: "/admin/shipping?tab=providers",
          label: tr("Shipping"),
          icon: ico(Truck),
          children: [
            { id: "ship-config", href: "/admin/shipping?tab=configuration", label: tr("Method & Configuration"), group: 1 },
            { id: "ship-providers", href: "/admin/shipping?tab=providers", label: tr("Shipping Providers"), group: 2 },
            { id: "ship-carriers", href: "/admin/shipping?tab=carriers", label: tr("Shipping Carriers"), group: 2 },
            { id: "ship-zones", href: "/admin/shipping?tab=zones", label: tr("Shipping Zones"), group: 3 },
            { id: "ship-countries", href: "/admin/shipping?tab=countries", label: tr("Shipping Countries"), group: 4 },
            { id: "ship-locations", href: "/admin/shipping?tab=locations", label: tr("Locations & Area Rates"), group: 4 },
            { id: "ship-pickup", href: "/admin/shipping?tab=pickup", label: tr("Pickup Points"), group: 5 },
          ],
        },
        {
          id: "website-main",
          href: "/admin/website/select-homepage",
          label: tr("Website Setup"),
          icon: ico(LayoutTemplate),
          children: [
            { id: "web-homepage-studio", href: "/admin/website/select-homepage", label: tr("Homepage"), group: 1 },
            { id: "web-header-studio", href: "/admin/website/header", label: tr("Header"), group: 1 },
            { id: "web-auth", href: "/admin/website/auth-layout", label: tr("Authentication Layout"), group: 2 },
            { id: "web-footer", href: "/admin/website/footer", label: tr("Footer"), group: 2 },
            { id: "web-pages", href: "/admin/website/pages", label: tr("Pages"), group: 3 },
            { id: "web-appearance", href: "/admin/website/appearance", label: tr("Appearance"), group: 3 },
          ],
        },
        {
          id: "system-main",
          href: "/admin/settings?tab=system",
          label: tr("System"),
          icon: ico(Server),
          children: [
            { id: "sys-status", href: "/admin/settings?tab=system", label: tr("File System & Cache"), group: 1 },
            ...(isAdmin ? [{ id: "sys-migrations", href: "/admin/settings?tab=database-migrations", label: tr("Database Migrations"), group: 2 as const }] : []),
            { id: "sys-addons", href: "/admin/addons", label: tr("Modules & Addons"), group: 2 },
          ],
        },
        {
          id: "uploads-main",
          href: "/admin/uploads",
          label: tr("Uploaded Files"),
          icon: ico(ImageIcon),
          children: [
            { id: "uploads-all", href: "/admin/uploads", label: tr("Uploaded Files"), group: 1 },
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
  if (pill.id === "rep-product-sales") {
    return pathname === "/admin/reports" && ["inhouse", "sellers"].includes(new URLSearchParams(search.replace(/^\?/, "")).get("tab") || "");
  }
  if (pill.id === "ai-reports") {
    return (
      pathname === "/admin/ai/reports" ||
      (pathname.startsWith("/admin/ai/reports/") &&
        !pathname.startsWith("/admin/ai/reports/history") &&
        !pathname.startsWith("/admin/ai/reports/templates"))
    );
  }
  if (pill.matchPaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }
  if (pill.matchPrefix) {
    return pathname === pill.href || pathname.startsWith(`${pill.href}/`);
  }
  const { path, query } = splitHref(pill.href);
  // Tabs without matchPrefix / matchPaths must match their exact path.
  // This prevents parent tabs like /admin/products (Catalog) from also
  // matching child routes such as /admin/products/create or bulk-import.
  if (!query) {
    const current = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    return pathname === path && current.toString() === "";
  }
  return hrefIsCurrent(pill.href, pathname, search);
}

/** Exact route match for third-level sub-tabs (path must be identical; query keys must match). */
export function subIsCurrent(sub: AdminNavSub, pathname: string, search: string): boolean {
  const { path, query } = splitHref(sub.href);
  if (path !== pathname) return false;
  const current = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (!query) {
    // "All" style sub-tab: active only when no filter params are present
    return !current.has("added_by") && !current.has("wholesale") && !current.has("tab");
  }
  for (const [k, v] of new URLSearchParams(query).entries()) {
    if (current.get(k) !== v) return false;
  }
  return true;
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
    const mod = findMod("settings");
    const main = findMain(mod, "system-main");
    const pill = main.children.find((c) => c.id === "sys-addons") || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Explicit system settings tabs -> Settings / System
  if (pathname === "/admin/settings" && ["system", "file-system", "database-migrations"].includes(tab)) {
    const mod = findMod("settings");
    const main = findMain(mod, "system-main");
    const pillId = tab === "database-migrations" ? "sys-migrations" : "sys-status";
    const pill = main.children.find((c) => c.id === pillId) || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Explicit appearance sub-tabs linked from Store & Commerce (Watermark, Global SEO, Cookies & Popup, Custom CSS/Scripts)
  if (pathname === "/admin/website/appearance" && ["watermark", "seo", "engagement", "custom_code"].includes(tab)) {
    const mod = findMod("settings");
    const main = findMain(mod, "setup-main");
    const pill = main.children.find((c) => pillIsCurrent(c, pathname, search)) || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Explicit mail & integrations settings tabs -> Settings / Mail & Integrations
  if (pathname === "/admin/settings" && ["smtp", "social-logins", "google", "facebook"].includes(tab)) {
    const mod = findMod("settings");
    const main = findMain(mod, "integrations-main");
    const pill = main.children.find((c) => pillIsCurrent(c, pathname, search)) || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Explicit Sellers legacy & grouped tabs -> map to the 4 primary pills cleanly
  if (pathname === "/admin/sellers" || pathname.startsWith("/admin/sellers/")) {
    const mod = findMod("sellers");
    const main = findMain(mod, "sellers-main");
    let pillId = "sel-directory";
    if (tab === "payouts" || tab === "payout-requests") {
      pillId = "sel-payouts";
    } else if (
      tab === "commission" ||
      tab === "seller-commission" ||
      tab === "seller-type-commission" ||
      tab === "category-commission"
    ) {
      pillId = "sel-commission";
    } else if (tab === "verification-form") {
      pillId = "sel-verif";
    }
    const pill = main.children.find((c) => c.id === pillId) || main.children[0] || null;
    return { module: mod, main, pill };
  }

  // Explicit AI module
  if (pathnameInModule(pathname, "/admin/ai")) {
    const mod = findMod("ai");
    for (const main of mod.mains) {
      const pill = main.children.find((c) => pillIsCurrent(c, pathname, search));
      if (pill) return { module: mod, main, pill };
    }
    const main = mod.mains[0];
    return { module: mod, main, pill: main.children[0] || null };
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
