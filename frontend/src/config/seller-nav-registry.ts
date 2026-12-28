import type React from "react";
import {
  Bell,
  Box,
  Crown,
  Headphones,
  HelpCircle,
  Image as ImageIcon,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  Package,
  Palette,
  PlusCircle,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Tag,
  User,
  Wallet,
} from "lucide-react";

export type SellerBadgeKey =
  | "unread_notifications"
  | "pending_orders"
  | "unanswered_queries"
  | "open_tickets";

export interface SellerNavTab {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  moduleKey?: string;
  matchPrefixes?: string[];
  groupLabel?: string;
  badgeKey?: SellerBadgeKey;
}

export interface SellerNavModule {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tabs: SellerNavTab[];
}

export const SELLER_NAV_MODULES: SellerNavModule[] = [
  {
    id: "overview",
    label: "Dashboard",
    href: "/seller/dashboard",
    icon: LayoutDashboard,
    tabs: [
      {
        id: "dashboard",
        label: "Overview",
        href: "/seller/dashboard",
        icon: LayoutDashboard,
        groupLabel: "OVERVIEW",
      },
      {
        id: "notifications",
        label: "Notifications",
        href: "/seller/notifications",
        icon: Bell,
        groupLabel: "UPDATES",
        badgeKey: "unread_notifications",
      },
    ],
  },
  {
    id: "catalog",
    label: "Catalog",
    href: "/seller/products",
    icon: Box,
    tabs: [
      {
        id: "products",
        label: "All Products",
        href: "/seller/products",
        icon: Box,
        groupLabel: "CATALOG",
        moduleKey: "products",
      },
      {
        id: "product-create",
        label: "Add Product",
        href: "/seller/products/create",
        icon: PlusCircle,
        groupLabel: "CATALOG",
        moduleKey: "products",
        matchPrefixes: ["/seller/products"],
      },
      {
        id: "uploads",
        label: "Media Library",
        href: "/seller/uploads",
        icon: ImageIcon,
        groupLabel: "ASSETS",
      },
      {
        id: "coupons",
        label: "Coupons",
        href: "/seller/coupons",
        icon: Tag,
        groupLabel: "PROMOTIONS",
        moduleKey: "coupons",
      },
    ],
  },
  {
    id: "orders-pos",
    label: "Orders & POS",
    href: "/seller/orders",
    icon: Package,
    tabs: [
      {
        id: "orders",
        label: "Shop Orders",
        href: "/seller/orders",
        icon: Package,
        groupLabel: "FULFILLMENT",
        matchPrefixes: ["/seller/orders"],
        badgeKey: "pending_orders",
      },
      {
        id: "pos",
        label: "POS Terminal",
        href: "/seller/pos",
        icon: ShoppingBag,
        groupLabel: "COUNTER SALE",
        moduleKey: "pos",
      },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    href: "/seller/earnings",
    icon: Wallet,
    tabs: [
      {
        id: "earnings",
        label: "Earnings & Payouts",
        href: "/seller/earnings",
        icon: Wallet,
        groupLabel: "FINANCE",
      },
      {
        id: "packages",
        label: "Seller Plans",
        href: "/seller/packages",
        icon: Crown,
        groupLabel: "SUBSCRIPTION",
        moduleKey: "seller_subscription",
      },
    ],
  },
  {
    id: "support-hub",
    label: "Support & Inbox",
    href: "/seller/conversations",
    icon: Headphones,
    tabs: [
      {
        id: "conversations",
        label: "Customer Inbox",
        href: "/seller/conversations",
        icon: MessageSquare,
        groupLabel: "BUYER CHAT",
        moduleKey: "conversations",
      },
      {
        id: "queries",
        label: "Product Q&A",
        href: "/seller/queries",
        icon: HelpCircle,
        groupLabel: "BUYER CHAT",
        moduleKey: "product_queries",
        badgeKey: "unanswered_queries",
      },
      {
        id: "reviews",
        label: "Reviews & Ratings",
        href: "/seller/reviews",
        icon: Star,
        groupLabel: "FEEDBACK",
        moduleKey: "catalog.reviews",
      },
      {
        id: "support-tickets",
        label: "Support Tickets",
        href: "/seller/support-tickets",
        icon: LifeBuoy,
        groupLabel: "HELPDESK",
        moduleKey: "support_tickets",
        badgeKey: "open_tickets",
      },
    ],
  },
  {
    id: "shop-account",
    label: "Shop & Account",
    href: "/seller/settings",
    icon: Store,
    tabs: [
      {
        id: "settings",
        label: "Shop Settings",
        href: "/seller/settings",
        icon: Settings,
        groupLabel: "STOREFRONT",
      },
      {
        id: "verification",
        label: "Verification & KYC",
        href: "/seller/verification",
        icon: ShieldCheck,
        groupLabel: "COMPLIANCE",
        moduleKey: "sellers.verification",
      },
      {
        id: "profile",
        label: "Profile & Bank",
        href: "/seller/profile",
        icon: User,
        groupLabel: "ACCOUNT",
      },
      {
        id: "color-presets",
        label: "Color Presets",
        href: "/seller/color-presets",
        icon: Palette,
        groupLabel: "APPEARANCE",
      },
    ],
  },
];

export function filterSellerModules(
  isModuleEnabled: (key: string) => boolean
): SellerNavModule[] {
  return SELLER_NAV_MODULES.map((mod) => {
    const visibleTabs = mod.tabs.filter(
      (t) => !t.moduleKey || isModuleEnabled(t.moduleKey)
    );
    if (visibleTabs.length === 0) return null;
    return {
      ...mod,
      href: visibleTabs[0].href,
      tabs: visibleTabs,
    };
  }).filter((m): m is SellerNavModule => Boolean(m));
}

export function isSellerTabActive(tab: SellerNavTab, pathname: string): boolean {
  if (pathname === tab.href) return true;
  // Special handling: /seller/products/[id]/edit should highlight "All Products" or "Add Product" cleanly
  if (tab.id === "products" && pathname.startsWith("/seller/products/") && pathname !== "/seller/products/create") {
    return true;
  }
  if (tab.id !== "product-create" && tab.matchPrefixes?.some((prefix) => pathname.startsWith(prefix + "/"))) {
    return true;
  }
  return false;
}

export function resolveSellerNavContext(
  pathname: string,
  visibleModules: SellerNavModule[]
): { activeModule: SellerNavModule; activeTab: SellerNavTab } {
  for (const mod of visibleModules) {
    for (const tab of mod.tabs) {
      if (isSellerTabActive(tab, pathname)) {
        return { activeModule: mod, activeTab: tab };
      }
    }
  }
  const fallbackMod = visibleModules[0] || SELLER_NAV_MODULES[0];
  return { activeModule: fallbackMod, activeTab: fallbackMod.tabs[0] };
}
