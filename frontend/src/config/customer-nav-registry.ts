import type React from "react";
import {
  Award,
  Bell,
  FileText,
  Headphones,
  Heart,
  HelpCircle,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  MessageSquare,
  Package,
  Palette,
  RotateCcw,
  Scale,
  Share2,
  Star,
  Store,
  Ticket,
  User,
} from "lucide-react";

export interface CustomerNavTab {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  moduleKey?: string;
  matchPrefixes?: string[];
  groupLabel?: string;
}

export interface CustomerNavModule {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tabs: CustomerNavTab[];
}

export const CUSTOMER_NAV_MODULES: CustomerNavModule[] = [
  {
    id: "overview",
    label: "Dashboard",
    href: "/customer/dashboard",
    icon: LayoutDashboard,
    tabs: [
      {
        id: "dashboard",
        label: "Overview",
        href: "/customer/dashboard",
        icon: LayoutDashboard,
        groupLabel: "OVERVIEW",
      },
      {
        id: "notifications",
        label: "Notifications",
        href: "/customer/notifications",
        icon: Bell,
        groupLabel: "UPDATES",
      },
    ],
  },
  {
    id: "orders",
    label: "Orders",
    href: "/customer/orders",
    icon: Package,
    tabs: [
      {
        id: "orders",
        label: "My Orders",
        href: "/customer/orders",
        icon: Package,
        groupLabel: "ORDERS",
        matchPrefixes: ["/customer/orders"],
      },
      {
        id: "refunds",
        label: "Refunds & Returns",
        href: "/customer/refunds",
        icon: RotateCcw,
        groupLabel: "ORDERS",
        moduleKey: "refund_request",
      },
      {
        id: "rfqs",
        label: "Quote Requests",
        href: "/customer/rfqs",
        icon: FileText,
        groupLabel: "QUOTES",
        moduleKey: "b2b_rfq",
      },
    ],
  },
  {
    id: "collections",
    label: "Collections",
    href: "/customer/wishlist",
    icon: Heart,
    tabs: [
      {
        id: "wishlist",
        label: "Wishlist",
        href: "/customer/wishlist",
        icon: Heart,
        groupLabel: "COLLECTIONS",
        moduleKey: "catalog.wishlist",
      },
      {
        id: "compare",
        label: "Compare List",
        href: "/customer/compare",
        icon: Scale,
        groupLabel: "COLLECTIONS",
      },
      {
        id: "followed-sellers",
        label: "Followed Shops",
        href: "/customer/followed-sellers",
        icon: Store,
        groupLabel: "COLLECTIONS",
        moduleKey: "sellers",
      },
      {
        id: "reviews",
        label: "Product Reviews",
        href: "/customer/reviews",
        icon: Star,
        groupLabel: "FEEDBACK",
        moduleKey: "catalog.reviews",
      },
    ],
  },
  {
    id: "support-hub",
    label: "Support Hub",
    href: "/customer/conversations",
    icon: Headphones,
    tabs: [
      {
        id: "conversations",
        label: "Seller Inbox",
        href: "/customer/conversations",
        icon: MessageSquare,
        groupLabel: "COMMUNICATION",
        moduleKey: "conversations",
        matchPrefixes: ["/customer/conversations"],
      },
      {
        id: "support-tickets",
        label: "Support Tickets",
        href: "/customer/support-tickets",
        icon: LifeBuoy,
        groupLabel: "HELPDESK",
        moduleKey: "support_tickets",
        matchPrefixes: ["/customer/support-tickets"],
      },
      {
        id: "queries",
        label: "Product Q&A",
        href: "/customer/queries",
        icon: HelpCircle,
        groupLabel: "HELPDESK",
        moduleKey: "product_queries",
      },
    ],
  },
  {
    id: "rewards",
    label: "Rewards",
    href: "/customer/coupons",
    icon: Ticket,
    tabs: [
      {
        id: "coupons",
        label: "Coupons & Vouchers",
        href: "/customer/coupons",
        icon: Ticket,
        groupLabel: "REWARDS",
        moduleKey: "coupons",
      },
      {
        id: "club-points",
        label: "Club Points",
        href: "/customer/club-points",
        icon: Award,
        groupLabel: "REWARDS",
        moduleKey: "club_point",
      },
      {
        id: "affiliate",
        label: "Affiliate Program",
        href: "/customer/affiliate",
        icon: Share2,
        groupLabel: "PARTNER",
        moduleKey: "affiliate_system",
      },
    ],
  },
  {
    id: "account",
    label: "Account",
    href: "/customer/profile",
    icon: User,
    tabs: [
      {
        id: "profile",
        label: "Profile & Security",
        href: "/customer/profile",
        icon: User,
        groupLabel: "ACCOUNT",
      },
      {
        id: "addresses",
        label: "Saved Addresses",
        href: "/customer/addresses",
        icon: MapPin,
        groupLabel: "ACCOUNT",
      },
      {
        id: "color-presets",
        label: "Color Presets",
        href: "/customer/color-presets",
        icon: Palette,
        groupLabel: "SETTINGS",
      },
    ],
  },
];

export function filterCustomerModules(
  isModuleEnabled: (key: string) => boolean
): CustomerNavModule[] {
  return CUSTOMER_NAV_MODULES.map((mod) => {
    const visibleTabs = mod.tabs.filter(
      (t) => !t.moduleKey || isModuleEnabled(t.moduleKey)
    );
    if (visibleTabs.length === 0) return null;
    return {
      ...mod,
      href: visibleTabs[0].href,
      tabs: visibleTabs,
    };
  }).filter((m): m is CustomerNavModule => Boolean(m));
}

export function isCustomerTabActive(tab: CustomerNavTab, pathname: string): boolean {
  if (pathname === tab.href) return true;
  if (tab.matchPrefixes?.some((prefix) => pathname.startsWith(prefix + "/"))) {
    return true;
  }
  return false;
}

export function resolveCustomerNavContext(
  pathname: string,
  visibleModules: CustomerNavModule[]
): { activeModule: CustomerNavModule; activeTab: CustomerNavTab } {
  for (const mod of visibleModules) {
    for (const tab of mod.tabs) {
      if (isCustomerTabActive(tab, pathname)) {
        return { activeModule: mod, activeTab: tab };
      }
    }
  }
  const fallbackMod = visibleModules[0] || CUSTOMER_NAV_MODULES[0];
  return { activeModule: fallbackMod, activeTab: fallbackMod.tabs[0] };
}
