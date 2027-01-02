"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  ChevronRight,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Quote,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
  Wrench,
  Zap,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductCard3DDemo } from "@/components/product/ProductCard3DDemo";
import {
  BrandPartnersBand,
  CouponSpotlightBand,
  FlashDealsBand,
  getDensityGridClass,
  getMotionIntensity,
  HeroSlidesCarouselBand,
  NewsletterBand,
  CategoryWiseProductShowcaseBands,
  PromoAndLevelBannersBand,
  TestimonialsBand,
  WholesaleAndGroupShowcaseBands,
  WholesaleB2bCtaBand,
  WhyTrustPillarsBand,
  type HomepagePartnerItem,
  type HomepageThemeVariant,
} from "@/components/storefront/HomepageSharedBands";
import {
  FlyTowardsYouSection,
  PageTurnDeckSection,
} from "@/components/storefront/HomepageCinematicScrollSections";
import { ShopByCategorySection } from "@/components/storefront/ShopByCategorySection";
import {
  AnimatedSectionHeader,
  CoordinatedPillarItem,
  CurtainClipReveal,
  DepthBlurTestimonialItem,
  DiagonalWaveItem,
  HeroParallaxStage,
  MaskedWordReveal,
  PerspectiveUnfoldItem,
  ScrollProgressHairline,
  ScrubbedDriftSection,
  ShowcaseStageElevation,
  SplitConvergenceBanners,
} from "@/components/storefront/HomepageScrollChoreography";
import {
  DEMO_BRANDS,
  toDemoCategories,
  toDemoProductCards,
} from "@/lib/homepage-demo-data";
import type { BootstrapData, CategoryItem, HomepageSectionEntry, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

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

  const hpSettings = (bootstrap?.website?.homepage_settings || {}) as Record<string, unknown>;
  const featuredLimit = Number(hpSettings.featured_products_limit) || 12;
  const bestSellingLimit = Number(hpSettings.best_selling_limit) || 8;

  const heroSection = byKey.get("hero");
  const heroSlides = ((heroSection?.data as { slides?: HeroSlide[] } | undefined)?.slides || []) as HeroSlide[];
  const leadSlide: HeroSlide = heroSlides[0] || {
    badge: tr("CURATED MULTI-VENDOR MARKETPLACE"),
    title: tr("Discover Electronics, Fashion & Everyday Essentials"),
    desc: tr("Shop verified brands and independent sellers with fast tracked delivery and secure checkout."),
    cta1_label: tr("Shop Catalog"),
    cta1_url: "/search",
    cta2_label: tr("Browse Categories"),
    cta2_url: "/categories",
  };

  const rawCategories =
    hpSettings.show_featured_categories === false
      ? []
      : (
          ((byKey.get("categories")?.data as { categories?: CategoryItem[] } | undefined)?.categories) ||
          bootstrap?.mega_categories ||
          []
        ).slice(0, 12);

  const rawFeatured = (
    ((byKey.get("featured_products")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
  ).slice(0, featuredLimit);

  const rawBestSelling =
    hpSettings.show_best_selling === false
      ? []
      : (
          ((byKey.get("best_selling")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
        ).slice(0, bestSellingLimit);

  const rawNewArrivals =
    hpSettings.show_new_arrivals === false
      ? []
      : (
          ((byKey.get("new_arrivals")?.data as { products?: ProductCardItem[] } | undefined)?.products) ||
          (hpSettings.show_flash_deals === false
            ? []
            : ((byKey.get("wholesale_deals")?.data as { products?: ProductCardItem[] } | undefined)?.products)) ||
          []
        ).slice(0, featuredLimit);

  const rawBrands = hpSettings.show_top_brands === false ? [] : (bootstrap?.brands || []).slice(0, 12);

  const demoProducts = toDemoProductCards(isArabic);
  const categories =
    hpSettings.show_featured_categories === false
      ? []
      : rawCategories.length > 0
        ? rawCategories
        : isPreview
          ? toDemoCategories(isArabic)
          : [];
  const featuredProducts = rawFeatured.length > 0 ? rawFeatured : isPreview ? demoProducts : [];
  const bestSelling =
    hpSettings.show_best_selling === false
      ? []
      : rawBestSelling.length > 0
        ? rawBestSelling
        : isPreview
          ? demoProducts.slice(2, 8)
          : [];
  const newArrivals =
    hpSettings.show_new_arrivals === false
      ? []
      : rawNewArrivals.length > 0
        ? rawNewArrivals
        : isPreview
          ? demoProducts.slice(0, 6)
          : [];
  const brands =
    hpSettings.show_top_brands === false
      ? []
      : rawBrands.length > 0
        ? rawBrands
        : isPreview
          ? DEMO_BRANDS
          : [];
  const testimonials =
    hpSettings.show_testimonials === false
      ? []
      : (
          ((byKey.get("testimonials")?.data as {
            testimonials?: Array<{ id: number; author_name: string; company?: string; role?: string; quote: string; rating?: number }>;
          } | undefined)?.testimonials) || []
        );

  const partners = (
    ((byKey.get("partners")?.data as { partners?: HomepagePartnerItem[] } | undefined)?.partners) || []
  );

  const flashDeals =
    hpSettings.show_flash_deals === false
      ? []
      : (
          ((byKey.get("wholesale_deals")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
        ).slice(0, featuredLimit);

  return {
    leadSlide,
    categories,
    featuredProducts,
    bestSelling,
    newArrivals,
    flashDeals,
    brands,
    testimonials,
    partners,
    hpSettings,
  };
}

/**
 * PRESERVED FOR ACTIVE `metro` HOMEPAGE ONLY (Quality Rule 10: metro must not visibly change).
 */
function StorefrontSharedLowerSections({ isArabic: _isArabic }: { isArabic: boolean }) {
  return (
    <div className="sg-container mt-10 space-y-8 overflow-x-clip">
      <SplitConvergenceBanners
        leftCard={
          <Link
            href="/flash-deals"
            className="flex h-full items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[var(--sg-red)] to-[#991B1B] p-6 text-white transition hover:opacity-95"
          >
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-white/80">
                {tr("SEASONAL TECH & FASHION DEALS")}
              </span>
              <h3 className="mt-1 text-xl font-black">
                {tr("Up to 40% Off Electronics & Fashion")}
              </h3>
              <p className="mt-1 text-xs text-white/85">{tr("Apple • Samsung • Sony • Nike • Dyson")}</p>
            </div>
            <span className="shrink-0 rounded-xl bg-white px-4 py-2 text-xs font-black text-[var(--sg-red)]">
              {tr("Shop Deals")}
            </span>
          </Link>
        }
        rightCard={
          <Link
            href="/search"
            className="flex h-full items-center justify-between gap-4 rounded-2xl bg-[#111111] p-6 text-white transition hover:bg-slate-900"
          >
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                {tr("BANGLADESH & WORLDWIDE DELIVERY")}
              </span>
              <h3 className="mt-1 text-xl font-black">
                {tr("Express Delivery Across 64 Districts & Global")}
              </h3>
              <p className="mt-1 text-xs text-white/75">
                {tr("Pay with bKash, Nagad, SSLCommerz, Stripe or PayPal")}
              </p>
            </div>
            <span className="shrink-0 rounded-xl bg-[var(--sg-red)] px-4 py-2 text-xs font-black text-white">
              {tr("Explore Now")}
            </span>
          </Link>
        }
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[var(--sg-red)]" />
            <h2 className="text-base font-black text-slate-900">
              {tr("Why Shop with MarketHub")}
            </h2>
          </div>
          <Link href="/sellers" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
            {tr("Verified Sellers")}
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              id: "bd-express",
              badge: tr("Bangladesh · 64 Districts"),
              rating: "4.9",
              title: tr("Fast Doorstep Delivery"),
              desc: tr("Same-day Dhaka metro dispatch & nationwide courier tracking"),
            },
            {
              id: "global-ship",
              badge: tr("International · DHL Express"),
              rating: "4.9",
              title: tr("Worldwide Shipping & Multi-Currency"),
              desc: tr("Switch seamlessly between BDT (৳) and USD ($) at checkout"),
            },
            {
              id: "secure-pay",
              badge: tr("100% Buyer Protection"),
              rating: "5.0",
              title: tr("Authentic Brands & Flexible Payments"),
              desc: tr("bKash, Nagad, SSLCommerz, Cash on Delivery, Stripe & PayPal"),
            },
          ].map((item, idx) => (
            <CoordinatedPillarItem key={item.id} index={idx}>
              <div className="h-full rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                    {item.badge}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {item.rating}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-extrabold text-slate-900">{item.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{item.desc}</p>
              </div>
            </CoordinatedPillarItem>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center gap-2">
          <Quote className="h-4 w-4 text-[var(--sg-red)]" />
          <h2 className="text-base font-black text-slate-900">
            {tr("Trusted by Shoppers in Bangladesh & Worldwide")}
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              id: 1,
              rating: 5,
              quote: tr("Ordered Sony WH-1000XM5 headphones and a Logitech mouse — delivered inside Dhaka in under 24 hours with official warranty seal."),
              author: "Tanvir Ahmed",
              role: tr("Verified Buyer · Dhaka, Bangladesh"),
            },
            {
              id: 2,
              rating: 5,
              quote: tr("Super smooth checkout with bKash and Cash on Delivery. My Dyson and Philips kitchen appliances arrived safely packed."),
              author: "Nusrat Jahan",
              role: tr("Verified Buyer · Chattogram, Bangladesh"),
            },
            {
              id: 3,
              rating: 5,
              quote: tr("Seamless international USD checkout with Stripe and fast DHL Express tracking. Great multi-vendor selection and genuine brands."),
              author: "Liam Chen",
              role: tr("International Buyer · Singapore"),
            },
          ].map((t, idx) => (
            <DepthBlurTestimonialItem key={t.id} index={idx}>
              <div className="h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex gap-0.5 text-amber-400">
                  {Array.from({ length: t.rating }).map((_, starIdx) => (
                    <Star key={starIdx} className="h-3.5 w-3.5 fill-amber-400" />
                  ))}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-xs font-extrabold text-slate-900">{t.author}</p>
                  <p className="text-[11px] text-slate-500">{t.role}</p>
                </div>
              </div>
            </DepthBlurTestimonialItem>
          ))}
        </div>
      </section>

      <CurtainClipReveal>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#111111] p-6 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--sg-red)]">
              <Mail className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black">
                {tr("Subscribe for Exclusive Deals & New Arrivals")}
              </h3>
              <p className="text-xs text-white/70">
                {tr("Weekly flash deals and curated brand drops across Bangladesh & worldwide.")}
              </p>
            </div>
          </div>
          <Link
            href="/contact"
            className="rounded-xl bg-[var(--sg-red)] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[var(--sg-red-dark)]"
          >
            {tr("Subscribe Now")}
          </Link>
        </section>
      </CurtainClipReveal>
    </div>
  );
}

/**
 * MODERN LOWER BAND FOR REDESIGNED TEMPLATES (`classic`, `minima`, `megamart`, `reclassic`):
 * Uses real DB testimonials only (zero invented quotes) and live newsletter subscription.
 */
function ModernCommerceLowerSections({
  hpSettings,
  testimonials,
  partners = [],
  flashDeals = [],
  categoryShowcaseSection = null,
  allSections = [],
  themeVariant = "classic",
}: {
  hpSettings: Record<string, unknown>;
  testimonials: Array<{ id: number; author_name: string; company?: string; role?: string; quote: string; rating?: number }>;
  partners?: HomepagePartnerItem[];
  flashDeals?: ProductCardItem[];
  categoryShowcaseSection?: HomepageSectionEntry | null;
  allSections?: HomepageSectionEntry[];
  themeVariant?: HomepageThemeVariant;
}) {
  return (
    <div className="space-y-4">
      <HeroSlidesCarouselBand hpSettings={hpSettings} />
      <FlashDealsBand products={flashDeals} hpSettings={hpSettings} />
      <PromoAndLevelBannersBand hpSettings={hpSettings} includePrimaryDual />
      <CategoryWiseProductShowcaseBands
        section={categoryShowcaseSection}
        hpSettings={hpSettings}
      />
      <WholesaleAndGroupShowcaseBands sections={allSections} themeVariant={themeVariant} />
      <CouponSpotlightBand hpSettings={hpSettings} />
      <WhyTrustPillarsBand hpSettings={hpSettings} />
      <WholesaleB2bCtaBand hpSettings={hpSettings} />
      <BrandPartnersBand partners={partners} hpSettings={hpSettings} />
      <TestimonialsBand testimonials={testimonials} hpSettings={hpSettings} />
      <NewsletterBand hpSettings={hpSettings} />
    </div>
  );
}

function PreviewNoticeBar({ template }: { template: string; isArabic: boolean }) {
  return (
    <div className="border-b border-white/10 bg-slate-950 text-white">
      <div className="sg-container flex flex-wrap items-center justify-between gap-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span className="font-bold">
            {tr("Live Template Preview: {template}", { template: template.toUpperCase() })}
          </span>
        </div>
        <Link
          href="/admin/website/select-homepage"
          className="rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-slate-100"
        >
          {tr("Back to Select Homepage")}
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
  const router = useRouter();
  const [quickQuery, setQuickQuery] = useState("");
  const {
    leadSlide,
    categories,
    featuredProducts,
    bestSelling,
    newArrivals,
    flashDeals,
    brands,
    testimonials,
    partners,
    hpSettings,
  } = extractSectionsData(sections, bootstrap, isArabic, isPreview);
  const densityGridCls = getDensityGridClass(hpSettings.product_grid_density);
  const motionIntensity = getMotionIntensity(hpSettings);

  const trustItems = [
    { icon: ShieldCheck, title: tr("Authentic Marketplace"), sub: tr("Vetted brands & sellers") },
    { icon: Truck, title: tr("Fast Tracked Delivery"), sub: tr("Nationwide & global shipping") },
    { icon: Store, title: tr("Retail & Bulk Ready"), sub: tr("Tiered pricing & RFQ desk") },
    { icon: Award, title: tr("Encrypted Checkout"), sub: tr("bKash, Nagad, cards & PayPal") },
  ];

  // ===========================================================================
  // TEMPLATE 4: MEGAMART SUPERSTORE
  // ===========================================================================
  if (template === "megamart") {
    const dealProduct = featuredProducts[0] || bestSelling[0];
    return (
      <div className="bg-slate-100 pb-16" data-homepage-layout="megamart">
        {showPreviewBar && <PreviewNoticeBar template="megamart" isArabic={isArabic} />}
        <div className="sg-container space-y-8 pt-6">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Left Categories Sidebar */}
            <aside className="hidden flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-3 lg:flex">
              <div className="flex items-center gap-2 bg-slate-950 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-white">
                <Layers className="h-4 w-4 text-amber-400" />
                {tr("Shop Departments")}
              </div>
              <div className="flex-1 divide-y divide-slate-100">
                {categories.slice(0, 8).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/category/${cat.slug}`}
                    className="flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-950"
                  >
                    <span className="truncate">{cat.name}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  </Link>
                ))}
              </div>
            </aside>

            {/* Center Campaign Hero */}
            <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-8 text-white shadow-sm lg:col-span-6">
              <div className="max-w-lg space-y-3">
                <span className="inline-flex rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black uppercase text-slate-950">
                  {leadSlide.badge || tr("MEGAMART SUPERSTORE")}
                </span>
                <h1 className="text-2xl font-black leading-tight sm:text-3xl">{leadSlide.title}</h1>
                <p className="text-sm text-slate-300">{leadSlide.desc}</p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={leadSlide.cta1_url || "/search"}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-slate-950 transition hover:bg-slate-100 active:scale-[0.97]"
                >
                  {leadSlide.cta1_label || tr("Shop Now")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/flash-deals"
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/25"
                >
                  {tr("Today's Deals")}
                </Link>
              </div>
            </div>

            {/* Right Spotlight Deal Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-600">
                  <Zap className="h-3 w-3" />
                  {tr("Deal of the Day")}
                </span>
                <Link href="/flash-deals" className="text-[11px] font-bold text-slate-900 hover:underline">
                  {tr("View All")}
                </Link>
              </div>
              {dealProduct ? (
                <EcomerceNextProductCard product={dealProduct} />
              ) : (
                <div className="flex flex-1 items-center justify-center rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                  {tr("Explore live marketplace flash deals")}
                </div>
              )}
            </div>
          </div>

          {featuredProducts.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-black text-slate-950">{tr("Featured Marketplace Products")}</h2>
                <Link href="/search" className="text-xs font-bold text-slate-900 hover:underline">
                  {tr("View All Products")}
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {featuredProducts.slice(0, 8).map((p) => (
                  <EcomerceNextProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}

          {hpSettings.show_best_selling !== false && bestSelling.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-black text-slate-950">{tr("Best Sellers")}</h2>
                <Link href="/search?sort_by=best-selling" className="text-xs font-bold text-slate-900 hover:underline">
                  {tr("See More")}
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {bestSelling.slice(0, 8).map((p) => (
                  <EcomerceNextProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </div>
        <ModernCommerceLowerSections
        categoryShowcaseSection={sections.find((s) => s.key === "category_product_showcase") || null}
          allSections={sections}
          themeVariant={template}
          hpSettings={hpSettings}
          testimonials={testimonials}
          partners={partners}
          flashDeals={flashDeals}
        />
      </div>
    );
  }

  // ===========================================================================
  // TEMPLATE 2: METRO — ACTIVE HOMEPAGE (STRICTLY PRESERVED UNCHANGED!)
  // ===========================================================================
  if (template === "metro") {
    return (
      <div
        className="bg-white pb-16 overflow-x-clip"
        data-homepage-layout="metro"
        data-motion-intensity={motionIntensity}
      >
        <ScrollProgressHairline />
        {showPreviewBar && <PreviewNoticeBar template="metro" isArabic={isArabic} />}
        <div className="sg-container pt-6 space-y-10">
          <HeroParallaxStage
            leftBgImage="https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=85"
            leftBgAlt={tr("MarketHub Curated Marketplace")}
            leftContent={
              <>
                <div className="relative z-10 max-w-xl space-y-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-zinc-950">
                    {tr("BANGLADESH & GLOBAL MARKETPLACE")}
                  </span>
                  <MaskedWordReveal
                    text={tr("Discover Electronics, Fashion & Everyday Essentials")}
                    className="text-3xl sm:text-5xl font-black leading-[1.08] tracking-tight"
                  />
                  <p className="text-sm sm:text-base text-zinc-200/90 max-w-lg">
                    {tr("Curated brands and verified sellers with fast doorstep delivery across Bangladesh and worldwide shipping.")}
                  </p>
                </div>

                <div className="relative z-10 mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    href="/search"
                    className="rounded-full bg-amber-400 px-6 py-3 text-xs font-black uppercase tracking-wider text-zinc-950 shadow-lg transition hover:bg-amber-300"
                  >
                    {tr("Explore Catalog")}
                  </Link>
                  <Link
                    href="/flash-deals"
                    className="rounded-full border border-white/30 bg-white/10 px-6 py-3 text-xs font-black uppercase tracking-wider text-white backdrop-blur-md transition hover:bg-white/20"
                  >
                    {tr("Today's Flash Deals")}
                  </Link>
                </div>
              </>
            }
            rightContent={
              <>
                <Link
                  href="/flash-deals"
                  className="group relative overflow-hidden rounded-3xl bg-zinc-900 p-6 text-white flex flex-col justify-between min-h-[180px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/homepage/promo-flash.jpg"
                    alt={tr("Tech & Audio Flash Offers")}
                    loading="eager"
                    decoding="async"
                    onError={(e) => {
                      if (!e.currentTarget.src.endsWith("/images/homepage/promo-flash.svg")) {
                        e.currentTarget.src = "/images/homepage/promo-flash.svg";
                      }
                    }}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/40 to-zinc-950/20" />
                  <span className="relative z-10 inline-flex w-fit items-center gap-1.5 rounded-full bg-rose-500 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                    {tr("LIVE SHOWCASE · FLASH DEALS")}
                  </span>
                  <div className="relative z-10">
                    <h2 className="text-xl font-black leading-tight">
                      {tr("Tech & Audio Flash Offers")}
                    </h2>
                    <p className="mt-1 text-xs text-white/80">
                      {tr("Up to 40% off Sony, Apple, Bose & more")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/categories"
                  className="group relative overflow-hidden rounded-3xl bg-zinc-900 p-6 text-white flex flex-col justify-between min-h-[180px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/homepage/promo-home.jpg"
                    alt={tr("New Season Fashion & Home")}
                    loading="eager"
                    decoding="async"
                    onError={(e) => {
                      if (!e.currentTarget.src.endsWith("/images/homepage/hero-home.svg")) {
                        e.currentTarget.src = "/images/homepage/hero-home.svg";
                      }
                    }}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-65 transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/35 to-transparent" />
                  <span className="relative z-10 inline-flex w-fit rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-zinc-950">
                    {tr("NEW SEASON DROPS")}
                  </span>
                  <div className="relative z-10">
                    <h2 className="text-xl font-black leading-tight">
                      {tr("Fashion, Sneakers & Home")}
                    </h2>
                    <p className="mt-1 text-xs text-white/85">
                      {tr("Shop Nike, Adidas, Zara & Dyson")}
                    </p>
                  </div>
                </Link>
              </>
            }
          />

          {categories.length > 0 && (
            <ShopByCategorySection categories={categories} isArabic={isArabic} />
          )}

          {featuredProducts.length > 0 && (
            <section>
              <AnimatedSectionHeader
                title={tr("Featured Products")}
                action={
                  <Link href="/search" className="text-xs font-bold text-[var(--sg-red)]">
                    {tr("View All")}
                  </Link>
                }
              />
              <div className={densityGridCls}>
                {featuredProducts.slice(0, 10).map((p, idx) => (
                  <DiagonalWaveItem key={p.id} index={idx}>
                    <EcomerceNextProductCard product={p} />
                  </DiagonalWaveItem>
                ))}
              </div>
            </section>
          )}

          {hpSettings.show_best_selling !== false && (bestSelling.length > 0 || featuredProducts.length > 5) && (
            <ScrubbedDriftSection>
              <AnimatedSectionHeader
                title={tr("Trending & Best Sellers")}
                action={
                  <Link href="/flash-deals" className="text-xs font-bold text-[var(--sg-red)]">
                    {tr("Shop Flash Deals")}
                  </Link>
                }
              />
              <div className={densityGridCls}>
                {(bestSelling.length > 0 ? bestSelling : featuredProducts.slice(5, 15)).map((p) => (
                  <EcomerceNextProductCard key={`trend-${p.id}`} product={p} />
                ))}
              </div>
            </ScrubbedDriftSection>
          )}

          {hpSettings.show_new_arrivals !== false && (newArrivals.length > 0 || featuredProducts.length > 10) && (
            <section>
              <AnimatedSectionHeader
                title={tr("New Arrivals")}
                action={
                  <Link href="/search?sort=newest" className="text-xs font-bold text-[var(--sg-red)]">
                    {tr("Explore More")}
                  </Link>
                }
              />
              <div className={densityGridCls}>
                {(newArrivals.length > 0 ? newArrivals : featuredProducts.slice(10, 20)).map((p, idx) => (
                  <PerspectiveUnfoldItem key={`new-${p.id}`} index={idx}>
                    <EcomerceNextProductCard product={p} />
                  </PerspectiveUnfoldItem>
                ))}
              </div>
            </section>
          )}
        </div>

        <HeroSlidesCarouselBand hpSettings={hpSettings} />
        <FlashDealsBand products={flashDeals} hpSettings={hpSettings} />
        <PromoAndLevelBannersBand hpSettings={hpSettings} includePrimaryDual />
      <CategoryWiseProductShowcaseBands
        section={sections.find((s) => s.key === "category_product_showcase")}
        hpSettings={hpSettings}
      />
        <WholesaleAndGroupShowcaseBands sections={sections} themeVariant="metro" />
        <CouponSpotlightBand hpSettings={hpSettings} />

        {(() => {
          const metroCinematic = (hpSettings.metro_cinematic || {}) as {
            enabled?: boolean;
            chapters?: Array<{
              tag?: string;
              title?: string;
              desc?: string;
              cta?: string;
              href?: string;
              image?: string;
              accent?: string;
            }>;
          };
          const metroShowcase = (hpSettings.metro_showcase || {}) as {
            enabled?: boolean;
            badge?: string;
            title?: string;
            subtitle?: string;
            theme?: "dark" | "light";
            source?: "all" | "featured" | "best_selling" | "new_arrivals";
            limit?: number;
            show_theme_toggle?: boolean;
            cta_label?: string;
            cta_url?: string;
          };
          const showcaseCatalog =
            metroShowcase.source === "featured"
              ? featuredProducts
              : metroShowcase.source === "best_selling"
                ? bestSelling
                : metroShowcase.source === "new_arrivals"
                  ? newArrivals
                  : [...featuredProducts, ...bestSelling, ...newArrivals];

          return (
            <>
              {metroCinematic.enabled !== false && (
                <div className="mt-12">
                  <FlyTowardsYouSection chapters={metroCinematic.chapters} />
                </div>
              )}

              {metroShowcase.enabled !== false && (
                <ShowcaseStageElevation className="mt-0">
                  <ProductCard3DDemo
                    catalogProducts={showcaseCatalog}
                    defaultTheme={metroShowcase.theme === "light" ? "light" : "dark"}
                    badge={metroShowcase.badge || tr("CURATED FLAGSHIP PICKS")}
                    title={metroShowcase.title || tr("3D Product Showcase")}
                    subtitle={
                      metroShowcase.subtitle ||
                      tr("Interactive real-catalog showcase — hover any product to inspect in 3D depth")
                    }
                    limit={Number(metroShowcase.limit) || 5}
                    showThemeToggle={metroShowcase.show_theme_toggle !== false}
                    ctaLabel={metroShowcase.cta_label || tr("Explore Full Catalog")}
                    ctaUrl={metroShowcase.cta_url || "/search"}
                  />
                </ShowcaseStageElevation>
              )}
            </>
          );
        })()}

        <PageTurnDeckSection />

        <BrandPartnersBand partners={partners} hpSettings={hpSettings} />
        <WhyTrustPillarsBand hpSettings={hpSettings} />
        <WholesaleB2bCtaBand hpSettings={hpSettings} />
        <TestimonialsBand testimonials={testimonials} hpSettings={hpSettings} />
        <NewsletterBand hpSettings={hpSettings} />
        <StorefrontSharedLowerSections isArabic={isArabic} />
      </div>
    );
  }

  // ===========================================================================
  // TEMPLATE 3: MINIMA EDITORIAL
  // ===========================================================================
  if (template === "minima") {
    return (
      <div className="bg-white pb-20" data-homepage-layout="minima">
        {showPreviewBar && <PreviewNoticeBar template="minima" isArabic={isArabic} />}
        <div className="sg-container space-y-16 pt-10">
          <section className="rounded-3xl border border-slate-200/80 bg-[#F9F9F7] px-6 py-16 text-center sm:py-20">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-bold text-slate-700">
              <Sparkles className="h-3.5 w-3.5 text-slate-900" />
              {leadSlide.badge || tr("Curated Editorial Storefront")}
            </span>
            <h1 className="mx-auto mt-5 max-w-2xl text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">
              {leadSlide.title}
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {leadSlide.desc}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={leadSlide.cta1_url || "/search"}
                className="rounded-full bg-slate-950 px-7 py-3 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.97]"
              >
                {leadSlide.cta1_label || tr("Explore Catalog")}
              </Link>
              <Link
                href="/categories"
                className="rounded-full border border-slate-300 bg-white px-7 py-3 text-sm font-bold text-slate-900 transition hover:border-slate-950"
              >
                {tr("Browse Departments")}
              </Link>
            </div>
          </section>

          {featuredProducts.length > 0 && (
            <section>
              <div className="mb-8 text-center">
                <h2 className="text-2xl font-black tracking-tight text-slate-950">
                  {tr("Curated Marketplace Selection")}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {tr("Thoughtfully selected products with real-time stock and fast delivery")}
                </p>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {featuredProducts.slice(0, 6).map((p) => (
                  <EcomerceNextProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}

          {hpSettings.show_top_brands !== false && brands.length > 0 && (
            <section className="border-y border-slate-100 py-10">
              <p className="mb-6 text-center text-xs font-bold uppercase tracking-widest text-slate-400">
                {tr("Featured Marketplace Brands")}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {brands.slice(0, 10).map((b) => (
                  <Link
                    key={b.id}
                    href={`/brand/${b.slug}`}
                    className="rounded-full border border-slate-200 px-5 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-950 hover:text-slate-950"
                  >
                    {b.name}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
        <ModernCommerceLowerSections
        categoryShowcaseSection={sections.find((s) => s.key === "category_product_showcase") || null}
          allSections={sections}
          themeVariant={template}
          hpSettings={hpSettings}
          testimonials={testimonials}
          partners={partners}
          flashDeals={flashDeals}
        />
      </div>
    );
  }

  // ===========================================================================
  // TEMPLATE 1 (CLASSIC RETAIL) & TEMPLATE 5 (RE-CLASSIC BOLD)
  // ===========================================================================
  const isReclassic = template === "reclassic";
  return (
    <div className={isReclassic ? "bg-white pb-16" : "bg-slate-50 pb-16"} data-homepage-layout={template}>
      {showPreviewBar && <PreviewNoticeBar template={template} isArabic={isArabic} />}

      <section className={isReclassic ? "bg-slate-950 py-12 text-white" : "pt-6"}>
        <div className="sg-container">
          <div
            className={`grid items-center gap-6 lg:grid-cols-12 ${
              isReclassic
                ? ""
                : "rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 p-8 text-white shadow-sm sm:p-10"
            }`}
          >
            <div className={isReclassic ? "space-y-4 lg:col-span-7" : "space-y-4 lg:col-span-8"}>
              <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-amber-300">
                {leadSlide.badge || (isReclassic ? tr("RE-CLASSIC BOLD COMMERCE") : tr("CLASSIC RETAIL MARKETPLACE"))}
              </span>
              <h1 className="text-2xl font-black leading-tight sm:text-4xl">{leadSlide.title}</h1>
              <p className="max-w-xl text-sm text-slate-300">{leadSlide.desc}</p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={leadSlide.cta1_url || "/search"}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-slate-950 transition hover:bg-slate-100 active:scale-[0.97]"
                >
                  {leadSlide.cta1_label || tr("Shop Now")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={leadSlide.cta2_url || "/categories"}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/20"
                >
                  {leadSlide.cta2_label || tr("Browse Categories")}
                </Link>
              </div>
            </div>

            {isReclassic && (
              <div className="rounded-2xl bg-white p-6 text-slate-900 shadow-2xl lg:col-span-5">
                <div className="mb-3 flex items-center gap-2">
                  <Search className="h-5 w-5 text-slate-950" />
                  <h2 className="text-sm font-black uppercase tracking-wide">
                    {tr("Instant Catalog & Deal Finder")}
                  </h2>
                </div>
                <p className="mb-4 text-xs text-slate-500">
                  {tr("Jump directly to verified products, flash offers, or submit a bulk inquiry.")}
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
                  className="space-y-2.5"
                >
                  <input
                    type="text"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder={tr("Search products, brands, or SKU...")}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-medium text-slate-900 focus:border-slate-950 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-slate-950 py-2.5 text-center text-xs font-extrabold text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
                  >
                    {tr("Search Storefront")}
                  </button>
                  <Link
                    href="/flash-deals"
                    className="block w-full rounded-xl border border-slate-200 py-2.5 text-center text-xs font-extrabold text-slate-800 transition hover:bg-slate-50"
                  >
                    {tr("Browse Flash Deals")}
                  </Link>
                </form>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4-Pillar Trust Strip */}
      {hpSettings.show_trust_bar !== false && (
        <section className={isReclassic ? "bg-indigo-600 py-4 text-white" : "sg-container mt-6"}>
          <div className={isReclassic ? "sg-container grid gap-4 sm:grid-cols-2 lg:grid-cols-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-4"}>
            {trustItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className={
                    isReclassic
                      ? "flex items-center gap-3"
                      : "flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                  }
                >
                  <Icon className={`h-5 w-5 shrink-0 ${isReclassic ? "text-white" : "text-slate-950"}`} />
                  <div>
                    <p className={`text-xs font-extrabold ${isReclassic ? "text-white" : "text-slate-900"}`}>{item.title}</p>
                    <p className={`text-[11px] ${isReclassic ? "text-white/80" : "text-slate-500"}`}>{item.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="sg-container mt-8 space-y-8">
        {hpSettings.show_featured_categories !== false && categories.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-slate-950">{tr("Shop by Category")}</h2>
              <Link href="/categories" className="text-xs font-bold text-slate-900 hover:underline">
                {tr("All Categories")}
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {categories.slice(0, 6).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  className="group flex flex-col items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-center transition hover:border-slate-950 hover:bg-white"
                >
                  {(cat.icon || cat.banner) && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={cat.icon || cat.banner || ""}
                      alt={cat.name}
                      className="h-10 w-10 rounded-lg object-cover"
                    />
                  )}
                  <p className="w-full truncate text-xs font-bold text-slate-900">{cat.name}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {featuredProducts.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-slate-950">{tr("Featured Products")}</h2>
              <Link href="/search" className="text-xs font-bold text-slate-900 hover:underline">
                {tr("View All")}
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {featuredProducts.slice(0, 8).map((p) => (
                <EcomerceNextProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}

        {hpSettings.show_best_selling !== false && (bestSelling.length > 0 || newArrivals.length > 0) && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-slate-950">{tr("Best Selling Products")}</h2>
              <Link href="/search?sort_by=best-selling" className="text-xs font-bold text-slate-900 hover:underline">
                {tr("See More")}
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {(bestSelling.length > 0 ? bestSelling : newArrivals).slice(0, 8).map((p) => (
                <EcomerceNextProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>

      <ModernCommerceLowerSections
        categoryShowcaseSection={sections.find((s) => s.key === "category_product_showcase") || null}
        allSections={sections}
        themeVariant={template}
        hpSettings={hpSettings}
        testimonials={testimonials}
        partners={partners}
        flashDeals={flashDeals}
      />
    </div>
  );
}
