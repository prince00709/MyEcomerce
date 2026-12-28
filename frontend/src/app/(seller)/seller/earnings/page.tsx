"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  Loader2,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, AdminQueryError, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import { baseCurrencyCode, baseCurrencySymbol } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { localizeDigits, tr } from "@/lib/i18n";

interface SellerEarningsPayload {
  balance: number;
  balance_formatted: string;
  available_balance: number;
  available_balance_formatted: string;
  total_earned: number;
  total_earned_formatted: string;
  total_commission: number;
  total_commission_formatted: string;
  pending_withdrawals: number;
  pending_withdrawals_formatted: string;
  bank_configured: boolean;
  bank_summary?: {
    bank_name?: string;
    bank_acc_name?: string;
    bank_acc_no?: string;
    bank_routing_no?: string;
  } | null;
  requests: Array<{
    id: number;
    amount: number;
    amount_formatted: string;
    status: number;
    message: string;
    created_at: string;
  }>;
  commissions: Array<{
    id: number;
    order_id: number;
    order_code: string;
    admin_commission: number;
    admin_commission_formatted: string;
    seller_earning: number;
    seller_earning_formatted: string;
    created_at: string;
  }>;
  payments: Array<{
    id: number;
    amount: number;
    amount_formatted: string;
    payment_method: string;
    txn_code: string;
    payment_details: string;
    created_at: string;
  }>;
}

export default function SellerEarningsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"requests" | "commissions" | "payments">("requests");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "paid">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["seller-earnings"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerEarningsPayload>>("/seller/earnings")).data.data,
  });

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.requests || []).filter((r) => {
      if (statusFilter === "pending" && r.status !== 0) return false;
      if (statusFilter === "paid" && r.status !== 1) return false;
      if (!q) return true;
      return `${r.id} ${r.amount_formatted} ${r.message} ${r.created_at}`.toLowerCase().includes(q);
    });
  }, [data?.requests, search, statusFilter]);

  const filteredCommissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.commissions || []).filter(
      (c) => !q || `${c.order_code} ${c.seller_earning_formatted} ${c.created_at}`.toLowerCase().includes(q)
    );
  }, [data?.commissions, search]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.payments || []).filter(
      (p) => !q || `${p.payment_method} ${p.txn_code} ${p.amount_formatted} ${p.created_at}`.toLowerCase().includes(q)
    );
  }, [data?.payments, search]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      await notifyError(tr("Enter a valid payout amount."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Submit payout withdrawal request?"),
      text: `${tr("Amount")}: ${num.toFixed(2)} ${baseCurrencyCode()}`,
      confirmButtonText: tr("Submit Request"),
      icon: "question",
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      const r = await apiClient.post("/seller/withdrawals", { amount: num, message: message.trim() });
      setModalOpen(false);
      setAmount("");
      setMessage("");
      qc.invalidateQueries({ queryKey: ["seller-earnings"] });
      qc.invalidateQueries({ queryKey: ["seller-dashboard"] });
      await notifySuccess(r.data?.message || tr("Withdrawal request submitted."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (id: number, formatted: string) => {
    const ok = await confirmAction({
      title: tr("Cancel pending withdrawal ({amount})?", { amount: formatted }),
      text: tr("The request will be removed from the admin payout queue."),
      confirmButtonText: tr("Cancel Request"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/seller/withdrawals/${id}`);
      qc.invalidateQueries({ queryKey: ["seller-earnings"] });
      await notifySuccess(tr("Withdrawal request cancelled."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (tab === "requests") {
      if (!filteredRequests.length) return void notifyError(tr("No withdrawal requests to export."));
      downloadCsv(
        `seller-withdrawals-${stamp}.csv`,
        [tr("ID"), tr("Amount"), tr("Status"), tr("Note"), tr("Date")],
        filteredRequests.map((r) => [r.id, r.amount_formatted, r.status === 1 ? "Paid" : "Pending", r.message, r.created_at])
      );
    } else if (tab === "commissions") {
      if (!filteredCommissions.length) return void notifyError(tr("No commission records to export."));
      downloadCsv(
        `seller-commissions-${stamp}.csv`,
        [tr("Order"), tr("Seller Earning"), tr("Admin Commission"), tr("Date")],
        filteredCommissions.map((c) => [c.order_code, c.seller_earning_formatted, c.admin_commission_formatted, c.created_at])
      );
    } else {
      if (!filteredPayments.length) return void notifyError(tr("No payouts to export."));
      downloadCsv(
        `seller-payouts-${stamp}.csv`,
        [tr("Amount"), tr("Method"), tr("Txn Code"), tr("Details"), tr("Date")],
        filteredPayments.map((p) => [p.amount_formatted, p.payment_method, p.txn_code, p.payment_details, p.created_at])
      );
    }
    void notifySuccess(tr("Financial statement CSV downloaded"));
  };

  const handlePrint = () => {
    if (!data) return;
    const kpis = [
      { label: tr("Available Balance"), value: data.available_balance_formatted },
      { label: tr("Total Earned"), value: data.total_earned_formatted },
      { label: tr("Platform Commission"), value: data.total_commission_formatted },
      { label: tr("Pending Payouts"), value: data.pending_withdrawals_formatted },
    ];
    if (tab === "requests") {
      printTableReport({
        title: tr("Seller Withdrawal Requests Statement"),
        kpis,
        headers: [tr("ID"), tr("Amount"), tr("Status"), tr("Note"), tr("Date")],
        rows: filteredRequests.map((r) => [`#${r.id}`, r.amount_formatted, r.status === 1 ? tr("Paid") : tr("Pending"), r.message || "—", r.created_at]),
      });
    } else if (tab === "commissions") {
      printTableReport({
        title: tr("Seller Commission Ledger"),
        kpis,
        headers: [tr("Order"), tr("Seller Earning"), tr("Platform Commission"), tr("Date")],
        rows: filteredCommissions.map((c) => [c.order_code, c.seller_earning_formatted, c.admin_commission_formatted, c.created_at]),
      });
    } else {
      printTableReport({
        title: tr("Seller Admin Payout History"),
        kpis,
        headers: [tr("Amount"), tr("Method"), tr("Transaction Code"), tr("Date")],
        rows: filteredPayments.map((p) => [p.amount_formatted, p.payment_method, p.txn_code || "—", p.created_at]),
      });
    }
  };

  if (isLoading) return <TableSkeleton rows={5} />;
  if (isError || !data) {
    return (
      <AdminQueryError
        title={tr("Earnings ledger unavailable")}
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Earnings, Commissions & Payouts")}
        subtitle={tr("Monitor net shop earnings, inspect commission deductions, and submit verified payout withdrawals.")}
        badge={localizeDigits(data.available_balance_formatted)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handlePrint} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Printer className="h-3.5 w-3.5" /> {tr("Print Statement")}
            </button>
            <button type="button" onClick={handleExportCsv} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Download className="h-3.5 w-3.5" /> {tr("CSV")}
            </button>
            <button type="button" onClick={() => setModalOpen(true)} className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold">
              <Plus className="h-4 w-4" /> {tr("Request Withdrawal")}
            </button>
          </div>
        }
      />

      {/* Balance Hero + Bank Readiness */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="admin-card-dark flex flex-col justify-between rounded-[26px] border border-white/10 p-6 lg:col-span-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">{tr("Available Payout Balance")}</p>
              <p className="mt-2 text-3xl font-black tracking-tight tabular-nums sm:text-4xl">
                {localizeDigits(data.available_balance_formatted)}
              </p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs">
            <span className="opacity-75">{tr("Pending requests:")} <strong>{localizeDigits(data.pending_withdrawals_formatted)}</strong></span>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-3.5 text-xs font-extrabold"
            >
              <DollarSign className="h-3.5 w-3.5" /> {tr("Withdraw Now")}
            </button>
          </div>
        </div>

        <div className="admin-card flex flex-col justify-between rounded-[26px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5">
              <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Total Earned")}</p>
              <p className="mt-1 text-lg font-black text-emerald-600 tabular-nums">{localizeDigits(data.total_earned_formatted)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5">
              <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Platform Commission")}</p>
              <p className="mt-1 text-lg font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(data.total_commission_formatted)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5">
              <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Completed Payouts")}</p>
              <p className="mt-1 text-lg font-black text-[var(--admin-ink)] tabular-nums">{data.payments.length}</p>
            </div>
          </div>

          <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs ${data.bank_configured ? "border-emerald-500/25 bg-emerald-500/10" : "border-amber-500/30 bg-amber-500/10"}`}>
            <div className="flex items-center gap-2.5">
              {data.bank_configured ? <Building2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
              <div>
                <p className="font-bold text-[var(--admin-ink)]">
                  {data.bank_configured
                    ? `${data.bank_summary?.bank_name} · ${data.bank_summary?.bank_acc_no}`
                    : tr("Payout bank account not configured yet")}
                </p>
                <p className="text-[11px] text-[var(--admin-muted)]">
                  {data.bank_configured
                    ? `${tr("Account Holder:")} ${data.bank_summary?.bank_acc_name || "—"}`
                    : tr("Add your bank name, account holder, and IBAN/account number before withdrawing.")}
                </p>
              </div>
            </div>
            <Link href="/seller/profile" className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-1.5 text-[11px] font-bold text-[var(--admin-ink)]">
              {tr("Manage Bank")} <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "requests", label: `${tr("Withdrawal Requests")} (${data.requests.length})` },
              { id: "commissions", label: `${tr("Commission Ledger")} (${data.commissions.length})` },
              { id: "payments", label: `${tr("Admin Payouts")} (${data.payments.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                tab === t.id
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                  : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search records...")}
              className="h-9 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none"
            />
          </div>
          {tab === "requests" && (
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="h-9 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <option value="all">{tr("All Statuses")}</option>
              <option value="pending">{tr("Pending")}</option>
              <option value="paid">{tr("Paid")}</option>
            </select>
          )}
        </div>
      </div>

      {/* Tables */}
      <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
        <div className="overflow-x-auto">
          {tab === "requests" && (
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[10px] font-black uppercase text-[var(--admin-muted)]">
                  <th className="px-5 py-3.5 text-start">{tr("Request #")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Amount")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Note / Account")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Date")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3.5 text-end">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {filteredRequests.length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-12 text-center text-xs text-[var(--admin-muted)]">{tr("No withdrawal requests yet.")}</td></tr>
                ) : (
                  filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-[var(--admin-bg)]/45">
                      <td className="px-5 py-3.5 font-mono font-bold text-[var(--admin-ink)]">#{req.id}</td>
                      <td className="px-5 py-3.5 font-black text-[var(--admin-ink)] tabular-nums">{req.amount_formatted}</td>
                      <td className="max-w-xs truncate px-5 py-3.5 text-[var(--admin-muted)]">{req.message || "—"}</td>
                      <td className="px-5 py-3.5 text-[var(--admin-muted)] tabular-nums">{req.created_at}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${req.status === 1 ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                          {req.status === 1 ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {req.status === 1 ? tr("Paid") : tr("Pending")}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-end">
                        {req.status === 0 && (
                          <button type="button" onClick={() => void handleCancelRequest(req.id, req.amount_formatted)} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-600">
                            <Trash2 className="h-3 w-3" /> {tr("Cancel")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "commissions" && (
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[10px] font-black uppercase text-[var(--admin-muted)]">
                  <th className="px-5 py-3.5 text-start">{tr("Order")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Seller Earning")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Platform Commission")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Date")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {filteredCommissions.length === 0 ? (
                  <tr><td colSpan={4} className="px-5 py-12 text-center text-xs text-[var(--admin-muted)]">{tr("No commission history recorded yet.")}</td></tr>
                ) : (
                  filteredCommissions.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--admin-bg)]/45">
                      <td className="px-5 py-3.5 font-mono font-bold text-[var(--admin-ink)]">#{c.order_code}</td>
                      <td className="px-5 py-3.5 font-black text-emerald-600 tabular-nums">{c.seller_earning_formatted}</td>
                      <td className="px-5 py-3.5 font-bold text-[var(--admin-muted)] tabular-nums">{c.admin_commission_formatted}</td>
                      <td className="px-5 py-3.5 text-[var(--admin-muted)] tabular-nums">{c.created_at}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "payments" && (
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[10px] font-black uppercase text-[var(--admin-muted)]">
                  <th className="px-5 py-3.5 text-start">{tr("Amount")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Method")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Txn Reference")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Date")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {filteredPayments.length === 0 ? (
                  <tr><td colSpan={4} className="px-5 py-12 text-center text-xs text-[var(--admin-muted)]">{tr("No admin payouts received yet.")}</td></tr>
                ) : (
                  filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--admin-bg)]/45">
                      <td className="px-5 py-3.5 font-black text-emerald-600 tabular-nums">{p.amount_formatted}</td>
                      <td className="px-5 py-3.5 font-bold uppercase text-[var(--admin-ink)]">{p.payment_method}</td>
                      <td className="px-5 py-3.5 font-mono text-[var(--admin-muted)]">{p.txn_code || p.payment_details || "—"}</td>
                      <td className="px-5 py-3.5 text-[var(--admin-muted)] tabular-nums">{p.created_at}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* REQUEST WITHDRAWAL MODAL */}
      <AdminWorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={tr("Request Payout Withdrawal")}
        subtitle={`${tr("Available Balance:")} ${data.available_balance_formatted}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleRequestSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Withdrawal Amount ({currency})", { currency: baseCurrencyCode() })} *
            </label>
            <input
              type="number"
              min={1}
              max={data.available_balance > 0 ? data.available_balance : undefined}
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`e.g. ${Math.min(1000, Math.max(100, data.available_balance)).toFixed(2)}`}
              className="h-11 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-sm font-black tabular-nums text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
            {data.available_balance > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[0.25, 0.5, 0.75, 1].map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAmount((data.available_balance * ratio).toFixed(2))}
                    className="cursor-pointer rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)]"
                  >
                    {ratio === 1 ? `${tr("Max")} (${baseCurrencySymbol()}${data.available_balance.toFixed(0)})` : `${Math.round(ratio * 100)}%`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Payout Note / Bank Reference")}</label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={tr("Preferred bank branch, routing note, or instructions...")}
              className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="h-10 cursor-pointer rounded-xl border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]">
              {tr("Cancel")}
            </button>
            <button type="submit" disabled={submitting} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold disabled:opacity-50">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <DollarSign className="h-4 w-4" />}
              {tr("Submit Withdrawal Request")}
            </button>
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
