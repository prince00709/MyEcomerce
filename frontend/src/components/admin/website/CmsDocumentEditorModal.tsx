"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Globe,
  History,
  Lock,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from "lucide-react";
import { TiptapDocumentCanvas, detectUnsupportedHtml } from "./TiptapDocumentCanvas";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { StorefrontCmsShell, type CmsPageStyleConfig } from "@/components/storefront/pages/StorefrontCmsShell";
import { enhanceCmsHtml } from "@/components/storefront/pages/StorefrontPolicyPage";
import { sanitizeCmsHtml } from "@/lib/sanitize-html";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export interface CmsAdminPageRow {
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
  meta_image?: string;
  meta_image_url?: string | null;
  style_config?: CmsPageStyleConfig | null;
  status?: "published" | "draft";
  draft_payload?: Record<string, unknown> | null;
  has_original_backup?: boolean;
  is_system: boolean;
  updated_at?: string;
}

interface PageRevisionItem {
  id: number;
  label: string;
  title: string;
  created_at: string;
}

type EditorLang = "en" | "bd" | "ar";
type PreviewDevice = "desktop" | "tablet" | "mobile";
type InspectorTab = "style" | "seo";

const HEADER_SWATCHES = [
  "#4F46E5",
  "#059669",
  "#EA580C",
  "#0284C7",
  "#7C3AED",
  "#D97706",
  "#E11D48",
  "#0891B2",
  "#0F172A",
];

const DRAFT_POLICY_OUTLINE = `<h2>1. Overview</h2><p>Explain the scope of this page for your store and how it applies to customers and sellers.</p><h2>2. Key Guidelines</h2><ul><li>Outline clear eligibility, timelines, and customer expectations.</li><li>Keep terms transparent and easy to scan.</li></ul><h2>3. Contact &amp; Support</h2><p>Questions? Reach out via our <a href="/contact-us">Contact Us</a> page.</p>`;

export function CmsDocumentEditorModal({
  page,
  onClose,
}: {
  page: CmsAdminPageRow | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const isEditing = Boolean(page);

  const [lang, setLang] = useState<EditorLang>("en");
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>("desktop");
  const [sourceMode, setSourceMode] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("style");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const [draftBannerDismissed, setDraftBannerDismissed] = useState(false);

  const [form, setForm] = useState({
    title: page?.title || "",
    title_bd: page?.title_bd || "",
    title_ar: page?.title_ar || "",
    slug: page?.slug || "",
    content: page?.content || "",
    content_bd: page?.content_bd || "",
    content_ar: page?.content_ar || "",
    meta_title: page?.meta_title || "",
    meta_description: page?.meta_description || "",
    keywords: page?.keywords || "",
    meta_image: page?.meta_image || "",
  });

  const [styleConfig, setStyleConfig] = useState<CmsPageStyleConfig>({
    header_color: page?.style_config?.header_color || "",
    banner_url: page?.style_config?.banner_url || "",
    layout_width: page?.style_config?.layout_width || "standard",
    animations_enabled: page?.style_config?.animations_enabled !== false,
  });

  const initialWarnings = useMemo(() => {
    const all = [
      ...detectUnsupportedHtml(page?.content || ""),
      ...detectUnsupportedHtml(page?.content_bd || ""),
      ...detectUnsupportedHtml(page?.content_ar || ""),
    ];
    return Array.from(new Set(all));
  }, [page?.content, page?.content_ar, page?.content_bd]);

  const hasSavedDraft = Boolean(page?.draft_payload && !draftBannerDismissed);

  // Version history query
  const { data: revisionsData, refetch: refetchRevisions } = useQuery({
    queryKey: ["admin-website-page-revisions", page?.id],
    enabled: Boolean(page?.id && historyOpen),
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<{ revisions: PageRevisionItem[]; has_original_backup: boolean }>>(
          `/admin/website/pages/${page!.id}/revisions`
        )
      ).data.data,
  });

  // Escape key closes modal (when history drawer and SweetAlert2 are closed)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.querySelector(".swal2-container")) return;
        if (historyOpen) setHistoryOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historyOpen, onClose]);

  // Debounced Autosave Draft for existing pages (2.5s after edit)
  const mountedRef = useRef(false);
  useEffect(() => {
    if (!page?.id) return;
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    const timer = window.setTimeout(async () => {
      setAutosaveStatus("saving");
      try {
        const res = await apiClient.post(`/admin/website/pages/${page.id}/draft`, {
          draft: { ...form, style_config: styleConfig },
        });
        setAutosaveStatus("saved");
        setLastAutosavedAt(res.data?.data?.saved_at || new Date().toISOString());
      } catch {
        setAutosaveStatus("idle");
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [form, styleConfig, page?.id]);

  const activeTitle = lang === "ar" ? form.title_ar : lang === "bd" ? form.title_bd : form.title;
  const activeContent = lang === "ar" ? form.content_ar : lang === "bd" ? form.content_bd : form.content;
  const activeDir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  const setActiveTitle = (val: string) => {
    if (lang === "ar") setForm((p) => ({ ...p, title_ar: val }));
    else if (lang === "bd") setForm((p) => ({ ...p, title_bd: val }));
    else setForm((p) => ({ ...p, title: val }));
  };

  const setActiveContent = (val: string) => {
    if (lang === "ar") setForm((p) => ({ ...p, content_ar: val }));
    else if (lang === "bd") setForm((p) => ({ ...p, content_bd: val }));
    else setForm((p) => ({ ...p, content: val }));
  };

  const handleRestoreDraft = async () => {
    const d = page?.draft_payload as Record<string, unknown> | undefined;
    if (!d) return;
    const ok = await confirmAction({
      title: tr("Restore autosaved draft?"),
      text: tr("Current editor content will be replaced with your autosaved draft."),
      confirmButtonText: tr("Yes, Restore Draft"),
      icon: "question",
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      title: typeof d.title === "string" ? d.title : prev.title,
      title_bd: typeof d.title_bd === "string" ? d.title_bd : prev.title_bd,
      title_ar: typeof d.title_ar === "string" ? d.title_ar : prev.title_ar,
      content: typeof d.content === "string" ? d.content : prev.content,
      content_bd: typeof d.content_bd === "string" ? d.content_bd : prev.content_bd,
      content_ar: typeof d.content_ar === "string" ? d.content_ar : prev.content_ar,
      meta_title: typeof d.meta_title === "string" ? d.meta_title : prev.meta_title,
      meta_description: typeof d.meta_description === "string" ? d.meta_description : prev.meta_description,
      keywords: typeof d.keywords === "string" ? d.keywords : prev.keywords,
      meta_image: typeof d.meta_image === "string" ? d.meta_image : prev.meta_image,
    }));
    if (d.style_config && typeof d.style_config === "object") {
      setStyleConfig((prev) => ({ ...prev, ...(d.style_config as CmsPageStyleConfig) }));
    }
    setDraftBannerDismissed(true);
    void notifySuccess(tr("Autosaved draft loaded"), tr("Review your draft and click Publish when ready."));
  };

  const handlePublish = async () => {
    if (!form.title.trim()) {
      await notifyError(tr("Please enter an English page title before publishing."));
      setLang("en");
      return;
    }

    const ok = await confirmAction(
      initialWarnings.length > 0 && isEditing
        ? {
            title: tr("Publish with original HTML backup?"),
            text: tr("We detected legacy or restricted markup in the original page. A full backup of the original HTML will be saved before publishing sanitized content."),
            confirmButtonText: tr("Yes, Backup & Publish"),
            icon: "warning",
          }
        : {
            title: isEditing ? tr("Publish page changes?") : tr("Create and publish this page?"),
            text: tr("Your sanitized content, style settings, and SEO metadata will go live on the storefront."),
            confirmButtonText: tr("Yes, Publish"),
            icon: "question",
          }
    );
    if (!ok) return;

    setPublishing(true);
    try {
      const payload = {
        ...form,
        style_config: styleConfig,
        status: "published",
        backup_original_html: initialWarnings.length > 0,
      };
      if (isEditing && page) {
        await apiClient.put(`/admin/website/pages/${page.id}`, payload);
        await notifySuccess(
          tr("Page published"),
          tr("Sanitized content, style settings, and SEO metadata are live on the storefront.")
        );
      } else {
        await apiClient.post("/admin/website/pages", payload);
        await notifySuccess(
          tr("Page created & published"),
          tr("Your new CMS page is now live on the storefront.")
        );
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-website-pages"] }),
        qc.invalidateQueries({ queryKey: ["bootstrap"] }),
      ]);
      onClose();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setPublishing(false);
    }
  };

  const handleRestoreRevision = async (rev: PageRevisionItem) => {
    if (!page?.id) return;
    const ok = await confirmAction({
      title: tr("Restore this version?"),
      text: tr('Restore "{label}" from {date}. The current version will also be saved in history.', {
        label: rev.label,
        date: new Date(rev.created_at).toLocaleString(),
      }),
      confirmButtonText: tr("Restore Version"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/website/pages/${page.id}/revisions/${rev.id}/restore`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-website-pages"] }),
        refetchRevisions(),
      ]);
      await notifySuccess(tr("Version restored"), tr("The selected revision is now live."));
      onClose();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // Preview data (uses exact same sanitizeCmsHtml + enhanceCmsHtml + StorefrontCmsShell as live storefront!)
  const previewSanitized = useMemo(() => sanitizeCmsHtml(activeContent || form.content), [activeContent, form.content]);
  const previewEnhanced = useMemo(() => enhanceCmsHtml(previewSanitized), [previewSanitized]);
  const previewTitle = activeTitle || form.title || tr("Untitled Page");

  const previewWidthClass =
    previewDevice === "mobile"
      ? "max-w-[390px]"
      : previewDevice === "tablet"
        ? "max-w-[768px]"
        : "max-w-full";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--admin-bg)]">
      {/* Sticky Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-2.5 shadow-2xs">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label={tr("Close editor")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-black text-[var(--admin-ink)]">
                {isEditing ? form.title || page?.title : tr("New CMS Document")}
              </span>
              {page?.is_system && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                  <Lock className="h-2.5 w-2.5" /> {tr("System Slug Protected")}
                </span>
              )}
              {isEditing && autosaveStatus !== "idle" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  {autosaveStatus === "saving"
                    ? tr("Saving draft...")
                    : tr("Draft saved {time}", {
                        time: lastAutosavedAt
                          ? new Date(lastAutosavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                          : "",
                      })}
                </span>
              )}
            </div>
            <p className="truncate font-mono text-[11px] text-[var(--admin-muted)]">
              /{form.slug || "new-page"}
            </p>
          </div>
        </div>

        {/* Center: EN / BD / AR Language Switcher + Edit / Live Preview Switch */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-xs">
            {(
              [
                { id: "en" as const, label: "English" },
                { id: "bd" as const, label: "বাংলা" },
                { id: "ar" as const, label: "العربية (RTL)" },
              ]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLang(item.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  lang === item.id
                    ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("edit")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                viewMode === "edit"
                  ? "bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              {tr("Document")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("preview")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                viewMode === "preview"
                  ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              <Eye className="h-3 w-3" /> {tr("Live Preview")}
            </button>
          </div>

          {viewMode === "preview" && (
            <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
              {(
                [
                  { id: "desktop" as const, icon: Monitor, label: tr("Desktop") },
                  { id: "tablet" as const, icon: Tablet, label: tr("Tablet") },
                  { id: "mobile" as const, icon: Smartphone, label: tr("Mobile") },
                ]
              ).map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.id}
                    type="button"
                    title={d.label}
                    onClick={() => setPreviewDevice(d.id)}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition cursor-pointer ${
                      previewDevice === d.id
                        ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                        : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: History, Style Panel Toggle, Publish */}
        <div className="flex flex-wrap items-center gap-2">
          {isEditing && (
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                historyOpen
                  ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                  : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)]"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tr("History")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowInspector((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
              showInspector
                ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)]"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{tr("Style & SEO")}</span>
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={() => void handlePublish()}
            className="admin-accent-btn inline-flex h-8 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-xs transition active:scale-[0.97] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {publishing ? tr("Publishing...") : tr("Publish")}
          </button>
        </div>
      </div>

      {/* Optional Warning & Autosaved Draft Banners */}
      {(hasSavedDraft || initialWarnings.length > 0) && (
        <div className="space-y-1.5 border-b border-[var(--admin-line)] bg-amber-50/90 px-4 py-2 text-xs text-amber-950">
          {hasSavedDraft && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                {tr("An unpublished autosaved draft is available for this page.")}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRestoreDraft}
                  className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                >
                  {tr("Restore Draft")}
                </button>
                <button
                  type="button"
                  onClick={() => setDraftBannerDismissed(true)}
                  className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                >
                  {tr("Dismiss")}
                </button>
              </div>
            </div>
          )}
          {initialWarnings.length > 0 && (
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <div>
                <span className="font-bold">{tr("Legacy Markup Notice:")}</span>{" "}
                {initialWarnings.join(" ")}{" "}
                <span className="font-semibold">
                  {tr("Original HTML will be backed up automatically on publish.")}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left/Center Canvas or Live Device Preview */}
        <div className="min-w-0 flex-1 overflow-y-auto">
          {viewMode === "edit" ? (
            <div>
              {/* Document Title Bar above A4 Canvas */}
              <div className="border-b border-[var(--admin-line)] bg-[var(--admin-card)] px-6 py-3">
                <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-3">
                  <input
                    type="text"
                    dir={activeDir}
                    value={activeTitle}
                    onChange={(e) => setActiveTitle(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? tr("Page Title (Arabic)...")
                        : lang === "bd"
                          ? tr("Page Title (Bangla)...")
                          : tr("Page Title (English)...")
                    }
                    className="min-w-[220px] flex-1 bg-transparent text-xl font-black text-[var(--admin-ink)] outline-none placeholder:text-[var(--admin-muted)]/60"
                  />
                  {!activeContent.trim() && (
                    <button
                      type="button"
                      onClick={() => setActiveContent(DRAFT_POLICY_OUTLINE)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)] cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {tr("Insert Starter Outline")}
                    </button>
                  )}
                </div>
              </div>

              <TiptapDocumentCanvas
                value={activeContent}
                onChange={setActiveContent}
                dir={activeDir}
                sourceMode={sourceMode}
                onToggleSourceMode={() => setSourceMode((v) => !v)}
              />
            </div>
          ) : (
            <div className="min-h-full bg-slate-200/75 p-4 sm:p-6">
              <div
                dir={activeDir}
                className={`mx-auto overflow-hidden rounded-3xl border border-slate-300 bg-[#FAF8F5] shadow-2xl transition-all duration-200 ${previewWidthClass}`}
              >
                <StorefrontCmsShell
                  slug={form.slug || "preview"}
                  title={previewTitle}
                  subtitle={form.meta_description}
                  bannerUrl={styleConfig.banner_url}
                  customHeaderColor={styleConfig.header_color}
                  containerWidth={styleConfig.layout_width || "standard"}
                  animationsEnabled={styleConfig.animations_enabled !== false}
                  headings={previewEnhanced.headings}
                  isPreview
                >
                  <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-10">
                    <div
                      className="cms-prose max-w-[70ch]"
                      dangerouslySetInnerHTML={{ __html: previewEnhanced.html }}
                    />
                  </article>
                </StorefrontCmsShell>
              </div>
            </div>
          )}
        </div>

        {/* Right Style & SEO Inspector Panel */}
        {showInspector && (
          <aside className="w-80 shrink-0 overflow-y-auto border-s border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:w-88">
            <div className="mb-4 grid grid-cols-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setInspectorTab("style")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-bold transition cursor-pointer ${
                  inspectorTab === "style"
                    ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                <Palette className="h-3.5 w-3.5" /> {tr("Style")}
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("seo")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-bold transition cursor-pointer ${
                  inspectorTab === "seo"
                    ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                <Globe className="h-3.5 w-3.5" /> {tr("Page & SEO")}
              </button>
            </div>

            {inspectorTab === "style" ? (
              <div className="space-y-5">
                {/* Header Color */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-xs font-extrabold text-[var(--admin-ink)]">
                      {tr("Header Accent Color")}
                    </label>
                    {styleConfig.header_color && (
                      <button
                        type="button"
                        onClick={() => setStyleConfig((p) => ({ ...p, header_color: "" }))}
                        className="text-[11px] font-bold text-[var(--admin-muted)] hover:text-rose-600 cursor-pointer"
                      >
                        {tr("Reset Default")}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {HEADER_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setStyleConfig((p) => ({ ...p, header_color: hex }))}
                        className={`h-7 w-7 rounded-full border-2 transition cursor-pointer ${
                          styleConfig.header_color === hex
                            ? "scale-110 border-slate-900 ring-2 ring-slate-900/20"
                            : "border-white shadow-xs hover:scale-105"
                        }`}
                        style={{ background: hex }}
                        aria-label={hex}
                      />
                    ))}
                    <input
                      type="color"
                      value={styleConfig.header_color || "#4F46E5"}
                      onChange={(e) => setStyleConfig((p) => ({ ...p, header_color: e.target.value }))}
                      className="h-7 w-7 cursor-pointer rounded-full border border-[var(--admin-line)] bg-transparent"
                      title={tr("Custom color")}
                    />
                  </div>
                </div>

                {/* Header Banner Image */}
                <div className="space-y-2 border-t border-[var(--admin-line)] pt-4">
                  <label className="block text-xs font-extrabold text-[var(--admin-ink)]">
                    {tr("Header Banner Image (Optional)")}
                  </label>
                  {styleConfig.banner_url ? (
                    <div className="relative overflow-hidden rounded-xl border border-[var(--admin-line)]">
                      <img
                        src={styleConfig.banner_url}
                        alt={tr("Header banner")}
                        className="h-24 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setStyleConfig((p) => ({ ...p, banner_url: "" }))}
                        className="absolute right-2 top-2 rounded-lg bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                      >
                        {tr("Remove")}
                      </button>
                    </div>
                  ) : null}
                  <ImagePickButton
                    label={tr("Choose Banner Image")}
                    onSelect={(file) => setStyleConfig((p) => ({ ...p, banner_url: file.url }))}
                  />
                </div>

                {/* Layout Width */}
                <div className="space-y-2 border-t border-[var(--admin-line)] pt-4">
                  <label className="block text-xs font-extrabold text-[var(--admin-ink)]">
                    {tr("Reading Layout Width")}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "narrow" as const, label: tr("Narrow") },
                        { id: "standard" as const, label: tr("Standard") },
                        { id: "wide" as const, label: tr("Wide") },
                      ]
                    ).map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setStyleConfig((p) => ({ ...p, layout_width: w.id }))}
                        className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                          (styleConfig.layout_width || "standard") === w.id
                            ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                            : "border-[var(--admin-line)] bg-[var(--admin-bg)]/50 text-[var(--admin-ink)]"
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scroll & Card Animations Toggle */}
                <div className="flex items-center justify-between gap-3 border-t border-[var(--admin-line)] pt-4">
                  <div>
                    <p className="text-xs font-extrabold text-[var(--admin-ink)]">
                      {tr("Scroll & Card Animations")}
                    </p>
                    <p className="text-[11px] text-[var(--admin-muted)]">
                      {tr("Header parallax, section reveal, and mouse-follow cards")}
                    </p>
                  </div>
                  <button
                    type="button"
                    dir="ltr"
                    role="switch"
                    aria-checked={styleConfig.animations_enabled !== false}
                    onClick={() =>
                      setStyleConfig((p) => ({
                        ...p,
                        animations_enabled: p.animations_enabled === false,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      styleConfig.animations_enabled !== false ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        styleConfig.animations_enabled !== false ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-[var(--admin-ink)]">
                    <span>{tr("URL Slug")}</span>
                    {page?.is_system && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                        <Lock className="h-3 w-3" /> {tr("Locked")}
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={Boolean(page?.is_system)}
                    placeholder="about-us"
                    value={form.slug}
                    onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3 font-mono text-xs text-[var(--admin-ink)] disabled:opacity-60 focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("SEO Meta Title")}
                  </label>
                  <input
                    type="text"
                    value={form.meta_title}
                    onChange={(e) => setForm((p) => ({ ...p, meta_title: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("SEO Meta Description")}
                  </label>
                  <textarea
                    rows={3}
                    value={form.meta_description}
                    onChange={(e) => setForm((p) => ({ ...p, meta_description: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2.5 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("Keywords")}
                  </label>
                  <input
                    type="text"
                    value={form.keywords}
                    onChange={(e) => setForm((p) => ({ ...p, keywords: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>

                <div className="space-y-2 border-t border-[var(--admin-line)] pt-3">
                  <label className="block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("Share Image (Open Graph)")}
                  </label>
                  {form.meta_image && (
                    <img
                      src={form.meta_image}
                      alt={tr("Share image")}
                      className="h-20 w-full rounded-xl border border-[var(--admin-line)] object-cover"
                    />
                  )}
                  <div className="flex items-center gap-2">
                    <ImagePickButton
                      label={tr("Select Share Image")}
                      onSelect={(file) => setForm((p) => ({ ...p, meta_image: file.url }))}
                    />
                    {form.meta_image && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, meta_image: "" }))}
                        className="text-[11px] font-bold text-rose-600 cursor-pointer"
                      >
                        {tr("Clear")}
                      </button>
                    )}
                  </div>
                </div>

                {/* Live SERP Snippet */}
                <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3">
                  <p className="truncate font-mono text-[10px] text-emerald-700">
                    /{form.slug || "new-page"}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-bold text-blue-700">
                    {form.meta_title || form.title || tr("Untitled Page")}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[var(--admin-muted)]">
                    {form.meta_description || tr("Add a concise meta description for search engines.")}
                  </p>
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Version History Slide-Over Drawer */}
        {historyOpen && isEditing && (
          <aside className="w-80 shrink-0 overflow-y-auto border-s border-[var(--admin-line)] bg-[var(--admin-card)] p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--admin-line)] pb-2.5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h3 className="text-xs font-black text-[var(--admin-ink)]">{tr("Version History")}</h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {revisionsData?.has_original_backup && (
              <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900">
                {tr("Original pre-editor HTML backup is safely stored on the server.")}
              </div>
            )}

            {(revisionsData?.revisions || []).length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--admin-muted)]">
                {tr("No previous versions yet. A version snapshot is created automatically each time you publish.")}
              </p>
            ) : (
              <div className="space-y-2">
                {(revisionsData?.revisions || []).map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3"
                  >
                    <p className="text-xs font-bold text-[var(--admin-ink)]">{rev.label}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                      {new Date(rev.created_at).toLocaleString()}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleRestoreRevision(rev)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> {tr("Restore")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
