"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import {
  downloadCsv,
  isWithinDateRange,
  parseAmountNumber,
  printTableReport,
} from "@/lib/export-print";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface RefundRow {
  id: number;
  order_code: string;
  refund_amount_formatted: string;
  reason: string;
  refund_status: number;
  reject_reason: string | null;
  created_at: string;
}

interface RefundsPayload {
  refunds: RefundRow[];
  eligible_orders: Array<{
    id: number;
    code: string;
    items: Array<{ id: number; product_name: string; price_formatted: string }>;
  }>;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

function refundStatusLabel(status: number): string {
  return status === 1 ? tr("Approved") : status === 2 ? tr("Rejected") : tr("Pending");
}

export default function CustomerRefundsPage() {
  const qc = useQueryClient();
  const reduced = useReducedMotion();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "amount_desc" | "amount_asc">("newest");
  const [modalOpen, setModalOpen] = useState(false);
  const [inspectClaim, setInspectClaim] = useState<RefundRow | null>(null);
  const [orderDetailId, setOrderDetailId] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-refunds"],
    queryFn: async () => (await apiClient.get<ApiResponse<RefundsPayload>>("/customer/refunds")).data.data,
  });

  const refunds = data?.refunds || [];
  const eligibleItems = useMemo(
    () => (data?.eligible_orders || []).flatMap((o) => o.items.map((i) => ({ ...i, orderCode: o.code }))),
    [data?.eligible_orders]
  );

  const selectedEligible = useMemo(
    () => eligibleItems.find((i) => String(i.id) === orderDetailId) || null,
    [eligibleItems, orderDetailId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = refunds.filter((r) => {
      if (filter === "approved" && r.refund_status !== 1) return false;
      if (filter === "rejected" && r.refund_status !== 2) return false;
      if (filter === "pending" && r.refund_status !== 0) return false;
      if (!isWithinDateRange(r.created_at, dateFrom, dateTo)) return false;
      if (
        q &&
        !r.order_code.toLowerCase().includes(q) &&
        !r.reason.toLowerCase().includes(q) &&
        !(r.reject_reason || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    if (sortOrder === "oldest") return [...list].reverse();
    if (sortOrder === "amount_desc") {
      return [...list].sort(
        (a, b) => parseAmountNumber(b.refund_amount_formatted) - parseAmountNumber(a.refund_amount_formatted)
      );
    }
    if (sortOrder === "amount_asc") {
      return [...list].sort(
        (a, b) => parseAmountNumber(a.refund_amount_formatted) - parseAmountNumber(b.refund_amount_formatted)
      );
    }
    return list;
  }, [refunds, filter, search, dateFrom, dateTo, sortOrder]);

  const hasFilters = Boolean(search || filter !== "all" || dateFrom || dateTo || sortOrder !== "newest");

  const resetFilters = () => {
    setSearch("");
    setFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortOrder("newest");
  };

  const handleExportCsv = async () => {
    if (filtered.length === 0) return;
    const ok = await confirmAction({
      title: tr("Export {n} refund record(s) to CSV?", { n: filtered.length }),
      confirmButtonText: tr("Download CSV"),
      icon: "question",
    });
    if (!ok) return;
    downloadCsv(
      `my-refunds-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Order Code"), tr("Amount"), tr("Status"), tr("Reason"), tr("Admin Notes"), tr("Submitted")],
      filtered.map((r) => [
        `#${r.order_code}`,
        r.refund_amount_formatted,
        refundStatusLabel(r.refund_status),
        r.reason,
        r.reject_reason || "",
        r.created_at,
      ])
    );
    await notifySuccess(tr("Refunds CSV downloaded"));
  };

  const handlePrintRefunds = () => {
    if (filtered.length === 0) return;
    printTableReport({
      title: tr("Refunds & Return Claims Report"),
      subtitle: tr("Customer return & refund claim ledger"),
      meta: [
        { label: tr("Claims"), value: String(filtered.length) },
        { label: tr("Filter"), value: filter === "all" ? tr("All") : tr(filter) },
      ],
      kpis: [
        { label: tr("Total Claims"), value: filtered.length },
        { label: tr("Pending"), value: filtered.filter((r) => r.refund_status === 0).length },
        { label: tr("Approved"), value: filtered.filter((r) => r.refund_status === 1).length },
        { label: tr("Rejected"), value: filtered.filter((r) => r.refund_status === 2).length },
      ],
      headers: [tr("Order"), tr("Amount"), tr("Status"), tr("Reason"), tr("Submitted")],
      rows: filtered.map((r) => [
        `#${r.order_code}`,
        r.refund_amount_formatted,
        refundStatusLabel(r.refund_status),
        r.reason,
        r.created_at,
      ]),
    });
  };

  const handlePrintSingleClaim = (claim: RefundRow) => {
    printTableReport({
      title: `${tr("Refund Claim")} #${claim.order_code}`,
      subtitle: `${tr("Status")}: ${refundStatusLabel(claim.refund_status)}`,
      kpis: [
        { label: tr("Order Code"), value: `#${claim.order_code}` },
        { label: tr("Refund Amount"), value: claim.refund_amount_formatted },
        { label: tr("Status"), value: refundStatusLabel(claim.refund_status) },
        { label: tr("Submitted"), value: claim.created_at },
      ],
      headers: [tr("Field"), tr("Details")],
      rows: [
        [tr("Return Reason"), claim.reason],
        [tr("Admin Decision Notes"), claim.reject_reason || tr("None")],
      ],
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetailId) return;
    const ok = await confirmAction({
      title: tr("Submit refund / return request?"),
      text: reason.slice(0, 120),
      confirmButtonText: tr("Submit Request"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/refunds", { order_detail_id: Number(orderDetailId), reason });
      await notifySuccess(r.data.message || tr("Refund request submitted"));
      setOrderDetailId("");
      setReason("");
      setModalOpen(false);
      qc.invalidateQueries({ queryKey: ["customer-refunds"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  return (
    <div className="space-y-5 pb-14">
      {/* Executive Dark Hero */}
      <motion.section
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="admin-card-dark relative overflow-hidden rounded-[26px] border border-white/10 bg-[#14161D] p-6 text-white shadow-xl"
      >
        <div
          className="pointer-events-none absolute -end-16 -top-16 h-52 w-52 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: "var(--admin-accent)" }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3 w-3" /> {refunds.length} {tr("Claims")}
            </span>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{tr("Refunds & Return Claims")}</h1>
            <p className="max-w-xl text-xs text-white/70 sm:text-sm">
              {tr("Submit new return requests, filter by date or decision, inspect claim receipts, and export or print your ledger.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintRefunds}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" /> {tr("Print Report")}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> {tr("Download CSV")}
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black shadow-md cursor-pointer"
            >
              <Plus className="h-4 w-4" /> {tr("Request Refund")}
            </button>
          </div>
        </div>
      </motion.section>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: tr("Total Claims"), value: refunds.length, icon: RotateCcw, tone: "text-[var(--admin-ink)]" },
          { label: tr("Pending Review"), value: refunds.filter((r) => r.refund_status === 0).length, icon: Clock, tone: "text-[var(--admin-warning)]" },
          { label: tr("Approved"), value: refunds.filter((r) => r.refund_status === 1).length, icon: CheckCircle2, tone: "text-[var(--admin-success)]" },
          { label: tr("Rejected"), value: refunds.filter((r) => r.refund_status === 2).length, icon: XCircle, tone: "text-[var(--admin-danger)]" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="admin-card flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">{kpi.label}</p>
                <p className={`mt-1 text-2xl font-black tabular-nums ${kpi.tone}`}>{kpi.value}</p>
              </div>
              <span className="admin-accent-badge flex h-9 w-9 items-center justify-center rounded-xl">
                <Icon className="h-4 w-4" />
              </span>
            </div>
          );
        })}
      </div>

      {/* Rich Filter Toolbar */}
      <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search order code or reason...")}
                className={`ps-9 ${fieldCls}`}
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
              {(["all", "pending", "approved", "rejected"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                    filter === st
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {tr(st)}
                </button>
              ))}
            </div>
            <Select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest" | "amount_desc" | "amount_asc")}
              className={`h-9 w-40 text-xs ${fieldCls}`}
            >
              <option value="newest">{tr("Newest First")}</option>
              <option value="oldest">{tr("Oldest First")}</option>
              <option value="amount_desc">{tr("Amount: High to Low")}</option>
              <option value="amount_asc">{tr("Amount: Low to High")}</option>
            </Select>
          </div>
          <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--admin-line)] pt-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--admin-muted)]">
            <Calendar className="h-3.5 w-3.5" /> {tr("Date Range")}:
          </span>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={`h-8 w-36 text-xs ${fieldCls}`} />
          <span className="text-xs text-[var(--admin-muted)]">→</span>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={`h-8 w-36 text-xs ${fieldCls}`} />
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> {tr("Reset")}
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState icon={<RotateCcw className="h-10 w-10" />} title={tr("No refund requests match your filters")} />
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Order")}</th>
                <th className="px-4 py-3 text-start">{tr("Reason")}</th>
                <th className="px-4 py-3 text-start">{tr("Amount")}</th>
                <th className="px-4 py-3 text-start">{tr("Status")}</th>
                <th className="px-4 py-3 text-start">{tr("Submitted")}</th>
                <th className="px-4 py-3 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((r) => (
                <tr key={r.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3 font-mono font-black text-[var(--admin-ink)]">#{r.order_code}</td>
                  <td className="px-4 py-3 text-[var(--admin-ink)]">
                    <p className="line-clamp-2">{r.reason}</p>
                    {r.reject_reason && <p className="mt-0.5 text-[11px] text-[var(--admin-danger)]">{r.reject_reason}</p>}
                  </td>
                  <td className="px-4 py-3 font-black tabular-nums text-[var(--admin-ink)]">{r.refund_amount_formatted}</td>
                  <td className="px-4 py-3">
                    <Badge tone={r.refund_status === 1 ? "success" : r.refund_status === 2 ? "danger" : "warning"}>
                      {refundStatusLabel(r.refund_status)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-[var(--admin-muted)]">{r.created_at}</td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePrintSingleClaim(r)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                        title={tr("Print Claim")}
                      >
                        <Printer className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectClaim(r)}
                        className="admin-accent-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer"
                      >
                        <Eye className="h-3 w-3" /> {tr("Details")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((r) => (
            <div key={r.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-black text-[var(--admin-ink)]">#{r.order_code}</span>
                <Badge tone={r.refund_status === 1 ? "success" : r.refund_status === 2 ? "danger" : "warning"}>
                  {refundStatusLabel(r.refund_status)}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-[var(--admin-ink)]">{r.reason}</p>
              {r.reject_reason && <p className="mt-1 text-xs text-[var(--admin-danger)]">{r.reject_reason}</p>}
              <div className="mt-3 flex items-center justify-between border-t border-[var(--admin-line)] pt-2.5 text-xs">
                <span className="font-black text-[var(--admin-ink)]">{r.refund_amount_formatted}</span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePrintSingleClaim(r)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                  >
                    <Printer className="h-3 w-3" /> {tr("Print")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectClaim(r)}
                    className="admin-accent-btn rounded-xl px-3 py-1 text-[11px] font-black cursor-pointer"
                  >
                    {tr("View")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inspect Claim Modal */}
      <AdminWorkspaceModal
        open={Boolean(inspectClaim)}
        onClose={() => setInspectClaim(null)}
        title={inspectClaim ? `${tr("Refund Claim")} #${inspectClaim.order_code}` : tr("Claim Details")}
        subtitle={inspectClaim?.created_at}
        badge={inspectClaim ? refundStatusLabel(inspectClaim.refund_status) : undefined}
        maxWidth="max-w-xl"
        footer={
          inspectClaim ? (
            <>
              <button
                type="button"
                onClick={() => handlePrintSingleClaim(inspectClaim)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> {tr("Print Receipt")}
              </button>
              <button
                type="button"
                onClick={() => setInspectClaim(null)}
                className="admin-accent-btn rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                {tr("Close")}
              </button>
            </>
          ) : null
        }
      >
        {inspectClaim && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Refund Amount")}</p>
                <p className="mt-1 text-base font-black text-[var(--admin-ink)]">{inspectClaim.refund_amount_formatted}</p>
              </div>
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Status")}</p>
                <p className="mt-1 text-base font-black text-[var(--admin-ink)]">{refundStatusLabel(inspectClaim.refund_status)}</p>
              </div>
            </div>
            <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
              <p className="text-[10px] font-black uppercase text-[var(--admin-muted)]">{tr("Your Reason")}</p>
              <p className="mt-1 leading-relaxed text-[var(--admin-ink)]">{inspectClaim.reason}</p>
            </div>
            {inspectClaim.reject_reason && (
              <div className="rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-3.5 text-[var(--admin-danger)]">
                <p className="text-[10px] font-black uppercase">{tr("Decision Notes")}</p>
                <p className="mt-1 leading-relaxed">{inspectClaim.reject_reason}</p>
              </div>
            )}
          </div>
        )}
      </AdminWorkspaceModal>

      {/* Split-Studio Request Refund Modal */}
      <AdminWorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={tr("Request a Refund or Return")}
        subtitle={tr("Select an eligible order item and describe the issue clearly.")}
        maxWidth="max-w-3xl"
        previewTitle={tr("Claim Summary")}
        preview={
          <div className="space-y-2.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 text-xs">
            <span className="admin-accent-badge inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black">
              {selectedEligible ? `#${selectedEligible.orderCode}` : tr("Select Order Item")}
            </span>
            <p className="text-sm font-black text-[var(--admin-ink)]">
              {selectedEligible?.product_name || tr("No item chosen yet")}
            </p>
            {selectedEligible && (
              <p className="font-black text-[var(--admin-success)]">{selectedEligible.price_formatted}</p>
            )}
            <p className="text-[var(--admin-muted)]">
              {reason.trim() || tr("Your return reason preview appears here.")}
            </p>
          </div>
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="refund-request-form"
              disabled={submitting || eligibleItems.length === 0}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {submitting ? tr("Submitting...") : tr("Submit Request")}
            </button>
          </>
        }
      >
        <form id="refund-request-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Eligible Order Item")}</label>
            <Select value={orderDetailId} onChange={(e) => setOrderDetailId(e.target.value)} required className={fieldCls}>
              <option value="">{tr("Select an order item...")}</option>
              {eligibleItems.map((it) => (
                <option key={it.id} value={it.id}>
                  #{it.orderCode} — {it.product_name} ({it.price_formatted})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Reason for Return / Refund")}</label>
            <Textarea
              required
              minLength={5}
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={tr("Describe the item damage, wrong variant, or quality issue...")}
              className={fieldCls}
            />
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
