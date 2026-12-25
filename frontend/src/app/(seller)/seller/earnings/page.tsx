"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DollarSign } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function SellerEarningsPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["seller-withdrawals"],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<{
          balance: number;
          balance_formatted: string;
          requests: Array<{ id: number; amount: number; status: number; message?: string; created_at: string }>;
        }>
      >("/seller/withdrawals");
      return r.data.data;
    },
  });

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post("/seller/withdrawals", { amount: Number(amount), message });
      notify.success(r.data.message);
      setAmount("");
      setMessage("");
      qc.invalidateQueries({ queryKey: ["seller-withdrawals"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading || !data) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#111111] p-6 text-white">
        <div className="text-xs text-white/65">{isArabic ? "الرصيد القابل للسحب" : "Available Balance"}</div>
        <div className="mt-1 text-3xl font-extrabold text-[var(--sg-red)]">{data.balance_formatted}</div>
      </div>

      <form onSubmit={handleRequest} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
        <h2 className="text-sm font-extrabold">{isArabic ? "طلب سحب رصيد" : "Request Payout Withdrawal"}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input type="number" min={1} step="0.01" required placeholder="Amount (SAR)" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Textarea rows={1} placeholder="Bank IBAN / Note" value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <Button type="submit">
          <DollarSign className="h-4 w-4" />
          {isArabic ? "إرسال الطلب" : "Submit Request"}
        </Button>
      </form>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-3">
        <h2 className="text-sm font-extrabold">{isArabic ? "سجل طلبات السحب" : "Withdrawal History"}</h2>
        {data.requests.map((req) => (
          <div key={req.id} className="flex items-center justify-between border-b border-[var(--sg-border)] pb-2.5 text-sm">
            <div>
              <div className="font-bold">{req.amount} SAR</div>
              <div className="text-xs text-[var(--sg-muted)]">{req.message} • {req.created_at}</div>
            </div>
            <span className="rounded-full bg-[var(--sg-surface)] px-2.5 py-0.5 text-xs font-bold">
              {req.status === 1 ? "Paid" : "Pending"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
