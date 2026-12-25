"use client";

import React, { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Box,
  Coins,
  Heart,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { EarningPayoutReportTab } from "@/components/admin/reports/EarningPayoutReportTab";
import {
  InhouseSaleReportTab,
  SellerSaleReportTab,
  StockReportTab,
  WishlistReportTab,
} from "@/components/admin/reports/CatalogReportsTabs";
import {
  CommissionHistoryReportTab,
  OrdersAnalyticsReportTab,
  UserSearchesReportTab,
} from "@/components/admin/reports/OperationsReportsTabs";
import type { FiltersMeta } from "@/components/admin/reports/reportUtils";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

type ReportTabKey =
  | "earnings"
  | "inhouse"
  | "sellers"
  | "stock"
  | "wishlist"
  | "searches"
  | "commission"
  | "orders";

const VALID_TABS: ReportTabKey[] = [
  "earnings",
  "inhouse",
  "sellers",
  "stock",
  "wishlist",
  "searches",
  "commission",
  "orders",
];

function AdminReportsContent() {
  const { isArabic } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const rawTab = (searchParams.get("tab") || "earnings") as ReportTabKey;
  const activeTab: ReportTabKey = VALID_TABS.includes(rawTab) ? rawTab : "earnings";

  const { data: filters } = useQuery({
    queryKey: ["admin-reports-filters-meta"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<FiltersMeta>>("/admin/reports/filters-meta")).data.data,
    staleTime: 5 * 60_000,
  });

  const tabs: Array<{ key: ReportTabKey; label: string; subtitle: string; icon: React.ReactNode }> = [
    {
      key: "earnings",
      label: isArabic ? "تقرير الأرباح" : "Earning Report",
      subtitle: "All-time sales, payouts, top categories & brands, and real-time revenue vs expense analytics",
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
    {
      key: "inhouse",
      label: isArabic ? "مبيعات المتجر" : "In House Sale",
      subtitle: "Filterable performance and estimated revenue of in-house spare parts",
      icon: <ShoppingBag className="h-3.5 w-3.5" />,
    },
    {
      key: "sellers",
      label: isArabic ? "مبيعات الموردين" : "Seller Sale",
      subtitle: "Vendor-by-vendor units sold, order volume, verification status, and commissions",
      icon: <Store className="h-3.5 w-3.5" />,
    },
    {
      key: "stock",
      label: isArabic ? "مخزون المنتجات" : "Products Stock",
      subtitle: "Inventory health, out-of-stock & low-stock alerts, and estimated stock valuation",
      icon: <Box className="h-3.5 w-3.5" />,
    },
    {
      key: "wishlist",
      label: isArabic ? "قائمة الأمنيات" : "Products Wishlist",
      subtitle: "Most wishlisted spare parts and unrealized demand conversion potential",
      icon: <Heart className="h-3.5 w-3.5" />,
    },
    {
      key: "searches",
      label: isArabic ? "عمليات البحث" : "User Searches",
      subtitle: "Customer search demand, share of searches, and zero-match catalog gaps",
      icon: <Search className="h-3.5 w-3.5" />,
    },
    {
      key: "commission",
      label: isArabic ? "سجل العمولات" : "Commission History",
      subtitle: "Order-level platform commission and seller earnings ledger with date & vendor filters",
      icon: <Coins className="h-3.5 w-3.5" />,
    },
    {
      key: "orders",
      label: isArabic ? "تحليلات الطلبات" : "Orders & Revenue",
      subtitle: "AOV, paid conversion, cancellation rate, payment gateways, fulfillment pipeline, and top customers",
      icon: <Package className="h-3.5 w-3.5" />,
    },
  ];

  const currentTabMeta = tabs.find((t) => t.key === activeTab) || tabs[0];

  const handleTabSelect = (key: ReportTabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", key);
    router.replace(`/admin/reports?${params.toString()}`, { scroll: false });
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({
      predicate: (q) => String(q.queryKey[0] || "").startsWith("admin-report"),
    });
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={currentTabMeta.label}
        subtitle={currentTabMeta.subtitle}
        badge={isArabic ? "تقارير حية" : "Live Analytics"}
        actions={
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent)] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isArabic ? "تحديث" : "Refresh"}</span>
          </button>
        }
      />

      {/* In-page tab bar superseded by shared AdminModuleTabs */}

      {/* Active Report Content */}
      {activeTab === "earnings" && <EarningPayoutReportTab />}
      {activeTab === "inhouse" && <InhouseSaleReportTab filters={filters} />}
      {activeTab === "sellers" && <SellerSaleReportTab />}
      {activeTab === "stock" && <StockReportTab filters={filters} />}
      {activeTab === "wishlist" && <WishlistReportTab filters={filters} />}
      {activeTab === "searches" && <UserSearchesReportTab />}
      {activeTab === "commission" && <CommissionHistoryReportTab filters={filters} />}
      {activeTab === "orders" && <OrdersAnalyticsReportTab />}
    </div>
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<div className="h-80 animate-pulse rounded-2xl bg-white" />}>
      <AdminReportsContent />
    </Suspense>
  );
}
