"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Box,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, AdminQueryError, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import type { ApiResponse, BrandItem, CategoryItem } from "@/types";
import { localizeDigits, tr } from "@/lib/i18n";

interface SellerProductRow {
  id: number;
  name: string;
  slug?: string;
  thumbnail?: string | null;
  sku?: string;
  category_id?: number | null;
  category?: string | null;
  brand_id?: number | null;
  brand?: string | null;
  unit_price: number;
  unit_price_formatted: string;
  current_stock: number;
  low_stock_quantity?: number;
  published: boolean;
  approved: boolean;
  num_of_sale?: number;
  created_at?: string;
}

interface PaginatedProducts {
  data: SellerProductRow[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}

export default function SellerProductsPage() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [publishedFilter, setPublishedFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const queryParams = useMemo(() => {
    const p: Record<string, string | number> = { page, per_page: 20, sort: sortBy };
    if (search.trim()) p.search = search.trim();
    if (categoryFilter) p.category_id = categoryFilter;
    if (brandFilter) p.brand_id = brandFilter;
    if (publishedFilter) p.published = publishedFilter;
    if (stockFilter) p.stock = stockFilter;
    return p;
  }, [page, sortBy, search, categoryFilter, brandFilter, publishedFilter, stockFilter]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["seller-products", queryParams],
    queryFn: async () =>
      (await apiClient.get<PaginatedProducts>("/seller/products", { params: queryParams })).data,
    placeholderData: (prev) => prev,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["seller-filter-cats"],
    staleTime: 120_000,
    queryFn: async () => (await apiClient.get<ApiResponse<CategoryItem[]>>("/categories")).data.data || [],
  });

  const { data: brands = [] } = useQuery({
    queryKey: ["seller-filter-brands"],
    staleTime: 120_000,
    queryFn: async () => (await apiClient.get<ApiResponse<BrandItem[]>>("/brands")).data.data || [],
  });

  const products = data?.data || [];
  const meta = data?.meta || { current_page: 1, last_page: 1, per_page: 20, total: 0 };

  const stats = useMemo(() => {
    const live = products.filter((p) => p.published && p.approved).length;
    const pending = products.filter((p) => !p.approved).length;
    const lowStock = products.filter((p) => p.current_stock <= (p.low_stock_quantity ?? 5)).length;
    return { total: meta.total, live, pending, lowStock };
  }, [products, meta.total]);

  const hasFilters = Boolean(
    search.trim() || categoryFilter || brandFilter || publishedFilter || stockFilter || sortBy !== "newest"
  );

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("");
    setBrandFilter("");
    setPublishedFilter("");
    setStockFilter("");
    setSortBy("newest");
    setPage(1);
  };

  const allSelected = products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  const handleTogglePublished = async (p: SellerProductRow) => {
    const ok = await confirmAction({
      title: p.published ? tr("Move product to Draft?") : tr("Publish product live?"),
      text: p.name,
      confirmButtonText: p.published ? tr("Set as Draft") : tr("Publish Live"),
      icon: "question",
    });
    if (!ok) return;
    setBusyId(p.id);
    try {
      const r = await apiClient.post(`/seller/products/${p.id}/toggle-published`);
      qc.invalidateQueries({ queryKey: ["seller-products"] });
      await notifySuccess(r.data?.message || tr("Product visibility updated."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (p: SellerProductRow) => {
    const ok = await confirmAction({
      title: tr("Duplicate product?"),
      text: tr("A draft copy of \"{name}\" will be created.", { name: p.name }),
      confirmButtonText: tr("Duplicate"),
      icon: "question",
    });
    if (!ok) return;
    setBusyId(p.id);
    try {
      const r = await apiClient.post(`/seller/products/${p.id}/duplicate`);
      qc.invalidateQueries({ queryKey: ["seller-products"] });
      await notifySuccess(r.data?.message || tr("Product duplicated as draft."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (p: SellerProductRow) => {
    const ok = await confirmAction({
      title: tr("Delete product \"{name}\"?", { name: p.name }),
      text: tr("This permanently deletes the listing and its stock records."),
      confirmButtonText: tr("Delete Permanently"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setBusyId(p.id);
    try {
      await apiClient.delete(`/seller/products/${p.id}`);
      setSelectedIds((prev) => prev.filter((id) => id !== p.id));
      qc.invalidateQueries({ queryKey: ["seller-products"] });
      await notifySuccess(tr("Product deleted successfully."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkAction = async (action: "publish" | "unpublish" | "delete") => {
    if (selectedIds.length === 0) return;
    const ok = await confirmAction({
      title:
        action === "delete"
          ? tr("Delete {count} selected product(s)?", { count: selectedIds.length })
          : action === "publish"
            ? tr("Publish {count} selected product(s)?", { count: selectedIds.length })
            : tr("Unpublish {count} selected product(s)?", { count: selectedIds.length }),
      confirmButtonText: tr("Confirm"),
      icon: action === "delete" ? "warning" : "question",
      danger: action === "delete",
    });
    if (!ok) return;
    try {
      await apiClient.post("/seller/products/bulk-action", { action, ids: selectedIds });
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ["seller-products"] });
      await notifySuccess(tr("Bulk action applied to {count} product(s).", { count: selectedIds.length }));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleExportCsv = () => {
    const list = selectedIds.length > 0 ? products.filter((p) => selectedIds.includes(p.id)) : products;
    if (list.length === 0) return void notifyError(tr("No products to export."));
    downloadCsv(
      `seller-products-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("ID"), tr("Product"), tr("SKU"), tr("Category"), tr("Brand"), tr("Price"), tr("Stock"), tr("Sales"), tr("Visibility"), tr("Approval")],
      list.map((p) => [
        p.id,
        p.name,
        p.sku || "",
        p.category || "",
        p.brand || "",
        p.unit_price_formatted,
        p.current_stock,
        p.num_of_sale || 0,
        p.published ? "Live" : "Draft",
        p.approved ? "Approved" : "Pending",
      ])
    );
    void notifySuccess(tr("Products CSV downloaded"));
  };

  const handlePrintCatalog = () => {
    const list = selectedIds.length > 0 ? products.filter((p) => selectedIds.includes(p.id)) : products;
    if (list.length === 0) return void notifyError(tr("No products to print."));
    printTableReport({
      title: tr("Seller Product Catalog Report"),
      subtitle: tr("Active inventory, pricing, stock levels, and publication states"),
      landscape: true,
      kpis: [
        { label: tr("Products Shown"), value: list.length },
        { label: tr("Live"), value: list.filter((p) => p.published).length },
        { label: tr("Total Stock Units"), value: list.reduce((s, p) => s + p.current_stock, 0) },
        { label: tr("Low / Out Stock"), value: list.filter((p) => p.current_stock <= (p.low_stock_quantity ?? 5)).length },
      ],
      headers: [tr("Product"), tr("SKU"), tr("Category"), tr("Price"), tr("Stock"), tr("Status")],
      rows: list.map((p) => [
        p.name,
        p.sku || "—",
        p.category || "—",
        p.unit_price_formatted,
        p.current_stock,
        `${p.published ? tr("Live") : tr("Draft")} · ${p.approved ? tr("Approved") : tr("Pending")}`,
      ]),
    });
  };

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load products")}
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("My Product Catalog")}
        subtitle={tr("Manage inventory, variants, pricing, and storefront visibility across your entire shop.")}
        badge={`${meta.total} ${tr("products")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
            <button
              type="button"
              onClick={handlePrintCatalog}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
            >
              <Printer className="h-3.5 w-3.5" /> {tr("Print")}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
            >
              <Download className="h-3.5 w-3.5" /> {tr("Export CSV")}
            </button>
            <Link
              href="/seller/products/create"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-xs"
            >
              <Plus className="h-4 w-4" />
              {tr("Add Product")}
            </Link>
          </div>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Listings"), value: stats.total },
          { label: tr("Published & Live (Page)"), value: stats.live, tone: "success" },
          { label: tr("Pending Approval (Page)"), value: stats.pending, tone: stats.pending > 0 ? "warning" : "default" },
          { label: tr("Low / Out of Stock (Page)"), value: stats.lowStock, tone: stats.lowStock > 0 ? "danger" : "success" },
        ]}
      />

      {/* Filter & Bulk Action Toolbar */}
      <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "", label: tr("All Listings") },
              { id: "1", label: tr("Published") },
              { id: "0", label: tr("Drafts") },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setPublishedFilter(pill.id);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  publishedFilter === pill.id
                    ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                    : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-3 py-1">
              <span className="text-xs font-bold text-[var(--admin-ink)]">
                {selectedIds.length} {tr("selected")}
              </span>
              <button type="button" onClick={() => void handleBulkAction("publish")} className="cursor-pointer rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                {tr("Publish")}
              </button>
              <button type="button" onClick={() => void handleBulkAction("unpublish")} className="cursor-pointer rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                {tr("Draft")}
              </button>
              <button type="button" onClick={() => void handleBulkAction("delete")} className="cursor-pointer rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                {tr("Delete")}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={tr("Search by product name, SKU, barcode, or tag...")}
              className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-10 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="">{tr("All Categories")}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => {
              setBrandFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="">{tr("All Brands")}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="">{tr("All Stock States")}</option>
            <option value="in_stock">{tr("In Stock")}</option>
            <option value="low_stock">{tr("Low Stock")}</option>
            <option value="out_of_stock">{tr("Out of Stock")}</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="newest">{tr("Newest First")}</option>
            <option value="sales_desc">{tr("Best Selling")}</option>
            <option value="price_desc">{tr("Price: High → Low")}</option>
            <option value="price_asc">{tr("Price: Low → High")}</option>
            <option value="stock_asc">{tr("Lowest Stock First")}</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
            </button>
          )}
          {isFetching && <Loader2 className="h-4 w-4 animate-spin text-[var(--admin-muted)]" />}
        </div>
      </div>

      {/* Table or Card View */}
      {products.length === 0 ? (
        <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] py-14 text-center">
          <Box className="mx-auto h-10 w-10 text-[var(--admin-muted)] opacity-50" />
          <h3 className="mt-3 text-sm font-black text-[var(--admin-ink)]">{tr("No products found")}</h3>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">{tr("Create your first listing with full gallery, variants, shipping, and SEO.")}</p>
          <Link
            href="/seller/products/create"
            className="admin-accent-btn mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
          >
            <Plus className="h-4 w-4" /> {tr("Add Product")}
          </Link>
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <th className="w-10 px-4 py-3.5">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(e) => setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])}
                      aria-label={tr("Select all products")}
                      className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                    />
                  </th>
                  <th className="px-4 py-3.5 text-start">{tr("Product")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Category & Brand")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Price")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Stock & Sales")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Visibility")}</th>
                  <th className="px-4 py-3.5 text-end">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {products.map((p) => (
                  <tr key={p.id} className="transition hover:bg-[var(--admin-bg)]/45">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                          )
                        }
                        className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                          {p.thumbnail ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.thumbnail} alt={p.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--admin-muted)]">
                              <Box className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link href={`/seller/products/${p.id}/edit`} className="block max-w-[230px] truncate font-bold text-[var(--admin-ink)] hover:underline">
                            {p.name}
                          </Link>
                          <p className="font-mono text-[10px] text-[var(--admin-muted)]">
                            {p.sku ? `SKU: ${p.sku}` : `#${p.id}`}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[var(--admin-ink)]">{p.category || "—"}</div>
                      <div className="text-[10px] text-[var(--admin-muted)]">{p.brand || tr("Unbranded")}</div>
                    </td>
                    <td className="px-4 py-3.5 font-extrabold text-[var(--admin-ink)] tabular-nums">
                      {localizeDigits(p.unit_price_formatted)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${
                          p.current_stock <= 0
                            ? "bg-rose-500/15 text-rose-600"
                            : p.current_stock <= (p.low_stock_quantity ?? 5)
                              ? "bg-amber-500/15 text-amber-600"
                              : "bg-emerald-500/15 text-emerald-600"
                        }`}
                      >
                        {p.current_stock} {tr("in stock")}
                      </span>
                      <div className="mt-0.5 text-[10px] text-[var(--admin-muted)]">
                        {p.num_of_sale || 0} {tr("sold")}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleTogglePublished(p)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            p.published
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {p.published ? tr("Live") : tr("Draft")}
                        </button>
                        {!p.approved && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold text-amber-600">
                            {tr("Awaiting Approval")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/seller/products/${p.id}/edit`}
                          title={tr("Edit Product")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> {tr("Edit")}
                        </Link>
                        {p.slug && (
                          <Link
                            href={`/product/${p.slug}`}
                            target="_blank"
                            title={tr("Preview Storefront")}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        )}
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleDuplicate(p)}
                          title={tr("Duplicate")}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleDelete(p)}
                          title={tr("Delete")}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <div key={p.id} className="admin-card flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-3">
              <div className="aspect-[4/3] overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                {p.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.thumbnail} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--admin-muted)]">
                    <Box className="h-8 w-8 opacity-40" />
                  </div>
                )}
              </div>
              <div>
                <p className="truncate text-sm font-bold text-[var(--admin-ink)]">{p.name}</p>
                <p className="text-[11px] text-[var(--admin-muted)]">{p.category || tr("General")} · {p.current_stock} {tr("stock")}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-base font-black text-[var(--admin-ink)] tabular-nums">{p.unit_price_formatted}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${p.published ? "bg-emerald-500/15 text-emerald-600" : "bg-[var(--admin-bg)] text-[var(--admin-muted)]"}`}>
                    {p.published ? tr("Live") : tr("Draft")}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <Link href={`/seller/products/${p.id}/edit`} className="admin-accent-btn inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl text-xs font-extrabold">
                  <Edit3 className="h-3.5 w-3.5" /> {tr("Edit")}
                </Link>
                <button type="button" onClick={() => void handleDuplicate(p)} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]">
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => void handleDelete(p)} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {meta.last_page > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 text-xs">
          <span className="text-[var(--admin-muted)]">
            {tr("Page {page} of {pages}", { page: meta.current_page, pages: meta.last_page })}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="cursor-pointer rounded-xl border border-[var(--admin-line)] px-3 py-1.5 font-bold disabled:opacity-40">
              {tr("Previous")}
            </button>
            <button type="button" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)} className="cursor-pointer rounded-xl border border-[var(--admin-line)] px-3 py-1.5 font-bold disabled:opacity-40">
              {tr("Next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
