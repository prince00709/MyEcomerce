"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  LayoutGrid,
  Megaphone,
  MessageSquareQuote,
  Plus,
  RefreshCw,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

interface HomepageSectionItem {
  id: number;
  key: string;
  title_en?: string | null;
  title_ar?: string | null;
  subtitle_en?: string | null;
  subtitle_ar?: string | null;
  sort_order: number;
  is_enabled: boolean;
  config?: {
    limit?: number;
    selected_ids?: number[];
    [key: string]: unknown;
  } | null;
}

interface TopBannerItem {
  id: number;
  badge_en?: string | null;
  badge_ar?: string | null;
  content: string;
  content_ar?: string | null;
  link?: string | null;
  sort_order?: number;
  is_active: boolean;
}

interface TestimonialItem {
  id: number;
  author_name_en: string;
  author_name_ar?: string | null;
  company_en?: string | null;
  company_ar?: string | null;
  role_en?: string | null;
  role_ar?: string | null;
  quote_en: string;
  quote_ar?: string | null;
  rating: number;
  is_active: boolean;
}

interface PartnerItem {
  id: number;
  name_en: string;
  name_ar?: string | null;
  logo?: string | null;
  url?: string | null;
  is_active: boolean;
}

interface HomepageAdminResponse {
  sections: HomepageSectionItem[];
  banners?: TopBannerItem[];
  top_banners?: TopBannerItem[];
  testimonials?: TestimonialItem[];
  partners?: PartnerItem[];
}

type TabKey = "sections" | "banners" | "testimonials" | "partners";

function ToggleSwitch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? "bg-emerald-500" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export default function AdminHomepageManagerPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>("sections");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Section inline editor state
  const [editingSectionId, setEditingSectionId] = useState<number | null>(null);
  const [sectionDraft, setSectionDraft] = useState<{
    title_en: string;
    title_ar: string;
    subtitle_en: string;
    subtitle_ar: string;
    limit: string;
  }>({ title_en: "", title_ar: "", subtitle_en: "", subtitle_ar: "", limit: "" });

  // New Banner form state
  const [bannerForm, setBannerForm] = useState({
    badge_en: "",
    badge_ar: "",
    content: "",
    content_ar: "",
    link: "/search",
  });

  // New Testimonial form state
  const [testimonialForm, setTestimonialForm] = useState({
    author_name_en: "",
    author_name_ar: "",
    company_en: "",
    role_en: "",
    quote_en: "",
    quote_ar: "",
    rating: "5",
  });

  // New Partner form state
  const [partnerForm, setPartnerForm] = useState({
    name_en: "",
    name_ar: "",
    url: "",
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ecomercenext-homepage"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<HomepageAdminResponse>>("/admin/ecomercenext/homepage")).data.data,
  });

  if (isLoading) return <TableSkeleton rows={10} />;

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm font-bold text-red-700">{tr("Failed to load homepage configuration.")}</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-4 text-xs font-bold text-white cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> {tr("Retry")}</button>
      </div>
    );
  }

  const sections = Array.isArray(data.sections) ? data.sections : [];
  const banners = Array.isArray(data.top_banners)
    ? data.top_banners
    : Array.isArray(data.banners)
      ? data.banners
      : [];
  const testimonials = Array.isArray(data.testimonials) ? data.testimonials : [];
  const partners = Array.isArray(data.partners) ? data.partners : [];

  const enabledCount = sections.filter((s) => s.is_enabled).length;
  const activeBannerCount = banners.filter((b) => b.is_active).length;

  const refreshAll = () => qc.invalidateQueries({ queryKey: ["admin-ecomercenext-homepage"] });

  const toggleSection = async (sec: HomepageSectionItem) => {
    setBusyId(`sec-toggle-${sec.id}`);
    try {
      const r = await apiClient.put(`/admin/ecomercenext/homepage/sections/${sec.id}`, {
        is_enabled: !sec.is_enabled,
      });
      notify.success(r.data.message || tr("Section updated"));
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const moveSection = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const reordered = [...sections];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);

    setBusyId(`sec-move-${moved.id}`);
    try {
      const r = await apiClient.post("/admin/ecomercenext/homepage/sections/reorder", {
        order: reordered.map((s) => s.id),
      });
      notify.success(r.data.message || tr("Order updated"));
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const startEditSection = (sec: HomepageSectionItem) => {
    if (editingSectionId === sec.id) {
      setEditingSectionId(null);
      return;
    }
    setEditingSectionId(sec.id);
    setSectionDraft({
      title_en: sec.title_en || "",
      title_ar: sec.title_ar || "",
      subtitle_en: sec.subtitle_en || "",
      subtitle_ar: sec.subtitle_ar || "",
      limit: sec.config && typeof sec.config.limit === "number" ? String(sec.config.limit) : "",
    });
  };

  const saveSectionDetails = async (sec: HomepageSectionItem) => {
    setBusyId(`sec-save-${sec.id}`);
    try {
      const nextConfig: Record<string, unknown> = { ...(sec.config || {}) };
      if (sectionDraft.limit.trim() !== "") {
        const parsed = Number(sectionDraft.limit);
        if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 24) {
          nextConfig.limit = Math.round(parsed);
        }
      }
      const r = await apiClient.put(`/admin/ecomercenext/homepage/sections/${sec.id}`, {
        title_en: sectionDraft.title_en.trim() || null,
        title_ar: sectionDraft.title_ar.trim() || null,
        subtitle_en: sectionDraft.subtitle_en.trim() || null,
        subtitle_ar: sectionDraft.subtitle_ar.trim() || null,
        config: nextConfig,
      });
      notify.success(r.data.message || tr("Homepage section saved"));
      setEditingSectionId(null);
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const createBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerForm.content.trim()) return;
    setBusyId("banner-create");
    try {
      const r = await apiClient.post("/admin/ecomercenext/homepage/banners", {
        badge_en: bannerForm.badge_en.trim() || null,
        badge_ar: bannerForm.badge_ar.trim() || null,
        content: bannerForm.content.trim(),
        content_ar: bannerForm.content_ar.trim() || null,
        link: bannerForm.link.trim() || null,
        is_active: true,
      });
      notify.success(r.data.message || tr("Announcement banner created"));
      setBannerForm({ badge_en: "", badge_ar: "", content: "", content_ar: "", link: "/search" });
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleBanner = async (banner: TopBannerItem) => {
    setBusyId(`banner-toggle-${banner.id}`);
    try {
      const r = await apiClient.put(`/admin/ecomercenext/homepage/banners/${banner.id}`, {
        is_active: !banner.is_active,
      });
      notify.success(r.data.message || tr("Banner status updated"));
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deleteBanner = async (id: number) => {
    setBusyId(`banner-del-${id}`);
    try {
      const r = await apiClient.delete(`/admin/ecomercenext/homepage/banners/${id}`);
      notify.success(r.data.message || tr("Banner deleted"));
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const createTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testimonialForm.author_name_en.trim() || !testimonialForm.quote_en.trim()) return;
    setBusyId("testimonial-create");
    try {
      const r = await apiClient.post("/admin/ecomercenext/homepage/testimonials", {
        author_name_en: testimonialForm.author_name_en.trim(),
        author_name_ar: testimonialForm.author_name_ar.trim() || null,
        company_en: testimonialForm.company_en.trim() || null,
        role_en: testimonialForm.role_en.trim() || null,
        quote_en: testimonialForm.quote_en.trim(),
        quote_ar: testimonialForm.quote_ar.trim() || null,
        rating: Number(testimonialForm.rating) || 5,
      });
      notify.success(r.data.message || tr("Testimonial added"));
      setTestimonialForm({
        author_name_en: "",
        author_name_ar: "",
        company_en: "",
        role_en: "",
        quote_en: "",
        quote_ar: "",
        rating: "5",
      });
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deleteTestimonial = async (id: number) => {
    setBusyId(`testimonial-del-${id}`);
    try {
      const r = await apiClient.delete(`/admin/ecomercenext/homepage/testimonials/${id}`);
      notify.success(r.data.message || tr("Testimonial deleted"));
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const createPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerForm.name_en.trim()) return;
    setBusyId("partner-create");
    try {
      const r = await apiClient.post("/admin/ecomercenext/homepage/partners", {
        name_en: partnerForm.name_en.trim(),
        name_ar: partnerForm.name_ar.trim() || null,
        url: partnerForm.url.trim() || null,
      });
      notify.success(r.data.message || tr("Partner added"));
      setPartnerForm({ name_en: "", name_ar: "", url: "" });
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deletePartner = async (id: number) => {
    setBusyId(`partner-del-${id}`);
    try {
      const r = await apiClient.delete(`/admin/ecomercenext/homepage/partners/${id}`);
      notify.success(r.data.message || tr("Partner deleted"));
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ key: TabKey; label: string; count: number; icon: React.ReactNode }> = [
    { key: "sections", label: tr("Homepage Sections"), count: sections.length, icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { key: "banners", label: tr("Announcement Banners"), count: banners.length, icon: <Megaphone className="h-3.5 w-3.5" /> },
    { key: "testimonials", label: tr("Testimonials"), count: testimonials.length, icon: <MessageSquareQuote className="h-3.5 w-3.5" /> },
    { key: "partners", label: tr("Business Partners"), count: partners.length, icon: <Building2 className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Homepage Sections & Banners Manager")}
        subtitle={tr("Reorder, edit, and toggle visibility of storefront homepage modules, promo announcement bars, testimonials, and partners in real time.")}
        badge={`${enabledCount}/${sections.length} Active`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold hover:border-[var(--sg-black)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tr("Refresh")}</button>
            <Link
              href="/"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-50 px-3 text-xs font-bold text-sky-700 hover:bg-sky-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Preview Storefront")}</Link>
          </div>
        }
      />
      <ContentTranslationsPanel embedded section="homepage_sections" />
<ContentTranslationsPanel embedded section="top_banners" />
<ContentTranslationsPanel embedded section="testimonials" />

      <StatStrip
        items={[
          { label: tr("Active Sections"), value: `${enabledCount} / ${sections.length}`, tone: "success" },
          { label: tr("Hidden Sections"), value: sections.length - enabledCount },
          { label: tr("Announcement Banners"), value: `${activeBannerCount} / ${banners.length}` },
          { label: tr("Testimonials & Partners"), value: `${testimonials.length} • ${partners.length}` },
        ]}
      />

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-[var(--sg-border)] bg-white p-1.5">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? "bg-[var(--sg-black)] text-white shadow-xs"
                  : "text-[var(--sg-muted)] hover:bg-[var(--sg-surface)] hover:text-[var(--sg-black)]"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  active ? "bg-white/20 text-white" : "bg-[var(--sg-surface)] text-[var(--sg-muted)]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Homepage Sections */}
      {activeTab === "sections" && (
        <div className="space-y-2.5">
          {sections.length === 0 ? (
            <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-8 text-center text-sm text-[var(--sg-muted)]">
              {tr("No homepage sections found in the database.")}</div>
          ) : (
            sections.map((sec, idx) => {
              const isExpanded = editingSectionId === sec.id;
              return (
                <div
                  key={sec.id}
                  className="rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xs transition hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-[var(--sg-surface)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--sg-ink)]">
                          #{sec.sort_order} • {sec.key}
                        </span>
                        <span className="text-sm font-black text-[var(--sg-black)]">
                          {sec.title_en || sec.key}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            sec.is_enabled
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {sec.is_enabled ? tr("Visible on Home") : tr("Hidden")}
                        </span>
                        {sec.config && typeof sec.config.limit === "number" && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            {tr("Limit:")}{" "}{sec.config.limit}
                          </span>
                        )}
                      </div>
                      {sec.title_ar && (
                        <div className="mt-1 text-xs text-[var(--sg-muted)]" dir="rtl">
                          {sec.title_ar}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] p-0.5">
                        <button
                          type="button"
                          disabled={idx === 0 || busyId !== null}
                          onClick={() => moveSection(idx, -1)}
                          aria-label={tr("Move {key} up", { key: sec.title_en || sec.key })}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sg-ink)] hover:bg-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sections.length - 1 || busyId !== null}
                          onClick={() => moveSection(idx, 1)}
                          aria-label={tr("Move {key} down", { key: sec.title_en || sec.key })}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sg-ink)] hover:bg-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => startEditSection(sec)}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold text-[var(--sg-ink)] hover:border-[var(--sg-black)] cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" /> {tr("Close")}</>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" /> {tr("Edit")}</>
                        )}
                      </button>

                      <ToggleSwitch
                        checked={sec.is_enabled}
                        disabled={busyId === `sec-toggle-${sec.id}`}
                        label={tr("Toggle {key}", { key: sec.title_en || sec.key })}
                        onChange={() => toggleSection(sec)}
                      />
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[var(--sg-border)] bg-[var(--sg-surface)]/50 p-4">
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--sg-muted)]">
                            {tr("Title (English)")}</label>
                          <input
                            type="text"
                            value={sectionDraft.title_en}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, title_en: e.target.value }))}
                            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--sg-muted)]">
                            {tr("Title (Arabic)")}</label>
                          <input
                            type="text"
                            dir="rtl"
                            value={sectionDraft.title_ar}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, title_ar: e.target.value }))}
                            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--sg-muted)]">
                            {tr("Subtitle (English)")}</label>
                          <input
                            type="text"
                            value={sectionDraft.subtitle_en}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, subtitle_en: e.target.value }))}
                            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--sg-muted)]">
                            {tr("Subtitle (Arabic)")}</label>
                          <input
                            type="text"
                            dir="rtl"
                            value={sectionDraft.subtitle_ar}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, subtitle_ar: e.target.value }))}
                            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
                          />
                        </div>
                        {sec.config && typeof sec.config.limit === "number" && (
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-[var(--sg-muted)]">
                              {tr("Items Display Limit (1–24)")}</label>
                            <input
                              type="number"
                              min={1}
                              max={24}
                              value={sectionDraft.limit}
                              onChange={(e) => setSectionDraft((d) => ({ ...d, limit: e.target.value }))}
                              className="h-9 w-36 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
                            />
                          </div>
                        )}
                      </div>
                      <div className="mt-3 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSectionId(null)}
                          className="h-8 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-black)] cursor-pointer"
                        >
                          {tr("Cancel")}</button>
                        <button
                          type="button"
                          disabled={busyId === `sec-save-${sec.id}`}
                          onClick={() => saveSectionDetails(sec)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[var(--sg-black)] px-4 text-xs font-bold text-white hover:bg-[var(--sg-red)] disabled:opacity-50 cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {tr("Save Section")}</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: Top Announcement Banners */}
      {activeTab === "banners" && (
        <div className="space-y-4">
          <form
            onSubmit={createBanner}
            className="rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs"
          >
            <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Add Top Announcement Banner")}</h2>
            <p className="mt-0.5 text-xs text-[var(--sg-muted)]">
              {tr("Displayed in the top promo bar across the storefront header.")}</p>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <input
                type="text"
                placeholder={tr("Badge EN (e.g. EXPRESS KSA)")}
                value={bannerForm.badge_en}
                onChange={(e) => setBannerForm((f) => ({ ...f, badge_en: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <input
                type="text"
                dir="rtl"
                placeholder="الشارة بالعربية (مثال: شحن سريع)"
                value={bannerForm.badge_ar}
                onChange={(e) => setBannerForm((f) => ({ ...f, badge_ar: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <input
                type="text"
                required
                placeholder={tr("Announcement message (English) *")}
                value={bannerForm.content}
                onChange={(e) => setBannerForm((f) => ({ ...f, content: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <input
                type="text"
                dir="rtl"
                placeholder="نص الإعلان (بالعربية)"
                value={bannerForm.content_ar}
                onChange={(e) => setBannerForm((f) => ({ ...f, content_ar: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <input
                type="text"
                placeholder={tr("Target link (e.g. /search)")}
                value={bannerForm.link}
                onChange={(e) => setBannerForm((f) => ({ ...f, link: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyId === "banner-create"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-black)] px-4 text-xs font-bold text-white hover:bg-[var(--sg-red)] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> {tr("Add Banner")}</button>
              </div>
            </div>
          </form>

          <div className="space-y-2.5">
            {banners.length === 0 ? (
              <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-8 text-center text-sm text-[var(--sg-muted)]">
                {tr("No top announcement banners configured yet.")}</div>
            ) : (
              banners.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {b.badge_en && (
                        <span className="rounded-md bg-[var(--sg-red)] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          {b.badge_en}
                        </span>
                      )}
                      <span className="text-sm font-bold text-[var(--sg-black)]">{b.content}</span>
                    </div>
                    {b.content_ar && (
                      <div className="mt-1 text-xs text-[var(--sg-muted)]" dir="rtl">
                        {b.content_ar}
                      </div>
                    )}
                    {b.link && (
                      <div className="mt-1 font-mono text-[11px] text-sky-700">{b.link}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <ToggleSwitch
                      checked={b.is_active}
                      disabled={busyId === `banner-toggle-${b.id}`}
                      label={tr("Toggle banner {id}", { id: b.id })}
                      onChange={() => toggleBanner(b)}
                    />
                    <button
                      type="button"
                      disabled={busyId === `banner-del-${b.id}`}
                      onClick={() => deleteBanner(b.id)}
                      aria-label={tr("Delete banner {id}", { id: b.id })}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Testimonials */}
      {activeTab === "testimonials" && (
        <div className="space-y-4">
          <form
            onSubmit={createTestimonial}
            className="rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs"
          >
            <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Add Customer / Workshop Testimonial")}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <input
                type="text"
                required
                placeholder={tr("Author name (English) *")}
                value={testimonialForm.author_name_en}
                onChange={(e) => setTestimonialForm((f) => ({ ...f, author_name_en: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <input
                type="text"
                dir="rtl"
                placeholder="اسم العميل (بالعربية)"
                value={testimonialForm.author_name_ar}
                onChange={(e) => setTestimonialForm((f) => ({ ...f, author_name_ar: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <input
                type="text"
                placeholder={tr("Company / Workshop (e.g. Al-Riyadh Auto Center)")}
                value={testimonialForm.company_en}
                onChange={(e) => setTestimonialForm((f) => ({ ...f, company_en: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={tr("Role (e.g. Fleet Manager)")}
                  value={testimonialForm.role_en}
                  onChange={(e) => setTestimonialForm((f) => ({ ...f, role_en: e.target.value }))}
                  className="h-9 flex-1 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
                />
                <select
                  value={testimonialForm.rating}
                  onChange={(e) => setTestimonialForm((f) => ({ ...f, rating: e.target.value }))}
                  className="h-9 w-24 rounded-xl border border-[var(--sg-border)] bg-white px-2 text-xs font-bold outline-none"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} {tr("Stars")}</option>
                  ))}
                </select>
              </div>
              <textarea
                required
                rows={2}
                placeholder={tr("Testimonial quote (English) *")}
                value={testimonialForm.quote_en}
                onChange={(e) => setTestimonialForm((f) => ({ ...f, quote_en: e.target.value }))}
                className="rounded-xl border border-[var(--sg-border)] p-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <textarea
                rows={2}
                dir="rtl"
                placeholder="نص التقييم (بالعربية)"
                value={testimonialForm.quote_ar}
                onChange={(e) => setTestimonialForm((f) => ({ ...f, quote_ar: e.target.value }))}
                className="rounded-xl border border-[var(--sg-border)] p-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={busyId === "testimonial-create"}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-black)] px-4 text-xs font-bold text-white hover:bg-[var(--sg-red)] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> {tr("Add Testimonial")}</button>
            </div>
          </form>

          <div className="grid gap-3 md:grid-cols-2">
            {testimonials.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-[var(--sg-black)]">{t.author_name_en}</div>
                      <div className="text-xs text-[var(--sg-muted)]">
                        {[t.role_en, t.company_en].filter(Boolean).join(" • ")}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: Math.min(5, Math.max(1, t.rating || 5)) }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--sg-ink)]">
                    &ldquo;{t.quote_en}&rdquo;
                  </p>
                  {t.quote_ar && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--sg-muted)]" dir="rtl">
                      {t.quote_ar}
                    </p>
                  )}
                </div>
                <div className="mt-3 flex justify-end border-t border-[var(--sg-border)] pt-2.5">
                  <button
                    type="button"
                    disabled={busyId === `testimonial-del-${t.id}`}
                    onClick={() => deleteTestimonial(t.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-[11px] font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> {tr("Delete")}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Business Partners */}
      {activeTab === "partners" && (
        <div className="space-y-4">
          <form
            onSubmit={createPartner}
            className="rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs"
          >
            <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Add Business Partner")}</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <input
                type="text"
                required
                placeholder={tr("Partner name (English) *")}
                value={partnerForm.name_en}
                onChange={(e) => setPartnerForm((f) => ({ ...f, name_en: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <input
                type="text"
                dir="rtl"
                placeholder="اسم الشريك (بالعربية)"
                value={partnerForm.name_ar}
                onChange={(e) => setPartnerForm((f) => ({ ...f, name_ar: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={tr("Website URL (optional)")}
                  value={partnerForm.url}
                  onChange={(e) => setPartnerForm((f) => ({ ...f, url: e.target.value }))}
                  className="h-9 flex-1 rounded-xl border border-[var(--sg-border)] px-3 text-xs outline-none focus:border-[var(--sg-black)]"
                />
                <button
                  type="submit"
                  disabled={busyId === "partner-create"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-black)] px-4 text-xs font-bold text-white hover:bg-[var(--sg-red)] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> {tr("Add")}</button>
              </div>
            </div>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {partners.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-black text-[var(--sg-black)]">{p.name_en}</div>
                  {p.name_ar && (
                    <div className="truncate text-xs text-[var(--sg-muted)]" dir="rtl">
                      {p.name_ar}
                    </div>
                  )}
                  {p.url && (
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 block truncate font-mono text-[11px] text-sky-700 hover:underline"
                    >
                      {p.url}
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busyId === `partner-del-${p.id}`}
                  onClick={() => deletePartner(p.id)}
                  aria-label={tr("Delete partner {name_en}", { name_en: p.name_en })}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
