"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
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
  Pause,
  Play,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
  Zap,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { toArabicDigits } from "@/lib/utils";
import {
  CategoryWiseProductShowcaseBands,
  PromoAndLevelBannersBand,
  WholesaleAndGroupShowcaseBands,
  WholesaleB2bCtaBand,
} from "@/components/storefront/HomepageSharedBands";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShadcnBadge } from "@/components/ui/shadcn-badge";
import { ShadcnButton } from "@/components/ui/shadcn-button";
import {
  DEMO_BRANDS,
  toDemoCategories,
  toDemoProductCards,
} from "@/lib/homepage-demo-data";
import type { ApiResponse, BootstrapData, CategoryItem, HomepageSectionEntry, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

interface MotionHomepageProps {
  sections: HomepageSectionEntry[];
  bootstrap: BootstrapData | null;
  isArabic: boolean;
  isPreview?: boolean;
  showPreviewBar?: boolean;
  eagerReveal?: boolean;
}

type ShowcaseTab = "featured" | "best_selling" | "new_arrivals" | "wholesale";

const EASE_OUT_EXPO: [number, number, number, number] = [0.23, 1, 0.32, 1];
const FALLBACK_HERO_IMG =
  "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=85";

function PartnerLogoTile({ partner }: { partner: { id: number; name: string; logo?: string } }) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div className="flex h-14 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 text-center">
      {partner.logo && !imgFailed ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={partner.logo}
          alt={partner.name}
          onError={() => setImgFailed(true)}
          className="max-h-8 w-auto object-contain grayscale transition hover:grayscale-0"
        />
      ) : (
        <span className="text-xs font-extrabold tracking-tight text-slate-700">{partner.name}</span>
      )}
    </div>
  );
}

export function EcomerceNextMotionHomepage({
  sections,
  bootstrap,
  isArabic,
  isPreview = false,
  showPreviewBar = false,
}: MotionHomepageProps) {
  const router = useRouter();
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroVisualY = useTransform(heroScroll, [0, 1], [0, 32]);

  const DirArrow = isArabic ? ArrowLeft : ArrowRight;
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  const byKey = new Map<string, HomepageSectionEntry>();
  sections.forEach((s) => byKey.set(s.key, s));

  const hpSettings = (bootstrap?.website?.homepage_settings || {}) as Record<string, unknown>;
  const motionIntensity =
    hpSettings.motion_intensity === "reduced"
      ? "reduced"
      : hpSettings.motion_intensity === "subtle"
        ? "subtle"
        : "standard";
  const featuredLimit = Number(hpSettings.featured_products_limit) || 8;
  const bestSellingLimit = Number(hpSettings.best_selling_limit) || 8;

  // Hero configuration connected directly to Homepage Settings Studio
  const heroSection = byKey.get("hero");
  const heroSlides: Array<Record<string, string>> =
    heroSection?.data?.slides?.length > 0
      ? (heroSection?.data?.slides as Array<Record<string, string>>)
      : [
          {
            badge: tr("CURATED MULTI-VENDOR MARKETPLACE"),
            title: tr("Discover Electronics, Fashion & Everyday Essentials"),
            desc: tr("Shop verified brands and independent sellers with fast nationwide and international delivery."),
            cta1_label: tr("Explore Catalog"),
            cta1_url: "/search",
            cta2_label: tr("Browse Categories"),
            cta2_url: "/categories",
            image: FALLBACK_HERO_IMG,
          },
        ];
  const heroStats = heroSection?.data?.stats || { parts_count: 100, brands_count: 24 };
  const [slideIdx, setSlideIdx] = useState(0);
  const [catalogQuery, setCatalogQuery] = useState("");

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => setSlideIdx((i) => (i + 1) % heroSlides.length), 7000);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const leadSlide = heroSlides[slideIdx] || heroSlides[0];
  const motionMediaType: "video" | "image" =
    hpSettings.motion_hero_media_type === "video" ? "video" : "image";
  const motionVideoUrl =
    typeof hpSettings.motion_hero_video_url === "string" ? hpSettings.motion_hero_video_url.trim() : "";
  const motionImageUrl =
    typeof hpSettings.motion_hero_image_url === "string" && hpSettings.motion_hero_image_url.trim()
      ? hpSettings.motion_hero_image_url.trim()
      : leadSlide.image || FALLBACK_HERO_IMG;
  const motionShowSearch = hpSettings.motion_hero_show_search !== false;
  const motionBadge =
    typeof hpSettings.motion_hero_badge === "string" && hpSettings.motion_hero_badge.trim()
      ? hpSettings.motion_hero_badge.trim()
      : leadSlide.badge;
  const motionTitle =
    typeof hpSettings.motion_hero_title === "string" && hpSettings.motion_hero_title.trim()
      ? hpSettings.motion_hero_title.trim()
      : leadSlide.title;
  const motionSubtitle =
    typeof hpSettings.motion_hero_subtitle === "string" && hpSettings.motion_hero_subtitle.trim()
      ? hpSettings.motion_hero_subtitle.trim()
      : leadSlide.desc;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlayingMotion, setIsPlayingMotion] = useState(motionIntensity !== "reduced");
  const [videoFailed, setVideoFailed] = useState(false);

  const toggleHeroPlayback = () => {
    setIsPlayingMotion((prev) => {
      const next = !prev;
      if (videoRef.current) {
        if (next) videoRef.current.play().catch(() => {});
        else videoRef.current.pause();
      }
      return next;
    });
  };

  // Categories
  const categoriesSection = byKey.get("categories");
  const rawCategories: CategoryItem[] =
    hpSettings.show_featured_categories === false
      ? []
      : (categoriesSection?.data?.categories as CategoryItem[] | undefined) ||
        bootstrap?.mega_categories ||
        [];
  const categories =
    hpSettings.show_featured_categories === false
      ? []
      : (rawCategories.length > 0 ? rawCategories : isPreview ? toDemoCategories(isArabic) : []).slice(0, 8);

  // Products
  const demoCards = toDemoProductCards(isArabic);
  const featured = (
    ((byKey.get("featured_products")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
  ).slice(0, featuredLimit);
  const bestSelling =
    hpSettings.show_best_selling === false
      ? []
      : (
          ((byKey.get("best_selling")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
        ).slice(0, bestSellingLimit);
  const newArrivals =
    hpSettings.show_new_arrivals === false
      ? []
      : (
          ((byKey.get("new_arrivals")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
        ).slice(0, featuredLimit);
  const wholesaleDeals =
    hpSettings.show_flash_deals === false
      ? []
      : (
          ((byKey.get("wholesale_deals")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []
        ).slice(0, featuredLimit);

  const [activeTab, setActiveTab] = useState<ShowcaseTab>("featured");
  const tabProducts: Record<ShowcaseTab, ProductCardItem[]> = {
    featured: featured.length > 0 ? featured : isPreview ? demoCards.slice(0, 8) : [],
    best_selling: bestSelling.length > 0 ? bestSelling : isPreview ? demoCards.slice(0, 8) : [],
    new_arrivals: newArrivals.length > 0 ? newArrivals : isPreview ? demoCards.slice(0, 8) : [],
    wholesale: wholesaleDeals.length > 0 ? wholesaleDeals : isPreview ? demoCards.slice(0, 8) : [],
  };

  const tabs: Array<{ id: ShowcaseTab; label: string }> = [
    { id: "featured", label: tr("Featured") },
    ...(hpSettings.show_best_selling !== false ? [{ id: "best_selling" as const, label: tr("Best Selling") }] : []),
    ...(hpSettings.show_new_arrivals !== false ? [{ id: "new_arrivals" as const, label: tr("New Arrivals") }] : []),
    ...(hpSettings.show_flash_deals !== false ? [{ id: "wholesale" as const, label: tr("Flash Deals") }] : []),
  ];

  // Brands
  type MotionBrandItem = { id: number; name: string; slug: string; logo?: string | null; products_count?: number };
  const rawBrands: MotionBrandItem[] =
    hpSettings.show_top_brands === false
      ? []
      : (byKey.get("parts_manufacturers")?.data?.brands as MotionBrandItem[] | undefined) ||
        (bootstrap?.brands as MotionBrandItem[] | undefined) ||
        [];
  const brands: MotionBrandItem[] =
    hpSettings.show_top_brands === false
      ? []
      : (rawBrands.length > 0 ? rawBrands : isPreview ? (DEMO_BRANDS as MotionBrandItem[]) : []).slice(0, 12);

  // Pillars
  const whySection = byKey.get("why_ecomercenext");
  const defaultPillars = [
    { title: tr("Verified Multi-Vendor Brands"), desc: tr("Compare authentic listings across vetted independent sellers and official stores.") },
    { title: tr("Tracked Nationwide & Global Shipping"), desc: tr("Fast dispatch with live courier updates from checkout to doorstep.") },
    { title: tr("Product Authenticity Verification"), desc: tr("Confirm product serial codes and seller credentials before purchase.") },
    { title: tr("Flexible Multi-Currency Checkout"), desc: tr("Seamless support for bKash, Nagad, SSLCommerz, Stripe, and PayPal.") },
  ];
  const pillars: Array<{ title: string; desc: string }> =
    Array.isArray(whySection?.data?.pillars) && whySection.data.pillars.length > 0
      ? (whySection.data.pillars as Array<{ title: string; desc: string }>)
      : defaultPillars;
  const pillarIcons = [ShieldCheck, Truck, QrCode, CheckCircle2];

  // Real DB testimonials & partners ONLY (zero invented quotes)
  const liveTestimonials = (
    (byKey.get("testimonials")?.data?.testimonials as Array<{
      id: number;
      author_name: string;
      company?: string;
      role?: string;
      quote: string;
      rating?: number;
    }>) || []
  );
  const partners = (
    (byKey.get("partners")?.data?.partners as Array<{ id: number; name: string; logo?: string; url?: string }>) || []
  );

  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterLoading, setNewsletterLoading] = useState(false);

  const handleCatalogSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = catalogQuery.trim();
    router.push(q ? `/search?keyword=${encodeURIComponent(q)}` : "/search");
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterLoading(true);
    try {
      const res = await apiClient.post<ApiResponse>("/newsletter/subscribe", { email: newsletterEmail });
      await notifySuccess(tr("Subscribed"), res.data.message || tr("You are now subscribed."));
      setNewsletterEmail("");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setNewsletterLoading(false);
    }
  };

  const couponTitle =
    (typeof hpSettings.coupon_title === "string" && hpSettings.coupon_title) ||
    tr("Unlock Exclusive Member & Seasonal Vouchers");
  const couponSubtitle =
    (typeof hpSettings.coupon_subtitle === "string" && hpSettings.coupon_subtitle) ||
    tr("Apply verified store coupons at checkout for extra savings across top categories.");
  const couponBg =
    (typeof hpSettings.coupon_bg_color === "string" && hpSettings.coupon_bg_color) || "#0F172A";

  return (
    <MotionConfig reducedMotion={motionIntensity === "reduced" ? "always" : "user"}>
      <div className="relative overflow-x-clip bg-white text-slate-950" data-homepage-layout="ecomercenext_motion">
        {/* Scroll-linked top progress indicator */}
        <motion.div
          style={{ scaleX }}
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-indigo-600 via-sky-500 to-emerald-500"
        />

        {showPreviewBar && isPreview && (
          <div className="border-b border-slate-200 bg-slate-950 text-white">
            <div className="sg-container flex flex-wrap items-center justify-between gap-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-extrabold">{tr("Live Template Preview: KINETIC STUDIO — MOTION PRO")}</span>
              </div>
              <Link
                href="/admin/website/select-homepage"
                className="rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-slate-100"
              >
                {tr("Back to Select Homepage")}
              </Link>
            </div>
          </div>
        )}

        {/* 1. KINETIC FULL-BLEED VIDEO / IMAGE HERO */}
        <section
          ref={heroRef}
          className="relative overflow-hidden border-b border-slate-200/70 bg-slate-950 pt-14 pb-20 lg:pt-20 lg:pb-24"
        >
          <div className="absolute inset-0 z-0 overflow-hidden">
            {motionMediaType === "video" && motionVideoUrl && !videoFailed ? (
              <video
                ref={videoRef}
                src={motionVideoUrl}
                poster={motionImageUrl}
                autoPlay
                muted
                loop
                playsInline
                onError={() => setVideoFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <motion.img
                style={motionIntensity === "standard" ? { y: heroVisualY } : undefined}
                src={motionImageUrl}
                alt={motionTitle}
                className="h-full w-full scale-105 object-cover"
              />
            )}

            <div
              style={{
                background:
                  "linear-gradient(112deg, rgba(255,255,255,0.95) 0%, rgba(248,250,252,0.88) 46%, rgba(241,245,249,0.62) 72%, rgba(15,23,42,0.45) 100%)",
              }}
              className="pointer-events-none absolute inset-0"
            />
          </div>

          {motionMediaType === "video" && motionVideoUrl && !videoFailed && (
            <div className="sg-container relative z-20 mb-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={toggleHeroPlayback}
                aria-label={isPlayingMotion ? tr("Pause background video") : tr("Play background video")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-white/90 text-slate-900 shadow-sm backdrop-blur-md transition hover:bg-slate-950 hover:text-white cursor-pointer"
              >
                {isPlayingMotion ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            </div>
          )}

          <div className="sg-container relative z-10 grid items-center gap-10 lg:grid-cols-12">
            <div className={`${motionShowSearch ? "lg:col-span-7" : "lg:col-span-9"} space-y-5`}>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
              >
                <ShadcnBadge variant="default" className="bg-white/90 shadow-xs backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  {motionBadge}
                </ShadcnBadge>
              </motion.div>

              <motion.h1
                key={`title-${slideIdx}-${motionTitle}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.04, ease: EASE_OUT_EXPO }}
                className="text-3xl font-black leading-[1.08] tracking-tight text-slate-950 sm:text-5xl"
              >
                {motionTitle}
              </motion.h1>

              <motion.p
                key={`desc-${slideIdx}-${motionSubtitle}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.08, ease: EASE_OUT_EXPO }}
                className="max-w-xl text-sm font-medium leading-relaxed text-slate-700 sm:text-base"
              >
                {motionSubtitle}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.12, ease: EASE_OUT_EXPO }}
                className="flex flex-wrap items-center gap-3 pt-1"
              >
                <Link
                  href={leadSlide.cta1_url || "/search"}
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-slate-950 px-6 text-sm font-extrabold text-white shadow-lg transition hover:bg-slate-800 active:scale-[0.97]"
                >
                  {leadSlide.cta1_label || tr("Explore Catalog")}
                  <DirArrow className="h-4 w-4" />
                </Link>
                <Link
                  href={leadSlide.cta2_url || "/categories"}
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-slate-300/90 bg-white/90 px-6 text-sm font-bold text-slate-900 shadow-xs backdrop-blur-xs transition hover:border-slate-950 active:scale-[0.97]"
                >
                  <Grid className="h-4 w-4" />
                  {leadSlide.cta2_label || tr("Browse Categories")}
                </Link>
              </motion.div>

              <div className="grid max-w-lg grid-cols-3 gap-3 pt-3">
                <div className="rounded-xl border border-white/80 bg-white/85 px-4 py-3 shadow-sm backdrop-blur-md">
                  <p className="text-xl font-black text-slate-950 sm:text-2xl">
                    {toArabicDigits(`${heroStats.brands_count || 24}+`, isArabic)}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">{tr("Verified Brands")}</p>
                </div>
                <div className="rounded-xl border border-white/80 bg-white/85 px-4 py-3 shadow-sm backdrop-blur-md">
                  <p className="text-xl font-black text-slate-950 sm:text-2xl">{tr("100%")}</p>
                  <p className="text-[11px] font-semibold text-slate-600">{tr("Authentic Catalog")}</p>
                </div>
                <div className="rounded-xl border border-white/80 bg-white/85 px-4 py-3 shadow-sm backdrop-blur-md">
                  <p className="text-xl font-black text-indigo-600 sm:text-2xl">{tr("Express")}</p>
                  <p className="text-[11px] font-semibold text-slate-600">{tr("Tracked Shipping")}</p>
                </div>
              </div>
            </div>

            {motionShowSearch && (
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.42, delay: 0.1, ease: EASE_OUT_EXPO }}
                className="lg:col-span-5"
              >
                <Card className="border-white/80 bg-white/92 shadow-2xl shadow-slate-950/15 backdrop-blur-md">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-white">
                          <Zap className="h-4 w-4" />
                        </span>
                        {tr("Smart Catalog Finder")}
                      </CardTitle>
                      <ShadcnBadge variant="success" className="text-[10px]">
                        {tr("Live Stock")}
                      </ShadcnBadge>
                    </div>
                    <CardDescription>
                      {tr("Search by product name, brand, or SKU for instant availability and pricing.")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3.5">
                    <form onSubmit={handleCatalogSearch} className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={catalogQuery}
                          onChange={(e) => setCatalogQuery(e.target.value)}
                          placeholder={tr("Search headphones, sneakers, skincare...")}
                          className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/80 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-950 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <ShadcnButton type="submit" size="md">
                        {tr("Search")}
                      </ShadcnButton>
                    </form>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      {[
                        { href: "/flash-deals", icon: Tag, label: tr("Flash Deals") },
                        { href: "/categories", icon: Grid, label: tr("All Categories") },
                        { href: "/brands", icon: Award, label: tr("Shop by Brand") },
                        { href: "/sellers", icon: Store, label: tr("Verified Sellers") },
                      ].map((tile) => {
                        const Icon = tile.icon;
                        return (
                          <Link
                            key={tile.href}
                            href={tile.href}
                            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5 font-bold text-slate-700 transition-colors hover:border-slate-900 hover:bg-white hover:text-slate-950"
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0 text-slate-900" />
                            <span className="truncate">{tile.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </div>
        </section>

        {/* 2. FEATURED CATEGORIES */}
        {hpSettings.show_featured_categories !== false && categories.length > 0 && (
          <section className="py-14">
            <div className="sg-container">
              <div className="mb-7 flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-black tracking-tight text-slate-950">
                    {categoriesSection?.title || tr("Shop by Category")}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {tr("Explore curated departments with real-time stock availability.")}
                  </p>
                </div>
                <Link href="/categories" className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900 hover:underline">
                  {tr("All Categories")}
                  <DirChevron className="h-4 w-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {categories.map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/category/${cat.slug}`}
                    className="group overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-slate-950 hover:shadow-md"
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
                      <span className="truncate text-sm font-extrabold text-slate-900">{cat.name}</span>
                      <DirChevron className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-slate-950" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 3. INTERACTIVE TABBED PRODUCT SHOWCASE */}
        <section className="bg-slate-50/70 py-14">
          <div className="sg-container">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-slate-950">
                  {tr("Trending Collections")}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {tr("Switch tabs to explore featured items, best sellers, new arrivals, and flash drops.")}
                </p>
              </div>

              <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs">
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative rounded-xl px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        active ? "text-white" : "text-slate-600 hover:text-slate-950"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="motion-showcase-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-xl bg-slate-950"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                {tabProducts[activeTab].map((product) => (
                  <EcomerceNextProductCard key={`${activeTab}-${product.id}`} product={product} />
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* 4. PROMO & COUPON SPOTLIGHT BANNER */}
        {hpSettings.show_promo_banners !== false && (
          <section className="py-12">
            <div className="sg-container">
              <div
                style={{ backgroundColor: couponBg }}
                className="flex flex-col items-start justify-between gap-6 rounded-3xl p-8 text-white md:flex-row md:items-center"
              >
                <div className="max-w-xl">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Building2 className="h-4 w-4" />
                    {tr("Member Offers & Wholesale")}
                  </span>
                  <h2 className="mt-2 text-2xl font-black tracking-tight">{couponTitle}</h2>
                  <p className="mt-1.5 text-sm text-white/75">{couponSubtitle}</p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Link
                    href="/coupons"
                    className="inline-flex h-11 items-center rounded-xl bg-white px-5 text-xs font-extrabold text-slate-950 transition hover:bg-slate-100 active:scale-[0.97]"
                  >
                    {tr("Browse Coupons")}
                  </Link>
                  <Link
                    href="/flash-deals"
                    className="inline-flex h-11 items-center rounded-xl border border-white/25 px-5 text-xs font-extrabold text-white transition hover:bg-white/10 active:scale-[0.97]"
                  >
                    {tr("Shop Flash Deals")}
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 5. TOP BRANDS */}
        {hpSettings.show_top_brands !== false && brands.length > 0 && (
          <section className="border-t border-slate-100 py-12">
            <div className="sg-container">
              <div className="mb-6 flex items-end justify-between">
                <h2 className="text-xl font-black tracking-tight text-slate-950">{tr("Shop Top Brands")}</h2>
                <Link href="/brands" className="text-xs font-extrabold text-slate-900 hover:underline">
                  {tr("All Brands")}
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {brands.map((b) => (
                  <Link
                    key={b.id}
                    href={`/brand/${b.slug}`}
                    className="flex h-20 flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-3 transition hover:border-slate-900 hover:shadow-xs"
                  >
                    {b.logo ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={b.logo} alt={b.name} className="max-h-9 w-auto object-contain" />
                    ) : (
                      <span className="text-xs font-black text-slate-800">{b.name}</span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 6. TRUST PILLARS */}
        {hpSettings.show_trust_bar !== false && (
          <section className="bg-slate-50/70 py-12">
            <div className="sg-container">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {pillars.map((p, idx) => {
                  const Icon = pillarIcons[idx % pillarIcons.length];
                  return (
                    <div key={idx} className="rounded-2xl border border-slate-200/90 bg-white p-5">
                      <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-white">
                        <Icon className="h-5 w-5" />
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-950">{p.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{p.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 7. REAL DATABASE TESTIMONIALS ONLY */}
        {hpSettings.show_testimonials !== false && liveTestimonials.length > 0 && (
          <section className="py-12">
            <div className="sg-container">
              <h2 className="mb-6 text-xl font-black tracking-tight text-slate-950">
                {tr("What Our Customers Say")}
              </h2>
              <div className="grid gap-4 md:grid-cols-3">
                {liveTestimonials.map((item) => (
                  <div key={item.id} className="rounded-2xl border border-slate-200/90 bg-white p-5">
                    <div className="mb-3 flex gap-0.5 text-amber-400">
                      {Array.from({ length: Math.min(5, Math.max(1, item.rating || 5)) }).map((_, s) => (
                        <Star key={s} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">&ldquo;{item.quote}&rdquo;</p>
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <p className="text-xs font-extrabold text-slate-950">{item.author_name}</p>
                      {(item.role || item.company) && (
                        <p className="text-[11px] text-slate-500">
                          {[item.role, item.company].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 8. TIER BANNERS & B2B CTA + PARTNERS */}
        <PromoAndLevelBannersBand hpSettings={hpSettings} includePrimaryDual={false} />
        <CategoryWiseProductShowcaseBands
          section={sections.find((s) => s.key === "category_product_showcase")}
          hpSettings={hpSettings}
        />
        <WholesaleAndGroupShowcaseBands sections={sections} themeVariant="ecomercenext_motion" />
        <WholesaleB2bCtaBand hpSettings={hpSettings} />

        {partners.length > 0 && (
          <section className="border-t border-slate-100 py-10">
            <div className="sg-container grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {partners.map((partner) => (
                <PartnerLogoTile key={partner.id} partner={partner} />
              ))}
            </div>
          </section>
        )}

        {/* 9. NEWSLETTER */}
        {hpSettings.show_newsletter !== false && (
          <section className="bg-white py-12">
            <div className="sg-container">
              <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-slate-200 bg-slate-50 p-7 lg:flex-row lg:items-center">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Mail className="h-4 w-4" />
                    {tr("Marketplace Dispatch")}
                  </span>
                  <h2 className="mt-1 text-xl font-black text-slate-950">
                    {tr("Get Early Access to Flash Drops & New Collections")}
                  </h2>
                </div>
                <form onSubmit={handleNewsletterSubmit} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder={tr("Enter your email address")}
                    className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={newsletterLoading}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
                  >
                    {newsletterLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>{tr("Subscribe")}</span>
                  </button>
                </form>
              </div>
            </div>
          </section>
        )}
      </div>
    </MotionConfig>
  );
}
