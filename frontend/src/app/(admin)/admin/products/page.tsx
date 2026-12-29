"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Clock,
  Copy,
  Edit3,
  Eye,
  Package,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { confirmAction, notifyError, notifySuccess, notifyWarning } from "@/lib/alert";
import {
  AdminPageHeader,
  AdminQueryError,
  AdminSegmentedFilter,
  StatStrip,
  ViewModeSwitcher,
  type AdminViewMode,
} from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface AdminProductRow {
  id: number;
  name: string;
  slug: string;
  thumbnail: string | null;
  added_by: string;
  user_id?: number;
  seller_name: string;
  category: string | null;
  brand: string | null;
  oem_number: string | null;
  part_type?: string | null;
  sku: string | null;
  unit_price: number;
  unit_price_formatted: string;
  rating?: number;
  current_stock: number;
  low_stock_quantity?: number;
  published: boolean;
  approved: boolean;
  featured: boolean;
  todays_deal: boolean;
  num_of_sale: number;
}

interface SellerOption {
  id: number;
  user_id?: number;
  name?: string;
  shop_name?: string;
}

interface CategoryOption {
  id: number;
  name: string;
  children?: CategoryOption[];
}

function flattenCategories(nodes: CategoryOption[], depth = 0): Array<{ id: number; label: string }> {
  const out: Array<{ id: number; label: string }> = [];
  for (const n of nodes) {
    out.push({ id: n.id, label: `${depth > 0 ? "— ".repeat(depth) : ""}${n.name}` });
    if (n.children?.length) {
      out.push(...flattenCategories(n.children, depth + 1));
    }
  }
  return out;
}

const FILTER_SELECT_CLASS =
  "h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] transition-colors duration-150 hover:border-[var(--admin-accent-strong)]/45 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";

const ROW_ACTION_CLASS =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] transition-colors duration-150 hover:border-[var(--admin-accent-strong)]/45 hover:bg-[var(--admin-accent-soft)] hover:text-[var(--admin-ink)] disabled:pointer-events-none disabled:opacity-40 cursor-pointer";

const ROW_ACTION_DANGER_CLASS =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] transition-colors duration-150 hover:border-[var(--admin-danger-border)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger)] disabled:pointer-events-none disabled:opacity-40 cursor-pointer";

const ROW_ACTION_SUCCESS_CLASS =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success)] transition-colors duration-150 hover:border-[var(--admin-success)] disabled:pointer-events-none disabled:opacity-40 cursor-pointer";

function RowSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label
      className={`relative inline-flex items-center rounded-full p-1 -m-1 ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      }`}
      title={label}
    >
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="admin-switch-track relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 peer-checked:bg-[var(--admin-success)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--admin-accent-strong)] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--admin-card)] after:absolute after:start-0.5 after:top-1/2 after:h-4 after:w-4 after:-translate-y-1/2 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-200 after:content-[''] peer-checked:after:translate-x-4 rtl:peer-checked:after:-translate-x-4"
      />
    </label>
  );
}

type QuickTab = "all" | "published" | "draft" | "pending" | "low_stock";

export default function AdminProductsPage() {
  const { isArabic, t } = useApp();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const [viewMode, setViewMode] = useState<AdminViewMode>("list");
  const [quickTab, setQuickTab] = useState<QuickTab>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [addedBy, setAddedBy] = useState(searchParams.get("added_by") || "");
  const [wholesaleFilter, setWholesaleFilter] = useState(searchParams.get("wholesale") || "");
  const [sellerUserId, setSellerUserId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [approval, setApproval] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(24);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const searchKey = searchParams.toString();
  const [previousSearchKey, setPreviousSearchKey] = useState(searchKey);
  if (previousSearchKey !== searchKey) {
    setPreviousSearchKey(searchKey);
    setAddedBy(searchParams.get("added_by") || "");
    setWholesaleFilter(searchParams.get("wholesale") || "");
    setPage(1);
    setSelectedIds([]);
  }

  // Clear selection when page or filters change
  useEffect(() => {
    setSelectedIds([]);
  }, [page, perPage, search, addedBy, sellerUserId, categoryId, sortBy, approval, quickTab]);

  const { data: sellersRes } = useQuery({
    queryKey: ["admin-sellers-filter"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerOption[]>>("/admin/sellers", { params: { per_page: 100 } })).data
        .data || [],
    staleTime: 120_000,
    retry: false,
  });

  const { data: categoriesRes = [] } = useQuery({
    queryKey: ["admin-products-categories-filter"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<CategoryOption[]>>("/categories")).data.data || [],
    staleTime: 120_000,
    retry: false,
  });

  const flatCategories = useMemo(() => flattenCategories(categoriesRes), [categoriesRes]);

  const buildProductQuery = (tab: QuickTab, targetPage: number) => {
    const published = tab === "published" ? "1" : tab === "draft" ? "0" : undefined;
    const approved = tab === "pending" ? "0" : approval || undefined;
    const stock = tab === "low_stock" ? "low" : undefined;
    return {
      key: [
        "admin-products",
        search,
        addedBy,
        wholesaleFilter,
        sellerUserId,
        categoryId,
        sortBy,
        approved,
        published,
        stock,
        targetPage,
        perPage,
      ] as const,
      params: {
        search: search || undefined,
        added_by: addedBy || undefined,
        wholesale: wholesaleFilter || undefined,
        user_id: sellerUserId || undefined,
        category_id: categoryId || undefined,
        sort_by: sortBy || undefined,
        approved,
        published,
        stock_status: stock,
        page: targetPage,
        per_page: perPage,
      },
    };
  };

  const productQuery = buildProductQuery(quickTab, page);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: productQuery.key,
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<AdminProductRow[]>>("/admin/products", {
          params: productQuery.params,
        })
      ).data,
    placeholderData: (prev) => prev,
  });

  const prefetchQuickTab = (tab: string) => {
    if (tab === quickTab) return;
    const q = buildProductQuery(tab as QuickTab, 1);
    void qc.prefetchQuery({
      queryKey: q.key,
      queryFn: async () =>
        (await apiClient.get<ApiResponse<AdminProductRow[]>>("/admin/products", { params: q.params })).data,
      staleTime: 30_000,
    });
  };

  const flagMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: number; patch: Record<string, boolean> }) =>
      apiClient.patch(`/admin/products/${id}/flags`, patch),
    onSuccess: (_, vars) => {
      const field = Object.keys(vars.patch)[0];
      const value = Boolean(vars.patch[field]);
      const messages: Record<string, [string, string]> = {
        todays_deal: [
          tr("Added to Today's Deal"),
          tr("Removed from Today's Deal"),
        ],
        published: [tr("Product published"), tr("Product unpublished")],
        featured: [tr("Product marked as featured"), tr("Product removed from featured")],
        approved: [tr("Product approved"), tr("Product approval removed")],
      };
      const pair = messages[field] || [tr("Product updated"), tr("Product updated")];
      void notifySuccess(value ? pair[0] : pair[1]);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to update product"))),
  });

  const duplicateMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/products/${id}/duplicate`),
    onSuccess: () => {
      void notifySuccess(tr("Product duplicated successfully"));
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to duplicate product"))),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/products/${id}`),
    onSuccess: () => {
      void notifySuccess(tr("Product deleted"));
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to delete product"))),
  });

  const bulkMutation = useMutation({
    mutationFn: async ({ action, ids }: { action: string; ids: number[] }) =>
      apiClient.post("/admin/products/bulk-action", { action, ids }),
    onSuccess: (_, vars) => {
      void notifySuccess(
        tr("Bulk action applied to {ids} product(s)", { ids: vars.ids.length })
      );
      setSelectedIds([]);
      setBulkAction("");
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Bulk action failed"))),
  });

  const items = useMemo(() => data?.data || [], [data?.data]);
  const meta = data?.meta;

  const hasActiveFilters = Boolean(
    search || sellerUserId || categoryId || sortBy || approval || quickTab !== "all"
  );

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setSellerUserId("");
    setCategoryId("");
    setSortBy("");
    setApproval("");
    setQuickTab("all");
    setPage(1);
  };

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    void notifySuccess(tr("Copied {code}", { code: code }));
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1500);
  };

  const handleToggleFlag = async (
    p: AdminProductRow,
    field: "published" | "featured" | "todays_deal" | "approved",
    next: boolean
  ) => {
    const titles: Record<string, [string, string]> = {
      todays_deal: [
        tr("Add product to Today's Deal?"),
        tr("Remove product from Today's Deal?"),
      ],
      published: [tr("Publish this product?"), tr("Unpublish this product?")],
      featured: [tr("Mark product as featured?"), tr("Remove product from featured?")],
      approved: [tr("Approve this product?"), tr("Remove product approval?")],
    };
    const pair = titles[field] || [tr("Update product?"), tr("Update product?")];
    const ok = await confirmAction({
      title: next ? pair[0] : pair[1],
      text: p.name,
      confirmButtonText: next ? tr("Confirm") : tr("Confirm"),
      icon: "question",
    });
    if (ok) flagMutation.mutate({ id: p.id, patch: { [field]: next } });
  };

  const handleApproveAndPublish = async (p: AdminProductRow) => {
    const ok = await confirmAction({
      title: tr("Approve and publish this product?"),
      text: p.name,
      confirmButtonText: tr("Approve & Publish"),
      icon: "question",
    });
    if (ok) flagMutation.mutate({ id: p.id, patch: { approved: true, published: true } });
  };

  const handleDuplicate = async (p: AdminProductRow) => {
    const ok = await confirmAction({
      title: tr("Duplicate this product?"),
      text: tr("A copy of \"{name}\" will be created.", { name: p.name }),
      confirmButtonText: tr("Duplicate"),
      icon: "question",
    });
    if (ok) duplicateMutation.mutate(p.id);
  };

  const allSelected = items.length > 0 && items.every((p) => selectedIds.includes(p.id));
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((p) => p.id));
    }
  };
  const toggleRow = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const executeBulkAction = async (action: string) => {
    if (!action) return;
    if (selectedIds.length === 0) {
      setBulkAction("");
      await notifyWarning(
        tr("Please select at least one product first."),
        tr("No products selected")
      );
      return;
    }
    const actionLabels: Record<string, string> = {
      publish: tr("Publish"),
      unpublish: tr("Unpublish"),
      feature: tr("Mark as Featured"),
      unfeature: tr("Remove Featured"),
      todays_deal: tr("Add to Today's Deal"),
      approve: tr("Approve"),
      delete: tr("Delete"),
    };
    const ok = await confirmAction({
      title: action === "delete" ? tr("Delete selected products?") : tr("Apply bulk action?"),
      text:
        action === "delete"
          ? tr("Delete {selectedIds} selected product(s)? This cannot be undone.", {
              selectedIds: selectedIds.length,
            })
          : tr("{action} will be applied to {selectedIds} selected product(s).", {
              action: actionLabels[action] || action,
              selectedIds: selectedIds.length,
            }),
      confirmButtonText: action === "delete" ? tr("Delete Products") : tr("Apply Action"),
      icon: "warning",
      danger: action === "delete",
    });
    if (!ok) {
      setBulkAction("");
      return;
    }
    bulkMutation.mutate({ action, ids: selectedIds });
  };

  const stats = useMemo(() => {
    const publishedCount = items.filter((p) => p.published).length;
    const pendingCount = items.filter((p) => !p.approved).length;
    const lowStockCount = items.filter((p) => p.current_stock <= 5).length;
    return {
      total: meta?.total ?? items.length,
      publishedCount,
      pendingCount,
      lowStockCount,
    };
  }, [items, meta?.total]);

  const kanbanColumns = useMemo(
    () => [
      {
        key: "live",
        title: tr("Live & Published"),
        accent: "border-t-emerald-500",
        items: items.filter((p) => p.published && p.approved && p.current_stock > 5),
      },
      {
        key: "pending",
        title: tr("Pending Approval"),
        accent: "border-t-amber-500",
        items: items.filter((p) => !p.approved),
      },
      {
        key: "draft",
        title: tr("Draft / Unpublished"),
        accent: "border-t-slate-400",
        items: items.filter((p) => !p.published && p.approved),
      },
      {
        key: "low",
        title: tr("Low / Out of Stock"),
        accent: "border-t-[var(--admin-danger)]",
        items: items.filter((p) => p.current_stock <= 5 && p.published && p.approved),
      },
    ],
    [items, isArabic, t]
  );

  const stockBadge = (qty: number) => {
    if (qty <= 0) return "admin-stock-out";
    if (qty <= 5) return "admin-stock-low";
    return "admin-stock-good";
  };

  const confirmDelete = async (p: AdminProductRow) => {
    const ok = await confirmAction({
      title: tr("Delete product?"),
      text: tr("Delete \"{name}\"? This cannot be undone.", { name: p.name }),
      confirmButtonText: tr("Delete Product"),
      icon: "warning",
      danger: true,
    });
    if (ok) deleteMutation.mutate(p.id);
  };

  const pageNumbers = useMemo(() => {
    if (!meta || meta.last_page <= 1) return [];
    const total = meta.last_page;
    const current = meta.current_page;
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(total, current + 2);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  }, [meta]);

  const pageFrom =
    meta?.from ?? (meta && meta.total > 0 ? Math.min((meta.current_page - 1) * meta.per_page + 1, meta.total) : 0);
  const pageTo = meta?.to ?? (meta ? Math.min(meta.current_page * meta.per_page, meta.total) : 0);

  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load products")}
        message={getApiErrorMessage(error, tr("The product list did not load. Retry to fetch the current catalog."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className={`admin-products-page space-y-5 ${selectedIds.length > 0 ? "pb-32" : "pb-16"}`}>
      <AdminPageHeader
        title={tr("All products")}
        subtitle={
          tr("Manage catalog products with bulk actions, quick toggles, duplication, and multi-view modes")
        }
        badge={`${stats.total} ${tr("products")}`}
        actions={
          <>
            <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
            <Link
              href="/admin/products/create"
              className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-xs transition hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tr("Add New Product")}
            </Link>
          </>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Catalog"), value: stats.total, hint: tr("All registered SKUs"), icon: <Package className="h-4 w-4" /> },
          { label: tr("Published (Page)"), value: stats.publishedCount, tone: "success", hint: tr("Live on this page"), icon: <CheckCircle2 className="h-4 w-4" /> },
          { label: tr("Pending Approval"), value: stats.pendingCount, tone: stats.pendingCount > 0 ? "warning" : "default", hint: tr("Needs review on this page"), icon: <Clock className="h-4 w-4" /> },
          { label: tr("Low / Out Stock"), value: stats.lowStockCount, tone: stats.lowStockCount > 0 ? "danger" : "default", hint: tr("5 units or fewer on this page"), icon: <AlertTriangle className="h-4 w-4" /> },
        ]}
      />

      {/* Quick Filter Pills + Toolbar */}
      <div className="admin-card space-y-3.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        {/* Top Row: Quick Status Tabs + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3.5">
          <AdminSegmentedFilter
            value={quickTab}
            onOptionHover={prefetchQuickTab}
            onChange={(next) => {
              setQuickTab(next as QuickTab);
              setPage(1);
            }}
            options={[
              { id: "all", label: tr("All Products") },
              { id: "published", label: tr("Published") },
              { id: "draft", label: tr("Unpublished") },
              { id: "pending", label: tr("Pending Approval") },
              { id: "low_stock", label: tr("Low / Out Stock") },
            ]}
          />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-[11px] font-semibold text-[var(--admin-muted)] transition-colors hover:border-[var(--admin-accent-strong)]/45 hover:bg-[var(--admin-accent-soft)] hover:text-[var(--admin-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {tr("Reset Filters")}</button>
          )}
        </div>

        {/* Bottom Row: Bulk Action, Category, Sellers, Sort, Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Bulk Action */}
            <select
              aria-label={tr("Bulk action")}
              value={bulkAction}
              disabled={bulkMutation.isPending}
              onChange={(e) => {
                setBulkAction(e.target.value);
                void executeBulkAction(e.target.value);
              }}
              className={FILTER_SELECT_CLASS}
            >
              <option value="">
                {selectedIds.length > 0 ? tr("Bulk Action ({selectedIds})", { selectedIds: selectedIds.length }) : tr("Bulk Action")}
              </option>
              <option value="publish">{tr("Publish Selection")}</option>
              <option value="unpublish">{tr("Unpublish Selection")}</option>
              <option value="feature">{tr("Mark as Featured")}</option>
              <option value="unfeature">{tr("Remove Featured")}</option>
              <option value="todays_deal">{tr("Add to Today's Deal")}</option>
              <option value="approve">{tr("Approve Selection")}</option>
              <option value="delete">{tr("Delete Selection")}</option>
            </select>

            {/* Category Filter */}
            <select
              aria-label={tr("Filter by category")}
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className={`${FILTER_SELECT_CLASS} max-w-[180px]`}
            >
              <option value="">{tr("All Categories")}</option>
              {flatCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            {/* All Sellers */}
            <select
              aria-label={tr("Filter by seller")}
              value={sellerUserId}
              onChange={(e) => {
                setSellerUserId(e.target.value);
                setPage(1);
              }}
              className={`${FILTER_SELECT_CLASS} max-w-[160px]`}
            >
              <option value="">{tr("All Sellers")}</option>
              {(sellersRes || []).map((s) => (
                <option key={s.id} value={s.user_id || s.id}>
                  {s.shop_name || s.name || tr("Seller #{id}", { id: s.id })}
                </option>
              ))}
            </select>

            {/* Sort By */}
            <select
              aria-label={tr("Sort products")}
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className={FILTER_SELECT_CLASS}
            >
              <option value="">{tr("Sort by")}</option>
              <option value="rating,desc">Rating (High &gt; Low)</option>
              <option value="rating,asc">Rating (Low &gt; High)</option>
              <option value="num_of_sale,desc">Num of Sale (High &gt; Low)</option>
              <option value="num_of_sale,asc">Num of Sale (Low &gt; High)</option>
              <option value="unit_price,desc">Base Price (High &gt; Low)</option>
              <option value="unit_price,asc">Base Price (Low &gt; High)</option>
            </select>
          </div>

          {/* Type & Enter Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchInput.trim());
              setPage(1);
            }}
            className="relative min-w-[240px] flex-1 sm:max-w-[300px]"
          >
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" aria-hidden="true" />
            <input
              type="text"
              aria-label={tr("Search products")}
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (e.target.value === "") {
                  setSearch("");
                  setPage(1);
                }
              }}
              placeholder={tr("Search name, SKU & Enter")}
              className="admin-input h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-8 text-xs font-medium text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]"
            />
            {searchInput && (
              <button
                type="button"
                aria-label={tr("Clear search")}
                onClick={() => {
                  setSearchInput("");
                  setSearch("");
                  setPage(1);
                }}
                className="absolute end-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Loading Skeleton */}
      <div
        aria-busy={isFetching}
        className={`transition-opacity duration-150 ${isFetching && !isLoading ? "opacity-60" : ""}`}
      >
      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4"
        >
          <span className="sr-only">{tr("Loading products...")}</span>
          <div className="mb-3 flex items-center justify-between gap-3 px-1">
            <div className="h-4 w-36 animate-pulse rounded-full bg-[var(--admin-line)]" />
            <div className="h-7 w-24 animate-pulse rounded-lg bg-[var(--admin-line)]" />
          </div>
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 rounded-xl border border-[var(--admin-line)] px-3 py-3">
                <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-[var(--admin-line)]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3 w-2/5 animate-pulse rounded-full bg-[var(--admin-line)]" />
                  <div className="h-2.5 w-1/4 animate-pulse rounded-full bg-[var(--admin-line)]" />
                </div>
                <div className="hidden h-6 w-16 animate-pulse rounded-full bg-[var(--admin-line)] sm:block" />
                <div className="hidden h-8 w-8 animate-pulse rounded-lg bg-[var(--admin-line)] md:block" />
              </div>
            ))}
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-6 py-16 text-center shadow-2xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]">
            <Package className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-[var(--admin-ink)]">
            {hasActiveFilters ? tr("No products match your filters") : tr("No products found.")}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--admin-muted)]">
            {hasActiveFilters
              ? tr("Try a different search or clear the filters to see all products.")
              : tr("Add your first product to start building your catalog.")}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {tr("Clear all filters")}
              </button>
            )}
            <Link
              href="/admin/products/create"
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs ${
                hasActiveFilters
                  ? "border border-[var(--admin-line)] bg-[var(--admin-card)] font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-bg)]"
                  : "admin-accent-btn font-bold"
              }`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {tr("Add New Product")}
            </Link>
          </div>
        </div>
      ) : viewMode === "list" ? (
        /* LIST VIEW */
        <div className="admin-products-table overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xs">
          <table className="w-full min-w-[980px] text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] text-[11px] font-bold uppercase tracking-wide text-[var(--admin-muted)]">
              <tr>
                <th scope="col" className="w-12 px-4 py-3.5 text-center">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label={tr("Select all products")}
                    className="h-4 w-4 rounded border-[var(--admin-line)] accent-[var(--admin-accent-strong)] cursor-pointer"
                  />
                </th>
                <th scope="col" className="px-3 py-3.5 text-start">{tr("Name")}</th>
                <th scope="col" className="px-3 py-3.5 text-start">{tr("Added By")}</th>
                <th scope="col" className="px-3 py-3.5 text-start">{tr("Info")}</th>
                <th scope="col" className="px-3 py-3.5 text-start">{tr("Total Stock")}</th>
                <th scope="col" className="px-3 py-3.5 text-center">{tr("Todays Deal")}</th>
                <th scope="col" className="px-3 py-3.5 text-center">{tr("Published")}</th>
                <th scope="col" className="px-3 py-3.5 text-center">{tr("Featured")}</th>
                <th scope="col" className="px-4 py-3.5 text-end">{tr("Options")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {items.map((p) => {
                const isSelected = selectedIds.includes(p.id);
                const isLow = p.current_stock <= Math.max(5, p.low_stock_quantity ?? 1);
                const code = p.oem_number || p.sku;
                return (
                  <tr
                    key={p.id}
                    className={`transition-colors duration-150 ${
                      isSelected ? "bg-[var(--admin-accent-soft)]" : "hover:bg-[var(--admin-bg)]/60"
                    }`}
                  >
                    <td className="px-4 py-3.5 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(p.id)}
                        aria-label={tr("Select {name}", { name: p.name })}
                        className="h-4 w-4 rounded border-[var(--admin-line)] accent-[var(--admin-accent-strong)] cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/admin/products/${p.id}`}
                          aria-label={tr("View Product Details")}
                          className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]"
                        >
                          {p.thumbnail ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={p.thumbnail} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain p-1" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--admin-muted)]">
                              <Package className="h-5 w-5 opacity-60" aria-hidden="true" />
                            </div>
                          )}
                        </Link>
                        <div className="min-w-0 max-w-[290px]">
                          <Link
                            href={`/admin/products/${p.id}`}
                            className="line-clamp-2 text-[13px] font-semibold leading-snug text-[var(--admin-ink)] transition-colors hover:text-[var(--admin-accent-strong)]"
                          >
                            {p.name}
                          </Link>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {code && (
                              <button
                                type="button"
                                onClick={() => copyCode(code)}
                                title={tr("Click to copy SKU")}
                                aria-label={tr("Click to copy SKU")}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--admin-line)] bg-[var(--admin-bg)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-accent-soft)] hover:text-[var(--admin-ink)] cursor-pointer"
                              >
                                {copiedCode === code ? (
                                  <Check className="h-2.5 w-2.5 text-[var(--admin-success)]" aria-hidden="true" />
                                ) : (
                                  <Clipboard className="h-2.5 w-2.5 opacity-70" aria-hidden="true" />
                                )}
                                {code}
                              </button>
                            )}
                            {p.category && (
                              <span className="max-w-[130px] truncate rounded-md bg-[var(--admin-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--admin-ink)]">
                                {p.category}
                              </span>
                            )}
                            {p.brand && (
                              <span className="max-w-[100px] truncate text-[10px] font-medium text-[var(--admin-muted)]">
                                • {p.brand}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="text-xs font-medium text-[var(--admin-ink)]">{p.seller_name}</div>
                      {!p.approved && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--admin-warning)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                          {tr("Pending")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="min-w-[150px] space-y-1 text-[11px] leading-5 text-[var(--admin-muted)]">
                        <div className="flex items-center justify-between gap-3">
                          <span>{tr("Num of Sale:")}</span>
                          <span className="font-semibold tabular-nums text-[var(--admin-ink)]">{p.num_of_sale}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span>{tr("Base Price:")}</span>
                          <span className="font-semibold tabular-nums text-[var(--admin-ink)]">{p.unit_price_formatted}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span>{tr("Rating:")}</span>
                          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[var(--admin-ink)]">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                            {typeof p.rating === "number" ? p.rating.toFixed(1) : "0.0"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <span
                        className={`admin-stock-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${stockBadge(
                          p.current_stock
                        )}`}
                      >
                        {p.current_stock}
                        {p.current_stock <= 0 ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wide">{tr("Out")}</span>
                        ) : isLow ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wide">{tr("Low")}</span>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <RowSwitch
                        checked={p.todays_deal}
                        disabled={flagMutation.isPending}
                        onChange={() => void handleToggleFlag(p, "todays_deal", !p.todays_deal)}
                        label={tr("Toggle Today's Deal")}
                      />
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <RowSwitch
                        checked={p.published}
                        disabled={flagMutation.isPending}
                        onChange={() => void handleToggleFlag(p, "published", !p.published)}
                        label={tr("Toggle Published")}
                      />
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <RowSwitch
                        checked={p.featured}
                        disabled={flagMutation.isPending}
                        onChange={() => void handleToggleFlag(p, "featured", !p.featured)}
                        label={tr("Toggle Featured")}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          href={`/admin/products/${p.id}`}
                          title={tr("View Product Details")}
                          aria-label={tr("View Product Details")}
                          className={ROW_ACTION_CLASS}
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <Link
                          href={`/admin/products/${p.id}/edit`}
                          title={tr("Edit Product")}
                          aria-label={tr("Edit Product")}
                          className={ROW_ACTION_CLASS}
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          disabled={duplicateMutation.isPending}
                          onClick={() => void handleDuplicate(p)}
                          title={tr("Duplicate / Copy Product")}
                          aria-label={tr("Duplicate / Copy Product")}
                          className={ROW_ACTION_CLASS}
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => void confirmDelete(p)}
                          title={tr("Delete Product")}
                          aria-label={tr("Delete Product")}
                          className={ROW_ACTION_DANGER_CLASS}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : viewMode === "card" ? (
        /* CARD GRID VIEW */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {items.map((p) => {
            const isSelected = selectedIds.includes(p.id);
            return (
            <article
              key={p.id}
              className={`group flex flex-col overflow-hidden rounded-2xl border bg-[var(--admin-card)] shadow-2xs transition-shadow duration-200 hover:shadow-md ${
                isSelected
                  ? "border-[var(--admin-accent-strong)]/50 ring-2 ring-[var(--admin-accent)]/30"
                  : "border-[var(--admin-line)]"
              }`}
            >
              <div className="relative flex h-44 items-center justify-center bg-[var(--admin-bg)] p-4">
                {p.thumbnail ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={p.thumbnail}
                    alt={p.name}
                    loading="lazy"
                    decoding="async"
                    className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <Package className="h-12 w-12 text-[var(--admin-muted)] opacity-40" aria-hidden="true" />
                )}
                <div className="absolute start-3 top-3 flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)]/95 shadow-2xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleRow(p.id)}
                      aria-label={tr("Select {name}", { name: p.name })}
                      className="h-3.5 w-3.5 rounded border-[var(--admin-line)] accent-[var(--admin-accent-strong)] cursor-pointer"
                    />
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)]/95 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--admin-ink)] shadow-2xs">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${p.published ? "bg-[var(--admin-success)]" : "bg-[var(--admin-muted)]"}`}
                      aria-hidden="true"
                    />
                    {p.published ? tr("LIVE") : tr("DRAFT")}
                  </span>
                  {p.part_type && (
                    <span className="rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)]/95 px-2 py-1 text-[10px] font-semibold text-[var(--admin-ink)] shadow-2xs">
                      {tr(p.part_type)}
                    </span>
                  )}
                </div>
                <span
                  className={`admin-stock-pill absolute end-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold tabular-nums ${stockBadge(
                    p.current_stock
                  )}`}
                >
                  {p.current_stock} {tr("qty")}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
                  <span className="truncate">{p.brand || p.seller_name}</span>
                  <span className="truncate font-mono text-[var(--admin-ink)]">{p.oem_number || p.sku || `#${p.id}`}</span>
                </div>
                <Link
                  href={`/admin/products/${p.id}`}
                  className="mt-1.5 line-clamp-2 text-sm font-bold leading-snug text-[var(--admin-ink)] transition-colors hover:text-[var(--admin-accent-strong)]"
                >
                  {p.name}
                </Link>
                <div className="mt-1 text-[11px] text-[var(--admin-muted)]">{p.category || tr("Uncategorized")}</div>

                <div className="mt-auto flex items-baseline justify-between gap-2 pt-3">
                  <div className="text-base font-bold tabular-nums text-[var(--admin-ink)]">{p.unit_price_formatted}</div>
                  <div className="text-[11px] font-medium tabular-nums text-[var(--admin-muted)]">{p.num_of_sale} {tr("sold")}</div>
                </div>

                <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--admin-line)] pt-3">
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--admin-dark)] px-3 text-xs font-semibold text-[var(--admin-dark-ink)] transition-opacity hover:opacity-90"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {tr("View")}
                  </Link>
                  <Link
                    href={`/admin/products/${p.id}/edit`}
                    title={tr("Edit Product")}
                    aria-label={tr("Edit Product")}
                    className={ROW_ACTION_CLASS}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    disabled={duplicateMutation.isPending}
                    title={tr("Duplicate / Copy Product")}
                    aria-label={tr("Duplicate / Copy Product")}
                    onClick={() => void handleDuplicate(p)}
                    className={ROW_ACTION_CLASS}
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title={tr("Toggle Publish")}
                    aria-label={tr("Toggle Publish")}
                    aria-pressed={p.published}
                    onClick={() => void handleToggleFlag(p, "published", !p.published)}
                    className={p.published ? ROW_ACTION_SUCCESS_CLASS : ROW_ACTION_CLASS}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    title={tr("Delete Product")}
                    aria-label={tr("Delete Product")}
                    onClick={() => void confirmDelete(p)}
                    className={ROW_ACTION_DANGER_CLASS}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
            );
          })}
        </div>
      ) : viewMode === "kanban" ? (
        /* KANBAN WORKFLOW VIEW */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {kanbanColumns.map((col) => (
            <div
              key={col.key}
              className={`flex flex-col rounded-2xl border border-[var(--admin-line)] border-t-4 ${col.accent} bg-[var(--admin-bg)] p-3`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{col.title}</h3>
                <span className="rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[var(--admin-ink)] shadow-2xs">
                  {col.items.length}
                </span>
              </div>
              <div className="space-y-2.5 max-h-[680px] overflow-y-auto pe-0.5">
                {col.items.map((p) => (
                  <article key={p.id} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <Link
                        href={`/admin/products/${p.id}`}
                        aria-label={tr("View Product Details")}
                        className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)]"
                      >
                        {p.thumbnail ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={p.thumbnail} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain p-1" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--admin-muted)]">
                            <Package className="h-4 w-4 opacity-60" aria-hidden="true" />
                          </div>
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/admin/products/${p.id}`}
                          className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--admin-ink)] transition-colors hover:text-[var(--admin-accent-strong)]"
                        >
                          {p.name}
                        </Link>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold tabular-nums text-[var(--admin-ink)]">{p.unit_price_formatted}</span>
                          <span className="font-mono text-[10px] text-[var(--admin-muted)]">{p.current_stock} {tr("qty")}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--admin-line)] pt-2.5">
                      <div className="flex items-center gap-1.5">
                        {!p.approved && (
                          <button
                            type="button"
                            onClick={() => void handleApproveAndPublish(p)}
                            className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-600 cursor-pointer"
                          >
                            {tr("Approve & Live")}</button>
                        )}
                        {p.approved && !p.published && (
                          <button
                            type="button"
                            onClick={() => void handleToggleFlag(p, "published", true)}
                            className="rounded-lg bg-[var(--admin-accent)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--admin-accent-ink)] transition-opacity hover:opacity-90 cursor-pointer"
                          >
                            {tr("Publish")}</button>
                        )}
                        {p.published && (
                          <button
                            type="button"
                            onClick={() => void handleToggleFlag(p, "published", false)}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                          >
                            {tr("Unpublish")}</button>
                        )}
                      </div>
                      <Link
                        href={`/admin/products/${p.id}/edit`}
                        className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-accent-soft)]"
                      >
                        {tr("Edit →")}</Link>
                    </div>
                  </article>
                ))}
                {col.items.length === 0 && (
                  <div className="rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)]/50 py-8 text-center text-[11px] text-[var(--admin-muted)]">
                    {tr("No items in stage")}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* COMPACT AUDIT VIEW */
        <div className="admin-products-table overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xs">
          <table className="w-full min-w-[780px] text-start text-[11px]">
            <thead className="border-b border-[var(--admin-line)] text-[10px] font-bold uppercase tracking-wide text-[var(--admin-muted)]">
              <tr>
                <th scope="col" className="px-3 py-2.5 text-start">ID</th>
                <th scope="col" className="px-3 py-2.5 text-start">{tr("Product Name")}</th>
                <th scope="col" className="px-3 py-2.5 text-start">SKU</th>
                <th scope="col" className="px-3 py-2.5 text-start">{tr("Brand")}</th>
                <th scope="col" className="px-3 py-2.5 text-end">{tr("Price")}</th>
                <th scope="col" className="px-3 py-2.5 text-end">{tr("Stock")}</th>
                <th scope="col" className="px-3 py-2.5 text-center">{tr("Live")}</th>
                <th scope="col" className="px-3 py-2.5 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {items.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-[var(--admin-bg)]/60">
                  <td className="px-3 py-2.5 font-mono text-[var(--admin-muted)]">#{p.id}</td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="line-clamp-1 max-w-[300px] font-semibold text-[var(--admin-ink)] transition-colors hover:text-[var(--admin-accent-strong)]"
                    >
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[var(--admin-muted)]">{p.sku || p.oem_number || "—"}</td>
                  <td className="px-3 py-2.5 text-[var(--admin-ink)]">{p.brand || "—"}</td>
                  <td className="px-3 py-2.5 text-end font-bold tabular-nums text-[var(--admin-ink)]">{p.unit_price_formatted}</td>
                  <td className="px-3 py-2.5 text-end">
                    <span className={`admin-stock-pill inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${stockBadge(p.current_stock)}`}>
                      {p.current_stock}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        p.published
                          ? "admin-stock-pill admin-stock-good"
                          : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${p.published ? "bg-current" : "bg-[var(--admin-muted)]"}`} aria-hidden="true" />
                      {p.published ? tr("Live") : tr("Draft")}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    <div className="inline-flex items-center justify-end gap-3 whitespace-nowrap">
                      <Link href={`/admin/products/${p.id}`} className="font-semibold text-[var(--admin-ink)] transition-colors hover:text-[var(--admin-accent-strong)]">
                        {tr("View")}
                      </Link>
                      <Link href={`/admin/products/${p.id}/edit`} className="font-semibold text-[var(--admin-ink)] transition-colors hover:text-[var(--admin-accent-strong)]">
                        {tr("Edit")}
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(p)}
                        className="font-semibold text-[var(--admin-ink)] transition-colors hover:text-[var(--admin-accent-strong)] cursor-pointer"
                      >
                        {tr("Copy")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      </div>

      {/* Pagination & Per-Page Footer */}
      {meta && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-3 text-[var(--admin-muted)]">
            <span className="tabular-nums">
              {tr("Showing {from}–{to} of {total} products", { from: pageFrom, to: pageTo, total: meta.total })}
            </span>
            <select
              aria-label={tr("Products per page")}
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 text-xs font-semibold text-[var(--admin-ink)] cursor-pointer"
            >
              <option value={15}>{tr("15 / page")}</option>
              <option value={24}>{tr("24 / page")}</option>
              <option value={50}>{tr("50 / page")}</option>
            </select>
          </div>

          {meta.last_page > 1 && (
            <nav aria-label={tr("Pagination")} className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-accent-soft)] disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {tr("Prev")}
              </button>
              {pageNumbers.map((num) => (
                <button
                  key={num}
                  type="button"
                  aria-current={num === meta.current_page ? "page" : undefined}
                  onClick={() => setPage(num)}
                  className={`h-9 min-w-9 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    num === meta.current_page
                      ? "border border-transparent bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                      : "border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)]"
                  }`}
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] transition-colors hover:bg-[var(--admin-accent-soft)] disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
              >
                {tr("Next")}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      )}

      {/* Sticky Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div
          role="region"
          aria-label={tr("Bulk actions")}
          className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[var(--admin-dark)] px-4 py-2.5 text-xs text-[var(--admin-dark-ink)] shadow-2xl"
        >
          <span className="rounded-full bg-[var(--admin-accent)] px-2.5 py-1 font-bold tabular-nums text-[var(--admin-accent-ink)]">
            {tr("{count} selected", { count: selectedIds.length })}
          </span>
          <div className="h-4 w-px bg-white/15" aria-hidden="true" />
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("publish")}
            className="inline-flex h-8 items-center rounded-lg bg-emerald-600 px-3 font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
          >
            {tr("Publish")}</button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("unpublish")}
            className="inline-flex h-8 items-center rounded-lg bg-white/10 px-3 font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-50 cursor-pointer"
          >
            {tr("Unpublish")}</button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("feature")}
            className="inline-flex h-8 items-center rounded-lg bg-white/10 px-3 font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-50 cursor-pointer"
          >
            {tr("Feature")}</button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("delete")}
            className="inline-flex h-8 items-center rounded-lg bg-red-600 px-3 font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50 cursor-pointer"
          >
            {tr("Delete")}</button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="ms-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            title={tr("Clear selection")}
            aria-label={tr("Clear selection")}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
