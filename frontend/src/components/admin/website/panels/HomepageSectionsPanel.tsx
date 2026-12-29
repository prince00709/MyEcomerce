"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripVertical,
  LayoutGrid,
  Megaphone,
  MessageSquareQuote,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { ConnectedHomepageBanner, WebsiteSectionCard } from "@/components/admin/website/WebsiteSetupPrimitives";
import { getHomepageLayoutSpec, sectionUsedByTemplate } from "@/config/homepage-layouts";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";
import {
  SectionLivePreview,
  SectionMiniThumb,
  type CatalogMetaBrand,
  type CatalogMetaCategory,
  type CatalogMetaProduct,
  type CategoryShowcaseEntry,
} from "./SectionPreviewCard";
import { CategoryShowcaseBuilder, SectionCatalogPicker } from "./SectionCatalogPicker";

interface HomepageSectionItem {
  id: number;
  key: string;
  title_en?: string | null;
  title_ar?: string | null;
  title_bd?: string | null;
  subtitle_en?: string | null;
  subtitle_ar?: string | null;
  subtitle_bd?: string | null;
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
  homepage_select?: string;
  sections: HomepageSectionItem[];
  banners?: TopBannerItem[];
  top_banners?: TopBannerItem[];
  testimonials?: TestimonialItem[];
  partners?: PartnerItem[];
  catalog_meta?: {
    categories: CatalogMetaCategory[];
    brands: CatalogMetaBrand[];
    products: CatalogMetaProduct[];
    wholesale_products?: CatalogMetaProduct[];
    group_products?: CatalogMetaProduct[];
  };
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
      dir="ltr"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 active:scale-[0.97] disabled:opacity-50 ${
        checked ? "bg-emerald-500" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

const FIELD_CLS =
  "h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3 text-xs font-medium text-[var(--admin-ink)] outline-none transition focus:border-[var(--admin-accent-strong)] focus:bg-[var(--admin-card)]";

export default function AdminHomepageManagerPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>("sections");
  const [layoutScopeFilter, setLayoutScopeFilter] = useState<"all" | "active_layout">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Section inline editor (detailed dynamic configurator)
  const [editingSectionId, setEditingSectionId] = useState<number | null>(null);
  const [sectionDraft, setSectionDraft] = useState({
    title_en: "",
    title_ar: "",
    title_bd: "",
    subtitle_en: "",
    subtitle_ar: "",
    subtitle_bd: "",
    limit: "",
    badge: "",
    card_style: "elevated",
    layout_style: "grid",
    columns: "4",
    bg_tone: "default",
    hover_effect: "stretch_tilt",
    cta_label: "",
    cta_url: "",
    banner_image: "",
    source: "latest",
    selected_ids: [] as number[],
    category_showcases: [] as CategoryShowcaseEntry[],
  });

  // Banner add/edit state
  const [editingBannerId, setEditingBannerId] = useState<number | null>(null);
  const [bannerForm, setBannerForm] = useState({
    badge_en: "",
    badge_ar: "",
    content: "",
    content_ar: "",
    link: "/search",
  });

  // Testimonial add/edit state
  const [editingTestimonialId, setEditingTestimonialId] = useState<number | null>(null);
  const [testimonialForm, setTestimonialForm] = useState({
    author_name_en: "",
    author_name_ar: "",
    company_en: "",
    role_en: "",
    quote_en: "",
    quote_ar: "",
    rating: "5",
  });

  // Partner add/edit state
  const [editingPartnerId, setEditingPartnerId] = useState<number | null>(null);
  const partnerFormRef = React.useRef<HTMLDivElement>(null);
  const [partnerForm, setPartnerForm] = useState({
    name_en: "",
    name_ar: "",
    logo: "",
    url: "",
    is_active: true,
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ecomercenext-homepage"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<HomepageAdminResponse>>("/admin/ecomercenext/homepage")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const { data: selectData } = useQuery({
    queryKey: ["admin-website-select-homepage"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ homepage_select: string }>>("/admin/website/select-homepage")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const activeHomepageId = data?.homepage_select || selectData?.homepage_select || "metro";
  const layoutSpec = getHomepageLayoutSpec(activeHomepageId);

  const sections = useMemo(() => {
    const raw = Array.isArray(data?.sections) ? data.sections : [];
    return raw.filter((s) => !["vehicle_finder", "vehicle_manufacturers", "featured_garages"].includes(s.key));
  }, [data?.sections]);

  const displayedSections = useMemo(() => {
    if (layoutScopeFilter === "active_layout") {
      return sections.filter((s) => sectionUsedByTemplate(s.key, activeHomepageId));
    }
    return sections;
  }, [sections, layoutScopeFilter, activeHomepageId]);

  if (isLoading) return <TableSkeleton rows={10} />;

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-bold text-rose-700">{tr("Failed to load homepage sections.")}</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="admin-accent-btn mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> {tr("Retry")}
        </button>
      </div>
    );
  }

  const banners = Array.isArray(data.top_banners)
    ? data.top_banners
    : Array.isArray(data.banners)
      ? data.banners
      : [];
  const testimonials = Array.isArray(data.testimonials) ? data.testimonials : [];
  const partners = Array.isArray(data.partners) ? data.partners : [];

  const enabledCount = sections.filter((s) => s.is_enabled).length;
  const connectedCount = sections.filter((s) => sectionUsedByTemplate(s.key, activeHomepageId)).length;
  const activeBannerCount = banners.filter((b) => b.is_active).length;

  const refreshAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin-ecomercenext-homepage"] }),
      qc.invalidateQueries({ queryKey: ["bootstrap"] }),
      qc.invalidateQueries({ queryKey: ["homepage"] }),
    ]);
  };

  const toggleSection = async (sec: HomepageSectionItem) => {
    const next = !sec.is_enabled;
    const ok = await confirmAction({
      title: next
        ? tr("Show \"{name}\" on homepage?", { name: sec.title_en || sec.key })
        : tr("Hide \"{name}\" from homepage?", { name: sec.title_en || sec.key }),
      text: next
        ? tr("This section will become visible on layouts that include it.")
        : tr("This section will be hidden from the storefront homepage."),
      confirmButtonText: next ? tr("Show section") : tr("Hide section"),
      icon: next ? "question" : "warning",
      danger: !next,
    });
    if (!ok) return;

    setBusyId(`sec-toggle-${sec.id}`);
    try {
      const r = await apiClient.put(`/admin/ecomercenext/homepage/sections/${sec.id}`, {
        is_enabled: next,
      });
      await notifySuccess(tr("Section visibility updated"), r.data.message);
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const applyReorder = async (reordered: HomepageSectionItem[], movedId: number) => {
    const ok = await confirmAction({
      title: tr("Update homepage section order?"),
      text: tr("The storefront homepage will display sections in this new order."),
      confirmButtonText: tr("Yes, Reorder"),
      icon: "question",
    });
    if (!ok) return;
    setBusyId(`sec-move-${movedId}`);
    try {
      const r = await apiClient.post("/admin/ecomercenext/homepage/sections/reorder", {
        order: reordered.map((s) => s.id),
      });
      await notifySuccess(tr("Section order updated"), r.data.message);
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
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
    await applyReorder(reordered, moved.id);
  };

  const handleDropSection = async (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) {
      setDragIdx(null);
      return;
    }
    const reordered = [...sections];
    const [moved] = reordered.splice(dragIdx, 1);
    reordered.splice(targetIdx, 0, moved);
    setDragIdx(null);
    await applyReorder(reordered, moved.id);
  };

  const startEditSection = (sec: HomepageSectionItem) => {
    if (editingSectionId === sec.id) {
      setEditingSectionId(null);
      return;
    }
    const cfg = (sec.config || {}) as Record<string, unknown>;
    setEditingSectionId(sec.id);
    setSectionDraft({
      title_en: sec.title_en || "",
      title_ar: sec.title_ar || "",
      title_bd: sec.title_bd || "",
      subtitle_en: sec.subtitle_en || "",
      subtitle_ar: sec.subtitle_ar || "",
      subtitle_bd: sec.subtitle_bd || "",
      limit: typeof cfg.limit === "number" ? String(cfg.limit) : "",
      badge: typeof cfg.badge === "string" ? cfg.badge : "",
      card_style: typeof cfg.card_style === "string" ? cfg.card_style : "elevated",
      layout_style: typeof cfg.layout_style === "string" ? cfg.layout_style : "grid",
      columns: typeof cfg.columns === "number" || typeof cfg.columns === "string" ? String(cfg.columns) : "4",
      bg_tone: typeof cfg.bg_tone === "string" ? cfg.bg_tone : "default",
      hover_effect: typeof cfg.hover_effect === "string" ? cfg.hover_effect : "stretch_tilt",
      cta_label: typeof cfg.cta_label === "string" ? cfg.cta_label : "",
      cta_url: typeof cfg.cta_url === "string" ? cfg.cta_url : "",
      banner_image: typeof cfg.banner_image === "string" ? cfg.banner_image : "",
      source: typeof cfg.source === "string" ? cfg.source : "latest",
      selected_ids: Array.isArray(cfg.selected_ids)
        ? cfg.selected_ids.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
        : [],
      category_showcases: Array.isArray(cfg.categories)
        ? (cfg.categories as CategoryShowcaseEntry[])
        : [],
    });
  };

  const saveSectionDetails = async (sec: HomepageSectionItem) => {
    const ok = await confirmAction({
      title: tr("Save changes to \"{name}\"?", { name: sec.title_en || sec.key }),
      text: tr("Updated headings, dynamic design style, columns, and hover motion will reflect live on the storefront."),
      confirmButtonText: tr("Save section"),
      icon: "question",
    });
    if (!ok) return;

    setBusyId(`sec-save-${sec.id}`);
    try {
      const nextConfig: Record<string, unknown> = {
        ...(sec.config || {}),
        badge: sectionDraft.badge.trim() || null,
        card_style: sectionDraft.card_style,
        layout_style: sectionDraft.layout_style,
        columns: Math.min(6, Math.max(2, Number(sectionDraft.columns) || 4)),
        bg_tone: sectionDraft.bg_tone,
        hover_effect: sectionDraft.hover_effect,
        cta_label: sectionDraft.cta_label.trim() || null,
        cta_url: sectionDraft.cta_url.trim() || null,
        banner_image: sectionDraft.banner_image.trim() || null,
        source: sectionDraft.source || "latest",
        selected_ids:
          sec.key === "category_product_showcase"
            ? sectionDraft.category_showcases.map((c) => c.category_id)
            : sectionDraft.selected_ids,
        ...(sec.key === "category_product_showcase"
          ? { categories: sectionDraft.category_showcases }
          : {}),
      };
      if (sectionDraft.limit.trim() !== "") {
        const parsed = Number(sectionDraft.limit);
        if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 24) {
          nextConfig.limit = Math.round(parsed);
        }
      }
      const r = await apiClient.put(`/admin/ecomercenext/homepage/sections/${sec.id}`, {
        title_en: sectionDraft.title_en.trim() || null,
        title_ar: sectionDraft.title_ar.trim() || null,
        title_bd: sectionDraft.title_bd.trim() || null,
        subtitle_en: sectionDraft.subtitle_en.trim() || null,
        subtitle_ar: sectionDraft.subtitle_ar.trim() || null,
        subtitle_bd: sectionDraft.subtitle_bd.trim() || null,
        config: nextConfig,
      });
      await notifySuccess(tr("Homepage section saved"), r.data.message);
      setEditingSectionId(null);
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // --- Banners CRUD ---
  const resetBannerForm = () => {
    setEditingBannerId(null);
    setBannerForm({ badge_en: "", badge_ar: "", content: "", content_ar: "", link: "/search" });
  };

  const submitBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerForm.content.trim()) return;
    const isEdit = editingBannerId !== null;
    const ok = await confirmAction({
      title: isEdit ? tr("Update announcement banner?") : tr("Add announcement banner?"),
      text: bannerForm.content.trim(),
      confirmButtonText: isEdit ? tr("Update banner") : tr("Add banner"),
      icon: "question",
    });
    if (!ok) return;

    setBusyId("banner-submit");
    try {
      const payload = {
        badge_en: bannerForm.badge_en.trim() || null,
        badge_ar: bannerForm.badge_ar.trim() || null,
        content: bannerForm.content.trim(),
        content_ar: bannerForm.content_ar.trim() || null,
        link: bannerForm.link.trim() || null,
        is_active: true,
      };
      if (isEdit) {
        await apiClient.put(`/admin/ecomercenext/homepage/banners/${editingBannerId}`, payload);
        await notifySuccess(tr("Announcement banner updated"));
      } else {
        await apiClient.post("/admin/ecomercenext/homepage/banners", payload);
        await notifySuccess(tr("Announcement banner added"));
      }
      resetBannerForm();
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleBanner = async (banner: TopBannerItem) => {
    const next = !banner.is_active;
    const ok = await confirmAction({
      title: next ? tr("Activate announcement banner?") : tr("Pause announcement banner?"),
      confirmButtonText: next ? tr("Activate") : tr("Pause"),
      icon: next ? "question" : "warning",
      danger: !next,
    });
    if (!ok) return;

    setBusyId(`banner-toggle-${banner.id}`);
    try {
      await apiClient.put(`/admin/ecomercenext/homepage/banners/${banner.id}`, { is_active: next });
      await notifySuccess(next ? tr("Banner activated") : tr("Banner paused"));
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deleteBanner = async (banner: TopBannerItem) => {
    const ok = await confirmAction({
      title: tr("Delete announcement banner?"),
      text: banner.content,
      confirmButtonText: tr("Delete banner"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;

    setBusyId(`banner-del-${banner.id}`);
    try {
      await apiClient.delete(`/admin/ecomercenext/homepage/banners/${banner.id}`);
      if (editingBannerId === banner.id) resetBannerForm();
      await notifySuccess(tr("Announcement banner deleted"));
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // --- Testimonials CRUD ---
  const resetTestimonialForm = () => {
    setEditingTestimonialId(null);
    setTestimonialForm({
      author_name_en: "",
      author_name_ar: "",
      company_en: "",
      role_en: "",
      quote_en: "",
      quote_ar: "",
      rating: "5",
    });
  };

  const submitTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testimonialForm.author_name_en.trim() || !testimonialForm.quote_en.trim()) return;
    const isEdit = editingTestimonialId !== null;
    const ok = await confirmAction({
      title: isEdit ? tr("Update customer testimonial?") : tr("Add customer testimonial?"),
      text: testimonialForm.author_name_en.trim(),
      confirmButtonText: isEdit ? tr("Save testimonial") : tr("Add testimonial"),
      icon: "question",
    });
    if (!ok) return;

    setBusyId("testimonial-submit");
    try {
      const payload = {
        author_name_en: testimonialForm.author_name_en.trim(),
        author_name_ar: testimonialForm.author_name_ar.trim() || null,
        company_en: testimonialForm.company_en.trim() || null,
        role_en: testimonialForm.role_en.trim() || null,
        quote_en: testimonialForm.quote_en.trim(),
        quote_ar: testimonialForm.quote_ar.trim() || null,
        rating: Number(testimonialForm.rating) || 5,
      };
      if (isEdit) {
        await apiClient.put(`/admin/ecomercenext/homepage/testimonials/${editingTestimonialId}`, payload);
        await notifySuccess(tr("Testimonial updated"));
      } else {
        await apiClient.post("/admin/ecomercenext/homepage/testimonials", payload);
        await notifySuccess(tr("Testimonial added"));
      }
      resetTestimonialForm();
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deleteTestimonial = async (item: TestimonialItem) => {
    const ok = await confirmAction({
      title: tr("Delete testimonial from \"{name}\"?", { name: item.author_name_en }),
      confirmButtonText: tr("Delete testimonial"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;

    setBusyId(`testimonial-del-${item.id}`);
    try {
      await apiClient.delete(`/admin/ecomercenext/homepage/testimonials/${item.id}`);
      if (editingTestimonialId === item.id) resetTestimonialForm();
      await notifySuccess(tr("Testimonial deleted"));
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  // --- Partners CRUD ---
  const resetPartnerForm = () => {
    setEditingPartnerId(null);
    setPartnerForm({ name_en: "", name_ar: "", logo: "", url: "", is_active: true });
  };

  const submitPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerForm.name_en.trim()) return;
    const isEdit = editingPartnerId !== null;
    const ok = await confirmAction({
      title: isEdit ? tr("Update partner \"{name}\"?", { name: partnerForm.name_en.trim() }) : tr("Add partner \"{name}\"?", { name: partnerForm.name_en.trim() }),
      confirmButtonText: isEdit ? tr("Save partner") : tr("Add partner"),
      icon: "question",
    });
    if (!ok) return;

    setBusyId("partner-submit");
    try {
      const payload = {
        name_en: partnerForm.name_en.trim(),
        name_ar: partnerForm.name_ar.trim() || null,
        logo: partnerForm.logo.trim() || null,
        url: partnerForm.url.trim() || null,
        is_active: partnerForm.is_active,
      };
      if (isEdit) {
        await apiClient.put(`/admin/ecomercenext/homepage/partners/${editingPartnerId}`, payload);
        await notifySuccess(tr("Partner updated"));
      } else {
        await apiClient.post("/admin/ecomercenext/homepage/partners", payload);
        await notifySuccess(tr("Partner added"));
      }
      resetPartnerForm();
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deletePartner = async (p: PartnerItem) => {
    const ok = await confirmAction({
      title: tr("Delete partner \"{name}\"?", { name: p.name_en }),
      confirmButtonText: tr("Delete partner"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;

    setBusyId(`partner-del-${p.id}`);
    try {
      await apiClient.delete(`/admin/ecomercenext/homepage/partners/${p.id}`);
      if (editingPartnerId === p.id) resetPartnerForm();
      await notifySuccess(tr("Partner deleted"));
      await refreshAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ key: TabKey; label: string; count: number; icon: React.ReactNode }> = [
    { key: "sections", label: tr("Homepage Sections"), count: sections.length, icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { key: "banners", label: tr("Announcement Banners"), count: banners.length, icon: <Megaphone className="h-3.5 w-3.5" /> },
    { key: "testimonials", label: tr("Testimonials"), count: testimonials.length, icon: <MessageSquareQuote className="h-3.5 w-3.5" /> },
    { key: "partners", label: tr("Brand Partners"), count: partners.length, icon: <Building2 className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Homepage Sections & Banners Studio")}
        subtitle={tr("Reorder, customize, and toggle storefront sections connected directly to your currently active homepage layout.")}
        badge={`${enabledCount}/${sections.length} Active`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-ink)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tr("Refresh")}
            </button>
            <Link
              href="/"
              target="_blank"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Preview Storefront")}
            </Link>
          </div>
        }
      />

      <ConnectedHomepageBanner homepageSelect={activeHomepageId} currentPage="sections" />

      <ContentTranslationsPanel embedded section="homepage_sections" />
      <ContentTranslationsPanel embedded section="top_banners" />
      <ContentTranslationsPanel embedded section="testimonials" />

      <StatStrip
        items={[
          { label: tr("Active Sections"), value: `${enabledCount} / ${sections.length}`, tone: "success" },
          { label: tr("Used by {name}", { name: layoutSpec.name.split("—")[0].trim() }), value: `${connectedCount} sections` },
          { label: tr("Announcement Banners"), value: `${activeBannerCount} / ${banners.length}` },
          { label: tr("Reviews & Partners"), value: `${testimonials.length} • ${partners.length}` },
        ]}
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1.5 shadow-2xs">
        <div className="flex flex-wrap gap-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition active:scale-[0.97] cursor-pointer ${
                  active
                    ? "admin-accent-btn shadow-xs"
                    : "text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    active ? "bg-white/20 text-white" : "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === "sections" && (
          <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setLayoutScopeFilter("all")}
              className={`rounded-lg px-2.5 py-1 font-bold transition cursor-pointer ${
                layoutScopeFilter === "all"
                  ? "bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              {tr("All ({n})", { n: sections.length })}
            </button>
            <button
              type="button"
              onClick={() => setLayoutScopeFilter("active_layout")}
              className={`rounded-lg px-2.5 py-1 font-bold transition cursor-pointer ${
                layoutScopeFilter === "active_layout"
                  ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              {tr("Used in Active Layout ({n})", { n: connectedCount })}
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: SECTIONS */}
      {activeTab === "sections" && (
        <div className="space-y-2.5">
          {displayedSections.map((sec, idx) => {
            const isExpanded = editingSectionId === sec.id;
            const inActiveLayout = sectionUsedByTemplate(sec.key, activeHomepageId);
            const fullIdx = sections.findIndex((s) => s.id === sec.id);

            return (
              <div
                key={sec.id}
                draggable={layoutScopeFilter === "all"}
                onDragStart={() => setDragIdx(fullIdx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void handleDropSection(fullIdx)}
                className={`admin-card rounded-2xl border bg-[var(--admin-card)] shadow-2xs transition ${
                  inActiveLayout ? "border-[var(--admin-line)]" : "border-[var(--admin-line)]/70 opacity-85"
                } ${dragIdx === fullIdx ? "opacity-40" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    {layoutScopeFilter === "all" && (
                      <span className="mt-2 cursor-grab text-[var(--admin-muted)] active:cursor-grabbing">
                        <GripVertical className="h-4 w-4" />
                      </span>
                    )}
                    <SectionMiniThumb
                      sectionKey={sec.key}
                      bgTone={typeof sec.config?.bg_tone === "string" ? sec.config.bg_tone : undefined}
                      enabled={sec.is_enabled}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-[var(--admin-bg)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--admin-ink)]">
                          #{sec.sort_order} · {sec.key}
                        </span>
                        <span className="text-sm font-black text-[var(--admin-ink)]">
                          {sec.title_en || sec.key}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            sec.is_enabled ? "bg-emerald-500/12 text-emerald-700" : "bg-slate-200/70 text-slate-600"
                          }`}
                        >
                          {sec.is_enabled ? tr("Visible") : tr("Hidden")}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            inActiveLayout
                              ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                              : "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                          }`}
                        >
                          {inActiveLayout
                            ? tr("In {name}", { name: layoutSpec.name.split("—")[0].trim() })
                            : tr("Other layouts")}
                        </span>
                        {sec.config && typeof sec.config.limit === "number" && (
                          <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            {tr("Limit:")} {sec.config.limit}
                          </span>
                        )}
                        {sec.config && typeof sec.config.card_style === "string" && (
                          <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10px] font-bold capitalize text-indigo-700">
                            {String(sec.config.card_style).replace("_", " ")}
                          </span>
                        )}
                        {sec.config && typeof sec.config.columns === "number" && (
                          <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                            {sec.config.columns} {tr("cols")}
                          </span>
                        )}
                      </div>
                      {sec.title_ar && (
                        <div className="mt-1 text-xs text-[var(--admin-muted)]" dir="rtl">
                          {sec.title_ar}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
                      <button
                        type="button"
                        disabled={fullIdx <= 0 || busyId !== null}
                        onClick={() => void moveSection(fullIdx, -1)}
                        aria-label={tr("Move up")}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--admin-ink)] hover:bg-[var(--admin-card)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={fullIdx >= sections.length - 1 || busyId !== null}
                        onClick={() => void moveSection(fullIdx, 1)}
                        aria-label={tr("Move down")}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--admin-ink)] hover:bg-[var(--admin-card)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => startEditSection(sec)}
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-ink)] cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      {isExpanded ? tr("Close") : tr("Edit")}
                    </button>

                    <ToggleSwitch
                      checked={sec.is_enabled}
                      disabled={busyId === `sec-toggle-${sec.id}`}
                      label={tr("Toggle {key}", { key: sec.title_en || sec.key })}
                      onChange={() => void toggleSection(sec)}
                    />
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4 space-y-3">
                    <div className="grid gap-3 md:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Title (English)")}</label>
                        <input
                          type="text"
                          value={sectionDraft.title_en}
                          onChange={(e) => setSectionDraft((d) => ({ ...d, title_en: e.target.value }))}
                          className={FIELD_CLS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Title (Arabic)")}</label>
                        <input
                          type="text"
                          dir="rtl"
                          value={sectionDraft.title_ar}
                          onChange={(e) => setSectionDraft((d) => ({ ...d, title_ar: e.target.value }))}
                          className={FIELD_CLS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Title (Bangla)")}</label>
                        <input
                          type="text"
                          value={sectionDraft.title_bd}
                          onChange={(e) => setSectionDraft((d) => ({ ...d, title_bd: e.target.value }))}
                          className={FIELD_CLS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Subtitle (English)")}</label>
                        <input
                          type="text"
                          value={sectionDraft.subtitle_en}
                          onChange={(e) => setSectionDraft((d) => ({ ...d, subtitle_en: e.target.value }))}
                          className={FIELD_CLS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Subtitle (Arabic)")}</label>
                        <input
                          type="text"
                          dir="rtl"
                          value={sectionDraft.subtitle_ar}
                          onChange={(e) => setSectionDraft((d) => ({ ...d, subtitle_ar: e.target.value }))}
                          className={FIELD_CLS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Item Limit (1–24)")}</label>
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={sectionDraft.limit}
                          onChange={(e) => setSectionDraft((d) => ({ ...d, limit: e.target.value }))}
                          placeholder="8"
                          className={FIELD_CLS}
                        />
                      </div>
                    </div>

                    {/* Dynamic Design & Layout Controls */}
                    <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 space-y-3">
                      <div className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                        {tr("Dynamic Design, Layout & Hover Motion")}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Card Style")}</label>
                          <select
                            value={sectionDraft.card_style}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, card_style: e.target.value }))}
                            className={FIELD_CLS}
                          >
                            <option value="elevated">{tr("Elevated Modern")}</option>
                            <option value="glass">{tr("Liquid Glass")}</option>
                            <option value="minimal">{tr("Minimal Editorial")}</option>
                            <option value="dark_studio">{tr("Dark Studio")}</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Layout Mode")}</label>
                          <select
                            value={sectionDraft.layout_style}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, layout_style: e.target.value }))}
                            className={FIELD_CLS}
                          >
                            <option value="grid">{tr("Responsive Grid")}</option>
                            <option value="bento">{tr("Bento Showcase")}</option>
                            <option value="split">{tr("Split Feature")}</option>
                            <option value="carousel">{tr("Horizontal Strip")}</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Desktop Columns")}</label>
                          <select
                            value={sectionDraft.columns}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, columns: e.target.value }))}
                            className={FIELD_CLS}
                          >
                            <option value="3">{tr("3 Columns (Editorial)")}</option>
                            <option value="4">{tr("4 Columns (Balanced)")}</option>
                            <option value="5">{tr("5 Columns (Compact)")}</option>
                            <option value="6">{tr("6 Columns (Dense)")}</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Background Tone")}</label>
                          <select
                            value={sectionDraft.bg_tone}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, bg_tone: e.target.value }))}
                            className={FIELD_CLS}
                          >
                            <option value="default">{tr("Clean White")}</option>
                            <option value="soft_tint">{tr("Soft Slate Tint")}</option>
                            <option value="dark">{tr("Obsidian Dark")}</option>
                            <option value="accent_wash">{tr("Subtle Accent Wash")}</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Mouse Hover Motion")}</label>
                          <select
                            value={sectionDraft.hover_effect}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, hover_effect: e.target.value }))}
                            className={FIELD_CLS}
                          >
                            <option value="stretch_tilt">{tr("Card Stretch & Tilt")}</option>
                            <option value="lift">{tr("Smooth Lift")}</option>
                            <option value="none">{tr("Static (No Motion)")}</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-12">
                        <div className="md:col-span-3">
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Eyebrow Badge")}</label>
                          <input
                            type="text"
                            value={sectionDraft.badge}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, badge: e.target.value }))}
                            placeholder={tr("e.g. CURATED PICKS")}
                            className={FIELD_CLS}
                          />
                        </div>
                        <div className="md:col-span-3">
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("CTA Button Label")}</label>
                          <input
                            type="text"
                            value={sectionDraft.cta_label}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, cta_label: e.target.value }))}
                            placeholder={tr("e.g. Explore All")}
                            className={FIELD_CLS}
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("CTA Link URL")}</label>
                          <input
                            type="text"
                            value={sectionDraft.cta_url}
                            onChange={(e) => setSectionDraft((d) => ({ ...d, cta_url: e.target.value }))}
                            placeholder="/search"
                            className={FIELD_CLS}
                          />
                        </div>
                        <div className="md:col-span-4">
                          <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Section Banner / Cover Image")}</label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={sectionDraft.banner_image}
                              onChange={(e) => setSectionDraft((d) => ({ ...d, banner_image: e.target.value }))}
                              placeholder="/images/homepage/promo-flash.jpg"
                              className={FIELD_CLS}
                            />
                            <ImagePickButton
                              label={tr("Pick")}
                              onSelect={(file) => setSectionDraft((d) => ({ ...d, banner_image: file.url }))}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Product / Category / Brand Picker or Multi-Category Showcase Builder */}
                    {sec.key === "category_product_showcase" ? (
                      <CategoryShowcaseBuilder
                        entries={sectionDraft.category_showcases}
                        onChange={(next) => setSectionDraft((d) => ({ ...d, category_showcases: next }))}
                        categories={data.catalog_meta?.categories || []}
                        products={data.catalog_meta?.products || []}
                      />
                    ) : sec.key === "categories" ? (
                      <SectionCatalogPicker
                        entityType="categories"
                        selectedIds={sectionDraft.selected_ids}
                        onChange={(next) => setSectionDraft((d) => ({ ...d, selected_ids: next }))}
                        categories={data.catalog_meta?.categories || []}
                      />
                    ) : sec.key === "parts_manufacturers" ? (
                      <SectionCatalogPicker
                        entityType="brands"
                        selectedIds={sectionDraft.selected_ids}
                        onChange={(next) => setSectionDraft((d) => ({ ...d, selected_ids: next }))}
                        brands={data.catalog_meta?.brands || []}
                      />
                    ) : ["wholesale_products", "group_products"].includes(sec.key) ? (
                      <div className="space-y-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">
                              {tr("Product Source")}
                            </label>
                            <select
                              value={sectionDraft.source}
                              onChange={(e) => setSectionDraft((d) => ({ ...d, source: e.target.value }))}
                              className={FIELD_CLS}
                            >
                              <option value="latest">{tr("Latest Published")}</option>
                              <option value="featured">{tr("Featured Only")}</option>
                              <option value="hand_picked">{tr("Hand-Picked Items")}</option>
                            </select>
                          </div>
                        </div>
                        {sectionDraft.source === "hand_picked" && (
                          <SectionCatalogPicker
                            entityType="products"
                            selectedIds={sectionDraft.selected_ids}
                            onChange={(next) => setSectionDraft((d) => ({ ...d, selected_ids: next }))}
                            products={
                              sec.key === "wholesale_products"
                                ? data.catalog_meta?.wholesale_products || []
                                : data.catalog_meta?.group_products || []
                            }
                          />
                        )}
                      </div>
                    ) : ["featured_products", "best_selling", "new_arrivals", "wholesale_deals"].includes(sec.key) ? (
                      <SectionCatalogPicker
                        entityType="products"
                        selectedIds={sectionDraft.selected_ids}
                        onChange={(next) => setSectionDraft((d) => ({ ...d, selected_ids: next }))}
                        products={data.catalog_meta?.products || []}
                      />
                    ) : null}

                    {/* Live Per-Section Visual Preview */}
                    <SectionLivePreview
                      sectionKey={sec.key}
                      title={sectionDraft.title_en || sec.title_en || sec.key}
                      subtitle={sectionDraft.subtitle_en || sec.subtitle_en || ""}
                      badge={sectionDraft.badge}
                      cardStyle={sectionDraft.card_style}
                      layoutStyle={sectionDraft.layout_style}
                      columns={Number(sectionDraft.columns) || 4}
                      bgTone={sectionDraft.bg_tone}
                      ctaLabel={sectionDraft.cta_label}
                      bannerImage={sectionDraft.banner_image}
                      selectedIds={sectionDraft.selected_ids}
                      categoryShowcases={sectionDraft.category_showcases}
                      catalogMeta={data.catalog_meta}
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSectionId(null)}
                        className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
                      >
                        {tr("Cancel")}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `sec-save-${sec.id}`}
                        onClick={() => void saveSectionDetails(sec)}
                        className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold cursor-pointer active:scale-[0.97]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {tr("Save Section")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: ANNOUNCEMENT BANNERS */}
      {activeTab === "banners" && (
        <div className="space-y-4">
          <WebsiteSectionCard
            title={editingBannerId ? tr("Edit Announcement Banner") : tr("Add Announcement Banner")}
            description={tr("Rotating storefront topbar notices shown above the header navigation.")}
            icon={<Megaphone className="h-4 w-4" />}
            actions={
              editingBannerId ? (
                <button
                  type="button"
                  onClick={resetBannerForm}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] px-2.5 text-xs font-bold text-[var(--admin-muted)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> {tr("Cancel edit")}
                </button>
              ) : undefined
            }
          >
            <form onSubmit={submitBanner} className="grid gap-3 md:grid-cols-12">
              <div className="md:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Badge (EN)")}</label>
                <input
                  value={bannerForm.badge_en}
                  onChange={(e) => setBannerForm((p) => ({ ...p, badge_en: e.target.value }))}
                  placeholder={tr("NEW")}
                  className={FIELD_CLS}
                />
              </div>
              <div className="md:col-span-4">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Message (English) *")}</label>
                <input
                  required
                  value={bannerForm.content}
                  onChange={(e) => setBannerForm((p) => ({ ...p, content: e.target.value }))}
                  placeholder={tr("Seasonal collection live — explore curated brand deals")}
                  className={FIELD_CLS}
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Message (Arabic)")}</label>
                <input
                  dir="rtl"
                  value={bannerForm.content_ar}
                  onChange={(e) => setBannerForm((p) => ({ ...p, content_ar: e.target.value }))}
                  placeholder="عروض الموسم متوفرة الآن"
                  className={FIELD_CLS}
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Target URL")}</label>
                <input
                  value={bannerForm.link}
                  onChange={(e) => setBannerForm((p) => ({ ...p, link: e.target.value }))}
                  placeholder="/flash-deals"
                  className={FIELD_CLS}
                />
              </div>
              <div className="flex items-end md:col-span-1">
                <button
                  type="submit"
                  disabled={busyId === "banner-submit"}
                  className="admin-accent-btn inline-flex h-10 w-full items-center justify-center gap-1 rounded-xl text-xs font-extrabold cursor-pointer active:scale-[0.97]"
                >
                  {editingBannerId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {editingBannerId ? tr("Save") : tr("Add")}
                </button>
              </div>
            </form>
          </WebsiteSectionCard>

          <div className="space-y-2.5">
            {banners.map((b) => (
              <div
                key={b.id}
                className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {b.badge_en && (
                      <span className="rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--admin-accent-strong)]">
                        {b.badge_en}
                      </span>
                    )}
                    <span className="text-xs font-bold text-[var(--admin-ink)]">{b.content}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[var(--admin-muted)]">
                    {b.link && <span className="font-mono">{b.link}</span>}
                    {b.content_ar && <span dir="rtl">{b.content_ar}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <ToggleSwitch
                    checked={Boolean(b.is_active)}
                    disabled={busyId === `banner-toggle-${b.id}`}
                    label={tr("Toggle banner")}
                    onChange={() => void toggleBanner(b)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBannerId(b.id);
                      setBannerForm({
                        badge_en: b.badge_en || "",
                        badge_ar: b.badge_ar || "",
                        content: b.content || "",
                        content_ar: b.content_ar || "",
                        link: b.link || "/search",
                      });
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] px-2.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-ink)] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" /> {tr("Edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteBanner(b)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    aria-label={tr("Delete banner")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {banners.length === 0 && (
              <p className="rounded-2xl border border-dashed border-[var(--admin-line)] py-8 text-center text-xs text-[var(--admin-muted)]">
                {tr("No announcement banners configured yet.")}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TESTIMONIALS */}
      {activeTab === "testimonials" && (
        <div className="space-y-4">
          <WebsiteSectionCard
            title={editingTestimonialId ? tr("Edit Verified Testimonial") : tr("Add Verified Testimonial")}
            description={tr("Only publish real, verified customer or business reviews collected from your store.")}
            icon={<MessageSquareQuote className="h-4 w-4" />}
            actions={
              editingTestimonialId ? (
                <button
                  type="button"
                  onClick={resetTestimonialForm}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] px-2.5 text-xs font-bold text-[var(--admin-muted)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> {tr("Cancel edit")}
                </button>
              ) : undefined
            }
          >
            <form onSubmit={submitTestimonial} className="grid gap-3 md:grid-cols-12">
              <div className="md:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Author Name *")}</label>
                <input
                  required
                  value={testimonialForm.author_name_en}
                  onChange={(e) => setTestimonialForm((p) => ({ ...p, author_name_en: e.target.value }))}
                  className={FIELD_CLS}
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Company / Location")}</label>
                <input
                  value={testimonialForm.company_en}
                  onChange={(e) => setTestimonialForm((p) => ({ ...p, company_en: e.target.value }))}
                  className={FIELD_CLS}
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Role / Badge")}</label>
                <input
                  value={testimonialForm.role_en}
                  onChange={(e) => setTestimonialForm((p) => ({ ...p, role_en: e.target.value }))}
                  placeholder={tr("Verified Buyer")}
                  className={FIELD_CLS}
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Rating (1–5)")}</label>
                <select
                  value={testimonialForm.rating}
                  onChange={(e) => setTestimonialForm((p) => ({ ...p, rating: e.target.value }))}
                  className={FIELD_CLS}
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} ★</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-6">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Quote (English) *")}</label>
                <textarea
                  required
                  rows={2}
                  value={testimonialForm.quote_en}
                  onChange={(e) => setTestimonialForm((p) => ({ ...p, quote_en: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-strong)]"
                />
              </div>
              <div className="md:col-span-6">
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Quote (Arabic)")}</label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={testimonialForm.quote_ar}
                  onChange={(e) => setTestimonialForm((p) => ({ ...p, quote_ar: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-strong)]"
                />
              </div>
              <div className="flex justify-end md:col-span-12">
                <button
                  type="submit"
                  disabled={busyId === "testimonial-submit"}
                  className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold cursor-pointer active:scale-[0.97]"
                >
                  {editingTestimonialId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {editingTestimonialId ? tr("Save Testimonial") : tr("Add Testimonial")}
                </button>
              </div>
            </form>
          </WebsiteSectionCard>

          <div className="grid gap-4 md:grid-cols-2">
            {testimonials.map((item) => (
              <div
                key={item.id}
                className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: item.rating || 5 }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-amber-400" />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTestimonialId(item.id);
                          setTestimonialForm({
                            author_name_en: item.author_name_en || "",
                            author_name_ar: item.author_name_ar || "",
                            company_en: item.company_en || "",
                            role_en: item.role_en || "",
                            quote_en: item.quote_en || "",
                            quote_ar: item.quote_ar || "",
                            rating: String(item.rating || 5),
                          });
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--admin-line)] px-2 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> {tr("Edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteTestimonial(item)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--admin-ink)]">“{item.quote_en}”</p>
                </div>
                <div className="mt-3 border-t border-[var(--admin-line)] pt-2.5 text-[11px]">
                  <span className="font-bold text-[var(--admin-ink)]">{item.author_name_en}</span>
                  {(item.role_en || item.company_en) && (
                    <span className="text-[var(--admin-muted)]">
                      {" · "}
                      {[item.role_en, item.company_en].filter(Boolean).join(" — ")}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PARTNERS */}
      {activeTab === "partners" && (
        <div className="space-y-4">
          <div ref={partnerFormRef}>
            <WebsiteSectionCard
              title={editingPartnerId ? tr("Edit Brand Partner") : tr("Add Brand Partner")}
              description={tr("Manage featured brand and logistics partners with crisp logo images displayed on the storefront.")}
              icon={<Building2 className="h-4 w-4" />}
              actions={
                editingPartnerId ? (
                  <button
                    type="button"
                    onClick={resetPartnerForm}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] px-2.5 text-xs font-bold text-[var(--admin-muted)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" /> {tr("Cancel edit")}
                  </button>
                ) : undefined
              }
            >
              <form onSubmit={submitPartner} className="grid gap-3 md:grid-cols-12">
                <div className="md:col-span-4">
                  <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Partner Name (EN) *")}</label>
                  <input
                    required
                    value={partnerForm.name_en}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, name_en: e.target.value }))}
                    placeholder={tr("e.g. NovaTech Audio")}
                    className={FIELD_CLS}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Partner Name (AR)")}</label>
                  <input
                    dir="rtl"
                    value={partnerForm.name_ar}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, name_ar: e.target.value }))}
                    className={FIELD_CLS}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Website / Store Link")}</label>
                  <input
                    value={partnerForm.url}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, url: e.target.value }))}
                    placeholder="/brands"
                    className={FIELD_CLS}
                  />
                </div>
                <div className="flex items-end md:col-span-2">
                  <label className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3 text-xs font-bold text-[var(--admin-ink)]">
                    <input
                      type="checkbox"
                      checked={partnerForm.is_active}
                      onChange={(e) => setPartnerForm((p) => ({ ...p, is_active: e.target.checked }))}
                      className="h-4 w-4 rounded"
                    />
                    {tr("Active")}
                  </label>
                </div>

                <div className="md:col-span-9">
                  <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Partner Logo Image URL")}</label>
                  <div className="flex flex-wrap items-center gap-2">
                    {partnerForm.logo && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={partnerForm.logo}
                        alt={partnerForm.name_en || "Partner logo"}
                        className="h-10 w-24 shrink-0 rounded-lg border border-[var(--admin-line)] bg-slate-950/5 object-contain p-1"
                      />
                    )}
                    <input
                      value={partnerForm.logo}
                      onChange={(e) => setPartnerForm((p) => ({ ...p, logo: e.target.value }))}
                      placeholder="/images/partners/novatech-audio.svg"
                      className={`${FIELD_CLS} min-w-[200px] flex-1`}
                    />
                    <ImagePickButton
                      onSelect={(file) => setPartnerForm((p) => ({ ...p, logo: file.url }))}
                      label={tr("Pick Logo")}
                    />
                  </div>
                </div>

                <div className="flex items-end md:col-span-3">
                  <button
                    type="submit"
                    disabled={busyId === "partner-submit"}
                    className="admin-accent-btn inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold cursor-pointer active:scale-[0.97]"
                  >
                    {editingPartnerId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {editingPartnerId ? tr("Save Partner") : tr("Add Partner")}
                  </button>
                </div>
              </form>
            </WebsiteSectionCard>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {partners.map((p) => (
              <div
                key={p.id}
                className={`admin-card flex items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                  editingPartnerId === p.id
                    ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)]/35 shadow-sm"
                    : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {p.logo ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={p.logo}
                      alt={p.name_en}
                      className="h-12 w-20 shrink-0 rounded-xl border border-[var(--admin-line)] bg-slate-900/5 object-contain p-1"
                    />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-sm font-black text-[var(--admin-muted)]">
                      {(p.name_en || "P").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-black text-[var(--admin-ink)]">{p.name_en}</span>
                      {p.is_active === false && (
                        <span className="rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-700">
                          {tr("Hidden")}
                        </span>
                      )}
                    </div>
                    {p.name_ar && (
                      <div dir="rtl" className="truncate text-[11px] font-semibold text-[var(--admin-muted)]">
                        {p.name_ar}
                      </div>
                    )}
                    {p.url && <div className="truncate font-mono text-[10px] text-[var(--admin-muted)]">{p.url}</div>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPartnerId(p.id);
                      setPartnerForm({
                        name_en: p.name_en || "",
                        name_ar: p.name_ar || "",
                        logo: p.logo || "",
                        url: p.url || "",
                        is_active: p.is_active !== false,
                      });
                      partnerFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] px-2.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" /> {tr("Edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deletePartner(p)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
