"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  LayoutTemplate,
  Megaphone,
  Monitor,
  Navigation,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  AlertTriangle,
  X,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import {
  WebsiteSaveBar,
  WebsiteSectionCard,
  WebsiteToggleRow,
} from "@/components/admin/website/WebsiteSetupPrimitives";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

interface HeaderSettingsForm {
  header_logo: string;
  show_language_switcher: boolean;
  show_currency_switcher: boolean;
  header_sticky: boolean;
  topbar_banner_enabled: boolean;
  topbar_banner_text_en: string;
  topbar_banner_text_ar: string;
  topbar_banner_link: string;
  helpline_number: string;
  show_wishlist_icon: boolean;
  show_compare_icon: boolean;
  show_vehicle_selector: boolean;
  search_placeholder: string;
  popular_searches: string[];
  header_bg_color: string;
  header_text_color: string;
  header_accent_color: string;
  topbar_bg_color: string;
  topbar_text_color: string;
}

const DEFAULT_FORM: HeaderSettingsForm = {
  header_logo: "",
  show_language_switcher: true,
  show_currency_switcher: true,
  header_sticky: true,
  topbar_banner_enabled: true,
  topbar_banner_text_en: "Fast nationwide & international shipping on curated marketplace collections",
  topbar_banner_text_ar: "شحن سريع محلي ودولي لمجموعات المتجر المختارة",
  topbar_banner_link: "/search",
  helpline_number: "+880 1700-000000",
  show_wishlist_icon: true,
  show_compare_icon: true,
  show_vehicle_selector: false,
  search_placeholder: "Search products, brands, or categories...",
  popular_searches: ["Headphones", "Smart Watch", "Sneakers", "Coffee Maker", "Skincare"],
  header_bg_color: "#FFFFFF",
  header_text_color: "#0F172A",
  header_accent_color: "#111827",
  topbar_bg_color: "#111111",
  topbar_text_color: "#FFFFFF",
};

const COLOR_PRESETS = [
  {
    get name() { return tr("Pure Editorial"); },
    header_bg_color: "#FFFFFF",
    header_text_color: "#0F172A",
    header_accent_color: "#111827",
    topbar_bg_color: "#111111",
    topbar_text_color: "#FFFFFF",
  },
  {
    get name() { return tr("Obsidian Minimal"); },
    header_bg_color: "#0F172A",
    header_text_color: "#F8FAFC",
    header_accent_color: "#38BDF8",
    topbar_bg_color: "#020617",
    topbar_text_color: "#E2E8F0",
  },
  {
    get name() { return tr("Royal Navy & Gold"); },
    header_bg_color: "#0B1B7A",
    header_text_color: "#F8FAFC",
    header_accent_color: "#F6BE13",
    topbar_bg_color: "#071152",
    topbar_text_color: "#E2E8F0",
  },
  {
    get name() { return tr("Warm Ivory"); },
    header_bg_color: "#FAF9F6",
    header_text_color: "#18181B",
    header_accent_color: "#E11D48",
    topbar_bg_color: "#18181B",
    topbar_text_color: "#FAFAFA",
  },
  {
    get name() { return tr("Emerald Commerce"); },
    header_bg_color: "#064E3B",
    header_text_color: "#ECFDF5",
    header_accent_color: "#34D399",
    topbar_bg_color: "#022C22",
    topbar_text_color: "#D1FAE5",
  },
];

type TabKey = "colors" | "branding" | "search" | "controls";

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(bgHex: string, fgHex: string): number | null {
  const bg = hexToRgb(bgHex);
  const fg = hexToRgb(fgHex);
  if (!bg || !fg) return null;
  const l1 = relativeLuminance(bg);
  const l2 = relativeLuminance(fg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export default function HeaderSettingsPage() {
  const { bootstrap } = useApp();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<HeaderSettingsForm>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<HeaderSettingsForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("colors");
  const [previewDir, setPreviewDir] = useState<"ltr" | "rtl">("ltr");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [newTag, setNewTag] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-header"],
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            settings: Partial<HeaderSettingsForm>;
            header_element: string;
          }>
        >("/admin/website/header")
      ).data.data,
  });

  const { data: selectHeaderData } = useQuery({
    queryKey: ["admin-website-select-header"],
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            header_element: string;
            options: Array<{ id: string; name: string; name_ar?: string }>;
          }>
        >("/admin/website/select-header")
      ).data.data,
  });

  useEffect(() => {
    if (data?.settings) {
      const s = data.settings;
      const merged: HeaderSettingsForm = {
        ...DEFAULT_FORM,
        ...s,
        header_logo: s.header_logo || "",
        topbar_banner_text_en: s.topbar_banner_text_en || "",
        topbar_banner_text_ar: s.topbar_banner_text_ar || "",
        topbar_banner_link: s.topbar_banner_link || "/search",
        helpline_number: s.helpline_number || DEFAULT_FORM.helpline_number,
        show_vehicle_selector: false,
        search_placeholder: s.search_placeholder || DEFAULT_FORM.search_placeholder,
        popular_searches:
          Array.isArray(s.popular_searches) && s.popular_searches.length > 0
            ? s.popular_searches
            : DEFAULT_FORM.popular_searches,
        header_bg_color: s.header_bg_color || "#FFFFFF",
        header_text_color: s.header_text_color || "#0F172A",
        header_accent_color: s.header_accent_color || "#111827",
        topbar_bg_color: s.topbar_bg_color || "#111111",
        topbar_text_color: s.topbar_text_color || "#FFFFFF",
      };
      setForm(merged);
      setSavedSnapshot(merged);
    }
  }, [data]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(savedSnapshot),
    [form, savedSnapshot]
  );

  const headerContrast = useMemo(
    () => contrastRatio(form.header_bg_color, form.header_text_color),
    [form.header_bg_color, form.header_text_color]
  );

  const topbarContrast = useMemo(
    () => contrastRatio(form.topbar_bg_color, form.topbar_text_color),
    [form.topbar_bg_color, form.topbar_text_color]
  );

  const handleSave = async () => {
    const ok = await confirmAction({
      title: tr("Save header settings?"),
      text: tr("Your storefront header branding, colors, and discovery controls will update immediately."),
      confirmButtonText: tr("Yes, Save"),
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const payload = { ...form, show_vehicle_selector: false };
      await apiClient.put("/admin/website/header", { settings: payload });
      setForm(payload);
      setSavedSnapshot(payload);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-header"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      await notifySuccess(
        tr("Header settings saved"),
        tr("Your storefront header branding, colors, and discovery controls are live.")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResetColors = async () => {
    const ok = await confirmAction({
      title: tr("Reset header colors?"),
      text: tr("Header and topbar colors will return to the Pure Editorial palette."),
      confirmButtonText: tr("Reset Colors"),
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      header_bg_color: DEFAULT_FORM.header_bg_color,
      header_text_color: DEFAULT_FORM.header_text_color,
      header_accent_color: DEFAULT_FORM.header_accent_color,
      topbar_bg_color: DEFAULT_FORM.topbar_bg_color,
      topbar_text_color: DEFAULT_FORM.topbar_text_color,
    }));
  };

  const handleDiscard = async () => {
    const ok = await confirmAction({
      title: tr("Discard unsaved header changes?"),
      text: tr("All unsaved edits on this page will be reverted."),
      confirmButtonText: tr("Discard"),
      danger: true,
    });
    if (!ok) return;
    setForm(savedSnapshot);
  };

  const addPopularSearch = async () => {
    const cleaned = newTag.trim();
    if (!cleaned || form.popular_searches.length >= 10) return;
    if (form.popular_searches.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setNewTag("");
      return;
    }
    const ok = await confirmAction({
      title: tr('Add popular search "{tag}"?', { tag: cleaned }),
      text: tr("This suggestion chip will appear inside the storefront header search bar."),
      confirmButtonText: tr("Yes, Add"),
      icon: "question",
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      popular_searches: [...prev.popular_searches, cleaned],
    }));
    setNewTag("");
  };

  const removePopularSearch = async (tag: string) => {
    const ok = await confirmAction({
      title: tr('Remove search chip "{tag}"?', { tag }),
      confirmButtonText: tr("Yes, Remove"),
      danger: true,
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      popular_searches: prev.popular_searches.filter((t) => t !== tag),
    }));
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const defaultHeaderLogo =
    bootstrap?.website?.header?.header_logo ||
    bootstrap?.site?.logo ||
    "/images/ecomercenext-logo.png";
  const isDirectLogoUrl =
    form.header_logo.startsWith("http://") ||
    form.header_logo.startsWith("https://") ||
    form.header_logo.startsWith("/");
  const previewLogo = isDirectLogoUrl ? form.header_logo : defaultHeaderLogo;

  const activeHeaderLayout =
    selectHeaderData?.header_element ||
    data?.header_element ||
    bootstrap?.website?.header_element ||
    "classic";
  const activeHeaderOption = selectHeaderData?.options?.find((o) => o.id === activeHeaderLayout);
  const isDarkMega = activeHeaderLayout === "mega_bar";

  const effectiveHeaderBg =
    form.header_bg_color && form.header_bg_color.toUpperCase() !== "#FFFFFF"
      ? form.header_bg_color
      : isDarkMega
        ? "#111111"
        : "#FFFFFF";

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={tr("Header Settings & Studio")}
        subtitle={tr("Customize live header colors, contrast, branding, top announcement bar, and search discovery tags.")}
        badge={activeHeaderOption?.name || activeHeaderLayout}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/website/select-header"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)]"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              {tr("Switch Header Layout")}
            </Link>
            <Link
              href={`/?preview_header=${activeHeaderLayout}`}
              target="_blank"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition active:scale-[0.97]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Open Storefront")}
            </Link>
          </div>
        }
      />
      <ContentTranslationsPanel embedded prefix="settings:website_header_settings:" />

      {/* REAL LIVE SELECTED HEADER PREVIEW */}
      <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-xs font-black text-[var(--admin-ink)]">
              {tr("Live Storefront Header Preview")}
            </span>
            <span className="rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
              {activeHeaderOption?.name || activeHeaderLayout} · {form.header_sticky ? tr("Sticky") : tr("Static")}
            </span>
            {headerContrast !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  headerContrast >= 4.5
                    ? "bg-emerald-500/12 text-emerald-700"
                    : "bg-amber-500/15 text-amber-700"
                }`}
              >
                {headerContrast >= 4.5 ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {tr("Contrast")} {headerContrast.toFixed(1)}:1 {headerContrast >= 7 ? "AAA" : headerContrast >= 4.5 ? "AA" : tr("Low")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewViewport("desktop")}
                title={tr("Desktop width")}
                className={`rounded-md p-1.5 transition cursor-pointer ${
                  previewViewport === "desktop"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport("mobile")}
                title={tr("Mobile width")}
                className={`rounded-md p-1.5 transition cursor-pointer ${
                  previewViewport === "mobile"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPreviewDir("ltr")}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  previewDir === "ltr"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                {tr("LTR (EN)")}
              </button>
              <button
                type="button"
                onClick={() => setPreviewDir("rtl")}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  previewDir === "rtl"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                {tr("RTL (AR)")}
              </button>
            </div>
          </div>
        </div>

        <div dir={previewDir} className="overflow-x-auto bg-[var(--admin-bg)]/40 p-2">
          <div
            className={`pointer-events-none mx-auto select-none overflow-hidden rounded-xl border border-[var(--admin-line)] bg-white shadow-xs transition-[width] duration-200 ${
              previewViewport === "mobile" ? "w-[390px]" : "min-w-[1140px]"
            }`}
          >
            <StorefrontHeader
              previewOverride={{
                header_element: activeHeaderLayout,
                header_logo: previewLogo,
                header_sticky: form.header_sticky,
                topbar_banner_enabled: form.topbar_banner_enabled,
                topbar_banner_text_en: form.topbar_banner_text_en,
                topbar_banner_text_ar: form.topbar_banner_text_ar,
                helpline_number: form.helpline_number,
                show_language_switcher: form.show_language_switcher,
                show_currency_switcher: form.show_currency_switcher,
                show_wishlist_icon: form.show_wishlist_icon,
                show_compare_icon: form.show_compare_icon,
                show_vehicle_selector: false,
                header_bg_color: form.header_bg_color,
                header_text_color: form.header_text_color,
                header_accent_color: form.header_accent_color,
                topbar_bg_color: form.topbar_bg_color,
                topbar_text_color: form.topbar_text_color,
                preview_mode: true,
              }}
            />
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2 shadow-2xs">
        {(
          [
            { id: "colors", label: tr("Header Colors"), icon: Palette },
            { id: "branding", label: tr("Branding & Topbar"), icon: Megaphone },
            { id: "search", label: tr("Search & Popular Tags"), icon: Search },
            { id: "controls", label: tr("Controls & Visibility"), icon: Navigation },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition active:scale-[0.98] cursor-pointer ${
                active
                  ? "admin-accent-btn shadow-xs"
                  : "text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: COLORS */}
      {activeTab === "colors" && (
        <WebsiteSectionCard
          title={tr("Dynamic Header & Topbar Palette")}
          description={tr("Apply a curated commerce palette or fine-tune individual hex tokens with real-time WCAG readability checks.")}
          icon={<Palette className="h-4 w-4" />}
          actions={
            <button
              type="button"
              onClick={() => void handleResetColors()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              {tr("Reset Colors")}
            </button>
          }
        >
          <div className="space-y-5">
            <div>
              <p className="mb-2.5 text-xs font-bold text-[var(--admin-ink)]">{tr("Quick Color Presets")}</p>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: tr('Apply "{name}" color preset?', { name: preset.name }),
                        text: tr("Header background, text & icons, accent, and topbar colors will update in the live preview."),
                        confirmButtonText: tr("Yes, Apply Preset"),
                        icon: "question",
                      });
                      if (!ok) return;
                      setForm((prev) => ({
                        ...prev,
                        header_bg_color: preset.header_bg_color,
                        header_text_color: preset.header_text_color,
                        header_accent_color: preset.header_accent_color,
                        topbar_bg_color: preset.topbar_bg_color,
                        topbar_text_color: preset.topbar_text_color,
                      }));
                    }}
                    className="flex flex-col gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3 text-left transition hover:border-[var(--admin-accent-strong)] hover:bg-[var(--admin-card)] active:scale-[0.98] cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="h-5 w-5 rounded-full border border-black/15" style={{ backgroundColor: preset.header_bg_color }} />
                      <span className="h-5 w-5 rounded-full border border-black/15" style={{ backgroundColor: preset.topbar_bg_color }} />
                      <span className="h-5 w-5 rounded-full border border-black/15" style={{ backgroundColor: preset.header_accent_color }} />
                    </div>
                    <span className="text-xs font-extrabold text-[var(--admin-ink)]">{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {topbarContrast !== null && topbarContrast < 4.5 && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {tr("Topbar contrast ratio is {ratio}:1 — aim for at least 4.5:1 so announcement text remains crisp.", {
                  ratio: topbarContrast.toFixed(1),
                })}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { key: "header_bg_color" as const, label: tr("Header Background"), hint: tr("Main navigation bar surface") },
                { key: "header_text_color" as const, label: tr("Header Text & Icons"), hint: tr("Links, icons, and nav labels") },
                { key: "header_accent_color" as const, label: tr("Header Accent / CTA"), hint: tr("Search CTA, badges, and active highlights") },
                { key: "topbar_bg_color" as const, label: tr("Topbar Background"), hint: tr("Announcement strip surface") },
                { key: "topbar_text_color" as const, label: tr("Topbar Text"), hint: tr("Announcement and support number text") },
              ].map((item) => (
                <div key={item.key} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5">
                  <label className="block text-xs font-extrabold text-[var(--admin-ink)]">{item.label}</label>
                  <p className="mb-2.5 text-[11px] text-[var(--admin-muted)]">{item.hint}</p>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="color"
                      value={form[item.key]}
                      onChange={(e) => setForm({ ...form, [item.key]: e.target.value })}
                      className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={form[item.key]}
                      onChange={(e) => setForm({ ...form, [item.key]: e.target.value })}
                      className="w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-2 font-mono text-xs font-bold uppercase text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      {/* TAB 2: BRANDING & TOPBAR */}
      {activeTab === "branding" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <WebsiteSectionCard
            title={tr("Header Logo & Support Line")}
            description={tr("Upload a custom header logo or leave blank to inherit your Appearance brand logo.")}
            icon={<LayoutTemplate className="h-4 w-4" />}
          >
            <div className="space-y-4">
              <div className="space-y-2.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--admin-ink)]">{tr("Header Logo")}</span>
                  <div className="flex items-center gap-1.5">
                    <ImagePickButton
                      label={form.header_logo ? tr("Change Logo") : tr("Upload Logo")}
                      className="admin-accent-btn inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold active:scale-[0.97] cursor-pointer"
                      onSelect={(file) => setForm((prev) => ({ ...prev, header_logo: file.url }))}
                    />
                    {form.header_logo && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, header_logo: "" })}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 text-[11px] font-bold text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> {tr("Clear")}
                      </button>
                    )}
                  </div>
                </div>

                <div
                  style={{ backgroundColor: effectiveHeaderBg }}
                  className="flex h-20 w-full items-center justify-center rounded-xl border border-[var(--admin-line)] px-4 transition-colors"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewLogo}
                    alt={tr("Header Logo Preview")}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== defaultHeaderLogo) img.src = defaultHeaderLogo;
                    }}
                    className="max-h-12 w-auto max-w-[220px] object-contain"
                  />
                </div>

                <input
                  type="text"
                  placeholder={tr("Leave blank to use default storefront logo")}
                  value={form.header_logo}
                  onChange={(e) => setForm({ ...form, header_logo: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
                  {tr("Customer Helpline Number")}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="+880 1700-000000"
                  value={form.helpline_number}
                  onChange={(e) => setForm({ ...form, helpline_number: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
            </div>
          </WebsiteSectionCard>

          <WebsiteSectionCard
            title={tr("Top Announcement Bar")}
            description={tr("Highlight active promotions, shipping offers, or seasonal drops above the main navigation.")}
            icon={<Megaphone className="h-4 w-4" />}
          >
            <div className="space-y-4">
              <WebsiteToggleRow
                label={tr("Enable Topbar Announcement")}
                description={tr("Display the top utility banner across storefront pages")}
                checked={form.topbar_banner_enabled}
                onChange={(v) => setForm({ ...form, topbar_banner_enabled: v })}
              />
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
                  {tr("Announcement Text (English)")}
                </label>
                <input
                  type="text"
                  value={form.topbar_banner_text_en}
                  onChange={(e) => setForm({ ...form, topbar_banner_text_en: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
                  {tr("Announcement Text (Arabic)")}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={form.topbar_banner_text_ar}
                  onChange={(e) => setForm({ ...form, topbar_banner_text_ar: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
                  {tr("Announcement Link")}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="/flash-deals or /search"
                  value={form.topbar_banner_link}
                  onChange={(e) => setForm({ ...form, topbar_banner_link: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 font-mono text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
            </div>
          </WebsiteSectionCard>
        </div>
      )}

      {/* TAB 3: SEARCH & POPULAR TAGS */}
      {activeTab === "search" && (
        <WebsiteSectionCard
          title={tr("Smart Search & Discovery Suggestions")}
          description={tr("Customize the search input prompt and trending search chips displayed when shoppers focus the search bar.")}
          icon={<Search className="h-4 w-4" />}
        >
          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Search Bar Placeholder")}
              </label>
              <input
                type="text"
                value={form.search_placeholder}
                onChange={(e) => setForm({ ...form, search_placeholder: e.target.value })}
                placeholder={tr("Search products, brands, or categories...")}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-bold text-[var(--admin-ink)]">
                  {tr("Popular Search Chips")} ({form.popular_searches.length}/10)
                </label>
              </div>
              <div className="mb-3 flex flex-wrap gap-2">
                {form.popular_searches.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 py-1 text-xs font-bold text-[var(--admin-ink)]"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removePopularSearch(tag)}
                      aria-label={`Remove ${tag}`}
                      className="rounded-full p-0.5 text-[var(--admin-muted)] transition hover:bg-rose-500/15 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addPopularSearch();
                    }
                  }}
                  placeholder={tr("Add a trending search term (e.g. Wireless Earbuds)")}
                  className="h-10 min-w-[240px] flex-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-medium text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newTag.trim() || form.popular_searches.length >= 10}
                  onClick={addPopularSearch}
                  className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tr("Add Tag")}
                </button>
              </div>
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      {/* TAB 4: CONTROLS & VISIBILITY */}
      {activeTab === "controls" && (
        <WebsiteSectionCard
          title={tr("Header Controls & Utility Visibility")}
          description={tr("Toggle sticky scrolling and optional header action buttons.")}
          icon={<Navigation className="h-4 w-4" />}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <WebsiteToggleRow
              label={tr("Enable Sticky Header")}
              description={tr("Keep main navigation accessible as shoppers scroll down")}
              checked={form.header_sticky}
              onChange={(v) => setForm({ ...form, header_sticky: v })}
            />
            <WebsiteToggleRow
              label={tr("Show Language Switcher")}
              description={tr("Allow shoppers to switch storefront languages")}
              checked={form.show_language_switcher}
              onChange={(v) => setForm({ ...form, show_language_switcher: v })}
            />
            <WebsiteToggleRow
              label={tr("Show Currency Switcher")}
              description={tr("Display live currency conversion selector in header")}
              checked={form.show_currency_switcher}
              onChange={(v) => setForm({ ...form, show_currency_switcher: v })}
            />
            <WebsiteToggleRow
              label={tr("Show Wishlist Shortcut")}
              description={tr("Display saved wishlist counter in the header actions")}
              checked={form.show_wishlist_icon}
              onChange={(v) => setForm({ ...form, show_wishlist_icon: v })}
            />
            <WebsiteToggleRow
              label={tr("Show Compare Shortcut")}
              description={tr("Display side-by-side product comparison shortcut")}
              checked={form.show_compare_icon}
              onChange={(v) => setForm({ ...form, show_compare_icon: v })}
            />
          </div>
        </WebsiteSectionCard>
      )}

      <WebsiteSaveBar
        saving={saving}
        dirty={isDirty}
        onSave={() => void handleSave()}
        onReset={() => void handleDiscard()}
        label={tr("Save Header Settings")}
        hint={
          isDirty
            ? tr("You have unsaved header settings changes.")
            : tr("Header settings are saved and synced with the storefront.")
        }
      />
    </div>
  );
}
