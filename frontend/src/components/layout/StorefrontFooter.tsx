"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { useApp } from "@/providers/AppProviders";

export type FooterTemplateId =
  | "classic_dark"
  | "modern_newsletter"
  | "compact_minimal"
  | "enterprise_b2b"
  | "napa_pro";

export function StorefrontFooter() {
  const { bootstrap, isArabic, t, isFeatureEnabled } = useApp();
  const [previewTemplate, setPreviewTemplate] = useState<FooterTemplateId | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("preview_footer") as FooterTemplateId | null;
    if (
      param === "classic_dark" ||
      param === "modern_newsletter" ||
      param === "compact_minimal" ||
      param === "enterprise_b2b" ||
      param === "napa_pro"
    ) {
      setPreviewTemplate(param);
    }
  }, []);

  const categories = (bootstrap?.mega_categories || []).slice(0, 6);
  const footerCfg = bootstrap?.website?.footer;
  const template: FooterTemplateId = previewTemplate || footerCfg?.footer_template || "classic_dark";

  const bgColor = footerCfg?.footer_bg_color || "#111111";
  const textColor = footerCfg?.footer_text_color || "#CBD5E1";
  const headingColor = footerCfg?.footer_heading_color || "#FFFFFF";
  const accentColor = footerCfg?.footer_accent_color || "#E31824";

  const phone = bootstrap?.site.contact_phone || "+880 1700-000000";
  const email = bootstrap?.site.contact_email || "support@markethub.com";
  const address =
    bootstrap?.site.contact_address ||
    (isArabic
      ? "المنطقة الصناعية بالسلي، الرياض، المملكة العربية السعودية"
      : "House 42, Road 11, Banani, Dhaka 1213, Bangladesh");
  const aboutText = isArabic
    ? footerCfg?.about_ar ||
      "منصة سبيرجيت لتجارة قطع غيار السيارات بالجملة والأعمال في المملكة العربية السعودية. قطع غيار أصلية وبديلة معتمدة، أسعار جملة متدرجة، وشحن سريع لكافة المناطق."
    : footerCfg?.about_en ||
      "MarketHub is a modern multi-vendor online marketplace serving Bangladesh and global shoppers with authentic electronics, fashion, home & living, beauty, and lifestyle brands.";
  const crNumber = footerCfg?.cr_number || "1010849201";
  const vatNumber = footerCfg?.vat_number || "310482910400003";
  const copyrightText =
    footerCfg?.copyright_text ||
    (isArabic
      ? `© ${new Date().getFullYear()} سبيرجيت لقطع غيار السيارات. جميع الحقوق محفوظة.`
      : `© ${new Date().getFullYear()} MarketHub. All rights reserved.`);

  const fallbackLogo =
    bootstrap?.site.logo_white ||
    "http://localhost/sparegate/public/assets/img/sparegate-logo-white.png";
  const logoSrc = footerCfg?.footer_logo || fallbackLogo;

  const footerStyle: React.CSSProperties = {
    backgroundColor: bgColor,
    color: textColor,
    ["--sg-red" as string]: accentColor,
  };

  /* TEMPLATE 3: COMPACT MINIMAL */
  if (template === "napa_pro") {
    return (
      <footer className="mt-16 border-t border-slate-200 bg-white text-slate-700">
        {/* Signature NAPA Gold Newsletter Bar */}
        {footerCfg?.show_newsletter !== false && (
          <div style={{ backgroundColor: "#F6BE13", color: "#081259" }} className="py-6">
            <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-4 px-4 md:flex-row">
              <div>
                <p className="text-sm font-black uppercase tracking-wider">
                  {t("SIGN UP NOW TO RECEIVE EXCLUSIVE OFFERS & DISCOUNTS", "اشترك الآن للحصول على عروض وخصومات حصرية")}
                </p>
                <p className="text-xs font-medium opacity-80">
                  {t("Weekly OEM deals, fleet discounts, and restock alerts.", "عروض أسبوعية وخصومات للورش والأساطيل.")}
                </p>
              </div>
              <Link
                href="/register"
                style={{ backgroundColor: "#0B1B7A", color: "#FFFFFF" }}
                className="inline-flex shrink-0 items-center gap-2 rounded-md px-5 py-2.5 text-xs font-black uppercase tracking-wider transition hover:brightness-110"
              >
                {t("SIGN UP NOW", "اشترك الآن")}
              </Link>
            </div>
          </div>
        )}

        {/* Crisp White 5-Column Directory */}
        <div className="mx-auto max-w-[1320px] px-4 py-12">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-3 lg:col-span-2">
              <Link href="/" className="inline-block">
                <img
                  src={footerCfg?.footer_logo || "/images/sparegate-logo.png"}
                  alt={bootstrap?.site.name || "SpareGate"}
                  className="h-9 max-w-[170px] object-contain"
                />
              </Link>
              <p className="max-w-sm text-xs leading-relaxed text-slate-600">{aboutText}</p>
              <div className="space-y-1.5 pt-1 text-xs font-semibold text-slate-700">
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#0B1B7A]" />
                  <span dir="ltr">{phone}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[#0B1B7A]" />
                  <span>{email}</span>
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-3.5 text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
                {t("POPULAR CATEGORIES", "الأقسام الشائعة")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                {categories.map((cat) => (
                  <li key={cat.id}>
                    <Link href={`/category/${cat.slug}`} className="hover:text-[#0B1B7A] hover:underline">
                      {cat.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-3.5 text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
                {t("B2B & QUICK LINKS", "روابط الأعمال")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                <li><Link href="/quick-order" className="hover:text-[#0B1B7A] hover:underline">{t("Quick Order by SKU", "طلب سريع بالـ SKU")}</Link></li>
                <li><Link href="/rfq" className="hover:text-[#0B1B7A] hover:underline">{t("Request Quote (RFQ)", "طلب تسعير")}</Link></li>
                <li><Link href="/track-your-order" className="hover:text-[#0B1B7A] hover:underline">{t("Track Your Order", "تتبع طلبك")}</Link></li>
                <li><Link href="/contact" className="hover:text-[#0B1B7A] hover:underline">{t("Contact Us", "تواصل معنا")}</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3.5 text-xs font-black uppercase tracking-wider text-[#0B1B7A]">
                {t("POLICIES & LEGAL", "السياسات والقانونية")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                <li><Link href="/page/terms" className="hover:text-[#0B1B7A] hover:underline">{t("Terms & Conditions", "الشروط والأحكام")}</Link></li>
                <li><Link href="/page/privacy-policy" className="hover:text-[#0B1B7A] hover:underline">{t("Privacy Policy", "سياسة الخصوصية")}</Link></li>
                <li><Link href="/page/return-policy" className="hover:text-[#0B1B7A] hover:underline">{t("Return & Warranty", "الاسترجاع والضمان")}</Link></li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Payment Strip */}
        <div className="border-t border-slate-200 bg-[#F6F7FB] py-4">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 text-xs text-slate-500">
            <p>{copyrightText}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#0B1B7A]">
              {["bKash", "Nagad", "SSLCommerz", "VISA", "Mastercard", "PayPal"].map((m) => (
                <span key={m} className="rounded border border-slate-200 bg-white px-2 py-0.5">
                  {m}
                </span>
              ))}
            </div>
          </div>
        </div>
      </footer>
    );
  }

  if (template === "compact_minimal") {
    return (
      <footer
        data-footer-template={template}
        style={footerStyle}
        className="border-t border-white/10 py-10"
      >
        <div className="sg-container space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-6 pb-6 border-b border-current/15">
            <div className="flex items-center gap-4">
              <Link href="/" className="inline-block shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoSrc}
                  alt={bootstrap?.site.name || "Sparegate Auto Parts"}
                  onError={(e) => {
                    if (e.currentTarget.src !== fallbackLogo) e.currentTarget.src = fallbackLogo;
                  }}
                  className="h-10 w-auto object-contain"
                />
              </Link>
              <div className="hidden sm:flex items-center gap-2 text-[11px] font-semibold opacity-80">
                <span className="rounded border border-current/20 px-2 py-0.5">CR: {crNumber}</span>
                <span className="rounded border border-current/20 px-2 py-0.5">VAT: {vatNumber}</span>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-5 text-xs font-bold">
              <Link href="/categories" className="hover:opacity-100 opacity-85 transition">
                {t("All Categories", "جميع الأقسام")}
              </Link>
              <Link href="/rfq" className="hover:opacity-100 opacity-85 transition">
                {t("Request Quote (RFQ)", "طلب تسعير")}
              </Link>
              <Link href="/track-your-order" className="hover:opacity-100 opacity-85 transition">
                {t("Track Order", "تتبع الطلب")}
              </Link>
              <Link href="/contact" className="hover:opacity-100 opacity-85 transition">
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

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs opacity-75">
            <p>{copyrightText}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {["bKash", "Nagad", "SSLCommerz", "VISA", "Mastercard", "PayPal"].map((m) => (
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

  return (
    <footer
      data-footer-template={template}
      style={footerStyle}
      className="pt-14 pb-8 border-t border-white/10"
    >
      <div className="sg-container">
        {/* TEMPLATE 2: MODERN NEWSLETTER SPOTLIGHT TOP STRIP */}
        {template === "modern_newsletter" && (
          <div className="mb-12 flex flex-col items-start justify-between gap-5 rounded-2xl border border-current/15 bg-white/5 p-6 md:flex-row md:items-center">
            <div className="space-y-1">
              <span
                style={{ color: accentColor }}
                className="text-[11px] font-extrabold uppercase tracking-wider"
              >
                {isArabic ? "عروض الجملة والقطع الأصلية" : "WHOLESALE & OEM ALERTS"}
              </span>
              <h3 className="text-lg font-black" style={{ color: headingColor }}>
                {isArabic
                  ? "اشترك للحصول على أحدث عروض قطع الغيار للورش والشركات"
                  : "Get Weekly OEM Stock & Wholesale Pricing Updates"}
              </h3>
            </div>
            <div className="flex w-full max-w-md items-center gap-2">
              <Link
                href="/business/register"
                style={{ backgroundColor: accentColor }}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold text-white shadow-sm hover:opacity-95"
              >
                <span>{isArabic ? "سجّل حساب أعمال B2B" : "Register B2B Account"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/rfq"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-current/25 px-4 text-xs font-bold hover:bg-white/10"
                style={{ color: headingColor }}
              >
                {isArabic ? "طلب تسعير" : "Request RFQ"}
              </Link>
            </div>
          </div>
        )}

        <div className="grid gap-10 pb-12 border-b border-current/15 md:grid-cols-2 lg:grid-cols-4">
          {/* Col 1: Brand + KSA CR/VAT */}
          <div className="space-y-4">
            <Link href="/" className="inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoSrc}
                alt={bootstrap?.site.name || "Sparegate Auto Parts"}
                onError={(e) => {
                  if (e.currentTarget.src !== fallbackLogo) {
                    e.currentTarget.src = fallbackLogo;
                  }
                }}
                className="h-12 w-auto object-contain"
              />
            </Link>
            <p className="text-xs leading-relaxed opacity-80">{aboutText}</p>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1 text-[11px] font-semibold">
                {isArabic ? "س.ت:" : "CR:"} <span dir="ltr">{crNumber}</span>
              </span>
              <span className="rounded-md border border-current/20 bg-white/5 px-2.5 py-1 text-[11px] font-semibold">
                {isArabic ? "الرقم الضريبي:" : "VAT:"} <span dir="ltr">{vatNumber}</span>
              </span>
            </div>
          </div>

          {/* Col 2: Categories */}
          <div>
            <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
              {t("All Categories", "أقسام قطع الغيار")}
            </h3>
            <ul className="space-y-2.5 text-xs">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link href={`/category/${cat.slug}`} className="opacity-85 hover:opacity-100 transition">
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

          {/* Col 3: B2B Solutions & Policies */}
          <div>
            <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
              {isArabic ? "حلول الأعمال B2B" : "B2B Solutions"}
            </h3>
            <ul className="space-y-2.5 text-xs">
              {isFeatureEnabled("business_buyer_registration") && (
                <li>
                  <Link href="/business/register" className="opacity-85 hover:opacity-100 transition">
                    {t("B2B Registration", "تسجيل حساب أعمال")}
                  </Link>
                </li>
              )}
              {isFeatureEnabled("bulk_ordering") && (
                <li>
                  <Link href="/quick-order" className="opacity-85 hover:opacity-100 transition">
                    {t("Quick Order by SKU", "طلب سريع برقم القطعة")}
                  </Link>
                </li>
              )}
              {isFeatureEnabled("rfq") && (
                <li>
                  <Link href="/rfq" className="opacity-85 hover:opacity-100 transition">
                    {t("Request Quote (RFQ)", "طلب عرض سعر")}
                  </Link>
                </li>
              )}
              {isFeatureEnabled("wholesale_marketplace") && (
                <li>
                  <Link href="/flash-deals" className="opacity-85 hover:opacity-100 transition">
                    {t("Wholesale Deals", "عروض الجملة")}
                  </Link>
                </li>
              )}
              <li>
                <Link href="/track-your-order" className="opacity-85 hover:opacity-100 transition">
                  {t("Track Order", "تتبع الطلب")}
                </Link>
              </li>
              <li>
                <Link href="/return-policy" className="opacity-85 hover:opacity-100 transition">
                  {t("Return Policy", "سياسة الاسترجاع")}
                </Link>
              </li>
              <li>
                <Link href="/terms" className="opacity-85 hover:opacity-100 transition">
                  {t("Terms & Conditions", "الشروط والأحكام")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Contact / Enterprise B2B Card */}
          <div
            className={
              template === "enterprise_b2b"
                ? "rounded-2xl border border-current/20 bg-white/5 p-5"
                : ""
            }
          >
            {template === "enterprise_b2b" && (
              <span
                style={{ backgroundColor: accentColor }}
                className="mb-3 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
              >
                <ShieldCheck className="h-3 w-3" />
                {isArabic ? "دعم الورش والأساطيل" : "B2B FLEET DESK"}
              </span>
            )}
            <h3 className="mb-4 text-sm font-extrabold" style={{ color: headingColor }}>
              {isArabic ? "تواصل مع مكتب الجملة" : "KSA Wholesale Desk"}
            </h3>
            <ul className="space-y-3 text-xs">
              <li className="flex items-start gap-2.5 opacity-85">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <span>{address}</span>
              </li>
              <li className="flex items-center gap-2.5 opacity-85">
                <Phone className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <a href={`tel:${phone.replace(/\s+/g, "")}`} dir="ltr" className="hover:underline">
                  {phone}
                </a>
              </li>
              <li className="flex items-center gap-2.5 opacity-85">
                <Mail className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <a href={`mailto:${email}`} dir="ltr" className="hover:underline">
                  {email}
                </a>
              </li>
              <li className="flex items-center gap-2.5 opacity-85">
                <Clock className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                <span>
                  {isArabic
                    ? "السبت – الخميس: 8:00 ص – 8:00 م (توقيت السعودية)"
                    : "Sat – Thu: 8:00 AM – 8:00 PM (AST)"}
                </span>
              </li>
            </ul>
            <div className="mt-5 flex flex-wrap gap-3 text-xs opacity-75">
              <Link href="/about-us" className="hover:opacity-100">
                {t("About Us", "من نحن")}
              </Link>
              <Link href="/faq" className="hover:opacity-100">
                {t("FAQ", "الأسئلة الشائعة")}
              </Link>
              <Link href="/contact" className="hover:opacity-100">
                {t("Contact", "اتصل بنا")}
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Copyright + Payment Methods */}
        <div className="mt-6 flex flex-col items-center justify-between gap-4 text-xs opacity-75 sm:flex-row">
          <p>{copyrightText}</p>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="rounded border border-current/20 bg-white/5 px-2.5 py-1">mada مدى</span>
            <span className="rounded border border-current/20 bg-white/5 px-2.5 py-1">Apple Pay</span>
            <span className="rounded border border-current/20 bg-white/5 px-2.5 py-1">VISA</span>
            <span className="rounded border border-current/20 bg-white/5 px-2.5 py-1">Mastercard</span>
            <span className="rounded border border-current/20 bg-white/5 px-2.5 py-1">
              {isArabic ? "تحويل بنكي B2B" : "B2B Bank Transfer"}
            </span>
            <span className="rounded border border-current/20 bg-white/5 px-2.5 py-1">
              {isArabic ? "৳ BDT / $ USD" : "BDT ৳ · USD $"}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
