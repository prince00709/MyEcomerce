"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flame,
  Layers,
  Loader2,
  Mail,
  Quote,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Ticket,
  Truck,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { useQuery } from "@tanstack/react-query";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { baseCurrencySymbol } from "@/lib/currency";
import { notifyError, notifySuccess } from "@/lib/alert";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import type { ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

export interface HomepageSlideItem {
  image?: string;
  link?: string;
  title?: string;
}

export interface HomepageBannerSlot {
  image?: string;
  link?: string;
}

export interface HomepagePartnerItem {
  id: number;
  name?: string;
  name_en?: string;
  logo?: string | null;
  url?: string | null;
}

export interface HomepageTestimonialItem {
  id: number;
  author_name: string;
  company?: string | null;
  role?: string | null;
  quote: string;
  rating?: number;
}

export function getDensityGridClass(density?: unknown): string {
  if (density === "compact") {
    return "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5";
  }
  if (density === "editorial") {
    return "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3";
  }
  return "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4";
}

export function getMotionIntensity(hpSettings: Record<string, unknown>): "subtle" | "standard" | "reduced" {
  if (hpSettings.motion_intensity === "reduced") return "reduced";
  if (hpSettings.motion_intensity === "subtle") return "subtle";
  return "standard";
}

export function parseHomeSlides(hpSettings: Record<string, unknown>): HomepageSlideItem[] {
  if (!Array.isArray(hpSettings.home_slides)) return [];
  return (hpSettings.home_slides as HomepageSlideItem[]).filter((s) => s && (s.image || s.title));
}

export function parseBannerLevel(hpSettings: Record<string, unknown>, key: "banner_level_1" | "banner_level_2" | "banner_level_3"): HomepageBannerSlot[] {
  const raw = hpSettings[key];
  if (!Array.isArray(raw)) return [];
  return (raw as HomepageBannerSlot[]).filter((b) => b && b.image);
}

/** 1. Interactive Hero Carousel powered by Homepage Settings -> Hero Slider */
export function HeroSlidesCarouselBand({
  hpSettings,
}: {
  hpSettings: Record<string, unknown>;
}) {
  const slides = parseHomeSlides(hpSettings);
  const motionIntensity = getMotionIntensity(hpSettings);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slides.length <= 1 || paused || motionIntensity === "reduced") return;
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [slides.length, paused, motionIntensity]);

  if (hpSettings.show_hero_slider === false || slides.length === 0) return null;
  const active = slides[idx % slides.length];

  return (
    <section
      className="sg-container mt-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label={tr("Featured Campaigns Slider")}
    >
      <div
        data-sg-follow="1"
        className="sg-follow relative overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-950 shadow-md"
      >
        <Link href={active.link || "/search"} className="group block relative">
          {active.image ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={active.image}
              alt={active.title || tr("Featured Campaign")}
              className="h-[240px] w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03] sm:h-[320px] lg:h-[380px]"
            />
          ) : (
            <div className="flex h-[240px] items-center justify-center bg-gradient-to-r from-slate-900 to-indigo-950 p-8 text-white sm:h-[320px]">
              <h3 className="text-2xl font-black">{active.title}</h3>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/35 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 start-0 flex max-w-xl flex-col justify-center px-6 sm:px-10">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white backdrop-blur-md">
              <Sparkles className="h-3 w-3 text-amber-300" />
              {tr("Curated Campaign")}
            </span>
            {active.title && (
              <h3 className="mt-3 text-xl font-black leading-tight tracking-tight text-white sm:text-3xl">
                {active.title}
              </h3>
            )}
            <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-black text-slate-950 shadow-sm transition-transform duration-200 group-hover:translate-x-1">
              {tr("Explore Collection")} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </span>
          </div>
        </Link>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setIdx((prev) => (prev - 1 + slides.length) % slides.length)}
              aria-label={tr("Previous slide")}
              className="absolute start-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-md transition hover:bg-white active:scale-[0.95] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => setIdx((prev) => (prev + 1) % slides.length)}
              aria-label={tr("Next slide")}
              className="absolute end-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-md transition hover:bg-white active:scale-[0.95] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </button>
            <div className="absolute bottom-3 start-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-slate-950/55 px-2.5 py-1 backdrop-blur-xs">
              {slides.map((_, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => setIdx(sIdx)}
                  aria-label={tr("Slide {n}", { n: sIdx + 1 })}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    sIdx === idx % slides.length ? "w-5 bg-white" : "w-1.5 bg-white/45 hover:bg-white/75"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

interface PublicCouponCard {
  id: number;
  code: string;
  discount: number;
  discount_type: string;
  min_buy?: number;
  end_date?: string | null;
}

/** 2. Interactive Coupon & Voucher Spotlight Showcase powered by live Coupons + Homepage Settings */
export function CouponSpotlightBand({
  hpSettings,
}: {
  hpSettings: Record<string, unknown>;
}) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const { data: liveCoupons = [] } = useQuery<PublicCouponCard[]>({
    queryKey: ["public-coupons-homepage"],
    queryFn: async () => {
      try {
        const res = await apiClient.get("/coupons");
        const raw = res.data?.data;
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.coupons) ? raw.coupons : [];
        return list.slice(0, 4);
      } catch {
        return [];
      }
    },
    staleTime: 120_000,
  });

  if (hpSettings.show_promo_banners === false) return null;
  const title =
    (typeof hpSettings.coupon_title === "string" && hpSettings.coupon_title.trim()) ||
    tr("Unlock Exclusive Member & Seasonal Vouchers");
  const subtitle =
    (typeof hpSettings.coupon_subtitle === "string" && hpSettings.coupon_subtitle.trim()) ||
    tr("Apply verified store coupons at checkout for extra savings across top categories.");
  const bg =
    (typeof hpSettings.coupon_bg_color === "string" && hpSettings.coupon_bg_color.trim()) || "#111827";

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    void notifySuccess(tr("Coupon {code} copied!", { code }));
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
  };

  return (
    <section className="sg-container mt-8" aria-label={tr("Coupons & Vouchers")}>
      <div
        data-sg-follow="1"
        style={{ background: `linear-gradient(135deg, ${bg} 0%, #0f172a 100%)` }}
        className="sg-follow overflow-hidden rounded-3xl px-6 py-6 text-white shadow-md sm:px-8"
      >
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-amber-300 backdrop-blur-xs">
              <Ticket className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-black tracking-tight sm:text-lg">{title}</h3>
              <p className="mt-0.5 text-xs text-white/80 sm:text-sm">{subtitle}</p>
            </div>
          </div>
          <Link
            href="/coupons"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-5 py-2.5 text-xs font-black text-slate-950 shadow-xs transition hover:bg-slate-100 active:scale-[0.97]"
          >
            <span>{tr("All Vouchers")}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </div>

        {liveCoupons.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {liveCoupons.map((c) => {
              const isCopied = copiedCode === c.code;
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-white/30 bg-white/10 px-4 py-3 backdrop-blur-xs transition hover:bg-white/15"
                >
                  <div className="min-w-0">
                    <div className="text-base font-black text-amber-300">
                      {c.discount_type === "percent" ? `${c.discount}% OFF` : `${baseCurrencySymbol()}${c.discount} OFF`}
                    </div>
                    <div className="font-mono text-xs font-bold tracking-wider text-white">{c.code}</div>
                    {Number(c.min_buy) > 0 && (
                      <div className="text-[10px] text-white/70">
                        {tr("Min")} {baseCurrencySymbol()}{c.min_buy}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCode(c.code)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 text-[11px] font-black text-slate-950 transition hover:bg-amber-300 active:scale-[0.96] cursor-pointer"
                  >
                    {isCopied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>{isCopied ? tr("Copied") : tr("Copy")}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/** 3. Editorial Promo & Level Banners (Primary Dual + Tiers 1, 2, 3 — deduplicated with hover card stretch) */
function getBannerEditorialMeta(img: string, link: string, fallbackIndex: number) {
  const lower = `${img} ${link}`.toLowerCase();
  if (lower.includes("flash") || lower.includes("deal")) {
    return {
      badge: tr("FLASH DEALS"),
      title: tr("Limited-Time Tech & Style Drops"),
      subtitle: tr("Daily curated markdowns on flagship audio, watches & sneakers."),
      cta: tr("Shop Deals"),
      accent: "#F43F5E",
    };
  }
  if (lower.includes("brand")) {
    return {
      badge: tr("OFFICIAL STORES"),
      title: tr("Top Verified Global Brands"),
      subtitle: tr("100% authentic catalog with direct warranty & express dispatch."),
      cta: tr("Browse Brands"),
      accent: "#F6BE13",
    };
  }
  if (lower.includes("home") || lower.includes("categor")) {
    return {
      badge: tr("LIVING ESSENTIALS"),
      title: tr("Smart Home, Kitchen & Decor"),
      subtitle: tr("Upgrade every space with minimalist appliances & curated goods."),
      cta: tr("Explore Home"),
      accent: "#34D399",
    };
  }
  return {
    badge: fallbackIndex % 2 === 0 ? tr("FEATURED CAMPAIGN") : tr("SEASONAL EDIT"),
    title: tr("Curated Marketplace Highlights"),
    subtitle: tr("Discover verified multi-vendor collections with tracked shipping."),
    cta: tr("Shop Now"),
    accent: "#6366F1",
  };
}

export function PromoAndLevelBannersBand({
  hpSettings,
  includePrimaryDual = true,
}: {
  hpSettings: Record<string, unknown>;
  includePrimaryDual?: boolean;
}) {
  if (hpSettings.show_promo_banners === false) return null;

  const seenKeys = new Set<string>();
  const registerUnique = (image?: string, link?: string): { image: string; link: string } | null => {
    const cleanImg = (image || "").trim();
    if (!cleanImg) return null;
    const cleanLink = (link || "/search").trim() || "/search";
    const dedupeKey = `${cleanImg.toLowerCase()}::${cleanLink.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) return null;
    seenKeys.add(dedupeKey);
    return { image: cleanImg, link: cleanLink };
  };

  const primaryCards: Array<{ image: string; link: string }> = [];
  if (includePrimaryDual) {
    const p1 = registerUnique(
      typeof hpSettings.home_banner1_image === "string" ? hpSettings.home_banner1_image : "",
      typeof hpSettings.home_banner1_link === "string" ? hpSettings.home_banner1_link : "/flash-deals"
    );
    const p2 = registerUnique(
      typeof hpSettings.home_banner2_image === "string" ? hpSettings.home_banner2_image : "",
      typeof hpSettings.home_banner2_link === "string" ? hpSettings.home_banner2_link : "/brands"
    );
    if (p1) primaryCards.push(p1);
    if (p2) primaryCards.push(p2);
  }

  const level1 = parseBannerLevel(hpSettings, "banner_level_1")
    .map((s) => registerUnique(s.image, s.link))
    .filter((x): x is { image: string; link: string } => Boolean(x));
  const level2 = parseBannerLevel(hpSettings, "banner_level_2")
    .map((s) => registerUnique(s.image, s.link))
    .filter((x): x is { image: string; link: string } => Boolean(x));
  const level3 = parseBannerLevel(hpSettings, "banner_level_3")
    .map((s) => registerUnique(s.image, s.link))
    .filter((x): x is { image: string; link: string } => Boolean(x));

  if (primaryCards.length === 0 && level1.length === 0 && level2.length === 0 && level3.length === 0) {
    return null;
  }

  const renderEditorialCard = (
    slot: { image: string; link: string },
    key: string,
    index: number,
    isWide = false
  ) => {
    const meta = getBannerEditorialMeta(slot.image, slot.link, index);
    return (
      <Link
        key={key}
        href={slot.link}
        data-sg-follow="1"
        className={`sg-follow group relative flex overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-950 shadow-sm transition-shadow duration-300 hover:shadow-xl ${
          isWide ? "min-h-[210px] sm:min-h-[250px]" : "min-h-[220px] sm:min-h-[255px]"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={slot.image}
          alt={meta.title}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.06]"
        />
        {/* Directional dark editorial scrim so overlay text is always 100% legible */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-slate-950/10" />
        <div className="relative z-10 flex max-w-md flex-col justify-between p-6 sm:p-7">
          <div>
            <span
              className="inline-flex w-fit items-center rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider shadow-xs"
              style={{
                backgroundColor: meta.accent,
                color: meta.accent === "#F6BE13" || meta.accent === "#34D399" ? "#081259" : "#FFFFFF",
              }}
            >
              {meta.badge}
            </span>
            <h3 className="mt-3 text-xl font-black leading-tight tracking-tight text-white sm:text-2xl">
              {meta.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200/90 sm:text-sm">
              {meta.subtitle}
            </p>
          </div>
          <span className="mt-5 inline-flex w-fit items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-slate-950 shadow-sm transition-all duration-200 group-hover:translate-x-1 group-hover:bg-slate-100">
            <span>{meta.cta}</span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </span>
        </div>
      </Link>
    );
  };

  const renderTier = (items: Array<{ image: string; link: string }>, keyPrefix: string) => {
    if (items.length === 0) return null;
    const cols =
      items.length === 1
        ? "grid-cols-1"
        : items.length === 2
          ? "grid-cols-1 md:grid-cols-2"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";
    return (
      <div className={`grid gap-4 ${cols}`}>
        {items.map((slot, i) => renderEditorialCard(slot, `${keyPrefix}-${i}`, i, items.length === 1))}
      </div>
    );
  };

  return (
    <section className="sg-container mt-8 space-y-5" aria-label={tr("Promotional Banners")}>
      {primaryCards.length > 0 && (
        <div className={`grid gap-4 ${primaryCards.length === 1 ? "grid-cols-1" : "md:grid-cols-2"}`}>
          {primaryCards.map((slot, i) => renderEditorialCard(slot, `primary-${i}`, i, primaryCards.length === 1))}
        </div>
      )}
      {renderTier(level1, "tier1")}
      {renderTier(level2, "tier2")}
      {renderTier(level3, "tier3")}
    </section>
  );
}

/** 4. Flash Deals / Special Offers Band (`wholesale_deals`) with Live Countdown & Homepage Settings Theme */
export function FlashDealsBand({
  products,
  hpSettings,
  title,
  flashDeal,
}: {
  products: ProductCardItem[];
  hpSettings: Record<string, unknown>;
  title?: string;
  flashDeal?: {
    title?: string;
    slug?: string;
    end_date?: number;
    background_color?: string;
    text_color?: string;
    banner?: string | null;
  } | null;
}) {
  const [remaining, setRemaining] = useState<{ d: number; h: number; m: number; s: number } | null>(null);
  const endTs = flashDeal?.end_date || 0;

  useEffect(() => {
    if (!endTs) return;
    const tick = () => {
      const diff = Math.max(0, endTs - Math.floor(Date.now() / 1000));
      setRemaining({
        d: Math.floor(diff / 86400),
        h: Math.floor((diff % 86400) / 3600),
        m: Math.floor((diff % 3600) / 60),
        s: diff % 60,
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endTs]);

  if (hpSettings.show_flash_deals === false || products.length === 0) return null;
  const gridCls = getDensityGridClass(hpSettings.product_grid_density);
  const dealBg =
    flashDeal?.background_color ||
    (typeof hpSettings.todays_deal_bg_color === "string" && hpSettings.todays_deal_bg_color.trim()) ||
    "#111827";
  const dealBanner =
    flashDeal?.banner ||
    (typeof hpSettings.todays_deal_large_banner === "string" && hpSettings.todays_deal_large_banner.trim()) ||
    null;

  return (
    <section className="sg-container mt-10" aria-label={tr("Flash Deals & Special Offers")}>
      <div
        data-sg-follow="1"
        style={{ background: `linear-gradient(125deg, ${dealBg} 0%, #be123c 100%)` }}
        className="sg-follow relative mb-5 overflow-hidden rounded-3xl px-6 py-5 text-white shadow-sm"
      >
        {dealBanner && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={dealBanner} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20" />
        )}
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300 backdrop-blur-xs">
              <Flame className="h-3 w-3" /> {tr("Limited Time Flash Deals")}
            </span>
            <h2 className="mt-1.5 text-xl font-black tracking-tight sm:text-2xl">
              {flashDeal?.title || title || tr("Special Offers & Flash Deals")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {remaining && (
              <div className="flex items-center gap-1.5 font-mono text-xs font-black">
                <Clock className="h-4 w-4 text-amber-300" />
                {[
                  { v: remaining.d, u: "D" },
                  { v: remaining.h, u: "H" },
                  { v: remaining.m, u: "M" },
                  { v: remaining.s, u: "S" },
                ].map((unit) => (
                  <span key={unit.u} className="rounded-xl bg-black/35 px-2.5 py-1.5 backdrop-blur-xs">
                    {String(unit.v).padStart(2, "0")}{unit.u}
                  </span>
                ))}
              </div>
            )}
            <Link
              href={flashDeal?.slug ? `/flash-deal/${flashDeal.slug}` : "/flash-deals"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-slate-950 shadow-xs transition hover:bg-slate-100 active:scale-[0.97]"
            >
              {tr("All Flash Deals")} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </div>

      <div className={gridCls}>
        {products.map((p) => (
          <EcomerceNextProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}

/** 5. Brand Partners Strip (`partners` section from DB) */
export function BrandPartnersBand({
  partners,
  hpSettings,
  title,
}: {
  partners: HomepagePartnerItem[];
  hpSettings: Record<string, unknown>;
  title?: string;
}) {
  if (hpSettings.show_top_brands === false || partners.length === 0) return null;

  return (
    <section className="sg-container mt-10" aria-label={tr("Our Brand Partners")}>
      <div className="rounded-3xl border border-slate-200/80 bg-slate-50/75 p-6 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
              <Building2 className="h-3.5 w-3.5 text-indigo-600" />
              {tr("Official Partners & Logistics")}
            </span>
            <h2 className="mt-1 text-lg font-black tracking-tight text-slate-950 sm:text-xl">
              {title || tr("Our Brand Partners")}
            </h2>
          </div>
          <Link
            href="/brands"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-700 hover:underline"
          >
            {tr("View All Brands")} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {partners.map((partner) => {
            const label = partner.name || partner.name_en || tr("Partner");
            const inner = (
              <div
                data-sg-follow="1"
                className="sg-follow group flex h-24 flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs transition-colors hover:border-slate-300 hover:shadow-md"
              >
                {partner.logo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={partner.logo}
                    alt={label}
                    loading="lazy"
                    className="h-14 w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                ) : (
                  <span className="text-center text-xs font-black text-slate-800">{label}</span>
                )}
              </div>
            );
            return partner.url && partner.url !== "#" ? (
              <Link key={partner.id} href={partner.url} title={label}>
                {inner}
              </Link>
            ) : (
              <div key={partner.id} title={label}>
                {inner}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** 6. Why Choose ecomerceNext Trust Strip (`why_ecomercenext`) */
export function WhyTrustPillarsBand({
  hpSettings,
}: {
  hpSettings: Record<string, unknown>;
}) {
  if (hpSettings.show_trust_bar === false) return null;
  const items = [
    { icon: ShieldCheck, title: tr("100% Authentic Catalog"), desc: tr("Every seller & brand is verified before listing.") },
    { icon: Truck, title: tr("Tracked Fast Delivery"), desc: tr("Nationwide & international courier updates to your door.") },
    { icon: Store, title: tr("Official Brand Stores"), desc: tr("Direct warranties and seasonal launches from top labels.") },
    { icon: Sparkles, title: tr("Protected Checkout"), desc: tr("Encrypted payments and transparent buyer protection.") },
  ];

  return (
    <section className="sg-container mt-10" aria-label={tr("Why Choose Us")}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              data-sg-follow="1"
              className="sg-follow flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition-shadow hover:shadow-md"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-xs font-black text-slate-950">{item.title}</h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{item.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** 7. Wholesale & Bulk Ordering CTA (`b2b_cta`) */
export function WholesaleB2bCtaBand({
  hpSettings,
}: {
  hpSettings: Record<string, unknown>;
}) {
  if (hpSettings.show_b2b_banner === false) return null;

  return (
    <section className="sg-container mt-10" aria-label={tr("Wholesale & Bulk Ordering")}>
      <div
        data-sg-follow="1"
        className="sg-follow relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 px-6 py-8 text-white shadow-sm sm:px-10"
      >
        <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-amber-300">
              <Building2 className="h-3.5 w-3.5" /> {tr("Wholesale & Business Accounts")}
            </span>
            <h2 className="mt-2.5 text-xl font-black tracking-tight sm:text-2xl">
              {tr("Grow Your Business with Wholesale & Bulk Ordering")}
            </h2>
            <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
              {tr("Unlock tiered volume pricing, instant quote requests (RFQ), and priority B2B dispatch across our multi-vendor marketplace.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/business/register"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-white px-5 text-xs font-black text-slate-950 transition hover:bg-slate-100 active:scale-[0.97]"
            >
              {tr("Open Business Account")} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
            <Link
              href="/rfq"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-5 text-xs font-bold text-white transition hover:bg-white/15 active:scale-[0.97]"
            >
              {tr("Request Bulk Quote")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/** 8. Testimonials Band (`testimonials`) */
export function TestimonialsBand({
  testimonials,
  hpSettings,
}: {
  testimonials: HomepageTestimonialItem[];
  hpSettings: Record<string, unknown>;
}) {
  if (hpSettings.show_testimonials === false || testimonials.length === 0) return null;

  return (
    <section className="sg-container mt-10" aria-label={tr("Customer Reviews")}>
      <div className="mb-5 flex items-center gap-2">
        <Quote className="h-4 w-4 text-slate-900" />
        <h2 className="text-lg font-black tracking-tight text-slate-950 sm:text-xl">
          {tr("Trusted by Shoppers Nationwide & Globally")}
        </h2>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {testimonials.slice(0, 6).map((t) => (
          <div key={t.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex gap-0.5 text-amber-400">
              {Array.from({ length: Math.min(5, Math.max(1, t.rating || 5)) }).map((_, s) => (
                <Star key={s} className="h-3.5 w-3.5 fill-current" />
              ))}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-700">&ldquo;{t.quote}&rdquo;</p>
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="text-xs font-black text-slate-950">{t.author_name}</div>
              {(t.role || t.company) && (
                <div className="text-[11px] font-medium text-slate-500">
                  {[t.role, t.company].filter(Boolean).join(" · ")}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** 9. Newsletter Signup Band (`newsletter`) */
export function NewsletterBand({
  hpSettings,
}: {
  hpSettings: Record<string, unknown>;
}) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (hpSettings.show_newsletter === false) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post("/newsletter/subscribe", { email: email.trim() });
      await notifySuccess(tr("Subscribed"), res.data?.message || tr("You are now subscribed to exclusive deals."));
      setEmail("");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="sg-container mt-10" aria-label={tr("Newsletter Subscription")}>
      <div className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-slate-950 p-7 text-white lg:flex-row lg:items-center">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-black tracking-tight">
              {tr("Get Early Access to Flash Drops & Seasonal Offers")}
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              {tr("Subscribe for curated new arrivals, member vouchers, and exclusive marketplace events.")}
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="flex w-full max-w-md gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={tr("Enter your email address")}
            className="h-11 flex-1 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white placeholder:text-slate-400 focus:border-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-white px-5 text-xs font-black text-slate-950 transition hover:bg-slate-100 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>{tr("Subscribe")}</span>
          </button>
        </form>
      </div>
    </section>
  );
}

export interface CategoryShowcaseItemData {
  category: {
    id: number;
    name: string;
    slug: string;
    banner?: string | null;
    icon?: string | null;
    products_count?: number;
  };
  design_style?: "editorial_split" | "gradient_banner" | "bento_spotlight" | string;
  accent_color?: string;
  banner_image?: string | null;
  tagline?: string;
  product_limit?: number;
  products: ProductCardItem[];
}

/** 10. Multi-Category Product Showcase Bands (`category_product_showcase`) — works across ALL 8 homepage themes */
export function CategoryWiseProductShowcaseBands({
  section,
  hpSettings,
}: {
  section?: {
    title?: string | null;
    subtitle?: string | null;
    badge?: string | null;
    data?: Record<string, unknown>;
  } | null;
  hpSettings: Record<string, unknown>;
}) {
  if (!section) return null;
  const showcases = Array.isArray(section.data?.showcases)
    ? (section.data?.showcases as CategoryShowcaseItemData[])
    : [];
  if (showcases.length === 0) return null;

  const gridClass = getDensityGridClass(hpSettings.product_grid_density);

  return (
    <div className="space-y-10 mt-10">
      {showcases.map((sc, idx) => {
        const cat = sc.category;
        if (!cat || !Array.isArray(sc.products) || sc.products.length === 0) return null;
        const accent = sc.accent_color || "#4F46E5";
        const style = sc.design_style || "editorial_split";
        const heroImg = sc.banner_image || cat.banner || cat.icon || null;
        const tagline =
          sc.tagline ||
          tr("Explore hand-picked {name} essentials with fast shipping and verified warranty.", {
            name: cat.name,
          });

        if (style === "editorial_split") {
          return (
            <section
              key={`cat-showcase-${cat.id}-${idx}`}
              className="sg-container"
              aria-label={cat.name}
            >
              <div className="grid gap-5 lg:grid-cols-12">
                {/* Category Editorial Banner Column */}
                <div
                  data-sg-follow="1"
                  className="sg-follow relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-3xl p-6 text-white shadow-md lg:col-span-4"
                  style={{
                    background: `linear-gradient(155deg, ${accent} 0%, #0f172a 100%)`,
                  }}
                >
                  {heroImg && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={heroImg}
                      alt={cat.name}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
                    />
                  )}
                  <div className="relative space-y-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest backdrop-blur-md">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      {section.badge || tr("CATEGORY SPOTLIGHT")}
                    </span>
                    <h2 className="text-2xl font-black leading-tight tracking-tight sm:text-3xl">
                      {cat.name}
                    </h2>
                    <p className="text-xs leading-relaxed text-white/85">{tagline}</p>
                  </div>

                  <div className="relative mt-6 flex items-center justify-between gap-3 border-t border-white/15 pt-4">
                    <span className="text-[11px] font-bold text-white/80">
                      {sc.products.length} {tr("Featured Picks")}
                    </span>
                    <Link
                      href={`/category/${cat.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-black text-slate-950 shadow-sm transition hover:bg-slate-100 active:scale-[0.97]"
                    >
                      {tr("Shop All")}
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                    </Link>
                  </div>
                </div>

                {/* Matching Category Products Grid */}
                <div className="lg:col-span-8">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {sc.products.slice(0, 6).map((product) => (
                      <EcomerceNextProductCard key={product.id} product={product} />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (style === "bento_spotlight") {
          const [lead, ...rest] = sc.products;
          return (
            <section
              key={`cat-showcase-${cat.id}-${idx}`}
              className="sg-container"
              aria-label={cat.name}
            >
              <div
                className="overflow-hidden rounded-3xl border bg-white p-5 shadow-2xs sm:p-6"
                style={{ borderColor: `${accent}33` }}
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm"
                      style={{ background: `linear-gradient(135deg, ${accent}, #0f172a)` }}
                    >
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <div>
                      <div
                        className="text-[10px] font-black uppercase tracking-widest"
                        style={{ color: accent }}
                      >
                        {tr("BENTO CATEGORY SPOTLIGHT")}
                      </div>
                      <h2 className="text-lg font-black tracking-tight text-slate-950 sm:text-xl">
                        {cat.name}
                      </h2>
                    </div>
                  </div>
                  <Link
                    href={`/category/${cat.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black text-white shadow-xs transition hover:brightness-110 active:scale-[0.97]"
                    style={{ backgroundColor: accent }}
                  >
                    {tr("View {name}", { name: cat.name })}
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Link>
                </div>

                <div className="grid gap-4 lg:grid-cols-12">
                  {lead && (
                    <div
                      data-sg-follow="1"
                      className="sg-follow flex flex-col justify-between rounded-2xl p-4 lg:col-span-4"
                      style={{ background: `linear-gradient(160deg, ${accent}14, ${accent}05)` }}
                    >
                      <div className="mb-2 text-[10px] font-black uppercase tracking-wider" style={{ color: accent }}>
                        {tr("Lead Pick")}
                      </div>
                      <EcomerceNextProductCard product={lead} />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-8">
                    {rest.slice(0, 6).map((product) => (
                      <EcomerceNextProductCard key={product.id} product={product} />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        }

        // Default: gradient_banner
        return (
          <section
            key={`cat-showcase-${cat.id}-${idx}`}
            className="sg-container"
            aria-label={cat.name}
          >
            <div
              data-sg-follow="1"
              className="sg-follow relative mb-5 overflow-hidden rounded-3xl p-6 text-white shadow-sm sm:p-7"
              style={{
                background: `linear-gradient(125deg, ${accent} 0%, #0f172a 85%)`,
              }}
            >
              {heroImg && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={heroImg}
                  alt={cat.name}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
                />
              )}
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div className="max-w-xl space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest backdrop-blur-xs">
                    <Sparkles className="h-3 w-3 text-amber-300" />
                    {tr("CATEGORY COLLECTION")}
                  </span>
                  <h2 className="text-xl font-black tracking-tight sm:text-2xl">{cat.name}</h2>
                  <p className="text-xs text-white/85">{tagline}</p>
                </div>
                <Link
                  href={`/category/${cat.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-black text-slate-950 shadow-sm transition hover:bg-slate-100 active:scale-[0.97]"
                >
                  {tr("Explore {name}", { name: cat.name })}
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </Link>
              </div>
            </div>

            <div className={gridClass}>
              {sc.products.map((product) => (
                <EcomerceNextProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export type HomepageThemeVariant =
  | "ecomercenext_default"
  | "ecomercenext_motion"
  | "napa_pro"
  | "classic"
  | "metro"
  | "minima"
  | "megamart"
  | "reclassic";

interface HomepageBundleCard {
  id: number;
  name: string;
  slug: string;
  thumbnail: string;
  category?: { id: number; name: string; slug: string } | null;
  slots_count: number;
  price: number;
  price_formatted: string;
  standalone_total_formatted: string;
  real_savings: number;
  real_savings_formatted: string;
  savings_pct: number;
  has_savings: boolean;
  in_stock: boolean;
}

function themeHeaderClasses(variant: HomepageThemeVariant, accent: "wholesale" | "bundles") {
  switch (variant) {
    case "napa_pro":
      return {
        wrap: "bg-[#0B1B7A] text-white border-[#1D329E]",
        badge: "bg-[#F5C518] text-[#0B1B7A]",
        cta: "bg-[#F5C518] text-[#0B1B7A] hover:bg-amber-300",
        sub: "text-blue-100",
        grid: "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4",
      };
    case "minima":
      return {
        wrap: "bg-stone-50 text-zinc-900 border-stone-200",
        badge: "bg-zinc-900 text-white",
        cta: "bg-zinc-900 text-white hover:bg-zinc-700",
        sub: "text-zinc-500",
        grid: "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3",
      };
    case "metro":
      return {
        wrap: "bg-slate-950 text-white border-amber-500/30",
        badge: "bg-amber-400 text-slate-950",
        cta: "bg-amber-400 text-slate-950 hover:bg-amber-300",
        sub: "text-slate-300",
        grid: "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4",
      };
    case "megamart":
      return {
        wrap: accent === "wholesale" ? "bg-blue-700 text-white border-blue-800" : "bg-rose-700 text-white border-rose-800",
        badge: "bg-white/20 text-white",
        cta: "bg-white text-slate-900 hover:bg-slate-100",
        sub: "text-white/85",
        grid: "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4",
      };
    case "reclassic":
      return {
        wrap: "bg-zinc-950 text-white border-emerald-500/40",
        badge: "bg-emerald-500 text-white",
        cta: "bg-emerald-500 text-white hover:bg-emerald-400",
        sub: "text-zinc-300",
        grid: "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4",
      };
    case "ecomercenext_motion":
      return {
        wrap: "bg-gradient-to-r from-indigo-950 via-slate-950 to-slate-900 text-white border-indigo-500/30",
        badge: "bg-indigo-500/30 text-indigo-200",
        cta: "bg-white text-slate-950 hover:bg-indigo-50",
        sub: "text-indigo-200/85",
        grid: "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4",
      };
    case "classic":
      return {
        wrap: "bg-white text-slate-900 border-slate-200",
        badge: "bg-blue-50 text-blue-700",
        cta: "bg-blue-600 text-white hover:bg-blue-700",
        sub: "text-slate-500",
        grid: "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4",
      };
    default:
      return {
        wrap: "bg-gradient-to-r from-slate-900 to-slate-800 text-white border-slate-800",
        badge: "bg-white/15 text-white",
        cta: "bg-white text-slate-900 hover:bg-slate-100",
        sub: "text-slate-300",
        grid: "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4",
      };
  }
}

export function WholesaleProductsHomepageBand({
  section,
  themeVariant = "ecomercenext_default",
}: {
  section?: {
    id: number;
    key: string;
    title: string;
    subtitle?: string | null;
    badge?: string | null;
    config?: Record<string, unknown> | null;
    data?: Record<string, unknown>;
  } | null;
  themeVariant?: HomepageThemeVariant;
}) {
  const { isFeatureEnabled } = useApp();
  if (!section || !isFeatureEnabled("wholesale")) return null;

  const data = (section.data || {}) as { products?: ProductCardItem[]; banner_image?: string | null };
  const products = Array.isArray(data.products) ? data.products : [];
  if (products.length === 0) return null;

  const styles = themeHeaderClasses(themeVariant, "wholesale");
  const banner = data.banner_image || (typeof section.config?.banner_image === "string" ? section.config.banner_image : "");

  return (
    <section className="sg-container py-8" data-homepage-section="wholesale_products" data-theme-variant={themeVariant}>
      <div className={`relative mb-5 overflow-hidden rounded-2xl border p-5 sm:p-6 ${styles.wrap}`}>
        {banner && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={banner} alt={section.title} className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20" />
        )}
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl space-y-1.5">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-widest ${styles.badge}`}>
              <Boxes className="h-3 w-3" />
              {section.badge || tr("WHOLESALE")}
            </span>
            <h2 className="text-xl font-black tracking-tight sm:text-2xl">{section.title}</h2>
            {section.subtitle && <p className={`text-xs ${styles.sub}`}>{section.subtitle}</p>}
          </div>
          <Link
            href="/wholesale"
            className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-black shadow-sm transition active:scale-[0.97] ${styles.cta}`}
          >
            {tr("View All Wholesale")}
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </div>
      </div>

      <div className={styles.grid}>
        {products.map((product) => (
          <EcomerceNextProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}

export function GroupProductsHomepageBand({
  section,
  themeVariant = "ecomercenext_default",
}: {
  section?: {
    id: number;
    key: string;
    title: string;
    subtitle?: string | null;
    badge?: string | null;
    config?: Record<string, unknown> | null;
    data?: Record<string, unknown>;
  } | null;
  themeVariant?: HomepageThemeVariant;
}) {
  const { isFeatureEnabled } = useApp();
  if (!section || !isFeatureEnabled("products.groups")) return null;

  const data = (section.data || {}) as { bundles?: HomepageBundleCard[]; banner_image?: string | null };
  const bundles = Array.isArray(data.bundles) ? data.bundles : [];
  if (bundles.length === 0) return null;

  const styles = themeHeaderClasses(themeVariant, "bundles");
  const banner = data.banner_image || (typeof section.config?.banner_image === "string" ? section.config.banner_image : "");

  return (
    <section className="sg-container py-8" data-homepage-section="group_products" data-theme-variant={themeVariant}>
      <div className={`relative mb-5 overflow-hidden rounded-2xl border p-5 sm:p-6 ${styles.wrap}`}>
        {banner && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={banner} alt={section.title} className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20" />
        )}
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl space-y-1.5">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-widest ${styles.badge}`}>
              <Layers className="h-3 w-3" />
              {section.badge || tr("BUNDLES")}
            </span>
            <h2 className="text-xl font-black tracking-tight sm:text-2xl">{section.title}</h2>
            {section.subtitle && <p className={`text-xs ${styles.sub}`}>{section.subtitle}</p>}
          </div>
          <Link
            href="/bundles"
            className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-black shadow-sm transition active:scale-[0.97] ${styles.cta}`}
          >
            {tr("Explore All Bundles")}
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {bundles.map((b) => (
          <Link
            key={b.id}
            href={`/bundles/${b.slug}`}
            className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-[var(--sg-red)] hover:shadow-md"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.thumbnail} alt={b.name} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              <div className="absolute start-3 top-3 flex gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                  <Layers className="h-2.5 w-2.5" /> {b.slots_count} {tr("Slots")}
                </span>
                {b.has_savings && b.savings_pct > 0 && (
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                    {tr("Save")} {b.savings_pct}%
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-1 flex-col justify-between p-4 space-y-2.5">
              <div>
                {b.category && <span className="text-[10.5px] font-bold text-[var(--sg-red)]">{b.category.name}</span>}
                <h3 className="mt-0.5 line-clamp-2 text-sm font-extrabold text-slate-900 group-hover:text-[var(--sg-red)]">
                  {b.name}
                </h3>
              </div>
              <div className="border-t border-slate-100 pt-2.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-extrabold text-[var(--sg-red)]">{b.price_formatted}</span>
                  {b.has_savings && (
                    <span className="text-xs text-slate-400 line-through">{b.standalone_total_formatted}</span>
                  )}
                </div>
                {b.has_savings && (
                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <Tag className="h-3 w-3" /> {tr("Save")} {b.real_savings_formatted}
                  </div>
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

/**
 * Renders both Wholesale Products and Group Products sections in their exact configured `sort_order`
 * for any theme layout. Each hides automatically when disabled, module off, or empty.
 */
export function WholesaleAndGroupShowcaseBands({
  sections,
  themeVariant,
}: {
  sections: Array<{
    id: number;
    key: string;
    sort_order?: number;
    title: string;
    subtitle?: string | null;
    badge?: string | null;
    config?: Record<string, unknown> | null;
    data?: Record<string, unknown>;
  }>;
  themeVariant: HomepageThemeVariant;
}) {
  const ordered = sections
    .filter((s) => s.key === "wholesale_products" || s.key === "group_products")
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  if (ordered.length === 0) return null;

  return (
    <>
      {ordered.map((sec) =>
        sec.key === "wholesale_products" ? (
          <WholesaleProductsHomepageBand key={sec.id} section={sec} themeVariant={themeVariant} />
        ) : (
          <GroupProductsHomepageBand key={sec.id} section={sec} themeVariant={themeVariant} />
        ),
      )}
    </>
  );
}
