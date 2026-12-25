"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  LayoutTemplate,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { WebsiteToggleRow } from "@/components/admin/website/WebsiteSetupPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";

type FooterTemplateId =
  | "classic_dark"
  | "modern_newsletter"
  | "compact_minimal"
  | "enterprise_b2b";

interface FooterTemplateOption {
  id: FooterTemplateId;
  name: string;
  name_ar: string;
  badge?: string;
  description: string;
  description_ar: string;
}

interface FooterLinkItem {
  label_en: string;
  label_ar: string;
  url: string;
}

interface FooterSettingsForm {
  footer_logo: string;
  about_en: string;
  about_ar: string;
  contact_address: string;
  contact_phone: string;
  contact_email: string;
  cr_number: string;
  vat_number: string;
  widget_one_title_en: string;
  widget_one_title_ar: string;
  widget_one_links: FooterLinkItem[];
  show_social_links: boolean;
  facebook_link: string;
  twitter_link: string;
  instagram_link: string;
  youtube_link: string;
  linkedin_link: string;
  show_newsletter: boolean;
  copyright_text: string;
  footer_template: FooterTemplateId;
  footer_bg_color: string;
  footer_text_color: string;
  footer_heading_color: string;
  footer_accent_color: string;
}

const DEFAULT_FORM: FooterSettingsForm = {
  footer_logo: "",
  about_en: "",
  about_ar: "",
  contact_address: "",
  contact_phone: "",
  contact_email: "",
  cr_number: "",
  vat_number: "",
  widget_one_title_en: "Quick Links",
  widget_one_title_ar: "روابط سريعة",
  widget_one_links: [],
  show_social_links: true,
  facebook_link: "",
  twitter_link: "",
  instagram_link: "",
  youtube_link: "",
  linkedin_link: "",
  show_newsletter: true,
  copyright_text: "",
  footer_template: "classic_dark",
  footer_bg_color: "#111111",
  footer_text_color: "#CBD5E1",
  footer_heading_color: "#FFFFFF",
  footer_accent_color: "#E31824",
};

const FOOTER_COLOR_PRESETS = [
  {
    name: "Sparegate Obsidian",
    footer_bg_color: "#111111",
    footer_text_color: "#CBD5E1",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#E31824",
  },
  {
    name: "Deep Navy",
    footer_bg_color: "#0B1F3A",
    footer_text_color: "#CBD5E1",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#F59E0B",
  },
  {
    name: "Charcoal Slate",
    footer_bg_color: "#1E293B",
    footer_text_color: "#E2E8F0",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#38BDF8",
  },
  {
    name: "Clean Light",
    footer_bg_color: "#F8FAFC",
    footer_text_color: "#475569",
    footer_heading_color: "#0F172A",
    footer_accent_color: "#E31824",
  },
  {
    name: "Motorsport Red",
    footer_bg_color: "#7F1D1D",
    footer_text_color: "#FEE2E2",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#FACC15",
  },
];

type TabKey = "templates" | "brand" | "links" | "social";

function LiveFooterRender({
  template,
  form,
  previewLogo,
  defaultWhiteLogo,
  previewDir,
}: {
  template: FooterTemplateId;
  form: FooterSettingsForm;
  previewLogo: string;
  defaultWhiteLogo: string;
  previewDir: "ltr" | "rtl";
}) {
  const previewIsAr = previewDir === "rtl";
  const bg = form.footer_bg_color || "#111111";
  const text = form.footer_text_color || "#CBD5E1";
  const heading = form.footer_heading_color || "#FFFFFF";
  const accent = form.footer_accent_color || "#E31824";

  if (template === "compact_minimal") {
    return (
      <div
        dir={previewDir}
        style={{ backgroundColor: bg, color: text }}
        className="px-6 py-6 select-none transition-colors"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-current/15 pb-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewLogo}
              alt="Footer Logo"
              onError={(e) => {
                if (e.currentTarget.src !== defaultWhiteLogo) e.currentTarget.src = defaultWhiteLogo;
              }}
              className="h-8 w-auto object-contain"
            />
            {form.cr_number && (
              <span className="rounded border border-current/20 px-2 py-0.5 text-[10px] font-bold">
                CR: {form.cr_number}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold">
            <span>{previewIsAr ? "جميع الأقسام" : "All Categories"}</span>
            <span>{previewIsAr ? "طلب تسعير" : "Request RFQ"}</span>
            <span>{previewIsAr ? "تتبع الطلب" : "Track Order"}</span>
            <span>{previewIsAr ? "اتصل بنا" : "Contact Us"}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-extrabold" style={{ color: heading }} dir="ltr">
            <Phone className="h-3.5 w-3.5" style={{ color: accent }} />
            {form.contact_phone || "+966 11 510 8420"}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-80">
          <span>{form.copyright_text || "© 2026 Sparegate Auto Parts. All rights reserved."}</span>
          <div className="flex items-center gap-1.5 text-[10px] font-bold">
            <span>mada</span>
            <span>•</span>
            <span>VISA</span>
            <span>•</span>
            <span>SAR</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={previewDir}
      style={{ backgroundColor: bg, color: text }}
      className="px-6 py-7 select-none transition-colors"
    >
      {template === "modern_newsletter" && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-current/15 bg-white/5 p-4">
          <div>
            <span style={{ color: accent }} className="text-[10px] font-extrabold uppercase tracking-wider">
              {previewIsAr ? "عروض الجملة والقطع الأصلية" : "WHOLESALE & OEM ALERTS"}
            </span>
            <p className="text-sm font-black" style={{ color: heading }}>
              {previewIsAr
                ? "اشترك للحصول على أحدث عروض قطع الغيار للورش والشركات"
                : "Get Weekly OEM Stock & Wholesale Pricing Updates"}
            </p>
          </div>
          <span
            style={{ backgroundColor: accent }}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold text-white"
          >
            <span>{previewIsAr ? "سجّل حساب أعمال B2B" : "Register B2B Account"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-5 space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewLogo}
            alt="Footer Logo"
            onError={(e) => {
              if (e.currentTarget.src !== defaultWhiteLogo) e.currentTarget.src = defaultWhiteLogo;
            }}
            className="h-9 w-auto object-contain"
          />
          <p className="text-xs leading-relaxed opacity-80">
            {previewIsAr
              ? form.about_ar || "منصة سبيرجيت لتجارة قطع غيار السيارات بالجملة والأعمال."
              : form.about_en || "Sparegate Auto Parts — Saudi Arabia's dedicated B2B & retail automotive spare parts marketplace."}
          </p>
          <div className="flex flex-wrap gap-2 text-[10px] font-bold">
            {form.cr_number && (
              <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1">
                CR: {form.cr_number}
              </span>
            )}
            {form.vat_number && (
              <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1">
                VAT: {form.vat_number}
              </span>
            )}
          </div>
        </div>

        <div className="md:col-span-3 space-y-2">
          <h4 className="text-xs font-black uppercase tracking-wider" style={{ color: heading }}>
            {previewIsAr ? form.widget_one_title_ar || "روابط سريعة" : form.widget_one_title_en || "Quick Links"}
          </h4>
          <ul className="space-y-1.5 text-xs opacity-85">
            {(form.widget_one_links.length > 0
              ? form.widget_one_links.slice(0, 5)
              : [
                  { label_en: "All Categories", label_ar: "جميع الأقسام", url: "/categories" },
                  { label_en: "B2B RFQ", label_ar: "طلب تسعير B2B", url: "/rfq" },
                  { label_en: "Track Order", label_ar: "تتبع الطلب", url: "/track-your-order" },
                ]
            ).map((l, idx) => (
              <li key={idx}>{previewIsAr ? l.label_ar || l.label_en : l.label_en}</li>
            ))}
          </ul>
        </div>

        <div
          className={`md:col-span-4 space-y-2 text-xs ${
            template === "enterprise_b2b" ? "rounded-xl border border-current/20 bg-white/5 p-4" : ""
          }`}
        >
          {template === "enterprise_b2b" && (
            <span
              style={{ backgroundColor: accent }}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold text-white"
            >
              <ShieldCheck className="h-3 w-3" />
              {previewIsAr ? "دعم الورش والأساطيل" : "B2B FLEET DESK"}
            </span>
          )}
          <h4 className="text-xs font-black uppercase tracking-wider" style={{ color: heading }}>
            {previewIsAr ? "تواصل معنا" : "KSA Wholesale Desk"}
          </h4>
          {form.contact_address && (
            <p className="flex items-start gap-2 opacity-85">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
              <span>{form.contact_address}</span>
            </p>
          )}
          {form.contact_phone && (
            <p className="flex items-center gap-2 opacity-85" dir="ltr">
              <Phone className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
              <span>{form.contact_phone}</span>
            </p>
          )}
          {form.contact_email && (
            <p className="flex items-center gap-2 opacity-85" dir="ltr">
              <Mail className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
              <span>{form.contact_email}</span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-current/15 pt-4 text-[11px] opacity-80">
        <span>{form.copyright_text || "© 2026 Sparegate Auto Parts. All rights reserved."}</span>
        <div className="flex items-center gap-2 text-[10px] font-bold">
          <span>mada</span>
          <span>Apple Pay</span>
          <span>VISA</span>
          <span>SAR</span>
        </div>
      </div>
    </div>
  );
}

export default function FooterSettingsPage() {
  const { isArabic, bootstrap } = useApp();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FooterSettingsForm>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<FooterSettingsForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("templates");
  const [previewDir, setPreviewDir] = useState<"ltr" | "rtl">("ltr");
  const [viewingTemplate, setViewingTemplate] = useState<FooterTemplateOption | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-footer"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            settings: FooterSettingsForm;
            templates?: FooterTemplateOption[];
          }>
        >("/admin/website/footer")
      ).data.data,
  });

  useEffect(() => {
    if (data?.settings) {
      const s = data.settings;
      const merged: FooterSettingsForm = {
        ...DEFAULT_FORM,
        ...s,
        footer_logo: s.footer_logo || "",
        about_en: s.about_en || "",
        about_ar: s.about_ar || "",
        contact_address: s.contact_address || "",
        contact_phone: s.contact_phone || "",
        contact_email: s.contact_email || "",
        cr_number: s.cr_number || "",
        vat_number: s.vat_number || "",
        widget_one_title_en: s.widget_one_title_en || "Quick Links",
        widget_one_title_ar: s.widget_one_title_ar || "روابط سريعة",
        widget_one_links: Array.isArray(s.widget_one_links) ? s.widget_one_links : [],
        facebook_link: s.facebook_link || "",
        twitter_link: s.twitter_link || "",
        instagram_link: s.instagram_link || "",
        youtube_link: s.youtube_link || "",
        linkedin_link: s.linkedin_link || "",
        copyright_text: s.copyright_text || "",
        footer_template: s.footer_template || "classic_dark",
        footer_bg_color: s.footer_bg_color || "#111111",
        footer_text_color: s.footer_text_color || "#CBD5E1",
        footer_heading_color: s.footer_heading_color || "#FFFFFF",
        footer_accent_color: s.footer_accent_color || "#E31824",
      };
      setForm(merged);
      setSavedSnapshot(merged);
    }
  }, [data]);

  useEffect(() => {
    if (!viewingTemplate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewingTemplate(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewingTemplate]);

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
      setForm((prev) => ({ ...prev, footer_logo: url }));
      notify.success(isArabic ? "تم رفع شعار التذييل — اضغط حفظ" : "Footer logo uploaded — click Save to apply.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setUploadingLogo(false);
    }
  };

  const addLink = () => {
    setForm((prev) => ({
      ...prev,
      widget_one_links: [...prev.widget_one_links, { label_en: "New Link", label_ar: "رابط جديد", url: "/" }],
    }));
  };

  const updateLink = (idx: number, field: keyof FooterLinkItem, value: string) => {
    setForm((prev) => ({
      ...prev,
      widget_one_links: prev.widget_one_links.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    }));
  };

  const removeLink = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      widget_one_links: prev.widget_one_links.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (overrideTemplate?: FooterTemplateId) => {
    const payload: FooterSettingsForm = overrideTemplate
      ? { ...form, footer_template: overrideTemplate }
      : form;
    setSaving(true);
    try {
      await apiClient.put("/admin/website/footer", { settings: payload });
      setForm(payload);
      setSavedSnapshot(payload);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-footer"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(isArabic ? "تم حفظ إعدادات التذييل بنجاح" : "Footer settings saved successfully.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const defaultWhiteLogo =
    bootstrap?.website?.footer?.footer_logo ||
    bootstrap?.site?.logo_white ||
    "http://localhost/sparegate/public/assets/img/sparegate-logo-white.png";
  const isDirectLogoUrl =
    form.footer_logo.startsWith("http://") ||
    form.footer_logo.startsWith("https://") ||
    form.footer_logo.startsWith("/");
  const previewLogo = isDirectLogoUrl ? form.footer_logo : defaultWhiteLogo;
  const templates = data?.templates || [];

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={isArabic ? "تذييل الموقع والقوالب والألوان" : "Website Footer & Template Studio"}
        subtitle={
          isArabic
            ? "اختر قالب التذييل وخصّص ألوان الخلفية والخطوط والشعار والروابط مع معاينة فورية حية."
            : "Select a footer template, customize background & font colors, upload your logo, and preview live in LTR/RTL."
        }
        badge={form.footer_template.replace(/_/g, " ")}
        actions={
          <Link
            href={`/?preview_footer=${form.footer_template}`}
            target="_blank"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 text-xs font-bold text-white hover:bg-[#E31824]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {isArabic ? "فتح المتجر" : "Open Storefront"}
          </Link>
        }
      />

      {/* LIVE INTERACTIVE FOOTER PREVIEW */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-xs font-black text-slate-900">Live Footer Preview</span>
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
              {form.footer_template}
            </span>
          </div>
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

        <LiveFooterRender
          template={form.footer_template}
          form={form}
          previewLogo={previewLogo}
          defaultWhiteLogo={defaultWhiteLogo}
          previewDir={previewDir}
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
        {(
          [
            { id: "templates", label: isArabic ? "القوالب والألوان" : "Templates & Colors", icon: LayoutTemplate },
            { id: "brand", label: isArabic ? "الشعار وبيانات التواصل" : "Logo & Contact", icon: Building2 },
            { id: "links", label: isArabic ? "روابط التذييل" : `Quick Links (${form.widget_one_links.length})`, icon: Link2 },
            { id: "social", label: isArabic ? "التواصل والنشرة" : "Social & Newsletter", icon: Share2 },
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

      {/* TAB 1: TEMPLATES & COLORS */}
      {activeTab === "templates" && (
        <div className="space-y-6">
          {/* Footer Template Cards (like /admin/website/select-homepage) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-black text-slate-950">
                {isArabic ? "اختيار قالب التذييل" : "Select Footer Template"}
              </h2>
              <span className="text-xs text-slate-500">
                Click any card to preview live above, or View for full-size modal inspection
              </span>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {templates.map((tpl) => {
                const isSelected = form.footer_template === tpl.id;
                const isApplied = savedSnapshot.footer_template === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    onClick={() => setForm((prev) => ({ ...prev, footer_template: tpl.id }))}
                    className={`flex flex-col overflow-hidden rounded-2xl border bg-white transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#E31824] ring-2 ring-[#E31824]/20 shadow-md"
                        : "border-slate-200 hover:border-slate-300 hover:shadow-md"
                    }`}
                  >
                    {/* Live Mini Scaled Footer Preview */}
                    <div className="relative h-44 overflow-hidden border-b border-slate-200 bg-slate-950">
                      <div className="pointer-events-none origin-top-left scale-[0.55] w-[182%]">
                        <LiveFooterRender
                          template={tpl.id}
                          form={form}
                          previewLogo={previewLogo}
                          defaultWhiteLogo={defaultWhiteLogo}
                          previewDir={previewDir}
                        />
                      </div>

                      <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                        {tpl.badge && (
                          <span className="rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-white backdrop-blur-xs">
                            {tpl.badge}
                          </span>
                        )}
                        {isApplied && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                            <CheckCircle2 className="h-3 w-3" /> Active
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Details + Actions */}
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 className="text-sm font-black text-slate-950">
                          {isArabic ? tpl.name_ar : tpl.name}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {isArabic ? tpl.description_ar : tpl.description}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingTemplate(tpl);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:border-slate-900 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                          <Link
                            href={`/?preview_footer=${tpl.id}`}
                            target="_blank"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Live
                          </Link>
                        </div>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleSave(tpl.id);
                          }}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-extrabold transition cursor-pointer ${
                            isApplied
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "bg-slate-950 text-white hover:bg-[#E31824]"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isApplied ? "Applied" : "Apply"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dynamic Footer Color & Font Color Controls */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[#E31824]" />
                <div>
                  <h3 className="text-sm font-black text-slate-950">
                    {isArabic ? "ألوان التذييل والخطوط" : "Footer Background & Font Colors"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Customize background, body font, heading font, and accent colors dynamically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    footer_bg_color: DEFAULT_FORM.footer_bg_color,
                    footer_text_color: DEFAULT_FORM.footer_text_color,
                    footer_heading_color: DEFAULT_FORM.footer_heading_color,
                    footer_accent_color: DEFAULT_FORM.footer_accent_color,
                  }))
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Colors
              </button>
            </div>

            {/* Quick Presets */}
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {FOOTER_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      footer_bg_color: preset.footer_bg_color,
                      footer_text_color: preset.footer_text_color,
                      footer_heading_color: preset.footer_heading_color,
                      footer_accent_color: preset.footer_accent_color,
                    }))
                  }
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-left transition hover:border-[#E31824] hover:bg-white cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: preset.footer_bg_color }} />
                    <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: preset.footer_heading_color }} />
                    <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: preset.footer_accent_color }} />
                  </div>
                  <span className="text-xs font-extrabold text-slate-900">{preset.name}</span>
                </button>
              ))}
            </div>

            {/* Individual Pickers */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { key: "footer_bg_color" as const, label: "Footer Background" },
                { key: "footer_text_color" as const, label: "Body Font Color" },
                { key: "footer_heading_color" as const, label: "Heading Font Color" },
                { key: "footer_accent_color" as const, label: "Accent / Icon Color" },
              ].map((c) => (
                <div key={c.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <label className="mb-2 block text-xs font-extrabold text-slate-900">{c.label}</label>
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
        </div>
      )}

      {/* TAB 2: BRAND & CONTACT */}
      {activeTab === "brand" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">Footer Logo</label>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 text-[11px] font-bold text-white hover:bg-[#E31824] cursor-pointer">
                    {uploadingLogo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                    <span>{uploadingLogo ? "Uploading..." : form.footer_logo ? "Change Logo" : "Upload Logo"}</span>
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
                  {form.footer_logo && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, footer_logo: "" })}
                      className="inline-flex h-7 items-center rounded-lg border border-red-200 bg-red-50 px-2 text-[11px] font-bold text-red-600 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div
                style={{ backgroundColor: form.footer_bg_color }}
                className="flex h-20 w-full items-center justify-center rounded-xl border border-slate-700/40 px-4"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewLogo}
                  alt="Footer Logo Preview"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== defaultWhiteLogo) img.src = defaultWhiteLogo;
                  }}
                  className="max-h-12 w-auto max-w-[220px] object-contain"
                />
              </div>

              <input
                type="text"
                placeholder="Leave blank to use default white logo"
                value={form.footer_logo}
                onChange={(e) => setForm({ ...form, footer_logo: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:border-[#E31824] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Copyright Text</label>
              <input
                type="text"
                value={form.copyright_text}
                onChange={(e) => setForm({ ...form, copyright_text: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">About Description (EN)</label>
              <textarea
                rows={3}
                value={form.about_en}
                onChange={(e) => setForm({ ...form, about_en: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">About Description (AR)</label>
              <textarea
                rows={3}
                dir="rtl"
                value={form.about_ar}
                onChange={(e) => setForm({ ...form, about_ar: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Contact Address</label>
              <input
                type="text"
                value={form.contact_address}
                onChange={(e) => setForm({ ...form, contact_address: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Phone</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.contact_phone}
                  onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Email</label>
                <input
                  type="email"
                  dir="ltr"
                  value={form.contact_email}
                  onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">KSA Commercial Registration (CR)</label>
              <input
                type="text"
                dir="ltr"
                value={form.cr_number}
                onChange={(e) => setForm({ ...form, cr_number: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">KSA VAT Registration Number</label>
              <input
                type="text"
                dir="ltr"
                value={form.vat_number}
                onChange={(e) => setForm({ ...form, vat_number: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: QUICK LINKS WIDGET */}
      {activeTab === "links" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-950">Footer Quick Links Column</h3>
              <p className="text-xs text-slate-500">Add bilingual links shown in the footer navigation column.</p>
            </div>
            <button
              type="button"
              onClick={addLink}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 text-xs font-bold text-white hover:bg-[#E31824] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Link
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Widget Title (EN)</label>
              <input
                type="text"
                value={form.widget_one_title_en}
                onChange={(e) => setForm({ ...form, widget_one_title_en: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Widget Title (AR)</label>
              <input
                type="text"
                dir="rtl"
                value={form.widget_one_title_ar}
                onChange={(e) => setForm({ ...form, widget_one_title_ar: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {form.widget_one_links.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                No custom links yet — click <strong>Add Link</strong> to create one.
              </div>
            ) : (
              form.widget_one_links.map((link, idx) => (
                <div
                  key={idx}
                  className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3 md:grid-cols-12"
                >
                  <input
                    type="text"
                    placeholder="Label (EN)"
                    value={link.label_en}
                    onChange={(e) => updateLink(idx, "label_en", e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs md:col-span-4 focus:border-[#E31824] focus:outline-none"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="العنوان (AR)"
                    value={link.label_ar}
                    onChange={(e) => updateLink(idx, "label_ar", e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs md:col-span-3 focus:border-[#E31824] focus:outline-none"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="/url"
                    value={link.url}
                    onChange={(e) => updateLink(idx, "url", e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs md:col-span-4 focus:border-[#E31824] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeLink(idx)}
                    className="flex items-center justify-center rounded-lg border border-red-200 bg-red-50 py-2 text-red-600 hover:bg-red-100 md:col-span-1 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SOCIAL & NEWSLETTER */}
      {activeTab === "social" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <WebsiteToggleRow
              label={isArabic ? "إظهار روابط التواصل الاجتماعي" : "Show Social Media Links"}
              checked={form.show_social_links}
              onChange={(v) => setForm({ ...form, show_social_links: v })}
            />
            <WebsiteToggleRow
              label={isArabic ? "إظهار الاشتراك بالنشرة البريدية" : "Show Newsletter Subscription"}
              checked={form.show_newsletter}
              onChange={(v) => setForm({ ...form, show_newsletter: v })}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {[
              { key: "facebook_link" as const, label: "Facebook URL" },
              { key: "twitter_link" as const, label: "X / Twitter URL" },
              { key: "instagram_link" as const, label: "Instagram URL" },
              { key: "youtube_link" as const, label: "YouTube URL" },
              { key: "linkedin_link" as const, label: "LinkedIn URL" },
            ].map((s) => (
              <div key={s.key}>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">{s.label}</label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="https://..."
                  value={form[s.key]}
                  onChange={(e) => setForm({ ...form, [s.key]: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#E31824] focus:outline-none"
                />
              </div>
            ))}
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
                ? "لديك تغييرات غير محفوظة في التذييل"
                : "You have unsaved footer changes"
              : isArabic
                ? "جميع إعدادات التذييل محفوظة"
                : "Footer settings are up to date"}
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
            onClick={() => void handleSave()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#E31824] px-5 text-xs font-extrabold text-white shadow-sm hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : isArabic ? "حفظ إعدادات التذييل" : "Save Footer Settings"}
          </button>
        </div>
      </div>

      {/* FOOTER TEMPLATE VIEW MODAL */}
      {viewingTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setViewingTemplate(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <h3 className="text-base font-black text-slate-950">
                  {isArabic ? viewingTemplate.name_ar : viewingTemplate.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {isArabic ? viewingTemplate.description_ar : viewingTemplate.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
                <Link
                  href={`/?preview_footer=${viewingTemplate.id}`}
                  target="_blank"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Live Storefront
                </Link>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    void handleSave(viewingTemplate.id);
                    setViewingTemplate(null);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#E31824] px-3.5 text-xs font-extrabold text-white hover:bg-[#B9121C] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Apply Template
                </button>
                <button
                  type="button"
                  onClick={() => setViewingTemplate(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-auto bg-slate-100 p-5">
              <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-lg">
                <LiveFooterRender
                  template={viewingTemplate.id}
                  form={form}
                  previewLogo={previewLogo}
                  defaultWhiteLogo={defaultWhiteLogo}
                  previewDir={previewDir}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
