"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Code2,
  Cookie,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Stamp,
  Trash2,
  Upload,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { WebsiteToggleRow } from "@/components/admin/website/WebsiteSetupPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import {
  AddToCartButton,
  type AddToCartButtonRadius,
  type AddToCartButtonSize,
  type AddToCartButtonStyle,
} from "@/components/product/AddToCartButton";
import type { ApiResponse } from "@/types";

interface AppearanceForm {
  website_name: string;
  site_motto: string;
  site_icon: string;
  system_logo_white: string;
  system_logo_black: string;
  uploaded_image_format: "default" | "png" | "jpg" | "webp";
  base_color: string;
  base_hov_color: string;
  secondary_base_color: string;
  secondary_base_hov_color: string;
  flash_deal_banner: string;
  flash_deal_banner_small: string;
  use_image_watermark: boolean;
  image_watermark_type: "image" | "text";
  watermark_image: string;
  watermark_text: string;
  watermark_text_size: number;
  watermark_text_color: string;
  watermark_position: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
  meta_title: string;
  meta_description: string;
  meta_keywords: string;
  meta_image: string;
  show_cookies_agreement: boolean;
  cookies_agreement_text: string;
  show_website_popup: boolean;
  website_popup_title: string;
  website_popup_content: string;
  custom_css: string;
  add_to_cart_style: AddToCartButtonStyle;
  add_to_cart_color: string;
  add_to_cart_text_color: string;
  add_to_cart_radius: AddToCartButtonRadius;
  add_to_cart_size: AddToCartButtonSize;
  header_script: string;
  footer_script: string;
}

const DEFAULT_FORM: AppearanceForm = {
  website_name: "Sparegate Auto Parts",
  site_motto: "Genuine Auto Parts Across Saudi Arabia",
  site_icon: "/images/sparegate-logo.png",
  system_logo_white: "/images/sparegate-logo-white.png",
  system_logo_black: "/images/sparegate-logo.png",
  uploaded_image_format: "default",
  base_color: "#E31824",
  base_hov_color: "#B9121C",
  secondary_base_color: "#111111",
  secondary_base_hov_color: "#262626",
  flash_deal_banner: "",
  flash_deal_banner_small: "",
  use_image_watermark: false,
  image_watermark_type: "text",
  watermark_image: "",
  watermark_text: "SPAREGATE",
  watermark_text_size: 20,
  watermark_text_color: "#FFFFFF",
  watermark_position: "bottom-right",
  meta_title: "",
  meta_description: "",
  meta_keywords: "",
  meta_image: "",
  show_cookies_agreement: false,
  cookies_agreement_text: "",
  show_website_popup: false,
  website_popup_title: "",
  website_popup_content: "",
  custom_css: "",
  add_to_cart_style: "3d-raised",
  add_to_cart_color: "#C9321F",
  add_to_cart_text_color: "#FFFFFF",
  add_to_cart_radius: "rounded",
  add_to_cart_size: "md",
  header_script: "",
  footer_script: "",
};

const THEME_PRESETS = [
  { name: "Sparegate Red", base_color: "#E31824", base_hov_color: "#B9121C", secondary_base_color: "#111111", secondary_base_hov_color: "#262626" },
  { name: "NAPA Blue & Gold", base_color: "#0B1B7A", base_hov_color: "#081259", secondary_base_color: "#F6BE13", secondary_base_hov_color: "#D9A408" },
  { name: "Royal Cobalt", base_color: "#2563EB", base_hov_color: "#1D4ED8", secondary_base_color: "#0F172A", secondary_base_hov_color: "#1E293B" },
  { name: "Emerald OEM", base_color: "#059669", base_hov_color: "#047857", secondary_base_color: "#064E3B", secondary_base_hov_color: "#065F46" },
  { name: "Amber Torque", base_color: "#D97706", base_hov_color: "#B45309", secondary_base_color: "#1C1917", secondary_base_hov_color: "#292524" },
];

type TabKey = "theme" | "watermark" | "seo" | "engagement" | "custom_code";

type ImageFieldKey =
  | "site_icon"
  | "system_logo_white"
  | "system_logo_black"
  | "flash_deal_banner"
  | "flash_deal_banner_small"
  | "watermark_image"
  | "meta_image";

const WATERMARK_POS_CLASSES: Record<AppearanceForm["watermark_position"], string> = {
  "top-left": "top-3 left-3",
  "top-right": "top-3 right-3",
  "bottom-left": "bottom-3 left-3",
  "bottom-right": "bottom-3 right-3",
  center: "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
};

export default function AppearanceSettingsPage() {
  const { isArabic, refreshBootstrap } = useApp();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<AppearanceForm>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<AppearanceForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<ImageFieldKey | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("theme");
  const [previewCartQty, setPreviewCartQty] = useState(0);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-appearance"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ settings: AppearanceForm }>>("/admin/website/appearance")).data.data,
  });

  useEffect(() => {
    if (data?.settings) {
      const s = data.settings;
      const merged: AppearanceForm = {
        ...DEFAULT_FORM,
        ...s,
        website_name: s.website_name || DEFAULT_FORM.website_name,
        site_motto: s.site_motto || DEFAULT_FORM.site_motto,
        site_icon: s.site_icon || "",
        system_logo_white: s.system_logo_white || "",
        system_logo_black: s.system_logo_black || "",
        uploaded_image_format: s.uploaded_image_format || "default",
        base_color: s.base_color || "#E31824",
        base_hov_color: s.base_hov_color || "#B9121C",
        secondary_base_color: s.secondary_base_color || "#111111",
        secondary_base_hov_color: s.secondary_base_hov_color || "#262626",
        flash_deal_banner: s.flash_deal_banner || "",
        flash_deal_banner_small: s.flash_deal_banner_small || "",
        image_watermark_type: s.image_watermark_type === "image" ? "image" : "text",
        watermark_image: s.watermark_image || "",
        watermark_text: s.watermark_text || "SPAREGATE",
        watermark_text_size: Number(s.watermark_text_size) || 20,
        watermark_text_color: s.watermark_text_color || "#FFFFFF",
        watermark_position: s.watermark_position || "bottom-right",
        meta_title: s.meta_title || "",
        meta_description: s.meta_description || "",
        meta_keywords: s.meta_keywords || "",
        meta_image: s.meta_image || "",
        cookies_agreement_text: s.cookies_agreement_text || "",
        website_popup_title: s.website_popup_title || "",
        website_popup_content: s.website_popup_content || "",
        custom_css: s.custom_css || "",
        header_script: s.header_script || "",
        footer_script: s.footer_script || "",
      };
      setForm(merged);
      setSavedSnapshot(merged);
    }
  }, [data]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(savedSnapshot),
    [form, savedSnapshot]
  );

  const handleImageUpload = async (key: ImageFieldKey, file: File | null) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiClient.post<ApiResponse<{ id: number; url: string }>>("/uploads", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const url = res.data?.data?.url;
      if (!url) throw new Error("Upload did not return a URL");
      setForm((prev) => ({ ...prev, [key]: url }));
      notify.success(isArabic ? "تم رفع الصورة — اضغط حفظ للتطبيق" : "Image uploaded — click Save to apply.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put("/admin/website/appearance", { settings: form });
      setSavedSnapshot(form);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-appearance"] });
      await refreshBootstrap();
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(isArabic ? "تم حفظ إعدادات المظهر بنجاح" : "Appearance settings saved successfully.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const renderUploadCard = (
    key: ImageFieldKey,
    label: string,
    hint: string,
    darkSurface = false
  ) => {
    const val = form[key];
    const isDirectUrl = val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/");
    return (
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-slate-900">{label}</p>
            <p className="text-[10px] text-slate-500">{hint}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <label className="inline-flex h-7 items-center gap-1 rounded-lg bg-slate-950 px-2.5 text-[11px] font-bold text-white hover:bg-[#E31824] cursor-pointer">
              {uploadingKey === key ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
              <span>{uploadingKey === key ? "Uploading..." : val ? "Change" : "Upload"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                disabled={uploadingKey === key}
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  e.target.value = "";
                  void handleImageUpload(key, f);
                }}
                className="sr-only"
              />
            </label>
            {val && (
              <button
                type="button"
                onClick={() => setForm({ ...form, [key]: "" })}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                title="Remove"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div
          className={`flex h-20 w-full items-center justify-center overflow-hidden rounded-lg border px-3 ${
            darkSurface ? "border-slate-800 bg-[#111111]" : "border-slate-200 bg-white"
          }`}
        >
          {isDirectUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={val} alt={label} className="max-h-14 w-auto max-w-full object-contain" />
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <ImageIcon className="h-4 w-4" />
              {val ? `Asset ID #${val}` : "No custom image"}
            </span>
          )}
        </div>

        <input
          type="text"
          placeholder="https://... or /uploads/..."
          value={val}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-[#E31824] focus:outline-none"
        />
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={isArabic ? "مظهر الموقع (Appearance)" : "Website Appearance & Branding Studio"}
        subtitle={
          isArabic
            ? "تخصيص الهوية والشعارات والألوان والعلامة المائية والسيو والكوكيز والأكواد المخصصة."
            : "Manage brand logos, favicon, theme colors, flash deal banners, image watermark, global SEO, cookies, popup & custom scripts."
        }
        actions={
          <Link
            href="/"
            target="_blank"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 text-xs font-bold text-white hover:bg-[#E31824]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {isArabic ? "فتح المتجر" : "Open Storefront"}
          </Link>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
        {(
          [
            { id: "theme", label: isArabic ? "الهوية والألوان والشعارات" : "Identity, Logos & Theme", icon: Palette },
            { id: "watermark", label: isArabic ? "العلامة المائية" : "Image Watermark", icon: Stamp },
            { id: "seo", label: isArabic ? "السيو العالمي" : "Global SEO", icon: Globe },
            { id: "engagement", label: isArabic ? "الكوكيز والنافذة المنبثقة" : "Cookies & Popup", icon: Cookie },
            { id: "custom_code", label: isArabic ? "CSS والأكواد" : "CSS & Scripts", icon: Code2 },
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

      {/* TAB 1: IDENTITY, LOGOS & THEME */}
      {activeTab === "theme" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Website Name</label>
                  <input
                    type="text"
                    value={form.website_name}
                    onChange={(e) => setForm({ ...form, website_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Site Motto</label>
                  <input
                    type="text"
                    value={form.site_motto}
                    onChange={(e) => setForm({ ...form, site_motto: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Uploaded Image Format</label>
                <select
                  value={form.uploaded_image_format}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      uploaded_image_format: e.target.value as AppearanceForm["uploaded_image_format"],
                    })
                  }
                  className="w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium focus:border-[#E31824] focus:outline-none"
                >
                  <option value="default">Default (Keep Original)</option>
                  <option value="webp">WebP (Recommended for Speed)</option>
                  <option value="png">PNG</option>
                  <option value="jpg">JPEG</option>
                </select>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-slate-700">Quick Theme Presets</p>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          base_color: preset.base_color,
                          base_hov_color: preset.base_hov_color,
                          secondary_base_color: preset.secondary_base_color,
                          secondary_base_hov_color: preset.secondary_base_hov_color,
                        }))
                      }
                      className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-left hover:border-slate-900 hover:bg-white cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="h-4 w-4 rounded-full" style={{ backgroundColor: preset.base_color }} />
                        <span className="h-4 w-4 rounded-full" style={{ backgroundColor: preset.base_hov_color }} />
                        <span className="h-4 w-4 rounded-full" style={{ backgroundColor: preset.secondary_base_color }} />
                      </div>
                      <span className="text-[11px] font-extrabold text-slate-900">{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { key: "base_color" as const, label: "Primary Base Color" },
                  { key: "base_hov_color" as const, label: "Primary Hover Color" },
                  { key: "secondary_base_color" as const, label: "Secondary Base Color" },
                  { key: "secondary_base_hov_color" as const, label: "Secondary Hover Color" },
                ].map((c) => (
                  <div key={c.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">{c.label}</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form[c.key]}
                        onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                        className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={form[c.key]}
                        onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold uppercase"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Storefront Theme Preview */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" style={{ color: form.base_color }} />
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Live Storefront Theme Preview
                </h3>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                <div style={{ backgroundColor: form.secondary_base_color }} className="px-4 py-3.5 text-white">
                  <p className="text-sm font-black">{form.website_name || "Sparegate Auto Parts"}</p>
                  <p className="text-[11px] text-white/75">{form.site_motto || "Genuine Auto Parts"}</p>
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span style={{ backgroundColor: form.base_color }} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white">
                      Primary CTA
                    </span>
                    <span style={{ backgroundColor: form.base_hov_color }} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white">
                      Hover
                    </span>
                    <span style={{ backgroundColor: form.secondary_base_color }} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white">
                      Secondary
                    </span>
                    <span style={{ backgroundColor: form.secondary_base_hov_color }} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white">
                      Sec. Hover
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                    <div>
                      <span style={{ color: form.base_color }} className="text-[10px] font-extrabold uppercase tracking-wider">
                        MARKETHUB FEATURED
                      </span>
                      <p className="mt-0.5 text-xs font-extrabold text-slate-900">Samsung Galaxy S25 Ultra 512GB 5G</p>
                      <p className="mt-1 text-sm font-black" style={{ color: form.base_color }}>
                        ৳142,000
                      </p>
                    </div>
                    <AddToCartButton
                      quantity={previewCartQty}
                      inStock
                      label="Add to cart"
                      styleOverride={form.add_to_cart_style}
                      colorOverride={form.add_to_cart_color}
                      textColorOverride={form.add_to_cart_text_color}
                      radiusOverride={form.add_to_cart_radius}
                      sizeOverride={form.add_to_cart_size}
                      onAdd={() => setPreviewCartQty(1)}
                      onIncrement={() => setPreviewCartQty((q) => q + 1)}
                      onDecrement={() => setPreviewCartQty((q) => Math.max(0, q - 1))}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Add to Cart Button Designer */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-950">
                  Add to Cart Button Style (Dynamic Across Storefront)
                </h3>
                <p className="text-xs text-slate-500">
                  Choose a button preset, accent color, text color, and corner radius — click Save to apply live across every product card.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold text-slate-600">Button Color</label>
                  <input
                    type="color"
                    value={form.add_to_cart_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_color: e.target.value })}
                    className="h-9 w-11 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={form.add_to_cart_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_color: e.target.value })}
                    className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold uppercase"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold text-slate-600">Text Color</label>
                  <input
                    type="color"
                    value={form.add_to_cart_text_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_text_color: e.target.value })}
                    className="h-9 w-11 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={form.add_to_cart_text_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_text_color: e.target.value })}
                    className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {(
                [
                  { id: "3d-raised", label: "3D Tactile Push", desc: "Bevel highlight + 3D press" },
                  { id: "glass-pill", label: "Apple Liquid Glass", desc: "Frosted sheen + specular rim" },
                  { id: "neon-gradient", label: "Aurora Gradient", desc: "Rich dual-tone glow CTA" },
                  { id: "minimal-outline", label: "Editorial Crisp", desc: "Clean architectural border" },
                  { id: "dark-luxury", label: "Obsidian Pro", desc: "Metallic dark + accent rim" },
                ] as const
              ).map((preset) => {
                const active = form.add_to_cart_style === preset.id;
                return (
                  <div
                    key={preset.id}
                    onClick={() => setForm({ ...form, add_to_cart_style: preset.id })}
                    className={`cursor-pointer rounded-xl border p-3.5 transition ${
                      active
                        ? "border-slate-950 bg-slate-50 ring-2 ring-slate-950/10"
                        : "border-slate-200 bg-white hover:border-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-xs font-extrabold text-slate-900">{preset.label}</span>
                      {active && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mb-3">{preset.desc}</p>
                    <div className="pointer-events-none">
                      <AddToCartButton
                        quantity={0}
                        inStock
                        label="Add to cart"
                        styleOverride={preset.id}
                        colorOverride={form.add_to_cart_color}
                        textColorOverride={form.add_to_cart_text_color}
                        radiusOverride={form.add_to_cart_radius}
                      sizeOverride={form.add_to_cart_size}
                        onAdd={() => {}}
                        onIncrement={() => {}}
                        onDecrement={() => {}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 mr-1">Corner Radius:</span>
                {(
                  [
                    { id: "rounded", label: "Rounded (14px)" },
                    { id: "pill", label: "Full Pill" },
                    { id: "sharp", label: "Sharp (6px)" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setForm({ ...form, add_to_cart_radius: r.id })}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      form.add_to_cart_radius === r.id
                        ? "border-slate-950 bg-slate-950 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 mr-1">Button Size:</span>
                {(
                  [
                    { id: "sm", label: "Compact (36px)" },
                    { id: "md", label: "Standard (44px)" },
                    { id: "lg", label: "Large (52px)" },
                  ] as const
                ).map((szOpt) => (
                  <button
                    key={szOpt.id}
                    type="button"
                    onClick={() => setForm({ ...form, add_to_cart_size: szOpt.id })}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      form.add_to_cart_size === szOpt.id
                        ? "border-slate-950 bg-slate-950 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {szOpt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* System Branding Assets & Flash Deal Banners */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-black text-slate-950">System Logos, Favicon & Flash Deal Banners</h3>
            <div className="grid gap-4 md:grid-cols-3">
              {renderUploadCard("site_icon", "Site Favicon", "32×32 PNG/ICO browser tab icon")}
              {renderUploadCard("system_logo_white", "System Logo (White)", "Used on dark admin/footer surfaces", true)}
              {renderUploadCard("system_logo_black", "System Logo (Black)", "Used on light surfaces & invoices")}
            </div>
            <div className="grid gap-4 md:grid-cols-2 pt-2">
              {renderUploadCard("flash_deal_banner", "Flash Deal Banner (Large)", "Desktop banner for Flash Deals page")}
              {renderUploadCard("flash_deal_banner_small", "Flash Deal Banner (Small)", "Mobile banner for Flash Deals page")}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: IMAGE WATERMARK */}
      {activeTab === "watermark" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
            <WebsiteToggleRow
              label={isArabic ? "تفعيل العلامة المائية على الصور" : "Enable Product Image Watermark"}
              description="Automatically stamp your brand watermark on uploaded product imagery."
              checked={form.use_image_watermark}
              onChange={(v) => setForm({ ...form, use_image_watermark: v })}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Watermark Type</label>
                <select
                  value={form.image_watermark_type}
                  onChange={(e) =>
                    setForm({ ...form, image_watermark_type: e.target.value === "image" ? "image" : "text" })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                >
                  <option value="text">Text Watermark</option>
                  <option value="image">Image Watermark</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Watermark Position</label>
                <select
                  value={form.watermark_position}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      watermark_position: e.target.value as AppearanceForm["watermark_position"],
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                >
                  <option value="top-left">Top Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="center">Center</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </div>
            </div>

            {form.image_watermark_type === "image" ? (
              renderUploadCard("watermark_image", "Watermark PNG Image", "Transparent PNG recommended", true)
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Watermark Text</label>
                  <input
                    type="text"
                    value={form.watermark_text}
                    onChange={(e) => setForm({ ...form, watermark_text: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Font Size (px)</label>
                  <input
                    type="number"
                    min={8}
                    max={72}
                    value={form.watermark_text_size}
                    onChange={(e) => setForm({ ...form, watermark_text_size: Number(e.target.value) || 20 })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Text Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={form.watermark_text_color}
                      onChange={(e) => setForm({ ...form, watermark_text_color: e.target.value })}
                      className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={form.watermark_text_color}
                      onChange={(e) => setForm({ ...form, watermark_text_color: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs uppercase"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Watermark Overlay Preview */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Live Watermark Preview
            </h3>
            <div className="relative h-60 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle at 30% 30%, rgba(227,24,36,0.28), transparent 60%), linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white/30">
                Sample Product Image Surface
              </div>
              {form.use_image_watermark && (
                <div className={`absolute ${WATERMARK_POS_CLASSES[form.watermark_position]} pointer-events-none`}>
                  {form.image_watermark_type === "image" && form.watermark_image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={form.watermark_image} alt="Watermark" className="max-h-12 w-auto opacity-80" />
                  ) : (
                    <span
                      style={{
                        color: form.watermark_text_color,
                        fontSize: `${Math.min(36, Math.max(10, form.watermark_text_size))}px`,
                      }}
                      className="font-black tracking-widest opacity-75 drop-shadow"
                    >
                      {form.watermark_text || "SPAREGATE"}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL SEO */}
      {activeTab === "seo" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">Global Meta Title</label>
                <span className="text-[10px] font-bold text-slate-400">{form.meta_title.length} / 60</span>
              </div>
              <input
                type="text"
                value={form.meta_title}
                onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Meta Keywords</label>
              <input
                type="text"
                value={form.meta_keywords}
                onChange={(e) => setForm({ ...form, meta_keywords: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">Global Meta Description</label>
                <span className="text-[10px] font-bold text-slate-400">{form.meta_description.length} / 160</span>
              </div>
              <textarea
                rows={4}
                value={form.meta_description}
                onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            {renderUploadCard("meta_image", "Meta / OpenGraph Share Image", "1200×630 recommended for WhatsApp/X/LinkedIn")}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Google Search Snippet Preview
            </h3>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
              <p className="text-xs font-bold text-slate-700">{form.website_name || "Sparegate"}</p>
              <p className="text-[11px] text-slate-500">https://sparegate.sa</p>
              <p className="text-base font-bold text-[#1a0dab]">
                {form.meta_title || "Sparegate Auto Parts — Genuine OEM & OES Parts"}
              </p>
              <p className="text-xs leading-relaxed text-slate-600">
                {form.meta_description ||
                  "Shop genuine automotive spare parts across Saudi Arabia with fast delivery and B2B wholesale pricing."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: COOKIES & POPUP */}
      {activeTab === "engagement" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-black text-slate-950">Cookies Agreement Banner</h3>
            <WebsiteToggleRow
              label={isArabic ? "إظهار شريط موافقة الكوكيز" : "Show Cookies Agreement Banner"}
              checked={form.show_cookies_agreement}
              onChange={(v) => setForm({ ...form, show_cookies_agreement: v })}
            />
            <textarea
              rows={3}
              value={form.cookies_agreement_text}
              onChange={(e) => setForm({ ...form, cookies_agreement_text: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
              placeholder="We use cookies to improve your browsing experience..."
            />
            {form.show_cookies_agreement && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-xs text-white">
                <span className="line-clamp-2 text-white/85">
                  {form.cookies_agreement_text || "We use cookies to personalize your auto parts experience."}
                </span>
                <span
                  style={{ backgroundColor: form.base_color }}
                  className="shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-extrabold text-white"
                >
                  Accept
                </span>
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-black text-slate-950">Website Welcome Popup</h3>
            <WebsiteToggleRow
              label={isArabic ? "إظهار النافذة الترحيبية المنبثقة" : "Show Website Popup"}
              checked={form.show_website_popup}
              onChange={(v) => setForm({ ...form, show_website_popup: v })}
            />
            <input
              type="text"
              value={form.website_popup_title}
              onChange={(e) => setForm({ ...form, website_popup_title: e.target.value })}
              placeholder="Popup Title"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
            />
            <textarea
              rows={3}
              value={form.website_popup_content}
              onChange={(e) => setForm({ ...form, website_popup_content: e.target.value })}
              placeholder="Popup content..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
            />
            {form.show_website_popup && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-xs">
                <p className="text-sm font-black text-slate-950">
                  {form.website_popup_title || "Welcome to Sparegate!"}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {form.website_popup_content || "Sign up for wholesale B2B workshop pricing."}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: CUSTOM CSS & HEADER/FOOTER SCRIPTS */}
      {activeTab === "custom_code" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2.5">
            <h3 className="text-sm font-black text-slate-950">Custom Storefront CSS</h3>
            <textarea
              rows={6}
              dir="ltr"
              value={form.custom_css}
              onChange={(e) => setForm({ ...form, custom_css: e.target.value })}
              placeholder="/* Example: .sg-container { max-width: 1440px; } */"
              className="w-full rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-emerald-300 focus:border-[#E31824] focus:outline-none"
            />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2.5">
              <h3 className="text-sm font-black text-slate-950">Header Custom Script (&lt;head&gt;)</h3>
              <p className="text-xs text-slate-500">Analytics tags, Google Tag Manager, or Meta Pixel scripts.</p>
              <textarea
                rows={5}
                dir="ltr"
                value={form.header_script}
                onChange={(e) => setForm({ ...form, header_script: e.target.value })}
                placeholder="<script>...</script>"
                className="w-full rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs text-sky-300 focus:border-[#E31824] focus:outline-none"
              />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2.5">
              <h3 className="text-sm font-black text-slate-950">Footer Custom Script (Before &lt;/body&gt;)</h3>
              <p className="text-xs text-slate-500">Live chat widgets or deferred third-party scripts.</p>
              <textarea
                rows={5}
                dir="ltr"
                value={form.footer_script}
                onChange={(e) => setForm({ ...form, footer_script: e.target.value })}
                placeholder="<script>...</script>"
                className="w-full rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs text-amber-300 focus:border-[#E31824] focus:outline-none"
              />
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
              ? isArabic
                ? "لديك تغييرات غير محفوظة في المظهر"
                : "You have unsaved appearance changes"
              : isArabic
                ? "جميع إعدادات المظهر محفوظة"
                : "Appearance settings are up to date"}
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
            {saving ? "Saving..." : isArabic ? "حفظ إعدادات المظهر" : "Save Appearance Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
