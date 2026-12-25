"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  LayoutTemplate,
  Loader2,
  Megaphone,
  Navigation,
  Palette,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { WebsiteToggleRow } from "@/components/admin/website/WebsiteSetupPrimitives";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";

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
  topbar_banner_text_en: "Free delivery across Riyadh on orders over 500 SAR",
  topbar_banner_text_ar: "توصيل مجاني داخل الرياض للطلبات فوق 500 ريال",
  topbar_banner_link: "/search",
  helpline_number: "+966 11 510 8420",
  show_wishlist_icon: true,
  show_compare_icon: true,
  show_vehicle_selector: true,
  header_bg_color: "#FFFFFF",
  header_text_color: "#0F172A",
  header_accent_color: "#E31824",
  topbar_bg_color: "#111111",
  topbar_text_color: "#FFFFFF",
};

const COLOR_PRESETS = [
  {
    name: "Sparegate Classic",
    header_bg_color: "#FFFFFF",
    header_text_color: "#0F172A",
    header_accent_color: "#E31824",
    topbar_bg_color: "#111111",
    topbar_text_color: "#FFFFFF",
  },
  {
    name: "Midnight Dark",
    header_bg_color: "#0F172A",
    header_text_color: "#F8FAFC",
    header_accent_color: "#E31824",
    topbar_bg_color: "#E31824",
    topbar_text_color: "#FFFFFF",
  },
  {
    name: "Deep Navy Pro",
    header_bg_color: "#0B1F3A",
    header_text_color: "#F8FAFC",
    header_accent_color: "#F59E0B",
    topbar_bg_color: "#061325",
    topbar_text_color: "#E2E8F0",
  },
  {
    name: "Warm Ivory",
    header_bg_color: "#FAF9F6",
    header_text_color: "#18181B",
    header_accent_color: "#DC2626",
    topbar_bg_color: "#18181B",
    topbar_text_color: "#FAFAFA",
  },
  {
    name: "Motorsport Red",
    header_bg_color: "#B9121C",
    header_text_color: "#FFFFFF",
    header_accent_color: "#111111",
    topbar_bg_color: "#111111",
    topbar_text_color: "#FFFFFF",
  },
];

type TabKey = "colors" | "branding" | "controls";

export default function HeaderSettingsPage() {
  const { isArabic, bootstrap } = useApp();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<HeaderSettingsForm>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<HeaderSettingsForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("colors");
  const [previewDir, setPreviewDir] = useState<"ltr" | "rtl">("ltr");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-header"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            settings: HeaderSettingsForm;
            header_element: string;
          }>
        >("/admin/website/header")
      ).data.data,
  });

  const { data: selectHeaderData } = useQuery({
    queryKey: ["admin-website-select-header"],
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
      const merged: HeaderSettingsForm = {
        ...DEFAULT_FORM,
        ...data.settings,
        header_logo: data.settings.header_logo || "",
        topbar_banner_text_en: data.settings.topbar_banner_text_en || "",
        topbar_banner_text_ar: data.settings.topbar_banner_text_ar || "",
        topbar_banner_link: data.settings.topbar_banner_link || "/search",
        helpline_number: data.settings.helpline_number || "+966 11 510 8420",
        header_bg_color: data.settings.header_bg_color || "#FFFFFF",
        header_text_color: data.settings.header_text_color || "#0F172A",
        header_accent_color: data.settings.header_accent_color || "#E31824",
        topbar_bg_color: data.settings.topbar_bg_color || "#111111",
        topbar_text_color: data.settings.topbar_text_color || "#FFFFFF",
      };
      setForm(merged);
      setSavedSnapshot(merged);
    }
  }, [data]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(savedSnapshot),
    [form, savedSnapshot]
  );

  const handleLogoUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiClient.post<ApiResponse<{ id: number; url: string }>>("/uploads", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const url = res.data?.data?.url;
      if (!url) throw new Error("Upload did not return a URL");
      setForm((prev) => ({ ...prev, header_logo: url }));
      notify.success(isArabic ? "تم رفع الشعار — اضغط حفظ للتطبيق" : "Header logo uploaded — click Save to apply.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put("/admin/website/header", { settings: form });
      setSavedSnapshot(form);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-header"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(isArabic ? "تم حفظ إعدادات الهيدر" : "Header settings saved successfully.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const defaultHeaderLogo =
    bootstrap?.website?.header?.header_logo ||
    bootstrap?.site?.logo ||
    "http://localhost/sparegate/public/assets/img/sparegate-logo.png";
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
        title={isArabic ? "إعدادات الهيدر والألوان" : "Header Settings & Color Studio"}
        subtitle={
          isArabic
            ? "خصّص ألوان الهيدر والشريط العلوي والشعار والأيقونات مع معاينة فورية حية."
            : "Customize header colors, topbar announcement, logo, and quick controls with an instant live preview."
        }
        badge={activeHeaderOption?.name || activeHeaderLayout}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/website/select-header"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:border-slate-900 hover:text-slate-950"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              {isArabic ? "تغيير تخطيط الهيدر" : "Switch Header Layout"}
            </Link>
            <Link
              href={`/?preview_header=${activeHeaderLayout}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 text-xs font-bold text-white hover:bg-[#E31824]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {isArabic ? "فتح المتجر" : "Open Storefront"}
            </Link>
          </div>
        }
      />

      {/* REAL LIVE SELECTED HEADER PREVIEW */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-xs font-black text-slate-900">
              Real Selected Header Preview
            </span>
            <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
              {activeHeaderOption?.name || activeHeaderLayout} • {form.header_sticky ? "Sticky" : "Static"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/website/select-header"
              className="text-[11px] font-bold text-[#E31824] hover:underline"
            >
              Change Layout →
            </Link>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPreviewDir("ltr")}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  previewDir === "ltr" ? "bg-slate-950 text-white" : "text-slate-500"
                }`}
              >
                LTR (EN)
              </button>
              <button
                type="button"
                onClick={() => setPreviewDir("rtl")}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  previewDir === "rtl" ? "bg-slate-950 text-white" : "text-slate-500"
                }`}
              >
                RTL (AR)
              </button>
            </div>
          </div>
        </div>

        {/* Actual Live StorefrontHeader Component */}
        <div dir={previewDir} className="overflow-x-auto bg-slate-50/40">
          <div className="pointer-events-none min-w-[1180px] select-none">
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
                show_vehicle_selector: form.show_vehicle_selector,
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

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
        {(
          [
            { id: "colors", label: isArabic ? "ألوان الهيدر" : "Header Colors", icon: Palette },
            { id: "branding", label: isArabic ? "الشعار والشريط العلوي" : "Branding & Topbar", icon: Megaphone },
            { id: "controls", label: isArabic ? "الأدوات والظهور" : "Controls & Visibility", icon: Navigation },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                active ? "bg-slate-950 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: HEADER COLORS */}
      {activeTab === "colors" && (
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-950">
                {isArabic ? "تخصيص ألوان الهيدر والشريط العلوي" : "Dynamic Header & Topbar Color Palette"}
              </h3>
              <p className="text-xs text-slate-500">
                Pick a preset or fine-tune individual colors — watch the live header preview above update instantly.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  header_bg_color: DEFAULT_FORM.header_bg_color,
                  header_text_color: DEFAULT_FORM.header_text_color,
                  header_accent_color: DEFAULT_FORM.header_accent_color,
                  topbar_bg_color: DEFAULT_FORM.topbar_bg_color,
                  topbar_text_color: DEFAULT_FORM.topbar_text_color,
                }))
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Colors
            </button>
          </div>

          {/* One-Click Color Presets */}
          <div>
            <p className="mb-2 text-xs font-bold text-slate-700">Quick Color Presets</p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      header_bg_color: preset.header_bg_color,
                      header_text_color: preset.header_text_color,
                      header_accent_color: preset.header_accent_color,
                      topbar_bg_color: preset.topbar_bg_color,
                      topbar_text_color: preset.topbar_text_color,
                    }))
                  }
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-left transition hover:border-[#E31824] hover:bg-white cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: preset.header_bg_color }} />
                    <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: preset.topbar_bg_color }} />
                    <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: preset.header_accent_color }} />
                  </div>
                  <span className="text-xs font-extrabold text-slate-900">{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Individual Color Pickers */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { key: "header_bg_color" as const, label: "Header Background Color", hint: "Main navigation bar surface" },
              { key: "header_text_color" as const, label: "Header Text & Icons Color", hint: "Links, icons & nav labels" },
              { key: "header_accent_color" as const, label: "Header Accent / CTA Color", hint: "Search button, badges & highlights" },
              { key: "topbar_bg_color" as const, label: "Topbar Background Color", hint: "Top announcement strip surface" },
              { key: "topbar_text_color" as const, label: "Topbar Text Color", hint: "Announcement & helpline text" },
            ].map((item) => (
              <div key={item.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <label className="block text-xs font-extrabold text-slate-900">{item.label}</label>
                <p className="mb-2.5 text-[11px] text-slate-500">{item.hint}</p>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    value={form[item.key]}
                    onChange={(e) => setForm({ ...form, [item.key]: e.target.value })}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={form[item.key]}
                    onChange={(e) => setForm({ ...form, [item.key]: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-bold uppercase text-slate-800 focus:border-[#E31824] focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: BRANDING & TOPBAR */}
      {activeTab === "branding" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-black text-slate-950">Header Logo & Helpline</h3>
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">Header Logo</span>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 text-[11px] font-bold text-white hover:bg-[#E31824] cursor-pointer">
                    {uploadingLogo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                    <span>{uploadingLogo ? "Uploading..." : form.header_logo ? "Change Logo" : "Upload Logo"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      disabled={uploadingLogo}
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = "";
                        void handleLogoUpload(f);
                      }}
                      className="sr-only"
                    />
                  </label>
                  {form.header_logo && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, header_logo: "" })}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 text-[11px] font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" /> Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Visible Header Logo Preview on Live Header Background */}
              <div
                style={{ backgroundColor: effectiveHeaderBg }}
                className="flex h-20 w-full items-center justify-center rounded-xl border border-slate-200 px-4 transition-colors"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewLogo}
                  alt="Header Logo Preview"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== defaultHeaderLogo) img.src = defaultHeaderLogo;
                  }}
                  className="max-h-12 w-auto max-w-[220px] object-contain"
                />
              </div>

              <input
                type="text"
                placeholder="Leave blank to use default Sparegate logo"
                value={form.header_logo}
                onChange={(e) => setForm({ ...form, header_logo: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:border-[#E31824] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Helpline Number</label>
              <input
                type="text"
                dir="ltr"
                value={form.helpline_number}
                onChange={(e) => setForm({ ...form, helpline_number: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-black text-slate-950">Top Announcement Bar</h3>
            <WebsiteToggleRow
              label={isArabic ? "تفعيل الشريط العلوي" : "Enable Topbar Banner"}
              checked={form.topbar_banner_enabled}
              onChange={(v) => setForm({ ...form, topbar_banner_enabled: v })}
            />
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Banner Text (English)</label>
              <input
                type="text"
                value={form.topbar_banner_text_en}
                onChange={(e) => setForm({ ...form, topbar_banner_text_en: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Banner Text (Arabic)</label>
              <input
                type="text"
                dir="rtl"
                value={form.topbar_banner_text_ar}
                onChange={(e) => setForm({ ...form, topbar_banner_text_ar: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Banner Link</label>
              <input
                type="text"
                value={form.topbar_banner_link}
                onChange={(e) => setForm({ ...form, topbar_banner_link: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CONTROLS & VISIBILITY */}
      {activeTab === "controls" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h3 className="mb-4 text-sm font-black text-slate-950">Header Controls & Visibility</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <WebsiteToggleRow
              label={isArabic ? "تثبيت الهيدر أثناء التمرير (Sticky)" : "Enable Sticky Header"}
              description={isArabic ? "يبقى الهيدر ظاهراً عند التمرير للأسفل" : "Keep navigation pinned at top on scroll"}
              checked={form.header_sticky}
              onChange={(v) => setForm({ ...form, header_sticky: v })}
            />
            <WebsiteToggleRow
              label={isArabic ? "مبدل اللغة" : "Show Language Switcher"}
              description={isArabic ? "السماح بالتبديل بين العربية والإنجليزية" : "Allow customers to switch EN / AR"}
              checked={form.show_language_switcher}
              onChange={(v) => setForm({ ...form, show_language_switcher: v })}
            />
            <WebsiteToggleRow
              label={isArabic ? "مبدل العملة" : "Show Currency Switcher"}
              description={isArabic ? "عرض قائمة العملات (SAR, AED, USD)" : "Display currency dropdown in header"}
              checked={form.show_currency_switcher}
              onChange={(v) => setForm({ ...form, show_currency_switcher: v })}
            />
            <WebsiteToggleRow
              label={isArabic ? "أيقونة المفضلة" : "Show Wishlist Icon"}
              description={isArabic ? "إظهار زر قائمة الأمنيات في الهيدر" : "Display wishlist counter shortcut"}
              checked={form.show_wishlist_icon}
              onChange={(v) => setForm({ ...form, show_wishlist_icon: v })}
            />
            <WebsiteToggleRow
              label={isArabic ? "أيقونة المقارنة" : "Show Compare Icon"}
              description={isArabic ? "إظهار زر مقارنة قطع الغيار" : "Display parts comparison shortcut"}
              checked={form.show_compare_icon}
              onChange={(v) => setForm({ ...form, show_compare_icon: v })}
            />
            <WebsiteToggleRow
              label={isArabic ? "محدد المركبة في الهيدر" : "Show Vehicle Fitment Pill"}
              description={isArabic ? "إظهار السيارة المختارة في شريط الهيدر" : "Display active vehicle badge in header"}
              checked={form.show_vehicle_selector}
              onChange={(v) => setForm({ ...form, show_vehicle_selector: v })}
            />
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
              ? isArabic
                ? "لديك تغييرات غير محفوظة في الهيدر"
                : "You have unsaved header changes"
              : isArabic
                ? "جميع إعدادات الهيدر محفوظة"
                : "Header settings are up to date"}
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
              Reset
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#E31824] px-5 text-xs font-extrabold text-white shadow-sm hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : isArabic ? "حفظ إعدادات الهيدر" : "Save Header Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
