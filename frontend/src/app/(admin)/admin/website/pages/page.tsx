"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Globe,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { sanitizeCmsHtml } from "@/lib/sanitize-html";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

interface WebsitePageRow {
  id: number;
  type: string;
  title: string;
  title_ar: string;
  title_bd?: string;
  slug: string;
  content: string;
  content_ar: string;
  content_bd?: string;
  meta_title: string;
  meta_description: string;
  keywords: string;
  is_system: boolean;
  updated_at?: string;
}

interface PageFormState {
  title: string;
  title_ar: string;
  title_bd: string;
  slug: string;
  content: string;
  content_ar: string;
  content_bd: string;
  meta_title: string;
  meta_description: string;
  keywords: string;
}

const EMPTY_PAGE: PageFormState = {
  title: "",
  title_ar: "",
  title_bd: "",
  slug: "",
  content: "",
  content_ar: "",
  content_bd: "",
  meta_title: "",
  meta_description: "",
  keywords: "",
};

const DRAFT_POLICY_SNIPPET = `<p><strong>[DRAFT POLICY TEMPLATE — Review and customize before publishing]</strong></p>
<h2>1. Overview</h2>
<p>Explain the scope of this policy for [Insert Store Legal Name] and how it applies to shoppers and sellers.</p>
<h2>2. Key Guidelines &amp; Eligibility</h2>
<ul>
  <li>[Insert specific eligibility criteria or marketplace standards]</li>
  <li>[Insert applicable timelines or documentation requirements]</li>
</ul>
<h2>3. Contact &amp; Updates</h2>
<p>Questions about this policy can be directed to [Insert Support Email] or [Insert Business Address].</p>`;

type ViewMode = "list" | "card";
type TypeFilter = "all" | "system" | "custom";
type EditorLang = "en" | "ar" | "bd";

export default function WebsitePagesAdminPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [editing, setEditing] = useState<WebsitePageRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<PageFormState>(EMPTY_PAGE);
  const [editorLang, setEditorLang] = useState<EditorLang>("en");
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-pages"],
    staleTime: 60_000,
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
  const draftCount = useMemo(
    () => allPages.filter((p) => /\[DRAFT/i.test(p.content || "")).length,
    [allPages]
  );

  const pages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPages.filter((p) => {
      if (typeFilter === "system" && !p.is_system) return false;
      if (typeFilter === "custom" && p.is_system) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.title_ar || "").toLowerCase().includes(q) ||
        (p.title_bd || "").toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q)
      );
    });
  }, [allPages, search, typeFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_PAGE);
    setEditorLang("en");
    setCreating(true);
  };

  const openEdit = (page: WebsitePageRow) => {
    setCreating(false);
    setEditing(page);
    setEditorLang("en");
    setForm({
      title: page.title || "",
      title_ar: page.title_ar || "",
      title_bd: page.title_bd || "",
      slug: page.slug || "",
      content: page.content || "",
      content_ar: page.content_ar || "",
      content_bd: page.content_bd || "",
      meta_title: page.meta_title || "",
      meta_description: page.meta_description || "",
      keywords: page.keywords || "",
    });
  };

  const closeModal = () => {
    setCreating(false);
    setEditing(null);
  };

  const handleInsertDraftTemplate = async () => {
    const activeContent =
      editorLang === "ar" ? form.content_ar : editorLang === "bd" ? form.content_bd : form.content;
    if (activeContent.trim()) {
      const ok = await confirmAction({
        title: tr("Append draft policy template?"),
        text: tr("The draft structure will be appended below your existing content without overwriting it."),
        confirmButtonText: tr("Append Draft"),
      });
      if (!ok) return;
    }
    if (editorLang === "ar") {
      setForm((prev) => ({
        ...prev,
        content_ar: prev.content_ar ? `${prev.content_ar}\n\n${DRAFT_POLICY_SNIPPET}` : DRAFT_POLICY_SNIPPET,
      }));
    } else if (editorLang === "bd") {
      setForm((prev) => ({
        ...prev,
        content_bd: prev.content_bd ? `${prev.content_bd}\n\n${DRAFT_POLICY_SNIPPET}` : DRAFT_POLICY_SNIPPET,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        content: prev.content ? `${prev.content}\n\n${DRAFT_POLICY_SNIPPET}` : DRAFT_POLICY_SNIPPET,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiClient.put(`/admin/website/pages/${editing.id}`, form);
        await notifySuccess(
          tr("Page updated"),
          tr("Sanitized content and SEO metadata are live on the storefront.")
        );
      } else {
        await apiClient.post("/admin/website/pages", form);
        await notifySuccess(
          tr("Page created"),
          tr("Your new CMS page has been published to the storefront.")
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-website-pages"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      closeModal();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (page: WebsitePageRow) => {
    const ok = await confirmAction({
      title: tr('Delete page "{title}"?', { title: page.title }),
      text: tr("This custom CMS page and its translations will be permanently deleted."),
      confirmButtonText: tr("Delete Page"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/website/pages/${page.id}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-pages"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      await notifySuccess(tr("Page deleted"), tr('"{title}" has been removed.', { title: page.title }));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const previewHtml = useMemo(() => {
    const raw =
      editorLang === "ar" ? form.content_ar || form.content : editorLang === "bd" ? form.content_bd || form.content : form.content;
    return sanitizeCmsHtml(raw);
  }, [editorLang, form.content, form.content_ar, form.content_bd]);

  const previewTitle =
    editorLang === "ar"
      ? form.title_ar || form.title
      : editorLang === "bd"
        ? form.title_bd || form.title
        : form.title;

  if (isLoading) return <TableSkeleton rows={7} />;

  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        title={tr("Website Pages & CMS Studio")}
        subtitle={tr("Manage system policy pages and custom multilingual CMS pages with sanitized HTML live preview and SEO controls.")}
        badge={tr("{allPages} Pages", { allPages: allPages.length })}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-xs transition active:scale-[0.97] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {tr("Add New Page")}
          </button>
        }
      />
      <ContentTranslationsPanel embedded section="pages" />

      <StatStrip
        items={[
          { label: tr("Total Pages"), value: allPages.length, hint: tr("Published storefront routes") },
          { label: tr("System Pages"), value: systemCount, hint: tr("Home, Contact & Policy pages") },
          { label: tr("Custom CMS"), value: customCount, hint: tr("Editable landing pages") },
          {
            label: tr("Draft Templates"),
            value: draftCount,
            tone: draftCount > 0 ? "warning" : "success",
            hint: draftCount > 0 ? tr("Review [Insert ...] placeholders") : tr("All customized"),
          },
        ]}
      />

      {/* Filter & View Switcher Bar */}
      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 shadow-2xs">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            type="text"
            placeholder={tr("Search by title, Arabic/Bangla name, or slug...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 pl-9 pr-3 text-xs font-medium text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:bg-[var(--admin-card)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-xs">
            {(
              [
                { id: "all", label: tr("All ({allPages})", { allPages: allPages.length }) },
                { id: "system", label: tr("System ({systemCount})", { systemCount }) },
                { id: "custom", label: tr("Custom ({customCount})", { customCount }) },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                  typeFilter === f.id
                    ? "bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-2xs"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition cursor-pointer ${
                viewMode === "list"
                  ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              <List className="h-3.5 w-3.5" /> {tr("List")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("card")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition cursor-pointer ${
                viewMode === "card"
                  ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> {tr("Cards")}
            </button>
          </div>
        </div>
      </div>

      {/* Pages List / Cards */}
      {pages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] p-10 text-center text-sm text-[var(--admin-muted)]">
          {tr("No pages match your filter.")}
        </div>
      ) : viewMode === "list" ? (
        <div className="admin-card divide-y divide-[var(--admin-line)] overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xs">
          {pages.map((page) => {
            const href = page.type === "home_page" ? "/" : `/${page.slug}`;
            const isDraft = /\[DRAFT/i.test(page.content || "");
            return (
              <div
                key={page.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-[var(--admin-bg)]/45"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      page.is_system
                        ? "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                        : "border-[var(--admin-accent-strong)]/25 bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-[var(--admin-ink)]">{page.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          page.is_system
                            ? "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                            : "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                        }`}
                      >
                        {page.is_system ? tr("System") : tr("Custom")}
                      </span>
                      {isDraft && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                          <AlertCircle className="h-2.5 w-2.5" /> {tr("Draft Template")}
                        </span>
                      )}
                      {page.meta_title && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <Globe className="h-2.5 w-2.5" /> SEO
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[var(--admin-muted)]">
                      <span className="font-mono text-[11px]">{href}</span>
                      {page.title_ar && (
                        <span dir="rtl" className="opacity-75">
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
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {tr("Preview")}
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEdit(page)}
                    className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-bold transition active:scale-[0.97] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    {tr("Edit")}
                  </button>
                  {!page.is_system && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(page)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 transition hover:bg-rose-500/20 active:scale-[0.97] cursor-pointer"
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
            const isDraft = /\[DRAFT/i.test(page.content || "");
            return (
              <div
                key={page.id}
                className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 shadow-2xs transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          page.is_system
                            ? "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                            : "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                        }`}
                      >
                        {page.is_system ? tr("System Page") : tr("Custom CMS")}
                      </span>
                      {isDraft && (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                          {tr("Draft")}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--admin-muted)]">{href}</span>
                  </div>
                  <h3 className="mt-3 text-sm font-black text-[var(--admin-ink)]">{page.title}</h3>
                  {page.title_ar && (
                    <p dir="rtl" className="mt-0.5 text-xs font-semibold text-[var(--admin-muted)]">
                      {page.title_ar}
                    </p>
                  )}
                  {page.meta_description && (
                    <p className="mt-2 line-clamp-2 text-xs text-[var(--admin-muted)]">{page.meta_description}</p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
                  <Link
                    href={href}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--admin-muted)] hover:text-[var(--admin-accent-strong)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> {tr("Open Page")}
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(page)}
                      className="admin-accent-btn inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold active:scale-[0.97] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> {tr("Edit")}
                    </button>
                    {!page.is_system && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(page)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer"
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

      {/* SPLIT-VIEW CREATE / EDIT MODAL WITH SANITIZED LIVE PREVIEW */}
      {(creating || editing) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={closeModal}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/80 px-6 py-4">
              <div>
                <h3 className="text-base font-black text-[var(--admin-ink)]">
                  {editing ? tr("Edit Page: {title}", { title: editing.title }) : tr("Create New CMS Page")}
                </h3>
                <p className="text-xs text-[var(--admin-muted)]">
                  {tr("Multilingual EN / AR / BD editor with live sanitized storefront preview and SEO snippet")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleInsertDraftTemplate()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)] active:scale-[0.97] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {tr("Insert Draft Outline")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowLivePreview((prev) => !prev)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                    showLivePreview
                      ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                      : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)]"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {showLivePreview ? tr("Preview: ON") : tr("Preview: OFF")}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className={`grid flex-1 overflow-y-auto ${showLivePreview ? "lg:grid-cols-12" : "grid-cols-1"}`}>
              {/* LEFT: EDITOR */}
              <div className={`space-y-4 p-6 ${showLivePreview ? "lg:col-span-7 lg:border-e lg:border-[var(--admin-line)]" : ""}`}>
                {/* Language Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-xs">
                    {(
                      [
                        { id: "en" as const, label: "English (EN)" },
                        { id: "ar" as const, label: "العربية (AR)" },
                        { id: "bd" as const, label: "বাংলা (BD)" },
                      ]
                    ).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setEditorLang(lang.id)}
                        className={`rounded-lg px-3 py-1 font-bold transition cursor-pointer ${
                          editorLang === lang.id
                            ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                            : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--admin-muted)]">
                    <FileCode2 className="h-3.5 w-3.5" />
                    {tr("HTML automatically sanitized on save")}
                  </span>
                </div>

                {editorLang === "en" && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Title (English) *")}</label>
                      <input
                        required
                        type="text"
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Content HTML (English)")}</label>
                      <textarea
                        rows={10}
                        value={form.content}
                        onChange={(e) => setForm({ ...form, content: e.target.value })}
                        placeholder="<h2>Section Heading</h2><p>Write clean policy or page content...</p>"
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {editorLang === "ar" && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Title (Arabic)")}</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={form.title_ar}
                        onChange={(e) => setForm({ ...form, title_ar: e.target.value })}
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Content HTML (Arabic)")}</label>
                      <textarea
                        rows={10}
                        dir="rtl"
                        value={form.content_ar}
                        onChange={(e) => setForm({ ...form, content_ar: e.target.value })}
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {editorLang === "bd" && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Title (Bangla)")}</label>
                      <input
                        type="text"
                        value={form.title_bd}
                        onChange={(e) => setForm({ ...form, title_bd: e.target.value })}
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Content HTML (Bangla)")}</label>
                      <textarea
                        rows={10}
                        value={form.content_bd}
                        onChange={(e) => setForm({ ...form, content_bd: e.target.value })}
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div className="grid gap-4 border-t border-[var(--admin-line)] pt-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("URL Slug")}</label>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={Boolean(editing?.is_system)}
                      placeholder="about-us"
                      value={form.slug}
                      onChange={(e) => setForm({ ...form, slug: e.target.value })}
                      className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 font-mono text-xs text-[var(--admin-ink)] disabled:opacity-60 focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("SEO Meta Title")}</label>
                    <input
                      type="text"
                      value={form.meta_title}
                      onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
                      className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Keywords")}</label>
                    <input
                      type="text"
                      value={form.keywords}
                      onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                      className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("SEO Meta Description")}</label>
                    <input
                      type="text"
                      value={form.meta_description}
                      onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                      className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* RIGHT: LIVE SANITIZED STOREFRONT PREVIEW & SEO SNIPPET */}
              {showLivePreview && (
                <div className="space-y-4 bg-[var(--admin-bg)]/55 p-6 lg:col-span-5">
                  <div>
                    <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                      {tr("Search Engine Snippet")}
                    </p>
                    <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                      <p className="truncate font-mono text-[11px] text-emerald-700">
                        /{form.slug || "new-page"}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-blue-700">
                        {form.meta_title || form.title || tr("Untitled Page")}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--admin-muted)]">
                        {form.meta_description || tr("Add a concise meta description to improve search click-through.")}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                      {tr("Live Sanitized Storefront Reading Preview")}
                    </p>
                    <div
                      dir={editorLang === "ar" ? "rtl" : "ltr"}
                      className="max-h-[420px] overflow-y-auto rounded-2xl border border-[var(--admin-line)] bg-white p-5 text-slate-800 shadow-2xs"
                    >
                      <h1 className="border-b border-slate-100 pb-3 text-lg font-black text-slate-950">
                        {previewTitle || tr("Page Heading")}
                      </h1>
                      {previewHtml ? (
                        <div
                          className="prose prose-sm mt-4 max-w-none prose-headings:font-bold prose-headings:text-slate-900 prose-a:text-indigo-600"
                          dangerouslySetInnerHTML={{ __html: previewHtml }}
                        />
                      ) : (
                        <p className="mt-4 text-xs text-slate-400">
                          {tr("Start typing content or insert a draft policy outline to preview it here.")}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/80 px-6 py-3.5">
              <button
                type="button"
                onClick={closeModal}
                className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 text-xs font-bold text-[var(--admin-ink)] hover:bg-[var(--admin-bg)] cursor-pointer"
              >
                {tr("Cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold active:scale-[0.97] disabled:opacity-60 cursor-pointer"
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
