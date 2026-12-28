"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { baseCurrencySymbol } from "@/lib/currency";
import { apiClient } from "@/lib/api-client";
import { confirmAction, notifySuccess } from "@/lib/alert";
import { downloadCsv, isWithinDateRange, printTableReport } from "@/lib/export-print";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerRfq {
  id: number;
  reference_code: string;
  company_name: string;
  status: string;
  quoted_total?: number;
  admin_notes?: string;
  admin_response?: string;
  created_at: string;
  items?: Array<{ id: number; part_name: string; quantity: number }>;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerRfqsPage() {
  const reduced = useReducedMotion();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "quoted" | "approved" | "rejected">("all");
  const [quotedFilter, setQuotedFilter] = useState<"all" | "quoted" | "unquoted">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "amount_desc" | "amount_asc">("newest");
  const [inspectRfq, setInspectRfq] = useState<CustomerRfq | null>(null);

  const { data: rfqs = [], isLoading } = useQuery({
    queryKey: ["customer-rfqs"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerRfq[]>>("/customer/rfqs");
      return r.data.data || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rfqs.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (quotedFilter === "quoted" && !r.quoted_total) return false;
      if (quotedFilter === "unquoted" && Boolean(r.quoted_total)) return false;
      if (!isWithinDateRange(r.created_at, dateFrom, dateTo)) return false;
      if (
        q &&
        !r.reference_code.toLowerCase().includes(q) &&
        !(r.company_name || "").toLowerCase().includes(q) &&
        !(r.admin_notes || r.admin_response || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    if (sortOrder === "oldest") return [...list].reverse();
    if (sortOrder === "amount_desc") {
      return [...list].sort((a, b) => Number(b.quoted_total || 0) - Number(a.quoted_total || 0));
    }
    if (sortOrder === "amount_asc") {
      return [...list].sort((a, b) => Number(a.quoted_total || 0) - Number(b.quoted_total || 0));
    }
    return list;
  }, [rfqs, search, statusFilter, quotedFilter, dateFrom, dateTo, sortOrder]);

  const hasFilters = Boolean(
    search || statusFilter !== "all" || quotedFilter !== "all" || dateFrom || dateTo || sortOrder !== "newest"
  );

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setQuotedFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortOrder("newest");
  };

  const handleExportCsv = async () => {
    if (filtered.length === 0) return;
    const ok = await confirmAction({
      title: tr("Export {n} quote request(s) to CSV?", { n: filtered.length }),
      confirmButtonText: tr("Download CSV"),
      icon: "question",
    });
    if (!ok) return;
    downloadCsv(
      `my-rfqs-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Reference Code"), tr("Company"), tr("Status"), tr("Quoted Total"), tr("Items"), tr("Created")],
      filtered.map((r) => [
        r.reference_code,
        r.company_name || "",
        r.status,
        r.quoted_total ? `${r.quoted_total} ${baseCurrencySymbol()}` : tr("Awaiting Quote"),
        r.items?.length ?? 0,
        r.created_at,
      ])
    );
    await notifySuccess(tr("Quote requests CSV downloaded"));
  };

  const handlePrintList = () => {
    if (filtered.length === 0) return;
    printTableReport({
      title: tr("Quote Requests (RFQs) Report"),
      subtitle: tr("Customer wholesale quotation log"),
      kpis: [
        { label: tr("Total RFQs"), value: filtered.length },
        {
          label: tr("Quoted / Approved"),
          value: filtered.filter((r) => r.status === "quoted" || r.status === "approved").length,
        },
        { label: tr("Pending"), value: filtered.filter((r) => r.status === "pending").length },
      ],
      headers: [tr("Reference"), tr("Company"), tr("Status"), tr("Quoted Total"), tr("Submitted")],
      rows: filtered.map((r) => [
        r.reference_code,
        r.company_name || "—",
        r.status,
        r.quoted_total ? `${r.quoted_total} ${baseCurrencySymbol()}` : tr("Awaiting Quote"),
        r.created_at,
      ]),
    });
  };

  const handlePrintSingleQuote = (rfq: CustomerRfq) => {
    printTableReport({
      title: `${tr("Quotation")} ${rfq.reference_code}`,
      subtitle: `${rfq.company_name || tr("Customer Request")} · ${tr("Status")}: ${rfq.status.toUpperCase()}`,
      kpis: [
        { label: tr("Reference"), value: rfq.reference_code },
        { label: tr("Status"), value: rfq.status.toUpperCase() },
        {
          label: tr("Quoted Total"),
          value: rfq.quoted_total ? `${rfq.quoted_total} ${baseCurrencySymbol()}` : tr("Pending"),
        },
        { label: tr("Submitted"), value: rfq.created_at },
      ],
      headers: [tr("Product / Item"), tr("Quantity")],
      rows:
        rfq.items && rfq.items.length > 0
          ? rfq.items.map((it) => [it.part_name, it.quantity])
          : [[tr("Sales Team Notes"), rfq.admin_notes || rfq.admin_response || "—"]],
    });
  };

  if (isLoading) return <TableSkeleton rows={5} />;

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
              <Sparkles className="h-3 w-3" /> {rfqs.length} {tr("Quotes")}
            </span>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{tr("Quote Requests (RFQs)")}</h1>
            <p className="max-w-xl text-xs text-white/70 sm:text-sm">
              {tr("Review wholesale pricing quotes, filter by stage or date, print individual quote sheets, and export your quote log.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintList}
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
            <Link href="/rfq" className="admin-accent-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black shadow-md">
              <Plus className="h-4 w-4" /> {tr("New Quote Request")}
            </Link>
          </div>
        </div>
      </motion.section>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: tr("Total RFQs"), value: rfqs.length, icon: FileText, tone: "text-[var(--admin-ink)]" },
          {
            label: tr("Quoted / Approved"),
            value: rfqs.filter((r) => r.status === "quoted" || r.status === "approved").length,
            icon: CheckCircle2,
            tone: "text-[var(--admin-success)]",
          },
          {
            label: tr("Pending Review"),
            value: rfqs.filter((r) => r.status === "pending").length,
            icon: Clock,
            tone: "text-[var(--admin-warning)]",
          },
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
                placeholder={tr("Search reference or company...")}
                className={`ps-9 ${fieldCls}`}
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
              {(["all", "pending", "quoted", "approved", "rejected"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                    statusFilter === st
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {tr(st)}
                </button>
              ))}
            </div>
            <Select
              value={quotedFilter}
              onChange={(e) => setQuotedFilter(e.target.value as "all" | "quoted" | "unquoted")}
              className={`h-9 w-36 text-xs ${fieldCls}`}
            >
              <option value="all">{tr("All Quotes")}</option>
              <option value="quoted">{tr("Has Price Quote")}</option>
              <option value="unquoted">{tr("Awaiting Price")}</option>
            </Select>
            <Select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest" | "amount_desc" | "amount_asc")}
              className={`h-9 w-40 text-xs ${fieldCls}`}
            >
              <option value="newest">{tr("Newest First")}</option>
              <option value="oldest">{tr("Oldest First")}</option>
              <option value="amount_desc">{tr("Highest Quote")}</option>
              <option value="amount_asc">{tr("Lowest Quote")}</option>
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
          <EmptyState
            icon={<FileText className="h-10 w-10" />}
            title={tr("No quote requests match your filters")}
            action={
              <Link href="/rfq" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Submit First RFQ")}
              </Link>
            }
          />
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Reference")}</th>
                <th className="px-4 py-3 text-start">{tr("Company")}</th>
                <th className="px-4 py-3 text-start">{tr("Quoted Total")}</th>
                <th className="px-4 py-3 text-start">{tr("Status")}</th>
                <th className="px-4 py-3 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((rfq) => (
                <tr key={rfq.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3 font-mono font-black text-[var(--admin-ink)]">{rfq.reference_code}</td>
                  <td className="px-4 py-3 text-[var(--admin-ink)]">
                    <p className="font-bold">{rfq.company_name || "—"}</p>
                    <p className="text-[10px] text-[var(--admin-muted)]">{rfq.created_at}</p>
                  </td>
                  <td className="px-4 py-3 font-black tabular-nums text-[var(--admin-success)]">
                    {rfq.quoted_total ? `${rfq.quoted_total} ${baseCurrencySymbol()}` : tr("Awaiting Quote")}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={rfq.status === "quoted" || rfq.status === "approved" ? "success" : rfq.status === "rejected" ? "danger" : "info"}>
                      {rfq.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePrintSingleQuote(rfq)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                        title={tr("Print Quote")}
                      >
                        <Printer className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectRfq(rfq)}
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
          {filtered.map((rfq) => (
            <div key={rfq.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-black text-[var(--admin-ink)]">{rfq.reference_code}</span>
                <Badge tone={rfq.status === "quoted" || rfq.status === "approved" ? "success" : "info"}>{rfq.status}</Badge>
              </div>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">{rfq.company_name}</p>
              {rfq.quoted_total && (
                <p className="mt-2 text-sm font-black text-[var(--admin-success)]">
                  {tr("Quoted Total")}: {rfq.quoted_total} {baseCurrencySymbol()}
                </p>
              )}
              <div className="mt-3 flex justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                <button
                  type="button"
                  onClick={() => handlePrintSingleQuote(rfq)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                >
                  <Printer className="h-3 w-3" /> {tr("Print")}
                </button>
                <button
                  type="button"
                  onClick={() => setInspectRfq(rfq)}
                  className="admin-accent-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer"
                >
                  <Eye className="h-3 w-3" /> {tr("Inspect Quote")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inspect RFQ Details Modal */}
      <AdminWorkspaceModal
        open={Boolean(inspectRfq)}
        onClose={() => setInspectRfq(null)}
        title={inspectRfq ? `${tr("Quote")} ${inspectRfq.reference_code}` : tr("Quote Details")}
        subtitle={inspectRfq?.company_name}
        badge={inspectRfq?.status}
        maxWidth="max-w-2xl"
        footer={
          inspectRfq ? (
            <>
              <button
                type="button"
                onClick={() => handlePrintSingleQuote(inspectRfq)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> {tr("Print Quote Sheet")}
              </button>
              <button
                type="button"
                onClick={() => setInspectRfq(null)}
                className="admin-accent-btn rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                {tr("Close")}
              </button>
            </>
          ) : null
        }
      >
        {inspectRfq && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Quoted Total")}</p>
                <p className="mt-1 text-base font-black text-[var(--admin-success)]">
                  {inspectRfq.quoted_total ? `${inspectRfq.quoted_total} ${baseCurrencySymbol()}` : tr("Pending")}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Submitted On")}</p>
                <p className="mt-1 text-sm font-bold text-[var(--admin-ink)]">{inspectRfq.created_at}</p>
              </div>
            </div>

            {inspectRfq.items && inspectRfq.items.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">{tr("Requested Items")}</p>
                {inspectRfq.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-2">
                    <span className="font-bold text-[var(--admin-ink)]">{it.part_name}</span>
                    <span className="font-mono font-black text-[var(--admin-muted)]">×{it.quantity}</span>
                  </div>
                ))}
              </div>
            )}

            {(inspectRfq.admin_notes || inspectRfq.admin_response) && (
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">{tr("Sales Team Notes")}</p>
                <p className="mt-1 leading-relaxed text-[var(--admin-ink)]">{inspectRfq.admin_notes || inspectRfq.admin_response}</p>
              </div>
            )}
          </div>
        )}
      </AdminWorkspaceModal>
    </div>
  );
}
