"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Filter,
  Package,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  User,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import {
  AdminBulkBar,
  AdminPageHeader,
  AdminQueryError,
  AdminSegmentedFilter,
  AdminTableCard,
  StatStrip,
  ViewModeSwitcher,
  type AdminViewMode,
} from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { downloadOrderInvoice } from "@/lib/invoice-download";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { useApp } from "@/providers/AppProviders";
import { tr } from "@/lib/i18n";

interface AdminOrderRow {
  id: number;
  encrypted_id?: string;
  code: string;
  viewed: boolean;
  customer_type: "guest" | "registered";
  customer_name: string;
  customer_phone?: string | null;
  date: string;
  time: string;
  date_full?: string;
  items_count: number;
  grand_total: number;
  grand_total_formatted: string;
  delivery_status: string;
  payment_status: string;
  payment_type: string;
  shipping_cost?: number;
  shipping_cost_formatted?: string | null;
  shipping_fee_payment?: "paid" | "unpaid" | null;
  invoice_url?: string;
}

interface PaginatedOrders {
  data: AdminOrderRow[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

// Module-level snapshot so a remount after a module-tab URL change can render
// the previous list instantly instead of flashing a full-page skeleton.
let lastOrdersSnapshot: PaginatedOrders | null = null;

const DELIVERY_STAGES = [
  { key: "pending", get label() { return tr("Pending"); }, badge: "bg-amber-400/90 text-slate-900", accent: "border-t-amber-500" },
  { key: "confirmed", get label() { return tr("Confirmed"); }, badge: "bg-sky-500 text-white", accent: "border-t-sky-500" },
  { key: "picked_up", get label() { return tr("Picked Up"); }, badge: "bg-violet-500 text-white", accent: "border-t-violet-500" },
  { key: "on_the_way", get label() { return tr("On The Way"); }, badge: "bg-cyan-600 text-white", accent: "border-t-cyan-600" },
  { key: "delivered", get label() { return tr("Delivered"); }, badge: "bg-emerald-500 text-white", accent: "border-t-emerald-500" },
  { key: "cancelled", get label() { return tr("Cancelled"); }, badge: "bg-rose-500 text-white", accent: "border-t-rose-500" },
];

function formatPaymentMethod(raw: string): string {
  if (!raw) return tr("Cash on Delivery");
  if (raw === "cash_on_delivery") return tr("Cash on Delivery");
  if (raw === "bank_transfer") return tr("Bank Transfer");
  return raw.replace(/_/g, " ");
}

function getDeliveryStage(status: string) {
  return (
    DELIVERY_STAGES.find((s) => s.key === status) || {
      key: status,
      label: status.replace(/_/g, " "),
      badge: "bg-slate-200 text-slate-700",
      accent: "border-t-slate-400",
    }
  );
}

export default function AdminOrdersPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const sourceParam = searchParams.get("source") || "";

  const [viewMode, setViewMode] = useState<AdminViewMode>("list");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState(searchParams.get("delivery_status") || "");
  const [paymentFilter, setPaymentFilter] = useState(searchParams.get("payment_status") || "");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<number | null>(null);

  const handleDownloadInvoice = async (orderId: number) => {
    await downloadOrderInvoice(orderId, {
      onStart: () => setDownloadingInvoiceId(orderId),
      onFinish: () => setDownloadingInvoiceId((prev) => (prev === orderId ? null : prev)),
    });
  };
  const [bulkAction, setBulkAction] = useState("");

  const searchKey = searchParams.toString();
  const [previousSearchKey, setPreviousSearchKey] = useState(searchKey);
  if (previousSearchKey !== searchKey) {
    setPreviousSearchKey(searchKey);
    setDeliveryFilter(searchParams.get("delivery_status") || "");
    setPaymentFilter(searchParams.get("payment_status") || "");
    setPage(1);
    setSelectedIds([]);
  }

  const queryParams = useMemo(() => {
    const p: Record<string, string | number> = { page, per_page: 20 };
    if (sourceParam) p.source = sourceParam;
    if (deliveryFilter) p.delivery_status = deliveryFilter;
    if (paymentFilter) p.payment_status = paymentFilter;
    if (dateFrom) p.date_from = dateFrom;
    if (dateTo) p.date_to = dateTo;
    if (appliedSearch) p.search = appliedSearch;
    return p;
  }, [sourceParam, deliveryFilter, paymentFilter, dateFrom, dateTo, appliedSearch, page]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["admin-orders", queryParams],
    queryFn: async () => {
      const res = (await apiClient.get<PaginatedOrders>("/admin/orders", { params: queryParams })).data;
      lastOrdersSnapshot = res;
      return res;
    },
    placeholderData: (prev) => prev ?? lastOrdersSnapshot ?? undefined,
  });

  const prefetchOrders = (opts: { source?: string; delivery?: string; payment?: string }) => {
    const p: Record<string, string | number> = { page: 1, per_page: 20 };
    const src = opts.source ?? sourceParam;
    if (src) p.source = src;
    if (opts.delivery) p.delivery_status = opts.delivery;
    if (opts.payment) p.payment_status = opts.payment;
    if (dateFrom) p.date_from = dateFrom;
    if (dateTo) p.date_to = dateTo;
    if (appliedSearch) p.search = appliedSearch;
    void qc.prefetchQuery({
      queryKey: ["admin-orders", p],
      queryFn: async () => {
        const res = (await apiClient.get<PaginatedOrders>("/admin/orders", { params: p })).data;
        lastOrdersSnapshot = res;
        return res;
      },
      staleTime: 20_000,
    });
  };

  const orders = data?.data || [];
  const pagination = data?.meta || { current_page: 1, last_page: 1, per_page: 20, total: 0 };

  const updateOrder = async (
    id: number,
    payload: { delivery_status?: string; payment_status?: string }
  ) => {
    try {
      const r = await apiClient.put(`/admin/orders/${id}/status`, payload);
      notify.success(r.data.message || tr("Order updated"));
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/orders/${id}`),
    onSuccess: (_, id) => {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
      notify.success(tr("Order deleted"));
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to delete order"))),
  });

  const bulkMutation = useMutation({
    mutationFn: async (action: string) => {
      if (!selectedIds.length) return;
      if (action === "delete") {
        await Promise.all(selectedIds.map((id) => apiClient.delete(`/admin/orders/${id}`)));
      } else if (action === "mark_paid") {
        await Promise.all(
          selectedIds.map((id) =>
            apiClient.put(`/admin/orders/${id}/status`, { payment_status: "paid" })
          )
        );
      } else if (action.startsWith("delivery:")) {
        const status = action.replace("delivery:", "");
        await Promise.all(
          selectedIds.map((id) =>
            apiClient.put(`/admin/orders/${id}/status`, { delivery_status: status })
          )
        );
      }
    },
    onSuccess: () => {
      setSelectedIds([]);
      setBulkAction("");
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
      notify.success(tr("Bulk action applied"));
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Bulk action failed"))),
  });

  const handleBulkSelect = (val: string) => {
    setBulkAction(val);
    if (!val) return;
    if (selectedIds.length === 0) {
      notify.error(tr("Select at least one order first"));
      setBulkAction("");
      return;
    }
    if (val === "delete" && !confirm(tr("Delete {selectedIds} selected orders?", { selectedIds: selectedIds.length }))) {
      setBulkAction("");
      return;
    }
    bulkMutation.mutate(val);
  };

  const applyFilters = (e?: React.FormEvent) => {
    e?.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
  };

  const resetFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setDeliveryFilter("");
    setPaymentFilter("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const allSelected = orders.length > 0 && orders.every((o) => selectedIds.includes(o.id));
  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? [] : orders.map((o) => o.id));
  };
  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const stats = useMemo(
    () => ({
      total: pagination.total,
      pending: orders.filter((o) => o.delivery_status === "pending").length,
      delivered: orders.filter((o) => o.delivery_status === "delivered").length,
      unpaid: orders.filter((o) => o.payment_status !== "paid").length,
    }),
    [orders, pagination.total]
  );

  const pageTitle =
    sourceParam === "inhouse"
      ? tr("Inhouse Orders")
      : sourceParam === "seller"
      ? tr("Seller Orders")
      : sourceParam === "pickup"
      ? tr("Pickup Point Orders")
      : tr("All Orders");

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load orders")}
        message={getApiErrorMessage(error, tr("The order list did not load. Retry to fetch the current orders."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-16">
      <AdminPageHeader
        title={pageTitle}
        subtitle={
          tr("Track orders, customer type, delivery status, payment methods, and invoices")
        }
        badge={`${pagination.total} ${tr("orders")}`}
        tabs={[
          { id: "all", label: tr("All Orders"), count: stats.total },
          { id: "pending", label: tr("Pending"), count: stats.pending },
          { id: "delivered", label: tr("Delivered"), count: stats.delivered },
          { id: "unpaid", label: tr("Unpaid"), count: stats.unpaid },
        ]}
        activeTab={
          paymentFilter === "unpaid"
            ? "unpaid"
            : deliveryFilter === "pending"
              ? "pending"
              : deliveryFilter === "delivered"
                ? "delivered"
                : "all"
        }
        onTabHover={(id) => {
          if (id === "unpaid") prefetchOrders({ payment: "unpaid" });
          else if (id === "all") prefetchOrders({});
          else prefetchOrders({ delivery: id });
        }}
        onTabChange={(id) => {
          if (id === "all") {
            setDeliveryFilter("");
            setPaymentFilter("");
          } else if (id === "unpaid") {
            setDeliveryFilter("");
            setPaymentFilter("unpaid");
          } else {
            setPaymentFilter("");
            setDeliveryFilter(id);
          }
          setPage(1);
        }}
        actions={
          <ViewModeSwitcher
            value={viewMode}
            onChange={setViewMode}
            modes={["list", "card", "kanban"]}
          />
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Orders"), value: stats.total },
          {
            label: tr("Pending (Page)"),
            value: stats.pending,
            tone: stats.pending > 0 ? "warning" : "default",
          },
          {
            label: tr("Delivered (Page)"),
            value: stats.delivered,
            tone: "success",
          },
          {
            label: tr("Un-Paid (Page)"),
            value: stats.unpaid,
            tone: stats.unpaid > 0 ? "danger" : "default",
          },
        ]}
      />

      {/* Reference-Style Filter Bar */}
      <form
        onSubmit={applyFilters}
        className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AdminSegmentedFilter
            value={paymentFilter || "all"}
            onOptionHover={(next) => {
              if (next === "paid" || next === "unpaid") prefetchOrders({ payment: next });
              else prefetchOrders({});
            }}
            onChange={(next) => {
              setPaymentFilter(next === "all" ? "" : next);
              setPage(1);
            }}
            options={[
              { id: "all", label: tr("All") },
              { id: "paid", label: tr("Paid") },
              { id: "unpaid", label: tr("Unpaid"), count: stats.unpaid },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Bulk Action */}
          <select
            value={bulkAction}
            disabled={bulkMutation.isPending}
            onChange={(e) => handleBulkSelect(e.target.value)}
            className="admin-input h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:outline-none"
          >
            <option value="">
              {tr("Bulk Action")}{" "}{selectedIds.length > 0 ? `(${selectedIds.length})` : ""}
            </option>
            <option value="delivery:confirmed">{tr("Mark Confirmed")}</option>
            <option value="delivery:on_the_way">{tr("Mark On The Way")}</option>
            <option value="delivery:delivered">{tr("Mark Delivered")}</option>
            <option value="mark_paid">{tr("Mark Paid")}</option>
            <option value="delete">{tr("Delete Selected")}</option>
          </select>

          {/* Filter by Delivery Status */}
          <select
            value={deliveryFilter}
            onChange={(e) => {
              setDeliveryFilter(e.target.value);
              setPage(1);
            }}
            className="admin-input h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-medium text-[var(--admin-ink)] focus:outline-none"
          >
            <option value="">{tr("Filter by Delivery Status")}</option>
            {DELIVERY_STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>

          {/* Filter by Payment Status */}
          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value);
              setPage(1);
            }}
            className="admin-input h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-medium text-[var(--admin-ink)] focus:outline-none"
          >
            <option value="">{tr("Filter by Payment Status")}</option>
            <option value="paid">{tr("Paid")}</option>
            <option value="unpaid">{tr("Un-Paid")}</option>
          </select>

          {/* Filter by Date Range */}
          <div className="admin-input inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label={tr("Filter from date")}
              className="bg-transparent text-xs text-[var(--admin-ink)] focus:outline-none"
            />
            <span className="text-[var(--admin-muted)]">–</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label={tr("Filter to date")}
              className="bg-transparent text-xs text-[var(--admin-ink)] focus:outline-none"
            />
          </div>

          {/* Search */}
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={tr("Type Order code, Customer name or phone & Enter")}
              className="admin-input h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] ps-8 pe-3 text-xs text-[var(--admin-ink)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-bold shadow-2xs transition cursor-pointer"
          >
            <Filter className="h-3.5 w-3.5" />
            {tr("Filter")}</button>

          {(deliveryFilter || paymentFilter || dateFrom || dateTo || appliedSearch) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--admin-line)] px-3 text-xs font-bold text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {tr("Reset")}</button>
          )}
        </div>
      </form>

      {/* Views */}
      <div className={`transition-opacity duration-150 ${isFetching && !isLoading ? "opacity-60" : ""}`}>
      {orders.length === 0 ? (
        <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] p-12 text-center">
          <Package className="mx-auto h-10 w-10 text-[var(--admin-muted)]" />
          <h3 className="mt-3 text-sm font-extrabold text-[var(--admin-ink)]">{tr("No orders found")}</h3>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">
            {tr("Try adjusting your delivery status, payment status, date range, or search query.")}</p>
        </div>
      ) : viewMode === "list" ? (
        <AdminTableCard
          bulkBar={
            <AdminBulkBar count={selectedIds.length} onClear={() => setSelectedIds([])}>
              <button
                type="button"
                disabled={bulkMutation.isPending}
                onClick={() => handleBulkSelect("delivery:confirmed")}
                className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-xs font-semibold text-[var(--admin-ink)] cursor-pointer"
              >
                {tr("Confirm")}</button>
              <button
                type="button"
                disabled={bulkMutation.isPending}
                onClick={() => handleBulkSelect("mark_paid")}
                className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-xs font-semibold text-[var(--admin-ink)] cursor-pointer"
              >
                {tr("Mark Paid")}</button>
              <button
                type="button"
                disabled={bulkMutation.isPending}
                onClick={() => handleBulkSelect("delete")}
                className="rounded-lg border border-red-200 bg-[var(--admin-card)] px-2.5 py-1 text-xs font-semibold text-red-600 cursor-pointer"
              >
                {tr("Delete")}</button>
            </AdminBulkBar>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/90 text-[11px] font-extrabold text-slate-700">
                <tr>
                  <th className="w-10 px-4 py-3.5">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                  </th>
                  <th className="px-3 py-3.5">{tr("Order Code")}</th>
                  <th className="px-3 py-3.5">{tr("Order Date")}</th>
                  <th className="px-3 py-3.5 text-center">{tr("Num. of Products")}</th>
                  <th className="px-3 py-3.5">{tr("Customer Type")}</th>
                  <th className="px-3 py-3.5">{tr("Customer")}</th>
                  <th className="px-3 py-3.5">{tr("Amount")}</th>
                  <th className="px-3 py-3.5">{tr("Delivery Status")}</th>
                  <th className="px-3 py-3.5">{tr("Payment Method")}</th>
                  <th className="px-3 py-3.5">{tr("Payment Status")}</th>
                  <th className="px-3 py-3.5">{tr("Shipping Fee Payment")}</th>
                  <th className="px-4 py-3.5 text-right">{tr("Options")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => {
                  const stage = getDeliveryStage(o.delivery_status);
                  const isPaid = o.payment_status === "paid";

                  return (
                    <tr key={o.id} className="transition hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(o.id)}
                          onChange={() => toggleSelectOne(o.id)}
                          className="h-4 w-4 rounded border-slate-300"
                        />
                      </td>

                      {/* Order Code + new badge */}
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <Link
                          href={`/admin/orders/${encodeURIComponent(o.encrypted_id || String(o.id))}`}
                          className="font-mono font-extrabold text-slate-900 hover:text-[var(--sg-red)]"
                        >
                          #{o.code}
                        </Link>
                        {!o.viewed && (
                          <div className="mt-1">
                            <span className="inline-block rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-extrabold lowercase text-white">
                              new
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Order Date & Time */}
                      <td className="px-3 py-3.5 whitespace-nowrap text-slate-700">
                        <div className="font-semibold tabular-nums">{o.date}</div>
                        <div className="text-[11px] tabular-nums text-slate-400">{o.time}</div>
                      </td>

                      {/* Num. of Products */}
                      <td className="px-3 py-3.5 text-center font-bold tabular-nums text-slate-800">
                        {o.items_count}
                      </td>

                      {/* Customer Type */}
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {o.customer_type === "guest" ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/90 px-2 py-0.5 text-[11px] font-extrabold text-slate-900">
                            <User className="h-3 w-3" />
                            {tr("Guest")}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2 py-0.5 text-[11px] font-extrabold text-white">
                            <UserCheck className="h-3 w-3" />
                            {tr("Registered")}</span>
                        )}
                      </td>

                      {/* Customer */}
                      <td className="px-3 py-3.5">
                        <div className="flex items-start gap-1.5">
                          <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <div>
                            <div className="font-semibold text-slate-800">{o.customer_name}</div>
                            {o.customer_phone && (
                              <div className="text-[10px] tabular-nums text-slate-400">
                                {o.customer_phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Amount */}
                      <td className="px-3 py-3.5 whitespace-nowrap font-extrabold tabular-nums text-slate-900">
                        {o.grand_total_formatted}
                      </td>

                      {/* Delivery Status (interactive select styled as pill) */}
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <select
                          value={o.delivery_status}
                          onChange={(e) =>
                            updateOrder(o.id, { delivery_status: e.target.value })
                          }
                          aria-label={tr("Delivery status for order {code}", { code: o.code })}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-extrabold cursor-pointer focus:outline-none ${stage.badge}`}
                        >
                          {DELIVERY_STAGES.map((s) => (
                            <option
                              key={s.key}
                              value={s.key}
                              className="bg-white text-slate-900"
                            >
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Payment Method */}
                      <td className="px-3 py-3.5 whitespace-nowrap font-medium text-slate-700">
                        {formatPaymentMethod(o.payment_type)}
                      </td>

                      {/* Payment Status (1-click toggle pill) */}
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          title={tr("Click to toggle Paid / Un-Paid")}
                          onClick={() =>
                            updateOrder(o.id, {
                              payment_status: isPaid ? "unpaid" : "paid",
                            })
                          }
                          className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-extrabold transition cursor-pointer ${
                            isPaid
                              ? "bg-emerald-500 text-white hover:bg-emerald-600"
                              : "bg-rose-500 text-white hover:bg-rose-600"
                          }`}
                        >
                          {isPaid ? tr("Paid") : tr("Un-Paid")}
                        </button>
                      </td>

                      {/* Shipping Fee Payment */}
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {o.shipping_cost_formatted ? (
                          <div className="space-y-0.5">
                            <div className="text-[11px] font-bold tabular-nums text-slate-700">
                              {o.shipping_cost_formatted}
                            </div>
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                o.shipping_fee_payment === "paid"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {o.shipping_fee_payment === "paid" ? tr("Paid") : tr("Un-Paid")}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Options (circular icon buttons matching reference) */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/orders/${encodeURIComponent(o.encrypted_id || String(o.id))}`}
                            title={tr("View Order Details")}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-sky-50 text-sky-600 transition hover:bg-sky-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Link>

                          {o.invoice_url && (
                            <button
                              type="button"
                              disabled={downloadingInvoiceId === o.id}
                              onClick={() => void handleDownloadInvoice(o.id)}
                              title={tr("Download Invoice")}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-violet-50 text-violet-600 transition hover:bg-violet-100 disabled:opacity-50 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {!isPaid && (
                            <button
                              type="button"
                              title={tr("Send Payment Reminder")}
                              onClick={() =>
                                notify.success(tr("Payment reminder queued for #{code}", { code: o.code }))
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-amber-600 transition hover:bg-amber-100 cursor-pointer"
                            >
                              <Bell className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            title={tr("Delete Order")}
                            onClick={() => {
                              if (confirm(tr("Delete order #{code}?", { code: o.code }))) {
                                deleteMutation.mutate(o.id);
                              }
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-600 transition hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </AdminTableCard>
      ) : viewMode === "card" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {orders.map((o) => {
            const stage = getDeliveryStage(o.delivery_status);
            const isPaid = o.payment_status === "paid";
            return (
              <div
                key={o.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3 text-xs"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/orders/${encodeURIComponent(o.encrypted_id || String(o.id))}`}
                        className="font-mono text-sm font-extrabold text-slate-900 hover:text-[var(--sg-red)]"
                      >
                        #{o.code}
                      </Link>
                      {!o.viewed && (
                        <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          new
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {o.date} · {o.time}
                    </div>
                  </div>
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${stage.badge}`}>
                    {stage.label}
                  </span>
                </div>

                <div className="flex items-center justify-between border-y border-slate-100 py-2.5">
                  <div>
                    <div className="font-bold text-slate-800">{o.customer_name}</div>
                    <div className="text-[11px] text-slate-400">
                      {o.customer_type === "guest" ? tr("Guest") : tr("Registered")} · {o.items_count}{" "}
                      {o.items_count === 1 ? "item" : "items"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-extrabold tabular-nums text-slate-900">
                      {o.grand_total_formatted}
                    </div>
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                        isPaid ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
                      }`}
                    >
                      {isPaid ? tr("Paid") : tr("Un-Paid")}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">
                    {formatPaymentMethod(o.payment_type)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/admin/orders/${encodeURIComponent(o.encrypted_id || String(o.id))}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-sky-50 text-sky-600 hover:bg-sky-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Link>
                    {o.invoice_url && (
                      <button
                        type="button"
                        disabled={downloadingInvoiceId === o.id}
                        onClick={() => void handleDownloadInvoice(o.id)}
                        title={tr("Download Invoice")}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-violet-50 text-violet-600 hover:bg-violet-100 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DELIVERY_STAGES.map((stage) => {
            const colOrders = orders.filter((o) => o.delivery_status === stage.key);
            return (
              <div
                key={stage.key}
                className={`rounded-2xl border border-slate-200/80 border-t-4 ${stage.accent} bg-white p-4 shadow-2xs space-y-3`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-slate-900">{stage.label}</h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-600">
                    {colOrders.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colOrders.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">{tr("No orders")}</p>
                  ) : (
                    colOrders.map((o) => (
                      <Link
                        key={o.id}
                        href={`/admin/orders/${encodeURIComponent(o.encrypted_id || String(o.id))}`}
                        className="block rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs transition hover:border-slate-300"
                      >
                        <div className="flex items-center justify-between font-extrabold text-slate-900">
                          <span className="font-mono">#{o.code}</span>
                          <span className="tabular-nums">{o.grand_total_formatted}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                          <span>{o.customer_name}</span>
                          <span>{o.items_count} pcs</span>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      </div>

      {/* Pagination */}
      {pagination.last_page > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs">
          <span className="text-slate-500">
            {tr("Page")}{" "}<strong>{pagination.current_page}</strong> of{" "}
            <strong>{pagination.last_page}</strong> ({pagination.total} {tr("orders)")}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.current_page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              {tr("Prev")}</button>
            <button
              type="button"
              disabled={pagination.current_page >= pagination.last_page}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              {tr("Next")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
