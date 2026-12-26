"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  FileText,
  Globe,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

interface WebsitePageRow {
  id: number;
  type: string;
  title: string;
  title_ar: string;
  slug: string;
  content: string;
  content_ar: string;
  meta_title: string;
  meta_description: string;
  keywords: string;
  is_system: boolean;
  updated_at?: string;
}

const EMPTY_PAGE = {
  title: "",
  title_ar: "",
  slug: "",
  content: "",
  content_ar: "",
  meta_title: "",
  meta_description: "",
  keywords: "",
};

type ViewMode = "list" | "card";
type TypeFilter = "all" | "system" | "custom";

export default function WebsitePagesAdminPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [editing, setEditing] = useState<WebsitePageRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_PAGE);
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-pages"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ pages: WebsitePageRow[] }>>("/admin/website/pages")).data.data,
  });

  useEffect(() => {
    if (!creating && !editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCreating(false);
        setEditing(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [creating, editing]);

  const allPages = useMemo(() => data?.pages || [], [data]);
  const systemCount = useMemo(() => allPages.filter((p) => p.is_system).length, [allPages]);
  const customCount = allPages.length - systemCount;
  const bilingualCount = useMemo(() => allPages.filter((p) => Boolean(p.title_ar?.trim())).length, [allPages]);

  const pages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPages.filter((p) => {
      if (typeFilter === "system" && !p.is_system) return false;
      if (typeFilter === "custom" && p.is_system) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.title_ar || "").toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q)
      );
    });
  }, [allPages, search, typeFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_PAGE);
    setCreating(true);
  };

  const openEdit = (page: WebsitePageRow) => {
    setCreating(false);
    setEditing(page);
    setForm({
      title: page.title || "",
      title_ar: page.title_ar || "",
      slug: page.slug || "",
      content: page.content || "",
      content_ar: page.content_ar || "",
      meta_title: page.meta_title || "",
      meta_description: page.meta_description || "",
      keywords: page.keywords || "",
    });
  };

  const closeModal = () => {
    setCreating(false);
    setEditing(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiClient.put(`/admin/website/pages/${editing.id}`, form);
        notify.success(tr("Page updated successfully."));
      } else {
        await apiClient.post("/admin/website/pages", form);
        notify.success(tr("Page created successfully."));
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-website-pages"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      closeModal();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (page: WebsitePageRow) => {
    if (!confirm(tr("Delete page \"{title}\"?", { title: page.title }))) return;
    try {
      await apiClient.delete(`/admin/website/pages/${page.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-pages"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(tr("Page deleted."));
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={7} />;

  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        title={tr("Website Pages & CMS")}
        subtitle={
          tr("Manage system policy pages and custom bilingual CMS pages with clean SEO controls.")
        }
        badge={tr("{allPages} Pages", { allPages: allPages.length })}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#E31824] px-4 text-xs font-extrabold text-white shadow-xs hover:bg-[#B9121C] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {tr("Add New Page")}
          </button>
        }
      />
      <ContentTranslationsPanel embedded section="pages" />

      <StatStrip
        items={[
          { label: tr("Total Pages"), value: allPages.length, hint: tr("Published routes") },
          { label: tr("System Pages"), value: systemCount, hint: tr("Policy & core pages") },
          { label: tr("Custom CMS Pages"), value: customCount, tone: "danger", hint: tr("Custom landing pages") },
          { label: tr("Bilingual (AR)"), value: `${bilingualCount}/${allPages.length}`, tone: "success", hint: tr("Arabic title present") },
        ]}
      />

      {/* Filter & View Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={tr("Search by title, Arabic name, or slug...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-900 focus:border-[#E31824] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: "all", label: tr("All ({allPages})", { allPages: allPages.length }) },
                { id: "system", label: tr("System ({systemCount})", { systemCount: systemCount }) },
                { id: "custom", label: tr("Custom ({customCount})", { customCount: customCount }) },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                  typeFilter === f.id ? "bg-white text-slate-950 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                viewMode === "list" ? "bg-white text-[#E31824] shadow-2xs" : "text-slate-500"
              }`}
            >
              <List className="h-3.5 w-3.5" /> {tr("List")}</button>
            <button
              type="button"
              onClick={() => setViewMode("card")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                viewMode === "card" ? "bg-white text-[#E31824] shadow-2xs" : "text-slate-500"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> {tr("Cards")}</button>
          </div>
        </div>
      </div>

      {/* Pages List / Cards */}
      {pages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {tr("No pages match your filter.")}</div>
      ) : viewMode === "list" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs divide-y divide-slate-100">
          {pages.map((page) => {
            const href = page.type === "home_page" ? "/" : `/${page.slug}`;
            return (
              <div
                key={page.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      page.is_system
                        ? "border-slate-200 bg-slate-100 text-slate-700"
                        : "border-rose-200 bg-rose-50 text-[#E31824]"
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-slate-950">{page.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          page.is_system ? "bg-slate-100 text-slate-600" : "bg-rose-50 text-[#E31824]"
                        }`}
                      >
                        {page.is_system ? tr("System") : tr("Custom")}
                      </span>
                      {page.meta_title && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <Globe className="h-2.5 w-2.5" /> SEO
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="font-mono text-[11px] text-slate-600">{href}</span>
                      {page.title_ar && (
                        <span dir="rtl" className="text-slate-400">
                          {page.title_ar}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={href}
                    target="_blank"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {tr("Preview")}</Link>
                  <button
                    type="button"
                    onClick={() => openEdit(page)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-950 px-3 text-xs font-bold text-white hover:bg-[#E31824] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    {tr("Edit")}</button>
                  {!page.is_system && (
                    <button
                      type="button"
                      onClick={() => handleDelete(page)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                      title={tr("Delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pages.map((page) => {
            const href = page.type === "home_page" ? "/" : `/${page.slug}`;
            return (
              <div
                key={page.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        page.is_system ? "bg-slate-100 text-slate-600" : "bg-rose-50 text-[#E31824]"
                      }`}
                    >
                      {page.is_system ? tr("System Page") : tr("Custom CMS")}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{href}</span>
                  </div>
                  <h3 className="mt-3 text-sm font-black text-slate-950">{page.title}</h3>
                  {page.title_ar && (
                    <p dir="rtl" className="mt-0.5 text-xs font-semibold text-slate-500">
                      {page.title_ar}
                    </p>
                  )}
                  {page.meta_description && (
                    <p className="mt-2 line-clamp-2 text-xs text-slate-500">{page.meta_description}</p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <Link
                    href={href}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-[#E31824]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> {tr("Open Page")}</Link>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(page)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-slate-950 px-2.5 text-[11px] font-bold text-white hover:bg-[#E31824] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> {tr("Edit")}</button>
                    {!page.is_system && (
                      <button
                        type="button"
                        onClick={() => handleDelete(page)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {(creating || editing) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={closeModal}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-6 py-4 backdrop-blur-xs">
              <div>
                <h3 className="text-base font-black text-slate-950">
                  {editing ? tr("Edit Page: {title}", { title: editing.title }) : tr("Create New CMS Page")}
                </h3>
                <p className="text-xs text-slate-500">{tr("Bilingual content & search engine metadata")}</p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Title (English) *")}</label>
                  <input
                    required
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Title (Arabic)")}</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={form.title_ar}
                    onChange={(e) => setForm({ ...form, title_ar: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">{tr("URL Slug")}</label>
                <input
                  type="text"
                  dir="ltr"
                  disabled={Boolean(editing?.is_system)}
                  placeholder="about-us"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-xs disabled:bg-slate-100 focus:border-[#E31824] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Content (English)")}</label>
                  <textarea
                    rows={6}
                    value={form.content}
                    onChange={(e) => setForm({ ...form, content: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs leading-relaxed focus:border-[#E31824] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Content (Arabic)")}</label>
                  <textarea
                    rows={6}
                    dir="rtl"
                    value={form.content_ar}
                    onChange={(e) => setForm({ ...form, content_ar: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs leading-relaxed focus:border-[#E31824] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("SEO Meta Title")}</label>
                  <input
                    type="text"
                    value={form.meta_title}
                    onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-[#E31824] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Keywords")}</label>
                  <input
                    type="text"
                    value={form.keywords}
                    onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-[#E31824] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("SEO Meta Description")}</label>
                  <textarea
                    rows={2}
                    value={form.meta_description}
                    onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-[#E31824] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={closeModal}
                className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {tr("Cancel")}</button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#E31824] px-5 text-xs font-extrabold text-white hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? tr("Saving...") : editing ? tr("Update Page") : tr("Create Page")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
