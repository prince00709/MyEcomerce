"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Globe,
  Home,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { HomePageHubModal } from "@/components/admin/website/HomePageHubModal";
import {
  CmsDocumentEditorModal,
  type CmsAdminPageRow,
} from "@/components/admin/website/CmsDocumentEditorModal";
import { getHomepageLayoutSpec } from "@/config/homepage-layouts";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

type ViewMode = "list" | "card";
type TypeFilter = "all" | "system" | "custom";

export default function WebsitePagesAdminPage() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [editing, setEditing] = useState<CmsAdminPageRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [homeHubPage, setHomeHubPage] = useState<CmsAdminPageRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-pages"],
    staleTime: 60_000,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ pages: CmsAdminPageRow[] }>>("/admin/website/pages")).data.data,
  });

  const { data: selectHomepageData } = useQuery({
    queryKey: ["admin-website-select-homepage"],
    staleTime: 60_000,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ homepage_select: string }>>("/admin/website/select-homepage")).data.data,
  });
  const activeHomepageSpec = getHomepageLayoutSpec(selectHomepageData?.homepage_select || "metro");

  const allPages = useMemo(() => data?.pages || [], [data]);
  const systemCount = useMemo(() => allPages.filter((p) => p.is_system).length, [allPages]);
  const customCount = allPages.length - systemCount;
  const draftCount = useMemo(
    () => allPages.filter((p) => p.type !== "home_page" && /\[DRAFT/i.test(p.content || "")).length,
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
    setHomeHubPage(null);
    setEditing(null);
    setCreating(true);
  };

  const openEdit = (page: CmsAdminPageRow) => {
    if (page.type === "home_page") {
      setCreating(false);
      setEditing(null);
      setHomeHubPage(page);
      return;
    }
    setCreating(false);
    setHomeHubPage(null);
    setEditing(page);
  };

  const handleDelete = async (page: CmsAdminPageRow) => {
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

  if (isLoading) return <TableSkeleton rows={7} />;

  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        title={tr("Website Pages & CMS Studio")}
        subtitle={tr("Manage your Home Page Hub, system policy pages, and custom multilingual pages with the visual document editor.")}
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
            const isHome = page.type === "home_page";
            const isDraft = !isHome && /\[DRAFT/i.test(page.content || "");
            return (
              <div
                key={page.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-[var(--admin-bg)]/45"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      isHome
                        ? "border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                        : page.is_system
                          ? "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                          : "border-[var(--admin-accent-strong)]/25 bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    }`}
                  >
                    {isHome ? <Home className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-[var(--admin-ink)]">{page.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isHome
                            ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                            : page.is_system
                              ? "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                              : "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                        }`}
                      >
                        {isHome
                          ? tr("Homepage Hub · {theme}", { theme: activeHomepageSpec.name })
                          : page.is_system
                            ? tr("System")
                            : tr("Custom")}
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
                    {isHome ? <SlidersHorizontal className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
                    {isHome ? tr("Manage Hub") : tr("Edit")}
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
            const isHome = page.type === "home_page";
            const isDraft = !isHome && /\[DRAFT/i.test(page.content || "");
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
                          isHome
                            ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                            : page.is_system
                              ? "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                              : "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                        }`}
                      >
                        {isHome
                          ? tr("Homepage Hub · {theme}", { theme: activeHomepageSpec.name })
                          : page.is_system
                            ? tr("System Page")
                            : tr("Custom CMS")}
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
                      {isHome ? <SlidersHorizontal className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
                      {isHome ? tr("Manage Hub") : tr("Edit")}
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

      {/* HOME PAGE HUB MODAL */}
      {homeHubPage && (
        <HomePageHubModal homePage={homeHubPage} onClose={() => setHomeHubPage(null)} />
      )}

      {/* GOOGLE DOCS-STYLE TIPTAP DOCUMENT EDITOR */}
      {(creating || editing) && (
        <CmsDocumentEditorModal
          page={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
