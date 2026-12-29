"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  EyeOff,
  History,
  Minus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Warehouse,
  X,
  XCircle,
} from "lucide-react";
import {
  AdminSearchInput,
  AdminSegmentedFilter,
  AdminStatusPill,
  AdminTableCard,
  StatStrip,
} from "@/components/admin/AdminViewPrimitives";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { tr } from "@/lib/i18n";
import type { ApiResponse } from "@/types";

type StockStatus = "all" | "out" | "low" | "ok" | "untracked";

type WholesaleFilter = "all" | "wholesale" | "retail";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";

interface TierRow {
  min_qty: number;
  max_qty: number | null;
  price: number;
}

interface VariantRow {
  id: number;
  variant: string;
  sku: string | null;
  qty: number;
  reserved_qty?: number;
  available_qty?: number;
  low_stock_threshold?: number | null;
  effective_threshold?: number;
  tiers: TierRow[];
}

interface StockRow {
  id: number;
  name: string;
  part_number: string | null;
  current_stock: number;
  reserved_qty?: number;
  available_qty?: number;
  low_stock_quantity: number;
  stock_tracking: boolean;
  published: boolean;
  wholesale_product: boolean;
  variants: VariantRow[];
}

interface StockSummary {
  total: number;
  tracked: number;
  out: number;
  low: number;
  untracked: number;
  reserved_total?: number;
}

interface StockMovement {
  id: number;
  product_id: number;
  product_stock_id?: number | null;
  product_name: string | null;
  part_number: string | null;
  variant_name?: string | null;
  resolved_variant_name?: string | null;
  type: string;
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reason: string | null;
  reference: string | null;
  actor_name: string | null;
  source: string;
  created_at: string;
}

interface PageMeta {
  current_page: number;
  last_page: number;
  total: number;
}

interface StockPage {
  rows: StockRow[];
  summary: StockSummary;
  meta: PageMeta;
}

interface HistoryFilter {
  type: string;
  productId: number | null;
  productName: string | null;
  variantId: number | null;
  variants: VariantRow[];
}

const EMPTY_HISTORY_FILTER: HistoryFilter = {
  type: "all",
  productId: null,
  productName: null,
  variantId: null,
  variants: [],
};

const TYPE_META: Record<string, { label: string; tone: Tone }> = {
  adjust_in: { label: tr("Stock in"), tone: "success" },
  adjust_out: { label: tr("Stock out"), tone: "warning" },
  set: { label: tr("Set total"), tone: "info" },
  sale: { label: tr("Sale"), tone: "neutral" },
  reserve: { label: tr("Reserved"), tone: "warning" },
  release: { label: tr("Released"), tone: "info" },
  restock: { label: tr("Restock"), tone: "success" },
  return: { label: tr("Return"), tone: "success" },
  tracking: { label: tr("Tracking"), tone: "neutral" },
  system: { label: tr("System"), tone: "neutral" },
};

const TYPE_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: tr("All types") },
  { id: "sale", label: tr("Sale") },
  { id: "reserve", label: tr("Reserved") },
  { id: "release", label: tr("Released") },
  { id: "adjust_in", label: tr("Stock in") },
  { id: "adjust_out", label: tr("Stock out") },
  { id: "set", label: tr("Set total") },
  { id: "restock", label: tr("Restock") },
  { id: "return", label: tr("Return") },
  { id: "tracking", label: tr("Tracking") },
  { id: "system", label: tr("System") },
];

const BTN_SECONDARY =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-accent-soft)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer";

const BTN_PRIMARY =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--admin-dark)] px-2.5 text-xs font-semibold text-[var(--admin-dark-ink)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer";

function stockTone(row: StockRow): Tone {
  if (!row.stock_tracking) return "neutral";
  if (row.current_stock <= 0) return "danger";
  if (row.current_stock <= row.low_stock_quantity) return "warning";
  return "success";
}

function stockLabel(row: StockRow): string {
  if (!row.stock_tracking) return tr("Tracking off");
  if (row.current_stock <= 0) return tr("Out of stock");
  if (row.current_stock <= row.low_stock_quantity) return tr("Low stock");
  return tr("In stock");
}

function stockRailColor(row: StockRow): string {
  if (!row.stock_tracking) return "var(--admin-muted)";
  if (row.current_stock <= 0) return "var(--admin-danger)";
  if (row.current_stock <= row.low_stock_quantity) return "var(--admin-warning)";
  return "var(--admin-success)";
}

function variantRailColor(row: StockRow, qty: number): string {
  if (!row.stock_tracking) return "var(--admin-muted)";
  if (qty <= 0) return "var(--admin-danger)";
  if (qty <= row.low_stock_quantity) return "var(--admin-warning)";
  return "var(--admin-success)";
}

function stockQtyClass(row: StockRow): string {
  if (!row.stock_tracking) return "text-[var(--admin-muted)]";
  if (row.current_stock <= 0) return "text-[var(--admin-danger)]";
  if (row.current_stock <= row.low_stock_quantity) return "text-[var(--admin-warning)]";
  return "text-[var(--admin-ink)]";
}

function variantQtyClass(row: StockRow, qty: number): string {
  if (!row.stock_tracking) return "text-[var(--admin-muted)]";
  if (qty <= 0) return "text-[var(--admin-danger)]";
  if (qty <= row.low_stock_quantity) return "text-[var(--admin-warning)]";
  return "text-[var(--admin-ink)]";
}

function variantLabel(row: StockRow, qty: number): string {
  if (!row.stock_tracking) return tr("Tracking off");
  if (qty <= 0) return tr("Out of stock");
  if (qty <= row.low_stock_quantity) return tr("Low stock");
  return tr("In stock");
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ProductStockPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<StockStatus>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"stock" | "history">("stock");
  const [adjusting, setAdjusting] = useState<{ row: StockRow; variantId: number | null } | null>(null);
  const [wholesale, setWholesale] = useState<WholesaleFilter>("all");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>(EMPTY_HISTORY_FILTER);

  const toggleExpanded = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const stockQuery = useQuery({
    queryKey: ["admin-product-stock", status, search, page, wholesale],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<StockRow[]>>("/admin/products/stock", {
        params: { status, search: search || undefined, page, per_page: 20, wholesale },
      });
      const body = res.data;
      const meta = body.meta as unknown as PageMeta & { summary: StockSummary };
      return { rows: body.data, summary: meta.summary, meta } as StockPage;
    },
    enabled: view === "stock",
  });

  const historyQuery = useQuery({
    queryKey: [
      "admin-product-stock-history",
      page,
      historyFilter.type,
      historyFilter.productId,
      historyFilter.variantId,
    ],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<StockMovement[]>>("/admin/products/stock/history", {
        params: {
          page,
          per_page: 20,
          type: historyFilter.type === "all" ? undefined : historyFilter.type,
          product_id: historyFilter.productId ?? undefined,
          variant_id: historyFilter.variantId ?? undefined,
        },
      });
      return res.data;
    },
    enabled: view === "history",
  });

  const trackingMutation = useMutation({
    mutationFn: async (row: StockRow) => {
      const res = await apiClient.post<ApiResponse<{ stock_tracking: boolean; warning?: string | null }>>(
        `/admin/products/stock/${row.id}/tracking`,
        { target: !row.stock_tracking },
      );
      return res.data;
    },
    onSuccess: (res, row) => {
      const warning = res?.data?.warning;
      notifySuccess(
        row.stock_tracking ? tr("Stock tracking turned off") : tr("Stock tracking turned on"),
        warning || row.name,
      );
      queryClient.invalidateQueries({ queryKey: ["admin-product-stock"] });
      queryClient.invalidateQueries({ queryKey: ["admin-product-stock-history"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Could not change stock tracking"))),
  });

  const onToggleTracking = async (row: StockRow) => {
    const turningOff = row.stock_tracking;
    const ok = await confirmAction({
      title: turningOff ? tr("Turn off stock tracking?") : tr("Turn on stock tracking?"),
      text: turningOff
        ? tr("The product will still sell, but its stock will not be checked or changed here.")
        : tr("Stock will be tracked and every change will be logged."),
      confirmButtonText: turningOff ? tr("Turn off") : tr("Turn on"),
      icon: turningOff ? "warning" : "question",
      danger: turningOff,
    });
    if (ok) trackingMutation.mutate(row);
  };

  const summary = stockQuery.data?.summary;
  const rows = stockQuery.data?.rows ?? [];
  const meta = stockQuery.data?.meta;

  const statItems = useMemo(
    () => [
      { label: tr("Products"), value: summary?.total ?? 0, icon: <Package className="h-4 w-4" /> },
      {
        label: tr("Tracked"),
        value: summary?.tracked ?? 0,
        tone: "success" as const,
        icon: <Boxes className="h-4 w-4 text-[var(--admin-success)]" />,
      },
      {
        label: tr("Low stock"),
        value: summary?.low ?? 0,
        tone: "warning" as const,
        icon: <AlertTriangle className="h-4 w-4 text-[var(--admin-warning)]" />,
      },
      {
        label: tr("Out of stock"),
        value: summary?.out ?? 0,
        tone: "danger" as const,
        icon: <XCircle className="h-4 w-4 text-[var(--admin-danger)]" />,
      },
      {
        label: tr("Tracking off"),
        value: summary?.untracked ?? 0,
        icon: <EyeOff className="h-4 w-4 text-[var(--admin-muted)]" />,
      },
    ],
    [summary],
  );

  const statusOptions = useMemo(() => {
    const ok = summary ? Math.max(0, summary.tracked - summary.low - summary.out) : undefined;
    return [
      { id: "all", label: tr("All"), count: summary?.total },
      { id: "out", label: tr("Out of stock"), count: summary?.out },
      { id: "low", label: tr("Low stock"), count: summary?.low },
      { id: "ok", label: tr("In stock"), count: ok },
      { id: "untracked", label: tr("Tracking off"), count: summary?.untracked },
    ];
  }, [summary]);

  const hasStockFilters = status !== "all" || wholesale !== "all" || search.trim() !== "";

  const resetStockFilters = () => {
    setStatus("all");
    setWholesale("all");
    setSearch("");
    setPage(1);
  };

  const openHistory = (row: StockRow, variant?: VariantRow) => {
    setHistoryFilter((prev) => ({
      type: prev.type,
      productId: row.id,
      productName: row.name,
      variantId: variant?.id ?? null,
      variants: row.variants,
    }));
    setView("history");
    setPage(1);
  };

  const resetHistoryFilters = () => {
    setHistoryFilter(EMPTY_HISTORY_FILTER);
    setPage(1);
  };

  const refreshAll = () => {
    if (view === "stock") stockQuery.refetch();
    else historyQuery.refetch();
  };

  const isRefreshing = view === "stock" ? stockQuery.isFetching : historyQuery.isFetching;

  const invalidateStock = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-product-stock"] });
    queryClient.invalidateQueries({ queryKey: ["admin-product-stock-history"] });
  };

  const historyMeta = historyQuery.data?.meta as PageMeta | undefined;
  const historyRows = historyQuery.data?.data ?? [];
  const hasHistoryFilters = historyFilter.type !== "all" || historyFilter.productId !== null;

  return (
    <div className="space-y-6">
      <section className="admin-card relative overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-5 py-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-0 w-1.5"
          style={{ background: "linear-gradient(180deg, var(--admin-accent), color-mix(in srgb, var(--admin-accent) 25%, transparent))" }}
        />
        <div className="flex flex-wrap items-start justify-between gap-4 ps-1">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]">
              <Warehouse className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[var(--admin-ink)]">
                {tr("Stock Management")}
              </h1>
              <p className="mt-0.5 text-sm text-[var(--admin-muted)]">
                {tr("See stock levels, adjust quantities and review every change.")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={refreshAll} className={BTN_SECONDARY} disabled={isRefreshing}>
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              {tr("Refresh")}
            </button>
            <Link
              href="/admin/products"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-accent-soft)] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {tr("Back to products")}
            </Link>
          </div>
        </div>
      </section>

      <StatStrip items={statItems} animate />

      {((summary?.low ?? 0) > 0 || (summary?.out ?? 0) > 0 || (summary?.reserved_total ?? 0) > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span className="font-semibold">
              {tr("Inventory alerts: {out} out of stock, {low} low stock, {reserved} unit(s) currently reserved in pending online orders.", {
                out: summary?.out ?? 0,
                low: summary?.low ?? 0,
                reserved: summary?.reserved_total ?? 0,
              })}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {(summary?.out ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  setView("stock");
                  setStatus("out");
                  setPage(1);
                }}
                className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                {tr("View Out of Stock")} ({summary?.out})
              </button>
            )}
            {(summary?.low ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  setView("stock");
                  setStatus("low");
                  setPage(1);
                }}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                {tr("View Low Stock")} ({summary?.low})
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <AdminSegmentedFilter
          options={[
            { id: "stock", label: tr("Stock") },
            { id: "history", label: tr("Audit history") },
          ]}
          value={view}
          onChange={(id) => {
            setView(id as "stock" | "history");
            setPage(1);
          }}
        />
      </div>

      <AdminTabPanel tabKey={view} className="mt-4">
        {view === "stock" ? (
          <AdminTableCard
            toolbar={
              <div className="flex w-full flex-col gap-3 xl:flex-row xl:items-center">
                <div className="flex flex-wrap items-center gap-2">
                  <AdminSegmentedFilter
                    options={statusOptions}
                    value={status}
                    onChange={(id) => {
                      setStatus(id as StockStatus);
                      setPage(1);
                    }}
                  />
                  <AdminSegmentedFilter
                    options={[
                      { id: "all", label: tr("All types") },
                      { id: "wholesale", label: tr("Wholesale") },
                      { id: "retail", label: tr("Retail") },
                    ]}
                    value={wholesale}
                    onChange={(id) => {
                      setWholesale(id as WholesaleFilter);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="flex w-full items-center gap-2 xl:ml-auto xl:w-auto">
                  <div className="w-full sm:w-72">
                    <AdminSearchInput
                      value={search}
                      onChange={(value) => {
                        setSearch(value);
                        setPage(1);
                      }}
                      placeholder={tr("Search by name or part number")}
                    />
                  </div>
                  {hasStockFilters && (
                    <button type="button" onClick={resetStockFilters} className={BTN_SECONDARY}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      {tr("Reset")}
                    </button>
                  )}
                </div>
              </div>
            }
            footer={
              meta && meta.last_page > 1 ? (
                <Pagination page={meta.current_page} last={meta.last_page} onPage={setPage} />
              ) : undefined
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--admin-muted)]">
                    <th className="px-4 py-3 font-semibold">{tr("Product")}</th>
                    <th className="px-4 py-3 font-semibold">{tr("Stock")}</th>
                    <th className="px-4 py-3 font-semibold">{tr("Status")}</th>
                    <th className="px-4 py-3 font-semibold">{tr("Tracking")}</th>
                    <th className="px-4 py-3 text-right font-semibold">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {stockQuery.isLoading &&
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={`sk-${i}`} className="border-b border-[var(--admin-line)] last:border-0">
                        <td className="px-4 py-3.5">
                          <div className="h-4 w-48 max-w-full animate-pulse rounded bg-[var(--admin-line)]" />
                          <div className="mt-2 h-3 w-24 animate-pulse rounded bg-[var(--admin-line)]" />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="h-5 w-10 animate-pulse rounded bg-[var(--admin-line)]" />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="h-5 w-24 animate-pulse rounded-full bg-[var(--admin-line)]" />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="h-5 w-12 animate-pulse rounded bg-[var(--admin-line)]" />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="ml-auto h-8 w-28 animate-pulse rounded-lg bg-[var(--admin-line)]" />
                        </td>
                      </tr>
                    ))}
                  {!stockQuery.isLoading && rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-14 text-center">
                        <Package className="mx-auto mb-2 h-7 w-7 text-[var(--admin-muted)]" />
                        <div className="font-semibold text-[var(--admin-ink)]">
                          {tr("No products match this filter.")}
                        </div>
                        <div className="mt-1 text-xs text-[var(--admin-muted)]">
                          {tr("Try another status or clear the search.")}
                        </div>
                        {hasStockFilters && (
                          <button type="button" onClick={resetStockFilters} className={`${BTN_SECONDARY} mt-3`}>
                            <RotateCcw className="h-3.5 w-3.5" />
                            {tr("Reset filters")}
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                  {rows.map((row) => {
                    const isOpen = expanded.has(row.id);
                    const hasVariants = row.variants.length > 1;
                    return (
                      <React.Fragment key={row.id}>
                        <tr className="border-b border-[var(--admin-line)] transition-colors last:border-0 hover:bg-[var(--admin-accent-soft)]/40">
                          <td className="relative px-4 py-3 align-top">
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-0 start-0 w-[3px]"
                              style={{ background: stockRailColor(row) }}
                            />
                            <div className="flex items-start gap-1.5">
                              {hasVariants ? (
                                <button
                                  type="button"
                                  onClick={() => toggleExpanded(row.id)}
                                  aria-expanded={isOpen}
                                  aria-label={tr("Show variants")}
                                  className="mt-0.5 rounded-md p-1 text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-line)] hover:text-[var(--admin-ink)] cursor-pointer"
                                >
                                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </button>
                              ) : (
                                <span className="mt-0.5 inline-flex h-6 w-6 items-center justify-center text-[var(--admin-muted)]">
                                  <Package className="h-3.5 w-3.5" />
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--admin-ink)]">
                                  {row.name}
                                  {row.wholesale_product && (
                                    <span className="rounded-full border border-indigo-300 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                      {tr("Wholesale")}
                                    </span>
                                  )}
                                  {!row.published && <AdminStatusPill tone="neutral">{tr("Draft")}</AdminStatusPill>}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--admin-muted)]">
                                  {row.part_number && <span>{row.part_number}</span>}
                                  {hasVariants && (
                                    <span className="inline-flex items-center gap-1">
                                      <Boxes className="h-3 w-3" />
                                      {tr("{n} variants", { n: row.variants.length })}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            {row.stock_tracking ? (
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <div
                                    className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-lg px-2 py-1 text-base font-bold leading-none tabular-nums ${stockQtyClass(row)}`}
                                    style={{ background: `color-mix(in srgb, ${stockRailColor(row)} 12%, transparent)` }}
                                    title={tr("On hand")}
                                  >
                                    {row.current_stock}
                                  </div>
                                  {(row.reserved_qty ?? 0) > 0 && (
                                    <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums text-amber-800">
                                      {tr("Res: {n}", { n: row.reserved_qty ?? 0 })}
                                    </span>
                                  )}
                                  <span className="rounded-md border border-[var(--admin-line)] bg-[var(--admin-bg)] px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--admin-muted)]">
                                    {tr("Avail: {n}", { n: row.available_qty ?? row.current_stock })}
                                  </span>
                                </div>
                                <div className="mt-1.5 text-[11px] text-[var(--admin-muted)]">
                                  {tr("min {n}", { n: row.low_stock_quantity })}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[var(--admin-muted)]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <AdminStatusPill tone={stockTone(row)}>{stockLabel(row)}</AdminStatusPill>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="inline-flex items-center gap-2">
                              <label className="relative inline-flex cursor-pointer items-center">
                                <input
                                  type="checkbox"
                                  className="peer sr-only"
                                  checked={row.stock_tracking}
                                  disabled={trackingMutation.isPending}
                                  onChange={() => onToggleTracking(row)}
                                  aria-label={tr("Stock tracking")}
                                />
                                <span className="admin-switch-track" aria-hidden />
                              </label>
                              <span className="text-[11px] font-medium text-[var(--admin-muted)]">
                                {row.stock_tracking ? tr("On") : tr("Off")}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex justify-end gap-1.5">
                              <button type="button" className={BTN_SECONDARY} onClick={() => openHistory(row)}>
                                <History className="h-3.5 w-3.5" />
                                {tr("History")}
                              </button>
                              <button
                                type="button"
                                className={BTN_PRIMARY}
                                disabled={!row.stock_tracking}
                                onClick={() => setAdjusting({ row, variantId: null })}
                              >
                                <Warehouse className="h-3.5 w-3.5" />
                                {tr("Adjust")}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isOpen &&
                          row.variants.map((v) => (
                            <tr
                              key={`v-${v.id}`}
                              className="border-b border-[var(--admin-line)] last:border-0"
                              style={{ background: `color-mix(in srgb, ${variantRailColor(row, v.qty)} 5%, var(--admin-bg))` }}
                            >
                              <td className="relative py-2.5 pl-12 pr-4">
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-y-0 start-0 w-[3px]"
                                  style={{ background: variantRailColor(row, v.qty) }}
                                />
                                <div className="flex items-start gap-2">
                                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)]">
                                    <Boxes className="h-3 w-3" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold text-[var(--admin-ink)]">{v.variant}</div>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--admin-muted)]">
                                      {v.sku && <span>{v.sku}</span>}
                                      {v.tiers.map((t, i) => (
                                        <span
                                          key={i}
                                          className="rounded-md border border-[var(--admin-line)] bg-[var(--admin-card)] px-1.5 py-0.5 tabular-nums"
                                        >
                                          {t.max_qty ? `${t.min_qty}–${t.max_qty}` : `${t.min_qty}+`}: {t.price}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className={`inline-flex min-w-[2rem] items-center justify-center rounded-md px-1.5 py-0.5 text-sm font-bold tabular-nums ${variantQtyClass(row, v.qty)}`}
                                    style={{
                                      background: row.stock_tracking
                                        ? `color-mix(in srgb, ${variantRailColor(row, v.qty)} 12%, transparent)`
                                        : undefined,
                                    }}
                                  >
                                    {row.stock_tracking ? v.qty : "—"}
                                  </span>
                                  {row.stock_tracking && (v.reserved_qty ?? 0) > 0 && (
                                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums">
                                      {tr("Res {n}", { n: v.reserved_qty ?? 0 })}
                                    </span>
                                  )}
                                  {row.stock_tracking && (
                                    <span className="text-[10.5px] text-[var(--admin-muted)] tabular-nums">
                                      ({tr("Avail {n}", { n: v.available_qty ?? v.qty })})
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-xs text-[var(--admin-muted)]">
                                {variantLabel(row, v.qty)}
                              </td>
                              <td className="px-4 py-2.5" />
                              <td className="px-4 py-2.5">
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    className={`${BTN_SECONDARY} h-7 px-2 text-[11px]`}
                                    onClick={() => openHistory(row, v)}
                                  >
                                    <History className="h-3 w-3" />
                                    {tr("History")}
                                  </button>
                                  <button
                                    type="button"
                                    className={`${BTN_PRIMARY} h-7 px-2 text-[11px]`}
                                    disabled={!row.stock_tracking}
                                    onClick={() => setAdjusting({ row, variantId: v.id })}
                                  >
                                    <Warehouse className="h-3 w-3" />
                                    {tr("Adjust")}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AdminTableCard>
        ) : (
          <AdminTableCard
            toolbar={
              <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-center">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={historyFilter.type}
                    onChange={(e) => {
                      setHistoryFilter((f) => ({ ...f, type: e.target.value }));
                      setPage(1);
                    }}
                    aria-label={tr("Type")}
                    className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
                  >
                    {TYPE_FILTERS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>

                  {historyFilter.productId !== null && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-accent-soft)] py-1 pl-2.5 pr-1.5 text-xs font-semibold text-[var(--admin-ink)]">
                      <Package className="h-3.5 w-3.5" />
                      {historyFilter.productName}
                      <button
                        type="button"
                        onClick={() => {
                          setHistoryFilter((f) => ({ ...f, productId: null, productName: null, variantId: null, variants: [] }));
                          setPage(1);
                        }}
                        aria-label={tr("Clear product filter")}
                        className="rounded-full p-0.5 text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-line)] hover:text-[var(--admin-ink)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}

                  {historyFilter.productId !== null && historyFilter.variants.length > 1 && (
                    <select
                      value={historyFilter.variantId ?? ""}
                      onChange={(e) => {
                        setHistoryFilter((f) => ({
                          ...f,
                          variantId: e.target.value ? Number(e.target.value) : null,
                        }));
                        setPage(1);
                      }}
                      aria-label={tr("Variant")}
                      className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
                    >
                      <option value="">{tr("All variants")}</option>
                      {historyFilter.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.variant}
                        </option>
                      ))}
                    </select>
                  )}

                  {hasHistoryFilters && (
                    <button type="button" onClick={resetHistoryFilters} className={BTN_SECONDARY}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      {tr("Reset")}
                    </button>
                  )}
                </div>
                <div className="text-xs text-[var(--admin-muted)] lg:ml-auto">
                  {historyMeta ? tr("{n} changes", { n: historyMeta.total }) : ""}
                </div>
              </div>
            }
            footer={
              historyMeta && historyMeta.last_page > 1 ? (
                <Pagination page={historyMeta.current_page} last={historyMeta.last_page} onPage={setPage} />
              ) : undefined
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--admin-muted)]">
                    <th className="px-4 py-3 font-semibold">{tr("When")}</th>
                    <th className="px-4 py-3 font-semibold">{tr("Product")}</th>
                    <th className="px-4 py-3 font-semibold">{tr("Type")}</th>
                    <th className="px-4 py-3 text-right font-semibold">{tr("Change")}</th>
                    <th className="px-4 py-3 text-right font-semibold">{tr("Before → After")}</th>
                    <th className="px-4 py-3 font-semibold">{tr("Reason")}</th>
                    <th className="px-4 py-3 font-semibold">{tr("By")}</th>
                  </tr>
                </thead>
                <tbody>
                  {historyQuery.isLoading && (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-xs text-[var(--admin-muted)]">
                        <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin" />
                        {tr("Loading history…")}
                      </td>
                    </tr>
                  )}
                  {!historyQuery.isLoading && historyRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-14 text-center">
                        <History className="mx-auto mb-2 h-7 w-7 text-[var(--admin-muted)]" />
                        <div className="font-semibold text-[var(--admin-ink)]">
                          {hasHistoryFilters
                            ? tr("No changes match these filters.")
                            : tr("No stock changes recorded yet.")}
                        </div>
                        <div className="mt-1 text-xs text-[var(--admin-muted)]">
                          {tr("Every stock change will appear here.")}
                        </div>
                        {hasHistoryFilters && (
                          <button type="button" onClick={resetHistoryFilters} className={`${BTN_SECONDARY} mt-3`}>
                            <RotateCcw className="h-3.5 w-3.5" />
                            {tr("Reset filters")}
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                  {historyRows.map((m) => {
                    const meta = TYPE_META[m.type] ?? { label: m.type, tone: "neutral" as Tone };
                    const isUp = m.quantity_change > 0;
                    const isDown = m.quantity_change < 0;
                    return (
                      <tr
                        key={m.id}
                        className="border-b border-[var(--admin-line)] transition-colors last:border-0 hover:bg-[var(--admin-accent-soft)]/30"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--admin-muted)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5" />
                            {formatDateTime(m.created_at)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--admin-ink)]">
                            <span>{m.product_name ?? `#${m.product_id}`}</span>
                            {(m.resolved_variant_name || m.variant_name) && (
                              <span className="rounded-md border border-[var(--admin-line)] bg-[var(--admin-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--admin-muted)]">
                                {m.resolved_variant_name || m.variant_name}
                              </span>
                            )}
                          </div>
                          {m.part_number && <div className="text-xs text-[var(--admin-muted)]">{m.part_number}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <AdminStatusPill tone={meta.tone}>{meta.label}</AdminStatusPill>
                        </td>
                        <td
                          className={`px-4 py-3 text-right tabular-nums font-semibold ${
                            isUp
                              ? "text-[var(--admin-success)]"
                              : isDown
                                ? "text-[var(--admin-danger)]"
                                : "text-[var(--admin-muted)]"
                          }`}
                        >
                          <span className="inline-flex items-center justify-end gap-1">
                            {isUp && <ArrowUpRight className="h-3.5 w-3.5" />}
                            {isDown && <ArrowDownRight className="h-3.5 w-3.5" />}
                            {isUp ? `+${m.quantity_change}` : m.quantity_change}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-xs text-[var(--admin-muted)]">
                          <span className="font-semibold text-[var(--admin-ink)]">{m.stock_before}</span>
                          {" → "}
                          <span className="font-semibold text-[var(--admin-ink)]">{m.stock_after}</span>
                        </td>
                        <td className="max-w-[260px] px-4 py-3">
                          <div className="truncate" title={m.reason ?? undefined}>
                            {m.reason || "—"}
                          </div>
                          {m.reference && (
                            <div
                              className="mt-0.5 truncate font-mono text-[11px] text-[var(--admin-muted)]"
                              title={m.reference}
                            >
                              {m.reference}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-medium text-[var(--admin-ink)]">{m.actor_name ?? "—"}</div>
                          <div className="text-[11px] text-[var(--admin-muted)]">{m.source}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AdminTableCard>
        )}
      </AdminTabPanel>

      {adjusting && (
        <AdjustDialog
          row={adjusting.row}
          initialVariantId={adjusting.variantId}
          onClose={() => setAdjusting(null)}
          onStale={invalidateStock}
          onSaved={() => {
            setAdjusting(null);
            invalidateStock();
          }}
        />
      )}
    </div>
  );
}

function Pagination({
  page,
  last,
  onPage,
}: {
  page: number;
  last: number;
  onPage: (p: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-[var(--admin-muted)]">
        {tr("Page {current} of {last}", { current: page, last })}
      </span>
      <div className="flex gap-1.5">
        <button type="button" className={BTN_SECONDARY} disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))}>
          <ChevronLeft className="h-3.5 w-3.5" />
          {tr("Previous")}
        </button>
        <button type="button" className={BTN_SECONDARY} disabled={page >= last} onClick={() => onPage(page + 1)}>
          {tr("Next")}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function AdjustDialog({
  row,
  initialVariantId,
  onClose,
  onSaved,
  onStale,
}: {
  row: StockRow;
  initialVariantId: number | null;
  onClose: () => void;
  onSaved: () => void;
  onStale: () => void;
}) {
  const [mode, setMode] = useState<"adjust" | "set">("adjust");
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [quantity, setQuantity] = useState<string>("");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [variantId, setVariantId] = useState<number | null>(
    initialVariantId ?? (row.variants.length === 1 ? row.variants[0].id : null),
  );
  const [conflict, setConflict] = useState<string | null>(null);

  const selected = row.variants.find((v) => v.id === variantId) ?? null;
  const nowQty = selected ? selected.qty : row.current_stock;
  const needsVariant = row.variants.length > 1;

  const qtyNum = Number(quantity);
  const qtyOk =
    quantity.trim() !== "" && Number.isFinite(qtyNum) && Number.isInteger(qtyNum) && qtyNum >= 0;
  const preview: number | null = qtyOk
    ? mode === "set"
      ? qtyNum
      : direction === "out"
        ? nowQty - qtyNum
        : nowQty + qtyNum
    : null;

  const saveMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post(`/admin/products/stock/${row.id}/adjust`, {
        mode,
        direction: mode === "adjust" ? direction : undefined,
        quantity: qtyNum,
        reason: reason.trim(),
        reference: reference.trim() || undefined,
        variant_id: variantId ?? undefined,
        expected_qty: mode === "set" ? nowQty : undefined,
      });
    },
    onSuccess: () => {
      notifySuccess(
        tr("Stock updated"),
        `${row.name}${selected ? ` (${selected.variant})` : ""}: ${nowQty} → ${preview}`,
      );
      onSaved();
    },
    onError: (err) => {
      const status = (err as { response?: { status?: number } } | null)?.response?.status;
      if (status === 409) {
        setConflict(getApiErrorMessage(err, tr("Stock changed. Reload and try again.")));
        onStale();
        return;
      }
      notifyError(getApiErrorMessage(err, tr("Stock update failed")));
    },
  });

  const valid =
    !conflict &&
    qtyOk &&
    reason.trim().length >= 3 &&
    preview !== null &&
    preview >= 0 &&
    (!needsVariant || variantId !== null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (conflict) return;
    if (!valid || preview === null) {
      notifyError(
        preview !== null && preview < 0
          ? tr("Stock cannot go below zero.")
          : tr("Enter a whole quantity and a reason (at least 3 characters)."),
      );
      return;
    }
    const ok = await confirmAction({
      title: tr("Save stock change?"),
      text: `${row.name}${selected ? ` (${selected.variant})` : ""}: ${nowQty} → ${preview}`,
      confirmButtonText: tr("Save"),
      icon: "question",
    });
    if (ok) saveMutation.mutate();
  };

  const fieldClass =
    "w-full rounded-xl border border-[var(--admin-line)] bg-transparent px-3 py-2 text-sm text-[var(--admin-ink)] outline-none transition-colors focus:border-[var(--admin-accent-border)]";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={tr("Adjust stock")}
    >
      <form
        onSubmit={onSubmit}
        onClick={(e) => e.stopPropagation()}
        className="admin-card max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-xl"
      >
        <div className="-mx-5 -mt-5 mb-4 flex items-start justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-accent-soft)] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]">
              <Warehouse className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-[var(--admin-ink)]">{tr("Adjust stock")}</h3>
              <p className="text-sm text-[var(--admin-muted)]">
                {row.name}
                {selected ? ` · ${selected.variant}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-line)] hover:text-[var(--admin-ink)] cursor-pointer"
            aria-label={tr("Close")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {conflict && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] px-3 py-2.5 text-xs text-[var(--admin-ink)]">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--admin-warning)]" />
            <div className="min-w-0">
              <div className="font-semibold">{tr("Stock changed")}</div>
              <div className="mt-0.5 break-words">{conflict}</div>
              <div className="mt-1 text-[11px]">
                {tr("Close this window. The list will show the new stock.")}
              </div>
            </div>
          </div>
        )}

        {needsVariant && (
          <label className="mb-4 grid gap-1 text-sm">
            <span className="font-semibold">{tr("Variant")}</span>
            <select
              value={variantId ?? ""}
              onChange={(e) => setVariantId(e.target.value ? Number(e.target.value) : null)}
              className={fieldClass}
              required
              disabled={!!conflict}
            >
              <option value="">{tr("Choose a variant")}</option>
              {row.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.variant} ({v.qty})
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="mb-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
              {tr("Now")}
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[var(--admin-ink)]">{nowQty}</div>
          </div>
          <div
            className="rounded-xl border p-3"
            style={{
              borderColor:
                preview === null
                  ? "var(--admin-line)"
                  : preview < 0
                    ? "var(--admin-danger-border)"
                    : preview > nowQty
                      ? "var(--admin-success-border)"
                      : preview < nowQty
                        ? "var(--admin-warning-border)"
                        : "var(--admin-line)",
              background:
                preview === null
                  ? "var(--admin-bg)"
                  : preview < 0
                    ? "color-mix(in srgb, var(--admin-danger) 10%, var(--admin-card))"
                    : preview > nowQty
                      ? "color-mix(in srgb, var(--admin-success) 10%, var(--admin-card))"
                      : preview < nowQty
                        ? "color-mix(in srgb, var(--admin-warning) 10%, var(--admin-card))"
                        : "var(--admin-bg)",
            }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
              {tr("After")}
            </div>
            <div
              className={`mt-1 text-xl font-bold tabular-nums ${
                preview === null
                  ? "text-[var(--admin-muted)]"
                  : preview < 0
                    ? "text-[var(--admin-danger)]"
                    : preview > nowQty
                      ? "text-[var(--admin-success)]"
                      : preview < nowQty
                        ? "text-[var(--admin-warning)]"
                        : "text-[var(--admin-ink)]"
              }`}
            >
              {preview === null ? "—" : preview}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
              {tr("Min level")}
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[var(--admin-warning)]">
              {row.low_stock_quantity}
            </div>
          </div>
        </div>

        <div className="mb-3">
          <AdminSegmentedFilter
            options={[
              { id: "adjust", label: tr("Add or remove") },
              { id: "set", label: tr("Set exact total") },
            ]}
            value={mode}
            onChange={(id) => setMode(id as "adjust" | "set")}
          />
        </div>

        {mode === "adjust" && (
          <div className="mb-3 flex gap-2">
            <button
              type="button"
              onClick={() => setDirection("in")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                direction === "in"
                  ? "border-[var(--admin-success)] bg-[var(--admin-success-bg)] text-[var(--admin-success)]"
                  : "border-[var(--admin-line)] text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)]"
              }`}
            >
              <Plus className="h-4 w-4" /> {tr("Stock in")}
            </button>
            <button
              type="button"
              onClick={() => setDirection("out")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                direction === "out"
                  ? "border-[var(--admin-danger)] bg-[var(--admin-danger-bg)] text-[var(--admin-danger)]"
                  : "border-[var(--admin-line)] text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)]"
              }`}
            >
              <Minus className="h-4 w-4" /> {tr("Stock out")}
            </button>
          </div>
        )}

        <div className="grid gap-3">
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">{mode === "set" ? tr("New total") : tr("Quantity")}</span>
            <input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={fieldClass}
              required
              disabled={!!conflict}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">{tr("Reason")}</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={tr("e.g. Supplier delivery, damaged, stock count")}
              className={fieldClass}
              maxLength={255}
              required
              disabled={!!conflict}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">{tr("Reference (optional)")}</span>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={tr("PO number, invoice, etc.")}
              className={fieldClass}
              maxLength={120}
              disabled={!!conflict}
            />
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 text-xs font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-accent-soft)] cursor-pointer"
          >
            {conflict ? tr("Close") : tr("Cancel")}
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending || !valid}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-4 text-xs font-semibold text-[var(--admin-accent-ink)] transition-colors hover:bg-[var(--admin-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <Warehouse className="h-4 w-4" />
            {saveMutation.isPending ? tr("Saving…") : tr("Save")}
          </button>
        </div>
      </form>
    </div>
  );
}
