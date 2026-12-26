"use client";

import React, { useState } from "react";
import { baseCurrencyCode } from "@/lib/currency";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Share2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface AffiliateData {
  is_affiliate: boolean;
  status: number | null;
  balance: number;
  balance_formatted: string;
  paypal_email: string | null;
  bank_information: string | null;
  referral_code: string;
  withdrawals: Array<{ id: number; amount_formatted: string; status: number; created_at: string }>;
}

export default function CustomerAffiliatePage() {
  const qc = useQueryClient();
  const [paypalEmail, setPaypalEmail] = useState("");
  const [bankInfo, setBankInfo] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-affiliate"],
    queryFn: async () => (await apiClient.get<ApiResponse<AffiliateData>>("/customer/affiliate")).data.data,
  });

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/affiliate/apply", {
        paypal_email: paypalEmail,
        bank_information: bankInfo,
      });
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["customer-affiliate"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post("/customer/affiliate/withdraw", { amount: Number(withdrawAmount) });
      notify.success(r.data.message);
      setWithdrawAmount("");
      qc.invalidateQueries({ queryKey: ["customer-affiliate"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={3} />;

  const refUrl = typeof window !== "undefined" ? `${window.location.origin}/?ref=${data?.referral_code || ""}` : "";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Share2 className="h-5 w-5 text-[var(--sg-red)]" />
        <h1 className="text-xl font-extrabold">{tr("Affiliate Partner Program")}</h1>
      </div>

      {!data?.is_affiliate ? (
        <form onSubmit={handleApply} className="max-w-xl space-y-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6">
          <h2 className="text-sm font-extrabold">{tr("Apply to Become an Affiliate Partner")}</h2>
          <p className="text-xs text-[var(--sg-muted)]">{tr("Earn commission on referred spare parts orders across Saudi Arabia.")}</p>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Payout Email")}</label>
            <Input type="email" value={paypalEmail} onChange={(e) => setPaypalEmail(e.target.value)} placeholder="payouts@example.com" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("IBAN / Bank Information")}</label>
            <Textarea rows={3} value={bankInfo} onChange={(e) => setBankInfo(e.target.value)} placeholder={tr("Bank Name, Account Holder, IBAN (SA...)")} />
          </div>
          <Button type="submit" disabled={submitting}>{submitting ? tr("Submitting...") : tr("Submit Application")}</Button>
        </form>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-[#111111] p-6 text-white">
              <div className="text-xs font-bold uppercase text-white/60">{tr("Affiliate Balance")}</div>
              <div className="mt-2 text-3xl font-black">{data.balance_formatted}</div>
              <div className="mt-3">
                <Badge tone={data.status === 1 ? "success" : "warning"}>
                  {data.status === 1 ? tr("Active Partner") : tr("Pending Admin Approval")}
                </Badge>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-3">
              <div className="text-xs font-extrabold uppercase text-[var(--sg-muted)]">{tr("Your Referral Link")}</div>
              <div className="flex gap-2">
                <Input readOnly value={refUrl} className="font-mono text-xs" />
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(refUrl);
                    notify.success(tr("Referral link copied!"));
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <form onSubmit={handleWithdraw} className="flex gap-2 pt-2">
                <Input type="number" min={1} required value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} placeholder={tr("Withdraw amount ({currency})", { currency: baseCurrencyCode() })} />
                <Button type="submit" size="sm">{tr("Withdraw")}</Button>
              </form>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
            <h2 className="mb-3 text-sm font-extrabold">{tr("Withdrawal History")}</h2>
            {!data.withdrawals.length ? (
              <p className="text-xs text-[var(--sg-muted)]">{tr("No withdrawal requests yet.")}</p>
            ) : (
              <div className="space-y-2">
                {data.withdrawals.map((w) => (
                  <div key={w.id} className="flex items-center justify-between border-b border-[var(--sg-border)] pb-2 text-xs">
                    <span>{w.created_at}</span>
                    <span className="font-bold text-[var(--sg-red)]">{w.amount_formatted}</span>
                    <Badge tone={w.status === 1 ? "success" : "warning"}>{w.status === 1 ? tr("Paid") : tr("Pending")}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
