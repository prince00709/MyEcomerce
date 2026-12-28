"use client";

import React from "react";
import {
  Bell,
  Box,
  Crown,
  DollarSign,
  Image as ImageIcon,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  User,
} from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/DashboardShell";
import { useApp } from "@/providers/AppProviders";
import { tr } from "@/lib/i18n";

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  const { isModuleEnabled } = useApp();

  const allNavItems: Array<DashboardNavItem & { moduleKey?: string }> = [
    { href: "/seller/dashboard", label: tr("Dashboard"), icon: <LayoutDashboard className="h-4 w-4" /> },
    { href: "/seller/products", label: tr("Products"), icon: <Box className="h-4 w-4" />, moduleKey: "products" },
    { href: "/seller/orders", label: tr("Orders"), icon: <Package className="h-4 w-4" /> },
    { href: "/seller/pos", label: tr("POS Terminal"), icon: <ShoppingBag className="h-4 w-4" />, moduleKey: "pos" },
    { href: "/seller/earnings", label: tr("Earnings & Payouts"), icon: <DollarSign className="h-4 w-4" /> },
    { href: "/seller/coupons", label: tr("Coupons"), icon: <Tag className="h-4 w-4" />, moduleKey: "coupons" },
    { href: "/seller/reviews", label: tr("Reviews"), icon: <Star className="h-4 w-4" />, moduleKey: "catalog.reviews" },
    { href: "/seller/queries", label: tr("Product Queries"), icon: <MessageSquare className="h-4 w-4" />, moduleKey: "product_queries" },
    { href: "/seller/conversations", label: tr("Conversations"), icon: <MessageSquare className="h-4 w-4" />, moduleKey: "conversations" },
    { href: "/seller/support-tickets", label: tr("Support Tickets"), icon: <LifeBuoy className="h-4 w-4" />, moduleKey: "support_tickets" },
    { href: "/seller/uploads", label: tr("Media Uploads"), icon: <ImageIcon className="h-4 w-4" /> },
    { href: "/seller/packages", label: tr("Packages"), icon: <Crown className="h-4 w-4" />, moduleKey: "seller_subscription" },
    { href: "/seller/verification", label: tr("Shop Verification"), icon: <ShieldCheck className="h-4 w-4" />, moduleKey: "sellers.verification" },
    { href: "/seller/notifications", label: tr("Notifications"), icon: <Bell className="h-4 w-4" /> },
    { href: "/seller/profile", label: tr("Profile & Bank"), icon: <User className="h-4 w-4" /> },
    { href: "/seller/settings", label: tr("Shop Settings"), icon: <Settings className="h-4 w-4" /> },
  ];

  const navItems: DashboardNavItem[] = allNavItems.filter(
    (item) => !item.moduleKey || isModuleEnabled(item.moduleKey)
  );

  return (
    <DashboardShell
      portalTitle={tr("Seller Portal")}
      portalSubtitle={tr("Seller Center")}
      allowedRoles={["seller", "admin"]}
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}
