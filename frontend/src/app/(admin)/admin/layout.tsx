"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bell, Plus, RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import { AdminDashboardShell } from "@/components/admin/shell/AdminDashboardShell";
import { ClearCacheOverlay, type ClearCacheResult } from "@/components/admin/ClearCacheOverlay";
import { buildAdminNavRegistry } from "@/config/admin-nav-registry";
import { filterAdminNavByModules, isAdminPathAllowed } from "@/config/module-nav-filter";
import { apiClient } from "@/lib/api-client";
import { confirmAction } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isArabic, bootstrap, t } = useApp();
  const modules = bootstrap?.modules;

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

  const registry = useMemo(
    () => filterAdminNavByModules(buildAdminNavRegistry(isArabic, k, bootstrap?.user?.user_type === "admin"), modules),
    [isArabic, k, modules, t, bootstrap?.user?.user_type],
  );

  const [cacheTask, setCacheTask] = useState<Promise<ClearCacheResult> | null>(null);

  const handleClearCache = async () => {
    if (cacheTask) return;
    const confirmed = await confirmAction({
      title: tr("Clear application cache?"),
      text: tr("This flushes cached config, routes, and views so new settings take effect."),
      confirmButtonText: tr("Clear Cache"),
    });
    if (!confirmed) return;
    const task = apiClient
      .post<ApiResponse<{ freed_bytes: number | null }>>("/admin/system/clear-cache")
      .then((response) => ({
        freed_bytes: response.data?.data?.freed_bytes ?? null,
        message: response.data?.message,
      }));
    void task.catch(() => undefined);
    setCacheTask(task);
  };

  if (!isAdminPathAllowed(pathname, searchParams.toString(), modules)) {
    const key = pathname;
    return (
      <div className="p-8 text-center">
        <h1 className="text-xl font-extrabold">{tr("This module is inactive")}</h1>
        <p className="mt-2 text-sm text-[var(--sg-muted)]">
          {tr("This module has been turned OFF in the Addons & Extended Modules Hub.")}
        </p>
        <Link href="/admin/addons" className="mt-4 inline-block text-sm font-bold text-[var(--sg-red)]">
          {tr("Open Modules Hub")}
        </Link>
      </div>
    );
  }

  return (
    <>
    <AdminDashboardShell
      registry={registry}
      quickAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClearCache}
            disabled={!!cacheTask}
            title={tr("Clear Cache")}
            aria-label={tr("Clear Cache")}
            className="admin-btn inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${cacheTask ? "animate-spin" : ""}`} />
          </button>
          <Link
            href="/admin/orders"
            title={tr("Pending Alerts")}
            aria-label={tr("Pending Alerts")}
            className="admin-btn relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)]"
          >
            <Bell className="h-4 w-4" />
            {totalAlerts > 0 && (
              <span className="absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--admin-warn)] px-1 text-[10px] font-black leading-none text-white ring-2 ring-[var(--admin-card)] tabular-nums">
                {totalAlerts > 99 ? "99+" : totalAlerts}
              </span>
            )}
          </Link>
          <Link
            href="/admin/products/create"
            className="admin-btn admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr("Add New")}</span>
          </Link>
        </div>
      }
    >
      {children}
    </AdminDashboardShell>
    {cacheTask && (
      <ClearCacheOverlay
        task={cacheTask}
        onClose={(error) => {
          setCacheTask(null);
          if (error) {
            toast.error(tr("Failed to clear cache"));
            return;
          }
          toast.success(tr("Cache cleared"));
          refetch();
        }}
      />
    )}
    </>
  );
}
