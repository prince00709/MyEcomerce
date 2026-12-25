"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusCircle, Wallet } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

interface WalletData {
  balance: number;
  balance_formatted: string;
  transactions: Array<{
    id: number;
    amount_formatted: string;
    payment_method: string;
    payment_details: string;
    approval: boolean;
    offline_payment: boolean;
    created_at: string;
  }>;
  manual_payment_methods: Array<{ id: number; heading: string; type: string }>;
}

export default function CustomerWalletPage() {
  const qc = useQueryClient();
  const [amount, setAmount] = useState("250");
  const [method, setMethod] = useState("Bank Transfer");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-wallet"],
    queryFn: async () => (await apiClient.get<ApiResponse<WalletData>>("/customer/wallet")).data.data,
  });

  const handleRecharge = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/wallet/recharge", {
        amount: Number(amount),
        payment_method: method,
        payment_details: details,
        offline_payment: true,
      });
      notify.success(r.data.message);
      setDetails("");
      qc.invalidateQueries({ queryKey: ["customer-wallet"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#111111] p-6 text-white">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60">
            <Wallet className="h-4 w-4 text-[var(--sg-red)]" />
            <span>My Wallet Balance</span>
          </div>
          <div className="mt-2 text-3xl font-black">{data?.balance_formatted || "0.00 SAR"}</div>
        </div>
        <p className="max-w-sm text-xs text-white/70">
          Use your SpareGate wallet balance for instant checkout on spare parts and wholesale B2B orders.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleRecharge} className="space-y-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <PlusCircle className="h-4 w-4 text-[var(--sg-red)]" />
            <span>Recharge Wallet</span>
          </h2>
          <div>
            <label className="mb-1 block text-xs font-bold">Amount (SAR)</label>
            <Input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Payment Method</label>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="Bank Transfer">Bank Transfer (Offline)</option>
              <option value="Mada / Online">Mada / Online Payment</option>
              {(data?.manual_payment_methods || []).map((m) => (
                <option key={m.id} value={m.heading}>{m.heading}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">Transaction Reference / Notes</label>
            <Textarea rows={2} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Transfer reference number or receipt notes" />
          </div>
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? "Submitting..." : "Submit Recharge Request"}
          </Button>
        </form>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-7">
          <h2 className="mb-4 text-sm font-extrabold">Wallet Recharge History</h2>
          {!data?.transactions?.length ? (
            <p className="py-8 text-center text-xs text-[var(--sg-muted)]">No wallet transactions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--sg-border)] text-[var(--sg-muted)]">
                    <th className="py-2.5 text-start">Date</th>
                    <th className="py-2.5 text-start">Method</th>
                    <th className="py-2.5 text-start">Amount</th>
                    <th className="py-2.5 text-start">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.map((t) => (
                    <tr key={t.id} className="border-b border-[var(--sg-border)]">
                      <td className="py-2.5">{t.created_at}</td>
                      <td className="py-2.5 font-semibold">{t.payment_method}</td>
                      <td className="py-2.5 font-bold text-[var(--sg-red)]">{t.amount_formatted}</td>
                      <td className="py-2.5">
                        <Badge tone={t.approval ? "success" : "warning"}>{t.approval ? "Approved" : "Pending"}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
