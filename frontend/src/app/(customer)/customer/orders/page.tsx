"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileDown,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  XCircle,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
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
  "inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer";

const dangerBtnCls =
  "inline-flex items-center gap-1 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-danger)] cursor-pointer";

export default function CustomerOrdersPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const reduced = useReducedMotion();
  const fetchCart = useCartStore((s) => s.fetchCart);

  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "confirmed" | "on_the_way" | "delivered" | "cancelled">("all");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "paid" | "unpaid">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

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
    const list = orders.filter((o) => {
      if (q && !o.code.toLowerCase().includes(q) && !o.date.toLowerCase().includes(q)) return false;
      if (statusFilter !== "all" && o.delivery_status !== statusFilter) return false;
      if (paymentFilter === "paid" && o.payment_status !== "paid") return false;
      if (paymentFilter === "unpaid" && o.payment_status === "paid") return false;
      return true;
    });
    return sortOrder === "oldest" ? [...list].reverse() : list;
  }, [orders, search, statusFilter, paymentFilter, sortOrder]);

  const hasFilters = Boolean(search || statusFilter !== "all" || paymentFilter !== "all" || sortOrder !== "newest");

  const kpis = useMemo(() => {
    return {
      total: orders.length,
      active: orders.filter((o) => o.delivery_status !== "delivered" && o.delivery_status !== "cancelled").length,
      delivered: orders.filter((o) => o.delivery_status === "delivered").length,
      paid: orders.filter((o) => o.payment_status === "paid").length,
    };
  }, [orders]);

  const handleExportCsv = async () => {
    if (filtered.length === 0) return;
    const ok = await confirmAction({
      title: tr("Export {n} order(s) to CSV?", { n: filtered.length }),
      confirmButtonText: tr("Download CSV"),
      icon: "question",
    });
    if (!ok) return;
    const header = "Order Code,Date,Items,Total,Delivery Status,Payment Status\n";
    const rows = filtered
      .map((o) => `"#${o.code}","${o.date}",${o.items_count},"${o.grand_total_formatted}","${o.delivery_status}","${o.payment_status}"`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `my-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    await notifySuccess(tr("Orders CSV downloaded"));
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
    <div className="space-y-5">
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
              {tr("Filter by delivery or payment status, download PDF invoices or CSV history, reorder in one click, and inspect order timelines.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> {tr("Export CSV")}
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
          { label: tr("Total Orders"), value: kpis.total, icon: Package, tone: "text-[var(--admin-ink)]" },
          { label: tr("In Progress"), value: kpis.active, icon: Clock, tone: "text-sky-600" },
          { label: tr("Delivered"), value: kpis.delivered, icon: CheckCircle2, tone: "text-[var(--admin-success)]" },
          { label: tr("Paid Orders"), value: kpis.paid, icon: CreditCard, tone: "text-[var(--admin-accent-strong)]" },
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
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">{card.label}</p>
                <p className={`mt-1 text-2xl font-black tabular-nums ${card.tone}`}>{card.value}</p>
              </div>
              <span className="admin-accent-badge flex h-9 w-9 items-center justify-center rounded-xl">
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
                placeholder={tr("Search order code or date...")}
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
              onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest")}
              className={`h-9 w-36 text-xs ${fieldCls}`}
            >
              <option value="newest">{tr("Newest First")}</option>
              <option value="oldest">{tr("Oldest First")}</option>
            </Select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setPaymentFilter("all");
                  setSortOrder("newest");
                }}
                className={outlineBtnCls}
              >
                <RotateCcw className="h-3 w-3" /> {tr("Reset")}
              </button>
            )}
          </div>

          <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--admin-line)] pt-3">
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
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Package className="h-10 w-10" />}
            title={tr("No orders match your filters")}
            action={
              <Link href="/" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Explore Storefront")}
              </Link>
            }
          />
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Order Code")}</th>
                <th className="px-4 py-3 text-start">{tr("Date & Items")}</th>
                <th className="px-4 py-3 text-start">{tr("Total")}</th>
                <th className="px-4 py-3 text-start">{tr("Delivery")}</th>
                <th className="px-4 py-3 text-start">{tr("Payment")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((ord) => (
                <tr key={ord.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3.5 font-mono font-black text-[var(--admin-ink)]">
                    <Link href={`/customer/orders/${ord.id}`} className="hover:underline">
                      #{ord.code}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-[var(--admin-muted)]">
                    {ord.date} · {ord.items_count} {tr("items")}
                  </td>
                  <td className="px-4 py-3.5 font-black text-[var(--admin-ink)]">{ord.grand_total_formatted}</td>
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
                      <a
                        href={`/invoice/${ord.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className={outlineBtnCls}
                        title={tr("Download PDF Invoice")}
                      >
                        <FileDown className="h-3.5 w-3.5" /> {tr("PDF")}
                      </a>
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
              ))}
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
                  <span className="text-sm font-black text-[var(--admin-ink)]">{ord.grand_total_formatted}</span>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                <a href={`/invoice/${ord.id}`} target="_blank" rel="noreferrer" className={outlineBtnCls}>
                  <FileDown className="h-3 w-3" /> {tr("Invoice")}
                </a>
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
                      <span className="text-xs font-black text-[var(--admin-ink)]">{ord.grand_total_formatted}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-[var(--admin-muted)]">{ord.date} · {ord.items_count} {tr("items")}</p>
                    <div className="mt-2.5 flex justify-end gap-1">
                      <a href={`/invoice/${ord.id}`} target="_blank" rel="noreferrer" className={outlineBtnCls}>{tr("PDF")}</a>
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
