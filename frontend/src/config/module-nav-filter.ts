import type { AdminNavModule } from "@/config/admin-nav-registry";

export type AdminModuleState = Record<string, boolean>;

interface ModuleRoute {
  module: string;
  path: string;
  tabs?: string[];
}

const MODULE_ROUTES: ModuleRoute[] = [
  // Product & Catalog
  { module: "products", path: "/admin/products" },
  { module: "products.stock", path: "/admin/products/stock" },
  { module: "products.groups", path: "/admin/group-products" },
  { module: "catalog.bulk_tools", path: "/admin/products/bulk-import" },
  { module: "catalog.bulk_tools", path: "/admin/products/bulk-export" },
  { module: "catalog.categories", path: "/admin/categories" },
  { module: "catalog.brands", path: "/admin/brands" },
  { module: "catalog.attributes", path: "/admin/attributes" },
  { module: "catalog.reviews", path: "/admin/reviews" },

  // Wholesale & B2B
  { module: "wholesale", path: "/admin/wholesale-products" },
  { module: "wholesale", path: "/admin/wholesale-product" },
  { module: "b2b_rfq", path: "/admin/ecomercenext/b2b" },

  // Refunds (Note: /admin/orders intentionally stays open when `orders` is OFF so admins can view & fulfil existing orders)
  { module: "refund_request", path: "/admin/refunds" },
  { module: "refund_request", path: "/admin/addons", tabs: ["refunds", "refund-requests"] },

  // Customers & Loyalty
  { module: "customers", path: "/admin/customers" },
  { module: "affiliate_system", path: "/admin/affiliates" },
  { module: "affiliate_system", path: "/admin/affiliate" },
  { module: "affiliate_system", path: "/admin/addons", tabs: ["affiliate", "affiliate-users"] },
  { module: "affiliate_system", path: "/admin/marketing", tabs: ["affiliate"] },
  { module: "club_point", path: "/admin/club-points" },
  { module: "club_point", path: "/admin/addons", tabs: ["club-points", "user-points"] },
  { module: "club_point", path: "/admin/marketing", tabs: ["club-points"] },

  // Sellers & POS
  { module: "sellers", path: "/admin/sellers" },
  { module: "seller_subscription", path: "/admin/seller-packages" },
  { module: "seller_subscription", path: "/admin/seller-subscriptions" },
  { module: "pos", path: "/admin/pos" },

  // Payments & Shipping
  { module: "payments", path: "/admin/payments" },
  { module: "offline_payment", path: "/admin/payments", tabs: ["offline"] },
  { module: "shipping", path: "/admin/shipping" },

  // Marketing & Meta Catalog
  { module: "marketing", path: "/admin/marketing" },
  { module: "coupons", path: "/admin/marketing", tabs: ["coupons"] },
  { module: "flash_deals", path: "/admin/marketing", tabs: ["flash-deals"] },
  { module: "newsletter", path: "/admin/marketing", tabs: ["subscribers"] },
  { module: "meta_catalog", path: "/admin/meta-catalog" },

  // Support & Messaging
  { module: "support_tickets", path: "/admin/support" },
  { module: "conversations", path: "/admin/support", tabs: ["conversations"] },
  { module: "product_queries", path: "/admin/support", tabs: ["queries"] },

  // CMS & Website Setup
  { module: "website", path: "/admin/website" },
  { module: "website", path: "/admin/ecomercenext/homepage" },
  { module: "cms.pages", path: "/admin/website/pages" },
  { module: "blog", path: "/admin/blogs" },

  // AI Suite
  { module: "ai", path: "/admin/ai" },
  { module: "ai.reports", path: "/admin/ai/reports" },

  // Reports
  { module: "reports", path: "/admin/reports" },

  // Integrations (within Settings)
  { module: "integrations", path: "/admin/settings", tabs: ["social-logins", "facebook", "google"] },
];

const TOGGLEABLE_NAV_GROUPS: AdminNavModule["id"][] = [
  "products",
  "customers",
  "sellers",
  "marketing",
  "reports",
  "ai",
];

function matchesPath(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

function isDisabled(modules: AdminModuleState, key: string) {
  return Object.prototype.hasOwnProperty.call(modules, key) && modules[key] === false;
}

function checkRoute(
  pathname: string,
  search: string,
  modules: AdminModuleState | null | undefined,
  allowHub: boolean
): boolean {
  if (!modules) return true;

  const [href, inlineSearch = ""] = (pathname || "").split("#")[0].split("?");
  const path = href.length > 1 ? href.replace(/\/+$/, "") : href;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const inlineParams = new URLSearchParams(inlineSearch);
  const tab = params.get("tab") ?? inlineParams.get("tab") ?? "";

  // Core routes (Dashboard, Modules Hub, Settings base, Staff, Uploads, Languages) stay reachable.
  if (allowHub && matchesPath(path, "/admin/addons")) return true;

  for (const route of MODULE_ROUTES) {
    if (
      matchesPath(path, route.path) &&
      (!route.tabs || route.tabs.includes(tab)) &&
      isDisabled(modules, route.module)
    ) {
      return false;
    }
  }

  for (const module of TOGGLEABLE_NAV_GROUPS) {
    if (matchesPath(path, `/admin/${module}`) && isDisabled(modules, module)) {
      return false;
    }
  }

  return true;
}

export function isAdminPathAllowed(
  pathname: string,
  search: string,
  modules?: AdminModuleState | null
): boolean {
  return checkRoute(pathname, search, modules, true);
}

export function filterAdminNavByModules(
  registry: AdminNavModule[],
  modules?: AdminModuleState | null
): AdminNavModule[] {
  if (!modules || !Object.values(modules).some((enabled) => enabled === false)) {
    return registry;
  }

  const visible = (href: string) => checkRoute(href, "", modules, false);

  return registry.flatMap((module) => {
    if (module.id !== "dashboard" && module.id !== "settings" && module.id !== "orders" && isDisabled(modules, module.id)) {
      return [];
    }

    const mains = module.mains.flatMap((main) => {
      const children = main.children.filter((child) => visible(child.href));
      if (main.children.length > 0 && children.length === 0) return [];

      const href = visible(main.href) ? main.href : children[0]?.href;
      if (!href) return [];
      return [{ ...main, href, children }];
    });

    if (module.mains.length > 0 && mains.length === 0) return [];

    const href = visible(module.href) ? module.href : mains[0]?.href;
    if (!href) return [];
    return [{ ...module, href, mains }];
  });
}
