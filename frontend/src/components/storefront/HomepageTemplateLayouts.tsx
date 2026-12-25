"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Car,
  ChevronRight,
  Layers,
  Mail,
  MapPin,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Wrench,
  Zap,
} from "lucide-react";
import { SparegateProductCard } from "@/components/product/SparegateProductCard";
import {
  DEMO_BRANDS,
  DEMO_GARAGES,
  DEMO_TESTIMONIALS,
  toDemoCategories,
  toDemoProductCards,
} from "@/lib/homepage-demo-data";
import type { BootstrapData, CategoryItem, HomepageSectionEntry, ProductCardItem } from "@/types";

interface TemplateProps {
  template: "classic" | "metro" | "minima" | "megamart" | "reclassic";
  sections: HomepageSectionEntry[];
  bootstrap: BootstrapData | null;
  isArabic: boolean;
  isPreview?: boolean;
  showPreviewBar?: boolean;
}

interface HeroSlide {
  badge?: string;
  title?: string;
  desc?: string;
  cta1_label?: string;
  cta1_url?: string;
  cta2_label?: string;
  cta2_url?: string;
  image?: string;
}

function extractSectionsData(
  sections: HomepageSectionEntry[],
  bootstrap: BootstrapData | null,
  isArabic: boolean,
  isPreview: boolean
) {
  const byKey = new Map<string, HomepageSectionEntry>();
  sections.forEach((s) => byKey.set(s.key, s));

  const heroSection = byKey.get("hero");
  const heroSlides = ((heroSection?.data as { slides?: HeroSlide[] } | undefined)?.slides || []) as HeroSlide[];
  const leadSlide: HeroSlide = heroSlides[0] || {
    badge: isArabic ? "قطع غيار أصلية معتمدة" : "Genuine OEM & OES Auto Parts",
    title: isArabic ? "منصة سبيرجيت لقطع غيار السيارات في السعودية" : "Saudi Arabia's Dedicated Auto Parts Marketplace",
    desc: isArabic
      ? "قطع غيار أصلية وبديلة معتمدة، توافق دقيق مع مركبتك، وأسعار جملة للورش والشركات."
      : "Direct wholesale & retail spare parts with verified vehicle fitment and fast KSA delivery.",
    cta1_label: isArabic ? "تصفح الكتالوج" : "Shop Catalog",
    cta1_url: "/search",
    cta2_label: isArabic ? "طلب تسعير RFQ" : "Request RFQ",
    cta2_url: "/rfq",
  };

  const rawCategories = (
    ((byKey.get("categories")?.data as { categories?: CategoryItem[] } | undefined)?.categories) ||
    bootstrap?.mega_categories ||
    []
  ).slice(0, 12);

  const rawFeatured = (
    ((byKey.get("featured_products")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
  ).slice(0, 12);

  const rawBestSelling = (
    ((byKey.get("best_selling")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
  ).slice(0, 10);

  const rawNewArrivals = (
    ((byKey.get("new_arrivals")?.data as { products?: ProductCardItem[] } | undefined)?.products) ||
    ((byKey.get("wholesale_deals")?.data as { products?: ProductCardItem[] } | undefined)?.products) ||
    []
  ).slice(0, 10);

  const rawBrands = (bootstrap?.brands || []).slice(0, 12);

  const demoProducts = toDemoProductCards(isArabic);
  const categories = rawCategories.length > 0 ? rawCategories : isPreview ? toDemoCategories(isArabic) : [];
  const featuredProducts = rawFeatured.length > 0 ? rawFeatured : isPreview ? demoProducts : [];
  const bestSelling = rawBestSelling.length > 0 ? rawBestSelling : isPreview ? demoProducts.slice(2, 8) : [];
  const newArrivals = rawNewArrivals.length > 0 ? rawNewArrivals : isPreview ? demoProducts.slice(0, 6) : [];
  const brands = rawBrands.length > 0 ? rawBrands : isPreview ? DEMO_BRANDS : [];

  return { leadSlide, categories, featuredProducts, bestSelling, newArrivals, brands };
}

function StorefrontSharedLowerSections({ isArabic }: { isArabic: boolean }) {
  return (
    <div className="sg-container mt-10 space-y-8">
      {/* Dual Promotional & B2B Banners */}
      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href="/flash-deals"
          className="rounded-2xl bg-gradient-to-r from-[var(--sg-red)] to-[#991B1B] p-6 text-white flex items-center justify-between gap-4 hover:opacity-95 transition"
        >
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-white/80">
              {isArabic ? "عروض الصيانة الموسمية" : "SEASONAL MAINTENANCE OFFERS"}
            </span>
            <h3 className="mt-1 text-xl font-black">
              {isArabic ? "خصم حتى 25% على الفرامل والزيوت" : "Up to 25% Off Brakes & Fluids"}
            </h3>
            <p className="mt-1 text-xs text-white/85">Brembo • Mobil 1 • Denso Genuine OEM</p>
          </div>
          <span className="shrink-0 rounded-xl bg-white px-4 py-2 text-xs font-black text-[var(--sg-red)]">
            {isArabic ? "تسوق الآن" : "Shop Deals"}
          </span>
        </Link>
        <Link
          href="/rfq"
          className="rounded-2xl bg-[#111111] p-6 text-white flex items-center justify-between gap-4 hover:bg-slate-900 transition"
        >
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
              {isArabic ? "مشتريات الأعمال والورش B2B" : "B2B WORKSHOPS & FLEETS"}
            </span>
            <h3 className="mt-1 text-xl font-black">
              {isArabic ? "أسعار جملة متدرجة وطلبات RFQ" : "Tiered Wholesale & Instant RFQ"}
            </h3>
            <p className="mt-1 text-xs text-white/75">
              {isArabic ? "عروض أسعار فورية وفواتير ضريبية" : "Compare verified KSA suppliers with VAT invoices"}
            </p>
          </div>
          <span className="shrink-0 rounded-xl bg-[var(--sg-red)] px-4 py-2 text-xs font-black text-white">
            {isArabic ? "طلب تسعير" : "Request Quote"}
          </span>
        </Link>
      </div>

      {/* Featured Certified Garages */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[var(--sg-red)]" />
            <h2 className="text-base font-black text-slate-900">
              {isArabic ? "الورش ومراكز الصيانة المعتمدة" : "Featured Certified Partner Garages"}
            </h2>
          </div>
          <Link href="/garages" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
            {isArabic ? "جميع الورش" : "Explore Garages"}
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {DEMO_GARAGES.map((g) => (
            <div key={g.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                  {isArabic ? g.city_ar : g.city}
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {g.rating}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-extrabold text-slate-900">{isArabic ? g.name_ar : g.name}</h3>
              <p className="mt-1 text-xs text-slate-500">{isArabic ? g.specialty_ar : g.specialty}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section>
        <div className="mb-4 flex items-center gap-2">
          <Quote className="h-4 w-4 text-[var(--sg-red)]" />
          <h2 className="text-base font-black text-slate-900">
            {isArabic ? "ثقة الورش وشركات الأساطيل في المملكة" : "Trusted by Workshops & Fleet Operators"}
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {DEMO_TESTIMONIALS.map((t) => (
            <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex gap-0.5 text-amber-400">
                {Array.from({ length: t.rating }).map((_, idx) => (
                  <Star key={idx} className="h-3.5 w-3.5 fill-amber-400" />
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                &ldquo;{isArabic ? t.quote_ar : t.quote}&rdquo;
              </p>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-xs font-extrabold text-slate-900">{isArabic ? t.author_ar : t.author}</p>
                <p className="text-[11px] text-slate-500">{isArabic ? t.role_ar : t.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Newsletter Band */}
      <section className="rounded-2xl bg-[#111111] p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--sg-red)]">
            <Mail className="h-5 w-5 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-black">
              {isArabic ? "اشترك في نشرة عروض الجملة والقطع الأصلية" : "Subscribe for Wholesale Offers & New OEM Arrivals"}
            </h3>
            <p className="text-xs text-white/70">
              {isArabic ? "عروض أسبوعية حصرية للورش والعملاء" : "Weekly deals and live inventory alerts across Saudi Arabia."}
            </p>
          </div>
        </div>
        <Link
          href="/contact"
          className="rounded-xl bg-[var(--sg-red)] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[var(--sg-red-dark)]"
        >
          {isArabic ? "اشترك الآن" : "Subscribe Now"}
        </Link>
      </section>
    </div>
  );
}

function PreviewNoticeBar({ template, isArabic }: { template: string; isArabic: boolean }) {
  return (
    <div className="bg-slate-950 text-white border-b border-white/10">
      <div className="sg-container flex flex-wrap items-center justify-between gap-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#E31824]" />
          <span className="font-bold">
            {isArabic ? `معاينة حية للقالب: ${template}` : `Live Template Preview: ${template.toUpperCase()}`}
          </span>
        </div>
        <Link
          href="/admin/website/select-homepage"
          className="rounded-lg bg-[#E31824] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#B9121C]"
        >
          {isArabic ? "العودة لاختيار القالب" : "Back to Select Homepage"}
        </Link>
      </div>
    </div>
  );
}

export function DynamicHomepageTemplate({
  template,
  sections,
  bootstrap,
  isArabic,
  isPreview = false,
  showPreviewBar = false,
}: TemplateProps) {
  const { leadSlide, categories, featuredProducts, bestSelling, newArrivals, brands } = extractSectionsData(
    sections,
    bootstrap,
    isArabic,
    isPreview
  );

  const trustItems = [
    { icon: ShieldCheck, title: isArabic ? "قطع أصلية معتمدة" : "100% Genuine OEM", sub: isArabic ? "ضمان الأصالة والتوافق" : "Verified authenticity" },
    { icon: Truck, title: isArabic ? "شحن سريع لكافة المناطق" : "Express KSA Delivery", sub: isArabic ? "توصيل للرياض وجدة والدمام" : "Riyadh, Jeddah & Dammam" },
    { icon: Wrench, title: isArabic ? "أسعار جملة للورش" : "B2B Workshop Pricing", sub: isArabic ? "خصومات متدرجة وطلبات RFQ" : "Tiered wholesale & RFQ" },
    { icon: Award, title: isArabic ? "موردون موثوقون" : "Verified Sellers", sub: isArabic ? "مخزون مباشر جاهز للشحن" : "Live stock availability" },
  ];

  // ===========================================================================
  // TEMPLATE 4: MEGAMART (Left Sidebar + Center Hero + Right Deal Card)
  // ===========================================================================
  if (template === "megamart") {
    const dealProduct = featuredProducts[0] || bestSelling[0];
    return (
      <div className="bg-slate-100 pb-16" data-homepage-layout="megamart">
        {showPreviewBar && <PreviewNoticeBar template="megamart" isArabic={isArabic} />}
        <div className="sg-container pt-6 space-y-8">
          {/* 3-Pane Marketplace Hero */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left Categories Sidebar */}
            <aside className="hidden lg:flex lg:col-span-3 flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
              <div className="bg-[#1D4ED8] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                <Layers className="h-4 w-4" />
                {isArabic ? "جميع الأقسام" : "All Categories"}
              </div>
              <div className="divide-y divide-slate-100 flex-1">
                {categories.slice(0, 8).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/category/${cat.slug}`}
                    className="flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#1D4ED8] transition"
                  >
                    <span className="truncate">{cat.name}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  </Link>
                ))}
              </div>
            </aside>

            {/* Center Wide Hero */}
            <div className="lg:col-span-6 relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-slate-900 p-8 text-white flex flex-col justify-between min-h-[340px] shadow-sm">
              <div className="space-y-3 max-w-lg">
                <span className="inline-flex rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black uppercase text-slate-950">
                  {leadSlide.badge || "MEGAMART MARKETPLACE"}
                </span>
                <h1 className="text-2xl sm:text-3xl font-black leading-tight">{leadSlide.title}</h1>
                <p className="text-sm text-blue-100/90">{leadSlide.desc}</p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={leadSlide.cta1_url || "/search"}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 py-2.5 text-sm font-bold text-white hover:opacity-95"
                >
                  {leadSlide.cta1_label || (isArabic ? "تسوق الآن" : "Shop Now")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/rfq"
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/25"
                >
                  {isArabic ? "طلب تسعير B2B" : "Request B2B Quote"}
                </Link>
              </div>
            </div>

            {/* Right Spotlight Deal Card */}
            <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-extrabold text-[var(--sg-red)]">
                  <Zap className="h-3 w-3" />
                  {isArabic ? "عرض اليوم" : "Deal of the Day"}
                </span>
                <Link href="/flash-deals" className="text-[11px] font-bold text-[#1D4ED8] hover:underline">
                  {isArabic ? "الكل" : "View All"}
                </Link>
              </div>
              {dealProduct ? (
                <SparegateProductCard product={dealProduct} />
              ) : (
                <div className="flex flex-1 items-center justify-center rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                  {isArabic ? "تصفح العروض السريعة" : "Explore live marketplace flash deals"}
                </div>
              )}
            </div>
          </div>

          {/* High-Volume Featured Block */}
          {featuredProducts.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-black text-slate-900">
                  {isArabic ? "منتجات مميزة في السوق" : "Marketplace Featured Parts"}
                </h2>
                <Link href="/search" className="text-xs font-bold text-[#1D4ED8] hover:underline">
                  {isArabic ? "عرض الكل" : "View All Parts"}
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {featuredProducts.slice(0, 8).map((p) => (
                  <SparegateProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}

          {/* Best Selling Block */}
          {bestSelling.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-black text-slate-900">
                  {isArabic ? "الأكثر مبيعاً للورش والشركات" : "Best Selling Parts"}
                </h2>
                <Link href="/search?sort=best_selling" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                  {isArabic ? "المزيد" : "See More"}
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {bestSelling.slice(0, 8).map((p) => (
                  <SparegateProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </div>
        <StorefrontSharedLowerSections isArabic={isArabic} />
      </div>
    );
  }

  // ===========================================================================
  // TEMPLATE 2: METRO (Bento Asymmetric Hero + Sharp 5-Col High-Density Grid)
  // ===========================================================================
  if (template === "metro") {
    return (
      <div className="bg-white pb-16" data-homepage-layout="metro">
        {showPreviewBar && <PreviewNoticeBar template="metro" isArabic={isArabic} />}
        <div className="sg-container pt-6 space-y-10">
          {/* Bento 3-Col Hero */}
          <div className="grid gap-3 lg:grid-cols-12">
            <div className="lg:col-span-8 bg-zinc-950 text-white p-8 sm:p-10 flex flex-col justify-between min-h-[340px]">
              <div className="space-y-3 max-w-xl">
                <span className="inline-block bg-[var(--sg-red)] px-3 py-1 text-[11px] font-black uppercase tracking-wider">
                  {leadSlide.badge || "METRO CATALOG"}
                </span>
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{leadSlide.title}</h1>
                <p className="text-sm text-zinc-300">{leadSlide.desc}</p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={leadSlide.cta1_url || "/search"}
                  className="bg-amber-400 px-6 py-3 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-300"
                >
                  {leadSlide.cta1_label || (isArabic ? "تصفح الكتالوج" : "Browse Catalog")}
                </Link>
                <Link
                  href="/quick-order"
                  className="border border-white/25 px-6 py-3 text-xs font-black uppercase tracking-wider text-white hover:bg-white/10"
                >
                  {isArabic ? "طلب سريع بالرقم" : "Quick OEM Order"}
                </Link>
              </div>
            </div>
            <div className="lg:col-span-4 grid grid-rows-2 gap-3">
              <Link
                href="/flash-deals"
                className="bg-[var(--sg-red)] p-6 text-white flex flex-col justify-between hover:opacity-95 transition"
              >
                <span className="text-[11px] font-black uppercase tracking-wider text-white/80">
                  {isArabic ? "عروض محدودة" : "FLASH DEALS"}
                </span>
                <div>
                  <h2 className="text-xl font-black">{isArabic ? "خصومات الجملة السريعة" : "Wholesale Flash Offers"}</h2>
                  <p className="mt-1 text-xs text-white/85">{isArabic ? "وفر على القطع الاستهلاكية" : "Save on high-turnover parts"}</p>
                </div>
              </Link>
              <Link
                href="/rfq"
                className="bg-amber-400 p-6 text-zinc-950 flex flex-col justify-between hover:bg-amber-300 transition"
              >
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-800">
                  {isArabic ? "مشتريات الأعمال" : "B2B PROCUREMENT"}
                </span>
                <div>
                  <h2 className="text-xl font-black">{isArabic ? "اطلب تسعيرة لأسطولك" : "Submit Bulk RFQ"}</h2>
                  <p className="mt-1 text-xs text-zinc-800">{isArabic ? "عروض أسعار من موردين معتمدين" : "Compare verified supplier quotes"}</p>
                </div>
              </Link>
            </div>
          </div>

          {/* Metro Category Tiles */}
          {categories.length > 0 && (
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-black uppercase tracking-wider text-zinc-950">
                  {isArabic ? "تصفح الأقسام" : "Shop by Category"}
                </h2>
                <Link href="/categories" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                  {isArabic ? "كل الأقسام" : "All Categories"}
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
                {categories.slice(0, 6).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/category/${cat.slug}`}
                    className="border border-zinc-200 bg-zinc-50 p-4 text-center transition hover:border-zinc-950 hover:bg-white"
                  >
                    <p className="text-xs font-extrabold text-zinc-900 truncate">{cat.name}</p>
                    <p className="mt-1 text-[10px] font-semibold text-zinc-500">
                      {cat.products_count ?? 0} {isArabic ? "قطعة" : "parts"}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* High-Density 5-Col Product Grid */}
          {featuredProducts.length > 0 && (
            <section>
              <div className="mb-4 flex items-center justify-between border-b-2 border-zinc-950 pb-2">
                <h2 className="text-base font-black uppercase tracking-wider text-zinc-950">
                  {isArabic ? "المنتجات المميزة" : "Featured Parts Grid"}
                </h2>
                <Link href="/search" className="text-xs font-bold text-[var(--sg-red)]">
                  {isArabic ? "عرض الكل" : "View All"}
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                {featuredProducts.slice(0, 10).map((p) => (
                  <SparegateProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </div>
        <StorefrontSharedLowerSections isArabic={isArabic} />
      </div>
    );
  }

  // ===========================================================================
  // TEMPLATE 3: MINIMA (Editorial Clean Light Surface + 3-Col Showcase)
  // ===========================================================================
  if (template === "minima") {
    return (
      <div className="bg-white pb-20" data-homepage-layout="minima">
        {showPreviewBar && <PreviewNoticeBar template="minima" isArabic={isArabic} />}
        <div className="sg-container pt-10 space-y-16">
          {/* Editorial Centered Hero */}
          <section className="rounded-3xl border border-slate-200/80 bg-slate-50 px-6 py-16 text-center">
            <span className="inline-flex rounded-full bg-red-50 px-3.5 py-1 text-xs font-bold text-[var(--sg-red)]">
              {leadSlide.badge || "SPAREGATE EDITORIAL"}
            </span>
            <h1 className="mx-auto mt-4 max-w-2xl text-3xl sm:text-5xl font-black tracking-tight text-slate-950">
              {leadSlide.title}
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base text-slate-600">{leadSlide.desc}</p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={leadSlide.cta1_url || "/search"}
                className="rounded-full bg-slate-950 px-7 py-3 text-sm font-bold text-white hover:bg-slate-800"
              >
                {leadSlide.cta1_label || (isArabic ? "استكشف الكتالوج" : "Explore Catalog")}
              </Link>
              <Link
                href="/categories"
                className="rounded-full border border-slate-300 bg-white px-7 py-3 text-sm font-bold text-slate-900 hover:bg-slate-100"
              >
                {isArabic ? "تصفح الأقسام" : "Browse Categories"}
              </Link>
            </div>
          </section>

          {/* Airy 3-Column Curated Products */}
          {featuredProducts.length > 0 && (
            <section>
              <div className="mb-8 text-center">
                <h2 className="text-2xl font-black text-slate-950">
                  {isArabic ? "مختارات قطع الغيار الأصلية" : "Curated OEM Selection"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {isArabic ? "توافق موثوق وتسليم سريع" : "Precision-matched parts with verified availability"}
                </p>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {featuredProducts.slice(0, 6).map((p) => (
                  <SparegateProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}

          {/* Clean Brands Strip */}
          {brands.length > 0 && (
            <section className="border-y border-slate-100 py-10">
              <p className="mb-6 text-center text-xs font-bold uppercase tracking-widest text-slate-400">
                {isArabic ? "الشركات المصنعة المعتمدة" : "Trusted Automotive Brands"}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-4">
                {brands.slice(0, 8).map((b) => (
                  <Link
                    key={b.id}
                    href={`/brand/${b.slug}`}
                    className="rounded-full border border-slate-200 px-5 py-2 text-xs font-bold text-slate-700 hover:border-slate-900 hover:text-slate-950 transition"
                  >
                    {b.name}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
        <StorefrontSharedLowerSections isArabic={isArabic} />
      </div>
    );
  }

  // ===========================================================================
  // TEMPLATE 1 (CLASSIC) & TEMPLATE 5 (RE-CLASSIC)
  // ===========================================================================
  const isReclassic = template === "reclassic";
  return (
    <div className={isReclassic ? "bg-white pb-16" : "bg-slate-50 pb-16"} data-homepage-layout={template}>
      {showPreviewBar && <PreviewNoticeBar template={template} isArabic={isArabic} />}

      {/* Hero Band */}
      <section className={isReclassic ? "bg-[#111111] text-white py-10" : "pt-6"}>
        <div className="sg-container">
          <div
            className={`grid gap-6 lg:grid-cols-12 items-center ${
              isReclassic
                ? ""
                : "rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-8 sm:p-10 text-white shadow-sm"
            }`}
          >
            <div className={isReclassic ? "lg:col-span-7 space-y-4" : "lg:col-span-8 space-y-4"}>
              <span className="inline-flex rounded-full bg-[var(--sg-red)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-white">
                {leadSlide.badge || (isReclassic ? "RE-CLASSIC AUTOMOTIVE" : "CLASSIC STOREFRONT")}
              </span>
              <h1 className="text-2xl sm:text-4xl font-black leading-tight">{leadSlide.title}</h1>
              <p className="max-w-xl text-sm text-white/75">{leadSlide.desc}</p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={leadSlide.cta1_url || "/search"}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--sg-red-dark)]"
                >
                  {leadSlide.cta1_label || (isArabic ? "تسوق الآن" : "Shop Now")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={leadSlide.cta2_url || "/categories"}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/20"
                >
                  {leadSlide.cta2_label || (isArabic ? "الأقسام" : "Browse Categories")}
                </Link>
              </div>
            </div>

            {isReclassic && (
              <div className="lg:col-span-5 rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
                <div className="flex items-center gap-2 mb-3">
                  <Car className="h-5 w-5 text-[var(--sg-red)]" />
                  <h2 className="text-sm font-black uppercase tracking-wide">
                    {isArabic ? "ابحث عن قطع مركبتك" : "Quick Vehicle Fitment"}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  {isArabic
                    ? "تصفح القطع المتوافقة مع سيارتك بدقة أو ابحث برقم الهيكل VIN / رقم القطعة OEM."
                    : "Match genuine parts to your exact make, model, and year or search by OEM part number."}
                </p>
                <div className="grid gap-2.5">
                  <Link
                    href="/search"
                    className="w-full rounded-xl bg-[var(--sg-red)] py-2.5 text-center text-xs font-extrabold text-white hover:bg-[var(--sg-red-dark)]"
                  >
                    {isArabic ? "فتح البحث المتقدم للمركبات" : "Launch Vehicle Part Finder"}
                  </Link>
                  <Link
                    href="/rfq"
                    className="w-full rounded-xl border border-slate-200 py-2.5 text-center text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                  >
                    {isArabic ? "طلب تسعير B2B" : "Submit B2B RFQ"}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4-Pillar Trust Strip */}
      <section className={isReclassic ? "bg-[var(--sg-red)] text-white py-4" : "sg-container mt-6"}>
        <div className={isReclassic ? "sg-container grid gap-4 sm:grid-cols-2 lg:grid-cols-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-4"}>
          {trustItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className={
                  isReclassic
                    ? "flex items-center gap-3"
                    : "flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                }
              >
                <Icon className={`h-5 w-5 shrink-0 ${isReclassic ? "text-white" : "text-[var(--sg-red)]"}`} />
                <div>
                  <p className={`text-xs font-extrabold ${isReclassic ? "text-white" : "text-slate-900"}`}>{item.title}</p>
                  <p className={`text-[11px] ${isReclassic ? "text-white/80" : "text-slate-500"}`}>{item.sub}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="sg-container mt-8 space-y-8">
        {/* Categories */}
        {categories.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-slate-900">
                {isArabic ? "تسوق حسب القسم" : "Shop by Category"}
              </h2>
              <Link href="/categories" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                {isArabic ? "عرض الكل" : "All Categories"}
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {categories.slice(0, 6).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-center transition hover:border-[var(--sg-red)] hover:bg-white"
                >
                  <p className="text-xs font-bold text-slate-900 truncate">{cat.name}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Featured Products */}
        {featuredProducts.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-slate-900">
                {isArabic ? "المنتجات المميزة" : "Featured Products"}
              </h2>
              <Link href="/search" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                {isArabic ? "عرض الكل" : "View All"}
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {featuredProducts.slice(0, 8).map((p) => (
                <SparegateProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}

        {/* Best Selling / New Arrivals */}
        {(bestSelling.length > 0 || newArrivals.length > 0) && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-slate-900">
                {isArabic ? "الأكثر مبيعاً" : "Best Selling Parts"}
              </h2>
              <Link href="/search" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                {isArabic ? "المزيد" : "See More"}
              </Link>
            </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {(bestSelling.length > 0 ? bestSelling : newArrivals).slice(0, 8).map((p) => (
                  <SparegateProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </div>
        <StorefrontSharedLowerSections isArabic={isArabic} />
      </div>
    );
}
