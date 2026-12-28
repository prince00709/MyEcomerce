"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Globe,
  GripVertical,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  LayoutTemplate,
  ListOrdered,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { SubTabs, type SubTabItem } from "@/components/ui/SubTabs";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { HomepageTemplateThumbnail } from "@/components/admin/website/HomepageTemplatePreview";
import { getHomepageLayoutSpec, sectionUsedByTemplate } from "@/config/homepage-layouts";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { localizePair, tr } from "@/lib/i18n";

export interface HomePageRecord {
  id: number;
  type: string;
  title: string;
  title_ar: string;
  title_bd?: string;
  slug: string;
  meta_title: string;
  meta_description: string;
  keywords: string;
  meta_image?: string;
  meta_image_url?: string | null;
}

interface HomepageOption {
  id: string;
  name: string;
  name_ar: string;
  badge?: string;
  description: string;
  description_ar: string;
}

interface HomepageSectionItem {
  id: number;
  key: string;
  title_en?: string | null;
  title_ar?: string | null;
  title_bd?: string | null;
  subtitle_en?: string | null;
  sort_order: number;
  is_enabled: boolean;
  config?: {
    limit?: number;
    selected_ids?: number[];
    [key: string]: unknown;
  } | null;
}

interface SlideItem {
  image: string;
  link: string;
  title?: string;
}

interface HomepageSettingsData {
  show_hero_slider: boolean;
  show_featured_categories: boolean;
  show_flash_deals: boolean;
  show_best_selling: boolean;
  show_new_arrivals: boolean;
  show_top_brands: boolean;
  show_promo_banners: boolean;
  show_b2b_banner: boolean;
  show_trust_bar: boolean;
  show_testimonials: boolean;
  show_newsletter: boolean;
  featured_products_limit: number;
  best_selling_limit: number;
  product_grid_density: "compact" | "balanced" | "editorial";
  motion_intensity: "subtle" | "standard" | "reduced";
  home_banner1_image: string;
  home_banner1_link: string;
  home_banner2_image: string;
  home_banner2_link: string;
  home_meta_title_en: string;
  home_meta_title_ar: string;
  home_meta_description_en: string;
  home_meta_description_ar: string;
  home_slides: SlideItem[];
  [key: string]: unknown;
}

interface CategoryItem {
  id: number;
  name: string;
  slug?: string;
  featured?: boolean | number;
  parent_id?: number | null;
}

type HubTab = "theme" | "banners" | "categories" | "sections" | "seo";

function HubSwitch({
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
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 active:scale-[0.96] disabled:opacity-50 ${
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

export function HomePageHubModal({
  homePage,
  onClose,
}: {
  homePage: HomePageRecord;
  onClose: () => void;
}) {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<HubTab>("theme");
  const [busy, setBusy] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [catSearch, setCatSearch] = useState("");

  // 1. Theme selection query
  const { data: selectData, isLoading: loadingThemes } = useQuery({
    queryKey: ["admin-website-select-homepage"],
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{ homepage_select: string; options: HomepageOption[] }>
        >("/admin/website/select-homepage")
      ).data.data,
  });

  // 2. Homepage settings (banners, limits, toggles, meta)
  const { data: settingsData, isLoading: loadingSettings } = useQuery({
    queryKey: ["admin-website-homepage-settings"],
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{ homepage_select: string; settings: HomepageSettingsData }>
        >("/admin/website/homepage-settings")
      ).data.data,
  });

  // 3. Sections order & visibility
  const { data: sectionsData, isLoading: loadingSections } = useQuery({
    queryKey: ["admin-ecomercenext-homepage"],
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{ homepage_select?: string; sections: HomepageSectionItem[] }>
        >("/admin/ecomercenext/homepage")
      ).data.data,
  });

  // 4. Categories list (for featured category curation — prefetched on hub open)
  const { data: categoriesData, isLoading: loadingCategories } = useQuery({
    queryKey: ["admin-categories-hub-list"],
    staleTime: 60_000,
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<CategoryItem[] | { data?: CategoryItem[]; categories?: CategoryItem[] }>>(
        "/admin/categories",
        { params: { per_page: 200 } }
      );
      const raw = res.data.data;
      if (Array.isArray(raw)) return raw;
      if (raw && Array.isArray(raw.data)) return raw.data;
      if (raw && Array.isArray(raw.categories)) return raw.categories;
      return [];
    },
  });

  // Local editable drafts
  const [settingsDraft, setSettingsDraft] = useState<Partial<HomepageSettingsData>>({});
  const effectiveSettings = useMemo<HomepageSettingsData>(() => {
    const base: HomepageSettingsData = {
      show_hero_slider: true,
      show_featured_categories: true,
      show_flash_deals: true,
      show_best_selling: true,
      show_new_arrivals: true,
      show_top_brands: true,
      show_promo_banners: true,
      show_b2b_banner: true,
      show_trust_bar: true,
      show_testimonials: true,
      show_newsletter: true,
      featured_products_limit: 12,
      best_selling_limit: 12,
      product_grid_density: "balanced",
      motion_intensity: "standard",
      home_banner1_image: "",
      home_banner1_link: "",
      home_banner2_image: "",
      home_banner2_link: "",
      home_meta_title_en: "",
      home_meta_title_ar: "",
      home_meta_description_en: "",
      home_meta_description_ar: "",
      home_slides: [],
      ...(settingsData?.settings || {}),
    };
    return { ...base, ...settingsDraft };
  }, [settingsData?.settings, settingsDraft]);

  const [seoForm, setSeoForm] = useState({
    title: homePage.title || "Home Page",
    title_ar: homePage.title_ar || "",
    title_bd: homePage.title_bd || "",
    meta_title: homePage.meta_title || "",
    meta_title_ar: "",
    meta_description: homePage.meta_description || "",
    meta_description_ar: "",
    keywords: homePage.keywords || "",
    meta_image: homePage.meta_image || "",
  });

  useEffect(() => {
    if (!settingsData?.settings) return;
    setSeoForm((prev) => ({
      ...prev,
      meta_title: prev.meta_title || settingsData.settings.home_meta_title_en || "",
      meta_title_ar: prev.meta_title_ar || settingsData.settings.home_meta_title_ar || "",
      meta_description: prev.meta_description || settingsData.settings.home_meta_description_en || "",
      meta_description_ar: prev.meta_description_ar || settingsData.settings.home_meta_description_ar || "",
    }));
  }, [settingsData?.settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.querySelector(".swal2-container")) return;
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const activeThemeId = selectData?.homepage_select || settingsData?.homepage_select || "metro";
  const activeSpec = getHomepageLayoutSpec(activeThemeId);
  const options = selectData?.options || [];
  const sections = useMemo(
    () => [...(sectionsData?.sections || [])].sort((a, b) => a.sort_order - b.sort_order),
    [sectionsData?.sections]
  );
  const enabledSectionsCount = sections.filter((s) => s.is_enabled).length;

  const categoriesSection = useMemo(
    () => sections.find((s) => s.key === "categories") || null,
    [sections]
  );
  const [selectedCatIds, setSelectedCatIds] = useState<number[] | null>(null);
  const effectiveCatIds = useMemo<number[]>(() => {
    if (selectedCatIds !== null) return selectedCatIds;
    const raw = categoriesSection?.config?.selected_ids;
    return Array.isArray(raw) ? raw.map((id) => Number(id)).filter((n) => Number.isFinite(n)) : [];
  }, [selectedCatIds, categoriesSection]);

  const filteredCategories = useMemo(() => {
    const list = categoriesData || [];
    const q = catSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        (c.name || "").toLowerCase().includes(q) ||
        (c.slug || "").toLowerCase().includes(q)
    );
  }, [categoriesData, catSearch]);

  const invalidateHomepageQueries = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin-website-select-homepage"] }),
      qc.invalidateQueries({ queryKey: ["admin-website-homepage-settings"] }),
      qc.invalidateQueries({ queryKey: ["admin-ecomercenext-homepage"] }),
      qc.invalidateQueries({ queryKey: ["admin-website-pages"] }),
      qc.invalidateQueries({ queryKey: ["bootstrap"] }),
    ]);
  };

  // --- Handlers ---
  const handleApplyTheme = async (opt: HomepageOption) => {
    if (opt.id === activeThemeId) return;
    const ok = await confirmAction({
      title: tr('Switch homepage theme to "{name}"?', { name: opt.name }),
      text: tr("Your storefront root (/) will immediately use this homepage layout."),
      confirmButtonText: tr("Apply Theme"),
      icon: "question",
    });
    if (!ok) return;
    setBusy(`theme-${opt.id}`);
    try {
      await apiClient.put("/admin/website/select-homepage", { homepage_select: opt.id });
      await invalidateHomepageQueries();
      await notifySuccess(tr("Homepage theme updated"), tr("{name} is now live on /.", { name: opt.name }));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveSettings = async (label: string) => {
    const ok = await confirmAction({
      title: tr("Save homepage banners?"),
      text: tr("Your hero slides and promotional banners will update live on /."),
      confirmButtonText: tr("Yes, Save"),
      icon: "question",
    });
    if (!ok) return;
    setBusy("save-settings");
    try {
      await apiClient.put("/admin/website/homepage-settings", { settings: effectiveSettings });
      setSettingsDraft({});
      await invalidateHomepageQueries();
      await notifySuccess(label, tr("Changes are live on the storefront homepage."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveCategoriesConfig = async () => {
    const ok = await confirmAction({
      title: tr("Save categories & display settings?"),
      text: tr("Homepage featured categories and product grid limits will update live on /."),
      confirmButtonText: tr("Yes, Save"),
      icon: "question",
    });
    if (!ok) return;
    setBusy("save-categories");
    try {
      await apiClient.put("/admin/website/homepage-settings", { settings: effectiveSettings });
      if (categoriesSection) {
        await apiClient.put(`/admin/ecomercenext/homepage/sections/${categoriesSection.id}`, {
          config: {
            ...(categoriesSection.config || {}),
            selected_ids: effectiveCatIds,
          },
        });
      }
      setSettingsDraft({});
      setSelectedCatIds(null);
      await invalidateHomepageQueries();
      await notifySuccess(
        tr("Categories & display saved"),
        tr("Homepage category selection and display limits are updated.")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleToggleSection = async (sec: HomepageSectionItem) => {
    const next = !sec.is_enabled;
    const ok = await confirmAction({
      title: next
        ? tr('Show "{name}" on homepage?', { name: sec.title_en || sec.key })
        : tr('Hide "{name}" from homepage?', { name: sec.title_en || sec.key }),
      text: next
        ? tr("This section will become visible on your storefront homepage.")
        : tr("This section will be hidden from your storefront homepage."),
      confirmButtonText: next ? tr("Yes, Show") : tr("Yes, Hide"),
      icon: next ? "question" : "warning",
      danger: !next,
    });
    if (!ok) return;
    setBusy(`sec-toggle-${sec.id}`);
    try {
      await apiClient.put(`/admin/ecomercenext/homepage/sections/${sec.id}`, { is_enabled: next });
      await invalidateHomepageQueries();
      await notifySuccess(
        next ? tr("Section shown") : tr("Section hidden"),
        tr('"{name}" is now {state} on the homepage.', {
          name: sec.title_en || sec.key,
          state: next ? tr("visible") : tr("hidden"),
        })
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const applySectionOrder = async (reordered: HomepageSectionItem[], movedId: number) => {
    const ok = await confirmAction({
      title: tr("Update homepage section order?"),
      text: tr("Sections on / will immediately reflect this new order."),
      confirmButtonText: tr("Yes, Reorder"),
      icon: "question",
    });
    if (!ok) return;
    setBusy(`sec-move-${movedId}`);
    try {
      await apiClient.post("/admin/ecomercenext/homepage/sections/reorder", {
        order: reordered.map((s) => s.id),
      });
      await invalidateHomepageQueries();
      await notifySuccess(tr("Section order updated"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const moveSection = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const reordered = [...sections];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    await applySectionOrder(reordered, moved.id);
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
    await applySectionOrder(reordered, moved.id);
  };

  const handleSaveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Save homepage SEO & share metadata?"),
      text: tr("Your root storefront (/) title, meta description, keywords, and share image will be updated."),
      confirmButtonText: tr("Yes, Save SEO"),
      icon: "question",
    });
    if (!ok) return;
    setBusy("save-seo");
    try {
      await Promise.all([
        apiClient.put(`/admin/website/pages/${homePage.id}`, {
          title: seoForm.title || "Home Page",
          title_ar: seoForm.title_ar,
          title_bd: seoForm.title_bd,
          slug: homePage.slug,
          meta_title: seoForm.meta_title || seoForm.title,
          meta_description: seoForm.meta_description,
          keywords: seoForm.keywords,
          meta_image: seoForm.meta_image,
        }),
        apiClient.put("/admin/website/homepage-settings", {
          settings: {
            ...effectiveSettings,
            home_meta_title_en: seoForm.meta_title || seoForm.title,
            home_meta_title_ar: seoForm.meta_title_ar || seoForm.title_ar,
            home_meta_description_en: seoForm.meta_description,
            home_meta_description_ar: seoForm.meta_description_ar,
          },
        }),
      ]);
      await invalidateHomepageQueries();
      await notifySuccess(
        tr("Homepage SEO saved"),
        tr("Root storefront (/) title, meta description, keywords, and share image are now updated.")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const updateSlide = (idx: number, patch: Partial<SlideItem>) => {
    const slides = [...(effectiveSettings.home_slides || [])];
    slides[idx] = { ...slides[idx], ...patch };
    setSettingsDraft((prev) => ({ ...prev, home_slides: slides }));
  };

  const addSlide = () => {
    const slides = [...(effectiveSettings.home_slides || []), { image: "", link: "/search", title: "" }];
    setSettingsDraft((prev) => ({ ...prev, home_slides: slides }));
  };

  const removeSlide = (idx: number) => {
    const slides = (effectiveSettings.home_slides || []).filter((_, i) => i !== idx);
    setSettingsDraft((prev) => ({ ...prev, home_slides: slides }));
  };

  const toggleCategoryId = (id: number) => {
    const current = effectiveCatIds;
    if (current.includes(id)) {
      setSelectedCatIds(current.filter((cid) => cid !== id));
    } else {
      setSelectedCatIds([...current, id]);
    }
  };

  const hubTabs: SubTabItem[] = [
    { id: "theme", label: tr("Theme"), icon: <LayoutTemplate className="h-3.5 w-3.5" /> },
    {
      id: "banners",
      label: tr("Banners & Hero"),
      icon: <ImageIcon className="h-3.5 w-3.5" />,
      badge: (effectiveSettings.home_slides || []).length || undefined,
    },
    { id: "categories", label: tr("Categories"), icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    {
      id: "sections",
      label: tr("Sections & Order"),
      icon: <ListOrdered className="h-3.5 w-3.5" />,
      badge: enabledSectionsCount || undefined,
    },
    { id: "seo", label: tr("SEO & Share"), icon: <Globe className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="homepage-hub-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
      >
        {/* Top Studio Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/85 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs">
              <Home className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="homepage-hub-title" className="text-base font-black text-[var(--admin-ink)]">
                  {tr("Home Page Hub")}
                </h2>
                <span className="rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--admin-accent-strong)]">
                  {tr("Active: {theme}", { theme: activeSpec.name })}
                </span>
              </div>
              <p className="text-xs text-[var(--admin-muted)]">
                {tr("Control your live storefront root (/): theme, hero banners, featured categories, section order, visibility, and SEO.")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              target="_blank"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Open Live /")}
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr("Close Home Page Hub")}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* SubTabs Bar */}
        <div className="border-b border-[var(--admin-line)] bg-[var(--admin-card)] px-5 py-2.5 sm:px-6">
          <SubTabs
            items={hubTabs}
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as HubTab)}
            ariaLabel={tr("Home Page Hub sections")}
          />
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <AdminTabPanel tabKey={activeTab} className="space-y-5">
            {/* TAB 1: THEME SELECTION */}
            {activeTab === "theme" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Storefront Homepage Theme")}</h3>
                    <p className="text-xs text-[var(--admin-muted)]">
                      {tr("Select which homepage template powers /. Switching themes preserves your catalog, banners, and sections.")}
                    </p>
                  </div>
                  <Link
                    href="/admin/website/select-homepage"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--admin-accent-strong)] hover:underline"
                  >
                    {tr("Full Theme Gallery")} <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {loadingThemes ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-52 animate-pulse rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60" />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {options.map((opt) => {
                      const isCurrent = opt.id === activeThemeId;
                      return (
                        <div
                          key={opt.id}
                          className={`group flex flex-col overflow-hidden rounded-2xl border transition ${
                            isCurrent
                              ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)]/35 ring-2 ring-[var(--admin-accent)]/50"
                              : "border-[var(--admin-line)] bg-[var(--admin-card)] hover:border-[var(--admin-accent-strong)]/60"
                          }`}
                        >
                          <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[var(--admin-line)] bg-[var(--admin-bg)]">
                            <HomepageTemplateThumbnail template={opt.id} />
                            {isCurrent && (
                              <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-[var(--admin-accent)] px-2.5 py-0.5 text-[10px] font-black text-[var(--admin-accent-ink)] shadow-xs">
                                <Check className="h-3 w-3" /> {tr("Active")}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col justify-between p-3.5">
                            <div>
                              <h4 className="text-xs font-black text-[var(--admin-ink)]">
                                {localizePair(opt.name, opt.name_ar, isArabic)}
                              </h4>
                              <p className="mt-1 line-clamp-2 text-[11px] text-[var(--admin-muted)]">
                                {localizePair(opt.description, opt.description_ar, isArabic)}
                              </p>
                            </div>
                            <div className="mt-3 flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isCurrent || busy !== null}
                                onClick={() => void handleApplyTheme(opt)}
                                className={`h-8 flex-1 rounded-xl text-[11px] font-extrabold transition active:scale-[0.97] cursor-pointer disabled:cursor-default ${
                                  isCurrent
                                    ? "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                                    : "admin-accent-btn"
                                }`}
                              >
                                {busy === `theme-${opt.id}`
                                  ? tr("Applying...")
                                  : isCurrent
                                    ? tr("Currently Active")
                                    : tr("Use Theme")}
                              </button>
                              <Link
                                href={`/?preview_homepage=${opt.id}`}
                                target="_blank"
                                title={tr("Preview theme")}
                                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: BANNERS & HERO SLIDES */}
            {activeTab === "banners" && (
              <div className="space-y-5">
                {loadingSettings ? (
                  <div className="h-56 animate-pulse rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60" />
                ) : (
                  <>
                    {/* Hero Slides */}
                    <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Hero Slider Banners")}</h3>
                          <p className="text-xs text-[var(--admin-muted)]">
                            {tr("Add or update homepage hero slides with target links.")}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={addSlide}
                          className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-extrabold active:scale-[0.97] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> {tr("Add Slide")}
                        </button>
                      </div>

                      {(effectiveSettings.home_slides || []).length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] p-6 text-center text-xs text-[var(--admin-muted)]">
                          {tr("No custom hero slides configured yet. Click Add Slide to create one.")}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {(effectiveSettings.home_slides || []).map((slide, idx) => (
                            <div
                              key={idx}
                              className="grid gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 sm:grid-cols-12 sm:items-center"
                            >
                              <div className="space-y-2 sm:col-span-3">
                                {slide.image ? (
                                  <img
                                    src={slide.image}
                                    alt={slide.title || `Slide ${idx + 1}`}
                                    className="h-16 w-full rounded-xl border border-[var(--admin-line)] object-cover"
                                  />
                                ) : (
                                  <div className="flex h-16 w-full items-center justify-center rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)]/50 text-[11px] text-[var(--admin-muted)]">
                                    {tr("No image")}
                                  </div>
                                )}
                                <ImagePickButton
                                  label={tr("Pick Slide #{n}", { n: idx + 1 })}
                                  onSelect={(file) => updateSlide(idx, { image: file.url })}
                                />
                              </div>
                              <div className="space-y-2 sm:col-span-8">
                                <input
                                  type="text"
                                  placeholder={tr("Slide headline / alt label")}
                                  value={slide.title || ""}
                                  onChange={(e) => updateSlide(idx, { title: e.target.value })}
                                  className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                                />
                                <input
                                  type="text"
                                  dir="ltr"
                                  placeholder="/search or /flash-deals"
                                  value={slide.link || ""}
                                  onChange={(e) => updateSlide(idx, { link: e.target.value })}
                                  className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3 font-mono text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                                />
                              </div>
                              <div className="flex justify-end sm:col-span-1">
                                <button
                                  type="button"
                                  onClick={() => removeSlide(idx)}
                                  title={tr("Remove slide")}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Promo Banners 1 & 2 */}
                    <div className="grid gap-4 md:grid-cols-2">
                      {[1, 2].map((num) => {
                        const imgKey = num === 1 ? "home_banner1_image" : "home_banner2_image";
                        const linkKey = num === 1 ? "home_banner1_link" : "home_banner2_link";
                        return (
                          <div
                            key={num}
                            className="space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4"
                          >
                            <h4 className="text-xs font-black text-[var(--admin-ink)]">
                              {tr("Promotional Banner #{n}", { n: num })}
                            </h4>
                            <div className="flex items-center gap-3">
                              {String(effectiveSettings[imgKey] || "") ? (
                                <img
                                  src={String(effectiveSettings[imgKey] || "")}
                                  alt={`Banner ${num}`}
                                  className="h-14 w-24 shrink-0 rounded-xl border border-[var(--admin-line)] object-cover"
                                />
                              ) : (
                                <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] text-[10px] text-[var(--admin-muted)]">
                                  {tr("No image")}
                                </div>
                              )}
                              <ImagePickButton
                                label={tr("Choose Banner #{n}", { n: num })}
                                onSelect={(file) => setSettingsDraft((prev) => ({ ...prev, [imgKey]: file.url }))}
                              />
                            </div>
                            <input
                              type="text"
                              dir="ltr"
                              placeholder="/flash-deals"
                              value={String(effectiveSettings[linkKey] || "")}
                              onChange={(e) => setSettingsDraft((prev) => ({ ...prev, [linkKey]: e.target.value }))}
                              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 font-mono text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-4">
                      <Link
                        href="/admin/website/homepage-settings"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--admin-muted)] hover:text-[var(--admin-accent-strong)]"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        {tr("Open Advanced Banners & Level Slots")}
                      </Link>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void handleSaveSettings(tr("Banners saved"))}
                        className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold active:scale-[0.97] disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {busy === "save-settings" ? tr("Saving...") : tr("Save Banners")}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: CATEGORIES & DISPLAY */}
            {activeTab === "categories" && (
              <div className="space-y-5">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-[var(--admin-ink)]">{tr("Show Featured Categories")}</p>
                        <p className="text-[11px] text-[var(--admin-muted)]">{tr("Display curated categories on /")}</p>
                      </div>
                      <HubSwitch
                        checked={Boolean(effectiveSettings.show_featured_categories)}
                        label={tr("Show Featured Categories")}
                        onChange={() =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            show_featured_categories: !effectiveSettings.show_featured_categories,
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4">
                    <label className="block text-xs font-black text-[var(--admin-ink)]">
                      {tr("Featured Products Limit")}
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={24}
                      value={effectiveSettings.featured_products_limit}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          featured_products_limit: Math.max(4, Math.min(24, Number(e.target.value) || 12)),
                        }))
                      }
                      className="mt-2 h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)]"
                    />
                  </div>
                  <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4">
                    <label className="block text-xs font-black text-[var(--admin-ink)]">
                      {tr("Grid Density")}
                    </label>
                    <select
                      value={effectiveSettings.product_grid_density}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          product_grid_density: e.target.value as "compact" | "balanced" | "editorial",
                        }))
                      }
                      className="mt-2 h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)]"
                    >
                      <option value="compact">{tr("Compact")}</option>
                      <option value="balanced">{tr("Balanced")}</option>
                      <option value="editorial">{tr("Editorial")}</option>
                    </select>
                  </div>
                </div>

                {/* Curated Category Picker */}
                <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-[var(--admin-ink)]">
                        {tr("Pinned Homepage Categories")} ({effectiveCatIds.length} {tr("selected")})
                      </h4>
                      <p className="text-[11px] text-[var(--admin-muted)]">
                        {tr("Leave empty to automatically show featured/top categories, or pin specific categories below.")}
                      </p>
                    </div>
                    <div className="relative w-full sm:w-56">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                      <input
                        type="text"
                        placeholder={tr("Filter categories...")}
                        value={catSearch}
                        onChange={(e) => setCatSearch(e.target.value)}
                        className="h-8 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] pl-8 pr-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3">
                    {loadingCategories ? (
                      <p className="text-xs text-[var(--admin-muted)]">{tr("Loading categories...")}</p>
                    ) : filteredCategories.length === 0 ? (
                      <p className="text-xs text-[var(--admin-muted)]">{tr("No categories found.")}</p>
                    ) : (
                      filteredCategories.slice(0, 80).map((cat) => {
                        const active = effectiveCatIds.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => toggleCategoryId(cat.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition active:scale-[0.97] cursor-pointer ${
                              active
                                ? "border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                                : "border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
                            }`}
                          >
                            {active && <Check className="h-3 w-3" />}
                            <span>{cat.name}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-4">
                  <Link
                    href="/admin/categories"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--admin-muted)] hover:text-[var(--admin-accent-strong)]"
                  >
                    {tr("Manage All Categories")} <ExternalLink className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleSaveCategoriesConfig()}
                    className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold active:scale-[0.97] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {busy === "save-categories" ? tr("Saving...") : tr("Save Categories & Display")}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: SECTIONS ORDER & VISIBILITY */}
            {activeTab === "sections" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-[var(--admin-ink)]">
                      {tr("Homepage Sections Order & Visibility")}
                    </h3>
                    <p className="text-xs text-[var(--admin-muted)]">
                      {tr("Drag rows or use the arrows to reorder sections. Toggle switches show or hide sections immediately.")}
                    </p>
                  </div>
                  <Link
                    href="/admin/ecomercenext/homepage"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--admin-accent-strong)] hover:underline"
                  >
                    {tr("Full Section Studio")} <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {loadingSections ? (
                  <div className="space-y-2">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="h-14 animate-pulse rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60" />
                    ))}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--admin-line)] overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                    {sections.map((sec, idx) => {
                      const usedByTheme = sectionUsedByTemplate(sec.key, activeThemeId);
                      return (
                        <div
                          key={sec.id}
                          draggable
                          onDragStart={() => setDragIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => void handleDropSection(idx)}
                          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition ${
                            dragIdx === idx ? "bg-[var(--admin-accent-soft)]/50" : "hover:bg-[var(--admin-bg)]/45"
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span className="cursor-grab text-[var(--admin-muted)]" title={tr("Drag to reorder")}>
                              <GripVertical className="h-4 w-4" />
                            </span>
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--admin-bg)] text-[11px] font-black tabular-nums text-[var(--admin-muted)]">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-extrabold text-[var(--admin-ink)]">
                                  {sec.title_en || sec.key}
                                </span>
                                <span className="rounded-md bg-[var(--admin-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--admin-muted)]">
                                  {sec.key}
                                </span>
                                {usedByTheme && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                    <Sparkles className="h-2.5 w-2.5" /> {activeSpec.name}
                                  </span>
                                )}
                              </div>
                              {sec.subtitle_en && (
                                <p className="truncate text-[11px] text-[var(--admin-muted)]">{sec.subtitle_en}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0 || busy !== null}
                                onClick={() => void moveSection(idx, -1)}
                                aria-label={tr("Move section up")}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] disabled:opacity-35 hover:border-[var(--admin-accent-strong)] cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === sections.length - 1 || busy !== null}
                                onClick={() => void moveSection(idx, 1)}
                                aria-label={tr("Move section down")}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] disabled:opacity-35 hover:border-[var(--admin-accent-strong)] cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <HubSwitch
                              checked={Boolean(sec.is_enabled)}
                              disabled={busy === `sec-toggle-${sec.id}`}
                              label={tr("Toggle {name}", { name: sec.title_en || sec.key })}
                              onChange={() => void handleToggleSection(sec)}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: SEO & SHARE IMAGE */}
            {activeTab === "seo" && (
              <form onSubmit={handleSaveSeo} className="grid gap-5 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Page Label (EN)")}</label>
                      <input
                        type="text"
                        required
                        value={seoForm.title}
                        onChange={(e) => setSeoForm({ ...seoForm, title: e.target.value })}
                        className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Page Label (BD)")}</label>
                      <input
                        type="text"
                        value={seoForm.title_bd}
                        onChange={(e) => setSeoForm({ ...seoForm, title_bd: e.target.value })}
                        className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Page Label (AR)")}</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={seoForm.title_ar}
                        onChange={(e) => setSeoForm({ ...seoForm, title_ar: e.target.value })}
                        className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("SEO Meta Title (EN)")}</label>
                      <input
                        type="text"
                        value={seoForm.meta_title}
                        onChange={(e) => setSeoForm({ ...seoForm, meta_title: e.target.value })}
                        placeholder={tr("Your Store — Modern Online Marketplace")}
                        className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("SEO Meta Title (AR)")}</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={seoForm.meta_title_ar}
                        onChange={(e) => setSeoForm({ ...seoForm, meta_title_ar: e.target.value })}
                        className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                        {tr("SEO Meta Description (EN)")}
                      </label>
                      <textarea
                        rows={3}
                        value={seoForm.meta_description}
                        onChange={(e) => setSeoForm({ ...seoForm, meta_description: e.target.value })}
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                        {tr("SEO Meta Description (AR)")}
                      </label>
                      <textarea
                        rows={3}
                        dir="rtl"
                        value={seoForm.meta_description_ar}
                        onChange={(e) => setSeoForm({ ...seoForm, meta_description_ar: e.target.value })}
                        className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("SEO Keywords")}</label>
                    <input
                      type="text"
                      value={seoForm.keywords}
                      onChange={(e) => setSeoForm({ ...seoForm, keywords: e.target.value })}
                      placeholder={tr("ecommerce, marketplace, online shopping, fast delivery")}
                      className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-[var(--admin-ink)]">
                      {tr("Social Share Image (Open Graph / Twitter)")}
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      {seoForm.meta_image ? (
                        <img
                          src={seoForm.meta_image}
                          alt={tr("Share image preview")}
                          className="h-14 w-24 rounded-xl border border-[var(--admin-line)] object-cover"
                        />
                      ) : null}
                      <ImagePickButton
                        label={tr("Select Share Image")}
                        onSelect={(file) => setSeoForm((prev) => ({ ...prev, meta_image: file.url }))}
                      />
                      {seoForm.meta_image ? (
                        <button
                          type="button"
                          onClick={() => setSeoForm((prev) => ({ ...prev, meta_image: "" }))}
                          className="h-8 rounded-lg border border-[var(--admin-line)] px-2.5 text-[11px] font-bold text-[var(--admin-muted)] hover:text-rose-600 cursor-pointer"
                        >
                          {tr("Clear")}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold active:scale-[0.97] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {busy === "save-seo" ? tr("Saving...") : tr("Save Homepage SEO")}
                    </button>
                  </div>
                </div>

                {/* Live Search Engine Snippet */}
                <div className="space-y-3 lg:col-span-5">
                  <p className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                    {tr("Live Search Result Preview (/)")}
                  </p>
                  <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-4">
                    <p className="truncate font-mono text-[11px] text-emerald-700">https://yourstore.com/</p>
                    <p className="mt-1 truncate text-sm font-bold text-blue-700">
                      {seoForm.meta_title || seoForm.title || tr("Storefront Home Page")}
                    </p>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[var(--admin-muted)]">
                      {seoForm.meta_description ||
                        tr("Add a concise meta description to control how your storefront appears on Google and social shares.")}
                    </p>
                  </div>
                </div>
              </form>
            )}
          </AdminTabPanel>
        </div>
      </div>
    </div>
  );
}
