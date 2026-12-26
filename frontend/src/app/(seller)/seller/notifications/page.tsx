"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerNotificationsPage() {
  const qc = useQueryClient();
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["seller-notifications"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Array<{ id: string; type: string; data: Record<string, unknown>; read_at: string | null; created_at: string }>>>("/seller/notifications")).data.data || [],
  });

  const markAllRead = async () => {
    try {
      const r = await apiClient.post("/seller/notifications/read-all");
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["seller-notifications"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={2} />;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-extrabold">
          <Bell className="h-5 w-5 text-[var(--sg-red)]" /> {tr("Seller Notifications")}</h1>
        <Button size="sm" variant="outline" onClick={markAllRead}>
          <CheckCheck className="h-4 w-4" /> {tr("Mark All Read")}</Button>
      </div>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-10 text-center text-xs text-[var(--sg-muted)]">
            {tr("You have no seller notifications.")}</div>
        ) : (
          items.map((n) => (
            <div key={n.id} className={`rounded-2xl border p-4 ${n.read_at ? "border-[var(--sg-border)] bg-white" : "border-[var(--sg-red)]/40 bg-red-50/30"}`}>
              <div className="flex justify-between text-xs font-bold">
                <span>{String(n.data?.order_code ? `Order #${n.data.order_code}` : n.type)}</span>
                <span className="text-[var(--sg-muted)]">{n.created_at}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--sg-ink)]">{String(n.data?.status || n.data?.message || "Account notification")}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
