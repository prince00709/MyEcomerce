"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bell, Plus, RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import { AdminDashboardShell } from "@/components/admin/shell/AdminDashboardShell";
import { buildAdminNavRegistry } from "@/config/admin-nav-registry";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { isArabic } = useApp();

  const { data: overview, refetch } = useQuery({
    queryKey: ["admin-nav-kpis"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            kpis: {
              pending_orders: number;
              pending_products: number;
              pending_sellers: number;
              pending_b2b: number;
              pending_rfqs: number;
              pending_withdrawals: number;
            };
          }>
        >("/admin/dashboard")
      ).data.data,
    staleTime: 60_000,
    retry: false,
  });

  const k = overview?.kpis;
  const totalAlerts =
    (k?.pending_orders || 0) +
    (k?.pending_b2b || 0) +
    (k?.pending_rfqs || 0) +
    (k?.pending_withdrawals || 0);

  const registry = useMemo(() => buildAdminNavRegistry(isArabic, k), [isArabic, k]);

  const handleClearCache = async () => {
    try {
      await apiClient.post("/admin/system/clear-cache");
      toast.success(isArabic ? "تم مسح الكاش" : "Cache cleared");
      refetch();
    } catch {
      toast.error("Failed to clear cache");
    }
  };

  return (
    <AdminDashboardShell
      registry={registry}
      quickAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClearCache}
            title={isArabic ? "مسح الكاش" : "Clear Cache"}
            className="admin-btn hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)] sm:inline-flex"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <Link
            href="/admin/products/create"
            className="admin-btn admin-accent-btn hidden h-11 items-center gap-1.5 rounded-full px-4 text-xs font-bold sm:inline-flex"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isArabic ? "إضافة جديد" : "Add New"}</span>
          </Link>
          <Link
            href="/admin/orders"
            title={isArabic ? "التنبيهات المعلقة" : "Pending Alerts"}
            className="admin-btn relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)]"
          >
            <Bell className="h-4 w-4" />
            {totalAlerts > 0 && (
              <span className="absolute -end-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--admin-warn)] px-1 text-[9px] font-black text-white tabular-nums">
                {totalAlerts}
              </span>
            )}
          </Link>
        </div>
      }
    >
      {children}
    </AdminDashboardShell>
  );
}
