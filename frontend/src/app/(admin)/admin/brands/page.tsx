"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Edit3,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminSideDrawer } from "@/components/admin/AdminSideDrawer";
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
import { tr } from "@/lib/i18n";

interface AdminBrandRow {
  id: number;
  name: string;
  slug: string;
  logo_id: number | null;
  logo: string | null;
  top: boolean;
  meta_title: string;
  meta_description: string;
  products_count: number;
}

type BrandTab = "all" | "top" | "with_logo" | "missing_logo";

interface BrandFormState {
  name: string;
  slug: string;
  top: boolean;
  meta_title: string;
  meta_description: string;
  logo: UploadedFileItem[];
}

const EMPTY_FORM: BrandFormState = {
  name: "",
  slug: "",
  top: true,
  meta_title: "",
  meta_description: "",
  logo: [],
};

export default function AdminBrandsPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const [viewMode, setViewMode] = useState<AdminViewMode>("list");
  const [tab, setTab] = useState<BrandTab>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(24);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AdminBrandRow | null>(null);
  const [form, setForm] = useState<BrandFormState>(EMPTY_FORM);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-brands", search, tab === "top" ? "1" : "", page, perPage],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<AdminBrandRow[]>>("/admin/brands", {
          params: {
            search: search || undefined,
            top: tab === "top" ? 1 : undefined,
            page,
            per_page: perPage,
          },
        })
      ).data,
  });

  const rawItems = useMemo(() => data?.data || [], [data?.data]);
  const meta = data?.meta;

  const items = useMemo(() => {
    if (tab === "with_logo") return rawItems.filter((b) => Boolean(b.logo));
    if (tab === "missing_logo") return rawItems.filter((b) => !b.logo);
    return rawItems;
  }, [rawItems, tab]);

  const toggleTopMutation = useMutation({
    mutationFn: async ({ id, top }: { id: number; top: boolean }) =>
      apiClient.put(`/admin/brands/${id}`, { top }),
    onSuccess: (_, vars) => {
      void notifySuccess(
        vars.top ? tr("Brand marked as top featured") : tr("Brand removed from top featured")
      );
      qc.invalidateQueries({ queryKey: ["admin-brands"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to update brand"))),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        top: form.top,
        logo: form.logo[0]?.id ?? null,
        meta_title: form.meta_title.trim() || null,
        meta_description: form.meta_description.trim() || null,
      };
      if (editing) {
        return apiClient.put(`/admin/brands/${editing.id}`, payload);
      }
      return apiClient.post("/admin/brands", payload);
    },
    onSuccess: () => {
      void notifySuccess(
        editing ? tr("Brand updated successfully") : tr("Brand created successfully")
      );
      setDrawerOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      qc.invalidateQueries({ queryKey: ["admin-brands"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to save brand"))),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/brands/${id}`),
    onSuccess: () => {
      void notifySuccess(tr("Brand deleted"));
      qc.invalidateQueries({ queryKey: ["admin-brands"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to delete brand"))),
  });

  const openCreateDrawer = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDrawerOpen(true);
  };

  const openEditDrawer = (b: AdminBrandRow) => {
    setEditing(b);
    setForm({
      name: b.name,
      slug: b.slug || "",
      top: Boolean(b.top),
      meta_title: b.meta_title || "",
      meta_description: b.meta_description || "",
      logo:
        b.logo_id && b.logo
          ? [{ id: b.logo_id, url: b.logo, file_original_name: `${b.name} logo`, type: "image" }]
          : [],
    });
    setDrawerOpen(true);
  };

  const confirmDelete = async (b: AdminBrandRow) => {
    const ok = await confirmAction({
      title: tr("Delete brand?"),
      text: tr("Delete brand \"{name}\"?", { name: b.name }),
      confirmButtonText: tr("Delete Brand"),
      icon: "warning",
      danger: true,
    });
    if (ok) deleteMutation.mutate(b.id);
  };

  const handleToggleTop = async (b: AdminBrandRow) => {
    const next = !b.top;
    const ok = await confirmAction({
      title: next ? tr("Mark brand as top featured?") : tr("Remove brand from top featured?"),
      text: b.name,
      confirmButtonText: next ? tr("Mark Top Featured") : tr("Remove Top Featured"),
      icon: "question",
    });
    if (ok) toggleTopMutation.mutate({ id: b.id, top: next });
  };

  const stats = useMemo(() => {
    const withLogos = rawItems.filter((b) => Boolean(b.logo)).length;
    const topCount = rawItems.filter((b) => b.top).length;
    const totalParts = rawItems.reduce((acc, b) => acc + (b.products_count || 0), 0);
    return {
      total: meta?.total ?? rawItems.length,
      withLogos,
      topCount,
      totalParts,
    };
  }, [rawItems, meta?.total]);

  const hasActiveFilters = Boolean(search || tab !== "all");

  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load brands")}
        message={getApiErrorMessage(error, tr("The brand list did not load. Retry to fetch the current brands."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={tr("Automotive Brands & Logos")}
        subtitle={
          tr("Manage storefront brands with official brand logos, SEO metadata, and featured placement")
        }
        badge={`${stats.total} ${tr("brands")}`}
        actions={
          <>
            <ViewModeSwitcher value={viewMode} onChange={setViewMode} modes={["list", "card", "kanban", "compact"]} />
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr("Add New Brand")}
            </button>
          </>
        }
      />

      <StatStrip
        items={[
          { label: tr("Total Brands"), value: stats.total, hint: tr("Registered manufacturers") },
          { label: tr("With Logo (Page)"), value: stats.withLogos, tone: "success", hint: tr("Brand identity uploaded") },
          { label: tr("Top Featured (Page)"), value: stats.topCount, hint: tr("Highlighted on storefront") },
          { label: tr("Linked Parts (Page)"), value: stats.totalParts, hint: tr("Products across brands") },
        ]}
      />

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: tr("All Brands") },
              { id: "top", label: tr("Top Featured") },
              { id: "with_logo", label: tr("With Logo") },
              { id: "missing_logo", label: tr("Missing Logo") },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === t.id
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setTab("all");
                setPage(1);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-[var(--sg-red)] hover:bg-red-100 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              {tr("Reset")}</button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput.trim());
            setPage(1);
          }}
          className="relative min-w-[230px] flex-1 sm:max-w-[280px]"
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
            placeholder={tr("Type brand name & Enter...")}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-8 pe-7 text-xs font-medium text-slate-900 focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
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

      {isLoading ? (
        <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center">
          <Award className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-800">{tr("No brands match your filters")}</p>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {tr("Add New Brand")}</button>
        </div>
      ) : viewMode === "list" ? (
        /* LIST VIEW (Default) */
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="w-12 px-4 py-3.5 text-center">#</th>
                  <th className="min-w-[230px] px-3 py-3.5 text-start">{tr("Brand")}</th>
                  <th className="px-3 py-3.5 text-start">{tr("Slug")}</th>
                  <th className="px-3 py-3.5 text-center">{tr("Linked Parts")}</th>
                  <th className="px-3 py-3.5 text-center">{tr("Top Featured")}</th>
                  <th className="w-[130px] px-4 py-3.5 text-end">{tr("Options")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((b, idx) => {
                  const rowNum = (meta ? (meta.current_page - 1) * meta.per_page : 0) + idx + 1;
                  const isMutatingThis =
                    toggleTopMutation.isPending && toggleTopMutation.variables?.id === b.id;
                  return (
                    <tr key={b.id} className="group transition-colors hover:bg-slate-50/75">
                      <td className="px-4 py-3.5 text-center font-mono text-[11px] text-slate-400 tabular-nums">
                        {rowNum}
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 ring-1 ring-slate-200/80 shadow-2xs">
                            {b.logo ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={b.logo} alt={b.name} className="max-h-full max-w-full object-contain" />
                            ) : (
                              <Award className="h-4 w-4 text-slate-300" />
                            )}
                          </div>
                          <div>
                            <div className="text-[13px] font-semibold text-slate-900">{b.name}</div>
                            {b.meta_title && (
                              <div className="max-w-[220px] truncate text-[11px] text-slate-400">{b.meta_title}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-[11px] text-slate-500">{b.slug}</td>
                      <td className="px-3 py-3.5 text-center">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-slate-100 px-2.5 py-0.5 font-bold tabular-nums text-slate-700">
                          {b.products_count}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        <button
                          type="button"
                          disabled={isMutatingThis}
                          onClick={() => void handleToggleTop(b)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                            b.top
                              ? "border-amber-200 bg-amber-50 text-amber-700 shadow-2xs hover:bg-amber-100"
                              : "border-dashed border-slate-200 bg-transparent text-slate-400 hover:border-amber-300 hover:bg-amber-50/50 hover:text-amber-700"
                          }`}
                        >
                          <Sparkles
                            className={`h-3 w-3 ${b.top ? "fill-amber-500 text-amber-500" : "text-slate-300"}`}
                          />
                          {b.top ? tr("Top Brand") : tr("Standard")}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-end">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(b)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            {tr("Edit")}</button>
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => confirmDelete(b)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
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
          {items.map((b) => (
            <div
              key={b.id}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex h-20 items-center justify-center rounded-xl bg-slate-50 p-3">
                {b.logo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={b.logo} alt={b.name} className="max-h-12 max-w-[140px] object-contain" />
                ) : (
                  <Award className="h-8 w-8 text-slate-300" />
                )}
              </div>
              <div className="mt-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-slate-900">{b.name}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">{b.products_count} parts</div>
                </div>
                {b.top && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700">
                    TOP
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-center justify-end gap-1 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => openEditDrawer(b)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {tr("Edit")}</button>
                <button
                  type="button"
                  onClick={() => confirmDelete(b)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : viewMode === "kanban" ? (
        /* KANBAN WORKFLOW VIEW */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              key: "top_brands",
              title: tr("Top Featured"),
              accent: "border-t-amber-500",
              list: items.filter((b) => b.top),
            },
            {
              key: "active_catalog",
              title: tr("Active Catalog"),
              accent: "border-t-emerald-500",
              list: items.filter((b) => !b.top && b.products_count > 0),
            },
            {
              key: "missing_logo",
              title: tr("Missing Logo"),
              accent: "border-t-rose-500",
              list: items.filter((b) => !b.logo),
            },
            {
              key: "no_products",
              title: tr("No Linked Parts"),
              accent: "border-t-slate-400",
              list: items.filter((b) => b.products_count === 0),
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
              <div className="max-h-[620px] space-y-2.5 overflow-y-auto pe-0.5">
                {col.list.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-50 p-1 ring-1 ring-slate-200/80">
                        {b.logo ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={b.logo} alt={b.name} className="max-h-full max-w-full object-contain" />
                        ) : (
                          <Award className="h-4 w-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-slate-900">{b.name}</div>
                        <div className="text-[10.5px] text-slate-400 tabular-nums">{b.products_count} parts</div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleTop(b)}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                      >
                        {b.top ? tr("Unfeature") : tr("Set Top")}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDrawer(b)}
                        className="text-[11px] font-bold text-[var(--sg-red)] hover:underline cursor-pointer"
                      >
                        {tr("Edit →")}</button>
                    </div>
                  </div>
                ))}
                {col.list.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-[11px] text-slate-400">
                    {tr("No brands here")}</div>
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
                <th className="px-3 py-2 text-start">{tr("Brand")}</th>
                <th className="px-3 py-2 text-start">{tr("Slug")}</th>
                <th className="px-3 py-2 text-end">{tr("Parts")}</th>
                <th className="px-3 py-2 text-center">{tr("Top")}</th>
                <th className="px-3 py-2 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-1.5 font-mono text-slate-400">#{b.id}</td>
                  <td className="px-3 py-1.5 font-bold text-slate-900">{b.name}</td>
                  <td className="px-3 py-1.5 font-mono text-slate-500">{b.slug}</td>
                  <td className="px-3 py-1.5 text-end font-bold tabular-nums">{b.products_count}</td>
                  <td className="px-3 py-1.5 text-center">
                    <span className={`inline-block h-2 w-2 rounded-full ${b.top ? "bg-amber-500" : "bg-slate-300"}`} />
                  </td>
                  <td className="px-3 py-1.5 text-end">
                    <button
                      type="button"
                      onClick={() => openEditDrawer(b)}
                      className="me-2 font-bold text-sky-600 hover:underline cursor-pointer"
                    >
                      {tr("Edit")}</button>
                    <button
                      type="button"
                      onClick={() => confirmDelete(b)}
                      className="font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      {tr("Delete")}</button>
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
              {tr("Page")}{" "}<strong className="text-slate-800">{meta.current_page}</strong> of{" "}
              <strong className="text-slate-800">{meta.last_page}</strong> ({meta.total} {tr("brands)")}</span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <option value={24}>{tr("24 / page")}</option>
              <option value={50}>{tr("50 / page")}</option>
              <option value={100}>{tr("100 / page")}</option>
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
                {tr("Prev")}</button>
              <button
                type="button"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                {tr("Next")}</button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Brand Slide-Over Drawer (portaled to .admin-portal) */}
      <AdminSideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          editing ? tr("Edit Brand: {name}", { name: editing.name }) : tr("Add New Brand")
        }
        subtitle={tr("Upload official logo, set featured status, and configure SEO.")}
        widthClass="max-w-lg"
      >
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!form.name.trim()) {
                  await notifyError(tr("Brand name is required"), tr("Missing brand name"));
                  return;
                }
                const ok = await confirmAction({
                  title: editing ? tr("Save brand changes?") : tr("Create new brand?"),
                  text: editing
                    ? form.name.trim()
                    : tr("Brand \"{name}\" will be added to your catalog.", {
                        name: form.name.trim(),
                      }),
                  confirmButtonText: editing ? tr("Save Changes") : tr("Create Brand"),
                  icon: "question",
                });
                if (ok) saveMutation.mutate();
              }}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {tr("Brand Name")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder={tr("e.g. Bosch, Denso, Toyota Genuine, Brembo")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block font-bold text-slate-700">{tr("Brand Logo")}</label>
                  <MediaUploaderField
                    acceptType="image"
                    files={form.logo}
                    helperText={tr("PNG, SVG, or WebP with transparent background recommended")}
                    onChange={(files) => setForm((f) => ({ ...f, logo: files }))}
                  />
                </div>

                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <div className="font-bold text-slate-800">{tr("Top Featured Brand")}</div>
                    <div className="text-[11px] text-slate-500">{tr("Show in homepage top brands carousel")}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.top}
                    onChange={(e) => setForm((f) => ({ ...f, top: e.target.checked }))}
                    className="h-4 w-4 rounded accent-[var(--sg-red)]"
                  />
                </label>

                {editing && (
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">{tr("Slug")}</label>
                    <input
                      type="text"
                      value={form.slug}
                      onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                      className="h-9 w-full rounded-xl border border-slate-200 px-3 font-mono text-xs text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("Meta Title")}</label>
                  <input
                    type="text"
                    value={form.meta_title}
                    onChange={(e) => setForm((f) => ({ ...f, meta_title: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("Meta Description")}</label>
                  <textarea
                    rows={3}
                    value={form.meta_description}
                    onChange={(e) => setForm((f) => ({ ...f, meta_description: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editing ? tr("Save Changes") : tr("Create Brand")}
                </button>
              </div>
            </form>
      </AdminSideDrawer>
    </div>
  );
}
