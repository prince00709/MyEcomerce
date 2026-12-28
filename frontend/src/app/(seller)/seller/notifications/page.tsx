"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, ExternalLink, Package, Search, ShieldCheck, Wallet } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, AdminQueryError, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerNotificationItem {
  id: string;
  type: string;
  title?: string;
  notification_text?: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export default function SellerNotificationsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread" | "read">("all");
  const [search, setSearch] = useState("");

  const { data: items = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["seller-notifications"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerNotificationItem[]>>("/seller/notifications")).data.data || [],
  });

  const unreadCount = useMemo(() => items.filter((n) => !n.read_at).length, [items]);
  const readCount = items.length - unreadCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((n) => {
      if (filter === "unread" && n.read_at) return false;
      if (filter === "read" && !n.read_at) return false;
      if (!q) return true;
      const text = `${n.title || ""} ${n.notification_text || ""} ${n.type} ${String(n.data?.order_code || "")} ${String(n.data?.message || "")}`.toLowerCase();
      return text.includes(q);
    });
  }, [items, filter, search]);

  const markAllRead = async () => {
    if (unreadCount === 0) return;
    const ok = await confirmAction({
      title: tr("Mark all notifications as read?"),
      text: tr("{count} unread alert(s) will be cleared.", { count: unreadCount }),
      confirmButtonText: tr("Mark All Read"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const r = await apiClient.post("/seller/notifications/read-all");
      qc.invalidateQueries({ queryKey: ["seller-notifications"] });
      qc.invalidateQueries({ queryKey: ["seller-nav-kpis"] });
      await notifySuccess(r.data?.message || tr("All notifications marked as read."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={2} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load notifications")}
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Seller Notifications")}
        subtitle={tr("Real-time order updates, payout approvals, verification alerts, and store activity.")}
        badge={`${unreadCount} ${tr("unread")}`}
        actions={
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={() => void markAllRead()}
            className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-45"
          >
            <CheckCheck className="h-4 w-4" />
            {tr("Mark All Read")}
          </button>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Alerts"), value: items.length },
          { label: tr("Unread"), value: unreadCount, tone: unreadCount > 0 ? "warning" : "success" },
          { label: tr("Read"), value: readCount, tone: "success" },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `${tr("All")} (${items.length})` },
              { id: "unread", label: `${tr("Unread")} (${unreadCount})` },
              { id: "read", label: `${tr("Read")} (${readCount})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === pill.id
                  ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                  : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search notifications...")}
            className="h-9 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] py-14 text-center">
          <Bell className="mx-auto h-9 w-9 text-[var(--admin-muted)] opacity-50" />
          <p className="mt-2.5 text-sm font-bold text-[var(--admin-ink)]">{tr("You are all caught up")}</p>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">{tr("No seller notifications match your current filter.")}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => {
            const orderId = n.data?.order_id ? Number(n.data.order_id) : null;
            const orderCode = n.data?.order_code ? String(n.data.order_code) : null;
            const isOrder = Boolean(orderId || orderCode || n.type.toLowerCase().includes("order"));
            const isPayout = n.type.toLowerCase().includes("payout") || n.type.toLowerCase().includes("withdraw");
            const Icon = isOrder ? Package : isPayout ? Wallet : ShieldCheck;
            const href = orderId ? `/seller/orders/${orderId}` : isPayout ? "/seller/earnings" : null;

            return (
              <div
                key={n.id}
                className={`admin-card flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-4 transition ${
                  n.read_at
                    ? "border-[var(--admin-line)] bg-[var(--admin-card)]"
                    : "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/40"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${n.read_at ? "bg-[var(--admin-bg)] text-[var(--admin-muted)]" : "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-extrabold text-[var(--admin-ink)]">
                        {n.title || (orderCode ? `${tr("Order")} #${orderCode}` : n.type)}
                      </p>
                      {!n.read_at && (
                        <span className="rounded-full bg-[var(--admin-warn)] px-2 py-0.5 text-[9px] font-black uppercase text-white">
                          {tr("New")}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
                      {n.notification_text || String(n.data?.message || n.data?.status || tr("Account activity update"))}
                    </p>
                    <p className="mt-1.5 font-mono text-[10px] text-[var(--admin-muted)]">{n.created_at}</p>
                  </div>
                </div>

                {href && (
                  <Link
                    href={href}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                  >
                    {tr("View")} <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
