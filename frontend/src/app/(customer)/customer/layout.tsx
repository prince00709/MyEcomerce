"use client";

import React from "react";
import {
  Award,
  Bell,
  FileText,
  Heart,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  MessageSquare,
  Package,
  RotateCcw,
  Share2,
  Star,
  Store,
  User,
} from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/DashboardShell";
import { useApp } from "@/providers/AppProviders";
import { tr } from "@/lib/i18n";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const { isModuleEnabled } = useApp();

  const allNavItems: Array<DashboardNavItem & { moduleKey?: string }> = [
    { href: "/customer/dashboard", label: tr("Dashboard"), icon: <LayoutDashboard className="h-4 w-4" /> },
    { href: "/customer/orders", label: tr("My Orders"), icon: <Package className="h-4 w-4" /> },
    { href: "/customer/refunds", label: tr("Refunds & Returns"), icon: <RotateCcw className="h-4 w-4" />, moduleKey: "refund_request" },
    { href: "/customer/addresses", label: tr("Addresses"), icon: <MapPin className="h-4 w-4" /> },
    { href: "/customer/wishlist", label: tr("Wishlist"), icon: <Heart className="h-4 w-4" />, moduleKey: "catalog.wishlist" },
    { href: "/customer/followed-sellers", label: tr("Followed Sellers"), icon: <Store className="h-4 w-4" />, moduleKey: "sellers" },
    { href: "/customer/rfqs", label: tr("My RFQs"), icon: <FileText className="h-4 w-4" />, moduleKey: "b2b_rfq" },
    { href: "/customer/reviews", label: tr("My Reviews"), icon: <Star className="h-4 w-4" />, moduleKey: "catalog.reviews" },
    { href: "/customer/conversations", label: tr("Conversations"), icon: <MessageSquare className="h-4 w-4" />, moduleKey: "conversations" },
    { href: "/customer/support-tickets", label: tr("Support Tickets"), icon: <LifeBuoy className="h-4 w-4" />, moduleKey: "support_tickets" },
    { href: "/customer/club-points", label: tr("Club Points"), icon: <Award className="h-4 w-4" />, moduleKey: "club_point" },
    { href: "/customer/affiliate", label: tr("Affiliate Program"), icon: <Share2 className="h-4 w-4" />, moduleKey: "affiliate_system" },
    { href: "/customer/notifications", label: tr("Notifications"), icon: <Bell className="h-4 w-4" /> },
    { href: "/customer/profile", label: tr("Profile & Password"), icon: <User className="h-4 w-4" /> },
  ];

  const navItems: DashboardNavItem[] = allNavItems.filter(
    (item) => !item.moduleKey || isModuleEnabled(item.moduleKey)
  );

  return (
    <DashboardShell
      portalTitle={tr("Customer Portal")}
      portalSubtitle={tr("My ecomerceNext Account")}
      allowedRoles={["customer", "admin", "staff", "seller"]}
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}
