"use client";

import React, { useMemo, useState } from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Loader2,
  Mail,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import {
  BrandPartnersBand,
  CouponSpotlightBand,
  HeroSlidesCarouselBand,
  CategoryWiseProductShowcaseBands,
  PromoAndLevelBannersBand,
  WholesaleAndGroupShowcaseBands,
  WholesaleB2bCtaBand,
  type HomepagePartnerItem,
} from "@/components/storefront/HomepageSharedBands";
import type { HomepageSectionEntry } from "@/types";
import { tr, localizePair, intlLocale } from "@/lib/i18n";

interface DeptCategoryItem {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  banner?: string | null;
  children?: Array<{ id?: number; name: string; slug: string }>;
}

interface DeptBrandItem {
  id: number;
  name: string;
  slug: string;
  logo?: string | null;
}

interface DeptProductItem {
  id: number;
  name: string;
  slug: string;
  price?: number;
  price_formatted?: string;
  old_price_formatted?: string;
  has_discount?: boolean;
  unit_price?: number;
  in_stock?: boolean;
  thumbnail?: string | null;
  brand?: { name?: string } | null;
  category?: { id?: number; name?: string } | null;
}

interface NapaProHomepageProps {
  sections: HomepageSectionEntry[];
}

const ROYAL_NAVY = "#0B1B7A";
const ROYAL_NAVY_DARK = "#071152";
const ROYAL_GOLD = "#F6BE13";
const HERO_SURFACE = "#070B19";
const CARD_SURFACE = "#F6F7FB";

const HERO_SLIDES = [
  {
    get eyebrow() { return tr("ROYAL COMMERCE PRO"); },
    get headlineTop() { return tr("CURATED"); },
    get headlineAccent() { return tr("DEPARTMENT STORE"); },
    get subtitle() { return tr("Discover verified electronics, fashion, home essentials, and lifestyle brands with fast tracked shipping and flexible payments."); },
    get cta() { return tr("SHOP ALL DEPARTMENTS"); },
    href: "/search",
    image: "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1400&q=80",
  },
  {
    get eyebrow() { return tr("VERIFIED BRANDS & SELLERS"); },
    get headlineTop() { return tr("EVERYDAY"); },
    get headlineAccent() { return tr("ESSENTIALS"); },
    get subtitle() { return tr("Compare multi-vendor offers, explore flash deals, and order retail or wholesale quantities from one seamless marketplace."); },
    get cta() { return tr("EXPLORE FLASH DEALS"); },
    href: "/flash-deals",
    image: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=80",
  },
];

export function NapaProHomepage({ sections }: NapaProHomepageProps) {
  const router = useRouter();
  const { isArabic, bootstrap } = useApp();
  const t = (en: string, ar: string) => localizePair(en, ar);
  const hpSettings = (bootstrap?.website?.homepage_settings || {}) as Record<string, unknown>;

  const formatPrice = (p: DeptProductItem) => {
    if (p.price_formatted) return p.price_formatted;
    const amt = Number(p.price ?? p.unit_price ?? 0);
    return `${baseCurrencySymbol()} ${amt.toLocaleString(intlLocale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const [heroIdx, setHeroIdx] = useState(0);
  const [quickSearch, setQuickSearch] = useState("");
  const [selectedDeptSlug, setSelectedDeptSlug] = useState("");
  const [activeDeptTab, setActiveDeptTab] = useState<string>("all");
  const [productPage, setProductPage] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [subscribing, setSubscribing] = useState(false);

  const sectionMap = useMemo(() => {
    const map: Record<string, Record<string, unknown>> = {};
    for (const sec of sections) {
      map[sec.key] = (sec.data || {}) as Record<string, unknown>;
    }
    return map;
  }, [sections]);

  const categories = (
    ((sectionMap.categories?.categories ||
      sectionMap.categories?.items ||
      bootstrap?.mega_categories) as DeptCategoryItem[]) || []
  ).slice(0, 10);

  const brands = (
    ((sectionMap.parts_manufacturers?.brands ||
      sectionMap.brands?.brands ||
      bootstrap?.brands) as DeptBrandItem[]) || []
  ).slice(0, 10);

  const allProducts = useMemo(() => {
    const merged: DeptProductItem[] = [
      ...(((sectionMap.featured_products?.products || sectionMap.featured?.products) as DeptProductItem[]) || []),
      ...(((sectionMap.best_selling?.products || sectionMap.best_selling?.items) as DeptProductItem[]) || []),
      ...(((sectionMap.new_arrivals?.products || sectionMap.wholesale_deals?.products) as DeptProductItem[]) || []),
    ];
    const seen = new Set<number>();
    return merged.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [sectionMap]);

  const dbTestimonials = (
    (sectionMap.testimonials?.testimonials as Array<{
      id: number;
      author_name: string;
      company?: string;
      role?: string;
      quote: string;
      rating?: number;
    }>) || []
  );

  const dbPartners = (
    (sectionMap.partners?.partners as HomepagePartnerItem[] | undefined) || []
  );

  const filterTabs = useMemo(() => {
    const tabs = [{ id: "all", label: t("ALL ITEMS", "جميع المنتجات") }];
    categories.slice(0, 6).forEach((cat) => {
      tabs.push({ id: String(cat.id), label: cat.name.toUpperCase() });
    });
    return tabs;
  }, [categories, isArabic]);

  const filteredProducts = useMemo(() => {
    if (activeDeptTab === "all") return allProducts;
    const list = allProducts.filter((p) => String(p.category?.id ?? "") === activeDeptTab);
    return list.length > 0 ? list : allProducts;
  }, [allProducts, activeDeptTab]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / 5));
  const safePage = Math.min(productPage, totalPages - 1);
  const visibleProducts = filteredProducts.slice(safePage * 5, safePage * 5 + 5);
  const activeSlide = HERO_SLIDES[heroIdx % HERO_SLIDES.length];

  const handleQuickFinder = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (selectedDeptSlug && !q) {
      router.push(`/category/${selectedDeptSlug}`);
      return;
    }
    const params = new URLSearchParams();
    if (q) params.set("keyword", q);
    if (selectedDeptSlug) params.set("category", selectedDeptSlug);
    router.push(params.toString() ? `/search?${params.toString()}` : "/search");
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      const res = await apiClient.post("/newsletter/subscribe", { email: newsletterEmail.trim() });
      await notifySuccess(tr("Subscribed"), res.data?.message || tr("You have subscribed to exclusive offers."));
      setNewsletterEmail("");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubscribing(false);
    }
  };

  const banner1Img =
    (typeof hpSettings.home_banner1_image === "string" && hpSettings.home_banner1_image) ||
    "/images/homepage/promo-flash.svg";
  const banner1Link =
    (typeof hpSettings.home_banner1_link === "string" && hpSettings.home_banner1_link) || "/flash-deals";
  const banner2Img =
    (typeof hpSettings.home_banner2_image === "string" && hpSettings.home_banner2_image) ||
    "/images/homepage/promo-brands.svg";
  const banner2Link =
    (typeof hpSettings.home_banner2_link === "string" && hpSettings.home_banner2_link) || "/brands";

  return (
    <div className="min-h-screen bg-white text-slate-900" data-homepage-layout="napa_pro">
      {/* 1. ROYAL NAVY HERO CAROUSEL + FLOATING DEPARTMENT SEARCH BAR */}
      <section className="relative bg-white pb-6">
        <div className="relative w-full text-white" style={{ backgroundColor: HERO_SURFACE }}>
          <div className="relative mx-auto max-w-[1380px] px-6 py-10 md:px-14 md:py-12">
            <div className="flex flex-col items-center gap-8 md:flex-row">
              <div className="relative z-10 w-full pb-8 md:w-[44%] md:pb-12">
                <p className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.22em] text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {activeSlide.eyebrow}
                </p>
                <h1 className="mt-3 text-4xl font-black uppercase leading-[0.96] tracking-tight sm:text-5xl lg:text-6xl">
                  <span className="block text-white">{activeSlide.headlineTop}</span>
                  <span className="block" style={{ color: ROYAL_GOLD }}>
                    {activeSlide.headlineAccent}
                  </span>
                </h1>
                <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {activeSlide.subtitle}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={activeSlide.href}
                    style={{ backgroundColor: ROYAL_GOLD, color: ROYAL_NAVY_DARK }}
                    className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition hover:brightness-105 active:scale-[0.97]"
                  >
                    {activeSlide.cta}
                  </Link>
                  <Link
                    href="/categories"
                    className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-white/20"
                  >
                    {t("BROWSE CATEGORIES", "تصفح الأقسام")}
                  </Link>
                </div>
              </div>

              <div className="relative w-full min-w-0 flex-1">
                <div
                  className="relative h-[320px] w-full overflow-hidden rounded-2xl border border-white/20 shadow-2xl"
                  style={{
                    background:
                      "radial-gradient(circle at 60% 45%, rgba(246,190,19,0.28), rgba(11,27,122,0.5) 55%, #070B19 100%)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeSlide.image}
                    alt={activeSlide.headlineTop}
                    className="h-full w-full object-cover opacity-90"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(120deg, rgba(7,11,25,0.45) 0%, rgba(11,27,122,0.28) 60%, rgba(246,190,19,0.18) 100%)",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label={tr("Previous slide")}
            onClick={() => setHeroIdx((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
            className="absolute left-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition hover:scale-105 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label={tr("Next slide")}
            onClick={() => setHeroIdx((i) => (i + 1) % HERO_SLIDES.length)}
            className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition hover:scale-105 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* FLOATING QUICK DEPARTMENT & PRODUCT FINDER */}
        <div className="relative z-30 mx-auto -mt-12 max-w-4xl px-4">
          <form
            onSubmit={handleQuickFinder}
            className="grid gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <select
                value={selectedDeptSlug}
                onChange={(e) => setSelectedDeptSlug(e.target.value)}
                aria-label={tr("Choose department")}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 focus:border-[#0B1B7A] focus:bg-white focus:outline-none"
              >
                <option value="">{t("All Departments", "جميع الأقسام")}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative sm:col-span-5">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder={t("Search products, brands, or SKU...", "ابحث عن المنتجات أو الماركات...")}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 text-xs font-medium text-slate-900 focus:border-[#0B1B7A] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                style={{ backgroundColor: ROYAL_NAVY, color: "#FFFFFF" }}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-black uppercase tracking-wider transition hover:brightness-110 active:scale-[0.98] cursor-pointer"
              >
                <Search className="h-4 w-4" style={{ color: ROYAL_GOLD }} />
                {t("Find Products", "ابحث الآن")}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 2. DUAL PHOTO PROMO SPOTLIGHTS */}
      {hpSettings.show_promo_banners !== false && (
        <section className="mx-auto max-w-[1320px] px-4 pb-8 pt-8">
          <div className="grid gap-5 md:grid-cols-2">
            {[
              {
                title: t("FLASH DEALS", "أقوى العروض"),
                subtitle: t("Limited-time drops across tech, audio, fashion & home", "عروض حصرية على الإلكترونيات والأزياء والمنزل"),
                cta: t("SHOP DEALS", "تسوق العروض"),
                href: banner1Link,
                img: banner1Img,
              },
              {
                title: t("NEW ARRIVALS", "وصل حديثاً"),
                subtitle: t("Fresh seasonal releases from verified marketplace brands", "أحدث الإصدارات الموسمية من الماركات الموثوقة"),
                cta: t("EXPLORE NEW", "اكتشف الجديد"),
                href: banner2Link,
                img: banner2Img,
              },
            ].map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="group relative flex min-h-[195px] items-end overflow-hidden rounded-2xl bg-slate-900 p-6 text-white shadow-md"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card.img}
                  alt={card.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-65 transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  className="absolute inset-0"
                  style={{ background: "linear-gradient(to top, rgba(7,11,25,0.88), rgba(7,11,25,0.3), transparent)" }}
                />
                <div className="relative z-10 space-y-1.5">
                  <h2 className="text-2xl font-black uppercase tracking-tight text-white">{card.title}</h2>
                  <p className="text-xs font-medium text-slate-200">{card.subtitle}</p>
                  <span
                    className="mt-2 inline-block rounded-lg px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider"
                    style={{ backgroundColor: ROYAL_GOLD, color: ROYAL_NAVY_DARK }}
                  >
                    {card.cta}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. SHOP BY DEPARTMENT (5-COLUMN DIRECTORY) */}
      {hpSettings.show_featured_categories !== false && categories.length > 0 && (
        <section className="mx-auto max-w-[1320px] px-4 py-8">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-black tracking-tight text-slate-950">
              {t("Shop by Department", "تصفح حسب القسم")}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {t("Explore verified products across every storefront department", "استكشف المنتجات المعتمدة في جميع أقسام المتجر")}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {categories.map((cat) => {
              const sublinks = (cat.children || []).slice(0, 4);
              return (
                <div
                  key={cat.id}
                  style={{ backgroundColor: CARD_SURFACE }}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 p-4 transition hover:bg-white hover:shadow-md"
                >
                  <div>
                    <Link
                      href={`/category/${cat.slug}`}
                      className="flex items-center justify-between gap-2 text-xs font-black uppercase tracking-wide text-slate-900"
                    >
                      <span className="truncate">{cat.name}</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: ROYAL_NAVY }} />
                    </Link>
                    {sublinks.length > 0 && (
                      <ul className="mt-2 space-y-1 text-[11px] text-slate-500">
                        {sublinks.map((sub) => (
                          <li key={sub.slug}>
                            <Link href={`/category/${sub.slug}`} className="hover:text-slate-900 hover:underline">
                              {sub.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <Link
                    href={`/category/${cat.slug}`}
                    className="mt-4 flex h-24 items-center justify-center overflow-hidden rounded-xl bg-white p-2"
                  >
                    {cat.icon || cat.banner ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={cat.icon || cat.banner || ""}
                        alt={cat.name}
                        className="h-full w-full object-contain transition-transform group-hover:scale-105"
                      />
                    ) : (
                      <Layers className="h-8 w-8 text-slate-300" />
                    )}
                  </Link>
                </div>
              );
            })}
          </div>

          <div className="mt-7 text-center">
            <Link
              href="/categories"
              className="inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-black uppercase tracking-wider shadow-xs transition hover:brightness-105"
              style={{ backgroundColor: ROYAL_GOLD, color: ROYAL_NAVY_DARK }}
            >
              {t("View All Departments", "عرض جميع الأقسام")}
            </Link>
          </div>
        </section>
      )}

      {/* 4. ROYAL NAVY TRUST PILLARS */}
      {hpSettings.show_trust_bar !== false && (
        <section className="my-8 py-12 text-white" style={{ backgroundColor: ROYAL_NAVY_DARK }}>
          <div className="mx-auto max-w-[1320px] px-4">
            <div className="mb-9 text-center">
              <h2 className="text-lg font-black uppercase tracking-wider">
                {t("Built for Modern", "مصمم للتجارة")}{" "}
                <span style={{ color: ROYAL_GOLD }}>{t("Online Shopping", "الإلكترونية الحديثة")}</span>
              </h2>
              <p className="mt-1 text-xs text-blue-100/80">
                {t("Curated multi-vendor catalog, transparent pricing, and dependable delivery.", "كتالوج متعدد البائعين وأسعار واضحة وتوصيل موثوق.")}
              </p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: ShieldCheck,
                  title: t("Verified Sellers & Brands", "بائعون وماركات موثوقون"),
                  desc: t("Every storefront seller is vetted for authentic product listings.", "نختار البائعين الموثوقين لضمان أصالة المنتجات."),
                },
                {
                  icon: Truck,
                  title: t("Fast Tracked Delivery", "شحن سريع مع تتبع"),
                  desc: t("Dispatch across nationwide and international shipping zones.", "شحن موثوق مع تتبع مباشر للطلبات."),
                },
                {
                  icon: Clock,
                  title: t("Real-Time Stock & Pricing", "تحديث فوري للمخزون"),
                  desc: t("Live inventory counts and instant multi-currency switching.", "مخزون محدث لحظياً وتحويل فوري للعملات."),
                },
                {
                  icon: Award,
                  title: t("Retail & Wholesale Ready", "تجزئة وجملة في مكان واحد"),
                  desc: t("Order single items or submit bulk RFQs for tiered savings.", "اطلب بالتجزئة أو قدّم طلب تسعير للكميات."),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="space-y-2.5 px-3 text-center">
                    <div
                      className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10"
                      style={{ color: ROYAL_GOLD }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-xs font-black uppercase tracking-wide">{item.title}</h3>
                    <p className="text-[11px] leading-relaxed text-blue-100/80">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 5. TABBED PRODUCT SHOWCASE (GOLD PILLS + 5-COL CAROUSEL) */}
      {allProducts.length > 0 && (
        <section className="mx-auto max-w-[1320px] px-4 py-10">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-black tracking-tight text-slate-950">
              {t("Featured Marketplace Picks", "اختيارات المتجر المميزة")}
            </h2>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {filterTabs.map((tab) => {
                const active = activeDeptTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveDeptTab(tab.id);
                      setProductPage(0);
                    }}
                    style={
                      active
                        ? { backgroundColor: ROYAL_NAVY, color: "#FFFFFF" }
                        : { backgroundColor: ROYAL_GOLD, color: ROYAL_NAVY_DARK }
                    }
                    className="rounded-lg px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition hover:brightness-105 active:scale-[0.97] cursor-pointer"
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {visibleProducts.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:shadow-md"
              >
                <div>
                  <Link
                    href={`/product/${p.slug}`}
                    style={{ backgroundColor: CARD_SURFACE }}
                    className="mb-3 flex h-36 items-center justify-center overflow-hidden rounded-xl p-3"
                  >
                    {p.thumbnail ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={p.thumbnail} alt={p.name} className="h-full w-full object-contain" />
                    ) : (
                      <ShoppingBag className="h-10 w-10 text-slate-300" />
                    )}
                  </Link>
                  <Link
                    href={`/product/${p.slug}`}
                    className="line-clamp-2 text-xs font-extrabold text-slate-900 hover:underline"
                  >
                    {p.name}
                  </Link>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <p className="text-sm font-black text-slate-900">{formatPrice(p)}</p>
                    {p.has_discount && p.old_price_formatted && (
                      <span className="text-[11px] text-slate-400 line-through">{p.old_price_formatted}</span>
                    )}
                  </div>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-600">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    {p.in_stock === false
                      ? t("Restocking Soon", "يتوفر قريباً")
                      : t("In Stock · Ready to Ship", "متوفر للشحن الفوري")}
                  </p>
                </div>
                <Link
                  href={`/product/${p.slug}`}
                  className="mt-3 flex w-full items-center justify-center rounded-xl py-2 text-[10px] font-black uppercase tracking-wider text-white transition hover:brightness-110 active:scale-[0.98]"
                  style={{ backgroundColor: ROYAL_NAVY }}
                >
                  {t("View Product", "عرض المنتج")}
                </Link>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setProductPage((p) => (p - 1 + totalPages) % totalPages)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              {Array.from({ length: totalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setProductPage(idx)}
                  style={{ backgroundColor: idx === safePage ? ROYAL_NAVY : "#CBD5E1" }}
                  className={`h-2 rounded-full transition-all cursor-pointer ${idx === safePage ? "w-5" : "w-2"}`}
                />
              ))}
              <button
                type="button"
                onClick={() => setProductPage((p) => (p + 1) % totalPages)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* 6. AUTHORIZED BRANDS STRIP */}
      {hpSettings.show_top_brands !== false && brands.length > 0 && (
        <section className="mx-auto max-w-[1320px] border-t border-slate-100 px-4 py-10">
          <h2 className="mb-6 text-center text-xs font-black uppercase tracking-[0.2em] text-slate-500">
            {t("Featured Marketplace Brands", "أبرز العلامات التجارية")}
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-6 md:gap-10">
            {brands.map((b) => (
              <Link
                key={b.id}
                href={`/brand/${b.slug}`}
                className="flex h-12 items-center justify-center px-2 opacity-85 transition hover:opacity-100"
              >
                {b.logo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={b.logo} alt={b.name} className="max-h-9 max-w-[110px] object-contain" />
                ) : (
                  <span className="text-sm font-black uppercase tracking-wider text-slate-700">{b.name}</span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 7. 3-COLUMN STOREFRONT HIGHLIGHTS */}
      <section className="mx-auto max-w-[1320px] px-4 pb-12 pt-4">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              title: t("VERIFIED SELLERS", "بائعون معتمدون"),
              sub: t("Discover official brand stores and curated multi-vendor shops", "تصفح المتاجر الرسمية والبائعين المعتمدين"),
              href: "/sellers",
              img: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=80",
            },
            {
              title: t("OPEN YOUR STORE", "افتح متجرك معنا"),
              sub: t("Reach shoppers nationwide with integrated shipping & payouts", "انضم كبائع وابدأ البيع مع شحن ومدفوعات متكاملة"),
              href: "/seller/register",
              img: "https://images.unsplash.com/photo-1556740758-90de374c12ad?auto=format&fit=crop&w=900&q=80",
            },
            {
              title: t("CUSTOMER CARE", "دعم العملاء"),
              sub: t("Questions about an order, policy, or bulk quote? Contact our team", "فريق الدعم جاهز لمساعدتك في الطلبات والسياسات"),
              href: "/contact-us",
              img: "https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=900&q=80",
            },
          ].map((tile) => (
            <Link
              key={tile.title}
              href={tile.href}
              className="group relative flex h-56 items-end overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-md"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tile.img}
                alt={tile.title}
                className="absolute inset-0 h-full w-full object-cover opacity-65 transition-transform duration-500 group-hover:scale-105"
              />
              <div
                className="absolute inset-0"
                style={{ background: "linear-gradient(to top, rgba(7,11,25,0.9), rgba(7,11,25,0.28), transparent)" }}
              />
              <div
                className="pointer-events-none absolute right-0 top-0 h-24 w-24"
                style={{ backgroundColor: ROYAL_GOLD, clipPath: "polygon(35% 0, 100% 0, 100% 65%)" }}
              />
              <div className="relative z-10">
                <h3 className="text-base font-black uppercase tracking-wide text-white">{tile.title}</h3>
                <p className="mt-0.5 text-[11px] text-slate-200">{tile.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <HeroSlidesCarouselBand hpSettings={hpSettings} />
      <PromoAndLevelBannersBand hpSettings={hpSettings} includePrimaryDual={false} />
      <CategoryWiseProductShowcaseBands
        section={sections.find((s) => s.key === "category_product_showcase")}
        hpSettings={hpSettings}
      />
      <WholesaleAndGroupShowcaseBands sections={sections} themeVariant="napa_pro" />
      <CouponSpotlightBand hpSettings={hpSettings} />
      <WholesaleB2bCtaBand hpSettings={hpSettings} />
      <BrandPartnersBand partners={dbPartners} hpSettings={hpSettings} />

      {/* 8. REAL DATABASE TESTIMONIALS ONLY (No fabricated quotes) */}
      {hpSettings.show_testimonials !== false && dbTestimonials.length > 0 && (
        <section className="relative overflow-hidden py-12 text-white" style={{ backgroundColor: ROYAL_NAVY }}>
          <div className="relative z-10 mx-auto max-w-[1320px] px-4">
            <h2 className="mb-8 text-center text-lg font-black uppercase tracking-wider">
              {t("What Our Customers Say", "آراء عملائنا")}
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              {dbTestimonials.map((rev) => (
                <div key={rev.id} className="flex flex-col justify-between rounded-2xl bg-white p-5 text-slate-900 shadow-lg">
                  <div>
                    <div className="mb-2.5 flex items-center gap-0.5" style={{ color: ROYAL_GOLD }}>
                      {Array.from({ length: Math.min(5, Math.max(1, rev.rating || 5)) }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">&ldquo;{rev.quote}&rdquo;</p>
                  </div>
                  <div className="mt-4 border-t border-slate-100 pt-2.5">
                    <p className="text-xs font-black" style={{ color: ROYAL_NAVY }}>
                      {rev.author_name}
                    </p>
                    {(rev.role || rev.company) && (
                      <p className="text-[10px] font-semibold text-slate-400">
                        {[rev.role, rev.company].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 9. SIGNATURE GOLD NEWSLETTER BAND (Live API + SweetAlert2) */}
      {hpSettings.show_newsletter !== false && (
        <section className="py-10" style={{ backgroundColor: ROYAL_GOLD }}>
          <div className="mx-auto max-w-[780px] px-4 text-center">
            <h2 className="text-base font-black uppercase tracking-wider md:text-lg" style={{ color: ROYAL_NAVY_DARK }}>
              {t("Sign Up for Exclusive Drops & Member Offers", "اشترك للحصول على العروض الحصرية")}
            </h2>
            <p className="mt-1 text-xs font-semibold" style={{ color: "rgba(7,17,82,0.82)" }}>
              {t(
                "Receive weekly flash deals, seasonal launches, and verified store vouchers.",
                "احصل على العروض الأسبوعية وأحدث المنتجات وكوبونات الخصم."
              )}
            </p>
            <form onSubmit={handleNewsletter} className="mx-auto mt-4 flex max-w-md flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder={t("Enter your email address...", "أدخل بريدك الإلكتروني...")}
                  className="h-11 w-full rounded-xl border border-[#0B1B7A]/20 bg-white pl-9 pr-3 text-xs font-medium text-slate-900 focus:border-[#0B1B7A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={subscribing}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-5 text-xs font-black uppercase tracking-wider text-white transition hover:brightness-110 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: ROYAL_NAVY }}
              >
                {subscribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {t("Subscribe", "اشترك")}
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
