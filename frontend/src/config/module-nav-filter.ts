import type { AdminNavModule } from "@/config/admin-nav-registry";

export type AdminModuleState = Record<string, boolean>;

interface ModuleRoute {
  module: string;
  path: string;
  tabs?: string[];
}

const MODULE_ROUTES: ModuleRoute[] = [
  { module: "wholesale", path: "/admin/wholesale-products" },
  { module: "wholesale", path: "/admin/wholesale-product" },
  { module: "affiliate_system", path: "/admin/affiliates" },
  { module: "affiliate_system", path: "/admin/affiliate" },
  { module: "affiliate_system", path: "/admin/addons", tabs: ["affiliate", "affiliate-users"] },
  { module: "club_point", path: "/admin/club-points" },
  { module: "club_point", path: "/admin/addons", tabs: ["club-points", "user-points"] },
  { module: "refund_request", path: "/admin/refunds" },
  { module: "refund_request", path: "/admin/addons", tabs: ["refunds", "refund-requests"] },
  { module: "offline_payment", path: "/admin/payments", tabs: ["offline"] },
  { module: "pos_system", path: "/admin/pos" },
  { module: "seller_subscription", path: "/admin/seller-packages" },
  { module: "seller_subscription", path: "/admin/seller-subscriptions" },
];

const CORE_MODULES: AdminNavModule["id"][] = [
  "orders",
  "products",
  "customers",
  "sellers",
  "marketing",
  "reports",
  "settings",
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

  // The Modules Hub must remain reachable so administrators can re-enable modules.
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

  for (const module of CORE_MODULES) {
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
    if (module.id !== "dashboard" && isDisabled(modules, module.id)) return [];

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
