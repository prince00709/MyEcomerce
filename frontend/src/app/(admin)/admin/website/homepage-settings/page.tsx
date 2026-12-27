"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Building2,
  Columns3,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Megaphone,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import {
  HomepageTemplatePreview,
  type PreviewDirection,
} from "@/components/admin/website/HomepageTemplatePreview";
import {
  ConnectedHomepageBanner,
  WebsiteSaveBar,
  WebsiteSectionCard,
  WebsiteToggleRow,
} from "@/components/admin/website/WebsiteSetupPrimitives";
import { getHomepageLayoutSpec } from "@/config/homepage-layouts";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

interface SlideItem {
  image: string;
  link: string;
  title?: string;
}

interface LevelBannerItem {
  image: string;
  link: string;
}

interface HomepageSettingsForm {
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
  motion_hero_media_type: "video" | "image";
  motion_hero_video_url: string;
  motion_hero_image_url: string;
  motion_hero_show_search: boolean;
  motion_hero_badge: string;
  motion_hero_title: string;
  motion_hero_subtitle: string;
  home_meta_title_en: string;
  home_meta_title_ar: string;
  home_meta_description_en: string;
  home_meta_description_ar: string;
  home_slides: SlideItem[];
  todays_deal_large_banner: string;
  todays_deal_small_banner: string;
  todays_deal_bg_color: string;
  todays_deal_text_color: "light" | "dark";
  banner_level_1: LevelBannerItem[];
  banner_level_2: LevelBannerItem[];
  banner_level_3: LevelBannerItem[];
  coupon_bg_color: string;
  coupon_title: string;
  coupon_subtitle: string;
}

type ModuleKey =
  | "show_hero_slider"
  | "show_featured_categories"
  | "show_flash_deals"
  | "show_best_selling"
  | "show_new_arrivals"
  | "show_top_brands"
  | "show_promo_banners"
  | "show_b2b_banner"
  | "show_trust_bar"
  | "show_testimonials"
  | "show_newsletter";

type TabKey = "modules" | "hero_slides" | "motion_hero" | "banners" | "display" | "seo";
type ViewMode = "list" | "card" | "kanban";

interface ModuleDef {
  key: ModuleKey;
  sectionKey: string;
  label: string;
  desc: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODULE_DEFINITIONS: ModuleDef[] = [
  { key: "show_hero_slider", sectionKey: "hero", label: tr("Hero Showcase & Slider"), desc: tr("Primary hero banners, headline, and storefront call-to-action"), group: tr("Hero & Discovery"), icon: Sparkles },
  { key: "show_featured_categories", sectionKey: "categories", label: tr("Featured Categories"), desc: tr("Top marketplace departments and curated category switcher"), group: tr("Catalog"), icon: LayoutGrid },
  { key: "show_flash_deals", sectionKey: "wholesale_deals", label: tr("Flash Deals"), desc: tr("Time-limited promotions and countdown offers"), group: tr("Catalog"), icon: Flame },
  { key: "show_best_selling", sectionKey: "best_selling", label: tr("Best Selling Products"), desc: tr("Top-ordered storefront products across categories"), group: tr("Catalog"), icon: Tag },
  { key: "show_new_arrivals", sectionKey: "new_arrivals", label: tr("New Arrivals"), desc: tr("Freshly published multi-vendor catalog drops"), group: tr("Catalog"), icon: Sparkles },
  { key: "show_top_brands", sectionKey: "parts_manufacturers", label: tr("Top Brands Strip"), desc: tr("Official marketplace brand logos and directory links"), group: tr("Trust & Brands"), icon: Award },
  { key: "show_promo_banners", sectionKey: "promo_banners", label: tr("Promotional & Level Banners"), desc: tr("Campaign banners configured in the Banners tab"), group: tr("Campaigns"), icon: Megaphone },
  { key: "show_b2b_banner", sectionKey: "b2b_cta", label: tr("Wholesale & Bulk CTA"), desc: tr("Business bulk ordering and RFQ invitation banner"), group: tr("Campaigns"), icon: Building2 },
  { key: "show_trust_bar", sectionKey: "why_ecomercenext", label: tr("Marketplace Trust Strip"), desc: tr("Delivery, buyer protection, and verified seller highlights"), group: tr("Trust & Brands"), icon: ShieldCheck },
  { key: "show_testimonials", sectionKey: "testimonials", label: tr("Customer Testimonials"), desc: tr("Displays verified testimonials managed in Homepage Sections"), group: tr("Trust & Brands"), icon: Award },
  { key: "show_newsletter", sectionKey: "newsletter", label: tr("Newsletter Signup Band"), desc: tr("Email subscription callout above the storefront footer"), group: tr("Campaigns"), icon: Megaphone },
];

const DEFAULT_FORM: HomepageSettingsForm = {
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
  best_selling_limit: 8,
  product_grid_density: "balanced",
  motion_intensity: "standard",
  home_banner1_image: "",
  home_banner1_link: "/search",
  home_banner2_image: "",
  home_banner2_link: "/flash-deals",
  motion_hero_media_type: "image",
  motion_hero_video_url: "",
  motion_hero_image_url: "",
  motion_hero_show_search: true,
  motion_hero_badge: "CURATED MULTI-VENDOR MARKETPLACE",
  motion_hero_title: "Discover Electronics, Fashion & Everyday Essentials",
  motion_hero_subtitle: "Shop verified brands and sellers with fast nationwide and international shipping.",
  home_meta_title_en: "",
  home_meta_title_ar: "",
  home_meta_description_en: "",
  home_meta_description_ar: "",
  home_slides: [],
  todays_deal_large_banner: "",
  todays_deal_small_banner: "",
  todays_deal_bg_color: "#111111",
  todays_deal_text_color: "light",
  banner_level_1: [],
  banner_level_2: [],
  banner_level_3: [],
  coupon_bg_color: "#111827",
  coupon_title: "Unlock Exclusive Member & Seasonal Vouchers",
  coupon_subtitle: "Apply verified store coupons at checkout for extra savings across top categories.",
};

const INPUT_CLS =
  "h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3 text-xs font-medium text-[var(--admin-ink)] outline-none transition focus:border-[var(--admin-accent-strong)] focus:bg-[var(--admin-card)]";

export default function HomepageSettingsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<HomepageSettingsForm>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<HomepageSettingsForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("modules");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [seoPreviewLang, setSeoPreviewLang] = useState<"en" | "ar">("en");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDir, setPreviewDir] = useState<PreviewDirection>("ltr");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-homepage-settings"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            settings: Partial<HomepageSettingsForm>;
            homepage_select: string;
          }>
        >("/admin/website/homepage-settings")
      ).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (data?.settings) {
      const merged: HomepageSettingsForm = {
        ...DEFAULT_FORM,
        ...data.settings,
        home_slides: Array.isArray(data.settings.home_slides) ? data.settings.home_slides : [],
        banner_level_1: Array.isArray(data.settings.banner_level_1) ? data.settings.banner_level_1 : [],
        banner_level_2: Array.isArray(data.settings.banner_level_2) ? data.settings.banner_level_2 : [],
        banner_level_3: Array.isArray(data.settings.banner_level_3) ? data.settings.banner_level_3 : [],
      };
      setForm(merged);
      setSavedSnapshot(merged);
    }
  }, [data]);

  const activeTemplateId = data?.homepage_select || "metro";
  const layoutSpec = getHomepageLayoutSpec(activeTemplateId);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(savedSnapshot),
    [form, savedSnapshot]
  );

  const enabledModulesCount = useMemo(
    () => MODULE_DEFINITIONS.filter((m) => form[m.key]).length,
    [form]
  );

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return MODULE_DEFINITIONS;
    return MODULE_DEFINITIONS.filter(
      (m) => m.label.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q) || m.group.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleSave = async () => {
    const ok = await confirmAction({
      title: tr("Save Homepage Settings for \"{name}\"?", { name: layoutSpec.name }),
      text: tr("All module visibility, hero media, banners, display density, and SEO changes will apply immediately."),
      confirmButtonText: tr("Save settings"),
      icon: "question",
    });
    if (!ok) return;

    setSaving(true);
    try {
      await apiClient.put("/admin/website/homepage-settings", {
        settings: { ...form, show_vehicle_finder: false },
      });
      setSavedSnapshot(form);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-website-homepage-settings"] }),
        queryClient.invalidateQueries({ queryKey: ["bootstrap"] }),
      ]);
      await notifySuccess(
        tr("Homepage settings saved"),
        tr("Changes are live for {name}.", { name: layoutSpec.name })
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = async () => {
    const ok = await confirmAction({
      title: tr("Discard unsaved changes?"),
      text: tr("Your form will revert to the last saved settings."),
      confirmButtonText: tr("Discard"),
      icon: "warning",
      danger: true,
    });
    if (ok) setForm(savedSnapshot);
  };

  const addSlide = () => {
    setForm((p) => ({
      ...p,
      home_slides: [...p.home_slides, { image: "", link: "/search", title: "" }],
    }));
  };

  const removeSlide = async (idx: number) => {
    const ok = await confirmAction({
      title: tr("Remove hero slide #{n}?", { n: idx + 1 }),
      confirmButtonText: tr("Remove"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setForm((p) => ({ ...p, home_slides: p.home_slides.filter((_, i) => i !== idx) }));
  };

  const addLevelBanner = (level: "banner_level_1" | "banner_level_2" | "banner_level_3") => {
    setForm((p) => {
      if (p[level].length >= 3) return p;
      return { ...p, [level]: [...p[level], { image: "", link: "/search" }] };
    });
  };

  if (isLoading) return <TableSkeleton rows={8} />;

  const tabs: Array<{ key: TabKey; label: string; badge?: string; recommended?: boolean; icon: React.ReactNode }> = [
    { key: "modules", label: tr("Modules & Visibility"), badge: `${enabledModulesCount}/${MODULE_DEFINITIONS.length}`, recommended: true, icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
    { key: "hero_slides", label: tr("Hero Slider & Coupons"), badge: form.home_slides.length ? `${form.home_slides.length}` : undefined, recommended: layoutSpec.primaryPanels.includes("hero_slides"), icon: <Ticket className="h-3.5 w-3.5" /> },
    { key: "motion_hero", label: tr("Motion Pro Hero"), badge: activeTemplateId === "ecomercenext_motion" ? tr("Active") : undefined, recommended: activeTemplateId === "ecomercenext_motion", icon: <Film className="h-3.5 w-3.5" /> },
    { key: "banners", label: tr("Promo & Level Banners"), badge: `${form.banner_level_1.length + form.banner_level_2.length + form.banner_level_3.length}`, recommended: layoutSpec.primaryPanels.includes("banners_deals"), icon: <ImageIcon className="h-3.5 w-3.5" /> },
    { key: "display", label: tr("Density & Motion"), recommended: true, icon: <Sparkles className="h-3.5 w-3.5" /> },
    { key: "seo", label: tr("SEO & Metadata"), icon: <Globe className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5 pb-24">
      <AdminPageHeader
        title={tr("Homepage Settings Studio")}
        subtitle={tr("Customize visibility, hero media, deals, promotional banners, grid density, and SEO connected to your selected homepage layout.")}
        badge={isDirty ? tr("Unsaved Changes") : layoutSpec.name.split("—")[0].trim()}
      />

      <ConnectedHomepageBanner
        homepageSelect={activeTemplateId}
        currentPage="settings"
        onPreview={() => setPreviewOpen(true)}
      />

      <ContentTranslationsPanel embedded section="homepage_sections" />

      <StatStrip
        items={[
          { label: tr("Active Modules"), value: `${enabledModulesCount} / ${MODULE_DEFINITIONS.length}`, tone: "success" },
          { label: tr("Hero Slides"), value: form.home_slides.length },
          { label: tr("Featured Limit"), value: `${form.featured_products_limit} items` },
          { label: tr("Grid Density"), value: form.product_grid_density },
        ]}
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1.5 shadow-2xs">
        {tabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition active:scale-[0.97] cursor-pointer ${
                active
                  ? "admin-accent-btn shadow-xs"
                  : "text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    active ? "bg-white/20 text-white" : "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MODULES & VISIBILITY */}
      {activeTab === "modules" && (
        <WebsiteSectionCard
          title={tr("Storefront Section Toggles")}
          description={tr("Highlighted badges show which sections render inside your active layout ({name}).", { name: layoutSpec.name })}
          icon={<SlidersHorizontal className="h-4 w-4" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr("Filter modules...")}
                  className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-strong)]"
                />
              </div>
              <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
                {(
                  [
                    { id: "list" as const, icon: List },
                    { id: "card" as const, icon: LayoutGrid },
                    { id: "kanban" as const, icon: Columns3 },
                  ]
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setViewMode(m.id)}
                      className={`rounded-md p-1.5 cursor-pointer ${
                        viewMode === m.id
                          ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                          : "text-[var(--admin-muted)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
          }
        >
          {viewMode === "kanban" ? (
            <div className="grid gap-4 md:grid-cols-2">
              {(["Visible", "Hidden"] as const).map((lane) => {
                const isVisibleLane = lane === "Visible";
                const items = filteredModules.filter((m) => Boolean(form[m.key]) === isVisibleLane);
                return (
                  <div key={lane} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[var(--admin-ink)]">
                        {isVisibleLane ? tr("Visible on Storefront") : tr("Hidden Modules")}
                      </span>
                      <span className="rounded-full bg-[var(--admin-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                        {items.length}
                      </span>
                    </div>
                    {items.map((mod) => (
                      <div key={mod.key} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--admin-ink)]">{mod.label}</div>
                          <div className="text-[11px] text-[var(--admin-muted)]">{mod.desc}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, [mod.key]: !p[mod.key] }))}
                          className="shrink-0 rounded-lg border border-[var(--admin-line)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)] cursor-pointer"
                        >
                          {isVisibleLane ? tr("Hide") : tr("Enable")}
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={viewMode === "card" ? "grid gap-3 md:grid-cols-2" : "space-y-2.5"}>
              {filteredModules.map((mod) => {
                const supported =
                  mod.sectionKey === "promo_banners" || layoutSpec.supportedSections.includes(mod.sectionKey);
                return (
                  <WebsiteToggleRow
                    key={mod.key}
                    label={`${mod.label}${supported ? "" : ` (${tr("Other layouts")})`}`}
                    description={mod.desc}
                    checked={Boolean(form[mod.key])}
                    onChange={(next) => setForm((p) => ({ ...p, [mod.key]: next }))}
                  />
                );
              })}
            </div>
          )}

          <div className="mt-5 grid gap-4 border-t border-[var(--admin-line)] pt-5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-[var(--admin-ink)]">
                <span>{tr("Featured Products Limit")}</span>
                <span className="font-mono text-[var(--admin-accent-strong)]">{form.featured_products_limit}</span>
              </label>
              <input
                type="range"
                min={4}
                max={24}
                value={form.featured_products_limit}
                onChange={(e) => setForm((p) => ({ ...p, featured_products_limit: Number(e.target.value) }))}
                className="w-full accent-[var(--admin-accent-strong)]"
              />
            </div>
            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-[var(--admin-ink)]">
                <span>{tr("Best Selling Products Limit")}</span>
                <span className="font-mono text-[var(--admin-accent-strong)]">{form.best_selling_limit}</span>
              </label>
              <input
                type="range"
                min={4}
                max={24}
                value={form.best_selling_limit}
                onChange={(e) => setForm((p) => ({ ...p, best_selling_limit: Number(e.target.value) }))}
                className="w-full accent-[var(--admin-accent-strong)]"
              />
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      {/* TAB 2: HERO SLIDER & COUPON BAR */}
      {activeTab === "hero_slides" && (
        <div className="space-y-5">
          <WebsiteSectionCard
            title={tr("Hero Carousel Slides")}
            description={tr("Add promotional slides with linked landing pages for slider-based homepage templates.")}
            icon={<ImageIcon className="h-4 w-4" />}
            actions={
              <button
                type="button"
                onClick={addSlide}
                className="admin-accent-btn inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold cursor-pointer active:scale-[0.97]"
              >
                <Plus className="h-3.5 w-3.5" /> {tr("Add Slide")}
              </button>
            }
          >
            <div className="space-y-3">
              {form.home_slides.map((slide, idx) => (
                <div key={idx} className="grid gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Slide Title")}</label>
                    <input
                      value={slide.title || ""}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          home_slides: p.home_slides.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)),
                        }))
                      }
                      placeholder={tr("New Season Essentials")}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Banner Image URL")}</label>
                    <div className="flex gap-1.5">
                      <input
                        value={slide.image}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            home_slides: p.home_slides.map((s, i) => (i === idx ? { ...s, image: e.target.value } : s)),
                          }))
                        }
                        className={INPUT_CLS}
                      />
                      <ImagePickButton
                        label={tr("Pick")}
                        className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
                        onSelect={(file) =>
                          setForm((p) => ({
                            ...p,
                            home_slides: p.home_slides.map((s, i) => (i === idx ? { ...s, image: file.url } : s)),
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Target URL")}</label>
                    <input
                      value={slide.link}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          home_slides: p.home_slides.map((s, i) => (i === idx ? { ...s, link: e.target.value } : s)),
                        }))
                      }
                      placeholder="/flash-deals"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="flex items-end md:col-span-1">
                    <button
                      type="button"
                      onClick={() => void removeSlide(idx)}
                      className="flex h-10 w-full items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {form.home_slides.length === 0 && (
                <p className="rounded-xl border border-dashed border-[var(--admin-line)] py-8 text-center text-xs text-[var(--admin-muted)]">
                  {tr("No custom hero slides yet. Click Add Slide to create one, or default template heroes will display.")}
                </p>
              )}
            </div>
          </WebsiteSectionCard>

          <WebsiteSectionCard
            title={tr("Coupon & Voucher Spotlight Strip")}
            description={tr("Live preview updates immediately as you customize title, copy, and background.")}
            icon={<Ticket className="h-4 w-4" />}
          >
            <div
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5 text-white shadow-sm"
              style={{ backgroundColor: form.coupon_bg_color || "#111827" }}
            >
              <div>
                <div className="text-base font-black">{form.coupon_title || tr("Member Vouchers")}</div>
                <div className="mt-0.5 text-xs text-white/80">{form.coupon_subtitle}</div>
              </div>
              <span className="rounded-xl bg-white px-4 py-2 text-xs font-black text-slate-900">
                {tr("View Coupons")}
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Coupon Title")}</label>
                <input
                  value={form.coupon_title}
                  onChange={(e) => setForm((p) => ({ ...p, coupon_title: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Coupon Subtitle")}</label>
                <input
                  value={form.coupon_subtitle}
                  onChange={(e) => setForm((p) => ({ ...p, coupon_subtitle: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Banner Color")}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.coupon_bg_color || "#111827"}
                    onChange={(e) => setForm((p) => ({ ...p, coupon_bg_color: e.target.value }))}
                    className="h-10 w-12 cursor-pointer rounded-xl border border-[var(--admin-line)] bg-white p-1"
                  />
                  <input
                    value={form.coupon_bg_color}
                    onChange={(e) => setForm((p) => ({ ...p, coupon_bg_color: e.target.value }))}
                    className={`${INPUT_CLS} font-mono uppercase`}
                  />
                </div>
              </div>
            </div>
          </WebsiteSectionCard>
        </div>
      )}

      {/* TAB 3: MOTION PRO HERO */}
      {activeTab === "motion_hero" && (
        <WebsiteSectionCard
          title={tr("Kinetic Studio (Motion Pro) Hero Configuration")}
          description={
            activeTemplateId === "ecomercenext_motion"
              ? tr("Currently active on your storefront — changes apply live to your hero stage.")
              : tr("These controls power the Kinetic Studio — Motion Pro layout when selected.")
          }
          icon={<Film className="h-4 w-4" />}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Hero Media Type")}</label>
              <select
                value={form.motion_hero_media_type}
                onChange={(e) =>
                  setForm((p) => ({ ...p, motion_hero_media_type: e.target.value === "video" ? "video" : "image" }))
                }
                className={INPUT_CLS}
              >
                <option value="image">{tr("High-Resolution Editorial Image")}</option>
                <option value="video">{tr("Looping MP4 Showcase Video")}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Hero Badge")}</label>
              <input
                value={form.motion_hero_badge}
                onChange={(e) => setForm((p) => ({ ...p, motion_hero_badge: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Hero Headline")}</label>
              <input
                value={form.motion_hero_title}
                onChange={(e) => setForm((p) => ({ ...p, motion_hero_title: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Hero Subtitle")}</label>
              <input
                value={form.motion_hero_subtitle}
                onChange={(e) => setForm((p) => ({ ...p, motion_hero_subtitle: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Hero Image URL")}</label>
              <div className="flex gap-2">
                <input
                  value={form.motion_hero_image_url}
                  onChange={(e) => setForm((p) => ({ ...p, motion_hero_image_url: e.target.value }))}
                  className={INPUT_CLS}
                />
                <ImagePickButton
                  label={tr("Choose")}
                  className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
                  onSelect={(file) => setForm((p) => ({ ...p, motion_hero_image_url: file.url }))}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Hero Video URL (MP4)")}</label>
              <input
                value={form.motion_hero_video_url}
                onChange={(e) => setForm((p) => ({ ...p, motion_hero_video_url: e.target.value }))}
                placeholder="https://.../showcase.mp4"
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-2">
              <WebsiteToggleRow
                label={tr("Show Instant Smart Search Bar Inside Hero")}
                description={tr("Lets shoppers jump straight to products or brands from the hero stage.")}
                checked={form.motion_hero_show_search}
                onChange={(v) => setForm((p) => ({ ...p, motion_hero_show_search: v }))}
              />
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      {/* TAB 4: PROMO & LEVEL BANNERS */}
      {activeTab === "banners" && (
        <div className="space-y-4">
          <WebsiteSectionCard
            title={tr("Primary Dual Promo Banners")}
            description={tr("Pair two promotional campaign cards shown mid-page across storefront layouts.")}
            icon={<Megaphone className="h-4 w-4" />}
          >
            <div className="grid gap-4 md:grid-cols-2">
              {(
                [
                  { img: "home_banner1_image" as const, link: "home_banner1_link" as const, label: tr("Promo Banner 1") },
                  { img: "home_banner2_image" as const, link: "home_banner2_link" as const, label: tr("Promo Banner 2") },
                ]
              ).map((b) => (
                <div key={b.img} className="space-y-2.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4">
                  <div className="text-xs font-black text-[var(--admin-ink)]">{b.label}</div>
                  <div className="flex gap-1.5">
                    <input
                      value={form[b.img]}
                      onChange={(e) => setForm((p) => ({ ...p, [b.img]: e.target.value }))}
                      placeholder={tr("Image URL")}
                      className={INPUT_CLS}
                    />
                    <ImagePickButton
                      label={tr("Upload")}
                      className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
                      onSelect={(file) => setForm((p) => ({ ...p, [b.img]: file.url }))}
                    />
                  </div>
                  <input
                    value={form[b.link]}
                    onChange={(e) => setForm((p) => ({ ...p, [b.link]: e.target.value }))}
                    placeholder="/flash-deals"
                    className={INPUT_CLS}
                  />
                </div>
              ))}
            </div>
          </WebsiteSectionCard>

          {(["banner_level_1", "banner_level_2", "banner_level_3"] as const).map((lvl, idx) => (
            <WebsiteSectionCard
              key={lvl}
              title={tr("Banner Tier {n} (up to 3 slots)", { n: idx + 1 })}
              icon={<ImageIcon className="h-4 w-4" />}
              actions={
                <button
                  type="button"
                  disabled={form[lvl].length >= 3}
                  onClick={() => addLevelBanner(lvl)}
                  className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> {tr("Add Banner")}
                </button>
              }
            >
              <div className="space-y-2.5">
                {form[lvl].map((item, bIdx) => (
                  <div key={bIdx} className="grid gap-2.5 md:grid-cols-12">
                    <div className="flex gap-1.5 md:col-span-6">
                      <input
                        value={item.image}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            [lvl]: p[lvl].map((x, i) => (i === bIdx ? { ...x, image: e.target.value } : x)),
                          }))
                        }
                        placeholder={tr("Image URL")}
                        className={INPUT_CLS}
                      />
                      <ImagePickButton
                        label={tr("Pick")}
                        className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold cursor-pointer"
                        onSelect={(file) =>
                          setForm((p) => ({
                            ...p,
                            [lvl]: p[lvl].map((x, i) => (i === bIdx ? { ...x, image: file.url } : x)),
                          }))
                        }
                      />
                    </div>
                    <div className="md:col-span-5">
                      <input
                        value={item.link}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            [lvl]: p[lvl].map((x, i) => (i === bIdx ? { ...x, link: e.target.value } : x)),
                          }))
                        }
                        placeholder="/search"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="md:col-span-1">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({ ...p, [lvl]: p[lvl].filter((_, i) => i !== bIdx) }))
                        }
                        className="flex h-10 w-full items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {form[lvl].length === 0 && (
                  <p className="py-4 text-center text-xs text-[var(--admin-muted)]">{tr("No banners in this tier.")}</p>
                )}
              </div>
            </WebsiteSectionCard>
          ))}
        </div>
      )}

      {/* TAB 5: DISPLAY DENSITY & MOTION */}
      {activeTab === "display" && (
        <WebsiteSectionCard
          title={tr("Storefront Density & Animation Tuning")}
          description={tr("Fine-tune card density and motion responsiveness across your storefront.")}
          icon={<Sparkles className="h-4 w-4" />}
        >
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-bold text-[var(--admin-ink)]">{tr("Product Grid Density")}</label>
              <div className="grid grid-cols-3 gap-2">
                {(["compact", "balanced", "editorial"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, product_grid_density: d }))}
                    className={`rounded-xl border px-3 py-3 text-xs font-bold capitalize transition cursor-pointer ${
                      form.product_grid_density === d
                        ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)]/45 text-[var(--admin-ink)]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold text-[var(--admin-ink)]">{tr("Motion Intensity")}</label>
              <div className="grid grid-cols-3 gap-2">
                {(["subtle", "standard", "reduced"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, motion_intensity: m }))}
                    className={`rounded-xl border px-3 py-3 text-xs font-bold capitalize transition cursor-pointer ${
                      form.motion_intensity === m
                        ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)]/45 text-[var(--admin-ink)]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      {/* TAB 6: SEO */}
      {activeTab === "seo" && (
        <WebsiteSectionCard
          title={tr("Homepage SEO & Live Search Snippet")}
          description={tr("Configure bilingual search titles and descriptions with a real-time snippet preview.")}
          icon={<Globe className="h-4 w-4" />}
          actions={
            <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSeoPreviewLang("en")}
                className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                  seoPreviewLang === "en" ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)]" : "text-[var(--admin-muted)]"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setSeoPreviewLang("ar")}
                className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                  seoPreviewLang === "ar" ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)]" : "text-[var(--admin-muted)]"
                }`}
              >
                AR
              </button>
            </div>
          }
        >
          <div
            dir={seoPreviewLang === "ar" ? "rtl" : "ltr"}
            className="mb-5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-4"
          >
            <div className="text-[11px] text-[var(--admin-muted)]">https://ecomercenext.com</div>
            <div className="mt-1 text-base font-bold text-blue-700">
              {seoPreviewLang === "ar"
                ? form.home_meta_title_ar || "إيكوميرس نكست — متجر إلكتروني متعدد البائعين"
                : form.home_meta_title_en || "ecomerceNext — Modern Multi-Vendor Online Marketplace"}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {seoPreviewLang === "ar"
                ? form.home_meta_description_ar
                : form.home_meta_description_en}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Meta Title (English)")}</label>
              <input
                value={form.home_meta_title_en}
                onChange={(e) => setForm((p) => ({ ...p, home_meta_title_en: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Meta Title (Arabic)")}</label>
              <input
                dir="rtl"
                value={form.home_meta_title_ar}
                onChange={(e) => setForm((p) => ({ ...p, home_meta_title_ar: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Meta Description (English)")}</label>
              <textarea
                rows={3}
                value={form.home_meta_description_en}
                onChange={(e) => setForm((p) => ({ ...p, home_meta_description_en: e.target.value }))}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-strong)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Meta Description (Arabic)")}</label>
              <textarea
                rows={3}
                dir="rtl"
                value={form.home_meta_description_ar}
                onChange={(e) => setForm((p) => ({ ...p, home_meta_description_ar: e.target.value }))}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-strong)]"
              />
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      <WebsiteSaveBar
        saving={saving}
        dirty={isDirty}
        onSave={() => void handleSave()}
        onReset={() => void handleDiscard()}
        label={tr("Save Homepage Settings")}
        hint={tr("Connected to active layout: {name}", { name: layoutSpec.name })}
      />

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-5 py-4">
              <div>
                <h3 className="text-base font-black text-[var(--admin-ink)]">{layoutSpec.name}</h3>
                <p className="text-xs text-[var(--admin-muted)]">{layoutSpec.tagline}</p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/?preview_homepage=${activeTemplateId}`}
                  target="_blank"
                  className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> {tr("Open Full Tab")}
                </Link>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto bg-[var(--admin-bg)] p-5">
              <HomepageTemplatePreview
                template={activeTemplateId}
                direction={previewDir}
                onDirectionChange={setPreviewDir}
                isArabic={isArabic}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
