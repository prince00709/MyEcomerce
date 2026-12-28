"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Share2,
  Sparkles,
  WalletCards,
} from "lucide-react";
import { baseCurrencyCode } from "@/lib/currency";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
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
  withdrawals: Array<{
    id: number;
    amount?: number;
    amount_formatted: string;
    status: number;
    created_at: string;
  }>;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerAffiliatePage() {
  const qc = useQueryClient();
  const [paypalEmail, setPaypalEmail] = useState("");
  const [bankInfo, setBankInfo] = useState("");
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [payoutFilter, setPayoutFilter] = useState<"all" | "paid" | "pending">("all");

  const { data, isLoading } = useQuery({
    queryKey: ["customer-affiliate"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<AffiliateData>>("/customer/affiliate")).data.data,
  });

  const withdrawals = data?.withdrawals || [];
  const paidCount = withdrawals.filter((w) => w.status === 1).length;
  const pendingCount = withdrawals.filter((w) => w.status !== 1).length;

  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => {
      if (payoutFilter === "paid") return w.status === 1;
      if (payoutFilter === "pending") return w.status !== 1;
      return true;
    });
  }, [withdrawals, payoutFilter]);

  const refUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?ref=${data?.referral_code || ""}` : "";

  const handleCopyRef = async () => {
    await navigator.clipboard.writeText(refUrl);
    setCopied(true);
    await notifySuccess(tr("Referral link copied to clipboard!"));
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareNative = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: tr("Shop with my referral link"),
          url: refUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyRef();
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Submit Affiliate Partner application?"),
      text: tr("Our team will review your payout details and activate your referral code."),
      confirmButtonText: tr("Submit Application"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/affiliate/apply", {
        paypal_email: paypalEmail.trim() || null,
        bank_information: bankInfo.trim() || null,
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
    const num = Number(withdrawAmount);
    if (!num || num <= 0) {
      await notifyError(tr("Enter a valid payout amount."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Request payout of {amount} {currency}?", {
        amount: num.toFixed(2),
        currency: baseCurrencyCode(),
      }),
      confirmButtonText: tr("Request Payout"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/affiliate/withdraw", { amount: num });
      await notifySuccess(r.data.message || tr("Payout request submitted"));
      setWithdrawAmount("");
      setWithdrawModalOpen(false);
      qc.invalidateQueries({ queryKey: ["customer-affiliate"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={3} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Affiliate Partner Program")}
        subtitle={tr("Share your personalized referral link and earn cash commissions on referred storefront orders.")}
        badge={
          data?.is_affiliate
            ? data.status === 1
              ? tr("Active Partner")
              : tr("Pending Approval")
            : tr("Partner Enrollment")
        }
        actions={
          data?.is_affiliate ? (
            <button
              type="button"
              onClick={() => setWithdrawModalOpen(true)}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black cursor-pointer active:scale-[0.98]"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" /> {tr("Request Payout")}
            </button>
          ) : undefined
        }
      />

      {!data?.is_affiliate ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="admin-card space-y-4 rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-6 lg:col-span-5">
            <span className="admin-accent-badge inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-black uppercase">
              <Sparkles className="h-3.5 w-3.5" /> {tr("Partner Perks")}
            </span>
            <h2 className="text-xl font-black text-[var(--admin-ink)]">
              {tr("Turn your recommendations into recurring payouts")}
            </h2>
            <ul className="space-y-2.5 text-xs text-[var(--admin-ink)]">
              {[
                tr("Unique referral link tracked across every category & flash deal"),
                tr("Real-time commission balance dashboard and payout tracker"),
                tr("Flexible bank transfer or digital email payouts"),
              ].map((perk, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <form
            onSubmit={handleApply}
            className="admin-card space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 lg:col-span-7"
          >
            <div className="flex items-center gap-3 border-b border-[var(--admin-line)] pb-4">
              <span className="admin-accent-badge flex h-11 w-11 items-center justify-center rounded-2xl">
                <Share2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-black text-[var(--admin-ink)]">
                  {tr("Apply to Become an Affiliate Partner")}
                </h2>
                <p className="text-xs text-[var(--admin-muted)]">
                  {tr("Provide your preferred payout channel below.")}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Payout Email")}
              </label>
              <Input
                type="email"
                value={paypalEmail}
                onChange={(e) => setPaypalEmail(e.target.value)}
                placeholder="payouts@example.com"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Bank / Mobile Banking / Payout Details")}
              </label>
              <Textarea
                rows={3}
                value={bankInfo}
                onChange={(e) => setBankInfo(e.target.value)}
                placeholder={tr("Bank Name, Account Holder Name, Account Number / Routing or MFS Number")}
                className={fieldCls}
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="admin-accent-btn rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer active:scale-[0.98] disabled:opacity-60"
              >
                {submitting ? tr("Submitting...") : tr("Submit Partner Application")}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <StatStrip
            items={[
              { label: tr("Earned Balance"), value: data.balance_formatted, tone: "success" },
              { label: tr("Total Payouts"), value: withdrawals.length },
              { label: tr("Completed Payouts"), value: paidCount, tone: "success" },
              {
                label: tr("Pending Review"),
                value: pendingCount,
                tone: pendingCount > 0 ? "warning" : "default",
              },
            ]}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="admin-card rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Earned Commission Balance")}
                </span>
                <WalletCards className="h-5 w-5 text-[var(--admin-ink)]" />
              </div>
              <div className="mt-2 text-3xl font-black tabular-nums text-[var(--admin-ink)]">
                {data.balance_formatted}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <Badge tone={data.status === 1 ? "success" : "warning"}>
                  {data.status === 1 ? tr("Active Partner") : tr("Pending Admin Approval")}
                </Badge>
                <button
                  type="button"
                  onClick={() => setWithdrawModalOpen(true)}
                  className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-black cursor-pointer active:scale-[0.98]"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" /> {tr("Withdraw Funds")}
                </button>
              </div>
            </div>

            <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Your Referral Link")}
                </p>
                <span className="font-mono text-[11px] font-black text-[var(--admin-ink)]">
                  {data.referral_code}
                </span>
              </div>
              <div className="flex gap-2">
                <Input readOnly value={refUrl} className={`font-mono text-xs ${fieldCls}`} />
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="admin-accent-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer active:scale-[0.98]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? tr("Copied") : tr("Copy")}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleShareNative}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-1.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" /> {tr("Share Link")}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(refUrl)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-1.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                >
                  WhatsApp <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] px-5 py-3.5">
              <h2 className="text-sm font-black text-[var(--admin-ink)]">
                {tr("Payout Requests")} ({filteredWithdrawals.length})
              </h2>
              <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
                {(["all", "paid", "pending"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setPayoutFilter(f)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize cursor-pointer ${
                      payoutFilter === f
                        ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                        : "text-[var(--admin-muted)]"
                    }`}
                  >
                    {tr(f)}
                  </button>
                ))}
              </div>
            </div>

            {filteredWithdrawals.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--admin-muted)]">
                {tr("No payout requests found.")}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                    <tr>
                      <th className="px-4 py-3 text-start">{tr("Amount")}</th>
                      <th className="px-4 py-3 text-start">{tr("Status")}</th>
                      <th className="px-4 py-3 text-end">{tr("Requested On")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--admin-line)]">
                    {filteredWithdrawals.map((w) => (
                      <tr key={w.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                        <td className="px-4 py-3 font-black tabular-nums text-[var(--admin-ink)]">
                          {w.amount_formatted}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={w.status === 1 ? "success" : "warning"}>
                            {w.status === 1 ? tr("Paid") : tr("Pending")}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-end text-[var(--admin-muted)]">
                          {w.created_at}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <AdminWorkspaceModal
            open={withdrawModalOpen}
            onClose={() => setWithdrawModalOpen(false)}
            title={tr("Request Affiliate Payout")}
            subtitle={tr("Available balance: {bal}", { bal: data.balance_formatted })}
            maxWidth="max-w-md"
            footer={
              <>
                <button
                  type="button"
                  onClick={() => setWithdrawModalOpen(false)}
                  className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
                >
                  {tr("Cancel")}
                </button>
                <button
                  type="submit"
                  form="affiliate-withdraw-form"
                  disabled={submitting}
                  className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  {submitting ? tr("Submitting...") : tr("Request Payout")}
                </button>
              </>
            }
          >
            <form id="affiliate-withdraw-form" onSubmit={handleWithdraw} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                  {tr("Payout Amount ({currency}) *", { currency: baseCurrencyCode() })}
                </label>
                <Input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="e.g. 500.00"
                  className={fieldCls}
                />
              </div>
              {data.paypal_email && (
                <p className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-[11px] text-[var(--admin-muted)]">
                  {tr("Registered Payout Email")}:{" "}
                  <strong className="text-[var(--admin-ink)]">{data.paypal_email}</strong>
                </p>
              )}
            </form>
          </AdminWorkspaceModal>
        </>
      )}
    </div>
  );
}
