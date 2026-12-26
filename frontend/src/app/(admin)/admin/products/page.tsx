"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  Clipboard,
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
import { toast } from "react-toastify";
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
      className={`relative inline-flex items-center ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      }`}
      title={label}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="peer sr-only"
      />
      <div className="h-5 w-10 rounded-full bg-slate-200 transition peer-checked:bg-emerald-500 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-xs after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

type QuickTab = "all" | "published" | "draft" | "pending" | "low_stock";

export default function AdminProductsPage() {
  const { isArabic } = useApp();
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
    onSuccess: () => {
      toast.success(isArabic ? "تم تحديث حالة المنتج" : "Product updated");
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Failed to update product")),
  });

  const duplicateMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/products/${id}/duplicate`),
    onSuccess: () => {
      toast.success(isArabic ? "تم نسخ المنتج بنجاح" : "Product duplicated successfully");
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Failed to duplicate product")),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/products/${id}`),
    onSuccess: () => {
      toast.success(isArabic ? "تم حذف المنتج" : "Product deleted");
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Failed to delete product")),
  });

  const bulkMutation = useMutation({
    mutationFn: async ({ action, ids }: { action: string; ids: number[] }) =>
      apiClient.post("/admin/products/bulk-action", { action, ids }),
    onSuccess: (_, vars) => {
      toast.success(
        isArabic
          ? `تم تنفيذ الإجراء على ${vars.ids.length} منتج`
          : `Bulk action applied to ${vars.ids.length} product(s)`
      );
      setSelectedIds([]);
      setBulkAction("");
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Bulk action failed")),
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
    toast.info(`Copied ${code}`, { autoClose: 1500 });
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1500);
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

  const executeBulkAction = (action: string) => {
    if (!action) return;
    if (selectedIds.length === 0) {
      toast.warning(isArabic ? "يرجى تحديد منتج واحد على الأقل" : "Please select at least one product first.");
      setBulkAction("");
      return;
    }
    if (
      action === "delete" &&
      !window.confirm(
        isArabic
          ? `هل أنت متأكد من حذف ${selectedIds.length} منتج؟`
          : `Delete ${selectedIds.length} selected product(s)? This cannot be undone.`
      )
    ) {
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
        title: isArabic ? "منشور ومعتمد" : "Live & Published",
        accent: "border-t-emerald-500",
        items: items.filter((p) => p.published && p.approved && p.current_stock > 5),
      },
      {
        key: "pending",
        title: isArabic ? "بانتظار الموافقة" : "Pending Approval",
        accent: "border-t-amber-500",
        items: items.filter((p) => !p.approved),
      },
      {
        key: "draft",
        title: isArabic ? "مسودة / غير منشور" : "Draft / Unpublished",
        accent: "border-t-slate-400",
        items: items.filter((p) => !p.published && p.approved),
      },
      {
        key: "low",
        title: isArabic ? "مخزون منخفض / نافد" : "Low / Out of Stock",
        accent: "border-t-[var(--sg-red)]",
        items: items.filter((p) => p.current_stock <= 5 && p.published && p.approved),
      },
    ],
    [items, isArabic]
  );

  const stockBadge = (qty: number) => {
    if (qty <= 0) return "bg-red-50 text-red-700 border-red-200";
    if (qty <= 5) return "bg-amber-50 text-amber-700 border-amber-200";
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  };

  const confirmDelete = (p: AdminProductRow) => {
    if (window.confirm(isArabic ? `حذف المنتج "${p.name}"؟` : `Delete "${p.name}"?`)) {
      deleteMutation.mutate(p.id);
    }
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

  if (isError) {
    return (
      <AdminQueryError
        title={isArabic ? "تعذر تحميل المنتجات" : "Could not load products"}
        message={getApiErrorMessage(error, isArabic ? "أعد المحاولة لتحميل المنتجات." : "The product list did not load. Retry to fetch the current catalog.")}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-16">
      <AdminPageHeader
        title={isArabic ? "جميع المنتجات" : "All products"}
        subtitle={
          isArabic
            ? "إدارة المنتجات والنسخ والإجراءات الجماعية بأربعة أوضاع عرض"
            : "Manage catalog products with bulk actions, quick toggles, duplication, and multi-view modes"
        }
        badge={`${stats.total} ${isArabic ? "قطعة" : "parts"}`}
        actions={
          <>
            <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
            <Link
              href="/admin/products/create"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-xs transition hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              {isArabic ? "إضافة منتج جديد" : "Add New Product"}
            </Link>
          </>
        }
      />

      <StatStrip
        animate
        items={[
          { label: isArabic ? "إجمالي الكتالوج" : "Total Catalog", value: stats.total, hint: isArabic ? "جميع القطع المسجلة" : "All registered SKUs" },
          { label: isArabic ? "منشور (الصفحة)" : "Published (Page)", value: stats.publishedCount, tone: "success", hint: isArabic ? "ظاهر في المتجر" : "Live on storefront" },
          { label: isArabic ? "بانتظار الموافقة" : "Pending Approval", value: stats.pendingCount, tone: stats.pendingCount > 0 ? "warning" : "default", hint: isArabic ? "يتطلب مراجعة الإدارة" : "Requires admin review" },
          { label: isArabic ? "مخزون منخفض" : "Low / Out Stock", value: stats.lowStockCount, tone: stats.lowStockCount > 0 ? "danger" : "default", hint: isArabic ? "5 قطع أو أقل" : "5 units or fewer" },
        ]}
      />

      {/* Quick Filter Pills + Toolbar */}
      <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        {/* Top Row: Quick Status Tabs + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3">
          <AdminSegmentedFilter
            value={quickTab}
            onOptionHover={prefetchQuickTab}
            onChange={(next) => {
              setQuickTab(next as QuickTab);
              setPage(1);
            }}
            options={[
              { id: "all", label: isArabic ? "الكل" : "All Products" },
              { id: "published", label: isArabic ? "منشور" : "Published" },
              { id: "draft", label: isArabic ? "مسودة" : "Unpublished" },
              { id: "pending", label: isArabic ? "بانتظار الموافقة" : "Pending Approval" },
              { id: "low_stock", label: isArabic ? "مخزون منخفض" : "Low / Out Stock" },
            ]}
          />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-[11px] font-bold text-[var(--sg-red)] transition hover:bg-red-100 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Filters
            </button>
          )}
        </div>

        {/* Bottom Row: Bulk Action, Category, Sellers, Sort, Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Bulk Action */}
            <select
              value={bulkAction}
              disabled={bulkMutation.isPending}
              onChange={(e) => {
                setBulkAction(e.target.value);
                executeBulkAction(e.target.value);
              }}
              className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold text-slate-700 focus:border-[var(--sg-red)] focus:outline-none cursor-pointer"
            >
              <option value="">
                {selectedIds.length > 0 ? `Bulk Action (${selectedIds.length})` : "Bulk Action"}
              </option>
              <option value="publish">Publish Selection</option>
              <option value="unpublish">Unpublish Selection</option>
              <option value="feature">Mark as Featured</option>
              <option value="unfeature">Remove Featured</option>
              <option value="todays_deal">Add to Today&apos;s Deal</option>
              <option value="approve">Approve Selection</option>
              <option value="delete">Delete Selection</option>
            </select>

            {/* Category Filter */}
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="h-9 max-w-[180px] rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold text-slate-700 focus:border-[var(--sg-red)] focus:outline-none cursor-pointer"
            >
              <option value="">{isArabic ? "كل الأقسام" : "All Categories"}</option>
              {flatCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            {/* All Sellers */}
            <select
              value={sellerUserId}
              onChange={(e) => {
                setSellerUserId(e.target.value);
                setPage(1);
              }}
              className="h-9 max-w-[160px] rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold text-slate-700 focus:border-[var(--sg-red)] focus:outline-none cursor-pointer"
            >
              <option value="">{isArabic ? "جميع الموردين" : "All Sellers"}</option>
              {(sellersRes || []).map((s) => (
                <option key={s.id} value={s.user_id || s.id}>
                  {s.shop_name || s.name || `Seller #${s.id}`}
                </option>
              ))}
            </select>

            {/* Sort By */}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold text-slate-700 focus:border-[var(--sg-red)] focus:outline-none cursor-pointer"
            >
              <option value="">{isArabic ? "ترتيب حسب" : "Sort by"}</option>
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
            className="relative min-w-[220px] flex-1 sm:max-w-[260px]"
          >
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (e.target.value === "") {
                  setSearch("");
                  setPage(1);
                }
              }}
              placeholder={isArabic ? "اكتب واضغط Enter..." : "Search name, SKU & Enter"}
              className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-7 text-xs font-medium text-[var(--sg-ink)] focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setSearch("");
                  setPage(1);
                }}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Loading Skeleton */}
      <div className={`transition-opacity duration-150 ${isFetching && !isLoading ? "opacity-60" : ""}`}>
      {isLoading ? (
        <div className="space-y-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--sg-border)] bg-white py-16 text-center">
          <Package className="mx-auto h-10 w-10 text-[var(--sg-muted)] opacity-50" />
          <p className="mt-2 text-sm font-bold text-[var(--sg-black)]">
            {isArabic ? "لا توجد منتجات مطابقة" : "No products match your filters"}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
            >
              Clear all filters
            </button>
          )}
        </div>
      ) : viewMode === "list" ? (
        /* LIST VIEW */
        <div className="overflow-x-auto rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xs">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-slate-50/80 text-[11px] font-bold text-slate-600">
              <tr>
                <th className="w-10 px-4 py-3.5 text-center">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all products"
                    className="h-4 w-4 rounded border-slate-300 accent-[var(--sg-red)] cursor-pointer"
                  />
                </th>
                <th className="px-3 py-3.5 text-start">{isArabic ? "الاسم" : "Name"}</th>
                <th className="px-3 py-3.5 text-start">{isArabic ? "أضيف بواسطة" : "Added By"}</th>
                <th className="px-3 py-3.5 text-start">{isArabic ? "معلومات" : "Info"}</th>
                <th className="px-3 py-3.5 text-start">{isArabic ? "إجمالي المخزون" : "Total Stock"}</th>
                <th className="px-3 py-3.5 text-center">{isArabic ? "صفقة اليوم" : "Todays Deal"}</th>
                <th className="px-3 py-3.5 text-center">{isArabic ? "منشور" : "Published"}</th>
                <th className="px-3 py-3.5 text-center">{isArabic ? "مميز" : "Featured"}</th>
                <th className="px-4 py-3.5 text-end">{isArabic ? "خيارات" : "Options"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {items.map((p) => {
                const isSelected = selectedIds.includes(p.id);
                const isLow = p.current_stock <= Math.max(5, p.low_stock_quantity ?? 1);
                const code = p.oem_number || p.sku;
                return (
                  <tr
                    key={p.id}
                    className={`transition ${
                      isSelected ? "bg-red-50/40" : "hover:bg-slate-50/70"
                    }`}
                  >
                    <td className="px-4 py-3.5 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(p.id)}
                        aria-label={`Select ${p.name}`}
                        className="h-4 w-4 rounded border-slate-300 accent-[var(--sg-red)] cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/admin/products/${p.id}`}
                          className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[var(--sg-border)] bg-slate-50"
                        >
                          {p.thumbnail ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={p.thumbnail} alt={p.name} className="h-full w-full object-contain p-0.5" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-300">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                        </Link>
                        <div className="min-w-0 max-w-[290px]">
                          <Link
                            href={`/admin/products/${p.id}`}
                            className="line-clamp-2 text-xs font-bold leading-snug text-slate-900 hover:text-[var(--sg-red)]"
                          >
                            {p.name}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {code && (
                              <button
                                type="button"
                                onClick={() => copyCode(code)}
                                title="Click to copy SKU"
                                className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                              >
                                {copiedCode === code ? (
                                  <Check className="h-2.5 w-2.5 text-emerald-600" />
                                ) : (
                                  <Clipboard className="h-2.5 w-2.5 opacity-60" />
                                )}
                                {code}
                              </button>
                            )}
                            {p.category && (
                              <span className="max-w-[130px] truncate rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                                {p.category}
                              </span>
                            )}
                            {p.brand && (
                              <span className="max-w-[100px] truncate text-[10px] font-semibold text-slate-400">
                                • {p.brand}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-semibold text-slate-700">{p.seller_name}</div>
                      {!p.approved && (
                        <span className="mt-0.5 inline-block rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="space-y-0.5 text-[11px] leading-relaxed text-slate-600">
                        <div>
                          <span className="font-bold text-slate-800">Num of Sale:</span>{" "}
                          <span className="tabular-nums">{p.num_of_sale}</span> Times
                        </div>
                        <div>
                          <span className="font-bold text-slate-800">Base Price:</span>{" "}
                          <span className="font-semibold tabular-nums text-slate-900">{p.unit_price_formatted}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-slate-800">Rating:</span>
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          <span className="font-semibold tabular-nums text-slate-700">
                            {typeof p.rating === "number" ? p.rating.toFixed(1) : "0.0"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${stockBadge(
                            p.current_stock
                          )}`}
                        >
                          {p.current_stock}
                        </span>
                        {p.current_stock <= 0 ? (
                          <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                            Out
                          </span>
                        ) : isLow ? (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                            Low
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <RowSwitch
                        checked={p.todays_deal}
                        disabled={flagMutation.isPending}
                        onChange={() => flagMutation.mutate({ id: p.id, patch: { todays_deal: !p.todays_deal } })}
                        label="Toggle Today's Deal"
                      />
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <RowSwitch
                        checked={p.published}
                        disabled={flagMutation.isPending}
                        onChange={() => flagMutation.mutate({ id: p.id, patch: { published: !p.published } })}
                        label="Toggle Published"
                      />
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <RowSwitch
                        checked={p.featured}
                        disabled={flagMutation.isPending}
                        onChange={() => flagMutation.mutate({ id: p.id, patch: { featured: !p.featured } })}
                        label="Toggle Featured"
                      />
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/admin/products/${p.id}`}
                          title="View Product Details"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-600 hover:text-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/admin/products/${p.id}/edit`}
                          title="Edit Product"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-sky-50 text-sky-600 transition hover:bg-sky-600 hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          disabled={duplicateMutation.isPending}
                          onClick={() => duplicateMutation.mutate(p.id)}
                          title="Duplicate / Copy Product"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-amber-600 transition hover:bg-amber-500 hover:text-white disabled:opacity-50 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => confirmDelete(p)}
                          title="Delete Product"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-red-50 text-red-600 transition hover:bg-red-600 hover:text-white disabled:opacity-50 cursor-pointer"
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
      ) : viewMode === "card" ? (
        /* CARD GRID VIEW */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((p) => (
            <div
              key={p.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="relative flex h-44 items-center justify-center bg-[var(--sg-surface)] p-4">
                {p.thumbnail ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={p.thumbnail} alt={p.name} className="max-h-full max-w-full object-contain transition group-hover:scale-105" />
                ) : (
                  <Package className="h-12 w-12 text-[var(--sg-muted)] opacity-30" />
                )}
                <div className="absolute start-3 top-3 flex flex-wrap gap-1">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${p.published ? "bg-emerald-600 text-white" : "bg-slate-700 text-white"}`}>
                    {p.published ? "LIVE" : "DRAFT"}
                  </span>
                  {p.part_type && (
                    <span className="rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-extrabold text-[var(--sg-black)] shadow-2xs">
                      {p.part_type}
                    </span>
                  )}
                </div>
                <span className={`absolute end-3 top-3 rounded-full border px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${stockBadge(p.current_stock)}`}>
                  {p.current_stock} qty
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--sg-muted)]">
                  <span className="truncate">{p.brand || p.seller_name}</span>
                  <span className="font-mono text-[var(--sg-ink)]">{p.oem_number || p.sku || `#${p.id}`}</span>
                </div>
                <Link
                  href={`/admin/products/${p.id}`}
                  className="mt-1.5 line-clamp-2 text-sm font-black text-[var(--sg-black)] hover:text-[var(--sg-red)]"
                >
                  {p.name}
                </Link>
                <div className="mt-1 text-[11px] text-[var(--sg-muted)]">{p.category || "Uncategorized"}</div>

                <div className="mt-auto flex items-baseline justify-between pt-3">
                  <div className="text-base font-black tabular-nums text-[var(--sg-red)]">{p.unit_price_formatted}</div>
                  <div className="text-[11px] font-semibold tabular-nums text-[var(--sg-muted)]">{p.num_of_sale} sold</div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-[var(--sg-border)] pt-3">
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-[#111111] text-[11px] font-extrabold text-white hover:opacity-90"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {isArabic ? "عرض" : "View"}
                  </Link>
                  <Link
                    href={`/admin/products/${p.id}/edit`}
                    title="Edit"
                    className="inline-flex h-8 items-center justify-center rounded-xl border border-[var(--sg-border)] px-2.5 text-[11px] font-bold text-sky-600 hover:border-sky-600"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    title="Copy Product"
                    onClick={() => duplicateMutation.mutate(p.id)}
                    className="inline-flex h-8 items-center justify-center rounded-xl border border-[var(--sg-border)] px-2.5 text-[11px] font-bold text-amber-600 hover:border-amber-500 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Toggle Publish"
                    onClick={() => flagMutation.mutate({ id: p.id, patch: { published: !p.published } })}
                    className="inline-flex h-8 items-center justify-center rounded-xl border border-[var(--sg-border)] px-2.5 text-[11px] font-bold text-emerald-700 hover:border-emerald-600 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    onClick={() => confirmDelete(p)}
                    className="inline-flex h-8 items-center justify-center rounded-xl border border-[var(--sg-border)] px-2.5 text-[11px] font-bold text-red-600 hover:border-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : viewMode === "kanban" ? (
        /* KANBAN WORKFLOW VIEW */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {kanbanColumns.map((col) => (
            <div
              key={col.key}
              className={`flex flex-col rounded-2xl border border-[var(--sg-border)] border-t-4 ${col.accent} bg-[#F9FAFB] p-3`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--sg-black)]">{col.title}</h3>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[var(--sg-ink)] shadow-2xs">
                  {col.items.length}
                </span>
              </div>
              <div className="space-y-2.5 max-h-[680px] overflow-y-auto pe-0.5">
                {col.items.map((p) => (
                  <div key={p.id} className="rounded-xl border border-[var(--sg-border)] bg-white p-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--sg-border)] bg-[var(--sg-surface)]">
                        {p.thumbnail ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={p.thumbnail} alt={p.name} className="h-full w-full object-contain p-0.5" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--sg-muted)]">
                            <Package className="h-4 w-4 opacity-40" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/admin/products/${p.id}`}
                          className="line-clamp-2 text-xs font-extrabold text-[var(--sg-black)] hover:text-[var(--sg-red)]"
                        >
                          {p.name}
                        </Link>
                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <span className="font-black tabular-nums text-[var(--sg-red)]">{p.unit_price_formatted}</span>
                          <span className="font-mono text-[10px] text-[var(--sg-muted)]">{p.current_stock} qty</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 border-t border-[var(--sg-border)] pt-2">
                      <div className="flex items-center gap-1">
                        {!p.approved && (
                          <button
                            type="button"
                            onClick={() => flagMutation.mutate({ id: p.id, patch: { approved: true, published: true } })}
                            className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-extrabold text-white cursor-pointer"
                          >
                            Approve &amp; Live
                          </button>
                        )}
                        {p.approved && !p.published && (
                          <button
                            type="button"
                            onClick={() => flagMutation.mutate({ id: p.id, patch: { published: true } })}
                            className="rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-extrabold text-white cursor-pointer"
                          >
                            Publish
                          </button>
                        )}
                        {p.published && (
                          <button
                            type="button"
                            onClick={() => flagMutation.mutate({ id: p.id, patch: { published: false } })}
                            className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          >
                            Unpublish
                          </button>
                        )}
                      </div>
                      <Link
                        href={`/admin/products/${p.id}/edit`}
                        className="text-[10px] font-extrabold text-[var(--sg-red)] hover:underline"
                      >
                        Edit →
                      </Link>
                    </div>
                  </div>
                ))}
                {col.items.length === 0 && (
                  <div className="rounded-xl border border-dashed border-[var(--sg-border)] py-8 text-center text-[11px] text-[var(--sg-muted)]">
                    {isArabic ? "لا توجد قطع" : "No items in stage"}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* COMPACT AUDIT VIEW */
        <div className="overflow-x-auto rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xs">
          <table className="w-full text-start text-[11px]">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2 text-start">ID</th>
                <th className="px-3 py-2 text-start">Product Name</th>
                <th className="px-3 py-2 text-start">SKU</th>
                <th className="px-3 py-2 text-start">Brand</th>
                <th className="px-3 py-2 text-end">Price</th>
                <th className="px-3 py-2 text-end">Stock</th>
                <th className="px-3 py-2 text-center">Live</th>
                <th className="px-3 py-2 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {items.map((p) => (
                <tr key={p.id} className="hover:bg-[var(--sg-surface)]/70">
                  <td className="px-3 py-1.5 font-mono text-[var(--sg-muted)]">#{p.id}</td>
                  <td className="px-3 py-1.5 font-bold text-[var(--sg-black)]">
                    <Link href={`/admin/products/${p.id}`} className="hover:text-[var(--sg-red)]">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-3 py-1.5 font-mono text-[var(--sg-muted)]">{p.sku || p.oem_number || "—"}</td>
                  <td className="px-3 py-1.5 text-[var(--sg-ink)]">{p.brand || "—"}</td>
                  <td className="px-3 py-1.5 text-end font-black tabular-nums">{p.unit_price_formatted}</td>
                  <td className="px-3 py-1.5 text-end font-bold tabular-nums">{p.current_stock}</td>
                  <td className="px-3 py-1.5 text-center">
                    <span className={`inline-block h-2 w-2 rounded-full ${p.published ? "bg-emerald-500" : "bg-slate-300"}`} />
                  </td>
                  <td className="px-3 py-1.5 text-end">
                    <Link href={`/admin/products/${p.id}`} className="font-bold text-[var(--sg-ink)] hover:text-[var(--sg-red)] me-2">
                      View
                    </Link>
                    <Link href={`/admin/products/${p.id}/edit`} className="font-bold text-blue-600 hover:underline me-2">
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => duplicateMutation.mutate(p.id)}
                      className="font-bold text-amber-600 hover:underline cursor-pointer"
                    >
                      Copy
                    </button>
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--sg-border)] bg-white px-4 py-3 text-xs">
          <div className="flex items-center gap-3 text-[var(--sg-muted)]">
            <span className="tabular-nums">
              Showing page <strong className="text-slate-800">{meta.current_page}</strong> of{" "}
              <strong className="text-slate-800">{meta.last_page}</strong> ({meta.total} products)
            </span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-[var(--sg-border)] bg-slate-50 px-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <option value={15}>15 / page</option>
              <option value={24}>24 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>

          {meta.last_page > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 rounded-lg border border-[var(--sg-border)] px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              {pageNumbers.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  className={`h-8 min-w-8 rounded-lg px-2.5 font-bold transition cursor-pointer ${
                    num === meta.current_page
                      ? "bg-slate-900 text-white"
                      : "border border-[var(--sg-border)] text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 rounded-lg border border-[var(--sg-border)] px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sticky Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#111318] px-4 py-2.5 text-xs text-white shadow-2xl">
          <span className="rounded-full bg-[var(--sg-red)] px-2.5 py-0.5 font-extrabold tabular-nums">
            {selectedIds.length} selected
          </span>
          <div className="h-4 w-px bg-white/15" />
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("publish")}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
          >
            Publish
          </button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("unpublish")}
            className="rounded-lg bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20 disabled:opacity-50 cursor-pointer"
          >
            Unpublish
          </button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("feature")}
            className="rounded-lg bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20 disabled:opacity-50 cursor-pointer"
          >
            Feature
          </button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => executeBulkAction("delete")}
            className="rounded-lg bg-red-600 px-3 py-1.5 font-bold hover:bg-red-500 disabled:opacity-50 cursor-pointer"
          >
            Delete
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="ms-1 rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
            title="Clear selection"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
