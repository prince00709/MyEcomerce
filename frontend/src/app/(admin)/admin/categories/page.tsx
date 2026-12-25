"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Edit3,
  FolderTree,
  Image as ImageIcon,
  Layers,
  Loader2,
  Percent,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  AdminPageHeader,
  AdminQueryError,
  StatStrip,
  ViewModeSwitcher,
  type AdminViewMode,
} from "@/components/admin/AdminViewPrimitives";
import { MediaUploaderField } from "@/components/forms/product-editor/MediaUploaderField";
import type { UploadedFileItem } from "@/components/forms/product-editor/types";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

interface AdminCategoryRow {
  id: number;
  name: string;
  slug: string;
  parent_id: number;
  parent_name: string | null;
  level: number;
  order_level: number;
  digital: boolean;
  commision_rate: number;
  featured: boolean;
  products_count: number;
  banner_id: number | null;
  banner: string | null;
  icon_id: number | null;
  icon: string | null;
  cover_image_id: number | null;
  cover_image: string | null;
  meta_title: string;
  meta_description: string;
  filtering_attributes: number[];
}

interface AttributeOption {
  id: number;
  name: string;
}

type ScopeTab = "all" | "root" | "sub" | "featured";

interface CategoryFormState {
  name: string;
  parent_id: string;
  order_level: string;
  digital: boolean;
  commision_rate: string;
  featured: boolean;
  slug: string;
  meta_title: string;
  meta_description: string;
  banner: UploadedFileItem[];
  icon: UploadedFileItem[];
  cover_image: UploadedFileItem[];
  filtering_attributes: number[];
}

const EMPTY_FORM: CategoryFormState = {
  name: "",
  parent_id: "0",
  order_level: "0",
  digital: false,
  commision_rate: "0",
  featured: true,
  slug: "",
  meta_title: "",
  meta_description: "",
  banner: [],
  icon: [],
  cover_image: [],
  filtering_attributes: [],
};

function makeMediaItem(id: number | null, url: string | null, label: string): UploadedFileItem[] {
  if (!id || !url) return [];
  return [{ id, url, file_original_name: label, type: "image" }];
}

export default function AdminCategoriesPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const [viewMode, setViewMode] = useState<AdminViewMode>("list");
  const [scopeTab, setScopeTab] = useState<ScopeTab>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategoryRow | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);

  const effectiveScope = scopeTab === "root" || scopeTab === "sub" ? scopeTab : undefined;
  const effectiveFeatured = scopeTab === "featured" ? "1" : undefined;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-categories", search, effectiveScope, effectiveFeatured, page, perPage],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<AdminCategoryRow[]>>("/admin/categories", {
          params: {
            search: search || undefined,
            scope: effectiveScope,
            featured: effectiveFeatured,
            page,
            per_page: perPage,
          },
        })
      ).data,
  });

  // Full list for Parent Category dropdown
  const { data: allCatsRes } = useQuery({
    queryKey: ["admin-categories-all-parents"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<AdminCategoryRow[]>>("/admin/categories", { params: { per_page: 200 } })).data
        .data || [],
    staleTime: 60_000,
  });

  // Attributes for Filtering Attributes picker
  const { data: attributesRes } = useQuery({
    queryKey: ["admin-attributes-for-categories"],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<{ attributes?: AttributeOption[] } | AttributeOption[]>>(
        "/admin/attributes"
      );
      const payload = res.data.data;
      if (Array.isArray(payload)) return payload;
      return payload?.attributes || [];
    },
    staleTime: 120_000,
    retry: false,
  });

  const items = useMemo(() => data?.data || [], [data?.data]);
  const meta = data?.meta;
  const allParents = allCatsRes || [];
  const attributes = attributesRes || [];

  const toggleFeaturedMutation = useMutation({
    mutationFn: async ({ id, featured }: { id: number; featured: boolean }) =>
      apiClient.put(`/admin/categories/${id}`, { featured }),
    onSuccess: () => {
      toast.success(isArabic ? "تم تحديث القسم" : "Category updated");
      qc.invalidateQueries({ queryKey: ["admin-categories"] });
      qc.invalidateQueries({ queryKey: ["admin-categories-all-parents"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Failed to update category")),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        parent_id: Number(form.parent_id) || 0,
        order_level: Number(form.order_level) || 0,
        digital: form.digital,
        commision_rate: Number(form.commision_rate) || 0,
        featured: form.featured,
        slug: form.slug.trim() || undefined,
        meta_title: form.meta_title.trim() || null,
        meta_description: form.meta_description.trim() || null,
        banner: form.banner[0]?.id ?? null,
        icon: form.icon[0]?.id ?? null,
        cover_image: form.cover_image[0]?.id ?? null,
        filtering_attributes: form.filtering_attributes,
      };
      if (editing) {
        return apiClient.put(`/admin/categories/${editing.id}`, payload);
      }
      return apiClient.post("/admin/categories", payload);
    },
    onSuccess: () => {
      toast.success(
        editing
          ? isArabic
            ? "تم تحديث القسم بنجاح"
            : "Category updated successfully"
          : isArabic
          ? "تم إضافة القسم بنجاح"
          : "Category created successfully"
      );
      setDrawerOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      qc.invalidateQueries({ queryKey: ["admin-categories"] });
      qc.invalidateQueries({ queryKey: ["admin-categories-all-parents"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Failed to save category")),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/categories/${id}`),
    onSuccess: () => {
      toast.success(isArabic ? "تم حذف القسم" : "Category deleted");
      qc.invalidateQueries({ queryKey: ["admin-categories"] });
      qc.invalidateQueries({ queryKey: ["admin-categories-all-parents"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Failed to delete category")),
  });

  const openCreateDrawer = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDrawerOpen(true);
  };

  const openEditDrawer = (cat: AdminCategoryRow) => {
    setEditing(cat);
    setForm({
      name: cat.name,
      parent_id: String(cat.parent_id || 0),
      order_level: String(cat.order_level ?? 0),
      digital: Boolean(cat.digital),
      commision_rate: String(cat.commision_rate ?? 0),
      featured: Boolean(cat.featured),
      slug: cat.slug || "",
      meta_title: cat.meta_title || "",
      meta_description: cat.meta_description || "",
      banner: makeMediaItem(cat.banner_id, cat.banner, "Banner"),
      icon: makeMediaItem(cat.icon_id, cat.icon, "Icon"),
      cover_image: makeMediaItem(cat.cover_image_id, cat.cover_image, "Cover Image"),
      filtering_attributes: cat.filtering_attributes || [],
    });
    setDrawerOpen(true);
  };

  const confirmDelete = (cat: AdminCategoryRow) => {
    if (
      window.confirm(
        isArabic
          ? `حذف القسم "${cat.name}"؟ سيتم نقل الأقسام الفرعية تلقائياً.`
          : `Delete category "${cat.name}"? Any sub-categories will be moved up automatically.`
      )
    ) {
      deleteMutation.mutate(cat.id);
    }
  };

  // Close drawer on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && drawerOpen) setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const stats = useMemo(() => {
    const rootCount = allParents.filter((c) => c.parent_id === 0).length;
    const featuredCount = allParents.filter((c) => c.featured).length;
    const totalLinked = allParents.reduce((acc, c) => acc + (c.products_count || 0), 0);
    return {
      total: meta?.total ?? allParents.length,
      rootCount,
      featuredCount,
      totalLinked,
    };
  }, [allParents, meta?.total]);

  const hasActiveFilters = Boolean(search || scopeTab !== "all");

  const pageNumbers = useMemo(() => {
    if (!meta || meta.last_page <= 1) return [];
    const pages: number[] = [];
    const start = Math.max(1, meta.current_page - 2);
    const end = Math.min(meta.last_page, meta.current_page + 2);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  }, [meta]);

  if (isError) {
    return (
      <AdminQueryError
        title="Could not load categories"
        message={getApiErrorMessage(error, "The category list did not load. Retry to fetch the current categories.")}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={isArabic ? "جميع الأقسام" : "All Categories"}
        subtitle={
          isArabic
            ? "إدارة شجرة الأقسام الرئيسية والفرعية وصور البانرات والأيقونات وترتيب العرض"
            : "Organize spare part hierarchies, display ordering, banners, icons, cover images, and featured departments"
        }
        badge={`${stats.total} ${isArabic ? "قسم" : "categories"}`}
        actions={
          <>
            <ViewModeSwitcher value={viewMode} onChange={setViewMode} modes={["list", "card", "kanban", "compact"]} />
            <Link
              href="/admin/categories/discounts"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
            >
              <Percent className="h-3.5 w-3.5 text-[var(--sg-red)]" />
              {isArabic ? "خصومات الأقسام" : "Category Discounts"}
            </Link>
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {isArabic ? "إضافة قسم جديد" : "Add New Category"}
            </button>
          </>
        }
      />

      <StatStrip
        items={[
          {
            label: isArabic ? "إجمالي الأقسام" : "Total Categories",
            value: stats.total,
            hint: isArabic ? "جميع الأقسام المسجلة" : "All catalog departments",
          },
          {
            label: isArabic ? "الأقسام الرئيسية" : "Root Departments",
            value: stats.rootCount,
            hint: isArabic ? "المستوى 0" : "Top-level (Level 0)",
          },
          {
            label: isArabic ? "أقسام مميزة" : "Featured",
            value: stats.featuredCount,
            tone: "success",
            hint: isArabic ? "ظاهرة في الصفحة الرئيسية" : "Highlighted on storefront",
          },
          {
            label: isArabic ? "المنتجات المرتبطة" : "Linked Products",
            value: stats.totalLinked,
            hint: isArabic ? "عبر جميع الأقسام" : "Across all categories",
          },
        ]}
      />

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: isArabic ? "الكل" : "All Categories" },
              { id: "root", label: isArabic ? "رئيسية فقط" : "Root Only" },
              { id: "sub", label: isArabic ? "فرعية" : "Sub-Categories" },
              { id: "featured", label: isArabic ? "مميزة" : "Featured" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setScopeTab(tab.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                scopeTab === tab.id
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setScopeTab("all");
                setPage(1);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-[var(--sg-red)] hover:bg-red-100 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput.trim());
            setPage(1);
          }}
          className="relative min-w-[230px] flex-1 sm:max-w-[290px]"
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
            placeholder={isArabic ? "اكتب الاسم واضغط Enter..." : "Type name & Enter..."}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-8 pe-8 text-xs font-medium text-slate-900 focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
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

      {/* Main Content */}
      {isLoading ? (
        <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center">
          <FolderTree className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-800">
            {isArabic ? "لا توجد أقسام مطابقة" : "No categories match your filters"}
          </p>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add New Category
          </button>
        </div>
      ) : viewMode === "list" ? (
        /* LIST VIEW (Default) */
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="w-12 px-4 py-3.5 text-center">#</th>
                  <th className="min-w-[220px] px-3 py-3.5 text-start">{isArabic ? "الاسم" : "Name"}</th>
                  <th className="min-w-[140px] px-3 py-3.5 text-start">
                    {isArabic ? "القسم الرئيسي" : "Parent Category"}
                  </th>
                  <th className="px-3 py-3.5 text-center">{isArabic ? "الترتيب" : "Order Level"}</th>
                  <th className="px-3 py-3.5 text-center">{isArabic ? "المستوى" : "Level"}</th>
                  <th className="px-3 py-3.5 text-center">{isArabic ? "البانر" : "Banner"}</th>
                  <th className="px-3 py-3.5 text-center">{isArabic ? "الأيقونة" : "Icon"}</th>
                  <th className="px-3 py-3.5 text-center">{isArabic ? "الغلاف" : "Cover Image"}</th>
                  <th className="px-3 py-3.5 text-center">{isArabic ? "مميز" : "Featured"}</th>
                  <th className="w-[130px] px-4 py-3.5 text-end">{isArabic ? "خيارات" : "Options"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c, idx) => {
                  const rowNum = (meta ? (meta.current_page - 1) * meta.per_page : 0) + idx + 1;
                  const isMutatingThis =
                    toggleFeaturedMutation.isPending && toggleFeaturedMutation.variables?.id === c.id;

                  return (
                    <tr key={c.id} className="group transition-colors hover:bg-slate-50/75">
                      <td className="px-4 py-3.5 text-center font-mono text-[11px] text-slate-400 tabular-nums">
                        {rowNum}
                      </td>

                      {/* Name + Products count */}
                      <td className="px-3 py-3.5">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-slate-900">{c.name}</span>
                            {c.digital && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                Digital
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="tabular-nums font-medium text-slate-500">
                              {c.products_count} {c.products_count === 1 ? "product" : "products"}
                            </span>
                            <span>•</span>
                            <span className="max-w-[150px] truncate font-mono text-[10px]">{c.slug}</span>
                          </div>
                        </div>
                      </td>

                      {/* Parent Category */}
                      <td className="px-3 py-3.5">
                        {c.parent_name ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            <Layers className="h-3 w-3 text-slate-400" />
                            {c.parent_name}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      {/* Order Level */}
                      <td className="px-3 py-3.5 text-center">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-slate-700">
                          {c.order_level}
                        </span>
                      </td>

                      {/* Level */}
                      <td className="px-3 py-3.5 text-center font-mono text-[11px] font-semibold tabular-nums text-slate-600">
                        {c.level}
                      </td>

                      {/* Banner */}
                      <td className="px-3 py-3.5 text-center">
                        {c.banner ? (
                          <div className="mx-auto h-10 w-16 overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200/80 shadow-2xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={c.banner} alt={`${c.name} banner`} className="h-full w-full object-cover" />
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      {/* Icon */}
                      <td className="px-3 py-3.5 text-center">
                        {c.icon ? (
                          <div className="mx-auto flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-slate-200/80 shadow-2xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={c.icon} alt={`${c.name} icon`} className="h-full w-full object-contain p-0.5" />
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      {/* Cover Image */}
                      <td className="px-3 py-3.5 text-center">
                        {c.cover_image ? (
                          <div className="mx-auto h-10 w-16 overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200/80 shadow-2xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={c.cover_image} alt={`${c.name} cover`} className="h-full w-full object-cover" />
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      {/* Featured interactive pill */}
                      <td className="px-3 py-3.5 text-center">
                        <button
                          type="button"
                          disabled={isMutatingThis}
                          onClick={() => toggleFeaturedMutation.mutate({ id: c.id, featured: !c.featured })}
                          title={c.featured ? "Featured — click to unfeature" : "Click to mark as Featured"}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                            c.featured
                              ? "border-violet-200 bg-violet-50 text-violet-700 shadow-2xs hover:bg-violet-100"
                              : "border-dashed border-slate-200 bg-transparent text-slate-400 hover:border-violet-300 hover:bg-violet-50/50 hover:text-violet-700"
                          }`}
                        >
                          <Sparkles
                            className={`h-3 w-3 ${
                              c.featured ? "fill-violet-500 text-violet-500" : "text-slate-300"
                            }`}
                          />
                          {c.featured ? (isArabic ? "مميز" : "Featured") : isArabic ? "عادي" : "Standard"}
                        </button>
                      </td>

                      {/* Options */}
                      <td className="px-4 py-3.5 text-end">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(c)}
                            title="Edit Category"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>{isArabic ? "تعديل" : "Edit"}</span>
                          </button>
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => confirmDelete(c)}
                            title="Delete Category"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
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
        </div>
      ) : viewMode === "card" ? (
        /* CARD GRID VIEW */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((c) => {
            const img = c.cover_image || c.banner || c.icon;
            return (
              <div
                key={c.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="relative flex h-32 items-center justify-center bg-slate-50">
                  {img ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={img} alt={c.name} className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-slate-300" />
                  )}
                  {c.featured && (
                    <span className="absolute start-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                      <Sparkles className="h-2.5 w-2.5 fill-white" />
                      Featured
                    </span>
                  )}
                  <span className="absolute end-2.5 top-2.5 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    #{c.order_level}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{c.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {c.parent_name ? `Under ${c.parent_name}` : "Root Department"} •{" "}
                      <span className="font-semibold tabular-nums text-slate-700">{c.products_count} parts</span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <span className="font-mono text-[10px] text-slate-400">Level {c.level}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditDrawer(c)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmDelete(c)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "kanban" ? (
        /* KANBAN WORKFLOW VIEW */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              key: "featured_root",
              title: isArabic ? "أقسام رئيسية مميزة" : "Featured Root",
              accent: "border-t-violet-500",
              list: items.filter((c) => c.parent_id === 0 && c.featured),
            },
            {
              key: "standard_root",
              title: isArabic ? "أقسام رئيسية عادية" : "Standard Root",
              accent: "border-t-slate-400",
              list: items.filter((c) => c.parent_id === 0 && !c.featured),
            },
            {
              key: "sub_categories",
              title: isArabic ? "الأقسام الفرعية" : "Sub-Categories",
              accent: "border-t-sky-500",
              list: items.filter((c) => c.parent_id > 0),
            },
            {
              key: "needs_media",
              title: isArabic ? "بدون صور" : "Needs Imagery",
              accent: "border-t-amber-500",
              list: items.filter((c) => !c.banner && !c.icon && !c.cover_image),
            },
          ].map((col) => (
            <div
              key={col.key}
              className={`flex flex-col rounded-2xl border border-slate-200/80 border-t-4 ${col.accent} bg-slate-50/70 p-3`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">{col.title}</h3>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-700 shadow-2xs">
                  {col.list.length}
                </span>
              </div>
              <div className="max-h-[640px] space-y-2.5 overflow-y-auto pe-0.5">
                {col.list.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs transition hover:border-slate-300"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200/80">
                        {c.icon || c.banner ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={(c.icon || c.banner)!} alt={c.name} className="h-full w-full object-cover" />
                        ) : (
                          <FolderTree className="h-4 w-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-slate-900">{c.name}</div>
                        <div className="mt-0.5 text-[10.5px] text-slate-400">
                          {c.parent_name ? `Under ${c.parent_name}` : "Root"} • {c.products_count} parts
                        </div>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-400">#{c.order_level}</span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => toggleFeaturedMutation.mutate({ id: c.id, featured: !c.featured })}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          c.featured
                            ? "bg-violet-50 text-violet-700"
                            : "bg-slate-100 text-slate-600 hover:bg-violet-50 hover:text-violet-700"
                        }`}
                      >
                        {c.featured ? "Featured" : "Set Featured"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDrawer(c)}
                        className="text-[11px] font-bold text-[var(--sg-red)] hover:underline cursor-pointer"
                      >
                        Edit →
                      </button>
                    </div>
                  </div>
                ))}
                {col.list.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-[11px] text-slate-400">
                    No categories in this column
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* COMPACT AUDIT VIEW */
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <table className="w-full text-start text-[11px]">
            <thead className="border-b border-slate-200/80 bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 text-start">ID</th>
                <th className="px-3 py-2 text-start">Name</th>
                <th className="px-3 py-2 text-start">Parent</th>
                <th className="px-3 py-2 text-center">Order</th>
                <th className="px-3 py-2 text-center">Level</th>
                <th className="px-3 py-2 text-end">Products</th>
                <th className="px-3 py-2 text-center">Featured</th>
                <th className="px-3 py-2 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-1.5 font-mono text-slate-400">#{c.id}</td>
                  <td className="px-3 py-1.5 font-bold text-slate-900">{c.name}</td>
                  <td className="px-3 py-1.5 text-slate-500">{c.parent_name || "—"}</td>
                  <td className="px-3 py-1.5 text-center font-mono">{c.order_level}</td>
                  <td className="px-3 py-1.5 text-center font-mono">{c.level}</td>
                  <td className="px-3 py-1.5 text-end font-bold tabular-nums">{c.products_count}</td>
                  <td className="px-3 py-1.5 text-center">
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${c.featured ? "bg-violet-500" : "bg-slate-300"}`}
                    />
                  </td>
                  <td className="px-3 py-1.5 text-end">
                    <button
                      type="button"
                      onClick={() => openEditDrawer(c)}
                      className="me-2 font-bold text-sky-600 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmDelete(c)}
                      className="font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {meta && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs">
          <div className="flex items-center gap-3 text-slate-500">
            <span className="tabular-nums">
              Showing page <strong className="text-slate-800">{meta.current_page}</strong> of{" "}
              <strong className="text-slate-800">{meta.last_page}</strong> ({meta.total} categories)
            </span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <option value={15}>15 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>
          {meta.last_page > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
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
                      : "border border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editing
                    ? isArabic
                      ? "تعديل القسم"
                      : `Edit Category: ${editing.name}`
                    : isArabic
                    ? "إضافة قسم جديد"
                    : "Add New Category"}
                </h2>
                <p className="text-xs text-slate-500">
                  Configure hierarchy, storefront imagery, SEO metadata, and filtering attributes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!form.name.trim()) {
                  toast.warning("Category name is required");
                  return;
                }
                saveMutation.mutate();
              }}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
                {/* Basic Details */}
                <div className="space-y-3.5">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      Category Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. Braking, Engine Parts, Suspension"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Parent Category</label>
                      <select
                        value={form.parent_id}
                        onChange={(e) => setForm((f) => ({ ...f, parent_id: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                      >
                        <option value="0">No Parent (Root Category)</option>
                        {allParents
                          .filter((p) => !editing || p.id !== editing.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {"— ".repeat(p.level)}
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block font-bold text-slate-700">
                        Order Level <span className="font-normal text-slate-400">(Higher = first)</span>
                      </label>
                      <input
                        type="number"
                        value={form.order_level}
                        onChange={(e) => setForm((f) => ({ ...f, order_level: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium tabular-nums text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Type</label>
                      <select
                        value={form.digital ? "1" : "0"}
                        onChange={(e) => setForm((f) => ({ ...f, digital: e.target.value === "1" }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                      >
                        <option value="0">Physical</option>
                        <option value="1">Digital</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Commission Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={form.commision_rate}
                        onChange={(e) => setForm((f) => ({ ...f, commision_rate: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium tabular-nums text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer">
                    <div>
                      <div className="font-bold text-slate-800">Featured Category</div>
                      <div className="text-[11px] text-slate-500">Show prominently on storefront homepage & menus</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
                      className="h-4 w-4 rounded accent-[var(--sg-red)]"
                    />
                  </label>
                </div>

                {/* Visual Assets */}
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Storefront Imagery
                  </h3>
                  <div>
                    <label className="mb-1.5 block font-bold text-slate-700">Banner (200×200 or wide)</label>
                    <MediaUploaderField
                      acceptType="image"
                      files={form.banner}
                      helperText="Recommended landscape banner for category headers"
                      onChange={(files) => setForm((f) => ({ ...f, banner: files }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-bold text-slate-700">Icon (32×32 / square)</label>
                    <MediaUploaderField
                      acceptType="image"
                      files={form.icon}
                      helperText="Small icon used in navigation menus and quick filters"
                      onChange={(files) => setForm((f) => ({ ...f, icon: files }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-bold text-slate-700">Cover Image</label>
                    <MediaUploaderField
                      acceptType="image"
                      files={form.cover_image}
                      helperText="Cover image displayed on category cards"
                      onChange={(files) => setForm((f) => ({ ...f, cover_image: files }))}
                    />
                  </div>
                </div>

                {/* Filtering Attributes */}
                {attributes.length > 0 && (
                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Filtering Attributes
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {attributes.map((attr) => {
                        const active = form.filtering_attributes.includes(attr.id);
                        return (
                          <button
                            key={attr.id}
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                filtering_attributes: active
                                  ? f.filtering_attributes.filter((x) => x !== attr.id)
                                  : [...f.filtering_attributes, attr.id],
                              }))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                              active
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            {attr.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SEO */}
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">SEO Metadata</h3>
                  {editing && (
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Slug</label>
                      <input
                        type="text"
                        value={form.slug}
                        onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                        className="h-9 w-full rounded-xl border border-slate-200 px-3 font-mono text-xs text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Meta Title</label>
                    <input
                      type="text"
                      value={form.meta_title}
                      onChange={(e) => setForm((f) => ({ ...f, meta_title: e.target.value }))}
                      placeholder="SEO title for search engines"
                      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Meta Description</label>
                    <textarea
                      rows={3}
                      value={form.meta_description}
                      onChange={(e) => setForm((f) => ({ ...f, meta_description: e.target.value }))}
                      placeholder="Brief SEO description..."
                      className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editing ? "Save Changes" : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
