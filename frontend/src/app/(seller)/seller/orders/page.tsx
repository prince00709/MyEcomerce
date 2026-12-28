"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  Download,
  ExternalLink,
  Filter,
  Package,
  Printer,
  RotateCcw,
  Search,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, AdminQueryError, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import {
  downloadCsv,
  isWithinDateRange,
  parseAmountNumber,
  parseRowDate,
  printTableReport,
} from "@/lib/export-print";
import type { ApiResponse } from "@/types";
import { localizeDigits, tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

interface SellerOrderRow {
  id: number;
  code: string;
  customer_name: string;
  customer_email?: string | null;
  date: string;
  items_count?: number;
  grand_total?: number;
  grand_total_formatted: string;
  payment_type?: string;
  payment_status: string;
  delivery_status: string;
  tracking_code?: string | null;
}

const STATUS_PILLS = [
  { id: "", label: "All Orders" },
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "picked_up", label: "Picked Up" },
  { id: "on_the_way", label: "On The Way" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
];

export default function SellerOrdersPage() {
  const [search, setSearch] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "amount_desc" | "amount_asc" | "items_desc">("newest");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const { data: orders = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["seller-orders"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerOrderRow[]>>("/seller/orders", { params: { per_page: 50 } })).data.data || [],
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minVal = minAmount.trim() !== "" ? Number(minAmount) : null;
    const maxVal = maxAmount.trim() !== "" ? Number(maxAmount) : null;

    const list = orders.filter((o) => {
      if (deliveryFilter && o.delivery_status !== deliveryFilter) return false;
      if (paymentFilter === "paid" && o.payment_status !== "paid") return false;
      if (paymentFilter === "unpaid" && o.payment_status === "paid") return false;
      if (!isWithinDateRange(o.date, dateFrom, dateTo)) return false;
      const amt = o.grand_total ?? parseAmountNumber(o.grand_total_formatted);
      if (minVal !== null && Number.isFinite(minVal) && amt < minVal) return false;
      if (maxVal !== null && Number.isFinite(maxVal) && amt > maxVal) return false;
      if (!q) return true;
      return `${o.code} ${o.customer_name} ${o.customer_email || ""} ${o.tracking_code || ""} ${o.delivery_status}`
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "amount_desc") {
        return (b.grand_total ?? parseAmountNumber(b.grand_total_formatted)) - (a.grand_total ?? parseAmountNumber(a.grand_total_formatted));
      }
      if (sortBy === "amount_asc") {
        return (a.grand_total ?? parseAmountNumber(a.grand_total_formatted)) - (b.grand_total ?? parseAmountNumber(b.grand_total_formatted));
      }
      if (sortBy === "items_desc") {
        return (b.items_count || 0) - (a.items_count || 0);
      }
      const ta = parseRowDate(a.date)?.getTime() || a.id;
      const tb = parseRowDate(b.date)?.getTime() || b.id;
      return sortBy === "oldest" ? ta - tb : tb - ta;
    });
  }, [orders, search, deliveryFilter, paymentFilter, dateFrom, dateTo, minAmount, maxAmount, sortBy]);

  const hasFilters = Boolean(
    search.trim() || deliveryFilter || paymentFilter || dateFrom || dateTo || minAmount || maxAmount || sortBy !== "newest"
  );

  const resetFilters = () => {
    setSearch("");
    setDeliveryFilter("");
    setPaymentFilter("");
    setDateFrom("");
    setDateTo("");
    setMinAmount("");
    setMaxAmount("");
    setSortBy("newest");
  };

  const applyDatePreset = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);
    setDateFrom(start.toISOString().slice(0, 10));
    setDateTo(end.toISOString().slice(0, 10));
  };

  const allSelected = filtered.length > 0 && filtered.every((o) => selectedIds.includes(o.id));
  const targetList = selectedIds.length > 0 ? filtered.filter((o) => selectedIds.includes(o.id)) : filtered;

  const handleExportCsv = () => {
    if (targetList.length === 0) return void notifyError(tr("No orders to export."));
    downloadCsv(
      `seller-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Order Code"), tr("Customer"), tr("Date"), tr("Items"), tr("Total"), tr("Payment Method"), tr("Payment Status"), tr("Delivery Status"), tr("Tracking")],
      targetList.map((o) => [
        `#${o.code}`,
        o.customer_name,
        o.date,
        o.items_count ?? 1,
        o.grand_total_formatted,
        formatStatusLabel(o.payment_type || "cash_on_delivery"),
        formatStatusLabel(o.payment_status),
        formatStatusLabel(o.delivery_status),
        o.tracking_code || "",
      ])
    );
    void notifySuccess(tr("Exported {count} order(s) to CSV", { count: targetList.length }));
  };

  const handlePrint = () => {
    if (targetList.length === 0) return void notifyError(tr("No orders to print."));
    printTableReport({
      title: tr("Shop Orders Fulfillment Report"),
      subtitle: tr("Customer orders, payment statuses, and shipment tracking"),
      landscape: true,
      kpis: [
        { label: tr("Orders Shown"), value: targetList.length },
        { label: tr("Paid"), value: targetList.filter((o) => o.payment_status === "paid").length },
        { label: tr("Delivered"), value: targetList.filter((o) => o.delivery_status === "delivered").length },
        { label: tr("Pending Action"), value: targetList.filter((o) => ["pending", "confirmed"].includes(o.delivery_status)).length },
      ],
      headers: [tr("Code"), tr("Customer"), tr("Date"), tr("Items"), tr("Total"), tr("Payment"), tr("Delivery")],
      rows: targetList.map((o) => [
        `#${o.code}`,
        o.customer_name,
        o.date,
        o.items_count ?? 1,
        o.grand_total_formatted,
        formatStatusLabel(o.payment_status),
        formatStatusLabel(o.delivery_status),
      ]),
    });
  };

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load shop orders")}
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Shop Orders")}
        subtitle={tr("Track incoming customer orders, update fulfillment & payment statuses, and export reports.")}
        badge={`${orders.length} ${tr("orders")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handlePrint} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Printer className="h-3.5 w-3.5" />
              {selectedIds.length > 0 ? tr("Print ({n})", { n: selectedIds.length }) : tr("Print Report")}
            </button>
            <button type="button" onClick={handleExportCsv} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Download className="h-3.5 w-3.5" />
              {selectedIds.length > 0 ? tr("CSV ({n})", { n: selectedIds.length }) : tr("Download CSV")}
            </button>
          </div>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Shop Orders"), value: orders.length },
          { label: tr("Pending / Active"), value: orders.filter((o) => ["pending", "confirmed", "picked_up", "on_the_way"].includes(o.delivery_status)).length, tone: "warning" },
          { label: tr("Delivered"), value: orders.filter((o) => o.delivery_status === "delivered").length, tone: "success" },
          { label: tr("Unpaid"), value: orders.filter((o) => o.payment_status !== "paid").length, tone: "danger" },
        ]}
      />

      {/* Filter Toolbar */}
      <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_PILLS.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setDeliveryFilter(pill.id)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold transition ${
                deliveryFilter === pill.id
                  ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                  : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {tr(pill.label)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search order code, customer name, or tracking #...")}
              className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-10 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
          </div>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
          >
            <option value="">{tr("All Payments")}</option>
            <option value="paid">{tr("Paid")}</option>
            <option value="unpaid">{tr("Unpaid")}</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
          >
            <option value="newest">{tr("Newest First")}</option>
            <option value="oldest">{tr("Oldest First")}</option>
            <option value="amount_desc">{tr("Amount: High → Low")}</option>
            <option value="amount_asc">{tr("Amount: Low → High")}</option>
            <option value="items_desc">{tr("Most Items")}</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
              showAdvanced || dateFrom || dateTo || minAmount || maxAmount
                ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
            }`}
          >
            <Filter className="h-3.5 w-3.5" /> {tr("Date & Amount")}
          </button>

          {hasFilters && (
            <button type="button" onClick={resetFilters} className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] px-3 text-xs font-bold text-[var(--admin-muted)]">
              <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
            </button>
          )}
        </div>

        {showAdvanced && (
          <div className="grid gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                <Calendar className="h-3 w-3" /> {tr("From Date")}
              </label>
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs text-[var(--admin-ink)]" />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                <Calendar className="h-3 w-3" /> {tr("To Date")}
              </label>
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs text-[var(--admin-ink)]" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Min Total")}</label>
              <input type="number" min={0} value={minAmount} onChange={(e) => setMinAmount(e.target.value)} placeholder="0" className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs tabular-nums text-[var(--admin-ink)]" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Max Total")}</label>
              <input type="number" min={0} value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} placeholder="Any" className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs tabular-nums text-[var(--admin-ink)]" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2 lg:col-span-4">
              <span className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Quick Presets:")}</span>
              {[
                { label: tr("Last 7 Days"), days: 7 },
                { label: tr("Last 30 Days"), days: 30 },
                { label: tr("Last 90 Days"), days: 90 },
              ].map((p) => (
                <button key={p.days} type="button" onClick={() => applyDatePreset(p.days)} className="cursor-pointer rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)]">
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Orders Table */}
      <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                <th className="w-10 px-4 py-3.5">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((o) => o.id) : [])}
                    aria-label={tr("Select all orders")}
                    className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                  />
                </th>
                <th className="px-4 py-3.5 text-start">{tr("Order Code")}</th>
                <th className="px-4 py-3.5 text-start">{tr("Customer")}</th>
                <th className="px-4 py-3.5 text-start">{tr("Date")}</th>
                <th className="px-4 py-3.5 text-start">{tr("Items")}</th>
                <th className="px-4 py-3.5 text-start">{tr("Total")}</th>
                <th className="px-4 py-3.5 text-start">{tr("Payment")}</th>
                <th className="px-4 py-3.5 text-start">{tr("Delivery")}</th>
                <th className="px-4 py-3.5 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center">
                    <Package className="mx-auto h-9 w-9 text-[var(--admin-muted)] opacity-45" />
                    <p className="mt-2 text-xs font-bold text-[var(--admin-ink)]">{tr("No shop orders match your filters.")}</p>
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => (
                  <tr key={ord.id} className="transition hover:bg-[var(--admin-bg)]/45">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(ord.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, ord.id] : prev.filter((id) => id !== ord.id)
                          )
                        }
                        className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <Link href={`/seller/orders/${ord.id}`} className="font-mono font-bold text-[var(--admin-ink)] hover:underline">
                        #{ord.code}
                      </Link>
                      {ord.tracking_code && (
                        <p className="font-mono text-[10px] text-[var(--admin-muted)]">{ord.tracking_code}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[var(--admin-ink)]">{ord.customer_name}</p>
                      {ord.customer_email && <p className="text-[10px] text-[var(--admin-muted)]">{ord.customer_email}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-[var(--admin-muted)] tabular-nums">{ord.date}</td>
                    <td className="px-4 py-3.5 font-bold text-[var(--admin-ink)] tabular-nums">{ord.items_count ?? 1}</td>
                    <td className="px-4 py-3.5 font-extrabold text-[var(--admin-ink)] tabular-nums">
                      {localizeDigits(ord.grand_total_formatted)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${ord.payment_status === "paid" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                        {formatStatusLabel(ord.payment_status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-ink)]">
                        {formatStatusLabel(ord.delivery_status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <Link
                        href={`/seller/orders/${ord.id}`}
                        className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                      >
                        {tr("Manage")} <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
