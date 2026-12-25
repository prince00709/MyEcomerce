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

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  const { isArabic } = useApp();

  const navItems: DashboardNavItem[] = [
    { href: "/seller/dashboard", label: isArabic ? "لوحة البائع" : "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
    { href: "/seller/products", label: isArabic ? "المنتجات" : "Products", icon: <Box className="h-4 w-4" /> },
    { href: "/seller/orders", label: isArabic ? "الطلبات" : "Orders", icon: <Package className="h-4 w-4" /> },
    { href: "/seller/pos", label: isArabic ? "نقطة البيع POS" : "POS Terminal", icon: <ShoppingBag className="h-4 w-4" /> },
    { href: "/seller/earnings", label: isArabic ? "الأرباح والسحب" : "Earnings & Payouts", icon: <DollarSign className="h-4 w-4" /> },
    { href: "/seller/coupons", label: isArabic ? "الكوبونات" : "Coupons", icon: <Tag className="h-4 w-4" /> },
    { href: "/seller/reviews", label: isArabic ? "التقييمات" : "Reviews", icon: <Star className="h-4 w-4" /> },
    { href: "/seller/queries", label: isArabic ? "أسئلة العملاء" : "Product Queries", icon: <MessageSquare className="h-4 w-4" /> },
    { href: "/seller/conversations", label: isArabic ? "المحادثات" : "Conversations", icon: <MessageSquare className="h-4 w-4" /> },
    { href: "/seller/support-tickets", label: isArabic ? "الدعم الفني" : "Support Tickets", icon: <LifeBuoy className="h-4 w-4" /> },
    { href: "/seller/uploads", label: isArabic ? "مكتبة الوسائط" : "Media Uploads", icon: <ImageIcon className="h-4 w-4" /> },
    { href: "/seller/packages", label: isArabic ? "الباقات" : "Packages", icon: <Crown className="h-4 w-4" /> },
    { href: "/seller/verification", label: isArabic ? "توثيق المتجر" : "Shop Verification", icon: <ShieldCheck className="h-4 w-4" /> },
    { href: "/seller/notifications", label: isArabic ? "الإشعارات" : "Notifications", icon: <Bell className="h-4 w-4" /> },
    { href: "/seller/profile", label: isArabic ? "الحساب والبنك" : "Profile & Bank", icon: <User className="h-4 w-4" /> },
    { href: "/seller/settings", label: isArabic ? "إعدادات المتجر" : "Shop Settings", icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <DashboardShell
      portalTitle={isArabic ? "بوابة الموردين" : "Seller Portal"}
      portalSubtitle={isArabic ? "لوحة تحكم المورد" : "Seller Center"}
      allowedRoles={["seller", "admin"]}
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}
