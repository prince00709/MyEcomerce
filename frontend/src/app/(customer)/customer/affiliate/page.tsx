"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Share2, WalletCards } from "lucide-react";
import { baseCurrencyCode } from "@/lib/currency";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Input, Textarea } from "@/components/ui/primitives";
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

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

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
    const ok = await confirmAction({
      title: tr("Submit Affiliate Partner application?"),
      confirmButtonText: tr("Submit Application"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/affiliate/apply", {
        paypal_email: paypalEmail,
        bank_information: bankInfo,
      });
      await notifySuccess(r.data.message || tr("Application submitted"));
      qc.invalidateQueries({ queryKey: ["customer-affiliate"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Request payout of {amount} {currency}?", { amount: withdrawAmount, currency: baseCurrencyCode() }),
      confirmButtonText: tr("Request Payout"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const r = await apiClient.post("/customer/affiliate/withdraw", { amount: Number(withdrawAmount) });
      await notifySuccess(r.data.message || tr("Payout requested"));
      setWithdrawAmount("");
      qc.invalidateQueries({ queryKey: ["customer-affiliate"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={3} />;

  const refUrl = typeof window !== "undefined" ? `${window.location.origin}/?ref=${data?.referral_code || ""}` : "";

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Affiliate Partner Program")}
        subtitle={tr("Share your referral link and earn commissions on every referred storefront order.")}
        badge={data?.is_affiliate ? (data.status === 1 ? tr("Active Partner") : tr("Pending Approval")) : tr("Not Enrolled")}
      />

      {!data?.is_affiliate ? (
        <form
          onSubmit={handleApply}
          className="admin-card max-w-2xl space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6"
        >
          <div className="flex items-center gap-3 border-b border-[var(--admin-line)] pb-4">
            <span className="admin-accent-badge flex h-11 w-11 items-center justify-center rounded-2xl">
              <Share2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Apply to Become an Affiliate Partner")}</h2>
              <p className="text-xs text-[var(--admin-muted)]">{tr("Earn referral commissions on completed orders placed through your unique link.")}</p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Payout Email")}</label>
            <Input type="email" value={paypalEmail} onChange={(e) => setPaypalEmail(e.target.value)} placeholder="payouts@example.com" className={fieldCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Bank / Payout Account Information")}</label>
            <Textarea
              rows={3}
              value={bankInfo}
              onChange={(e) => setBankInfo(e.target.value)}
              placeholder={tr("Bank Name, Account Holder Name, Account Number / Routing")}
              className={fieldCls}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="admin-accent-btn rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {submitting ? tr("Submitting...") : tr("Submit Application")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="admin-card rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">{tr("Earned Commission Balance")}</span>
                <WalletCards className="h-5 w-5 text-[var(--admin-ink)]" />
              </div>
              <div className="mt-2 text-3xl font-black text-[var(--admin-ink)]">{data.balance_formatted}</div>
              <div className="mt-3">
                <Badge tone={data.status === 1 ? "success" : "warning"}>
                  {data.status === 1 ? tr("Active Partner") : tr("Pending Admin Approval")}
                </Badge>
              </div>
            </div>

            <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
              <p className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">{tr("Your Referral Link")}</p>
              <div className="flex gap-2">
                <Input readOnly value={refUrl} className={`font-mono text-xs ${fieldCls}`} />
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(refUrl);
                    await notifySuccess(tr("Referral link copied!"));
                  }}
                  className="admin-accent-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> {tr("Copy")}
                </button>
              </div>
              <form onSubmit={handleWithdraw} className="flex gap-2 pt-2">
                <Input
                  type="number"
                  min={1}
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={tr("Payout amount ({currency})", { currency: baseCurrencyCode() })}
                  className={fieldCls}
                />
                <button
                  type="submit"
                  className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                >
                  {tr("Withdraw")}
                </button>
              </form>
            </div>
          </div>

          {/* Payout History */}
          <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
            <div className="border-b border-[var(--admin-line)] px-5 py-3.5">
              <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Payout Requests")} ({data.withdrawals?.length || 0})</h2>
            </div>
            {!data.withdrawals?.length ? (
              <p className="py-8 text-center text-xs text-[var(--admin-muted)]">{tr("No payout requests yet.")}</p>
            ) : (
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="px-4 py-3 text-start">{tr("Amount")}</th>
                    <th className="px-4 py-3 text-start">{tr("Status")}</th>
                    <th className="px-4 py-3 text-end">{tr("Requested On")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {data.withdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-3 font-black text-[var(--admin-ink)]">{w.amount_formatted}</td>
                      <td className="px-4 py-3">
                        <Badge tone={w.status === 1 ? "success" : "warning"}>{w.status === 1 ? tr("Paid") : tr("Pending")}</Badge>
                      </td>
                      <td className="px-4 py-3 text-end text-[var(--admin-muted)]">{w.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
