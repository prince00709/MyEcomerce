"use client";

import React, { useEffect, useState } from "react";
import { baseCurrencyCode } from "@/lib/currency";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Grid,
  Loader2,
  Mail,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { toArabicDigits } from "@/lib/utils";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { DynamicHomepageTemplate } from "@/components/storefront/HomepageTemplateLayouts";
import { EcomerceNextMotionHomepage } from "@/components/storefront/EcomerceNextMotionHomepage";
import { NapaProHomepage } from "@/components/storefront/NapaProHomepage";
import { HomepageSkeleton } from "@/components/skeletons";
import { LazyRevealSection } from "@/components/ui/LazyRevealSection";
import {
  CategoryWiseProductShowcaseBands,
  CouponSpotlightBand,
  getMotionIntensity,
  GroupProductsHomepageBand,
  PromoAndLevelBannersBand,
  WholesaleProductsHomepageBand,
} from "@/components/storefront/HomepageSharedBands";
import type { ApiResponse, HomepageSectionEntry, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

const ALT_TEMPLATES = new Set(["classic", "metro", "minima", "megamart", "reclassic"]);

type HomepageSettingsMap = Record<string, unknown>;

export function HomepageRenderer({
  initialSections,
  initialLocale = "sa",
  initialHomepageSelect = "metro",
  previewHomepage,
  isEmbeddedPreview = false,
}: {
  initialSections: HomepageSectionEntry[];
  initialLocale?: string;
  initialHomepageSelect?: string;
  previewHomepage?: string;
  isEmbeddedPreview?: boolean;
}) {
  const { isArabic, bootstrap } = useApp();
  const localeCode = bootstrap?.locale?.code || initialLocale;
  const currencyCode = bootstrap?.currency?.code || baseCurrencyCode();

  const { data, isLoading } = useQuery<{ sections: HomepageSectionEntry[] }>({
    queryKey: ["homepage", localeCode, currencyCode],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<{ sections: HomepageSectionEntry[] }>>("/homepage");
      return res.data.data;
    },
    initialData:
      initialSections.length > 0 && localeCode === initialLocale
        ? { sections: initialSections }
        : undefined,
    staleTime: 60_000,
  });

  const sections = data?.sections || (localeCode === initialLocale ? initialSections : []);

  const activeTemplate =
    (previewHomepage &&
    (ALT_TEMPLATES.has(previewHomepage) ||
      previewHomepage === "ecomercenext_default" ||
      previewHomepage === "ecomercenext_motion" ||
      previewHomepage === "napa_pro")
      ? previewHomepage
      : null) ||
    bootstrap?.website?.homepage_select ||
    initialHomepageSelect ||
    "metro";

  const hpSettings = (bootstrap?.website?.homepage_settings || {}) as HomepageSettingsMap;

  const visibleSections = sections.filter((section) => {
    if (
      section.key === "vehicle_finder" ||
      section.key === "vehicle_manufacturers" ||
      section.key === "featured_garages"
    ) {
      return false;
    }
    if (section.key === "hero" && hpSettings.show_hero_slider === false) return false;
    if (section.key === "categories" && hpSettings.show_featured_categories === false) return false;
    if (
      (section.key === "flash_deals" || section.key === "wholesale_deals") &&
      hpSettings.show_flash_deals === false
    ) {
      return false;
    }
    if (section.key === "best_selling" && hpSettings.show_best_selling === false) return false;
    if (section.key === "new_arrivals" && hpSettings.show_new_arrivals === false) return false;
    if (
      (section.key === "brands" || section.key === "parts_manufacturers") &&
      hpSettings.show_top_brands === false
    ) {
      return false;
    }
    if (section.key === "promo_banners" && hpSettings.show_promo_banners === false) return false;
    if (section.key === "b2b_cta" && hpSettings.show_b2b_banner === false) return false;
    if (section.key === "why_ecomercenext" && hpSettings.show_trust_bar === false) return false;
    if (section.key === "testimonials" && hpSettings.show_testimonials === false) return false;
    if (section.key === "newsletter" && hpSettings.show_newsletter === false) return false;
    return true;
  });

  if (isLoading && sections.length === 0) {
    return <HomepageSkeleton />;
  }

  if (activeTemplate === "napa_pro") {
    return <NapaProHomepage sections={visibleSections} />;
  }

  if (activeTemplate === "ecomercenext_motion") {
    return (
      <EcomerceNextMotionHomepage
        sections={visibleSections}
        bootstrap={bootstrap}
        isArabic={isArabic}
        isPreview={Boolean(previewHomepage)}
        showPreviewBar={Boolean(previewHomepage) && !isEmbeddedPreview}
        eagerReveal={Boolean(isEmbeddedPreview)}
      />
    );
  }

  if (ALT_TEMPLATES.has(activeTemplate)) {
    return (
      <DynamicHomepageTemplate
        template={activeTemplate as "classic" | "metro" | "minima" | "megamart" | "reclassic"}
        sections={visibleSections}
        bootstrap={bootstrap}
        isArabic={isArabic}
        isPreview={Boolean(previewHomepage)}
        showPreviewBar={Boolean(previewHomepage) && !isEmbeddedPreview}
      />
    );
  }

  // Flagship Default Template: ecomercenext_default (Modern Multi-Vendor Commerce)
  const featuredLimit = Number(hpSettings.featured_products_limit) || 12;
  const bestSellingLimit = Number(hpSettings.best_selling_limit) || 8;
  const gridDensity =
    hpSettings.product_grid_density === "compact" || hpSettings.product_grid_density === "editorial"
      ? hpSettings.product_grid_density
      : "balanced";

  const motionIntensity = getMotionIntensity(hpSettings);

  return (
    <div className="bg-white" data-homepage-layout={activeTemplate} data-motion-intensity={motionIntensity}>
      {Boolean(previewHomepage) && !isEmbeddedPreview && (
        <div className="border-b border-white/10 bg-slate-950 text-white">
          <div className="sg-container flex flex-wrap items-center justify-between gap-3 py-2 text-xs">
            <span className="inline-flex items-center gap-2 font-bold">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              {tr("Live Template Preview: COMMERCE FLAGSHIP")}
            </span>
            <Link
              href="/admin/website/select-homepage"
              className="rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-slate-100"
            >
              {tr("Back to Select Homepage")}
            </Link>
          </div>
        </div>
      )}

      {visibleSections.map((section, idx) => {
        const renderSection = () => {
          switch (section.key) {
            case "hero":
              return <HeroSection section={section} isArabic={isArabic} hpSettings={hpSettings} />;
            case "categories":
              return <CategoriesSection section={section} isArabic={isArabic} />;
            case "featured_products":
            case "best_selling":
            case "new_arrivals":
            case "ask_for_price_products":
              return (
                <ProductShowcaseSection
                  section={section}
                  limit={section.key === "best_selling" ? bestSellingLimit : featuredLimit}
                  density={gridDensity}
                />
              );
            case "wholesale_deals":
              return <FlashAndWholesaleDealsSection section={section} />;
            case "wholesale_products":
              return <WholesaleProductsHomepageBand section={section} themeVariant="ecomercenext_default" />;
            case "group_products":
              return <GroupProductsHomepageBand section={section} themeVariant="ecomercenext_default" />;
            case "parts_manufacturers":
              return <TopBrandsSection section={section} isArabic={isArabic} />;
            case "why_ecomercenext":
              return <WhyMarketplaceSection section={section} isArabic={isArabic} />;
            case "authenticity_verify":
              return <AuthenticityVerifySection section={section} />;
            case "b2b_cta":
              return <WholesaleAndSellerCtaSection section={section} hpSettings={hpSettings} />;
            case "testimonials":
              return <TestimonialsSection section={section} />;
            case "partners":
              return (
                <>
                  <PromoAndLevelBannersBand hpSettings={hpSettings} includePrimaryDual />
                  <CategoryWiseProductShowcaseBands
                    section={visibleSections.find((s) => s.key === "category_product_showcase")}
                    hpSettings={hpSettings}
                  />
                  <CouponSpotlightBand hpSettings={hpSettings} />
                  <PartnersSection section={section} />
                </>
              );
            case "newsletter":
              return <NewsletterSection section={section} />;
            default:
              return null;
          }
        };

        const content = renderSection();
        if (!content) return null;

        if (idx < 3 || isEmbeddedPreview) {
          return <React.Fragment key={section.id}>{content}</React.Fragment>;
        }

        return (
          <LazyRevealSection key={section.id} minHeight={260}>
            {content}
          </LazyRevealSection>
        );
      })}
    </div>
  );
}

/* 1. EDITORIAL SPLIT COMMERCE HERO */
function HeroSection({
  section,
  isArabic,
  hpSettings,
}: {
  section: HomepageSectionEntry;
  isArabic: boolean;
  hpSettings: HomepageSettingsMap;
}) {
  const router = useRouter();
  const { t } = useApp();

  const customSlides = Array.isArray(hpSettings.home_slides)
    ? (hpSettings.home_slides as Array<{ image?: string; link?: string; title?: string }>).filter(
        (s) => s && (s.image || s.title)
      )
    : [];

  const apiSlides = Array.isArray(section.data?.slides) ? section.data.slides : [];
  const slides =
    apiSlides.length > 0
      ? apiSlides
      : customSlides.length > 0
        ? customSlides.map((s) => ({
            badge: tr("CURATED MULTI-VENDOR MARKETPLACE"),
            title: s.title || tr("Discover Electronics, Fashion & Everyday Essentials"),
            desc: tr("Shop authentic brands and verified independent sellers with fast tracked delivery."),
            cta1_label: tr("Explore Catalog"),
            cta1_url: s.link || "/search",
            cta2_label: tr("Browse Categories"),
            cta2_url: "/categories",
            image: s.image || "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=80",
          }))
        : [
            {
              badge: tr("CURATED MULTI-VENDOR MARKETPLACE"),
              title: tr("Discover Electronics, Fashion & Everyday Essentials"),
              desc: tr("Shop authentic brands and verified independent sellers with fast tracked delivery and secure checkout."),
              cta1_label: tr("Explore Catalog"),
              cta1_url: "/search",
              cta2_label: tr("Browse Categories"),
              cta2_url: "/categories",
              image: "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=80",
            },
          ];

  const stats = section.data?.stats || { parts_count: 100, brands_count: 25 };
  const [slideIdx, setSlideIdx] = useState(0);
  const [quickQuery, setQuickQuery] = useState("");

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => setSlideIdx((i) => (i + 1) % slides.length), 7000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const slide = slides[slideIdx] || slides[0];
  const DirArrow = isArabic ? ArrowLeft : ArrowRight;

  return (
    <section className="relative overflow-hidden bg-slate-950 text-white">
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={slide.image || "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=80"}
          alt={slide.title}
          className="h-full w-full object-cover opacity-35 transition-opacity duration-500"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, rgba(99,102,241,0.32), transparent 50%), linear-gradient(105deg, rgba(2,6,23,0.94) 0%, rgba(15,23,42,0.84) 55%, rgba(15,23,42,0.65) 100%)",
          }}
        />
      </div>

      <div className="sg-container relative z-10 py-14 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            {slide.badge && (
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white/90 backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>{slide.badge}</span>
              </div>
            )}

            <h1 className="text-3xl font-black leading-[1.1] tracking-tight text-white sm:text-4xl lg:text-5xl">
              {slide.title}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">{slide.desc}</p>

            <div className="flex flex-wrap gap-3 pt-1">
              {slide.cta1_label && (
                <Link
                  href={slide.cta1_url || "/search"}
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-slate-100 active:scale-[0.98]"
                >
                  <span>{slide.cta1_label}</span>
                  <DirArrow className="h-4 w-4" />
                </Link>
              )}
              {slide.cta2_label && (
                <Link
                  href={slide.cta2_url || "/categories"}
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/20 active:scale-[0.98]"
                >
                  <Grid className="h-4 w-4" />
                  <span>{slide.cta2_label}</span>
                </Link>
              )}
            </div>

            <div className="grid max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-6">
              <div>
                <div className="text-xl font-black text-white sm:text-2xl">
                  {toArabicDigits("100%", isArabic)}
                </div>
                <div className="text-xs text-slate-400">{t("Authentic Brands", "ماركات أصلية")}</div>
              </div>
              <div>
                <div className="text-xl font-black text-white sm:text-2xl">
                  {toArabicDigits(`${stats.brands_count || 20}+`, isArabic)}
                </div>
                <div className="text-xs text-slate-400">{tr("Verified Brands")}</div>
              </div>
              <div>
                <div className="text-xl font-black text-white sm:text-2xl">{tr("Express")}</div>
                <div className="text-xs text-slate-400">{t("Fast Delivery", "توصيل سريع")}</div>
              </div>
            </div>
          </div>

          {/* Right Instant Catalog Search Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-6 shadow-2xl backdrop-blur-xl">
              <h2 className="text-lg font-black text-white">
                {t("Instant Catalog Search", "بحث فوري في المتجر")}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {tr("Search by product name, brand, or SKU to view live stock and multi-vendor pricing.")}
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  router.push(
                    quickQuery.trim()
                      ? `/search?keyword=${encodeURIComponent(quickQuery.trim())}`
                      : "/search"
                  );
                }}
                className="mt-4 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder={tr("Search headphones, sneakers, skincare...")}
                  className="h-11 flex-1 rounded-xl border border-white/15 bg-white/10 px-3.5 text-sm text-white placeholder:text-white/45 focus:border-white/50 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={tr("Search catalog")}
                  className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-slate-950 transition hover:bg-slate-100 active:scale-[0.97] cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                </button>
              </form>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {[
                  { href: "/flash-deals", icon: Tag, label: tr("Flash Deals") },
                  { href: "/categories", icon: Grid, label: t("All Categories", "جميع الأقسام") },
                  { href: "/brands", icon: Award, label: tr("Top Brands") },
                  { href: "/sellers", icon: Store, label: tr("Verified Sellers") },
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <Link
                      key={tile.href}
                      href={tile.href}
                      className="flex items-center gap-2.5 rounded-xl border border-white/12 bg-white/[0.06] px-3 py-3 text-xs font-semibold text-white/90 transition hover:border-white/35 hover:bg-white/12"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-amber-300" />
                      <span className="truncate">{tile.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {slides.length > 1 && (
          <div className="mt-8 flex items-center justify-center gap-2">
            {slides.map((_: unknown, idx: number) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIdx(idx)}
                aria-label={tr("Slide {idx}", { idx: idx + 1 })}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === slideIdx ? "w-8 bg-white" : "w-2 bg-white/30 hover:bg-white/60"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* 2. CATEGORIES GRID */
function CategoriesSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const { t } = useApp();
  const categories = section.data?.categories || [];
  if (categories.length === 0) return null;
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  return (
    <section className="bg-slate-50/70 py-12">
      <div className="sg-container">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-slate-950">
              {section.title || tr("Shop by Category")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-slate-500">{section.subtitle}</p>}
          </div>
          <Link
            href="/categories"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900 hover:underline"
          >
            <span>{t("View All", "عرض الكل")}</span>
            <DirChevron className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map(
            (cat: {
              id: number;
              name: string;
              slug: string;
              banner?: string;
              icon?: string;
              products_count?: number;
            }) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="group overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-slate-900 hover:shadow-md"
              >
                <div className="aspect-[16/10] overflow-hidden bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cat.banner || cat.icon || "/images/ecomercenext-logo.png"}
                    alt={cat.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 p-3.5">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-slate-900">{cat.name}</h3>
                    <p className="text-xs text-slate-500">
                      {toArabicDigits(Math.max(1, cat.products_count || 1), isArabic)} {t("Items", "منتج")}
                    </p>
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition group-hover:bg-slate-950 group-hover:text-white">
                    <DirChevron className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            )
          )}
        </div>
      </div>
    </section>
  );
}

/* 3. PRODUCT SHOWCASE SECTIONS */
function ProductShowcaseSection({
  section,
  limit,
  density,
}: {
  section: HomepageSectionEntry;
  limit: number;
  density: "compact" | "balanced" | "editorial";
}) {
  const { t } = useApp();
  const products: ProductCardItem[] = (section.data?.products || []).slice(0, limit);
  if (products.length === 0) return null;
  const isAlternateBg = section.key === "best_selling";
  const sortParam = section.key === "best_selling" ? "best-selling" : "newest";

  const gridClass =
    density === "compact"
      ? "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      : density === "editorial"
        ? "grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        : "grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <section className={`py-12 ${isAlternateBg ? "bg-slate-50/70" : "bg-white"}`}>
      <div className="sg-container">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-slate-950">{section.title}</h2>
            {section.subtitle && <p className="mt-1 text-sm text-slate-500">{section.subtitle}</p>}
          </div>
          <Link
            href={`/search?sort_by=${sortParam}`}
            className="text-xs font-extrabold text-slate-900 hover:underline"
          >
            {t("View All", "عرض الكل")}
          </Link>
        </div>

        <div className={`grid ${gridClass}`}>
          {products.map((product) => (
            <EcomerceNextProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* 4. FLASH & WHOLESALE DEALS */
function FlashAndWholesaleDealsSection({ section }: { section: HomepageSectionEntry }) {
  const products: ProductCardItem[] = section.data?.products || [];
  if (products.length === 0) return null;

  return (
    <section className="bg-slate-950 py-14 text-white">
      <div className="sg-container">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-[11px] font-extrabold text-amber-300">
              <Tag className="h-3 w-3" />
              {tr("Limited-Time Savings")}
            </span>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-white">
              {section.title || tr("Flash Deals & Exclusive Drops")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-slate-400">{section.subtitle}</p>}
          </div>
          <Link
            href="/flash-deals"
            className="inline-flex h-9 items-center rounded-xl border border-white/20 px-4 text-xs font-extrabold text-white transition hover:bg-white hover:text-slate-950"
          >
            {tr("View All Deals")}
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <EcomerceNextProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* 5. TOP BRANDS */
function TopBrandsSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const brands = section.data?.brands || [];
  if (brands.length === 0) return null;

  return (
    <section className="border-t border-slate-100 bg-white py-12">
      <div className="sg-container">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-slate-950">
              {section.title || tr("Shop Top Brands")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-slate-500">{section.subtitle}</p>}
          </div>
          <Link href="/brands" className="text-xs font-extrabold text-slate-900 hover:underline">
            {tr("All Brands")}
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {brands.map((b: { id: number; name: string; slug: string; logo?: string; products_count?: number }) => (
            <Link
              key={b.id}
              href={`/brand/${b.slug}`}
              className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-4 text-center transition hover:border-slate-900 hover:shadow-sm"
            >
              {b.logo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={b.logo} alt={b.name} className="mb-2 h-10 w-auto object-contain" />
              ) : (
                <Award className="mb-2 h-7 w-7 text-slate-700" />
              )}
              <span className="text-xs font-bold text-slate-900">{b.name}</span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                {toArabicDigits(b.products_count || 0, isArabic)} {tr("products")}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 6. MARKETPLACE TRUST PILLARS */
function WhyMarketplaceSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const defaultPillars = isArabic
    ? [
        { title: "مقارنة أسعار البائعين", desc: "قارن العروض من بائعين موثوقين واختر أفضل سعر وتوفر لمنتجك." },
        { title: "توصيل سريع مع تتبع مباشر", desc: "تابع شحنتك خطوة بخطوة مع توصيل موثوق لجميع المناطق." },
        { title: "التحقق من أصالة المنتجات", desc: "تحقق من رموز الأصالة والباركود لضمان منتجات معتمدة." },
        { title: "دفع آمن متعدد العملات", desc: "خيارات دفع مرنة ومحمية للعملاء الأفراد وطلبات الجملة." },
      ]
    : [
        { title: tr("Verified Multi-Vendor Selection"), desc: tr("Compare authentic products from vetted brands and independent stores.") },
        { title: tr("Fast Tracked Shipping"), desc: tr("Reliable nationwide and international delivery with real-time tracking.") },
        { title: tr("Product Authenticity Checks"), desc: tr("Verify product serials and store credentials before you buy.") },
        { title: tr("Encrypted Flexible Checkout"), desc: tr("Pay comfortably with local wallets, cards, or multi-currency gateways.") },
      ];
  const pillars = section.data?.pillars?.length > 0 ? section.data.pillars : defaultPillars;
  const icons = [ShieldCheck, Truck, QrCode, CheckCircle2];

  return (
    <section className="bg-slate-50/70 py-12">
      <div className="sg-container">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-slate-950">
              {section.title || tr("Why Shop With Us")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-slate-500">{section.subtitle}</p>}
          </div>
          <Link
            href="/support-policy"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 hover:underline"
          >
            <ShieldCheck className="h-4 w-4" />
            {tr("Read Support Policy")}
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((p: { title: string; desc: string }, idx: number) => {
            const Icon = icons[idx % icons.length];
            return (
              <div key={idx} className="rounded-2xl border border-slate-200/90 bg-white p-5">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-extrabold text-slate-950">{p.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{p.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* 7. PRODUCT AUTHENTICITY VERIFY */
function AuthenticityVerifySection({ section }: { section: HomepageSectionEntry }) {
  const router = useRouter();
  const [code, setCode] = useState("");

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim();
    router.push(cleaned ? `/verify?code=${encodeURIComponent(cleaned)}` : "/verify");
  };

  return (
    <section className="bg-white py-10">
      <div className="sg-container">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-slate-200 bg-slate-50/70 p-6 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
              <QrCode className="h-4 w-4" />
              {tr("Authenticity & Serial Verification")}
            </div>
            <h2 className="mt-1 text-xl font-black text-slate-950">
              {section.title || tr("Verify Product Authenticity Instantly")}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {section.subtitle || tr("Enter a serialized QR code or EAN-13 barcode to confirm product provenance.")}
            </p>
          </div>
          <form onSubmit={handleVerify} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={tr("Enter QR token or barcode...")}
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-xs text-slate-900 focus:border-slate-950 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-5 text-xs font-extrabold text-white transition hover:bg-slate-800 active:scale-[0.97] cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              {tr("Verify")}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

/* 8. WHOLESALE & SELLER CTA BANNER */
function WholesaleAndSellerCtaSection({
  section,
  hpSettings,
}: {
  section: HomepageSectionEntry;
  hpSettings: HomepageSettingsMap;
}) {
  const bgColor = typeof hpSettings.coupon_bg_color === "string" && hpSettings.coupon_bg_color ? hpSettings.coupon_bg_color : "#0F172A";

  return (
    <section className="bg-white py-12">
      <div className="sg-container">
        <div
          style={{ backgroundColor: bgColor }}
          className="flex flex-col items-start justify-between gap-6 rounded-3xl p-8 text-white md:flex-row md:items-center"
        >
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Building2 className="h-3.5 w-3.5" />
              {tr("Wholesale & Marketplace Partners")}
            </span>
            <h2 className="mt-1.5 text-2xl font-black tracking-tight">
              {section.title || tr("Sell on Our Marketplace or Order in Bulk")}
            </h2>
            <p className="mt-2 text-sm text-white/75">
              {section.subtitle ||
                tr("Open a verified vendor storefront, request custom bulk quotes (RFQ), or unlock tiered wholesale pricing.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/seller/register"
              className="inline-flex h-11 items-center rounded-xl bg-white px-5 text-xs font-extrabold text-slate-950 transition hover:bg-slate-100 active:scale-[0.97]"
            >
              {tr("Become a Seller")}
            </Link>
            <Link
              href="/rfq"
              className="inline-flex h-11 items-center rounded-xl border border-white/25 px-5 text-xs font-extrabold text-white transition hover:bg-white/10 active:scale-[0.97]"
            >
              {tr("Request Bulk Quote")}
            </Link>
            <Link
              href="/business/register"
              className="inline-flex h-11 items-center rounded-xl border border-white/25 px-4 text-xs font-extrabold text-white transition hover:bg-white/10 active:scale-[0.97]"
            >
              {tr("Business Account")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 9. TESTIMONIALS (Strictly database-backed — zero fabricated quotes) */
function TestimonialsSection({ section }: { section: HomepageSectionEntry }) {
  const items = section.data?.testimonials || [];
  if (items.length === 0) return null;

  return (
    <section className="bg-slate-50/70 py-12">
      <div className="sg-container">
        <div className="mb-8">
          <h2 className="text-2xl font-black tracking-tight text-slate-950">
            {section.title || tr("What Our Customers Say")}
          </h2>
          {section.subtitle && <p className="mt-1 text-sm text-slate-500">{section.subtitle}</p>}
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {items.map(
            (item: { id: number; author_name: string; company: string; role: string; quote: string; rating: number }) => (
              <div key={item.id} className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-6">
                <div className="mb-3 flex gap-1 text-amber-500">
                  {Array.from({ length: Math.min(5, Math.max(1, item.rating || 5)) }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <p className="flex-1 text-sm leading-relaxed text-slate-700">&ldquo;{item.quote}&rdquo;</p>
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="text-sm font-bold text-slate-950">{item.author_name}</div>
                  <div className="text-xs text-slate-500">
                    {[item.role, item.company].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </section>
  );
}

/* 10. PARTNERS */
function PartnersSection({ section }: { section: HomepageSectionEntry }) {
  const partners = section.data?.partners || [];
  if (partners.length === 0) return null;

  return (
    <section className="border-y border-slate-100 bg-white py-10">
      <div className="sg-container">
        {section.title && (
          <h2 className="mb-6 text-center text-xs font-extrabold uppercase tracking-wider text-slate-400">
            {section.title}
          </h2>
        )}
        <div className="grid grid-cols-2 items-center gap-4 sm:grid-cols-3 md:grid-cols-6">
          {partners.map((p: { id: number; name: string; logo?: string; url?: string }) => (
            <div
              key={p.id}
              className="flex h-16 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/50 px-4"
            >
              {p.logo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={p.logo} alt={p.name} className="max-h-9 w-auto object-contain grayscale transition hover:grayscale-0" />
              ) : (
                <span className="text-xs font-extrabold text-slate-700">{p.name}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 11. NEWSLETTER */
function NewsletterSection({ section }: { section: HomepageSectionEntry }) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiResponse>("/newsletter/subscribe", { email });
      await notifySuccess(tr("Subscribed"), res.data.message || tr("You are now subscribed."));
      setEmail("");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white py-12">
      <div className="sg-container">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-slate-200 bg-slate-50/70 p-7 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Mail className="h-4 w-4" />
              <span>{tr("Newsletter & Exclusive Offers")}</span>
            </div>
            <h2 className="mt-1 text-xl font-black text-slate-950">
              {section.title || tr("Get Early Access to Flash Drops & New Arrivals")}
            </h2>
            {section.subtitle && <p className="mt-0.5 text-xs text-slate-500">{section.subtitle}</p>}
          </div>

          <form onSubmit={onSubmit} className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tr("Enter your email address")}
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{submitting ? tr("Sending...") : tr("Subscribe")}</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
