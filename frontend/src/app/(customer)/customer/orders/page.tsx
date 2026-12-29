"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileDown,
  Package,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { downloadOrderInvoice } from "@/lib/invoice-download";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import {
  downloadCsv,
  isWithinDateRange,
  parseAmountNumber,
  printTableReport,
} from "@/lib/export-print";
import { baseCurrencySymbol } from "@/lib/currency";
import { useCartStore } from "@/stores/useCartStore";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { OrderListSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input, PaginationBar, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

interface CustomerOrderRow {
  id: number;
  code: string;
  date: string;
  grand_total_formatted: string;
  delivery_status: string;
  payment_status: string;
  items_count: number;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

const outlineBtnCls =
  "inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.98]";

const dangerBtnCls =
  "inline-flex items-center gap-1 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-danger)] cursor-pointer active:scale-[0.98]";

function getPresetRange(preset: "30d" | "90d" | "year"): { from: string; to: string } {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (preset === "year") {
    return { from: `${now.getFullYear()}-01-01`, to };
  }
  const d = new Date(now);
  d.setDate(d.getDate() - (preset === "30d" ? 30 : 90));
  return { from: d.toISOString().slice(0, 10), to };
}

export default function CustomerOrdersPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const reduced = useReducedMotion();
  const fetchCart = useCartStore((s) => s.fetchCart);

  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "confirmed" | "on_the_way" | "delivered" | "cancelled"
  >("all");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "paid" | "unpaid">("all");
  const [sortOrder, setSortOrder] = useState<
    "newest" | "oldest" | "amount_desc" | "amount_asc" | "items_desc"
  >("newest");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<number | null>(null);

  const handleDownloadInvoice = async (orderId: number) => {
    await downloadOrderInvoice(orderId, {
      onStart: () => setDownloadingInvoiceId(orderId),
      onFinish: () => setDownloadingInvoiceId((prev) => (prev === orderId ? null : prev)),
      onError: (msg) => void notifyError(msg),
    });
  };

  const { data, isLoading } = useQuery({
    queryKey: ["customer-orders", page],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<CustomerOrderRow[]> & { meta: { current_page: number; last_page: number } }
      >(`/customer/orders?page=${page}`);
      return r.data;
    },
  });

  const orders = data?.data || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minN = minAmount !== "" ? Number(minAmount) : null;
    const maxN = maxAmount !== "" ? Number(maxAmount) : null;

    const list = orders.filter((o) => {
      if (
        q &&
        !o.code.toLowerCase().includes(q) &&
        !o.date.toLowerCase().includes(q) &&
        !o.delivery_status.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter !== "all" && o.delivery_status !== statusFilter) return false;
      if (paymentFilter === "paid" && o.payment_status !== "paid") return false;
      if (paymentFilter === "unpaid" && o.payment_status === "paid") return false;
      if (!isWithinDateRange(o.date, dateFrom, dateTo)) return false;
      const amt = parseAmountNumber(o.grand_total_formatted);
      if (minN !== null && amt < minN) return false;
      if (maxN !== null && amt > maxN) return false;
      return true;
    });

    if (sortOrder === "oldest") return [...list].reverse();
    if (sortOrder === "amount_desc") {
      return [...list].sort(
        (a, b) => parseAmountNumber(b.grand_total_formatted) - parseAmountNumber(a.grand_total_formatted)
      );
    }
    if (sortOrder === "amount_asc") {
      return [...list].sort(
        (a, b) => parseAmountNumber(a.grand_total_formatted) - parseAmountNumber(b.grand_total_formatted)
      );
    }
    if (sortOrder === "items_desc") {
      return [...list].sort((a, b) => (b.items_count || 0) - (a.items_count || 0));
    }
    return list;
  }, [orders, search, statusFilter, paymentFilter, sortOrder, dateFrom, dateTo, minAmount, maxAmount]);

  const activeRows = useMemo(() => {
    if (selectedIds.length === 0) return filtered;
    const set = new Set(selectedIds);
    return filtered.filter((o) => set.has(o.id));
  }, [filtered, selectedIds]);

  const allSelected =
    filtered.length > 0 && filtered.every((o) => selectedIds.includes(o.id));

  const hasFilters = Boolean(
    search ||
      statusFilter !== "all" ||
      paymentFilter !== "all" ||
      sortOrder !== "newest" ||
      dateFrom ||
      dateTo ||
      minAmount ||
      maxAmount
  );

  const kpis = useMemo(() => {
    const totalSpend = filtered.reduce((s, o) => s + parseAmountNumber(o.grand_total_formatted), 0);
    return {
      total: filtered.length,
      active: filtered.filter((o) => o.delivery_status !== "delivered" && o.delivery_status !== "cancelled").length,
      delivered: filtered.filter((o) => o.delivery_status === "delivered").length,
      paid: filtered.filter((o) => o.payment_status === "paid").length,
      spendLabel: `${baseCurrencySymbol()}${totalSpend.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
    };
  }, [filtered]);

  const resetAllFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setPaymentFilter("all");
    setSortOrder("newest");
    setDateFrom("");
    setDateTo("");
    setMinAmount("");
    setMaxAmount("");
    setSelectedIds([]);
  };

  const handleExportCsv = async () => {
    if (activeRows.length === 0) return;
    const ok = await confirmAction({
      title: tr("Export {n} order(s) to CSV?", { n: activeRows.length }),
      text: selectedIds.length > 0 ? tr("Exporting selected orders.") : tr("Exporting all currently filtered orders."),
      confirmButtonText: tr("Download CSV"),
      icon: "question",
    });
    if (!ok) return;
    downloadCsv(
      `my-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Order Code"), tr("Date"), tr("Items"), tr("Total"), tr("Delivery Status"), tr("Payment Status")],
      activeRows.map((o) => [
        `#${o.code}`,
        o.date,
        o.items_count,
        o.grand_total_formatted,
        formatStatusLabel(o.delivery_status),
        formatStatusLabel(o.payment_status),
      ])
    );
    await notifySuccess(tr("Orders CSV downloaded ({n} rows)", { n: activeRows.length }));
  };

  const handlePrintOrders = () => {
    if (activeRows.length === 0) return;
    const printed = printTableReport({
      title: tr("My Orders & Shipments Report"),
      subtitle:
        selectedIds.length > 0
          ? tr("Selected {n} order(s)", { n: activeRows.length })
          : tr("Filtered customer order ledger"),
      meta: [
        { label: tr("Orders"), value: String(activeRows.length) },
        { label: tr("Status Filter"), value: statusFilter === "all" ? tr("All") : formatStatusLabel(statusFilter) },
        { label: tr("Date Range"), value: dateFrom || dateTo ? `${dateFrom || "Start"} → ${dateTo || "Now"}` : tr("All Dates") },
      ],
      kpis: [
        { label: tr("Orders Shown"), value: activeRows.length },
        { label: tr("In Progress"), value: kpis.active },
        { label: tr("Delivered"), value: kpis.delivered },
        { label: tr("Total Value"), value: kpis.spendLabel },
      ],
      headers: [tr("Order Code"), tr("Date"), tr("Items"), tr("Total"), tr("Delivery"), tr("Payment")],
      rows: activeRows.map((o) => [
        `#${o.code}`,
        o.date,
        o.items_count,
        o.grand_total_formatted,
        formatStatusLabel(o.delivery_status),
        formatStatusLabel(o.payment_status),
      ]),
    });
    if (!printed) {
      void notifyError(tr("Popup blocked. Allow popups to print reports."));
    }
  };

  const handleReorder = async (ord: CustomerOrderRow) => {
    const ok = await confirmAction({
      title: tr("Reorder items from #{code}?", { code: ord.code }),
      text: tr("Items will be added directly to your shopping cart."),
      confirmButtonText: tr("Reorder Now"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const r = await apiClient.post(`/customer/orders/${ord.id}/reorder`);
      await fetchCart();
      await notifySuccess(r.data.message || tr("Items added to cart"));
      router.push("/cart");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleCancel = async (ord: CustomerOrderRow) => {
    const ok = await confirmAction({
      title: tr("Cancel order #{code}?", { code: ord.code }),
      text: tr("This action cannot be undone once cancelled."),
      confirmButtonText: tr("Yes, Cancel Order"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await apiClient.post(`/customer/orders/${ord.id}/cancel`);
      await notifySuccess(r.data.message || tr("Order cancelled"));
      qc.invalidateQueries({ queryKey: ["customer-orders"] });
      qc.invalidateQueries({ queryKey: ["customer-dashboard"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <OrderListSkeleton />;

  return (
    <div className="space-y-5 pb-14">
      {/* Executive Hero Banner */}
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
              <Sparkles className="h-3 w-3" /> {orders.length} {tr("Orders")}
            </span>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{tr("My Orders & Shipments")}</h1>
            <p className="max-w-xl text-xs text-white/70 sm:text-sm">
              {tr("Filter by date, amount, payment, or delivery milestone; download Excel-ready CSV or print clean A4 reports.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintOrders}
              disabled={activeRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" />
              {selectedIds.length > 0 ? tr("Print Selected ({n})", { n: selectedIds.length }) : tr("Print Report")}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={activeRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              {selectedIds.length > 0 ? tr("Download Selected ({n})", { n: selectedIds.length }) : tr("Download CSV")}
            </button>
            <Link
              href="/"
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black shadow-md"
            >
              <ShoppingBag className="h-3.5 w-3.5" /> {tr("Shop More")}
            </Link>
          </div>
        </div>
      </motion.section>

      {/* Animated KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: tr("Matching Orders"), value: kpis.total, icon: Package, tone: "text-[var(--admin-ink)]" },
          { label: tr("In Progress"), value: kpis.active, icon: Clock, tone: "text-sky-600" },
          { label: tr("Delivered"), value: kpis.delivered, icon: CheckCircle2, tone: "text-[var(--admin-success)]" },
          { label: tr("Filtered Value"), value: kpis.spendLabel, icon: CreditCard, tone: "text-[var(--admin-accent-strong)]" },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: i * 0.04 }}
              className="admin-card flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4"
            >
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">{card.label}</p>
                <p className={`mt-1 truncate text-xl font-black tabular-nums sm:text-2xl ${card.tone}`}>{card.value}</p>
              </div>
              <span className="admin-accent-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                <Icon className="h-4 w-4" />
              </span>
            </motion.div>
          );
        })}
      </div>

      {/* Rich Multi-Filter Toolbar */}
      <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search order code, status, or date...")}
                className={`ps-9 ${fieldCls}`}
              />
            </div>

            <Select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as "all" | "paid" | "unpaid")}
              className={`h-9 w-36 text-xs ${fieldCls}`}
            >
              <option value="all">{tr("All Payments")}</option>
              <option value="paid">{tr("Paid Only")}</option>
              <option value="unpaid">{tr("Unpaid Only")}</option>
            </Select>

            <Select
              value={sortOrder}
              onChange={(e) =>
                setSortOrder(
                  e.target.value as "newest" | "oldest" | "amount_desc" | "amount_asc" | "items_desc"
                )
              }
              className={`h-9 w-44 text-xs ${fieldCls}`}
            >
              <option value="newest">{tr("Newest First")}</option>
              <option value="oldest">{tr("Oldest First")}</option>
              <option value="amount_desc">{tr("Amount: High to Low")}</option>
              <option value="amount_asc">{tr("Amount: Low to High")}</option>
              <option value="items_desc">{tr("Most Items")}</option>
            </Select>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                showAdvanced || dateFrom || dateTo || minAmount || maxAmount
                  ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                  : "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> {tr("Date & Amount")}
            </button>

            {hasFilters && (
              <button type="button" onClick={resetAllFilters} className={outlineBtnCls}>
                <RotateCcw className="h-3 w-3" /> {tr("Reset")}
              </button>
            )}
          </div>

          <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban />
        </div>

        {/* Collapsible Date & Amount Filters */}
        {showAdvanced && (
          <div className="grid gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <label className="mb-1 flex items-center gap-1 text-[10px] font-black uppercase text-[var(--admin-muted)]">
                <Calendar className="h-3 w-3" /> {tr("From Date")}
              </label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={`h-9 text-xs ${fieldCls}`} />
            </div>
            <div className="lg:col-span-3">
              <label className="mb-1 flex items-center gap-1 text-[10px] font-black uppercase text-[var(--admin-muted)]">
                <Calendar className="h-3 w-3" /> {tr("To Date")}
              </label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={`h-9 text-xs ${fieldCls}`} />
            </div>
            <div className="lg:col-span-2">
              <label className="mb-1 block text-[10px] font-black uppercase text-[var(--admin-muted)]">
                {tr("Min ({sym})", { sym: baseCurrencySymbol() })}
              </label>
              <Input type="number" min={0} value={minAmount} onChange={(e) => setMinAmount(e.target.value)} placeholder="0" className={`h-9 text-xs ${fieldCls}`} />
            </div>
            <div className="lg:col-span-2">
              <label className="mb-1 block text-[10px] font-black uppercase text-[var(--admin-muted)]">
                {tr("Max ({sym})", { sym: baseCurrencySymbol() })}
              </label>
              <Input type="number" min={0} value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} placeholder="Any" className={`h-9 text-xs ${fieldCls}`} />
            </div>
            <div className="flex flex-wrap items-end gap-1.5 lg:col-span-2">
              {(
                [
                  { id: "30d", label: tr("30D") },
                  { id: "90d", label: tr("90D") },
                  { id: "year", label: tr("This Year") },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const r = getPresetRange(p.id);
                    setDateFrom(r.from);
                    setDateTo(r.to);
                  }}
                  className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Status Filter Pills + Selection Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "pending", "confirmed", "on_the_way", "delivered", "cancelled"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full border px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                    : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {st === "all" ? tr("All Statuses") : formatStatusLabel(st)}
              </button>
            ))}
          </div>

          {selectedIds.length > 0 && (
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-3 py-1 text-[11px] font-bold text-[var(--admin-ink)]">
              <span>{selectedIds.length} {tr("selected")}</span>
              <button type="button" onClick={() => setSelectedIds([])} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Package className="h-10 w-10" />}
            title={tr("No orders match your filters")}
            action={
              hasFilters ? (
                <button type="button" onClick={resetAllFilters} className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black cursor-pointer">
                  {tr("Clear All Filters")}
                </button>
              ) : (
                <Link href="/" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                  {tr("Explore Storefront")}
                </Link>
              )
            }
          />
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((o) => o.id) : [])}
                    aria-label={tr("Select all orders")}
                    className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                  />
                </th>
                <th className="px-4 py-3 text-start">{tr("Order Code")}</th>
                <th className="px-4 py-3 text-start">{tr("Date & Items")}</th>
                <th className="px-4 py-3 text-start">{tr("Total")}</th>
                <th className="px-4 py-3 text-start">{tr("Delivery")}</th>
                <th className="px-4 py-3 text-start">{tr("Payment")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((ord) => {
                const checked = selectedIds.includes(ord.id);
                return (
                  <tr key={ord.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, ord.id] : prev.filter((id) => id !== ord.id)
                          )
                        }
                        aria-label={tr("Select order #{code}", { code: ord.code })}
                        className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                      />
                    </td>
                    <td className="px-4 py-3.5 font-mono font-black text-[var(--admin-ink)]">
                      <Link href={`/customer/orders/${ord.id}`} className="hover:underline">
                        #{ord.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--admin-muted)]">
                      {ord.date} · {ord.items_count} {tr("items")}
                    </td>
                    <td className="px-4 py-3.5 font-black tabular-nums text-[var(--admin-ink)]">{ord.grand_total_formatted}</td>
                    <td className="px-4 py-3.5">
                      <Badge tone={ord.delivery_status === "delivered" ? "success" : ord.delivery_status === "cancelled" ? "danger" : "info"}>
                        {formatStatusLabel(ord.delivery_status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={ord.payment_status === "paid" ? "success" : "warning"}>
                        {formatStatusLabel(ord.payment_status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={downloadingInvoiceId === ord.id}
                          onClick={() => void handleDownloadInvoice(ord.id)}
                          className={`${outlineBtnCls} disabled:opacity-50`}
                          title={tr("Download PDF Invoice")}
                        >
                          <FileDown className="h-3.5 w-3.5" /> {tr("PDF")}
                        </button>
                        <button type="button" onClick={() => handleReorder(ord)} className={outlineBtnCls}>
                          <RefreshCw className="h-3 w-3" /> {tr("Reorder")}
                        </button>
                        {ord.delivery_status === "pending" && (
                          <button type="button" onClick={() => handleCancel(ord)} className={dangerBtnCls}>
                            <XCircle className="h-3 w-3" /> {tr("Cancel")}
                          </button>
                        )}
                        <Link href={`/customer/orders/${ord.id}`} className="admin-accent-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-black">
                          {tr("Details")} <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((ord) => (
            <div key={ord.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/customer/orders/${ord.id}`} className="font-mono text-sm font-black text-[var(--admin-ink)] hover:underline">
                    #{ord.code}
                  </Link>
                  <Badge tone={ord.delivery_status === "delivered" ? "success" : ord.delivery_status === "cancelled" ? "danger" : "info"}>
                    {formatStatusLabel(ord.delivery_status)}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--admin-muted)]">
                  {ord.date} · {ord.items_count} {tr("items")}
                </p>
                <div className="mt-3 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 py-2">
                  <Badge tone={ord.payment_status === "paid" ? "success" : "warning"}>
                    {formatStatusLabel(ord.payment_status)}
                  </Badge>
                  <span className="text-sm font-black tabular-nums text-[var(--admin-ink)]">{ord.grand_total_formatted}</span>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                <button
                  type="button"
                  disabled={downloadingInvoiceId === ord.id}
                  onClick={() => void handleDownloadInvoice(ord.id)}
                  className={`${outlineBtnCls} disabled:opacity-50`}
                >
                  <FileDown className="h-3 w-3" /> {tr("Invoice")}
                </button>
                <button type="button" onClick={() => handleReorder(ord)} className={outlineBtnCls}>
                  <RefreshCw className="h-3 w-3" /> {tr("Reorder")}
                </button>
                {ord.delivery_status === "pending" && (
                  <button type="button" onClick={() => handleCancel(ord)} className={dangerBtnCls}>
                    {tr("Cancel")}
                  </button>
                )}
                <Link href={`/customer/orders/${ord.id}`} className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black">
                  {tr("Details")}
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {([
            { key: "pending", label: tr("Pending & In Transit"), items: filtered.filter((o) => o.delivery_status !== "delivered" && o.delivery_status !== "cancelled") },
            { key: "delivered", label: tr("Delivered"), items: filtered.filter((o) => o.delivery_status === "delivered") },
            { key: "cancelled", label: tr("Cancelled"), items: filtered.filter((o) => o.delivery_status === "cancelled") },
          ] as const).map((col) => (
            <div key={col.key} className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
              <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs font-black text-[var(--admin-ink)]">
                <span>{col.label}</span>
                <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px]">{col.items.length}</span>
              </div>
              <div className="space-y-2.5">
                {col.items.map((ord) => (
                  <div key={ord.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                    <div className="flex items-center justify-between">
                      <Link href={`/customer/orders/${ord.id}`} className="font-mono text-xs font-black text-[var(--admin-ink)]">
                        #{ord.code}
                      </Link>
                      <span className="text-xs font-black tabular-nums text-[var(--admin-ink)]">{ord.grand_total_formatted}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-[var(--admin-muted)]">{ord.date} · {ord.items_count} {tr("items")}</p>
                    <div className="mt-2.5 flex justify-end gap-1">
                      <button
                        type="button"
                        disabled={downloadingInvoiceId === ord.id}
                        onClick={() => void handleDownloadInvoice(ord.id)}
                        className={`${outlineBtnCls} disabled:opacity-50`}
                      >
                        {tr("PDF")}
                      </button>
                      <Link href={`/customer/orders/${ord.id}`} className="admin-accent-btn rounded-lg px-2.5 py-1 text-[10px] font-black">{tr("Details")}</Link>
                    </div>
                  </div>
                ))}
                {col.items.length === 0 && <p className="py-6 text-center text-[11px] text-[var(--admin-muted)]">{tr("No orders")}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {data?.meta && data.meta.last_page > 1 && (
        <PaginationBar currentPage={data.meta.current_page} lastPage={data.meta.last_page} onPageChange={setPage} />
      )}
    </div>
  );
}
