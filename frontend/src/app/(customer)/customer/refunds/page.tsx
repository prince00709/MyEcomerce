"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface RefundsPayload {
  refunds: Array<{
    id: number;
    order_code: string;
    refund_amount_formatted: string;
    reason: string;
    refund_status: number;
    reject_reason: string | null;
    created_at: string;
  }>;
  eligible_orders: Array<{
    id: number;
    code: string;
    items: Array<{ id: number; product_name: string; price_formatted: string }>;
  }>;
}

export default function CustomerRefundsPage() {
  const qc = useQueryClient();
  const [orderDetailId, setOrderDetailId] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-refunds"],
    queryFn: async () => (await apiClient.get<ApiResponse<RefundsPayload>>("/customer/refunds")).data.data,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetailId) return notify.warning(tr("Please select an order item."));
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/refunds", { order_detail_id: Number(orderDetailId), reason });
      notify.success(r.data.message);
      setOrderDetailId("");
      setReason("");
      qc.invalidateQueries({ queryKey: ["customer-refunds"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  const eligibleItems = (data?.eligible_orders || []).flatMap((o) =>
    o.items.map((i) => ({ ...i, orderCode: o.code }))
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <RotateCcw className="h-5 w-5 text-[var(--sg-red)]" />
        <h1 className="text-xl font-extrabold">{tr("Refunds & Return Requests")}</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-5">
          <h2 className="text-sm font-extrabold">{tr("Request a Refund / Return")}</h2>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Order Item")}</label>
            <Select value={orderDetailId} onChange={(e) => setOrderDetailId(e.target.value)} required>
              <option value="">{tr("Select eligible order item...")}</option>
              {eligibleItems.map((it) => (
                <option key={it.id} value={it.id}>
                  #{it.orderCode} — {it.product_name} ({it.price_formatted})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Reason for Return / Refund")}</label>
            <Textarea required minLength={5} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr("Describe fitment issue, damage, or discrepancy...")} />
          </div>
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? tr("Submitting...") : tr("Submit Refund Request")}
          </Button>
        </form>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-7">
          <h2 className="mb-4 text-sm font-extrabold">{tr("Submitted Refund Requests (")}{data?.refunds?.length || 0})</h2>
          {!data?.refunds?.length ? (
            <p className="py-8 text-center text-xs text-[var(--sg-muted)]">{tr("You have no refund requests.")}</p>
          ) : (
            <div className="space-y-3">
              {data.refunds.map((r) => (
                <div key={r.id} className="rounded-xl border border-[var(--sg-border)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold">{tr("Order #")}{r.order_code}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[var(--sg-red)]">{r.refund_amount_formatted}</span>
                      <Badge tone={r.refund_status === 1 ? "success" : r.refund_status === 2 ? "danger" : "warning"}>
                        {r.refund_status === 1 ? tr("Approved") : r.refund_status === 2 ? tr("Rejected") : tr("Pending")}
                      </Badge>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-[var(--sg-ink)]">{r.reason}</p>
                  {r.reject_reason && <p className="mt-1 text-xs text-red-600">{tr("Rejection note:")}{" "}{r.reject_reason}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
