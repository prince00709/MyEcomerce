"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid,
  Mail,
  MapPin,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Star,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useAppStore } from "@/stores/useAppStore";
import { toArabicDigits } from "@/lib/utils";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { DynamicHomepageTemplate } from "@/components/storefront/HomepageTemplateLayouts";
import { EcomerceNextMotionHomepage } from "@/components/storefront/EcomerceNextMotionHomepage";
import { NapaProHomepage } from "@/components/storefront/NapaProHomepage";
import { HomepageSkeleton } from "@/components/skeletons";
import { LazyRevealSection } from "@/components/ui/LazyRevealSection";
import { AiContextualTrigger } from "@/components/ai/AiContextualTrigger";
import type { ApiResponse, HomepageSectionEntry, ProductCardItem } from "@/types";

const ALT_TEMPLATES = new Set(["classic", "metro", "minima", "megamart", "reclassic"]);

export function HomepageRenderer({
  initialSections,
  initialLocale = "sa",
  initialHomepageSelect = "ecomercenext_default",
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
  const currencyCode = bootstrap?.currency?.code || "SAR";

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
    "ecomercenext_default";

  const hpSettings = (bootstrap?.website?.homepage_settings || {}) as Record<string, boolean | undefined>;

  const visibleSections = sections.filter((section) => {
    if (section.key === "hero" && hpSettings.show_hero_slider === false) return false;
    if (section.key === "vehicle_finder" || section.key === "vehicle_manufacturers") return false;
    if (section.key === "categories" && hpSettings.show_featured_categories === false) return false;
    if (section.key === "flash_deals" && hpSettings.show_flash_deals === false) return false;
    if (section.key === "best_selling" && hpSettings.show_best_selling === false) return false;
    if (section.key === "brands" && hpSettings.show_top_brands === false) return false;
    if (section.key === "promo_banners" && hpSettings.show_promo_banners === false) return false;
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

  return (
    <div className="bg-white" data-homepage-layout={activeTemplate}>
      {visibleSections.map((section, idx) => {
        const renderSection = () => {
          switch (section.key) {
            case "hero":
              return <HeroSection section={section} isArabic={isArabic} />;
            case "vehicle_finder":
              return <VehicleFinderSection section={section} isArabic={isArabic} />;
            case "categories":
              return <CategoriesSection section={section} isArabic={isArabic} />;
            case "vehicle_manufacturers":
              return <VehicleManufacturersSection section={section} isArabic={isArabic} />;
            case "featured_products":
            case "best_selling":
            case "new_arrivals":
            case "ask_for_price_products":
              return <ProductShowcaseSection section={section} />;
            case "wholesale_deals":
              return <WholesaleDealsSection section={section} isArabic={isArabic} />;
            case "parts_manufacturers":
              return <PartsManufacturersSection section={section} isArabic={isArabic} />;
            case "why_ecomercenext":
              return <WhyEcomerceNextSection section={section} isArabic={isArabic} />;
            case "featured_garages":
              return <FeaturedGaragesSection section={section} isArabic={isArabic} />;
            case "authenticity_verify":
              return <AuthenticityVerifySection section={section} isArabic={isArabic} />;
            case "b2b_cta":
              return <B2BCtaSection section={section} isArabic={isArabic} />;
            case "testimonials":
              return <TestimonialsSection section={section} isArabic={isArabic} />;
            case "partners":
              return <PartnersSection section={section} />;
            case "newsletter":
              return <NewsletterSection section={section} isArabic={isArabic} />;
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

/* 1. HERO SECTION (Matches resources/views/frontend/ecomercenext/sections/hero.blade.php) */
function HeroSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const router = useRouter();
  const { t } = useApp();
  const slides =
    section.data?.slides?.length > 0
      ? section.data.slides
      : [
          {
            badge: isArabic ? "قطع غيار سيارات أصلية ومعتمدة في السعودية" : "GENUINE OEM & AFTERMARKET AUTO PARTS",
            title: isArabic
              ? "قطع غيار سيارات أصلية بتوصيل سريع لجميع مناطق المملكة"
              : "Genuine Auto Parts Delivered Fast Across Saudi Arabia",
            desc: isArabic
              ? "ابحث عن قطع الغيار المعتمدة باسم القطعة أو رقم OEM أو نوع المركبة مع شحن سريع لجميع مدن المملكة."
              : "Shop verified electronics, fashion, home & living, beauty, and lifestyle brands with fast delivery across Bangladesh and worldwide.",
            cta1_label: isArabic ? "تصفح قطع الغيار" : "Shop Car Parts",
            cta1_url: "/search",
            cta2_label: isArabic ? "تصفح الأقسام" : "Browse Categories",
            cta2_url: "/categories",
            image: "http://localhost/ecommerceNext/public/uploads/all/ecomercenext/hero-1.jpg",
          },
        ];

  const stats = section.data?.stats || { parts_count: 97, makes_count: 10, brands_count: 12 };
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
    <section className="relative overflow-hidden bg-[#111111] text-white">
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={slide.image}
          alt={slide.title}
          className="h-full w-full object-cover opacity-35 transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#111111]/95 via-[#111111]/80 to-[#111111]/65" />
      </div>

      <div className="sg-container relative z-10 py-14 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7 space-y-5">
            {slide.badge && (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--sg-red)]/40 bg-[var(--sg-red)]/15 px-3.5 py-1.5 text-xs font-bold text-[#ff737c]">
                <Award className="h-4 w-4 text-[var(--sg-red)]" />
                <span>{slide.badge}</span>
              </div>
            )}

            <h1 className="text-3xl font-extrabold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">
              {slide.title}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">{slide.desc}</p>

            <div className="flex flex-wrap gap-3 pt-1">
              {slide.cta1_label && (
                <Link
                  href={slide.cta1_url || "/search"}
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[var(--sg-red)] px-6 text-sm font-bold text-white shadow-lg shadow-[var(--sg-red)]/25 transition hover:bg-[var(--sg-red-dark)]"
                >
                  <span>{slide.cta1_label}</span>
                  <DirArrow className="h-4 w-4" />
                </Link>
              )}
              {slide.cta2_label && (
                <Link
                  href={slide.cta2_url || "/business/register"}
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-6 text-sm font-bold text-white transition hover:bg-white/15"
                >
                  <Building2 className="h-4 w-4" />
                  <span>{slide.cta2_label}</span>
                </Link>
              )}
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-6 max-w-lg">
              <div>
                <div className="text-xl font-extrabold text-white sm:text-2xl">
                  {toArabicDigits("100%", isArabic)}
                </div>
                <div className="text-xs text-white/65">{t("Genuine Parts", "قطع أصلية")}</div>
              </div>
              <div>
                <div className="text-xl font-extrabold text-white sm:text-2xl">
                  {toArabicDigits(`${stats.makes_count}+`, isArabic)}
                </div>
                <div className="text-xs text-white/65">{isArabic ? "مصنّع سيارات" : "Vehicle Makes"}</div>
              </div>
              <div>
                <div className="text-xl font-extrabold text-white sm:text-2xl">
                  {isArabic ? "نفس اليوم" : "Same-Day"}
                </div>
                <div className="text-xs text-white/65">{t("Same-Day Dispatch", "شحن فوري")}</div>
              </div>
            </div>
          </div>

          {/* Right Instant OEM / SKU Lookup Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/15 bg-[#181A1F]/90 p-6 shadow-2xl backdrop-blur-md">
              <h2 className="text-lg font-extrabold text-white">
                {t("Instant OEM / SKU Lookup", "بحث فوري برقم OEM أو SKU")}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-white/65">
                {isArabic
                  ? "أدخل رقم OEM أو SKU أو اسم القطعة للوصول الفوري إلى التوفر والأسعار."
                  : "Enter an OEM reference, SKU, or part name to jump straight to live stock & SAR pricing."}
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
                  placeholder="e.g. 04465-33471 / 90915-YZZD4"
                  dir="ltr"
                  className="h-11 flex-1 rounded-xl border border-white/15 bg-white/10 px-3.5 text-sm text-white placeholder:text-white/45 focus:border-[var(--sg-red)] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Lookup OEM"
                  className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--sg-red)] text-white hover:bg-[var(--sg-red-dark)] cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                </button>
              </form>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {[
                  { href: "/category/service", icon: Wrench, label: isArabic ? "قطع الصيانة الدورية" : "Service Parts" },
                  { href: "/categories", icon: Grid, label: t("All Categories", "جميع الأقسام") },
                  { href: "/brands", icon: Award, label: isArabic ? "تسوق بالماركة" : "Shop by Brand" },
                  { href: "/categories", icon: Car, label: isArabic ? "تصفح الأقسام" : "Shop Categories" },
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <Link
                      key={tile.href}
                      href={tile.href}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-xs font-semibold text-white/90 transition hover:border-[var(--sg-red)] hover:bg-[var(--sg-red)]/15"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[var(--sg-red)]" />
                      <span className="truncate">{tile.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Slide Indicators */}
        {slides.length > 1 && (
          <div className="mt-8 flex items-center justify-center gap-2">
            {slides.map((_: unknown, idx: number) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIdx(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === slideIdx ? "w-8 bg-[var(--sg-red)]" : "w-2 bg-white/30 hover:bg-white/60"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* 2. VEHICLE FITMENT SELECTOR (Cascading Make -> Model -> Year -> Engine) */
function VehicleFinderSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const router = useRouter();
  const { t } = useApp();
  const selectedVehicle = useAppStore((s) => s.selectedVehicle);
  const setSelectedVehicle = useAppStore((s) => s.setSelectedVehicle);

  const makes: Array<{ id: number; name: string }> = section.data?.vehicle_makes || [];
  const [makeId, setMakeId] = useState<string>(selectedVehicle?.make_id ? String(selectedVehicle.make_id) : "");
  const [modelId, setModelId] = useState<string>(selectedVehicle?.model_id ? String(selectedVehicle.model_id) : "");
  const [year, setYear] = useState<string>(selectedVehicle?.year ? String(selectedVehicle.year) : "");
  const [engineId, setEngineId] = useState<string>(selectedVehicle?.engine_id ? String(selectedVehicle.engine_id) : "");

  const [models, setModels] = useState<Array<{ id: number; name: string }>>([]);
  const [years, setYears] = useState<number[]>([]);
  const [engines, setEngines] = useState<Array<{ id: number; name: string }>>([]);
  const [finderMode, setFinderMode] = useState<"vehicle" | "vin">("vehicle");
  const [vinInput, setVinInput] = useState("");
  const [vinLoading, setVinLoading] = useState(false);

  const handleVinDecode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = vinInput.trim().toUpperCase();
    if (cleaned.length !== 17) {
      notify.error(isArabic ? "يرجى إدخال رقم هيكل VIN مكون من 17 خانة" : "Please enter a valid 17-character VIN.");
      return;
    }
    setVinLoading(true);
    try {
      const res = await apiClient.post<ApiResponse<{ make_id?: number; year?: number; make_name?: string }>>(
        "/vehicles/decode-vin",
        { vin: cleaned }
      );
      const decoded = res.data.data;
      const params = new URLSearchParams();
      if (decoded?.make_id) params.set("make", String(decoded.make_id));
      if (decoded?.year) params.set("year", String(decoded.year));
      params.set("vin", cleaned);
      notify.success(
        isArabic
          ? `تم التعرف على المركبة (${decoded?.make_name || "VIN"})`
          : `VIN decoded${decoded?.make_name ? ` (${decoded.make_name})` : ""}`
      );
      router.push(`/search?${params.toString()}`);
    } catch (err) {
      notify.error(getApiErrorMessage(err, isArabic ? "تعذر فك رمز VIN" : "Could not decode VIN"));
    } finally {
      setVinLoading(false);
    }
  };

  useEffect(() => {
    if (!makeId) {
      setModels([]);
      setModelId("");
      return;
    }
    apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/vehicles/makes/${makeId}/models`).then((r) => {
      if (r.data.success) setModels(r.data.data);
    });
  }, [makeId]);

  useEffect(() => {
    if (!modelId) {
      setYears([]);
      setEngines([]);
      setYear("");
      setEngineId("");
      return;
    }
    Promise.all([
      apiClient.get<ApiResponse<{ years: number[] }>>(`/vehicles/models/${modelId}/years`),
      apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/vehicles/models/${modelId}/engines`),
    ]).then(([yr, eng]) => {
      if (yr.data.success) setYears(yr.data.data.years || []);
      if (eng.data.success) setEngines(eng.data.data || []);
    });
  }, [modelId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (makeId) {
      params.set("make", makeId);
      if (modelId) params.set("model", modelId);
      if (year) params.set("year", year);
      if (engineId) params.set("engine", engineId);

      try {
        const res = await apiClient.post("/vehicles/select", {
          make: Number(makeId),
          model: modelId ? Number(modelId) : null,
          year: year ? Number(year) : null,
          engine: engineId ? Number(engineId) : null,
        });
        if (res.data.success) setSelectedVehicle(res.data.data);
      } catch {
        // non-blocking
      }
    }
    router.push(`/search?${params.toString()}`);
  };

  const handleClear = async () => {
    setMakeId("");
    setModelId("");
    setYear("");
    setEngineId("");
    setSelectedVehicle(null);
    await apiClient.post("/vehicles/select", { clear: true }).catch(() => {});
  };

  return (
    <section id="sg-section-vehicle_finder" className="py-8 bg-white">
      <div className="sg-container">
        <div className="rounded-2xl bg-[#111111] p-6 shadow-xl sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-red)]">
                <Car className="h-4 w-4" />
                {isArabic ? "محدد توافق المركبة" : "VEHICLE FITMENT FINDER"}
              </div>
              <h2 className="mt-1 text-lg font-extrabold text-white sm:text-xl">
                {section.title || (isArabic ? "ابحث بالمركبة أو برقم الهيكل VIN" : "Shop Parts Guaranteed to Fit Your Vehicle")}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-white/15 bg-white/5 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setFinderMode("vehicle")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition cursor-pointer ${
                    finderMode === "vehicle" ? "bg-[var(--sg-red)] text-white" : "text-white/70 hover:text-white"
                  }`}
                >
                  {isArabic ? "حسب المركبة" : "By Vehicle"}
                </button>
                <button
                  type="button"
                  onClick={() => setFinderMode("vin")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition cursor-pointer ${
                    finderMode === "vin" ? "bg-[var(--sg-red)] text-white" : "text-white/70 hover:text-white"
                  }`}
                >
                  {isArabic ? "برقم الهيكل VIN" : "By 17-Char VIN"}
                </button>
              </div>
              <Link
                href="/customer/garage"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 px-3 text-xs font-bold text-white/90 hover:bg-white/10"
              >
                <Car className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                {isArabic ? "مرآب سياراتي" : "My Garage"}
              </Link>
            </div>
          </div>

          {finderMode === "vin" ? (
            <form onSubmit={handleVinDecode} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                type="text"
                maxLength={17}
                value={vinInput}
                onChange={(e) => setVinInput(e.target.value.toUpperCase())}
                placeholder={isArabic ? "أدخل رقم الهيكل VIN (17 خانة) مثل JTDKARFU..." : "Enter 17-character VIN (e.g. JTDKARFU5J3051234)"}
                className="h-11 rounded-xl border border-white/15 bg-white px-4 font-mono text-sm font-bold text-slate-900 sm:col-span-3"
              />
              <button
                type="submit"
                disabled={vinLoading}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 text-sm font-extrabold text-white hover:bg-[var(--sg-red-dark)] disabled:opacity-60 cursor-pointer"
              >
                <Search className="h-4 w-4" />
                {vinLoading
                  ? isArabic ? "جاري الفحص..." : "Decoding..."
                  : isArabic ? "فك رمز VIN" : "Decode VIN"}
              </button>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-white/70">{t("Make", "الشركة المصنعة")}</label>
              <SearchableSelect
                variant="dark"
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
                emptyText={t("No makes found", "لا توجد نتائج")}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-white/70">{t("Model", "الموديل")}</label>
              <SearchableSelect
                variant="dark"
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
                emptyText={t("No models found", "لا توجد موديلات")}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-white/70">{t("Year", "سنة الصنع")}</label>
              <SearchableSelect
                variant="dark"
                value={year}
                disabled={!modelId}
                onChange={(val) => setYear(val)}
                options={years.map((y) => ({ value: String(y), label: String(y) }))}
                placeholder={t("Select Year", "اختر السنة")}
                searchPlaceholder={t("Search year...", "ابحث عن السنة...")}
                emptyText={t("No years found", "لا توجد سنوات")}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-white/70">{t("Engine", "المحرك")}</label>
              <SearchableSelect
                variant="dark"
                value={engineId}
                disabled={!modelId}
                onChange={(val) => setEngineId(val)}
                options={engines.map((e) => ({ value: String(e.id), label: e.name }))}
                placeholder={t("Any Engine", "جميع المحركات")}
                searchPlaceholder={t("Search engine...", "ابحث عن المحرك...")}
                emptyText={t("No engines found", "لا توجد محركات")}
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--sg-red)] px-4 text-sm font-bold text-white shadow-md hover:bg-[var(--sg-red-dark)] transition cursor-pointer"
              >
                <Search className="h-4 w-4" />
                <span>{t("Find Compatible Parts", "ابحث عن القطع")}</span>
              </button>
            </div>
          </form>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <p className="text-xs text-white/75">
              {isArabic
                ? "هل تحتاج مساعدة في تحديد القطعة أو تفسير صوت أو كود عطل؟"
                : "Not sure which part you need? Describe a symptom, enter an OEM code, or upload a part photo."}
            </p>
            <AiContextualTrigger
              labelEn="Ask AI Parts Assistant"
              labelAr="اسأل مساعد قطع الغيار الذكي"
              className="!border-white/25 !bg-white/10 hover:!border-[#E31824] hover:!bg-[#E31824]"
              context={{
                entrySource: "homepage_vehicle_finder",
                vehicle: {
                  make_id: makeId ? Number(makeId) : null,
                  model_id: modelId ? Number(modelId) : null,
                  year: year ? Number(year) : null,
                  engine_id: engineId ? Number(engineId) : null,
                  vin: vinInput || null,
                },
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* 3. CATEGORIES GRID */
function CategoriesSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const { t } = useApp();
  const categories = section.data?.categories || [];
  if (categories.length === 0) return null;
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  return (
    <section className="bg-[var(--sg-surface)] py-12">
      <div className="sg-container">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--sg-black)]">
              {section.title || (isArabic ? "تسوق حسب القسم" : "Shop by Category")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-[var(--sg-muted)]">{section.subtitle}</p>}
          </div>
          <Link
            href="/categories"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--sg-red)] hover:underline"
          >
            <span>{t("View All", "عرض الكل")}</span>
            <DirChevron className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((cat: { id: number; name: string; slug: string; banner?: string; icon?: string; products_count?: number }) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="group overflow-hidden rounded-xl border border-[var(--sg-border)] bg-white transition hover:-translate-y-0.5 hover:border-[var(--sg-red)] hover:shadow-md"
            >
              <div className="aspect-[16/10] overflow-hidden bg-[var(--sg-surface)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cat.banner || cat.icon || "http://localhost/ecommerceNext/public/assets/img/placeholder.jpg"}
                  alt={cat.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex items-center justify-between gap-2 p-3.5">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)]">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-[var(--sg-muted)]">
                    {toArabicDigits(Math.max(1, cat.products_count || 1), isArabic)} {t("Parts", "قطعة")}
                  </p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--sg-surface)] text-[var(--sg-ink)] group-hover:bg-[var(--sg-red)] group-hover:text-white transition">
                  <DirChevron className="h-4 w-4" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 4. VEHICLE MANUFACTURERS */
function VehicleManufacturersSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const makes = section.data?.makes || [];
  if (makes.length === 0) return null;

  return (
    <section className="bg-white py-12">
      <div className="sg-container">
        <div className="mb-7">
          <h2 className="text-2xl font-extrabold text-[var(--sg-black)]">
            {section.title || (isArabic ? "مصنّعو المركبات" : "Shop by Vehicle Manufacturer")}
          </h2>
          {section.subtitle && <p className="mt-1 text-sm text-[var(--sg-muted)]">{section.subtitle}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {makes.map((m: { id: number; name: string; logo?: string; parts_count?: number }) => (
            <Link
              key={m.id}
              href={`/search?make=${m.id}`}
              className="flex flex-col items-center justify-center rounded-xl border border-[var(--sg-border)] bg-white p-4 text-center transition hover:border-[var(--sg-red)] hover:shadow-sm"
            >
              {m.logo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={m.logo} alt={m.name} className="h-10 w-auto object-contain mb-2" />
              ) : (
                <Car className="mb-2 h-8 w-8 text-[var(--sg-red)]" />
              )}
              <span className="text-sm font-bold text-[var(--sg-ink)]">{m.name}</span>
              <span className="mt-0.5 text-[11px] text-[var(--sg-muted)]">
                {toArabicDigits(m.parts_count || 0, isArabic)} {isArabic ? "قطعة متوافقة" : "compatible parts"}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 5, 7, 8. PRODUCT SHOWCASE SECTIONS (Featured, Best Selling, New Arrivals) */
function ProductShowcaseSection({ section }: { section: HomepageSectionEntry }) {
  const { t } = useApp();
  const products: ProductCardItem[] = section.data?.products || [];
  if (products.length === 0) return null;
  const isAlternateBg = section.key === "best_selling";
  const sortParam = section.key === "best_selling" ? "best-selling" : "newest";

  return (
    <section className={`py-12 ${isAlternateBg ? "bg-[var(--sg-surface)]" : "bg-white"}`}>
      <div className="sg-container">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--sg-black)]">{section.title}</h2>
            {section.subtitle && <p className="mt-1 text-sm text-[var(--sg-muted)]">{section.subtitle}</p>}
          </div>
          <Link
            href={`/search?sort_by=${sortParam}`}
            className="text-xs font-extrabold text-[var(--sg-red)] hover:underline"
          >
            {t("View All", "عرض الكل")}
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <EcomerceNextProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* 6. WHOLESALE / FLASH DEALS */
function WholesaleDealsSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const products: ProductCardItem[] = section.data?.products || [];
  if (products.length === 0) return null;

  return (
    <section className="bg-[#111111] py-12 text-white">
      <div className="sg-container">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-white">
              {section.title || (isArabic ? "عروض الجملة والخصومات" : "Wholesale & Flash Deals")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-white/65">{section.subtitle}</p>}
          </div>
          <Link href="/flash-deals" className="text-xs font-extrabold text-[var(--sg-red)] hover:underline">
            {isArabic ? "عرض جميع العروض" : "View All Deals"}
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

/* 9. PARTS MANUFACTURERS / BRANDS */
function PartsManufacturersSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const brands = section.data?.brands || [];
  if (brands.length === 0) return null;

  return (
    <section className="bg-white py-12 border-t border-[var(--sg-border)]">
      <div className="sg-container">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--sg-black)]">
              {section.title || (isArabic ? "أفضل مصنّعي قطع الغيار" : "Top Parts Manufacturers")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-[var(--sg-muted)]">{section.subtitle}</p>}
          </div>
          <Link href="/brands" className="text-xs font-extrabold text-[var(--sg-red)] hover:underline">
            {isArabic ? "جميع الماركات" : "All Brands"}
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {brands.map((b: { id: number; name: string; slug: string; logo?: string; products_count?: number }) => (
            <Link
              key={b.id}
              href={`/brand/${b.slug}`}
              className="flex flex-col items-center justify-center rounded-xl border border-[var(--sg-border)] bg-white p-4 text-center transition hover:border-[var(--sg-red)] hover:shadow-sm"
            >
              {b.logo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={b.logo} alt={b.name} className="h-10 w-auto object-contain mb-2" />
              ) : (
                <Award className="mb-2 h-7 w-7 text-[var(--sg-red)]" />
              )}
              <span className="text-xs font-bold text-[var(--sg-ink)]">{b.name}</span>
              <span className="mt-0.5 text-[11px] text-[var(--sg-muted)]">
                {toArabicDigits(b.products_count || 0, isArabic)} {isArabic ? "قطعة" : "parts"}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 10. WHY ecomerceNext PILLARS */
function WhyEcomerceNextSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const defaultPillars = isArabic
    ? [
        { title: "مقارنة أسعار متعدد الموردين", desc: "قارن العروض من موردين معتمدين واختر أفضل سعر وتوفر لقطعتك." },
        { title: "تسليم موثق برمز OTP", desc: "تأكيد استلام الشحنات عبر رمز تحقق من 6 أرقام لحماية طلباتك." },
        { title: "تحقق أصالة QR ضد التقليد", desc: "امسح رمز الأصالة للتأكد من أن القطعة أصلية 100%." },
        { title: "حماية المشتري والضمان", desc: "نظام نزاعات عادل ومطالبات ضمان رسمية لقطع الغيار." },
      ]
    : [
        { title: "Multi-Seller Price Comparison", desc: "Compare verified seller offers side-by-side for the best price and stock." },
        { title: "6-Digit Delivery OTP Protection", desc: "Every shipment is confirmed at handover with a one-time Delivery OTP." },
        { title: "Anti-Counterfeit QR Verification", desc: "Scan serialized QR tokens or EAN-13 barcodes to guarantee genuine parts." },
        { title: "Buyer Disputes & Warranty RMA", desc: "Protected orders with formal dispute mediation and spare-part warranty claims." },
      ];
  const pillars = section.data?.pillars?.length > 0 ? section.data.pillars : defaultPillars;
  const icons = [ShieldCheck, Truck, QrCode, CheckCircle2];

  return (
    <section className="bg-[var(--sg-surface)] py-12">
      <div className="sg-container">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--sg-black)]">
              {section.title || (isArabic ? "لماذا إيكوميرس نكست؟" : "Why ecomerceNext")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-[var(--sg-muted)]">{section.subtitle}</p>}
          </div>
          <Link
            href="/customer/protection"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--sg-red)] hover:underline"
          >
            <ShieldCheck className="h-4 w-4" />
            {isArabic ? "مركز حماية المشتري والضمان" : "Buyer Protection & Warranty Hub"}
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((p: { title: string; desc: string }, idx: number) => {
            const Icon = icons[idx % icons.length];
            return (
              <div key={idx} className="rounded-xl border border-[var(--sg-border)] bg-white p-5">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--sg-red)]/10 text-[var(--sg-red)]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-extrabold text-[var(--sg-black)]">{p.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--sg-muted)]">{p.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* 10B. FEATURED VERIFIED GARAGES & AUTOMOTIVE SERVICES */
function FeaturedGaragesSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const garages: Array<{
    id: number;
    name: string;
    slug: string;
    city?: string;
    average_rating?: number;
    services_count?: number;
    is_verified?: boolean;
  }> = section.data?.garages || [];

  return (
    <section className="bg-white py-12">
      <div className="sg-container">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-red)]">
              <Wrench className="h-3.5 w-3.5" />
              {isArabic ? "سوق مراكز الصيانة" : "VERIFIED GARAGE MARKETPLACE"}
            </div>
            <h2 className="mt-1 text-2xl font-extrabold text-[var(--sg-black)]">
              {section.title || (isArabic ? "مراكز الصيانة والورش المعتمدة" : "Verified Automotive Garages & Services")}
            </h2>
            {section.subtitle && <p className="mt-1 text-sm text-[var(--sg-muted)]">{section.subtitle}</p>}
          </div>
          <Link
            href="/garages"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--sg-border)] px-4 text-xs font-extrabold text-[var(--sg-black)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
          >
            {isArabic ? "تصفح جميع الورش" : "Browse All Garages"}
          </Link>
        </div>

        {garages.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {isArabic ? "احجز خدمة الصيانة والتركيب مباشرة" : "Book Certified Installation & Diagnostics"}
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                {isArabic
                  ? "استكشف الورش المعتمدة القريبة منك واحجز موعد صيانة فوري."
                  : "Explore certified workshops near you and book oil changes, brake replacements, and diagnostics."}
              </p>
            </div>
            <Link
              href="/garages"
              className="inline-flex h-10 items-center rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white"
            >
              {isArabic ? "استكشف الورش" : "Explore Garages"}
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {garages.map((g) => (
              <Link
                key={g.id}
                href={`/garages/${g.slug}`}
                className="group rounded-2xl border border-[var(--sg-border)] bg-white p-5 transition hover:border-[var(--sg-red)] hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                    <Wrench className="h-5 w-5" />
                  </span>
                  {g.is_verified && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      {isArabic ? "معتمد" : "Verified"}
                    </span>
                  )}
                </div>
                <h3 className="mt-3 text-sm font-extrabold text-[var(--sg-black)] group-hover:text-[var(--sg-red)]">
                  {g.name}
                </h3>
                <div className="mt-1.5 flex items-center gap-3 text-xs text-[var(--sg-muted)]">
                  {g.city && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {g.city}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {g.average_rating || 5.0}
                  </span>
                </div>
                <div className="mt-3 text-[11px] font-bold text-slate-600">
                  {g.services_count ?? 0} {isArabic ? "خدمة متاحة للحجز" : "bookable services"}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* 10C. ANTI-COUNTERFEIT QR / BARCODE QUICK-VERIFY BANNER */
function AuthenticityVerifySection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim();
    router.push(cleaned ? `/verify?code=${encodeURIComponent(cleaned)}` : "/verify");
  };

  return (
    <section className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              <QrCode className="h-4 w-4" />
              {isArabic ? "الحماية ضد التقليد" : "ANTI-COUNTERFEIT QR & BARCODE VERIFICATION"}
            </div>
            <h2 className="mt-1 text-xl font-extrabold text-[var(--sg-black)]">
              {section.title || (isArabic ? "تحقق من أصالة قطع الغيار فوراً" : "Verify Genuine Parts Instantly")}
            </h2>
            <p className="mt-1 text-xs text-[var(--sg-muted)]">
              {section.subtitle ||
                (isArabic
                  ? "أدخل رمز التحقق QR أو باركود EAN-13 للتأكد من أصالة القطعة."
                  : "Enter the ecomerceNext serialized QR token or EAN-13 barcode to verify authenticity before installation.")}
            </p>
          </div>
          <form onSubmit={handleVerify} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={isArabic ? "أدخل رمز QR أو الباركود..." : "Enter QR token or EAN-13 barcode..."}
              className="h-11 flex-1 rounded-xl border border-slate-200 px-3.5 font-mono text-xs"
            />
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              {isArabic ? "تحقق الآن" : "Verify Part"}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

/* 11. B2B CTA BANNER */
function B2BCtaSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  return (
    <section className="py-12 bg-white">
      <div className="sg-container">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[#111111] p-8 text-white md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="text-2xl font-extrabold">
              {section.title || (isArabic ? "أسعار جملة خاصة للورش والشركات" : "Dedicated B2B Wholesale & Corporate Procurement")}
            </h2>
            <p className="mt-2 text-sm text-white/70">
              {section.subtitle ||
                (isArabic
                  ? "احصل على خصومات متدرجة، طلب عروض أسعار متعدد الموردين، أوامر شراء الشركات، وحد ائتماني."
                  : "Unlock tiered wholesale pricing, multi-supplier RFQs, quick OEM ordering, and corporate credit purchase orders.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/business/register"
              className="inline-flex h-11 items-center rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white hover:bg-[var(--sg-red-dark)]"
            >
              {isArabic ? "افتح حساب أعمال" : "Open B2B Account"}
            </Link>
            <Link
              href="/rfq"
              className="inline-flex h-11 items-center rounded-xl border border-white/25 px-5 text-xs font-extrabold text-white hover:bg-white/10"
            >
              {isArabic ? "طلب عرض سعر RFQ" : "Request Quote (RFQ)"}
            </Link>
            <Link
              href="/quick-order"
              className="inline-flex h-11 items-center rounded-xl border border-white/25 px-4 text-xs font-extrabold text-white hover:bg-white/10"
            >
              {isArabic ? "طلب سريع OEM" : "Quick OEM Order"}
            </Link>
            <Link
              href="/customer/procurement"
              className="inline-flex h-11 items-center rounded-xl border border-white/25 px-4 text-xs font-extrabold text-white hover:bg-white/10"
            >
              {isArabic ? "أوامر الشراء والائتمان" : "Corporate POs & Credit"}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 12. TESTIMONIALS */
function TestimonialsSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const items = section.data?.testimonials || [];
  if (items.length === 0) return null;

  return (
    <section className="bg-white py-12">
      <div className="sg-container">
        <div className="mb-8">
          <h2 className="text-2xl font-extrabold text-[var(--sg-black)]">
            {section.title || (isArabic ? "آراء عملائنا في المملكة" : "Trusted by Workshops Across KSA")}
          </h2>
          {section.subtitle && <p className="mt-1 text-sm text-[var(--sg-muted)]">{section.subtitle}</p>}
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {items.map((item: { id: number; author_name: string; company: string; role: string; quote: string; rating: number }) => (
            <div key={item.id} className="flex flex-col rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/60 p-6">
              <div className="mb-3 flex gap-1 text-amber-500">
                {Array.from({ length: Math.min(5, Math.max(1, item.rating || 5)) }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-current" />
                ))}
              </div>
              <p className="flex-1 text-sm leading-relaxed text-[var(--sg-ink-2)]">&ldquo;{item.quote}&rdquo;</p>
              <div className="mt-4 border-t border-[var(--sg-border)] pt-3">
                <div className="text-sm font-bold text-[var(--sg-black)]">{item.author_name}</div>
                <div className="text-xs text-[var(--sg-muted)]">
                  {[item.role, item.company].filter(Boolean).join(" • ")}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 13. PARTNERS */
function PartnersSection({ section }: { section: HomepageSectionEntry }) {
  const partners = section.data?.partners || [];
  if (partners.length === 0) return null;

  return (
    <section className="border-y border-[var(--sg-border)] bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        {section.title && (
          <h2 className="mb-6 text-center text-sm font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
            {section.title}
          </h2>
        )}
        <div className="grid grid-cols-2 items-center gap-4 sm:grid-cols-3 md:grid-cols-6">
          {partners.map((p: { id: number; name: string; logo?: string; url?: string }) => (
            <div
              key={p.id}
              className="flex h-16 items-center justify-center rounded-xl border border-[var(--sg-border)] bg-white px-4"
            >
              {p.logo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={p.logo} alt={p.name} className="max-h-9 w-auto object-contain grayscale hover:grayscale-0 transition" />
              ) : (
                <span className="text-xs font-extrabold text-[var(--sg-ink-2)]">{p.name}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 14. NEWSLETTER */
function NewsletterSection({ section, isArabic }: { section: HomepageSectionEntry; isArabic: boolean }) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiResponse>("/newsletter/subscribe", { email });
      notify.success(res.data.message);
      setEmail("");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white py-12">
      <div className="sg-container">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[var(--sg-border)] bg-[var(--sg-surface)] p-7 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sg-red)]">
              <Mail className="h-4 w-4" />
              <span>{isArabic ? "النشرة البريدية للأعمال" : "B2B STOCK & PRICE ALERTS"}</span>
            </div>
            <h2 className="mt-1 text-xl font-extrabold text-[var(--sg-black)]">
              {section.title || (isArabic ? "اشترك للحصول على تحديثات المخزون والأسعار" : "Get Weekly Stock & Wholesale Price Updates")}
            </h2>
            {section.subtitle && <p className="mt-0.5 text-xs text-[var(--sg-muted)]">{section.subtitle}</p>}
          </div>

          <form onSubmit={onSubmit} className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isArabic ? "أدخل بريدك الإلكتروني للأعمال" : "Enter your business email address"}
              className="h-11 flex-1 rounded-xl border border-[var(--sg-border)] bg-white px-4 text-sm focus:border-[var(--sg-red)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 text-sm font-bold text-white hover:bg-[var(--sg-red-dark)] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? "..." : isArabic ? "اشتراك" : "Subscribe"}</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
