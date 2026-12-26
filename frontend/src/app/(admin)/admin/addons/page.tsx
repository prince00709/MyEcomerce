"use client";

import React from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Puzzle } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button } from "@/components/ui/primitives";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface AddonsPayload {
  addons: Array<{ id: number; name: string; unique_identifier: string; version: string; activated: number }>;
  refunds: Array<{ id: number; order_code: string; customer_name: string; refund_amount: number; reason: string; refund_status: number }>;
  affiliates: Array<{ id: number; user_name: string; user_email: string; balance: number; status: number }>;
  club_points: Array<{ id: number; user_name: string; points: number; convert_status: number }>;
  stats: { wholesale_products: number; auction_products: number; preorder_products: number; refund_requests: number; affiliate_users: number };
}

export default function AdminAddonsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-addons"],
    queryFn: async () => (await apiClient.get<ApiResponse<AddonsPayload>>("/admin/addons")).data.data,
  });

  if (isLoading) return <TableSkeleton rows={6} cols={4} />;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tr("Addons & Extended Modules Hub")}
        subtitle={tr("Manage installed addons, affiliate settings, club points, and refund requests.")}
        badge={data?.addons?.length || 0}
      />

      <StatStrip
        animate
        items={[
          { label: tr("Wholesale Parts"), value: data?.stats?.wholesale_products ?? 0 },
          { label: tr("Refund Requests"), value: data?.stats?.refund_requests ?? 0, tone: (data?.stats?.refund_requests ?? 0) > 0 ? "warning" : "default" },
          { label: tr("Affiliate Users"), value: data?.stats?.affiliate_users ?? 0 },
          { label: tr("Preorder & Auction"), value: (data?.stats?.preorder_products ?? 0) + (data?.stats?.auction_products ?? 0) },
        ]}
      />

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-3">
        <h2 className="text-sm font-extrabold">{tr("Installed System Addons (POS, OTP, Refund, Club Point, Wholesale, Affiliate, Offline Payment, Seller Subscription)")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.addons || []).map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--sg-border)] p-4">
              <div>
                <div className="text-sm font-bold">{a.name}</div>
                <div className="font-mono text-[11px] text-[var(--sg-muted)]">{a.unique_identifier} • v{a.version}</div>
              </div>
              <Button
                size="sm"
                variant={a.activated ? "primary" : "outline"}
                onClick={async () => {
                  try {
                    await apiClient.post(`/admin/addons/${a.id}/toggle`);
                    notify.success(tr("{name} toggled.", { name: a.name }));
                    qc.invalidateQueries({ queryKey: ["admin-addons"] });
                    qc.invalidateQueries({ queryKey: ["bootstrap"] });
                  } catch (err) {
                    notify.error(getApiErrorMessage(err));
                  }
                }}
              >
                {a.activated ? tr("Active") : tr("Inactive")}
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-3">
          <h2 className="text-sm font-extrabold">{tr("Refund Requests (")}{data?.refunds?.length || 0})</h2>
          {!data?.refunds?.length ? (
            <p className="text-xs text-[var(--sg-muted)]">{tr("No refund requests.")}</p>
          ) : (
            data.refunds.map((r) => (
              <div key={r.id} className="rounded-xl border border-[var(--sg-border)] p-3 text-xs space-y-2">
                <div className="flex justify-between font-bold">
                  <span>{tr("Order #")}{r.order_code} ({r.customer_name})</span>
                  <span className="text-[var(--sg-red)]">{r.refund_amount} {baseCurrencySymbol()}</span>
                </div>
                <p className="text-[var(--sg-muted)]">{r.reason}</p>
                {r.refund_status === 0 ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={async () => {
                        await apiClient.post(`/admin/refunds/${r.id}/status`, { action: "approve" });
                        notify.success(tr("Refund approved."));
                        qc.invalidateQueries({ queryKey: ["admin-addons"] });
                      }}
                    >
                      {tr("Approve")}</Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await apiClient.post(`/admin/refunds/${r.id}/status`, { action: "reject", reject_reason: "Policy criteria not met" });
                        notify.info(tr("Refund rejected."));
                        qc.invalidateQueries({ queryKey: ["admin-addons"] });
                      }}
                    >
                      {tr("Reject")}</Button>
                  </div>
                ) : (
                  <Badge tone={r.refund_status === 1 ? "success" : "danger"}>{r.refund_status === 1 ? tr("Approved") : tr("Rejected")}</Badge>
                )}
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-3">
          <h2 className="text-sm font-extrabold">{tr("Affiliate Partners (")}{data?.affiliates?.length || 0})</h2>
          {!data?.affiliates?.length ? (
            <p className="text-xs text-[var(--sg-muted)]">{tr("No affiliate applications yet.")}</p>
          ) : (
            data.affiliates.map((af) => (
              <div key={af.id} className="flex items-center justify-between rounded-xl border border-[var(--sg-border)] p-3 text-xs">
                <div>
                  <div className="font-bold">{af.user_name}</div>
                  <div className="text-[var(--sg-muted)]">{af.user_email} {tr("• Balance:")}{" "}{af.balance} {baseCurrencySymbol()}</div>
                </div>
                <Button
                  size="sm"
                  variant={af.status ? "primary" : "outline"}
                  onClick={async () => {
                    await apiClient.post(`/admin/affiliates/${af.id}/status`, { status: !af.status });
                    notify.success(tr("Affiliate status updated."));
                    qc.invalidateQueries({ queryKey: ["admin-addons"] });
                  }}
                >
                  {af.status ? tr("Approved") : tr("Approve")}
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
