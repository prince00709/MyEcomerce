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
  FileText,
  LayoutTemplate,
  Link2,
  Mail,
  MapPin,
  Monitor,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { SubTabs, type SubTabItem } from "@/components/ui/SubTabs";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import {
  WebsiteSaveBar,
  WebsiteSectionCard,
  WebsiteToggleRow,
} from "@/components/admin/website/WebsiteSetupPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr, localizePair } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

type FooterTemplateId =
  | "classic_dark"
  | "modern_newsletter"
  | "compact_minimal"
  | "enterprise_b2b"
  | "napa_pro"
  | "glass";

interface FooterCmsPageOption {
  id: number;
  type: string;
  title: string;
  title_ar: string;
  slug: string;
}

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
  footer_accent_color: "#0B1B7A",
};

const FOOTER_COLOR_PRESETS = [
  {
    get name() { return tr("Obsidian Commerce"); },
    footer_bg_color: "#111111",
    footer_text_color: "#CBD5E1",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#38BDF8",
  },
  {
    get name() { return tr("Royal Navy & Gold"); },
    footer_bg_color: "#0B1B7A",
    footer_text_color: "#CBD5E1",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#F6BE13",
  },
  {
    get name() { return tr("Charcoal Slate"); },
    footer_bg_color: "#1E293B",
    footer_text_color: "#E2E8F0",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#818CF8",
  },
  {
    get name() { return tr("Editorial Light"); },
    footer_bg_color: "#F8FAFC",
    footer_text_color: "#475569",
    footer_heading_color: "#0F172A",
    footer_accent_color: "#0B1B7A",
  },
  {
    get name() { return tr("Emerald Dark"); },
    footer_bg_color: "#064E3B",
    footer_text_color: "#D1FAE5",
    footer_heading_color: "#FFFFFF",
    footer_accent_color: "#34D399",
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
  const accent = form.footer_accent_color || "#0B1B7A";

  if (template === "glass") {
    return (
      <div
        dir={previewDir}
        style={{
          background: `radial-gradient(circle at 12% 20%, color-mix(in srgb, ${accent} 34%, transparent), transparent 46%), radial-gradient(circle at 88% 80%, rgba(56, 189, 248, 0.24), transparent 44%), linear-gradient(160deg, color-mix(in srgb, ${bg} 92%, #0f172a) 0%, #0f172a 100%)`,
          color: text,
        }}
        className="select-none p-5 transition-colors"
      >
        <div className="rounded-2xl border border-white/20 bg-white/[0.08] p-5 backdrop-blur-xl">
          <div className="grid gap-5 border-b border-white/15 pb-5 text-center md:grid-cols-12 md:text-start">
            <div className="flex flex-col items-center space-y-2 md:col-span-4 md:items-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewLogo}
                alt={tr("Footer Logo")}
                onError={(e) => {
                  if (e.currentTarget.src !== defaultWhiteLogo) e.currentTarget.src = defaultWhiteLogo;
                }}
                className="h-7 w-auto object-contain"
              />
              <p className="text-[11px] leading-relaxed opacity-85">
                {previewIsAr
                  ? form.about_ar || "متجر إلكتروني حديث متعدد البائعين بتصميم زجاجي عصري."
                  : form.about_en || tr("Modern liquid-glass multi-vendor storefront footer with centered mobile layout.")}
              </p>
            </div>
            <div className="space-y-1.5 md:col-span-4">
              <h4 className="text-xs font-extrabold" style={{ color: heading }}>
                {previewIsAr ? form.widget_one_title_ar || "روابط سريعة" : form.widget_one_title_en || tr("Quick Links")}
              </h4>
              <ul className="space-y-1 text-[11px] opacity-85">
                {(form.widget_one_links.length > 0 ? form.widget_one_links.slice(0, 4) : [
                  { label_en: "Return Policy", label_ar: "سياسة الإرجاع", url: "/return-policy" },
                  { label_en: "Privacy Policy", label_ar: "سياسة الخصوصية", url: "/privacy-policy" },
                  { label_en: "Terms & Conditions", label_ar: "الشروط والأحكام", url: "/terms" },
                ]).map((l, i) => (
                  <li key={i}>{previewIsAr && l.label_ar ? l.label_ar : l.label_en}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/[0.06] p-3 text-[11px] md:col-span-4">
              <h4 className="mb-1.5 text-xs font-extrabold" style={{ color: heading }}>
                {previewIsAr ? "الدعم" : tr("Support")}
              </h4>
              <p dir="ltr" className="font-semibold opacity-90">{form.contact_phone || "+880 1700-000000"}</p>
              <p dir="ltr" className="opacity-80">{form.contact_email || "support@ecomercenext.com"}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-col items-center justify-between gap-2 text-[10px] opacity-80 md:flex-row">
            <span>{form.copyright_text || tr("© ecomerceNext. All rights reserved.")}</span>
            <div className="flex flex-wrap justify-center gap-1.5 font-bold">
              <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5">bKash</span>
              <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5">Nagad</span>
              <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5">Visa</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (template === "napa_pro") {
    return (
      <div dir={previewDir} className="select-none bg-white text-slate-700 transition-colors">
        {form.show_newsletter && (
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#F6BE13] px-6 py-4 text-[#0B1B7A]">
            <div>
              <p className="text-sm font-black">
                {previewIsAr ? "اشترك للحصول على العروض الحصرية" : tr("Join the Marketplace Dispatch")}
              </p>
              <p className="text-[11px] font-semibold opacity-85">
                {previewIsAr
                  ? "أحدث المنتجات والعروض الموسمية مباشرة إلى بريدك."
                  : tr("Weekly member drops, flash sales, and verified brand launches.")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-white px-3 py-1.5 text-[11px] text-slate-400">
                you@example.com
              </span>
              <span className="rounded-lg bg-[#0B1B7A] px-3.5 py-1.5 text-[11px] font-extrabold text-white">
                {previewIsAr ? "اشتراك" : tr("Subscribe")}
              </span>
            </div>
          </div>
        )}
        <div className="grid gap-6 px-6 py-7 md:grid-cols-12">
          <div className="space-y-2.5 md:col-span-4">
            <span className="inline-flex items-center rounded-lg bg-[#0B1B7A] px-2.5 py-1 text-xs font-black text-white">
              {previewLogo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewLogo}
                  alt={tr("Footer Logo")}
                  onError={(e) => {
                    if (e.currentTarget.src !== defaultWhiteLogo) e.currentTarget.src = defaultWhiteLogo;
                  }}
                  className="h-6 w-auto object-contain"
                />
              ) : (
                "ecomerceNext"
              )}
            </span>
            <p className="text-xs leading-relaxed text-slate-600">
              {previewIsAr
                ? form.about_ar || "متجر إلكتروني حديث متعدد البائعين للإلكترونيات والأزياء والمنزل والجمال."
                : form.about_en || tr("Modern multi-vendor marketplace connecting shoppers with verified brands and sellers.")}
            </p>
          </div>
          <div className="space-y-2 md:col-span-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
              {previewIsAr ? "تسوق" : tr("Shop")}
            </h4>
            <ul className="space-y-1 text-xs text-slate-600">
              <li>{previewIsAr ? "جميع الأقسام" : tr("All Categories")}</li>
              <li>{previewIsAr ? "العروض السريعة" : tr("Flash Deals")}</li>
              <li>{previewIsAr ? "أشهر الماركات" : tr("Top Brands")}</li>
            </ul>
          </div>
          <div className="space-y-2 md:col-span-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
              {previewIsAr ? "السياسات" : tr("Policies")}
            </h4>
            <ul className="space-y-1 text-xs text-slate-600">
              <li>{previewIsAr ? "سياسة الإرجاع" : tr("Return Policy")}</li>
              <li>{previewIsAr ? "سياسة الخصوصية" : tr("Privacy Policy")}</li>
              <li>{previewIsAr ? "الشروط والأحكام" : tr("Terms & Conditions")}</li>
            </ul>
          </div>
          <div className="space-y-1.5 text-xs md:col-span-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
              {previewIsAr ? "الدعم" : tr("Customer Care")}
            </h4>
            <p dir="ltr" className="font-semibold text-slate-700">{form.contact_phone || "+880 1700-000000"}</p>
            <p dir="ltr" className="text-slate-500">{form.contact_email || "support@ecomercenext.com"}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3 text-[11px] text-slate-500">
          <span>{form.copyright_text || tr("© ecomerceNext. All rights reserved.")}</span>
          <div className="flex items-center gap-2 text-[10px] font-bold text-[#0B1B7A]">
            <span>bKash</span>
            <span>·</span>
            <span>Nagad</span>
            <span>·</span>
            <span>SSLCommerz</span>
            <span>·</span>
            <span>Visa</span>
            <span>·</span>
            <span>Mastercard</span>
          </div>
        </div>
      </div>
    );
  }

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
              alt={tr("Footer Logo")}
              onError={(e) => {
                if (e.currentTarget.src !== defaultWhiteLogo) e.currentTarget.src = defaultWhiteLogo;
              }}
              className="h-8 w-auto object-contain"
            />
            {form.cr_number && (
              <span className="rounded border border-current/20 px-2 py-0.5 text-[10px] font-bold">
                {tr("Reg:")} {form.cr_number}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold">
            <span>{previewIsAr ? "جميع الأقسام" : tr("All Categories")}</span>
            <span>{previewIsAr ? "طلب تسعير" : tr("Bulk RFQ")}</span>
            <span>{previewIsAr ? "تتبع الطلب" : tr("Track Order")}</span>
            <span>{previewIsAr ? "اتصل بنا" : tr("Contact Us")}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-extrabold" style={{ color: heading }} dir="ltr">
            <Phone className="h-3.5 w-3.5" style={{ color: accent }} />
            {form.contact_phone || "+880 1700-000000"}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-80">
          <span>{form.copyright_text || tr("© ecomerceNext. All rights reserved.")}</span>
          <div className="flex items-center gap-1.5 text-[10px] font-bold">
            <span>bKash</span>
            <span>·</span>
            <span>SSLCommerz</span>
            <span>·</span>
            <span>VISA</span>
            <span>·</span>
            <span>Stripe</span>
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
              {previewIsAr ? "عروض حصرية ونشرة المتجر" : tr("NEWSLETTER & EXCLUSIVE OFFERS")}
            </span>
            <p className="text-sm font-black" style={{ color: heading }}>
              {previewIsAr
                ? "اشترك للحصول على أحدث المنتجات والعروض الموسمية"
                : tr("Get Early Access to Flash Drops & Verified Brand Launches")}
            </p>
          </div>
          <span
            style={{ backgroundColor: accent }}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-extrabold text-white"
          >
            <span>{previewIsAr ? "اشترك الآن" : tr("Subscribe Now")}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-12">
        <div className="space-y-3 md:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewLogo}
            alt={tr("Footer Logo")}
            onError={(e) => {
              if (e.currentTarget.src !== defaultWhiteLogo) e.currentTarget.src = defaultWhiteLogo;
            }}
            className="h-9 w-auto object-contain"
          />
          <p className="text-xs leading-relaxed opacity-80">
            {previewIsAr
              ? form.about_ar || "إيكوميرس نكست هو متجر إلكتروني حديث متعدد البائعين للإلكترونيات والأزياء والمنزل والجمال."
              : form.about_en || tr("ecomerceNext — Modern multi-vendor marketplace connecting shoppers with verified brands and fast delivery.")}
          </p>
          <div className="flex flex-wrap gap-2 text-[10px] font-bold">
            {form.cr_number && (
              <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1">
                {tr("Reg:")} {form.cr_number}
              </span>
            )}
            {form.vat_number && (
              <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1">
                {tr("VAT:")} {form.vat_number}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2 md:col-span-3">
          <h4 className="text-xs font-black uppercase tracking-wider" style={{ color: heading }}>
            {previewIsAr ? form.widget_one_title_ar || "روابط سريعة" : form.widget_one_title_en || tr("Quick Links")}
          </h4>
          <ul className="space-y-1.5 text-xs opacity-85">
            {(form.widget_one_links.length > 0
              ? form.widget_one_links.slice(0, 5)
              : [
                  { label_en: "All Categories", label_ar: "جميع الأقسام", url: "/categories" },
                  { label_en: "Track Your Order", label_ar: "تتبع الطلب", url: "/track-your-order" },
                  { label_en: "Become a Seller", label_ar: "انضم كبائع", url: "/seller/register" },
                ]
            ).map((l, idx) => (
              <li key={idx}>{previewIsAr ? l.label_ar || l.label_en : l.label_en}</li>
            ))}
          </ul>
        </div>

        <div
          className={`space-y-2 text-xs md:col-span-4 ${
            template === "enterprise_b2b" ? "rounded-xl border border-current/20 bg-white/5 p-4" : ""
          }`}
        >
          {template === "enterprise_b2b" && (
            <span
              style={{ backgroundColor: accent }}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold text-white"
            >
              <ShieldCheck className="h-3 w-3" />
              {previewIsAr ? "دعم العملاء والأعمال" : tr("CUSTOMER & WHOLESALE DESK")}
            </span>
          )}
          <h4 className="text-xs font-black uppercase tracking-wider" style={{ color: heading }}>
            {previewIsAr ? "تواصل معنا" : tr("Customer Support")}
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
        <span>{form.copyright_text || tr("© ecomerceNext. All rights reserved.")}</span>
        <div className="flex items-center gap-2 text-[10px] font-bold">
          <span>bKash</span>
          <span>Nagad</span>
          <span>SSLCommerz</span>
          <span>VISA</span>
          <span>Mastercard</span>
        </div>
      </div>
    </div>
  );
}

export default function FooterSettingsPage() {
  const { bootstrap } = useApp();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FooterSettingsForm>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<FooterSettingsForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("templates");
  const [previewDir, setPreviewDir] = useState<"ltr" | "rtl">("ltr");
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [selectedCmsSlug, setSelectedCmsSlug] = useState("");
  const [viewingTemplate, setViewingTemplate] = useState<FooterTemplateOption | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-footer"],
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            settings: FooterSettingsForm;
            templates?: FooterTemplateOption[];
            pages?: FooterCmsPageOption[];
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
        footer_template: (s.footer_template || "classic_dark") as FooterTemplateId,
        footer_bg_color: s.footer_bg_color || "#111111",
        footer_text_color: s.footer_text_color || "#CBD5E1",
        footer_heading_color: s.footer_heading_color || "#FFFFFF",
        footer_accent_color: s.footer_accent_color || "#0B1B7A",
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

  const addLink = async () => {
    const ok = await confirmAction({
      title: tr("Add a new custom footer link?"),
      text: tr("A new editable link row will be added to the Quick Links column."),
      confirmButtonText: tr("Yes, Add Link"),
      icon: "question",
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      widget_one_links: [...prev.widget_one_links, { label_en: "New Link", label_ar: "رابط جديد", url: "/" }],
    }));
  };

  const addCmsPageLink = async (page: FooterCmsPageOption) => {
    const url = page.type === "home_page" ? "/" : `/${page.slug.replace(/^\/+/, "")}`;
    const alreadyExists = form.widget_one_links.some((l) => l.url === url);
    if (alreadyExists) {
      await notifyError(tr('"{title}" is already in the footer Quick Links list.', { title: page.title }));
      return;
    }
    const ok = await confirmAction({
      title: tr('Add "{title}" to footer?', { title: page.title }),
      text: tr("This CMS page link ({url}) will be added to the Quick Links column.", { url }),
      confirmButtonText: tr("Yes, Add CMS Link"),
      icon: "question",
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      widget_one_links: [
        ...prev.widget_one_links,
        {
          label_en: page.title,
          label_ar: page.title_ar || page.title,
          url,
        },
      ],
    }));
    setSelectedCmsSlug("");
    await notifySuccess(tr("CMS page link added"), tr("Click Save Changes below to publish it to the storefront footer."));
  };

  const updateLink = (idx: number, field: keyof FooterLinkItem, value: string) => {
    setForm((prev) => ({
      ...prev,
      widget_one_links: prev.widget_one_links.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    }));
  };

  const removeLink = async (idx: number, label: string) => {
    const ok = await confirmAction({
      title: tr("Remove footer link?"),
      text: tr('"{label}" will be removed from the Quick Links column.', { label }),
      confirmButtonText: tr("Remove"),
      danger: true,
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      widget_one_links: prev.widget_one_links.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (overrideTemplate?: FooterTemplateId, skipConfirm = false) => {
    if (!skipConfirm && overrideTemplate && overrideTemplate !== savedSnapshot.footer_template) {
      const ok = await confirmAction({
        title: tr("Apply this footer template?"),
        text: tr("Your storefront footer will immediately switch to this layout."),
        confirmButtonText: tr("Apply Template"),
      });
      if (!ok) return;
    }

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
      await notifySuccess(
        tr("Footer settings saved"),
        tr("Your live storefront footer template, colors, and contact links are updated.")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResetColors = async () => {
    const ok = await confirmAction({
      title: tr("Reset footer colors?"),
      text: tr("Footer background, text, heading, and accent colors will return to defaults."),
      confirmButtonText: tr("Reset Colors"),
    });
    if (!ok) return;
    setForm((prev) => ({
      ...prev,
      footer_bg_color: DEFAULT_FORM.footer_bg_color,
      footer_text_color: DEFAULT_FORM.footer_text_color,
      footer_heading_color: DEFAULT_FORM.footer_heading_color,
      footer_accent_color: DEFAULT_FORM.footer_accent_color,
    }));
  };

  const handleDiscard = async () => {
    const ok = await confirmAction({
      title: tr("Discard unsaved footer changes?"),
      text: tr("All unsaved changes will be reverted to the last saved configuration."),
      confirmButtonText: tr("Discard"),
      danger: true,
    });
    if (!ok) return;
    setForm(savedSnapshot);
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const defaultWhiteLogo =
    bootstrap?.website?.footer?.footer_logo ||
    bootstrap?.site?.logo_white ||
    "/images/ecomercenext-logo-white.png";
  const isDirectLogoUrl =
    form.footer_logo.startsWith("http://") ||
    form.footer_logo.startsWith("https://") ||
    form.footer_logo.startsWith("/");
  const previewLogo = isDirectLogoUrl ? form.footer_logo : defaultWhiteLogo;
  const templates = data?.templates || [];
  const cmsPages = data?.pages || [];

  const footerSubTabs: SubTabItem[] = [
    { id: "templates", label: tr("Templates & Colors"), icon: <LayoutTemplate className="h-3.5 w-3.5" /> },
    { id: "brand", label: tr("Logo & Contact"), icon: <Building2 className="h-3.5 w-3.5" /> },
    {
      id: "links",
      label: tr("Quick Links & CMS Pages"),
      icon: <Link2 className="h-3.5 w-3.5" />,
      badge: form.widget_one_links.length,
    },
    { id: "social", label: tr("Social & Newsletter"), icon: <Share2 className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={tr("Website Footer & Template Studio")}
        subtitle={tr("Select from 6 modern footer templates (including Liquid Glass), attach CMS page links, and preview Desktop & centered Mobile layouts.")}
        badge={form.footer_template.replace(/_/g, " ")}
        actions={
          <Link
            href={`/?preview_footer=${form.footer_template}`}
            target="_blank"
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition active:scale-[0.97]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {tr("Open Storefront")}
          </Link>
        }
      />
      <ContentTranslationsPanel embedded prefix="settings:website_footer_settings:,setting:" />

      {/* LIVE INTERACTIVE FOOTER PREVIEW */}
      <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-xs font-black text-[var(--admin-ink)]">{tr("Live Footer Preview")}</span>
            <span className="rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
              {form.footer_template}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition cursor-pointer ${
                  previewDevice === "desktop"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                <Monitor className="h-3 w-3" /> {tr("Desktop")}
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition cursor-pointer ${
                  previewDevice === "mobile"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                <Smartphone className="h-3 w-3" /> {tr("Mobile (Centered)")}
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

        <div className={previewDevice === "mobile" ? "bg-[var(--admin-bg)]/60 p-4" : ""}>
          <div className={previewDevice === "mobile" ? "mx-auto max-w-[390px] overflow-hidden rounded-2xl border border-[var(--admin-line)] shadow-lg" : ""}>
            <LiveFooterRender
              template={form.footer_template}
              form={form}
              previewLogo={previewLogo}
              defaultWhiteLogo={defaultWhiteLogo}
              previewDir={previewDir}
            />
          </div>
        </div>
      </div>

      {/* Smooth Sliding SubTabs */}
      <SubTabs
        items={footerSubTabs}
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as TabKey)}
        ariaLabel={tr("Footer studio sections")}
      />

      <AdminTabPanel tabKey={activeTab} className="space-y-6">
      {/* TAB 1: TEMPLATES & COLORS */}
      {activeTab === "templates" && (
        <div className="space-y-6">
          <WebsiteSectionCard
            title={tr("Select Footer Template")}
            description={tr("Click any template card to preview live above, inspect full-width in View, or apply immediately.")}
            icon={<LayoutTemplate className="h-4 w-4" />}
          >
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {templates.map((tpl) => {
                const isSelected = form.footer_template === tpl.id;
                const isApplied = savedSnapshot.footer_template === tpl.id;
                const tplRec = tpl as unknown as Record<string, unknown>;
                const tplName = localizePair(tpl.name, tpl.name_ar, tplRec["name_bd"]);
                const tplDesc = localizePair(tpl.description, tpl.description_ar, tplRec["description_bd"]);

                return (
                  <div
                    key={tpl.id}
                    onClick={() => setForm((prev) => ({ ...prev, footer_template: tpl.id }))}
                    className={`admin-card flex flex-col overflow-hidden rounded-2xl border-2 bg-[var(--admin-card)] transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? "border-[var(--admin-accent-strong)] shadow-md"
                        : "border-[var(--admin-line)] hover:border-[var(--admin-ink)]/30 hover:shadow-md"
                    }`}
                  >
                    <div className="relative h-44 overflow-hidden border-b border-[var(--admin-line)] bg-slate-950">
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
                            <CheckCircle2 className="h-3 w-3" /> {tr("Active")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 className="text-sm font-black text-[var(--admin-ink)]">{tplName}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">{tplDesc}</p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingTemplate(tpl);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {tr("View")}
                          </button>
                          <Link
                            href={`/?preview_footer=${tpl.id}`}
                            target="_blank"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            {tr("Live")}
                          </Link>
                        </div>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleSave(tpl.id);
                          }}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer ${
                            isApplied
                              ? "border border-emerald-500/30 bg-emerald-500/12 text-emerald-700"
                              : "admin-accent-btn"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isApplied ? tr("Applied") : tr("Apply")}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </WebsiteSectionCard>

          <WebsiteSectionCard
            title={tr("Footer Surface & Typography Colors")}
            description={tr("Customize background, body text, heading, and accent colors dynamically.")}
            icon={<Palette className="h-4 w-4" />}
            actions={
              <button
                type="button"
                onClick={() => void handleResetColors()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                {tr("Reset Colors")}
              </button>
            }
          >
            <div className="space-y-5">
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {FOOTER_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: tr('Apply "{name}" footer palette?', { name: preset.name }),
                        text: tr("Footer background, heading, text, and accent colors will update in the live preview."),
                        confirmButtonText: tr("Yes, Apply Palette"),
                        icon: "question",
                      });
                      if (!ok) return;
                      setForm((prev) => ({
                        ...prev,
                        footer_bg_color: preset.footer_bg_color,
                        footer_text_color: preset.footer_text_color,
                        footer_heading_color: preset.footer_heading_color,
                        footer_accent_color: preset.footer_accent_color,
                      }));
                    }}
                    className="flex flex-col gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3 text-left transition hover:border-[var(--admin-accent-strong)] hover:bg-[var(--admin-card)] active:scale-[0.98] cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="h-5 w-5 rounded-full border border-black/15" style={{ backgroundColor: preset.footer_bg_color }} />
                      <span className="h-5 w-5 rounded-full border border-black/15" style={{ backgroundColor: preset.footer_heading_color }} />
                      <span className="h-5 w-5 rounded-full border border-black/15" style={{ backgroundColor: preset.footer_accent_color }} />
                    </div>
                    <span className="text-xs font-extrabold text-[var(--admin-ink)]">{preset.name}</span>
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: "footer_bg_color" as const, label: tr("Footer Background") },
                  { key: "footer_text_color" as const, label: tr("Body Font Color") },
                  { key: "footer_heading_color" as const, label: tr("Heading Font Color") },
                  { key: "footer_accent_color" as const, label: tr("Accent / Icon Color") },
                ].map((c) => (
                  <div key={c.key} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5">
                    <label className="mb-2 block text-xs font-extrabold text-[var(--admin-ink)]">{c.label}</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form[c.key]}
                        onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                        className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={form[c.key]}
                        onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                        className="w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1.5 font-mono text-xs font-bold uppercase text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </WebsiteSectionCard>
        </div>
      )}

      {/* TAB 2: BRAND & CONTACT */}
      {activeTab === "brand" && (
        <WebsiteSectionCard
          title={tr("Brand Identity & Contact Details")}
          description={tr("Configure your footer logo, store summary, business registration details, and customer care contact channels.")}
          icon={<Building2 className="h-4 w-4" />}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[var(--admin-ink)]">{tr("Footer Logo")}</label>
                <div className="flex items-center gap-1.5">
                  <ImagePickButton
                    label={form.footer_logo ? tr("Change Logo") : tr("Upload Logo")}
                    className="admin-accent-btn inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold active:scale-[0.97] cursor-pointer"
                    onSelect={(file) => setForm((prev) => ({ ...prev, footer_logo: file.url }))}
                  />
                  {form.footer_logo && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, footer_logo: "" })}
                      className="inline-flex h-7 items-center rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 text-[11px] font-bold text-rose-600 cursor-pointer"
                    >
                      {tr("Clear")}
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
                  alt={tr("Footer Logo Preview")}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== defaultWhiteLogo) img.src = defaultWhiteLogo;
                  }}
                  className="max-h-12 w-auto max-w-[220px] object-contain"
                />
              </div>

              <input
                type="text"
                placeholder={tr("Leave blank to use default white logo")}
                value={form.footer_logo}
                onChange={(e) => setForm({ ...form, footer_logo: e.target.value })}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("Copyright Notice")}</label>
              <input
                type="text"
                value={form.copyright_text}
                onChange={(e) => setForm({ ...form, copyright_text: e.target.value })}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("About Store (English)")}</label>
              <textarea
                rows={3}
                value={form.about_en}
                onChange={(e) => setForm({ ...form, about_en: e.target.value })}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("About Store (Arabic)")}</label>
              <textarea
                rows={3}
                dir="rtl"
                value={form.about_ar}
                onChange={(e) => setForm({ ...form, about_ar: e.target.value })}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("Store Address")}</label>
              <input
                type="text"
                value={form.contact_address}
                onChange={(e) => setForm({ ...form, contact_address: e.target.value })}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("Support Phone")}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.contact_phone}
                  onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("Support Email")}</label>
                <input
                  type="email"
                  dir="ltr"
                  value={form.contact_email}
                  onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Business Registration / Trade License No.")}
              </label>
              <input
                type="text"
                dir="ltr"
                value={form.cr_number}
                onChange={(e) => setForm({ ...form, cr_number: e.target.value })}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Tax / VAT Registration Number")}
              </label>
              <input
                type="text"
                dir="ltr"
                value={form.vat_number}
                onChange={(e) => setForm({ ...form, vat_number: e.target.value })}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2.5 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      {/* TAB 3: QUICK LINKS WIDGET */}
      {activeTab === "links" && (
        <WebsiteSectionCard
          title={tr("Footer Quick Links & CMS Pages")}
          description={tr("Pick any CMS policy/custom page with 1 click or add custom bilingual navigation links.")}
          icon={<Link2 className="h-4 w-4" />}
          actions={
            <button
              type="button"
              onClick={() => void addLink()}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold active:scale-[0.97] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr("Add Custom Link")}
            </button>
          }
        >
          <div className="space-y-5">
            {/* CMS Page Quick-Add Picker */}
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                  <h4 className="text-xs font-black text-[var(--admin-ink)]">
                    {tr("Add CMS Page Link to Footer")}
                  </h4>
                </div>
                <span className="text-[11px] font-semibold text-[var(--admin-muted)]">
                  {tr("{count} CMS pages available", { count: cmsPages.length })}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedCmsSlug}
                  onChange={(e) => setSelectedCmsSlug(e.target.value)}
                  className="h-9 min-w-[220px] flex-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
                >
                  <option value="">{tr("Select a CMS page (Policy, Contact, Custom)...")}</option>
                  {cmsPages
                    .filter((p) => p.type !== "home_page")
                    .map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.title} (/{p.slug})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedCmsSlug}
                  onClick={() => {
                    const found = cmsPages.find((p) => p.slug === selectedCmsSlug);
                    if (found) void addCmsPageLink(found);
                  }}
                  className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold active:scale-[0.97] disabled:opacity-45 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tr("Add CMS Page")}
                </button>
              </div>

              {cmsPages.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {cmsPages
                    .filter((p) => p.type !== "home_page")
                    .slice(0, 8)
                    .map((p) => {
                      const url = `/${p.slug.replace(/^\/+/, "")}`;
                      const added = form.widget_one_links.some((l) => l.url === url);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={added}
                          onClick={() => void addCmsPageLink(p)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                            added
                              ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 cursor-default"
                              : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
                          }`}
                        >
                          {added ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                          <span>{p.title}</span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("Column Heading (EN)")}</label>
                <input
                  type="text"
                  value={form.widget_one_title_en}
                  onChange={(e) => setForm({ ...form, widget_one_title_en: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{tr("Column Heading (AR)")}</label>
                <input
                  type="text"
                  dir="rtl"
                  value={form.widget_one_title_ar}
                  onChange={(e) => setForm({ ...form, widget_one_title_ar: e.target.value })}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {form.widget_one_links.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-6 text-center text-xs text-[var(--admin-muted)]">
                  {tr("No custom links yet — click Add Link to create one.")}
                </div>
              ) : (
                form.widget_one_links.map((link, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3 md:grid-cols-12"
                  >
                    <input
                      type="text"
                      placeholder={tr("Label (EN)")}
                      value={link.label_en}
                      onChange={(e) => updateLink(idx, "label_en", e.target.value)}
                      className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-2 text-xs text-[var(--admin-ink)] md:col-span-4 focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      placeholder="العنوان (AR)"
                      value={link.label_ar}
                      onChange={(e) => updateLink(idx, "label_ar", e.target.value)}
                      className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-2 text-xs text-[var(--admin-ink)] md:col-span-3 focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="/return-policy"
                      value={link.url}
                      onChange={(e) => updateLink(idx, "url", e.target.value)}
                      className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-2 font-mono text-xs text-[var(--admin-ink)] md:col-span-4 focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void removeLink(idx, link.label_en || link.url)}
                      className="flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 py-2 text-rose-600 transition hover:bg-rose-500/20 active:scale-[0.97] md:col-span-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </WebsiteSectionCard>
      )}

      {/* TAB 4: SOCIAL & NEWSLETTER */}
      {activeTab === "social" && (
        <WebsiteSectionCard
          title={tr("Social Profiles & Newsletter")}
          description={tr("Toggle storefront social links and the live email newsletter signup bar.")}
          icon={<Share2 className="h-4 w-4" />}
        >
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <WebsiteToggleRow
                label={tr("Show Social Media Links")}
                description={tr("Display active brand social icons in the footer")}
                checked={form.show_social_links}
                onChange={(v) => setForm({ ...form, show_social_links: v })}
              />
              <WebsiteToggleRow
                label={tr("Show Newsletter Subscription")}
                description={tr("Show interactive email subscription signup band")}
                checked={form.show_newsletter}
                onChange={(v) => setForm({ ...form, show_newsletter: v })}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {[
                { key: "facebook_link" as const, label: tr("Facebook URL") },
                { key: "twitter_link" as const, label: tr("X / Twitter URL") },
                { key: "instagram_link" as const, label: tr("Instagram URL") },
                { key: "youtube_link" as const, label: tr("YouTube URL") },
                { key: "linkedin_link" as const, label: tr("LinkedIn URL") },
              ].map((s) => (
                <div key={s.key}>
                  <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">{s.label}</label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="https://..."
                    value={form[s.key]}
                    onChange={(e) => setForm({ ...form, [s.key]: e.target.value })}
                    className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-sm text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        </WebsiteSectionCard>
      )}
      </AdminTabPanel>

      <WebsiteSaveBar
        saving={saving}
        dirty={isDirty}
        onSave={() => void handleSave(undefined, false)}
        onReset={() => void handleDiscard()}
        label={tr("Save Footer Settings")}
        hint={
          isDirty
            ? tr("You have unsaved footer template or content changes.")
            : tr("Footer settings are saved and synced with the storefront.")
        }
      />

      {/* FOOTER TEMPLATE VIEW MODAL */}
      {viewingTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setViewingTemplate(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/80 px-5 py-3.5">
              <div>
                <h3 className="text-base font-black text-[var(--admin-ink)]">
                  {localizePair(
                    viewingTemplate.name,
                    viewingTemplate.name_ar,
                    (viewingTemplate as unknown as Record<string, unknown>)["name_bd"]
                  )}
                </h3>
                <p className="text-xs text-[var(--admin-muted)]">
                  {localizePair(
                    viewingTemplate.description,
                    viewingTemplate.description_ar,
                    (viewingTemplate as unknown as Record<string, unknown>)["description_bd"]
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewDir("ltr")}
                    className={`rounded-md px-2.5 py-1 cursor-pointer ${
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
                    className={`rounded-md px-2.5 py-1 cursor-pointer ${
                      previewDir === "rtl"
                        ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                        : "text-[var(--admin-muted)]"
                    }`}
                  >
                    {tr("RTL (AR)")}
                  </button>
                </div>
                <Link
                  href={`/?preview_footer=${viewingTemplate.id}`}
                  target="_blank"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {tr("Live Storefront")}
                </Link>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const id = viewingTemplate.id;
                    setViewingTemplate(null);
                    void handleSave(id);
                  }}
                  className="admin-accent-btn inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold active:scale-[0.97] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  {tr("Apply Template")}
                </button>
                <button
                  type="button"
                  onClick={() => setViewingTemplate(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-auto bg-[var(--admin-bg)] p-5">
              <div className="overflow-hidden rounded-2xl border border-[var(--admin-line)] shadow-lg">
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
