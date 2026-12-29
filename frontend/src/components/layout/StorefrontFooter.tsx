"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { tr, localizePair } from "@/lib/i18n";

export type FooterTemplateId =
  | "classic_dark"
  | "modern_newsletter"
  | "compact_minimal"
  | "enterprise_b2b"
  | "napa_pro"
  | "glass";

const PAYMENT_BADGES = ["bKash", "Nagad", "SSLCommerz", "Visa", "Mastercard", "Stripe", "PayPal"];

function NewsletterInlineForm({
  variant = "dark",
  accentColor,
}: {
  variant?: "dark" | "gold" | "light";
  accentColor: string;
}) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post("/newsletter/subscribe", { email: cleaned });
      await notifySuccess(
        tr("Subscribed"),
        res.data?.message || tr("You are subscribed to storefront updates and flash drop alerts.")
      );
      setEmail("");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (variant === "gold") {
    return (
      <form onSubmit={handleSubscribe} className="flex w-full max-w-md items-center gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={tr("Enter your email address")}
          className="h-11 flex-1 rounded-xl border border-[#0B1B7A]/20 bg-white px-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#0B1B7A] focus:outline-none"
        />
        <button
          type="submit"
          disabled={submitting}
          style={{ backgroundColor: "#0B1B7A", color: "#FFFFFF" }}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold transition hover:brightness-110 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
          <span>{tr("Subscribe")}</span>
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubscribe} className="flex w-full max-w-md items-center gap-2">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={tr("Enter your email for drops & offers")}
        className={`h-11 flex-1 rounded-xl border px-4 text-xs font-medium focus:outline-none ${
          variant === "light"
            ? "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-slate-900"
            : "border-white/15 bg-white/10 text-white placeholder:text-white/55 focus:border-white/40"
        }`}
      />
      <button
        type="submit"
        disabled={submitting}
        style={{ backgroundColor: accentColor }}
        className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
      >
        {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
        <span>{tr("Subscribe")}</span>
      </button>
    </form>
  );
}

export function StorefrontFooter() {
  const { bootstrap, isArabic, t } = useApp();
  const [previewTemplate, setPreviewTemplate] = useState<FooterTemplateId | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("preview_footer") as FooterTemplateId | null;
    if (
      param === "classic_dark" ||
      param === "modern_newsletter" ||
      param === "compact_minimal" ||
      param === "enterprise_b2b" ||
      param === "napa_pro" ||
      param === "glass"
    ) {
      setPreviewTemplate(param);
    }
  }, []);

  const categories = (bootstrap?.mega_categories || []).slice(0, 6);
  const footerCfg = bootstrap?.website?.footer;
  const siteName = bootstrap?.site?.name || "ecomerceNext";
  const template: FooterTemplateId = previewTemplate || footerCfg?.footer_template || "classic_dark";

  const bgColor = footerCfg?.footer_bg_color || "#0F172A";
  const textColor = footerCfg?.footer_text_color || "#CBD5E1";
  const headingColor = footerCfg?.footer_heading_color || "#FFFFFF";
  const accentColor = footerCfg?.footer_accent_color || "#0B1B7A";

  const phone = bootstrap?.site.contact_phone || "+880 1700-000000";
  const email = bootstrap?.site.contact_email || "support@ecomercenext.com";
  const address =
    bootstrap?.localized_site?.contact_address ||
    bootstrap?.site.contact_address ||
    tr("House 42, Road 11, Banani, Dhaka 1213, Bangladesh");
  const aboutText = localizePair(
    footerCfg?.about_en ||
      `${siteName} is a modern multi-vendor online marketplace connecting shoppers with verified electronics, fashion, home & living, beauty, and lifestyle brands.`,
    footerCfg?.about_ar ||
      `منصة ${siteName} متجر إلكتروني حديث متعدد البائعين يجمع أبرز العلامات التجارية في الإلكترونيات والأزياء والمنزل والجمال مع توصيل سريع ودفع آمن.`,
    (footerCfg as unknown as Record<string, unknown> | undefined)?.["about_bd"]
  );
  const crNumber = (footerCfg?.cr_number || "").trim();
  const vatNumber = (footerCfg?.vat_number || "").trim();
  const copyrightText =
    footerCfg?.copyright_text ||
    tr("© {year} {siteName}. All rights reserved.", {
      year: new Date().getFullYear(),
      siteName,
    });

  const fallbackLogoWhite = bootstrap?.site.logo_white || "/images/ecomercenext-logo-white.png";
  const fallbackLogoDark = bootstrap?.site.logo || "/images/ecomercenext-logo.png";
  const logoSrc = footerCfg?.footer_logo || fallbackLogoWhite;

  const customQuickLinks = Array.isArray(footerCfg?.widget_one_links) && footerCfg.widget_one_links.length > 0
    ? footerCfg.widget_one_links
    : [
        { label_en: "Flash Deals", label_ar: "العروض السريعة", url: "/flash-deals" },
        { label_en: "Wholesale Products", label_ar: "منتجات الجملة", url: "/wholesale" },
        { label_en: "Bundle Deals", label_ar: "عروض الباقات", url: "/bundles" },
        { label_en: "All Brands", label_ar: "جميع الماركات", url: "/brands" },
        { label_en: "Track Your Order", label_ar: "تتبع طلبك", url: "/track-your-order" },
        { label_en: "Become a Seller", label_ar: "انضم كبائع", url: "/seller/register" },
        { label_en: "Contact Us", label_ar: "تواصل معنا", url: "/contact-us" },
      ];

  const policyLinks = [
    { href: "/return-policy", label: t("Return Policy", "سياسة الإرجاع") },
    { href: "/support-policy", label: t("Support Policy", "سياسة الدعم") },
    { href: "/privacy-policy", label: t("Privacy Policy", "سياسة الخصوصية") },
    { href: "/terms", label: t("Terms & Conditions", "الشروط والأحكام") },
    { href: "/seller-policy", label: t("Seller Policy", "سياسة البائع") },
  ];

  const footerStyle: React.CSSProperties = {
    backgroundColor: bgColor,
    color: textColor,
    ["--sg-red" as string]: accentColor,
  };

  /* TEMPLATE 6: LIQUID GLASS STUDIO (Frosted translucent glass + centered mobile alignment) */
  if (template === "glass") {
    return (
      <footer
        data-footer-template="glass"
        className="relative mt-16 overflow-hidden border-t border-white/25 pt-14 pb-8"
        style={{
          background: `radial-gradient(circle at 12% 18%, color-mix(in srgb, ${accentColor} 32%, transparent), transparent 46%), radial-gradient(circle at 88% 82%, rgba(56, 189, 248, 0.24), transparent 44%), linear-gradient(160deg, color-mix(in srgb, ${bgColor} 92%, #0f172a) 0%, #0f172a 100%)`,
          color: textColor,
          ["--sg-red" as string]: accentColor,
        }}
      >
        <div className="sg-container relative z-10">
          {footerCfg?.show_newsletter !== false && (
            <div className="mb-10 flex flex-col items-center justify-between gap-5 rounded-3xl border border-white/20 bg-white/[0.08] p-6 text-center shadow-[0_18px_50px_rgba(15,23,42,0.28)] backdrop-blur-2xl md:flex-row md:text-start">
              <div className="space-y-1">
                <span
                  style={{ color: accentColor }}
                  className="inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider md:justify-start"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {tr("Liquid Glass Dispatch")}
                </span>
                <h3 className="text-lg font-black tracking-tight" style={{ color: headingColor }}>
                  {tr("Get early access to curated launches and exclusive store offers")}
                </h3>
              </div>
              <div className="flex w-full justify-center md:w-auto md:justify-end">
                <NewsletterInlineForm variant="dark" accentColor={accentColor} />
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-white/20 bg-white/[0.07] p-6 shadow-[0_20px_60px_rgba(15,23,42,0.3)] backdrop-blur-2xl sm:p-8">
            <div className="grid gap-10 border-b border-white/15 pb-10 text-center md:grid-cols-2 md:text-start lg:grid-cols-12">
              <div className="flex flex-col items-center space-y-4 md:items-start lg:col-span-4">
                <Link href="/" className="inline-flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={logoSrc}
                    alt={siteName}
                    onError={(e) => {
                      if (e.currentTarget.src !== fallbackLogoWhite) e.currentTarget.src = fallbackLogoWhite;
                    }}
                    className="h-10 w-auto max-w-[180px] object-contain"
                  />
                </Link>
                <p className="max-w-sm text-xs leading-relaxed opacity-85">{aboutText}</p>
                {(crNumber || vatNumber) && (
                  <div className="flex flex-wrap justify-center gap-2 text-[11px] font-semibold opacity-85 md:justify-start">
                    {crNumber && (
                      <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1">
                        {tr("Reg:")} {crNumber}
                      </span>
                    )}
                    {vatNumber && (
                      <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1">
                        {tr("VAT:")} {vatNumber}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center md:items-start lg:col-span-2">
                <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
                  {t("Shop Departments", "الأقسام")}
                </h3>
                <ul className="space-y-2.5 text-xs">
                  {categories.map((cat) => (
                    <li key={cat.id}>
                      <Link href={`/category/${cat.slug}`} className="opacity-85 transition hover:opacity-100 hover:underline">
                        {cat.name}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href="/categories" style={{ color: accentColor }} className="font-bold hover:underline">
                      {t("View All Categories", "عرض جميع الأقسام")}
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="flex flex-col items-center md:items-start lg:col-span-3">
                <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
                  {isArabic
                    ? footerCfg?.widget_one_title_ar || "روابط وسياسات"
                    : footerCfg?.widget_one_title_en || tr("Quick Links & Pages")}
                </h3>
                <ul className="space-y-2.5 text-xs">
                  {customQuickLinks.map((item, idx) => (
                    <li key={idx}>
                      <Link href={item.url} className="opacity-85 transition hover:opacity-100 hover:underline">
                        {isArabic && item.label_ar ? item.label_ar : item.label_en}
                      </Link>
                    </li>
                  ))}
                  {policyLinks.slice(0, 4).map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} className="opacity-85 transition hover:opacity-100 hover:underline">
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-white/[0.06] p-5 md:items-start lg:col-span-3">
                <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
                  {tr("Contact & Support")}
                </h3>
                <ul className="space-y-3 text-xs">
                  <li className="flex items-start justify-center gap-2.5 opacity-90 md:justify-start">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accentColor }} />
                    <span>{address}</span>
                  </li>
                  <li className="flex items-center justify-center gap-2.5 opacity-90 md:justify-start">
                    <Phone className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                    <a href={`tel:${phone.replace(/\s+/g, "")}`} dir="ltr" className="hover:underline">
                      {phone}
                    </a>
                  </li>
                  <li className="flex items-center justify-center gap-2.5 opacity-90 md:justify-start">
                    <Mail className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                    <a href={`mailto:${email}`} dir="ltr" className="hover:underline">
                      {email}
                    </a>
                  </li>
                  <li className="flex items-center justify-center gap-2.5 opacity-90 md:justify-start">
                    <Clock className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                    <span>{tr("Sat – Thu: 9:00 AM – 8:00 PM")}</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-6 flex flex-col items-center justify-between gap-4 text-center text-xs opacity-85 md:flex-row md:text-start">
              <p>{copyrightText}</p>
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                {PAYMENT_BADGES.map((badge) => (
                  <span key={badge} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 backdrop-blur-xs">
                    {badge}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </footer>
    );
  }

  /* TEMPLATE 5: ROYAL NAVY & GOLD LIGHT */
  if (template === "napa_pro") {
    return (
      <footer
        data-footer-template="napa_pro"
        className="mt-16 border-t border-slate-200 bg-white text-slate-700"
      >
        {footerCfg?.show_newsletter !== false && (
          <div style={{ backgroundColor: "#F6BE13", color: "#081259" }} className="py-7">
            <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-4 px-4 text-center md:flex-row md:items-center md:text-start">
              <div>
                <p className="text-sm font-black tracking-tight">
                  {t("Join the Marketplace Dispatch", "اشترك للحصول على العروض الحصرية")}
                </p>
                <p className="mt-0.5 text-xs font-semibold opacity-80">
                  {t(
                    "Get early access to seasonal launches, flash drops, and verified seller collections.",
                    "احصل على أحدث المنتجات والعروض الموسمية من البائعين الموثوقين."
                  )}
                </p>
              </div>
              <NewsletterInlineForm variant="gold" accentColor="#0B1B7A" />
            </div>
          </div>
        )}

        <div className="mx-auto max-w-[1320px] px-4 py-12">
          <div className="grid gap-8 text-center sm:grid-cols-2 md:text-start lg:grid-cols-12">
            <div className="flex flex-col items-center space-y-3.5 md:items-start lg:col-span-4">
              <Link href="/" className="inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={footerCfg?.footer_logo || fallbackLogoDark}
                  alt={siteName}
                  onError={(e) => {
                    if (e.currentTarget.src !== fallbackLogoDark) e.currentTarget.src = fallbackLogoDark;
                  }}
                  className="h-10 max-w-[180px] object-contain"
                />
              </Link>
              <p className="max-w-sm text-xs leading-relaxed text-slate-600">{aboutText}</p>
              <div className="space-y-1.5 pt-1 text-xs font-semibold text-slate-700">
                <p className="flex items-center justify-center gap-2 md:justify-start">
                  <Phone className="h-3.5 w-3.5 text-[#0B1B7A]" />
                  <a href={`tel:${phone.replace(/\s+/g, "")}`} dir="ltr" className="hover:underline">
                    {phone}
                  </a>
                </p>
                <p className="flex items-center justify-center gap-2 md:justify-start">
                  <Mail className="h-3.5 w-3.5 text-[#0B1B7A]" />
                  <a href={`mailto:${email}`} dir="ltr" className="hover:underline">
                    {email}
                  </a>
                </p>
                <p className="flex items-start justify-center gap-2 md:justify-start">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B1B7A]" />
                  <span>{address}</span>
                </p>
              </div>
            </div>

            <div className="lg:col-span-3">
              <h3 className="mb-3.5 text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
                {t("Shop Departments", "الأقسام الشائعة")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                {categories.map((cat) => (
                  <li key={cat.id}>
                    <Link href={`/category/${cat.slug}`} className="transition hover:text-[#0B1B7A] hover:underline">
                      {cat.name}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/categories" className="font-bold text-[#0B1B7A] hover:underline">
                    {t("View All Categories", "عرض جميع الأقسام")}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="mb-3.5 text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
                {isArabic
                  ? footerCfg?.widget_one_title_ar || "روابط سريعة"
                  : footerCfg?.widget_one_title_en || tr("Quick Links")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                {customQuickLinks.slice(0, 6).map((item, idx) => (
                  <li key={idx}>
                    <Link href={item.url} className="transition hover:text-[#0B1B7A] hover:underline">
                      {isArabic && item.label_ar ? item.label_ar : item.label_en}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-3">
              <h3 className="mb-3.5 text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
                {t("Policies & Legal", "السياسات والقانونية")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                {policyLinks.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="transition hover:text-[#0B1B7A] hover:underline">
                      {item.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/seller-legal-notice" className="transition hover:text-[#0B1B7A] hover:underline">
                    {t("Seller Legal Notice", "إشعار قانوني للبائع")}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 bg-[#F6F7FB] py-4">
          <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-3 px-4 text-center text-xs text-slate-500 md:flex-row md:text-start">
            <p>{copyrightText}</p>
            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold text-[#0B1B7A]">
              {PAYMENT_BADGES.map((m) => (
                <span key={m} className="rounded-md border border-slate-200 bg-white px-2 py-0.5">
                  {m}
                </span>
              ))}
            </div>
          </div>
        </div>
      </footer>
    );
  }

  /* TEMPLATE 3: COMPACT MINIMAL */
  if (template === "compact_minimal") {
    return (
      <footer
        data-footer-template="compact_minimal"
        style={footerStyle}
        className="border-t border-white/10 py-10"
      >
        <div className="sg-container space-y-6 text-center md:text-start">
          <div className="flex flex-col items-center justify-between gap-6 border-b border-current/15 pb-6 md:flex-row">
            <div className="flex flex-col items-center gap-3 md:flex-row md:gap-4">
              <Link href="/" className="inline-block shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoSrc}
                  alt={siteName}
                  onError={(e) => {
                    if (e.currentTarget.src !== fallbackLogoWhite) e.currentTarget.src = fallbackLogoWhite;
                  }}
                  className="h-10 w-auto max-w-[180px] object-contain"
                />
              </Link>
              {(crNumber || vatNumber) && (
                <div className="hidden items-center gap-2 text-[11px] font-semibold opacity-80 sm:flex">
                  {crNumber && <span className="rounded border border-current/20 px-2 py-0.5">{tr("Reg:")} {crNumber}</span>}
                  {vatNumber && <span className="rounded border border-current/20 px-2 py-0.5">{tr("VAT:")} {vatNumber}</span>}
                </div>
              )}
            </div>

            <nav className="flex flex-wrap items-center justify-center gap-5 text-xs font-bold">
              <Link href="/categories" className="opacity-85 transition hover:opacity-100">
                {t("Categories", "الأقسام")}
              </Link>
              <Link href="/return-policy" className="opacity-85 transition hover:opacity-100">
                {t("Returns", "الإرجاع")}
              </Link>
              <Link href="/privacy-policy" className="opacity-85 transition hover:opacity-100">
                {t("Privacy", "الخصوصية")}
              </Link>
              <Link href="/terms" className="opacity-85 transition hover:opacity-100">
                {t("Terms", "الشروط")}
              </Link>
              <Link href="/contact-us" className="opacity-85 transition hover:opacity-100">
                {t("Contact Us", "اتصل بنا")}
              </Link>
            </nav>

            <a
              href={`tel:${phone.replace(/\s+/g, "")}`}
              dir="ltr"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold"
              style={{ color: headingColor }}
            >
              <Phone className="h-3.5 w-3.5" style={{ color: accentColor }} />
              {phone}
            </a>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 text-center text-xs opacity-80 md:flex-row md:text-start">
            <p>{copyrightText}</p>
            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold">
              {PAYMENT_BADGES.map((m) => (
                <span key={m} className="rounded border border-current/15 px-2 py-0.5">
                  {m}
                </span>
              ))}
            </div>
          </div>
        </div>
      </footer>
    );
  }

  /* TEMPLATES 1, 2, 4: CLASSIC DARK / MODERN NEWSLETTER / ENTERPRISE WHOLESALE HUB */
  return (
    <footer
      data-footer-template={template}
      style={footerStyle}
      className="border-t border-white/10 pt-14 pb-8"
    >
      <div className="sg-container">
        {/* Newsletter Banner Band */}
        {(template === "modern_newsletter" || footerCfg?.show_newsletter !== false) && (
          <div className="mb-12 flex flex-col items-center justify-between gap-5 rounded-2xl border border-current/15 bg-white/[0.04] p-6 text-center backdrop-blur-xs md:flex-row md:items-center md:text-start">
            <div className="space-y-1">
              <span
                style={{ color: accentColor }}
                className="inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider md:justify-start"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {tr("Newsletter & Exclusive Drops")}
              </span>
              <h3 className="text-lg font-black tracking-tight" style={{ color: headingColor }}>
                {tr("Stay ahead on flash sales, curated arrivals, and verified store offers")}
              </h3>
            </div>
            <div className="flex w-full justify-center md:w-auto md:justify-end">
              <NewsletterInlineForm variant="dark" accentColor={accentColor} />
            </div>
          </div>
        )}

        <div className="grid gap-10 border-b border-current/15 pb-12 text-center md:grid-cols-2 md:text-start lg:grid-cols-12">
          {/* Col 1: Brand Identity */}
          <div className="flex flex-col items-center space-y-4 md:items-start lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoSrc}
                alt={siteName}
                onError={(e) => {
                  if (e.currentTarget.src !== fallbackLogoWhite) e.currentTarget.src = fallbackLogoWhite;
                }}
                className="h-10 w-auto max-w-[180px] object-contain"
              />
            </Link>
            <p className="max-w-sm text-xs leading-relaxed opacity-80">{aboutText}</p>
            {(crNumber || vatNumber) && (
              <div className="flex flex-wrap justify-center gap-2 text-[11px] font-semibold opacity-80 md:justify-start">
                {crNumber && (
                  <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1">
                    {tr("Reg:")} {crNumber}
                  </span>
                )}
                {vatNumber && (
                  <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1">
                    {tr("VAT:")} {vatNumber}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Col 2: Departments */}
          <div className="lg:col-span-2">
            <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
              {t("Shop Departments", "الأقسام")}
            </h3>
            <ul className="space-y-2.5 text-xs">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link href={`/category/${cat.slug}`} className="opacity-85 transition hover:opacity-100 hover:underline">
                    {cat.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/categories" style={{ color: accentColor }} className="font-bold hover:underline">
                  {t("View All Categories", "عرض جميع الأقسام")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Quick Links & Policies */}
          <div className="lg:col-span-3">
            <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
              {isArabic
                ? footerCfg?.widget_one_title_ar || "روابط وسياسات"
                : footerCfg?.widget_one_title_en || tr("Customer Care & Policies")}
            </h3>
            <ul className="space-y-2.5 text-xs">
              {customQuickLinks.slice(0, 3).map((item, idx) => (
                <li key={idx}>
                  <Link href={item.url} className="opacity-85 transition hover:opacity-100 hover:underline">
                    {isArabic && item.label_ar ? item.label_ar : item.label_en}
                  </Link>
                </li>
              ))}
              {policyLinks.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="opacity-85 transition hover:opacity-100 hover:underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: Contact & Support */}
          <div
            className={`lg:col-span-3 ${
              template === "enterprise_b2b"
                ? "rounded-2xl border border-current/20 bg-white/[0.04] p-5"
                : ""
            }`}
          >
            {template === "enterprise_b2b" && (
              <span
                style={{ backgroundColor: accentColor }}
                className="mb-3 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
              >
                <ShieldCheck className="h-3 w-3" />
                {tr("Customer & Wholesale Desk")}
              </span>
            )}
            <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
              {tr("Contact & Support")}
            </h3>
            <ul className="space-y-3 text-xs">
              <li className="flex items-start justify-center gap-2.5 opacity-85 md:justify-start">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <span>{address}</span>
              </li>
              <li className="flex items-center justify-center gap-2.5 opacity-85 md:justify-start">
                <Phone className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <a href={`tel:${phone.replace(/\s+/g, "")}`} dir="ltr" className="hover:underline">
                  {phone}
                </a>
              </li>
              <li className="flex items-center justify-center gap-2.5 opacity-85 md:justify-start">
                <Mail className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <a href={`mailto:${email}`} dir="ltr" className="hover:underline">
                  {email}
                </a>
              </li>
              <li className="flex items-center justify-center gap-2.5 opacity-85 md:justify-start">
                <Clock className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <span>{tr("Sat – Thu: 9:00 AM – 8:00 PM")}</span>
              </li>
            </ul>
            <div className="mt-5 flex flex-wrap justify-center gap-3 text-xs opacity-80 md:justify-start">
              <Link href="/seller-terms-and-conditions" className="transition hover:opacity-100 hover:underline">
                {t("Seller Terms", "شروط البائع")}
              </Link>
              <Link href="/seller-withdrawal-policy" className="transition hover:opacity-100 hover:underline">
                {t("Withdrawal Policy", "سياسة الانسحاب")}
              </Link>
              <Link href="/contact-us" className="transition hover:opacity-100 hover:underline">
                {t("Contact Us", "اتصل بنا")}
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Copyright + Payment Badges */}
        <div className="mt-6 flex flex-col items-center justify-between gap-4 text-center text-xs opacity-80 sm:flex-row md:text-start">
          <p>{copyrightText}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
            {PAYMENT_BADGES.map((badge) => (
              <span key={badge} className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1">
                {badge}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
