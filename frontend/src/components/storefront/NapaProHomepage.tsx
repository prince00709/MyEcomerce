"use client";

import React, { useMemo, useState } from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mail,
  Search,
  ShieldCheck,
  Star,
  Truck,
  Wrench,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import type { ApiResponse, HomepageSectionEntry } from "@/types";
import { tr, localizePair } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface NapaCategoryItem {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  banner?: string | null;
  children?: Array<{ id?: number; name: string; slug: string }>;
}

interface NapaBrandItem {
  id: number;
  name: string;
  slug: string;
  logo?: string | null;
}

interface NapaProductItem {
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

const NAPA_NAVY = "#08108A";
const NAPA_NAVY_DARK = "#060B66";
const NAPA_GOLD = "#F6BE13";
const NAPA_LIME = "#D6F52B";
const NAPA_HERO_BG = "#05080D";
const NAPA_CARD_BG = "#F6F7FB";

const DEFAULT_PART_SUBLINKS: Record<number, string[]> = {
  0: ["Oil Filters", "Air Filters", "Cabin Filters", "Fuel Filters"],
  1: ["Brake Pads", "Brake Discs", "Brake Calipers", "Wear Sensors"],
  2: ["Control Arms", "Shock Absorbers", "Wheel Bearings", "Ball Joints"],
  3: ["Timing Belts", "Spark Plugs", "Alternators", "Gaskets & Seals"],
  4: ["Starter Motors", "Ignition Coils", "Sensors & Relays", "Headlight Bulbs"],
  5: ["Radiators", "Water Pumps", "Thermostats", "Cooling Fans"],
  6: ["Engine Oil 5W-30", "ATF Fluids", "Coolant & Antifreeze", "Brake Fluid"],
  7: ["AGM Batteries", "Heavy Duty Batteries", "Battery Chargers", "Terminals"],
  8: ["Front Wiper Blades", "Rear Wipers", "Washer Pumps", "Screenwash"],
  9: ["Socket Sets", "Torque Wrenches", "Diagnostic Scanners", "Workshop Jacks"],
};

const HERO_SLIDES = [
  {
    get eyebrow() { return tr("ecomerceNext PRO"); },
    get headlineTop() { return tr("BUILT FOR"); },
    get headlineAccent() { return tr("THE JOB"); },
    get subtitle() { return tr("Professional-grade OEM & aftermarket spare parts designed for strength, precision, and everyday Gulf climate reliability."); },
    get cta() { return tr("FIND OUT MORE"); },
    href: "/search",
    image:
      "https://images.unsplash.com/photo-1530046339160-ce3e530c7d2f?auto=format&fit=crop&w=1400&q=80",
  },
  {
    get eyebrow() { return tr("GENUINE OEM STOCK"); },
    get headlineTop() { return tr("EXACT FIT"); },
    get headlineAccent() { return tr("EVERY VEHICLE"); },
    get subtitle() { return tr("Verify compatibility across 16+ vehicle makes, 66+ models, and 50,000+ genuine SKUs with same-day KSA dispatch."); },
    get cta() { return tr("SHOP PARTS NOW"); },
    href: "/categories",
    image:
      "https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=1400&q=80",
  },
];

export function NapaProHomepage({ sections }: NapaProHomepageProps) {
  const router = useRouter();
  const { isArabic } = useApp();
  const t = (en: string, ar: string) => localizePair(en, ar);

  const formatPrice = (p: NapaProductItem) => {
    if (p.price_formatted) return p.price_formatted;
    const amt = Number(p.price ?? p.unit_price ?? 0);
    return `${baseCurrencySymbol()} ${amt.toLocaleString(intlLocale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const [heroIdx, setHeroIdx] = useState(0);
  const [finderMode, setFinderMode] = useState<"vin" | "vehicle">("vin");
  const [vinInput, setVinInput] = useState("");
  const [makeId, setMakeId] = useState("");
  const [modelId, setModelId] = useState("");
  const [year, setYear] = useState("");
  const [engineId, setEngineId] = useState("");
  const [activePartTab, setActivePartTab] = useState<string>("all");
  const [productPage, setProductPage] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const sectionMap = useMemo(() => {
    const map: Record<string, Record<string, unknown>> = {};
    for (const sec of sections) {
      map[sec.key] = (sec.data || {}) as Record<string, unknown>;
    }
    return map;
  }, [sections]);

  const { data: makes = [] } = useQuery({
    queryKey: ["napa-vehicle-makes"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>("/vehicles/makes")).data.data || [],
  });

  const { data: models = [] } = useQuery({
    queryKey: ["napa-vehicle-models", makeId],
    enabled: Boolean(makeId),
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/vehicles/makes/${makeId}/models`)).data
        .data || [],
  });

  const { data: years = [] } = useQuery({
    queryKey: ["napa-vehicle-years", modelId],
    enabled: Boolean(modelId),
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ years: number[] }>>(`/vehicles/models/${modelId}/years`)).data.data?.years ||
      [],
  });

  const { data: engines = [] } = useQuery({
    queryKey: ["napa-vehicle-engines", modelId],
    enabled: Boolean(modelId),
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/vehicles/models/${modelId}/engines`))
        .data.data || [],
  });

  const handleVehicleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (makeId) params.set("vehicle_make_id", makeId);
    if (modelId) params.set("vehicle_model_id", modelId);
    if (year) params.set("vehicle_year", year);
    if (engineId) params.set("vehicle_engine_id", engineId);
    router.push(`/search?${params.toString()}`);
  };

  const handleVinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vinInput.trim()) return;
    router.push(`/search?q=${encodeURIComponent(vinInput.trim())}`);
  };

  const categories = (
    ((sectionMap.categories?.categories || sectionMap.categories?.items) as NapaCategoryItem[]) || []
  ).slice(0, 10);

  const brands = (
    ((sectionMap.brands?.brands || sectionMap.brands?.items) as NapaBrandItem[]) || []
  ).slice(0, 10);

  const allProducts = useMemo(() => {
    const merged: NapaProductItem[] = [
      ...(((sectionMap.featured?.products || sectionMap.featured?.items) as NapaProductItem[]) || []),
      ...(((sectionMap.best_selling?.products || sectionMap.best_selling?.items) as NapaProductItem[]) || []),
      ...(((sectionMap.flash_deals?.products || sectionMap.flash_deals?.items) as NapaProductItem[]) || []),
    ];
    const seen = new Set<number>();
    return merged.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [sectionMap]);

  const filterTabs = useMemo(() => {
    const tabs = [{ id: "all", label: t("ALL PARTS", "جميع القطع") }];
    categories.slice(0, 7).forEach((cat) => {
      tabs.push({ id: String(cat.id), label: cat.name.toUpperCase() });
    });
    return tabs;
  }, [categories, isArabic]);

  const filteredProducts = useMemo(() => {
    if (activePartTab === "all") return allProducts;
    const list = allProducts.filter((p) => String(p.category?.id ?? "") === activePartTab);
    return list.length > 0 ? list : allProducts;
  }, [allProducts, activePartTab]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / 5));
  const safePage = Math.min(productPage, totalPages - 1);
  const visibleProducts = filteredProducts.slice(safePage * 5, safePage * 5 + 5);

  const activeSlide = HERO_SLIDES[heroIdx % HERO_SLIDES.length];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* =====================================================================
          1. DARK HERO CAROUSEL + CENTERED FLOATING VEHICLE LOOKUP CARD
      ====================================================================== */}
      <section className="relative bg-white pb-6">
        <div
          className="relative w-full text-white"
          style={{ backgroundColor: NAPA_HERO_BG }}
        >
          <div className="relative mx-auto max-w-[1380px] px-6 py-8 md:px-14 md:py-10">
            <div className="flex flex-col items-center gap-8 md:flex-row">
              {/* Left Copy Panel */}
              <div className="relative z-10 w-full pb-8 md:pb-12" style={{ flex: "0 0 42%" }}>
                <p className="text-sm font-black uppercase tracking-[0.26em] text-white">
                  {activeSlide.eyebrow}
                </p>
                <h1 className="mt-2 text-4xl font-black uppercase leading-[0.94] tracking-tight sm:text-5xl lg:text-6xl">
                  <span className="block" style={{ color: NAPA_LIME }}>
                    {activeSlide.headlineTop}
                  </span>
                  <span className="block" style={{ color: NAPA_LIME }}>
                    {activeSlide.headlineAccent}
                  </span>
                </h1>
                <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-200 sm:text-sm">
                  {activeSlide.subtitle}
                </p>
                <div className="mt-6">
                  <Link
                    href={activeSlide.href}
                    style={{ backgroundColor: NAPA_LIME, color: "#05080D" }}
                    className="inline-flex items-center gap-2 rounded px-5 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition hover:brightness-105"
                  >
                    {activeSlide.cta}
                  </Link>
                </div>
              </div>

              {/* Right Framed Emerald/Lime-Lit Automotive Visual */}
              <div className="relative w-full min-w-0 flex-1">
                <div
                  className="relative w-full overflow-hidden rounded border border-white/30 shadow-2xl"
                  style={{
                    height: 340,
                    background:
                      "radial-gradient(circle at 60% 45%, rgba(74, 222, 128, 0.38), rgba(6, 78, 59, 0.6) 48%, #04090A 100%)",
                  }}
                >
                  <img
                    src={activeSlide.image}
                    alt={activeSlide.headlineTop}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    className="block opacity-90"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(120deg, rgba(5,8,13,0.45) 0%, rgba(22,163,74,0.34) 55%, rgba(214,245,43,0.22) 100%)",
                    }}
                  />
                  <span
                    className="absolute right-3 top-3 rounded border px-2.5 py-1 text-[10px] font-black uppercase tracking-widest"
                    style={{
                      backgroundColor: "rgba(5,8,13,0.78)",
                      borderColor: "rgba(214,245,43,0.45)",
                      color: NAPA_LIME,
                    }}
                  >
                    {activeSlide.eyebrow}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Left / Right Circular Carousel Arrows */}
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

        {/* FLOATING CENTERED VEHICLE LOOKUP CARD */}
        <div
          className="relative z-30 mx-auto -mt-14 px-4 transition-all duration-200"
          style={{ maxWidth: finderMode === "vin" ? "470px" : "940px" }}
        >
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 shadow-2xl">
            <div className="grid grid-cols-2 border-b border-slate-200 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setFinderMode("vin")}
                style={
                  finderMode === "vin"
                    ? { color: NAPA_NAVY, borderBottom: `2px solid ${NAPA_NAVY}`, backgroundColor: "#FFFFFF" }
                    : { backgroundColor: "#F8FAFC", color: "#64748B" }
                }
                className="py-2.5 text-center transition cursor-pointer"
              >
                {t("By Registration", "برقم اللوحة / VIN")}
              </button>
              <button
                type="button"
                onClick={() => setFinderMode("vehicle")}
                style={
                  finderMode === "vehicle"
                    ? { color: NAPA_NAVY, borderBottom: `2px solid ${NAPA_NAVY}`, backgroundColor: "#FFFFFF" }
                    : { backgroundColor: "#F8FAFC", color: "#64748B" }
                }
                className="py-2.5 text-center transition cursor-pointer"
              >
                {t("By Make & Model", "حسب الشركة والموديل")}
              </button>
            </div>

            <div className="p-4">
              {finderMode === "vin" ? (
                <div className="text-center">
                  <form onSubmit={handleVinSubmit} className="flex items-stretch gap-2">
                    <div
                      className="flex flex-1 overflow-hidden rounded"
                      style={{ border: `2px solid ${NAPA_NAVY}`, backgroundColor: NAPA_GOLD }}
                    >
                      <div
                        className="flex flex-col items-center justify-center px-2.5 text-[8px] font-black uppercase tracking-wider text-white"
                        style={{ backgroundColor: NAPA_NAVY }}
                      >
                        <Car className="h-3 w-3" style={{ color: NAPA_GOLD }} />
                        <span>KSA</span>
                      </div>
                      <input
                        type="text"
                        value={vinInput}
                        onChange={(e) => setVinInput(e.target.value)}
                        placeholder={t("ENTER REG / VIN", "أدخل رقم VIN")}
                        style={{ backgroundColor: NAPA_GOLD, color: NAPA_NAVY }}
                        className="h-10 w-full px-2.5 text-center text-xs font-black uppercase tracking-wider focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      style={{ backgroundColor: NAPA_NAVY, color: "#FFFFFF" }}
                      className="h-10 shrink-0 rounded px-4 text-[10px] font-black uppercase tracking-wider shadow-xs transition hover:brightness-110 cursor-pointer"
                    >
                      {t("FIND MY VEHICLE", "ابحث الآن")}
                    </button>
                  </form>
                  <p className="mt-2 text-[11px] text-slate-500">
                    {t("Can't find your vehicle?", "لا تعرف رقم الهيكل؟")}{" "}
                    <button
                      type="button"
                      onClick={() => setFinderMode("vehicle")}
                      style={{ color: NAPA_NAVY }}
                      className="font-bold underline hover:no-underline cursor-pointer"
                    >
                      {t("Search by Make & Model", "اختر الشركة والموديل")}
                    </button>
                  </p>
                </div>
              ) : (
                <form onSubmit={handleVehicleSubmit} className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-5">
                  <SearchableSelect
                    variant="light"
                    value={makeId}
                    onChange={(val) => {
                      setMakeId(val);
                      setModelId("");
                      setYear("");
                      setEngineId("");
                    }}
                    options={makes.map((m) => ({ value: String(m.id), label: m.name }))}
                    placeholder={t("Select Make", "اختر المصنّع")}
                    searchPlaceholder={t("Search make...", "ابحث عن المصنّع...")}
                  />
                  <SearchableSelect
                    variant="light"
                    value={modelId}
                    disabled={!makeId}
                    onChange={(val) => {
                      setModelId(val);
                      setYear("");
                      setEngineId("");
                    }}
                    options={models.map((m) => ({ value: String(m.id), label: m.name }))}
                    placeholder={t("Select Model", "اختر الموديل")}
                    searchPlaceholder={t("Search model...", "ابحث عن الموديل...")}
                  />
                  <SearchableSelect
                    variant="light"
                    value={year}
                    disabled={!modelId}
                    onChange={(val) => setYear(val)}
                    options={years.map((y) => ({ value: String(y), label: String(y) }))}
                    placeholder={t("Select Year", "اختر السنة")}
                    searchPlaceholder={t("Search year...", "ابحث عن السنة...")}
                  />
                  <SearchableSelect
                    variant="light"
                    value={engineId}
                    disabled={!modelId}
                    onChange={(val) => setEngineId(val)}
                    options={engines.map((e) => ({ value: String(e.id), label: e.name }))}
                    placeholder={t("Any Engine", "جميع المحركات")}
                    searchPlaceholder={t("Search engine...", "ابحث عن المحرك...")}
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: NAPA_NAVY, color: "#FFFFFF" }}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-black uppercase tracking-wider transition hover:brightness-110 cursor-pointer"
                  >
                    <Search className="h-4 w-4" style={{ color: NAPA_GOLD }} />
                    {t("FIND PARTS", "ابحث عن القطع")}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. DUAL PHOTO-BACKED PROMO CARDS (HOT DEALS & TOOLING DEALS)
      ====================================================================== */}
      <section className="mx-auto max-w-[1320px] px-4 pb-8 pt-8">
        <div className="grid gap-5 md:grid-cols-2">
          {[
            {
              title: t("HOT DEALS", "أقوى العروض"),
              subtitle: t("Great deals on oils, filters, brakes & batteries", "عروض حصرية على الزيوت والفلاتر والفحمات والبطاريات"),
              cta: t("SHOP NOW", "تسوق الآن"),
              href: "/flash-deals",
              img: "https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=1000&q=80",
            },
            {
              title: t("TOOLING DEALS", "عروض العدد والورش"),
              subtitle: t("Save on workshop essentials & OEM diagnostic tools", "وفّر على مستلزمات الورش وأدوات الفحص الأصلية"),
              cta: t("SHOP NOW", "تسوق الآن"),
              href: "/search?sort=newest",
              img: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1000&q=80",
            },
          ].map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group relative flex min-h-[195px] items-end overflow-hidden rounded-md bg-slate-900 p-6 text-white shadow-md"
            >
              <img
                src={card.img}
                alt={card.title}
                className="absolute inset-0 h-full w-full object-cover opacity-60 transition-transform duration-500 group-hover:scale-105"
              />
              <div
                className="absolute inset-0"
                style={{ background: "linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0.35), transparent)" }}
              />
              <div className="relative z-10 space-y-1.5">
                <h2 className="text-2xl font-black uppercase italic tracking-tight text-white">
                  {card.title}
                </h2>
                <p className="text-xs font-medium text-slate-200">{card.subtitle}</p>
                <span
                  className="mt-2 inline-block rounded px-3.5 py-1 text-[10px] font-black uppercase tracking-wider"
                  style={{ backgroundColor: NAPA_GOLD, color: NAPA_NAVY }}
                >
                  {card.cta}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* =====================================================================
          3. SHOP BY PART TYPE (5-COLUMN × 2-ROW = 10 CARDS WITH SUB-LINKS)
      ====================================================================== */}
      <section className="mx-auto max-w-[1320px] px-4 py-8">
        <div className="mb-6 text-center">
          <h2 className="text-lg font-black uppercase tracking-wider text-slate-900">
            {t("SHOP BY PART TYPE", "تصفح حسب نوع القطعة")}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {t("Explore genuine replacement parts across every vehicle system", "استكشف قطع الغيار الأصلية لجميع أنظمة المركبة")}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {categories.map((cat, idx) => {
            const sublinks =
              cat.children && cat.children.length > 0
                ? cat.children.slice(0, 4).map((c) => ({ label: c.name, href: `/category/${c.slug}` }))
                : (DEFAULT_PART_SUBLINKS[idx % 10] || DEFAULT_PART_SUBLINKS[0]).map((label) => ({
                    label: tr(label),
                    href: `/category/${cat.slug}`,
                  }));

            return (
              <div
                key={cat.id}
                style={{ backgroundColor: NAPA_CARD_BG }}
                className="group flex flex-col justify-between rounded-md border border-slate-200/90 p-4 transition hover:bg-white hover:shadow-md"
              >
                <div>
                  <Link
                    href={`/category/${cat.slug}`}
                    className="flex items-center justify-between gap-2 text-xs font-black uppercase tracking-wide text-slate-900"
                  >
                    <span className="truncate">{cat.name}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: NAPA_GOLD }} />
                  </Link>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-500">
                    {sublinks.map((sub) => (
                      <li key={sub.label}>
                        <Link href={sub.href} className="hover:underline">
                          {sub.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/category/${cat.slug}`}
                  className="mt-4 flex h-24 items-center justify-center overflow-hidden rounded bg-white p-2"
                >
                  {cat.icon || cat.banner ? (
                    <img
                      src={cat.icon || cat.banner || ""}
                      alt={cat.name}
                      className="h-full w-full object-contain transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <Wrench className="h-8 w-8 text-slate-300" />
                  )}
                </Link>
              </div>
            );
          })}
        </div>

        <div className="mt-7 text-center">
          <Link
            href="/categories"
            className="inline-flex items-center gap-2 rounded px-6 py-2.5 text-[11px] font-black uppercase tracking-wider shadow-xs transition hover:brightness-105"
            style={{ backgroundColor: NAPA_GOLD, color: NAPA_NAVY }}
          >
            {t("VIEW ALL CATEGORIES", "عرض جميع الأقسام")}
          </Link>
        </div>
      </section>

      {/* =====================================================================
          4. FULL-WIDTH CHEVRON SPLIT: "THE RIGHT PARTS FOR YOUR VEHICLE"
      ====================================================================== */}
      <section className="relative my-8 overflow-hidden text-white" style={{ backgroundColor: NAPA_NAVY }}>
        <div className="mx-auto grid max-w-[1440px] items-stretch md:grid-cols-12">
          <div className="relative z-10 flex flex-col justify-center space-y-4 px-6 py-12 md:col-span-6 md:pl-16 md:pr-10">
            <h2 className="text-2xl font-black uppercase leading-tight tracking-tight md:text-3xl">
              <span style={{ color: NAPA_GOLD }}>{t("THE RIGHT PARTS", "القطع الصحيحة")}</span>
              <br />
              {t("FOR YOUR VEHICLE", "لسيارتك بالضبط")}
            </h2>
            <p className="max-w-lg text-xs leading-relaxed text-blue-100/90 md:text-sm">
              {t(
                "At ecomerceNext, we supply genuine OEM and certified aftermarket components matched directly to your vehicle's Make, Model, Year, and Engine.",
                "في إيكوميرس نكست لقطع الغيار، نوفر قطع غيار أصلية وبديلة معتمدة مطابقة تماماً لموديل وسنة ومحرك سيارتك."
              )}
            </p>
            <p className="max-w-lg text-xs leading-relaxed text-blue-100/80">
              {t(
                "Backed by verified Gulf fitment data, multi-warehouse stock, and instant B2B wholesale pricing.",
                "مدعومة ببيانات توافق خليجية معتمدة ومخزون متعدد المستودعات وأسعار جملة فورية."
              )}
            </p>
            <div className="pt-1">
              <Link
                href="/search"
                className="inline-flex items-center gap-2 rounded px-5 py-2 text-[11px] font-black uppercase tracking-wider transition hover:brightness-105"
                style={{ backgroundColor: NAPA_GOLD, color: NAPA_NAVY }}
              >
                {t("FIND OUT MORE", "اكتشف المزيد")}
              </Link>
            </div>
          </div>

          <div className="relative min-h-[260px] md:col-span-6 md:min-h-[340px]">
            <div
              className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-20 md:block"
              style={{
                backgroundColor: NAPA_GOLD,
                clipPath: "polygon(0 0, 55% 0, 100% 50%, 55% 100%, 0 100%, 45% 50%)",
              }}
            />
            <div
              className="pointer-events-none absolute inset-y-0 -left-5 z-10 hidden w-20 md:block"
              style={{
                backgroundColor: NAPA_NAVY,
                clipPath: "polygon(0 0, 55% 0, 100% 50%, 55% 100%, 0 100%, 45% 50%)",
              }}
            />
            <img
              src="https://images.unsplash.com/photo-1615906655593-ad0386982a0f?auto=format&fit=crop&w=1200&q=80"
              alt={tr("Brake disc fitment")}
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. AUTHORISED RETAILER OF LEADING BRANDS
      ====================================================================== */}
      {brands.length > 0 && (
        <section className="mx-auto max-w-[1320px] px-4 py-8">
          <h2 className="mb-6 text-center text-xs font-black uppercase tracking-[0.2em] text-slate-700">
            {t("AUTHORISED RETAILER OF LEADING BRANDS", "موزع معتمد لأشهر الماركات العالمية")}
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-6 md:gap-10">
            {brands.map((b) => (
              <Link
                key={b.id}
                href={`/brand/${b.slug}`}
                className="flex h-12 items-center justify-center px-2 opacity-85 transition hover:opacity-100"
              >
                {b.logo ? (
                  <img src={b.logo} alt={b.name} className="max-h-9 max-w-[110px] object-contain" />
                ) : (
                  <span className="text-sm font-black uppercase tracking-wider text-slate-700">{b.name}</span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* =====================================================================
          6. TWO STACKED CHEVRON FEATURE BANNERS
      ====================================================================== */}
      <section className="mx-auto max-w-[1320px] space-y-5 px-4 py-6">
        <div
          className="relative flex flex-col overflow-hidden rounded-md text-white shadow-md md:flex-row"
          style={{ backgroundColor: NAPA_NAVY }}
        >
          <div className="relative z-10 flex w-full flex-col justify-center space-y-3 p-7 md:pl-10" style={{ flex: "0 0 42%" }}>
            <h3 className="text-lg font-black uppercase leading-snug tracking-wide">
              {t("AUTO PARTS BUILT", "قطع غيار مصممة")}
              <br />
              <span style={{ color: NAPA_GOLD }}>{t("FOR PERFORMANCE", "للأداء العالي")}</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/brands"
                className="rounded px-4 py-1.5 text-[10px] font-black uppercase tracking-wider"
                style={{ backgroundColor: NAPA_GOLD, color: NAPA_NAVY }}
              >
                {t("OUR BRANDS", "ماركاتنا")}
              </Link>
              <Link
                href="/search"
                className="rounded bg-white px-4 py-1.5 text-[10px] font-black uppercase tracking-wider"
                style={{ color: NAPA_NAVY }}
              >
                {t("SHOP NOW", "تسوق الآن")}
              </Link>
            </div>
          </div>
          <div className="relative w-full min-w-0 flex-1" style={{ height: 195 }}>
            <div
              className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-16 md:block"
              style={{
                backgroundColor: NAPA_GOLD,
                clipPath: "polygon(0 0, 45% 0, 100% 100%, 55% 100%)",
              }}
            />
            <img
              src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80"
              alt={tr("Performance Auto Parts")}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
              className="block"
            />
          </div>
        </div>

        <div
          className="relative grid overflow-hidden rounded-md text-white shadow-md md:grid-cols-12"
          style={{ backgroundColor: NAPA_NAVY }}
        >
          <div className="relative min-h-[220px] md:col-span-6">
            <img
              src="https://images.unsplash.com/photo-1580674285054-bed31e145f59?auto=format&fit=crop&w=1200&q=80"
              alt={tr("Express Automotive Parts Delivery")}
              className="h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-16 md:block"
              style={{
                backgroundColor: NAPA_GOLD,
                clipPath: "polygon(45% 0, 100% 0, 55% 100%, 0 100%)",
              }}
            />
          </div>
          <div className="relative z-10 flex flex-col justify-center space-y-3 p-7 md:col-span-6 md:px-10">
            <h3 className="text-xl font-black uppercase leading-tight tracking-wide">
              {t("REGIONAL LEADER IN", "الريادة في قطاع")}
              <br />
              <span style={{ color: NAPA_GOLD }}>{t("AUTOMOTIVE PARTS", "قطع غيار السيارات")}</span>
            </h3>
            <p className="text-xs leading-relaxed text-blue-100/90">
              {t(
                "Connecting workshops, parts retailers, and commercial fleet operators across Saudi Arabia with verified OEM stock, ZATCA e-invoicing, and express courier dispatch.",
                "نربط الورش وموزعي القطع وأساطيل الشركات في المملكة بمخزون أصلي معتمد وفواتير إلكترونية وشحن سريع."
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/rfq"
                className="rounded px-4 py-1.5 text-[10px] font-black uppercase tracking-wider"
                style={{ backgroundColor: NAPA_GOLD, color: NAPA_NAVY }}
              >
                {t("B2B TRADE DESK", "مكتب الأعمال B2B")}
              </Link>
              <Link
                href="/contact"
                className="rounded bg-white px-4 py-1.5 text-[10px] font-black uppercase tracking-wider"
                style={{ color: NAPA_NAVY }}
              >
                {t("CONTACT US", "تواصل معنا")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          7. WHY USE ecomerceNext AUTO PARTS (ROYAL NAVY 4-COLUMN BAND)
      ====================================================================== */}
      <section className="my-8 py-12 text-white" style={{ backgroundColor: NAPA_NAVY_DARK }}>
        <div className="mx-auto max-w-[1320px] px-4">
          <div className="mb-9 text-center">
            <h2 className="text-lg font-black uppercase tracking-wider">
              {t("WHY USE", "لماذا تختار")}{" "}
              <span style={{ color: NAPA_GOLD }}>{t("ecomerceNext AUTO PARTS", "إيكوميرس نكست لقطع الغيار")}</span>
            </h2>
            <p className="mt-1 text-xs text-blue-100/80">
              {t(
                "Trusted by professional mechanics, fleet managers, and drivers nationwide.",
                "الخيار الموثوق للورش الفنية ومديري الأساطيل والسائقين في كل مكان."
              )}
            </p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ShieldCheck,
                title: t("100% Genuine & Verified", "أصلي ومعتمد 100%"),
                desc: t("Every part sourced from authorised OEM & OES manufacturers.", "كل قطعة من مصنّعين وموزعين معتمدين."),
              },
              {
                icon: Truck,
                title: t("Express KSA Delivery", "توصيل سريع للمملكة"),
                desc: t("Same-day dispatch from regional warehouses with live tracking.", "شحن في نفس اليوم مع تتبع مباشر للطلب."),
              },
              {
                icon: Clock,
                title: t("Instant Fitment Lookup", "فحص توافق فوري"),
                desc: t("Search by Make, Model, Year, Engine or 17-digit VIN.", "ابحث بالموديل والسنة والمحرك أو رقم الهيكل."),
              },
              {
                icon: Award,
                title: t("Tiered Wholesale Pricing", "أسعار جملة متدرجة"),
                desc: t("Unlock B2B volume discounts, RFQ quotes & ZATCA invoices.", "خصومات كميات للأعمال وعروض أسعار وفواتير ضريبية."),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="space-y-2.5 px-3 text-center">
                  <div
                    className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-white/10"
                    style={{ color: NAPA_GOLD }}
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

      {/* =====================================================================
          8. MAINTENANCE & ACCESSORIES (GOLD PILLS + 5-COL PRODUCT CAROUSEL)
      ====================================================================== */}
      <section className="mx-auto max-w-[1320px] px-4 py-10">
        <div className="mb-6 text-center">
          <h2 className="text-lg font-black uppercase tracking-wider text-slate-900">
            {t("MAINTENANCE & ACCESSORIES", "قطع الصيانة والإكسسوارات")}
          </h2>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {filterTabs.map((tab) => {
              const active = activePartTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActivePartTab(tab.id);
                    setProductPage(0);
                  }}
                  style={
                    active
                      ? { backgroundColor: NAPA_NAVY, color: "#FFFFFF" }
                      : { backgroundColor: NAPA_GOLD, color: NAPA_NAVY }
                  }
                  className="rounded px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition hover:brightness-105 cursor-pointer"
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
              className="flex flex-col justify-between rounded-md border border-slate-200 bg-white p-4 shadow-2xs transition hover:shadow-md"
            >
              <div>
                <Link
                  href={`/product/${p.slug}`}
                  style={{ backgroundColor: NAPA_CARD_BG }}
                  className="mb-3 flex h-36 items-center justify-center overflow-hidden rounded p-3"
                >
                  {p.thumbnail ? (
                    <img src={p.thumbnail} alt={p.name} className="h-full w-full object-contain" />
                  ) : (
                    <Wrench className="h-10 w-10 text-slate-300" />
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
                    : t("In Stock • Ready to Ship", "متوفر للشحن الفوري")}
                </p>
              </div>
              <Link
                href={`/product/${p.slug}`}
                className="mt-3 flex w-full items-center justify-center rounded py-2 text-[10px] font-black uppercase tracking-wider text-white transition hover:brightness-110"
                style={{ backgroundColor: NAPA_NAVY }}
              >
                {t("VIEW PRODUCT", "عرض المنتج")}
              </Link>
            </div>
          ))}
        </div>

        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setProductPage((p) => (p - 1 + totalPages) % totalPages)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 text-slate-600 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {Array.from({ length: totalPages }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setProductPage(idx)}
                style={{ backgroundColor: idx === safePage ? NAPA_NAVY : "#CBD5E1" }}
                className={`h-2 rounded-full transition-all cursor-pointer ${idx === safePage ? "w-5" : "w-2"}`}
              />
            ))}
            <button
              type="button"
              onClick={() => setProductPage((p) => (p + 1) % totalPages)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 text-slate-600 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      {/* =====================================================================
          9. 3-COLUMN CORNER-RIBBON PHOTO CARDS
      ====================================================================== */}
      <section className="mx-auto max-w-[1320px] px-4 pb-12 pt-4">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              title: t("A STORE NEAR YOU", "فروعنا ومستودعاتنا"),
              sub: t("Riyadh, Jeddah & Dammam distribution hubs", "مراكز توزيع في الرياض وجدة والدمام"),
              href: "/contact",
              img: "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=80",
            },
            {
              title: t("BE A PART OF IT", "انضم كمورد معتمد"),
              sub: t("Sell genuine parts to verified B2B workshops", "بع قطعك الأصلية لآلاف الورش والعملاء"),
              href: "/seller/register",
              img: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=900&q=80",
            },
            {
              title: t("OUR STORY, YOUR FUTURE", "قصتنا ومستقبل أعمالك"),
              sub: t("Powering Saudi Arabia's automotive aftermarket", "شريكك الأول في سوق قطع الغيار بالمملكة"),
              href: "/page/about-us",
              img: "https://images.unsplash.com/photo-1504222490345-c075b6008014?auto=format&fit=crop&w=900&q=80",
            },
          ].map((tile) => (
            <Link
              key={tile.title}
              href={tile.href}
              className="group relative flex h-56 items-end overflow-hidden rounded-md bg-slate-900 p-5 text-white shadow-md"
            >
              <img
                src={tile.img}
                alt={tile.title}
                className="absolute inset-0 h-full w-full object-cover opacity-65 transition-transform duration-500 group-hover:scale-105"
              />
              <div
                className="absolute inset-0"
                style={{ background: "linear-gradient(to top, rgba(0,0,0,0.9), rgba(0,0,0,0.3), transparent)" }}
              />
              <div
                className="pointer-events-none absolute right-0 top-0 h-28 w-28"
                style={{
                  backgroundColor: NAPA_GOLD,
                  clipPath: "polygon(35% 0, 100% 0, 100% 65%)",
                }}
              />
              <div className="relative z-10">
                <h3 className="text-base font-black uppercase tracking-wide text-white">{tile.title}</h3>
                <p className="mt-0.5 text-[11px] text-slate-200">{tile.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* =====================================================================
          10. CUSTOMER REVIEWS (ROYAL NAVY + DIAGONAL CHEVRON ACCENTS)
      ====================================================================== */}
      <section className="relative overflow-hidden py-12 text-white" style={{ backgroundColor: NAPA_NAVY }}>
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "repeating-linear-gradient(125deg, transparent 0 110px, #F6BE13 110px 114px, transparent 114px 240px)",
          }}
        />
        <div className="relative z-10 mx-auto max-w-[1320px] px-4">
          <h2 className="mb-8 text-center text-lg font-black uppercase tracking-wider">
            {t("DON'T JUST TAKE OUR WORD FOR IT,", "لا تكتفِ بكلامنا،")}{" "}
            <span style={{ color: NAPA_GOLD }}>{t("SEE WHAT OUR CUSTOMERS SAY", "اطّلع على آراء عملائنا")}</span>
          </h2>
          <div className="grid gap-4 md:grid-cols-4">
            {[
              {
                name: "Khalid Al-Mansoor",
                role: tr("Workshop Owner, Riyadh"),
                text: tr("Fastest OEM brake & filter sourcing in KSA. Every part matched our fleet vehicles on the very first order."),
              },
              {
                name: "Tariq Al-Harbi",
                role: tr("Fleet Manager, Jeddah"),
                text: tr("The vehicle fitment finder and B2B wholesale pricing cut our maintenance downtime in half."),
              },
              {
                name: "Faisal Al-Otaibi",
                role: tr("Auto Parts Retailer"),
                text: tr("Genuine Bosch, Denso & Toyota OEM stock with reliable next-day courier delivery across the Kingdom."),
              },
              {
                name: "Omar Al-Qahtani",
                role: tr("Service Center Lead"),
                text: tr("Clear ZATCA VAT invoices, responsive support team, and zero wrong-part returns."),
              },
            ].map((rev) => (
              <div key={rev.name} className="flex flex-col justify-between rounded-md bg-white p-5 text-slate-900 shadow-lg">
                <div>
                  <div className="mb-2.5 flex items-center gap-0.5" style={{ color: NAPA_GOLD }}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">&ldquo;{rev.text}&rdquo;</p>
                </div>
                <div className="mt-4 border-t border-slate-100 pt-2.5">
                  <p className="text-xs font-black" style={{ color: NAPA_NAVY }}>
                    {rev.name}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400">{rev.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          11. SIGNATURE GOLD NEWSLETTER BAND
      ====================================================================== */}
      <section className="py-10" style={{ backgroundColor: NAPA_GOLD }}>
        <div className="mx-auto max-w-[780px] px-4 text-center">
          <h2 className="text-base font-black uppercase tracking-wider md:text-lg" style={{ color: NAPA_NAVY }}>
            {t("SIGN UP NOW TO RECEIVE EXCLUSIVE OFFERS & DISCOUNTS", "اشترك الآن للحصول على عروض وخصومات حصرية")}
          </h2>
          <p className="mt-1 text-xs font-medium" style={{ color: "rgba(8,16,138,0.85)" }}>
            {t(
              "Get weekly flash deals, OEM restock alerts, and B2B wholesale vouchers straight to your inbox.",
              "احصل على عروض أسبوعية وتنبيهات توفر القطع وكوبونات الجملة مباشرة إلى بريدك."
            )}
          </p>
          {subscribed ? (
            <p
              className="mt-4 inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-bold text-white"
              style={{ backgroundColor: NAPA_NAVY }}
            >
              <CheckCircle2 className="h-4 w-4" style={{ color: NAPA_GOLD }} />
              {t("Subscribed! Check your inbox for exclusive offers.", "تم الاشتراك بنجاح!")}
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newsletterEmail.trim()) setSubscribed(true);
              }}
              className="mx-auto mt-4 flex max-w-md flex-col gap-2 sm:flex-row"
            >
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder={t("Enter your email address...", "أدخل بريدك الإلكتروني...")}
                  className="h-10 w-full rounded border border-slate-300 bg-white pl-9 pr-3 text-xs font-medium text-slate-900 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-10 rounded px-5 text-xs font-black uppercase tracking-wider text-white transition hover:brightness-110 cursor-pointer"
                style={{ backgroundColor: NAPA_NAVY }}
              >
                {t("SIGN UP", "اشترك")}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
