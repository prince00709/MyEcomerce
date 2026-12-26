"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Building2,
  Car,
  CheckCircle2,
  Columns3,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flame,
  Globe,
  GripVertical,
  Image as ImageIcon,
  LayoutGrid,
  LayoutTemplate,
  List,
  Megaphone,
  Plus,
  RotateCcw,
  Save,
  Search,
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
  HomepageTemplateThumbnail,
  type PreviewDirection,
} from "@/components/admin/website/HomepageTemplatePreview";
import { WebsiteToggleRow } from "@/components/admin/website/WebsiteSetupPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { localizePair } from "@/lib/i18n";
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
  show_vehicle_finder: boolean;
  show_featured_categories: boolean;
  show_flash_deals: boolean;
  show_best_selling: boolean;
  show_top_brands: boolean;
  show_promo_banners: boolean;
  show_b2b_banner: boolean;
  featured_products_limit: number;
  best_selling_limit: number;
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

interface TemplateOption {
  id: string;
  name: string;
  name_ar?: string;
  description: string;
  description_ar?: string;
  badge?: string;
  preview_image?: string;
}

interface SelectHomepageResponse {
  homepage_select: string;
  options: TemplateOption[];
}

type ModuleKey =
  | "show_hero_slider"
  | "show_vehicle_finder"
  | "show_featured_categories"
  | "show_flash_deals"
  | "show_best_selling"
  | "show_top_brands"
  | "show_promo_banners"
  | "show_b2b_banner";

type TabKey = "modules" | "slider_deals" | "motion_hero" | "banners" | "seo";
type ViewMode = "list" | "card" | "kanban";

interface ModuleDefinition {
  key: ModuleKey;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
  group: string;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    key: "show_hero_slider",
    get labelEn() { return tr("Hero Slider"); },
    labelAr: "السلايدر الرئيسي (Hero)",
    descEn: "Top hero showcase & primary call-to-action slides",
    descAr: "عرض البانر الرئيسي أعلى الصفحة",
    get group() { return tr("Hero & Discovery"); },
    accent: "bg-rose-50 text-[#E31824] border-rose-200",
    icon: Sparkles,
  },
  {
    key: "show_featured_categories",
    get labelEn() { return tr("Featured Categories"); },
    labelAr: "الأقسام المميزة",
    descEn: "Primary marketplace category grid",
    descAr: "شبكة الأقسام الرئيسية للمتجر",
    get group() { return tr("Catalog & Products"); },
    accent: "bg-indigo-50 text-indigo-700 border-indigo-200",
    icon: LayoutGrid,
  },
  {
    key: "show_flash_deals",
    get labelEn() { return tr("Flash Deals"); },
    labelAr: "العروض السريعة (Flash Deals)",
    descEn: "Time-limited flash sale promotions with countdowns",
    descAr: "قسم العروض المؤقتة بخصومات فورية",
    get group() { return tr("Catalog & Products"); },
    accent: "bg-amber-50 text-amber-700 border-amber-200",
    icon: Flame,
  },
  {
    key: "show_best_selling",
    get labelEn() { return tr("Best Selling Products"); },
    labelAr: "الأكثر مبيعاً",
    descEn: "Top-ordered OEM & aftermarket replacement parts",
    descAr: "عرض المنتجات الأكثر طلباً",
    get group() { return tr("Catalog & Products"); },
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: Tag,
  },
  {
    key: "show_top_brands",
    get labelEn() { return tr("Top Brands Showcase"); },
    labelAr: "أفضل الماركات",
    descEn: "OEM & OES manufacturer brand marquee & strip",
    descAr: "شريط شعارات الشركات المصنعة",
    get group() { return tr("Trust & Brands"); },
    accent: "bg-violet-50 text-violet-700 border-violet-200",
    icon: Award,
  },
  {
    key: "show_promo_banners",
    get labelEn() { return tr("Promotional Banners"); },
    labelAr: "البانرات الترويجية",
    descEn: "Dual promotional campaign banners configured in Banners tab",
    descAr: "بانرات الحملات والعروض المزدوجة",
    get group() { return tr("Campaigns & B2B"); },
    accent: "bg-orange-50 text-orange-700 border-orange-200",
    icon: Megaphone,
  },
  {
    key: "show_b2b_banner",
    get labelEn() { return tr("B2B & RFQ Banner"); },
    labelAr: "بانر الأعمال B2B و RFQ",
    descEn: "Workshop, garage & fleet wholesale procurement callout",
    descAr: "دعوة الورش والشركات لطلب التسعير",
    get group() { return tr("Campaigns & B2B"); },
    accent: "bg-slate-900 text-white border-slate-800",
    icon: Building2,
  },
];

const DEFAULT_FORM: HomepageSettingsForm = {
  show_hero_slider: true,
  show_vehicle_finder: true,
  show_featured_categories: true,
  show_flash_deals: true,
  show_best_selling: true,
  show_top_brands: true,
  show_promo_banners: true,
  show_b2b_banner: true,
  featured_products_limit: 12,
  best_selling_limit: 8,
  home_banner1_image: "",
  home_banner1_link: "/search",
  home_banner2_image: "",
  home_banner2_link: "/flash-deals",
  motion_hero_media_type: "video",
  motion_hero_video_url: "",
  motion_hero_image_url: "",
  motion_hero_show_search: true,
  motion_hero_badge: "",
  motion_hero_title: "",
  motion_hero_subtitle: "",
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
  coupon_bg_color: "#E31824",
  coupon_title: "Unlock Exclusive B2B & OEM Coupons",
  coupon_subtitle: "Save up to 20% on bulk brake pads, filters, and engine oil orders.",
};

function ToggleSwitch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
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
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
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

  // Template Preview Modal state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [previewDir, setPreviewDir] = useState<PreviewDirection>("ltr");
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!previewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewOpen]);

  // Kanban Drag & Drop state
  const [draggedModuleKey, setDraggedModuleKey] = useState<ModuleKey | null>(null);
  const [dragOverLane, setDragOverLane] = useState<"active" | "hidden" | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-homepage-settings"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            settings: HomepageSettingsForm;
            homepage_select: string;
          }>
        >("/admin/website/homepage-settings")
      ).data.data,
  });

  const { data: templateData } = useQuery({
    queryKey: ["admin-website-select-homepage"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SelectHomepageResponse>>("/admin/website/select-homepage")).data.data,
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

  const activeTemplateId = data?.homepage_select || templateData?.homepage_select || "ecomercenext_default";
  const allTemplates = templateData?.options || [];
  const activeTemplateObj = allTemplates.find((o) => o.id === activeTemplateId);
  const modalTemplateId = previewTemplateId || activeTemplateId;
  const modalTemplateObj = allTemplates.find((o) => o.id === modalTemplateId) || activeTemplateObj;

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
      (m) =>
        m.labelEn.toLowerCase().includes(q) ||
        m.labelAr.toLowerCase().includes(q) ||
        m.descEn.toLowerCase().includes(q) ||
        m.group.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const activeModules = filteredModules.filter((m) => form[m.key]);
  const hiddenModules = filteredModules.filter((m) => !form[m.key]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put("/admin/website/homepage-settings", { settings: form });
      setSavedSnapshot(form);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-homepage-settings"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(tr("Homepage settings saved successfully."));
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setAllModules = (enabled: boolean) => {
    setForm((prev) => ({
      ...prev,
      show_hero_slider: enabled,
      show_vehicle_finder: enabled,
      show_featured_categories: enabled,
      show_flash_deals: enabled,
      show_best_selling: enabled,
      show_top_brands: enabled,
      show_promo_banners: enabled,
      show_b2b_banner: enabled,
    }));
  };

  const handleKanbanDrop = (targetEnabled: boolean) => {
    if (!draggedModuleKey) return;
    setForm((prev) => ({ ...prev, [draggedModuleKey]: targetEnabled }));
    setDraggedModuleKey(null);
    setDragOverLane(null);
  };

  if (isLoading) return <TableSkeleton rows={8} />;

  const tabs: Array<{ key: TabKey; label: string; badge?: string; icon: React.ReactNode }> = [
    {
      key: "modules",
      label: tr("Homepage Modules"),
      badge: `${enabledModulesCount}/${MODULE_DEFINITIONS.length}`,
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
    },
    {
      key: "slider_deals",
      label: tr("Slider, Deals & Coupon"),
      badge: form.home_slides.length > 0 ? `${form.home_slides.length}` : undefined,
      icon: <Ticket className="h-3.5 w-3.5" />,
    },
    {
      key: "motion_hero",
      label: tr("Motion Pro Hero"),
      badge: activeTemplateId === "ecomercenext_motion" ? "Active" : undefined,
      icon: <Film className="h-3.5 w-3.5" />,
    },
    {
      key: "banners",
      label: tr("Promo & Level Banners"),
      badge:
        form.banner_level_1.length + form.banner_level_2.length + form.banner_level_3.length > 0
          ? `${form.banner_level_1.length + form.banner_level_2.length + form.banner_level_3.length}`
          : undefined,
      icon: <ImageIcon className="h-3.5 w-3.5" />,
    },
    {
      key: "seo",
      label: tr("SEO & Metadata"),
      icon: <Globe className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={tr("Homepage Settings Studio")}
        subtitle={
          tr("Manage storefront module visibility, Motion Pro hero media, promotional banners, and SEO with live template preview.")
        }
        badge={isDirty ? tr("Unsaved Changes") : `${enabledModulesCount}/${MODULE_DEFINITIONS.length} Active`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#E31824] px-3.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#B9121C] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              {tr("Preview Template")}
            </button>
            <Link
              href="/admin/website/select-homepage"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              {tr("Switch Template")}
            </Link>
            <Link
              href="/"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Open Storefront")}
            </Link>
          </div>
        }
      />
      <ContentTranslationsPanel embedded section="homepage_sections" />

      {/* Active Template Banner Card */}
      <div
        style={{
          background: "linear-gradient(135deg, #FFFFFF 0%, #FFF5F5 52%, #F8FAFC 100%)",
        }}
        className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200/90 p-4 shadow-xs sm:flex-row sm:items-center"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            onClick={() => setPreviewOpen(true)}
            className="group relative h-20 w-32 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-2xs cursor-pointer"
          >
            <HomepageTemplateThumbnail
              template={activeTemplateId}
              direction={previewDir}
              previewImage={activeTemplateObj?.preview_image}
              alt={activeTemplateObj?.name || activeTemplateId}
            />
            <span className="absolute inset-0 flex items-center justify-center bg-slate-950/0 text-white opacity-0 transition group-hover:bg-slate-950/40 group-hover:opacity-100">
              <Eye className="h-4 w-4" />
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3 w-3" /> {tr("Active Storefront Template")}</span>
              {activeTemplateObj?.badge && (
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#E31824] border border-rose-200">
                  {activeTemplateObj.badge}
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-base font-black text-slate-950">
              {localizePair(activeTemplateObj?.name || activeTemplateId, (isArabic && activeTemplateObj?.name_ar) ? activeTemplateObj.name_ar : undefined, (activeTemplateObj as unknown as Record<string, unknown> | null | undefined)?.["name_bd"])}
            </h2>
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
              {(localizePair(activeTemplateObj?.description, (isArabic && activeTemplateObj?.description_ar) ? activeTemplateObj.description_ar : undefined, (activeTemplateObj as unknown as Record<string, unknown> | null | undefined)?.["description_bd"])) ||
                tr("Your live storefront homepage uses this template with the settings configured below.")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-[#E31824] transition cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            {tr("Full Preview")}</button>
          <Link
            href="/admin/ecomercenext/homepage"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:border-slate-900 hover:text-slate-950 transition"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            {tr("Manage Section Order")}</Link>
        </div>
      </div>

      {/* KPI Stat Strip */}
      <StatStrip
        items={[
          {
            label: tr("Active Modules"),
            value: `${enabledModulesCount} / ${MODULE_DEFINITIONS.length}`,
            tone: "success",
            hint: `${MODULE_DEFINITIONS.length - enabledModulesCount} hidden`,
          },
          {
            label: tr("Featured Limit"),
            value: form.featured_products_limit,
            hint: tr("Products per showcase"),
          },
          {
            label: tr("Best Selling Limit"),
            value: form.best_selling_limit,
            hint: tr("Top-ordered items"),
          },
          {
            label: tr("Motion Hero Mode"),
            value: form.motion_hero_media_type === "video" ? "Video" : "Image",
            tone: activeTemplateId === "ecomercenext_motion" ? "danger" : "default",
            hint: form.motion_hero_show_search ? tr("Search bar ON") : tr("Search bar OFF"),
          },
        ]}
      />

      {/* Primary Tabs + View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? "bg-slate-950 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeTab === "modules" && (
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(
              [
                { id: "list", label: tr("List"), icon: List },
                { id: "card", label: tr("Cards"), icon: LayoutGrid },
                { id: "kanban", label: tr("Kanban"), icon: Columns3 },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              const isCurrent = viewMode === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    isCurrent
                      ? "bg-white text-[#E31824] shadow-2xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* TAB 1: HOMEPAGE MODULES (List | Card | Kanban + Limits) */}
      {activeTab === "modules" && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr("Search modules by name or group...")}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-900 focus:border-[#E31824] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAllModules(true)}
                className="inline-flex h-8 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
              >
                {tr("Enable All")}</button>
              <button
                type="button"
                onClick={() => setAllModules(false)}
                className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                {tr("Hide All")}</button>
            </div>
          </div>

          {viewMode === "list" ? (
            /* LIST VIEW (Default) */
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs divide-y divide-slate-100">
              {filteredModules.map((mod) => {
                const Icon = mod.icon;
                const enabled = form[mod.key];
                return (
                  <div
                    key={mod.key}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-50/70"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${mod.accent}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-950">
                            {localizePair(mod.labelEn, mod.labelAr, (mod as unknown as Record<string, unknown> | null | undefined)?.["labelBd"])}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {mod.group}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            {enabled ? tr("Visible") : tr("Hidden")}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {localizePair(mod.descEn, mod.descAr, (mod as unknown as Record<string, unknown> | null | undefined)?.["descBd"])}
                        </p>
                      </div>
                    </div>

                    <ToggleSwitch
                      checked={enabled}
                      label={tr("Toggle {labelEn}", { labelEn: mod.labelEn })}
                      onChange={() => setForm((prev) => ({ ...prev, [mod.key]: !prev[mod.key] }))}
                    />
                  </div>
                );
              })}
            </div>
          ) : viewMode === "card" ? (
            /* CARD VIEW */
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredModules.map((mod) => {
                const Icon = mod.icon;
                const enabled = form[mod.key];
                return (
                  <div
                    key={mod.key}
                    className={`flex flex-col justify-between rounded-2xl border p-4 shadow-2xs transition hover:shadow-md ${
                      enabled
                        ? "border-slate-200 bg-white"
                        : "border-dashed border-slate-300 bg-slate-50/70 opacity-85"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-xl border ${mod.accent}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <ToggleSwitch
                          checked={enabled}
                          label={tr("Toggle {labelEn}", { labelEn: mod.labelEn })}
                          onChange={() => setForm((prev) => ({ ...prev, [mod.key]: !prev[mod.key] }))}
                        />
                      </div>
                      <span className="mt-3 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {mod.group}
                      </span>
                      <h3 className="mt-1.5 text-sm font-black text-slate-950">
                        {localizePair(mod.labelEn, mod.labelAr, (mod as unknown as Record<string, unknown> | null | undefined)?.["labelBd"])}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        {localizePair(mod.descEn, mod.descAr, (mod as unknown as Record<string, unknown> | null | undefined)?.["descBd"])}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] font-bold">
                      <span className={enabled ? "text-emerald-600" : "text-slate-400"}>
                        {enabled ? tr("Active on Storefront") : tr("Hidden from Storefront")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* KANBAN VIEW (Drag & Drop between Visible and Hidden) */
            <div className="grid gap-5 lg:grid-cols-2">
              {[
                {
                  id: "active" as const,
                  title: tr("Visible on Storefront"),
                  subtitle: tr("Drag cards here to enable them on the homepage"),
                  tone: "border-emerald-200 bg-emerald-50/40",
                  badgeTone: "bg-emerald-600 text-white",
                  items: activeModules,
                  targetEnabled: true,
                },
                {
                  id: "hidden" as const,
                  title: tr("Hidden / Disabled"),
                  subtitle: tr("Drag cards here to hide them without losing config"),
                  tone: "border-slate-200 bg-slate-50/80",
                  badgeTone: "bg-slate-500 text-white",
                  items: hiddenModules,
                  targetEnabled: false,
                },
              ].map((lane) => (
                <div
                  key={lane.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverLane !== lane.id) setDragOverLane(lane.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverLane === lane.id) setDragOverLane(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleKanbanDrop(lane.targetEnabled);
                  }}
                  className={`rounded-2xl border p-4 transition ${lane.tone} ${
                    dragOverLane === lane.id ? "ring-2 ring-[#E31824] ring-offset-1" : ""
                  }`}
                >
                  <div className="mb-3.5 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-slate-950">{lane.title}</h3>
                      <p className="text-[11px] text-slate-500">{lane.subtitle}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${lane.badgeTone}`}>
                      {lane.items.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {lane.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-xs text-slate-400">
                        {tr("Drop a module card here.")}</div>
                    ) : (
                      lane.items.map((mod) => {
                        const Icon = mod.icon;
                        const isDragging = draggedModuleKey === mod.key;
                        return (
                          <div
                            key={mod.key}
                            draggable
                            onDragStart={(e) => {
                              setDraggedModuleKey(mod.key);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", mod.key);
                            }}
                            onDragEnd={() => {
                              setDraggedModuleKey(null);
                              setDragOverLane(null);
                            }}
                            className={`flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs transition cursor-grab active:cursor-grabbing hover:border-slate-300 ${
                              isDragging ? "opacity-45" : ""
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GripVertical className="h-4 w-4 shrink-0 text-slate-300" />
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${mod.accent}`}
                              >
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-extrabold text-slate-950">
                                  {localizePair(mod.labelEn, mod.labelAr, (mod as unknown as Record<string, unknown> | null | undefined)?.["labelBd"])}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {localizePair(mod.descEn, mod.descAr, (mod as unknown as Record<string, unknown> | null | undefined)?.["descBd"])}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setForm((prev) => ({ ...prev, [mod.key]: !lane.targetEnabled }))}
                              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                                lane.targetEnabled
                                  ? "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                                  : "bg-emerald-600 text-white hover:bg-emerald-700"
                              }`}
                            >
                              {lane.targetEnabled ? tr("Hide") : tr("Enable")}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Product Limits Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="mb-4">
              <h3 className="text-sm font-black text-slate-950">
                {tr("Product Grid Display Limits")}
              </h3>
              <p className="text-xs text-slate-500">
                {tr("Control how many products appear in each storefront showcase row (4 – 24 items).")}</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700">
                    {tr("Featured Products Limit")}
                  </label>
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white">
                    {form.featured_products_limit} items
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={24}
                  value={form.featured_products_limit}
                  onChange={(e) =>
                    setForm({ ...form, featured_products_limit: Number(e.target.value) || 12 })
                  }
                  className="w-full accent-[#E31824] cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-[10px] font-semibold text-slate-400">
                  <span>4</span>
                  <span>12</span>
                  <span>24</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700">
                    {tr("Best Selling Limit")}
                  </label>
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white">
                    {form.best_selling_limit} items
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={24}
                  value={form.best_selling_limit}
                  onChange={(e) =>
                    setForm({ ...form, best_selling_limit: Number(e.target.value) || 8 })
                  }
                  className="w-full accent-[#E31824] cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-[10px] font-semibold text-slate-400">
                  <span>4</span>
                  <span>12</span>
                  <span>24</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MOTION PRO HERO BANNER */}
      {activeTab === "motion_hero" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-950">
                  {tr("Motion Pro Hero Banner Configuration")}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr("Applies exclusively to")}{" "}<span className="font-bold text-slate-800">{tr("ecomerceNext — Motion Pro")}</span> {tr("without affecting other templates.")}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  activeTemplateId === "ecomercenext_motion"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                {activeTemplateId === "ecomercenext_motion" ? tr("Active Template") : tr("Template Not Active")}
              </span>
            </div>

            {/* Visual Media Type Selector */}
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-700">
                {tr("Banner Media Type")}
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      id: "video",
                      title: tr("Video / Cinematic"),
                      desc: tr("Full-bleed looping MP4/WebM or smooth ambient animation"),
                      icon: Film,
                    },
                    {
                      id: "image",
                      title: tr("Static Hero Image"),
                      desc: tr("High-resolution automotive photography with gradient overlay"),
                      icon: ImageIcon,
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const selected = form.motion_hero_media_type === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm({ ...form, motion_hero_media_type: opt.id })}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                        selected
                          ? "border-[#E31824] bg-rose-50/40 ring-1 ring-[#E31824]"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          selected ? "bg-[#E31824] text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-extrabold text-slate-950">{opt.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {tr("Banner Video URL (MP4 / WebM)")}</label>
                <input
                  type="text"
                  value={form.motion_hero_video_url}
                  onChange={(e) => setForm({ ...form, motion_hero_video_url: e.target.value })}
                  placeholder="/videos/hero.mp4 or https://..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {tr("Banner Image / Poster URL")}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.motion_hero_image_url}
                    onChange={(e) => setForm({ ...form, motion_hero_image_url: e.target.value })}
                    placeholder="/uploads/all/ecomercenext/hero-1.jpg"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                  />
                  <ImagePickButton
                    label={tr("Upload")}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                    onSelect={(file) => setForm((p) => ({ ...p, motion_hero_image_url: file.url }))}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {tr("Custom Banner Badge (optional)")}</label>
                <input
                  type="text"
                  value={form.motion_hero_badge}
                  onChange={(e) => setForm({ ...form, motion_hero_badge: e.target.value })}
                  placeholder={tr("GENUINE OEM & AFTERMARKET AUTO PARTS")}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {tr("Custom Banner Headline (optional)")}</label>
                <input
                  type="text"
                  value={form.motion_hero_title}
                  onChange={(e) => setForm({ ...form, motion_hero_title: e.target.value })}
                  placeholder={tr("Leave blank to use live Hero Slider title")}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                {tr("Custom Banner Subtitle (optional)")}</label>
              <input
                type="text"
                value={form.motion_hero_subtitle}
                onChange={(e) => setForm({ ...form, motion_hero_subtitle: e.target.value })}
                placeholder={tr("Leave blank to use live Hero Slider description")}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>

            <WebsiteToggleRow
              label={tr("Show Instant OEM / Part Search Bar in Banner")}
              description={
                tr("Toggle the integrated OEM / SKU / Part Name search bar inside the Motion Pro hero banner.")
              }
              checked={form.motion_hero_show_search}
              onChange={(v) => setForm({ ...form, motion_hero_show_search: v })}
            />
          </div>

          {/* Live Motion Hero Mini Preview */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                {tr("Live Hero Preview")}</h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                {form.motion_hero_media_type === "video" ? tr("Video Mode") : tr("Image Mode")}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-white min-h-[270px] flex flex-col justify-center">
              {form.motion_hero_image_url && !brokenImages[form.motion_hero_image_url] ? (
                <img
                  src={form.motion_hero_image_url}
                  alt={tr("Hero preview")}
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, [form.motion_hero_image_url]: true }))
                  }
                  className="absolute inset-0 h-full w-full object-cover opacity-45"
                />
              ) : (
                <div
                  className="absolute inset-0 opacity-80"
                  style={{
                    background:
                      "radial-gradient(circle at 20% 20%, rgba(227,24,36,0.35), transparent 55%), linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
                  }}
                />
              )}
              <div className="relative z-10 space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-sm">
                  <Sparkles className="h-3 w-3 text-[#E31824]" />
                  {form.motion_hero_badge || tr("GENUINE OEM & AFTERMARKET AUTO PARTS")}
                </span>
                <h4 className="text-xl font-black leading-tight">
                  {form.motion_hero_title || tr("Precision Auto Parts for Every Vehicle")}
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {form.motion_hero_subtitle ||
                    tr("Search by OEM part number, VIN, or vehicle make & model with instant UAE delivery.")}
                </p>
                {form.motion_hero_show_search && (
                  <div className="mt-2 flex items-center gap-2 rounded-xl bg-white/95 p-1.5 text-slate-500 shadow-lg">
                    <Search className="ml-2 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="flex-1 truncate text-[11px] font-medium">
                      {tr("Search OEM #, SKU, or Part Name...")}</span>
                    <span className="rounded-lg bg-[#E31824] px-3 py-1 text-[10px] font-extrabold text-white">
                      {tr("Search")}</span>
                  </div>
                )}
              </div>
            </div>

            <Link
              href="/?preview_homepage=ecomercenext_motion"
              target="_blank"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Open Full Motion Pro Preview")}</Link>
          </div>
        </div>
      )}

      {/* TAB: HOME SLIDER, TODAY'S DEAL & COUPON SPOTLIGHT */}
      {activeTab === "slider_deals" && (
        <div className="space-y-6">
          {/* 1. Home Slider Repeater */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-950">
                  {tr("Home Slider Photos & Links")}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr("Add dynamic hero slides with image uploads, titles, and destination URLs (recommended 1600x520).")}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    home_slides: [...prev.home_slides, { image: "", link: "/search", title: "" }],
                  }))
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E31824] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#c8141f]"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add Slide")}
              </button>
            </div>

            {form.home_slides.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                <ImageIcon className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                <p className="text-xs font-bold text-slate-600">
                  {tr("No custom slides configured yet.")}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {tr("Click \"Add Slide\" to build your dynamic homepage hero carousel.")}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {form.home_slides.map((slide, idx) => {
                  return (
                    <div
                      key={idx}
                      className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 md:grid-cols-12"
                    >
                      <div className="md:col-span-4">
                        <div className="relative flex h-32 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                          {slide.image ? (
                            <img src={slide.image} alt={slide.title || tr("Slide {idx}", { idx: idx + 1 })} className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">{tr("No slide image")}</span>
                          )}
                          <span className="absolute left-2 top-2 rounded-full bg-slate-950/75 px-2 py-0.5 text-[10px] font-extrabold text-white">
                            #{idx + 1}
                          </span>
                        </div>
                      </div>
                      <div className="space-y-2.5 md:col-span-8">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={slide.image}
                            onChange={(e) => {
                              const next = [...form.home_slides];
                              next[idx] = { ...next[idx], image: e.target.value };
                              setForm({ ...form, home_slides: next });
                            }}
                            placeholder="/uploads/hero-slide-1.jpg"
                            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-[#E31824] focus:outline-none"
                          />
                          <ImagePickButton
                            label={tr("Upload")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                            onSelect={(file) => {
                              setForm((prev) => {
                                const next = [...prev.home_slides];
                                next[idx] = { ...next[idx], image: file.url };
                                return { ...prev, home_slides: next };
                              });
                            }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                home_slides: prev.home_slides.filter((_, i) => i !== idx),
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            value={slide.title || ""}
                            onChange={(e) => {
                              const next = [...form.home_slides];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setForm({ ...form, home_slides: next });
                            }}
                            placeholder={tr("Slide Title / Alt Text (optional)")}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-[#E31824] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={slide.link}
                            onChange={(e) => {
                              const next = [...form.home_slides];
                              next[idx] = { ...next[idx], link: e.target.value };
                              setForm({ ...form, home_slides: next });
                            }}
                            placeholder="/search?category=brakes"
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-[#E31824] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Today's Deal Section */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
              <div>
                <h3 className="text-sm font-black text-slate-950">
                  {tr("Today's Deal Banners & Styling")}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr("Configure responsive Today's Deal banners, background color, and light/dark text contrast.")}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { key: "todays_deal_large_banner" as const, label: tr("Large Banner (Desktop)") },
                  { key: "todays_deal_small_banner" as const, label: tr("Small Banner (Mobile)") },
                ].map((item) => {
                  const val = form[item.key];
                  return (
                    <div key={item.key} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <span className="block text-xs font-extrabold text-slate-800">{item.label}</span>
                      <div className="flex h-24 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                        {val ? (
                          <img src={val} alt={item.label} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">{tr("No banner set")}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => setForm({ ...form, [item.key]: e.target.value })}
                          placeholder="/uploads/todays-deal.jpg"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                        />
                        <ImagePickButton
                          label={tr("Upload")}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                          onSelect={(file) => setForm((p) => ({ ...p, [item.key]: file.url }))}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {tr("Today's Deal Background Color")}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={form.todays_deal_bg_color || "#111111"}
                      onChange={(e) => setForm({ ...form, todays_deal_bg_color: e.target.value })}
                      className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                    />
                    <input
                      type="text"
                      value={form.todays_deal_bg_color}
                      onChange={(e) => setForm({ ...form, todays_deal_bg_color: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs uppercase"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    {tr("Today's Deal Text Color")}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["light", "dark"] as const).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => setForm({ ...form, todays_deal_text_color: tone })}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold capitalize transition-colors ${
                          form.todays_deal_text_color === tone
                            ? "border-[#E31824] bg-red-50/50 text-[#E31824]"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {tone}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Coupon Spotlight Section + Live Preview */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
              <div>
                <h3 className="text-sm font-black text-slate-950">
                  {tr("Coupon Spotlight Section")}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr("Customize the homepage coupon strip background, headline, and subtitle.")}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {tr("Coupon Background Color")}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.coupon_bg_color || "#E31824"}
                    onChange={(e) => setForm({ ...form, coupon_bg_color: e.target.value })}
                    className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={form.coupon_bg_color}
                    onChange={(e) => setForm({ ...form, coupon_bg_color: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {tr("Coupon Title")}
                </label>
                <input
                  type="text"
                  value={form.coupon_title}
                  onChange={(e) => setForm({ ...form, coupon_title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-[#E31824] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {tr("Coupon Subtitle")}
                </label>
                <textarea
                  rows={2}
                  value={form.coupon_subtitle}
                  onChange={(e) => setForm({ ...form, coupon_subtitle: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-[#E31824] focus:outline-none"
                />
              </div>

              {/* Live Coupon Strip Preview */}
              <div
                className="rounded-xl p-4 text-white shadow-sm"
                style={{ backgroundColor: form.coupon_bg_color || "#E31824" }}
              >
                <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-white/80">
                  <Ticket className="h-3.5 w-3.5" />
                  {tr("Live Coupon Strip Preview")}</div>
                <p className="mt-1 text-sm font-black">{form.coupon_title || tr("Coupon Title")}</p>
                <p className="mt-0.5 text-xs text-white/90">{form.coupon_subtitle || tr("Coupon subtitle appears here.")}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PROMOTIONAL HOME BANNERS & BANNER LEVELS 1-3 */}
      {activeTab === "banners" && (
        <div className="space-y-6">
          <div className="grid gap-5 md:grid-cols-2">
            {[
              {
                title: tr("Promotional Banner 1"),
                imageKey: "home_banner1_image" as const,
                linkKey: "home_banner1_link" as const,
                placeholderImg: "/uploads/banner-1.jpg",
                placeholderLink: "/search",
              },
              {
                title: tr("Promotional Banner 2"),
                imageKey: "home_banner2_image" as const,
                linkKey: "home_banner2_link" as const,
                placeholderImg: "/uploads/banner-2.jpg",
                placeholderLink: "/flash-deals",
              },
            ].map((b) => {
              const imgUrl = form[b.imageKey];
              const linkUrl = form[b.linkKey];
              return (
                <div
                  key={b.title}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                >
                  {/* Live Image Preview */}
                  <div className="relative flex h-40 items-center justify-center overflow-hidden bg-slate-100 border-b border-slate-200">
                    {imgUrl && !brokenImages[imgUrl] ? (
                      <img
                        src={imgUrl}
                        alt={b.title}
                        onError={() => setBrokenImages((prev) => ({ ...prev, [imgUrl]: true }))}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-slate-400">
                        <ImageIcon className="h-7 w-7" />
                        <span className="text-xs font-semibold">
                          {imgUrl ? tr("Image preview unavailable for this URL") : tr("No banner image set")}
                        </span>
                      </div>
                    )}
                    <span className="absolute left-3 top-3 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-extrabold text-white backdrop-blur-xs">
                      {b.title}
                    </span>
                  </div>

                  <div className="space-y-3 p-4">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Image URL")}</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder={tr("Image URL (e.g. {placeholderImg})", { placeholderImg: b.placeholderImg })}
                          value={imgUrl}
                          onChange={(e) => setForm({ ...form, [b.imageKey]: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                        />
                        <ImagePickButton
                          label={tr("Upload")}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                          onSelect={(file) => setForm((p) => ({ ...p, [b.imageKey]: file.url }))}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Destination Link")}</label>
                      <input
                        type="text"
                        placeholder={tr("Target Link (e.g. {placeholderLink})", { placeholderLink: b.placeholderLink })}
                        value={linkUrl}
                        onChange={(e) => setForm({ ...form, [b.linkKey]: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Banner Levels 1, 2 & 3 (up to 3 banners per level, inspired by partshub) */}
          {(
            [
              {
                key: "banner_level_1" as const,
                title: tr("Banner Level 1 (Max 3 Banners)"),
                desc: tr("Displayed below featured categories (up to 3 side-by-side)."),
              },
              {
                key: "banner_level_2" as const,
                title: tr("Banner Level 2 (Max 3 Banners)"),
                desc: tr("Displayed mid-page between product carousels (up to 3 side-by-side)."),
              },
              {
                key: "banner_level_3" as const,
                title: tr("Banner Level 3 (Max 3 Banners)"),
                desc: tr("Displayed above top brands / footer CTA (up to 3 side-by-side)."),
              },
            ] as const
          ).map((lvl) => {
            const items = form[lvl.key];
            return (
              <div key={lvl.key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-slate-950">{lvl.title}</h3>
                    <p className="text-xs text-slate-500">{lvl.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={items.length >= 3}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        [lvl.key]: [...prev[lvl.key], { image: "", link: "/search" }],
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tr("Add Banner")} ({items.length}/3)
                  </button>
                </div>

                {items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-5 text-center text-xs text-slate-500">
                    {tr("No banners added to this level yet.")}
                  </p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-3">
                    {items.map((item, idx) => {
                      return (
                        <div key={idx} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                          <div className="relative flex h-28 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                            {item.image ? (
                              <img src={item.image} alt={`${lvl.title} #${idx + 1}`} className="h-full w-full object-cover" />
                            ) : (
                              <span className="text-[11px] font-semibold text-slate-400">{tr("No image")}</span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  [lvl.key]: prev[lvl.key].filter((_, i) => i !== idx),
                                }))
                              }
                              className="absolute right-2 top-2 rounded-lg bg-rose-600/90 p-1 text-white hover:bg-rose-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={item.image}
                              onChange={(e) => {
                                const next = [...items];
                                next[idx] = { ...next[idx], image: e.target.value };
                                setForm({ ...form, [lvl.key]: next });
                              }}
                              placeholder="/uploads/level-banner.jpg"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                            />
                            <ImagePickButton
                              label={tr("Upload")}
                              className="inline-flex shrink-0 items-center rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                              onSelect={(file) => {
                                setForm((prev) => {
                                  const next = [...prev[lvl.key]];
                                  next[idx] = { ...next[idx], image: file.url };
                                  return { ...prev, [lvl.key]: next };
                                });
                              }}
                            />
                          </div>
                          <input
                            type="text"
                            value={item.link}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx] = { ...next[idx], link: e.target.value };
                              setForm({ ...form, [lvl.key]: next });
                            }}
                            placeholder="/search"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: SEO & METADATA */}
      {activeTab === "seo" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
            <h3 className="text-sm font-black text-slate-950">
              {tr("Bilingual Homepage SEO Metadata")}
            </h3>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">{tr("Meta Title (English)")}</label>
                  <span className="text-[10px] font-bold text-slate-400">
                    {form.home_meta_title_en.length} / 60
                  </span>
                </div>
                <input
                  type="text"
                  value={form.home_meta_title_en}
                  onChange={(e) => setForm({ ...form, home_meta_title_en: e.target.value })}
                  placeholder={tr("ecomerceNext — Genuine Auto Parts UAE")}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">{tr("Meta Title (Arabic)")}</label>
                  <span className="text-[10px] font-bold text-slate-400">
                    {form.home_meta_title_ar.length} / 60
                  </span>
                </div>
                <input
                  type="text"
                  dir="rtl"
                  value={form.home_meta_title_ar}
                  onChange={(e) => setForm({ ...form, home_meta_title_ar: e.target.value })}
                  placeholder="إيكوميرس نكست — قطع غيار السيارات الأصلية"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">{tr("Meta Description (English)")}</label>
                  <span className="text-[10px] font-bold text-slate-400">
                    {form.home_meta_description_en.length} / 160
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={form.home_meta_description_en}
                  onChange={(e) => setForm({ ...form, home_meta_description_en: e.target.value })}
                  placeholder={tr("Shop genuine OEM and aftermarket automotive spare parts with VIN fitment verification...")}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">{tr("Meta Description (Arabic)")}</label>
                  <span className="text-[10px] font-bold text-slate-400">
                    {form.home_meta_description_ar.length} / 160
                  </span>
                </div>
                <textarea
                  rows={4}
                  dir="rtl"
                  value={form.home_meta_description_ar}
                  onChange={(e) => setForm({ ...form, home_meta_description_ar: e.target.value })}
                  placeholder="تسوق قطع غيار السيارات الأصلية مع التحقق من التوافق برقم الهيكل..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Live Google Search Snippet Preview */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                {tr("Search Engine Preview")}</h3>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setSeoPreviewLang("en")}
                  className={`rounded-md px-2.5 py-1 cursor-pointer ${
                    seoPreviewLang === "en" ? "bg-white text-slate-950 shadow-2xs" : "text-slate-500"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setSeoPreviewLang("ar")}
                  className={`rounded-md px-2.5 py-1 cursor-pointer ${
                    seoPreviewLang === "ar" ? "bg-white text-slate-950 shadow-2xs" : "text-slate-500"
                  }`}
                >
                  AR
                </button>
              </div>
            </div>

            <div
              dir={seoPreviewLang === "ar" ? "rtl" : "ltr"}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E31824] text-[10px] font-black text-white">
                  S
                </span>
                <div>
                  <p className="font-bold text-slate-900 leading-none">ecomerceNext</p>
                  <p className="text-[11px] text-slate-500">https://ecomercenext.com</p>
                </div>
              </div>
              <p className="text-base font-bold text-[#1a0dab] leading-snug">
                {seoPreviewLang === "ar"
                  ? form.home_meta_title_ar || "إيكوميرس نكست لقطع غيار السيارات — قطع أصلية ومعتمدة"
                  : form.home_meta_title_en || tr("ecomerceNext — Genuine OEM & OES Parts")}
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                {seoPreviewLang === "ar"
                  ? form.home_meta_description_ar ||
                    "تسوق قطع غيار السيارات الأصلية في المملكة العربية السعودية مع توصيل سريع وأسعار جملة للأعمال."
                  : form.home_meta_description_en ||
                    tr("Shop genuine automotive spare parts across Saudi Arabia with fast delivery and B2B wholesale pricing.")}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Save Bar */}
      <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-2.5 text-xs">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isDirty ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
            }`}
          />
          <span className="font-bold text-slate-700">
            {isDirty
              ? tr("You have unsaved homepage settings changes")
              : tr("All homepage settings are up to date")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={() => setForm(savedSnapshot)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {tr("Reset")}</button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#E31824] px-5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving
              ? tr("Saving...")
              : tr("Save Homepage Settings")}
          </button>
        </div>
      </div>

      {/* FULL TEMPLATE PREVIEW MODAL */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-base font-black text-slate-950">
                    {localizePair(modalTemplateObj?.name || modalTemplateId, (isArabic && modalTemplateObj?.name_ar) ? modalTemplateObj.name_ar : undefined, (modalTemplateObj as unknown as Record<string, unknown> | null | undefined)?.["name_bd"])}
                  </h3>
                  {modalTemplateId === activeTemplateId && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200">
                      {tr("Active")}</span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  {tr("Compare any storefront homepage template in LTR or RTL before applying")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {allTemplates.length > 0 && (
                  <select
                    value={modalTemplateId}
                    onChange={(e) => setPreviewTemplateId(e.target.value)}
                    className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-800 focus:border-[#E31824] focus:outline-none cursor-pointer"
                  >
                    {allTemplates.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                        {opt.id === activeTemplateId ? tr(" (Active)") : ""}
                      </option>
                    ))}
                  </select>
                )}
                <Link
                  href={`/?preview_homepage=${modalTemplateId}`}
                  target="_blank"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#E31824] px-3 text-xs font-extrabold text-white hover:bg-[#B9121C]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {tr("Open Live Storefront")}</Link>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label={tr("Close preview")}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              <HomepageTemplatePreview
                template={modalTemplateId}
                direction={previewDir}
                previewImage={modalTemplateObj?.preview_image}
                isArabic={isArabic}
                onDirectionChange={setPreviewDir}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
