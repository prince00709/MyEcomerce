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
  Wallet,
} from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/DashboardShell";
import { useApp } from "@/providers/AppProviders";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const { isArabic } = useApp();

  const navItems: DashboardNavItem[] = [
    { href: "/customer/dashboard", label: isArabic ? "لوحة التحكم" : "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
    { href: "/customer/orders", label: isArabic ? "طلباتي" : "My Orders", icon: <Package className="h-4 w-4" /> },
    { href: "/customer/wallet", label: isArabic ? "المحفظة" : "My Wallet", icon: <Wallet className="h-4 w-4" /> },
    { href: "/customer/refunds", label: isArabic ? "المرتجعات والاسترداد" : "Refunds & Returns", icon: <RotateCcw className="h-4 w-4" /> },
    { href: "/customer/addresses", label: isArabic ? "العناوين" : "Addresses", icon: <MapPin className="h-4 w-4" /> },
    { href: "/customer/wishlist", label: isArabic ? "المفضلة" : "Wishlist", icon: <Heart className="h-4 w-4" /> },
    { href: "/customer/followed-sellers", label: isArabic ? "الموردون المتابعون" : "Followed Sellers", icon: <Store className="h-4 w-4" /> },
    { href: "/customer/rfqs", label: isArabic ? "طلبات التسعير RFQ" : "My RFQs", icon: <FileText className="h-4 w-4" /> },
    { href: "/customer/reviews", label: isArabic ? "تقييماتي" : "My Reviews", icon: <Star className="h-4 w-4" /> },
    { href: "/customer/conversations", label: isArabic ? "الرسائل" : "Conversations", icon: <MessageSquare className="h-4 w-4" /> },
    { href: "/customer/support-tickets", label: isArabic ? "تذاكر الدعم" : "Support Tickets", icon: <LifeBuoy className="h-4 w-4" /> },
    { href: "/customer/club-points", label: isArabic ? "نقاط الولاء" : "Club Points", icon: <Award className="h-4 w-4" /> },
    { href: "/customer/affiliate", label: isArabic ? "التسويق بالعمولة" : "Affiliate Program", icon: <Share2 className="h-4 w-4" /> },
    { href: "/customer/notifications", label: isArabic ? "الإشعارات" : "Notifications", icon: <Bell className="h-4 w-4" /> },
    { href: "/customer/profile", label: isArabic ? "الملف الشخصي" : "Profile & Password", icon: <User className="h-4 w-4" /> },
  ];

  return (
    <DashboardShell
      portalTitle={isArabic ? "بوابة العميل" : "Customer Portal"}
      portalSubtitle={isArabic ? "حسابي في سبيرجيت" : "My SpareGate Account"}
      allowedRoles={["customer", "admin", "staff", "seller"]}
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}
