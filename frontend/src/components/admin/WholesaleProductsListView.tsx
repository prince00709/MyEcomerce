"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Layers,
  LayoutGrid,
  List,
  Package,
  Plus,
  Search,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { flattenCategoryTree, type ProductMetaResponse } from "@/components/forms/product-editor/types";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { tr } from "@/lib/i18n";
import { localizePair } from "@/lib/i18n";

export type WholesaleScope = "all" | "in_house" | "seller";

interface WholesaleProductRow {
  id: number;
  name: string;
  slug: string;
  thumbnail: string | null;
  added_by: string;
  user_id: number;
  seller_name: string;
  category: string | null;
  brand: string | null;
  sku: string | null;
  unit_price: number;
  unit_price_formatted: string;
  current_stock: number;
  low_stock_quantity: number;
  published: boolean;
  approved: boolean;
  featured: boolean;
  todays_deal: boolean;
  wholesale_product: boolean;
  wholesale_tiers_count: number;
  min_wholesale_price: number | null;
  min_qty: number;
  unit: string;
  num_of_sale: number;
  rating: number;
}

interface PaginatedProducts {
  data: WholesaleProductRow[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

interface SellerOption {
  id: number;
  user_id?: number;
  name: string;
  shop_name?: string;
}

const SCOPE_CONFIG: Record<
  WholesaleScope,
  {
    titleEn: string;
    titleAr: string;
    subtitleEn: string;
    subtitleAr: string;
    addedBy?: "admin" | "seller";
  }
> = {
  all: {
    get titleEn() { return tr("All Wholesale Products"); },
    titleAr: "كل منتجات الجملة",
    get subtitleEn() { return tr("Manage all in-house and seller B2B wholesale products, tiered pricing, and stock"); },
    subtitleAr: "إدارة جميع منتجات الجملة للمتجر والموردين والأسعار المتدرجة والمخزون",
  },
  in_house: {
    get titleEn() { return tr("In House Wholesale Products"); },
    titleAr: "منتجات جملة المتجر",
    get subtitleEn() { return tr("Wholesale B2B catalog managed directly by admin"); },
    subtitleAr: "كتالوج الجملة المُدار مباشرة من إدارة إيكوميرس نكست",
    addedBy: "admin",
  },
  seller: {
    get titleEn() { return tr("Seller Wholesale Products"); },
    titleAr: "منتجات جملة الموردين",
    get subtitleEn() { return tr("Review, approve, and manage wholesale products listed by verified B2B sellers"); },
    subtitleAr: "مراجعة واعتماد وإدارة منتجات الجملة المدرجة من الموردين المعتمدين",
    addedBy: "seller",
  },
};

function MiniSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition cursor-pointer disabled:opacity-50 ${
        checked ? "bg-emerald-500" : "bg-slate-200"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-2xs transition ${
          checked ? "translate-x-4" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export function WholesaleProductsListView({ scope }: { scope: WholesaleScope }) {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const cfg = SCOPE_CONFIG[scope];

  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [search, setSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState<
    "all" | "published" | "unpublished" | "pending" | "low_stock"
  >("all");
  const [categoryId, setCategoryId] = useState("");
  const [sellerUserId, setSellerUserId] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const queryParams = useMemo(() => {
    const params: Record<string, string | number> = {
      wholesale: 1,
      page,
      per_page: 20,
    };
    if (cfg.addedBy) params.added_by = cfg.addedBy;
    if (search.trim()) params.search = search.trim();
    if (categoryId) params.category_id = categoryId;
    if (sellerUserId && scope !== "in_house") params.user_id = sellerUserId;
    if (sortBy) params.sort_by = sortBy;
    if (quickFilter === "published") params.published = 1;
    if (quickFilter === "unpublished") params.published = 0;
    if (quickFilter === "pending") params.approved = 0;
    if (quickFilter === "low_stock") params.stock_status = "low";
    return params;
  }, [cfg.addedBy, search, categoryId, sellerUserId, scope, sortBy, quickFilter, page]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["admin-wholesale-products", scope, queryParams],
    queryFn: async () =>
      (await apiClient.get<PaginatedProducts>("/admin/products", { params: queryParams })).data,
    placeholderData: (prev) => prev,
  });

  const { data: meta } = useQuery({
    queryKey: ["admin-product-meta"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<ProductMetaResponse>>("/admin/products/meta")).data.data,
    staleTime: 120_000,
  });

  const { data: sellers } = useQuery({
    queryKey: ["admin-sellers-filter"],
    enabled: scope !== "in_house",
    queryFn: async () => {
      const res = await apiClient.get<{ data: SellerOption[] }>("/admin/sellers", {
        params: { per_page: 100 },
      });
      return res.data.data || [];
    },
    staleTime: 120_000,
  });

  const flatCategories = useMemo(
    () => flattenCategoryTree(meta?.categories || []),
    [meta?.categories]
  );

  const items = data?.data || [];
  const pagination = data?.meta || { current_page: 1, last_page: 1, per_page: 20, total: 0 };

  const stats = useMemo(() => {
    const published = items.filter((p) => p.published).length;
    const pending = items.filter((p) => !p.approved).length;
    const lowStock = items.filter((p) => p.current_stock <= Math.max(5, p.low_stock_quantity)).length;
    return { published, pending, lowStock };
  }, [items]);

  const toggleMutation = useMutation({
    mutationFn: async ({
      id,
      field,
      value,
    }: {
      id: number;
      field: "published" | "approved" | "featured" | "todays_deal";
      value: boolean;
    }) => apiClient.put(`/admin/products/${id}/toggle`, { field, value }),
    onSuccess: (_, vars) => {
      const value = vars.value;
      const messages: Record<string, [string, string]> = {
        published: [tr("Wholesale product published"), tr("Wholesale product unpublished")],
        approved: [tr("Wholesale product approved"), tr("Wholesale product approval removed")],
        featured: [tr("Wholesale product marked as featured"), tr("Wholesale product removed from featured")],
        todays_deal: [tr("Added to Today's Deal"), tr("Removed from Today's Deal")],
      };
      const pair = messages[vars.field] || [tr("Product updated"), tr("Product updated")];
      void notifySuccess(value ? pair[0] : pair[1]);
      qc.invalidateQueries({ queryKey: ["admin-wholesale-products"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to update product"))),
  });

  const duplicateMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/products/${id}/duplicate`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-wholesale-products"] });
      void notifySuccess(tr("Wholesale product duplicated"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to duplicate product"))),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/products/${id}`),
    onSuccess: (_, id) => {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      qc.invalidateQueries({ queryKey: ["admin-wholesale-products"] });
      void notifySuccess(tr("Wholesale product deleted"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to delete product"))),
  });

  const bulkMutation = useMutation({
    mutationFn: async (action: "publish" | "unpublish" | "delete") => {
      if (action === "delete") {
        await Promise.all(selectedIds.map((id) => apiClient.delete(`/admin/products/${id}`)));
      } else {
        await Promise.all(
          selectedIds.map((id) =>
            apiClient.put(`/admin/products/${id}/toggle`, {
              field: "published",
              value: action === "publish",
            })
          )
        );
      }
    },
    onSuccess: (_, action) => {
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ["admin-wholesale-products"] });
      void notifySuccess(
        action === "delete"
          ? tr("Selected wholesale products deleted")
          : action === "publish"
          ? tr("Selected products published")
          : tr("Selected products unpublished")
      );
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Bulk action failed"))),
  });

  const handleToggle = async (
    p: WholesaleProductRow,
    field: "published" | "approved" | "featured" | "todays_deal",
    value: boolean
  ) => {
    const titles: Record<string, [string, string]> = {
      published: [tr("Publish this wholesale product?"), tr("Unpublish this wholesale product?")],
      approved: [tr("Approve this wholesale product?"), tr("Remove wholesale product approval?")],
      featured: [tr("Mark wholesale product as featured?"), tr("Remove wholesale product from featured?")],
      todays_deal: [tr("Add to Today's Deal?"), tr("Remove from Today's Deal?")],
    };
    const pair = titles[field] || [tr("Update product?"), tr("Update product?")];
    const ok = await confirmAction({
      title: value ? pair[0] : pair[1],
      text: p.name,
      confirmButtonText: tr("Confirm"),
      icon: "question",
    });
    if (ok) toggleMutation.mutate({ id: p.id, field, value });
  };

  const handleDuplicate = async (p: WholesaleProductRow) => {
    const ok = await confirmAction({
      title: tr("Duplicate this wholesale product?"),
      text: tr("A copy of \"{name}\" will be created.", { name: p.name }),
      confirmButtonText: tr("Duplicate"),
      icon: "question",
    });
    if (ok) duplicateMutation.mutate(p.id);
  };

  const handleDelete = async (p: WholesaleProductRow) => {
    const ok = await confirmAction({
      title: tr("Delete wholesale product?"),
      text: tr("Delete \"{name}\"? This cannot be undone.", { name: p.name }),
      confirmButtonText: tr("Delete Product"),
      icon: "warning",
      danger: true,
    });
    if (ok) deleteMutation.mutate(p.id);
  };

  const handleBulkAction = async (action: "publish" | "unpublish" | "delete") => {
    const ok = await confirmAction({
      title:
        action === "delete"
          ? tr("Delete selected wholesale products?")
          : action === "publish"
          ? tr("Publish selected wholesale products?")
          : tr("Unpublish selected wholesale products?"),
      text:
        action === "delete"
          ? tr("Delete {selectedIds} wholesale products?", { selectedIds: selectedIds.length })
          : tr("{selectedIds} selected wholesale product(s) will be updated.", {
              selectedIds: selectedIds.length,
            }),
      confirmButtonText:
        action === "delete" ? tr("Delete Products") : action === "publish" ? tr("Publish") : tr("Unpublish"),
      icon: "warning",
      danger: action === "delete",
    });
    if (ok) bulkMutation.mutate(action);
  };

  const allSelected = items.length > 0 && items.every((p) => selectedIds.includes(p.id));
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((p) => p.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-5 pb-20">
      <AdminPageHeader
        title={localizePair(cfg.titleEn, cfg.titleAr, (cfg as unknown as Record<string, unknown> | null | undefined)?.["titleBd"])}
        subtitle={localizePair(cfg.subtitleEn, cfg.subtitleAr, (cfg as unknown as Record<string, unknown> | null | undefined)?.["subtitleBd"])}
        badge={tr("B2B Wholesale")}
      />

      {/* Header + Scope Tabs */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--admin-muted)]">
              {tr("Switch the view or add a new wholesale product.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                title={tr("List view")}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer ${
                  viewMode === "list"
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                title={tr("Card view")}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer ${
                  viewMode === "cards"
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>

            <Link
              href="/admin/wholesale-product/create"
              className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold"
            >
              <Plus className="h-4 w-4" />
              {tr("Add New Wholesale Product")}
            </Link>
          </div>
        </div>

      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>{tr("Total Wholesale")}</span>
            <Package className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900">
            {pagination.total}
          </div>
          <div className="text-[11px] text-slate-500">{tr("Matching current scope")}</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>{tr("Published (Page)")}</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-emerald-700">
            {stats.published}
          </div>
          <div className="text-[11px] text-slate-500">{tr("Live on B2B storefront")}</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>{tr("Pending Approval")}</span>
            <Store className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-600">
            {stats.pending}
          </div>
          <div className="text-[11px] text-slate-500">{tr("Awaiting admin review")}</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>{tr("Low / Out Stock")}</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-rose-600">
            {stats.lowStock}
          </div>
          <div className="text-[11px] text-slate-500">{tr("Needs restocking soon")}</div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: tr("All") },
              { id: "published", label: tr("Published") },
              { id: "unpublished", label: tr("Unpublished") },
              { id: "pending", label: tr("Pending Approval") },
              { id: "low_stock", label: tr("Low Stock") },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                setQuickFilter(pill.id);
                setPage(1);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                quickFilter === pill.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={tr("Search wholesale product name, SKU...")}
              className="h-9 w-full rounded-xl border border-slate-200 ps-9 pe-3 text-xs focus:border-[var(--sg-red)] focus:outline-none"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs md:col-span-3 focus:border-[var(--sg-red)] focus:outline-none"
          >
            <option value="">{tr("All Categories")}</option>
            {flatCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          {scope !== "in_house" && (
            <select
              value={sellerUserId}
              onChange={(e) => {
                setSellerUserId(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs md:col-span-3 focus:border-[var(--sg-red)] focus:outline-none"
            >
              <option value="">{tr("All Sellers")}</option>
              {(sellers || []).map((s) => (
                <option key={s.id} value={s.user_id || s.id}>
                  {s.shop_name || s.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className={`h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs focus:border-[var(--sg-red)] focus:outline-none ${
              scope === "in_house" ? "md:col-span-5" : "md:col-span-2"
            }`}
          >
            <option value="">{tr("Sort: Newest")}</option>
            <option value="unit_price,asc">{tr("Price: Low → High")}</option>
            <option value="unit_price,desc">{tr("Price: High → Low")}</option>
            <option value="num_of_sale,desc">{tr("Most Sold")}</option>
            <option value="rating,desc">{tr("Top Rated")}</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {isError ? (
        <AdminQueryError
          title={tr("Could not load wholesale products")}
          message={getApiErrorMessage(error, tr("The wholesale list did not load. Retry to fetch the current products."))}
          onRetry={() => void refetch()}
        />
      ) : isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-16 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Layers className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-sm font-extrabold text-slate-900">
            {tr("No wholesale products found")}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {scope === "seller"
              ? tr("No seller-listed wholesale products match your current filters.")
              : tr("Create your first B2B wholesale product with tiered quantity discounts.")}
          </p>
          <Link
            href="/admin/wholesale-product/create"
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            {tr("Add New Wholesale Product")}</Link>
        </div>
      ) : viewMode === "list" ? (
        <div
          className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs transition ${
            isFetching ? "opacity-75" : ""
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                  </th>
                  <th className="px-4 py-3">{tr("Wholesale Product")}</th>
                  {scope !== "in_house" && <th className="px-4 py-3">{tr("Added By")}</th>}
                  <th className="px-4 py-3">{tr("Pricing & B2B Tiers")}</th>
                  <th className="px-4 py-3">{tr("Stock")}</th>
                  <th className="px-4 py-3 text-center">{tr("Published")}</th>
                  {scope !== "in_house" && <th className="px-4 py-3 text-center">{tr("Approved")}</th>}
                  <th className="px-4 py-3 text-center">{tr("Featured")}</th>
                  <th className="px-4 py-3 text-right">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((p) => (
                  <tr key={p.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() => toggleSelectOne(p.id)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                          {p.thumbnail ? (
                            <img
                              src={p.thumbnail}
                              alt={p.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-300">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/admin/products/${p.id}`}
                            className="line-clamp-1 font-extrabold text-slate-900 hover:text-[var(--sg-red)]"
                          >
                            {p.name}
                          </Link>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                            {p.category && <span>{p.category}</span>}
                            {p.brand && (
                              <>
                                <span>•</span>
                                <span className="font-semibold text-slate-700">{p.brand}</span>
                              </>
                            )}
                            {p.sku && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                {p.sku}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {scope !== "in_house" && (
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{p.seller_name}</div>
                        <span
                          className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            p.added_by === "admin"
                              ? "bg-slate-100 text-slate-600"
                              : "bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {p.added_by === "admin" ? tr("In House") : tr("Seller")}
                        </span>
                      </td>
                    )}

                    <td className="px-4 py-3">
                      <div className="font-extrabold tabular-nums text-slate-900">
                        {p.unit_price_formatted}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1">
                        {p.wholesale_tiers_count > 0 ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            {p.wholesale_tiers_count}{" "}
                            {p.wholesale_tiers_count === 1 ? "tier" : "tiers"}
                            {p.min_wholesale_price !== null
                              ? tr(" · from {min_wholesale_price}", { min_wholesale_price: p.min_wholesale_price.toFixed(2) })
                              : ""}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">{tr("No tiers")}</span>
                        )}
                        <span className="text-[10px] text-slate-400">
                          {tr("Min")}{" "}{p.min_qty} {p.unit}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                          p.current_stock <= 0
                            ? "bg-rose-50 text-rose-700"
                            : p.current_stock <= Math.max(5, p.low_stock_quantity)
                            ? "bg-amber-50 text-amber-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {p.current_stock} {p.unit}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-center">
                      <MiniSwitch
                        checked={p.published}
                        label={tr("Toggle published")}
                        disabled={toggleMutation.isPending}
                        onChange={(value) => void handleToggle(p, "published", value)}
                      />
                    </td>

                    {scope !== "in_house" && (
                      <td className="px-4 py-3 text-center">
                        <MiniSwitch
                          checked={p.approved}
                          label={tr("Toggle approved")}
                          disabled={toggleMutation.isPending}
                          onChange={(value) => void handleToggle(p, "approved", value)}
                        />
                      </td>
                    )}

                    <td className="px-4 py-3 text-center">
                      <MiniSwitch
                        checked={p.featured}
                        label={tr("Toggle featured")}
                        disabled={toggleMutation.isPending}
                        onChange={(value) => void handleToggle(p, "featured", value)}
                      />
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/admin/products/${p.id}`}
                          title={tr("View")}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/admin/products/${p.id}/edit`}
                          title={tr("Edit")}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          title={tr("Duplicate")}
                          onClick={() => void handleDuplicate(p)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={tr("Delete")}
                          onClick={() => void handleDelete(p)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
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
          {items.map((p) => (
            <div
              key={p.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs transition hover:shadow-sm"
            >
              <div className="relative h-40 bg-slate-100">
                {p.thumbnail ? (
                  <img src={p.thumbnail} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-300">
                    <Package className="h-10 w-10" />
                  </div>
                )}
                <span
                  className={`absolute start-2.5 top-2.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    p.added_by === "admin"
                      ? "bg-slate-900/85 text-white"
                      : "bg-indigo-600/90 text-white"
                  }`}
                >
                  {p.added_by === "admin" ? tr("In House") : p.seller_name}
                </span>
                {p.wholesale_tiers_count > 0 && (
                  <span className="absolute end-2.5 top-2.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {p.wholesale_tiers_count} {tr("Tiers")}</span>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4 text-xs">
                <Link
                  href={`/admin/products/${p.id}`}
                  className="line-clamp-2 font-extrabold text-slate-900 hover:text-[var(--sg-red)]"
                >
                  {p.name}
                </Link>
                <div className="mt-1 text-[11px] text-slate-500">
                  {p.category || tr("Uncategorized")} {p.brand ? `• ${p.brand}` : ""}
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-sm font-extrabold tabular-nums text-slate-900">
                    {p.unit_price_formatted}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">
                    {tr("Stock:")}{" "}{p.current_stock} {p.unit}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <MiniSwitch
                    checked={p.published}
                    label={tr("Toggle published")}
                    onChange={(value) => void handleToggle(p, "published", value)}
                  />
                  <div className="flex items-center gap-1">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href={`/admin/products/${p.id}/edit`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.last_page > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs">
          <span className="text-slate-500">
            {tr("Page")}{" "}<strong>{pagination.current_page}</strong> of{" "}
            <strong>{pagination.last_page}</strong> ({pagination.total} {tr("total)")}</span>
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

      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs text-white shadow-xl">
          <span className="font-extrabold">{selectedIds.length} selected</span>
          <span className="text-slate-600">|</span>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => void handleBulkAction("publish")}
            className="rounded-lg bg-emerald-600 px-3 py-1 font-bold hover:bg-emerald-500 cursor-pointer"
          >
            {tr("Publish")}</button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => void handleBulkAction("unpublish")}
            className="rounded-lg bg-slate-700 px-3 py-1 font-bold hover:bg-slate-600 cursor-pointer"
          >
            {tr("Unpublish")}</button>
          <button
            type="button"
            disabled={bulkMutation.isPending}
            onClick={() => void handleBulkAction("delete")}
            className="rounded-lg bg-rose-600 px-3 py-1 font-bold hover:bg-rose-500 cursor-pointer"
          >
            {tr("Delete")}</button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="ms-1 rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
