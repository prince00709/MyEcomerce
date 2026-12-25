"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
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
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Grid,
  Mail,
  MapPin,
  Pause,
  Play,
  QrCode,
  Quote,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Wrench,
  Zap,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { toArabicDigits } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { CategorySkeleton, ProductGridSkeleton } from "@/components/skeletons";
import { LazyRevealSection } from "@/components/ui/LazyRevealSection";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShadcnBadge } from "@/components/ui/shadcn-badge";
import { ShadcnButton } from "@/components/ui/shadcn-button";
import {
  DEMO_BRANDS,
  DEMO_GARAGES,
  DEMO_TESTIMONIALS,
  toDemoCategories,
  toDemoProductCards,
} from "@/lib/homepage-demo-data";
import type { ApiResponse, BootstrapData, CategoryItem, HomepageSectionEntry, ProductCardItem } from "@/types";

interface MotionHomepageProps {
  sections: HomepageSectionEntry[];
  bootstrap: BootstrapData | null;
  isArabic: boolean;
  isPreview?: boolean;
  showPreviewBar?: boolean;
  eagerReveal?: boolean;
}

type ShowcaseTab = "featured" | "best_selling" | "new_arrivals" | "wholesale" | "ask_for_price";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const PLACEHOLDER_IMG = "http://localhost/ecommerceNext/public/assets/img/placeholder.jpg";

function PartnerLogoTile({ partner }: { partner: { id: number; name: string; logo?: string } }) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div className="flex h-14 items-center justify-center rounded-xl border border-slate-100 bg-slate-50/80 px-3 text-center">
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
  eagerReveal = false,
}: MotionHomepageProps) {
  const router = useRouter();
  const selectedVehicle = useAppStore((s) => s.selectedVehicle);
  const setSelectedVehicle = useAppStore((s) => s.setSelectedVehicle);

  // Scroll progress & hero parallax (composite-only transforms)
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroVisualY = useTransform(heroScroll, [0, 1], [0, 36]);

  const DirArrow = isArabic ? ArrowLeft : ArrowRight;
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  // Map live /api/v1/homepage sections by key
  const byKey = new Map<string, HomepageSectionEntry>();
  sections.forEach((s) => byKey.set(s.key, s));

  // 1. Hero data
  const heroSection = byKey.get("hero");
  const heroSlides: Array<Record<string, string>> =
    heroSection?.data?.slides?.length > 0
      ? (heroSection?.data?.slides as Array<Record<string, string>>)
      : [
          {
            badge: isArabic ? "قطع غيار أصلية ومعتمدة في السعودية" : "GENUINE OEM & AFTERMARKET AUTO PARTS",
            title: isArabic
              ? "قطع غيار أصلية بتوصيل سريع لجميع مناطق المملكة"
              : "Genuine Auto Parts Delivered Fast Across Saudi Arabia",
            desc: isArabic
              ? "ابحث عن قطع الغيار المعتمدة برقم OEM أو نوع المركبة مع مطابقة مضمونة وشحن فوري وأسعار جملة للورش."
              : "Find verified spare parts by part name, OEM number, SKU, or exact vehicle fitment with instant Kingdom-wide express dispatch.",
            cta1_label: isArabic ? "تسوق قطع الغيار" : "Shop Car Parts",
            cta1_url: "/search",
            cta2_label: isArabic ? "تصفح الأقسام" : "Browse Categories",
            cta2_url: "/categories",
            image: "http://localhost/ecommerceNext/public/uploads/all/ecomercenext/hero-1.jpg",
          },
        ];
  const heroStats = heroSection?.data?.stats || { parts_count: 97, makes_count: 10, brands_count: 12 };
  const [slideIdx, setSlideIdx] = useState(0);
  const [oemQuery, setOemQuery] = useState("");

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => setSlideIdx((i) => (i + 1) % heroSlides.length), 7000);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const leadSlide = heroSlides[slideIdx] || heroSlides[0];

  // Motion Pro exclusive hero banner settings (does NOT affect any other template)
  const motionHpSettings = (bootstrap?.website?.homepage_settings || {}) as Record<string, unknown>;
  const motionMediaType: "video" | "image" =
    motionHpSettings.motion_hero_media_type === "image" ? "image" : "video";
  const motionVideoUrl =
    typeof motionHpSettings.motion_hero_video_url === "string"
      ? motionHpSettings.motion_hero_video_url.trim()
      : "";
  const motionImageUrl =
    typeof motionHpSettings.motion_hero_image_url === "string" &&
    motionHpSettings.motion_hero_image_url.trim()
      ? motionHpSettings.motion_hero_image_url.trim()
      : leadSlide.image;
  const motionShowSearch = motionHpSettings.motion_hero_show_search !== false;
  const motionBadge =
    typeof motionHpSettings.motion_hero_badge === "string" && motionHpSettings.motion_hero_badge.trim()
      ? motionHpSettings.motion_hero_badge.trim()
      : leadSlide.badge;
  const motionTitle =
    typeof motionHpSettings.motion_hero_title === "string" && motionHpSettings.motion_hero_title.trim()
      ? motionHpSettings.motion_hero_title.trim()
      : leadSlide.title;
  const motionSubtitle =
    typeof motionHpSettings.motion_hero_subtitle === "string" &&
    motionHpSettings.motion_hero_subtitle.trim()
      ? motionHpSettings.motion_hero_subtitle.trim()
      : leadSlide.desc;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlayingMotion, setIsPlayingMotion] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);

  const toggleHeroPlayback = () => {
    setIsPlayingMotion((prev) => {
      const next = !prev;
      if (videoRef.current) {
        if (next) {
          videoRef.current.play().catch(() => {});
        } else {
          videoRef.current.pause();
        }
      }
      return next;
    });
  };

  // 2. Dynamic Vehicle Finder & 17-Char VIN Decoder state
  const vehicleSection = byKey.get("vehicle_finder");
  const vehicleMakes: Array<{ id: number; name: string }> = vehicleSection?.data?.vehicle_makes || [];
  const [finderMode, setFinderMode] = useState<"vehicle" | "vin">("vehicle");
  const [makeId, setMakeId] = useState<string>(selectedVehicle?.make_id ? String(selectedVehicle.make_id) : "");
  const [modelId, setModelId] = useState<string>(selectedVehicle?.model_id ? String(selectedVehicle.model_id) : "");
  const [year, setYear] = useState<string>(selectedVehicle?.year ? String(selectedVehicle.year) : "");
  const [engineId, setEngineId] = useState<string>(selectedVehicle?.engine_id ? String(selectedVehicle.engine_id) : "");
  const [models, setModels] = useState<Array<{ id: number; name: string }>>([]);
  const [years, setYears] = useState<number[]>([]);
  const [engines, setEngines] = useState<Array<{ id: number; name: string }>>([]);
  const [vinInput, setVinInput] = useState("");
  const [vinLoading, setVinLoading] = useState(false);

  useEffect(() => {
    if (!makeId) {
      setModels([]);
      setModelId("");
      return;
    }
    apiClient
      .get<ApiResponse<Array<{ id: number; name: string }>>>(`/vehicles/makes/${makeId}/models`)
      .then((r) => {
        if (r.data.success) setModels(r.data.data || []);
      })
      .catch(() => {});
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
    ])
      .then(([yr, eng]) => {
        if (yr.data.success) setYears(yr.data.data.years || []);
        if (eng.data.success) setEngines(eng.data.data || []);
      })
      .catch(() => {});
  }, [modelId]);

  const handleVehicleSubmit = async (e: React.FormEvent) => {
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

  // 3. Categories (with real dynamic images!)
  const categoriesSection = byKey.get("categories");
  const rawCategories: CategoryItem[] =
    (categoriesSection?.data?.categories as CategoryItem[] | undefined) ||
    bootstrap?.mega_categories ||
    [];
  const categories = (rawCategories.length > 0 ? rawCategories : toDemoCategories(isArabic)).slice(0, 8);

  // 4. Vehicle Manufacturers
  const vehicleMakersSection = byKey.get("vehicle_manufacturers");
  const vehicleMakers: Array<{ id: number; name: string; logo?: string; parts_count?: number }> =
    vehicleMakersSection?.data?.makes || [];

  // 5. Products (Featured, Best Selling, New Arrivals, Wholesale Deals)
  const demoCards = toDemoProductCards(isArabic);
  const featured =
    (((byKey.get("featured_products")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []).slice(0, 8);
  const bestSelling =
    (((byKey.get("best_selling")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []).slice(0, 8);
  const newArrivals =
    (((byKey.get("new_arrivals")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []).slice(0, 8);
  const wholesaleDeals =
    (((byKey.get("wholesale_deals")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []).slice(0, 8);
  const askForPriceProducts =
    (((byKey.get("ask_for_price_products")?.data as { products?: ProductCardItem[] } | undefined)?.products) || []).slice(0, 8);

  const [activeTab, setActiveTab] = useState<ShowcaseTab>("featured");
  const tabProducts: Record<ShowcaseTab, ProductCardItem[]> = {
    featured: featured.length > 0 ? featured : demoCards.slice(0, 8),
    best_selling: bestSelling.length > 0 ? bestSelling : demoCards.slice(0, 8),
    new_arrivals: newArrivals.length > 0 ? newArrivals : demoCards.slice(0, 8),
    wholesale: wholesaleDeals.length > 0 ? wholesaleDeals : demoCards.slice(0, 8),
    ask_for_price: askForPriceProducts.length > 0 ? askForPriceProducts : featured.slice(0, 8),
  };

  const tabs: Array<{ id: ShowcaseTab; label: string }> = [
    { id: "featured", label: isArabic ? "القطع المميزة" : "Featured Parts" },
    { id: "ask_for_price", label: isArabic ? "اطلب السعر (عروض الموردين)" : "Ask for Price" },
    { id: "best_selling", label: isArabic ? "الأكثر مبيعاً" : "Best Selling" },
    { id: "new_arrivals", label: isArabic ? "وصل حديثاً" : "New Arrivals" },
    { id: "wholesale", label: isArabic ? "عروض الجملة" : "Wholesale Deals" },
  ];

  // 6. Parts Manufacturers / OEM Brands
  const brandsSection = byKey.get("parts_manufacturers");
  type MotionBrandItem = { id: number; name: string; slug: string; logo?: string | null; products_count?: number };
  const rawBrands: MotionBrandItem[] =
    (brandsSection?.data?.brands as MotionBrandItem[] | undefined) ||
    (bootstrap?.brands as MotionBrandItem[] | undefined) ||
    [];
  const brands: MotionBrandItem[] = (rawBrands.length > 0 ? rawBrands : (DEMO_BRANDS as MotionBrandItem[])).slice(0, 12);

  // 7. Why ecomerceNext Pillars
  const whySection = byKey.get("why_ecomercenext");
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
  const pillars: Array<{ title: string; desc: string }> =
    whySection?.data?.pillars?.length > 0
      ? (whySection?.data?.pillars as Array<{ title: string; desc: string }>)
      : defaultPillars;
  const pillarIcons = [ShieldCheck, Truck, QrCode, CheckCircle2];

  // 8. Authenticity QR Verify
  const verifySection = byKey.get("authenticity_verify");
  const [verifyCode, setVerifyCode] = useState("");
  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = verifyCode.trim();
    router.push(cleaned ? `/verify?code=${encodeURIComponent(cleaned)}` : "/verify");
  };

  // 9. Garages
  const garagesSection = byKey.get("featured_garages");
  const liveGarages: Array<{
    id: number;
    name: string;
    slug: string;
    city?: string;
    average_rating?: number;
    services_count?: number;
    is_verified?: boolean;
  }> = garagesSection?.data?.garages || [];

  // 10. Testimonials
  const testimonialsSection = byKey.get("testimonials");
  const liveTestimonials: Array<{
    id: number;
    author_name: string;
    company?: string;
    role?: string;
    quote: string;
    rating?: number;
  }> = testimonialsSection?.data?.testimonials || [];

  // 11. Partners
  const partnersSection = byKey.get("partners");
  const partners: Array<{ id: number; name: string; logo?: string; url?: string }> =
    partnersSection?.data?.partners || [];

  // 12. B2B CTA & Live Newsletter
  const b2bSection = byKey.get("b2b_cta");
  const newsletterSection = byKey.get("newsletter");
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterLoading, setNewsletterLoading] = useState(false);

  const handleOemSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = oemQuery.trim();
    router.push(q ? `/search?keyword=${encodeURIComponent(q)}` : "/search");
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterLoading(true);
    try {
      const res = await apiClient.post<ApiResponse>("/newsletter/subscribe", { email: newsletterEmail });
      notify.success(res.data.message || (isArabic ? "تم الاشتراك بنجاح" : "Subscribed successfully!"));
      setNewsletterEmail("");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setNewsletterLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative bg-white text-slate-950 overflow-x-clip" data-homepage-layout="ecomercenext_motion">
        {/* Scroll-linked top progress indicator (composite-only scaleX) */}
        <motion.div
          style={{ scaleX }}
          className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-[var(--sg-red)] via-rose-500 to-amber-500 pointer-events-none"
        />

        {showPreviewBar && isPreview && (
          <div className="border-b border-rose-200/70 bg-gradient-to-r from-rose-50 via-white to-slate-50">
            <div className="sg-container flex flex-wrap items-center justify-between gap-3 py-2 text-xs">
              <div className="flex items-center gap-2 text-slate-900">
                <Sparkles className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                <span className="font-extrabold">
                  {isArabic
                    ? "معاينة حية: إيكوميرس نكست للسيارات — موشن برو"
                    : "Live Template Preview: ecomerceNext MOTION PRO"}
                </span>
              </div>
              <Link
                href="/admin/website/select-homepage"
                className="rounded-lg bg-[var(--sg-red)] px-3 py-1 text-[11px] font-bold text-white hover:bg-[var(--sg-red-dark)]"
              >
                {isArabic ? "العودة لاختيار القالب" : "Back to Select Homepage"}
              </Link>
            </div>
          </div>
        )}

        {/* 1. FULL-BLEED BACKGROUND VIDEO / PHOTO HERO (MOTION PRO EXCLUSIVE) */}
        <section
          ref={heroRef}
          style={{ backgroundColor: "#0F172A" }}
          className="relative overflow-hidden border-b border-slate-200/70 pt-14 pb-20 lg:pt-20 lg:pb-24"
        >
          {/* Full-Bleed Background Video or Photo Layer */}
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
            ) : motionMediaType === "video" ? (
              <>
                {/* Built-in Full-Bleed Cinematic Automotive Video Background Animation */}
                <motion.img
                  src={motionImageUrl}
                  alt={motionTitle}
                  animate={
                    isPlayingMotion
                      ? {
                          scale: [1.02, 1.14, 1.06, 1.02],
                          x: [0, -24, 14, 0],
                        }
                      : { scale: 1.02, x: 0 }
                  }
                  transition={{
                    duration: 16,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="h-full w-full object-cover"
                />
                {isPlayingMotion && (
                  <motion.div
                    aria-hidden="true"
                    animate={{ x: ["-120%", "220%"] }}
                    transition={{
                      duration: 5.5,
                      repeat: Infinity,
                      repeatDelay: 2,
                      ease: "easeInOut",
                    }}
                    style={{
                      background:
                        "linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.18) 45%, rgba(227,24,36,0.22) 55%, transparent 100%)",
                    }}
                    className="pointer-events-none absolute inset-y-0 w-1/2"
                  />
                )}
              </>
            ) : (
              <motion.img
                style={{ y: heroVisualY }}
                src={motionImageUrl}
                alt={motionTitle}
                className="h-full w-full scale-105 object-cover"
              />
            )}

            {/* Luminous Light-to-Cinema Gradient Veil so full-bleed video/photo shines through clearly */}
            <div
              style={{
                background:
                  "linear-gradient(115deg, rgba(255,255,255,0.93) 0%, rgba(255,245,245,0.86) 44%, rgba(248,250,252,0.58) 72%, rgba(15,23,42,0.42) 100%)",
              }}
              className="pointer-events-none absolute inset-0"
            />
          </div>

          {/* Floating Background Video Controls (Top Right) */}
          {motionMediaType === "video" && (
            <div className="sg-container relative z-20 mb-4 flex items-center justify-end gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-slate-950/65 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-[var(--sg-red)] animate-pulse" />
                {isArabic ? "خلفية فيديو متحركة" : "LIVE BACKGROUND VIDEO"}
              </span>
              <button
                type="button"
                onClick={toggleHeroPlayback}
                aria-label={isPlayingMotion ? "Pause background video" : "Play background video"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-white/90 text-slate-900 shadow-sm backdrop-blur-md transition-colors hover:bg-[var(--sg-red)] hover:text-white cursor-pointer"
              >
                {isPlayingMotion ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            </div>
          )}

          <div className="sg-container relative z-10 grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy & Animated KPIs */}
            <div className={`${motionShowSearch ? "lg:col-span-7" : "lg:col-span-9"} space-y-5`}>
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              >
                <ShadcnBadge variant="default" className="bg-white/90 shadow-xs backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  {motionBadge}
                </ShadcnBadge>
              </motion.div>

              <motion.h1
                key={`title-${slideIdx}-${motionTitle}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.05, ease: EASE_OUT_EXPO }}
                className="text-3xl sm:text-5xl font-black leading-[1.08] tracking-tight text-slate-950"
              >
                {motionTitle}
              </motion.h1>

              <motion.p
                key={`desc-${slideIdx}-${motionSubtitle}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT_EXPO }}
                className="max-w-xl text-sm sm:text-base font-medium leading-relaxed text-slate-700"
              >
                {motionSubtitle}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: EASE_OUT_EXPO }}
                className="flex flex-wrap items-center gap-3 pt-1"
              >
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    href={leadSlide.cta1_url || "/search"}
                    className="inline-flex h-12 items-center gap-2 rounded-xl bg-[var(--sg-red)] px-6 text-sm font-extrabold text-white shadow-lg shadow-red-600/25 transition-colors hover:bg-[var(--sg-red-dark)]"
                  >
                    {leadSlide.cta1_label}
                    <DirArrow className="h-4 w-4" />
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    href={leadSlide.cta2_url || "/categories"}
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-slate-300/90 bg-white/90 px-6 text-sm font-bold text-slate-900 shadow-xs backdrop-blur-xs transition-colors hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
                  >
                    <Building2 className="h-4 w-4 text-[var(--sg-red)]" />
                    {leadSlide.cta2_label}
                  </Link>
                </motion.div>
              </motion.div>

              {/* Dynamic Frosted KPI Pills */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.22, ease: EASE_OUT_EXPO }}
                className="grid grid-cols-3 gap-3 pt-3 max-w-lg"
              >
                <div className="rounded-xl border border-white/80 bg-white/85 px-4 py-3 shadow-sm backdrop-blur-md">
                  <p className="text-xl sm:text-2xl font-black text-slate-950">
                    {toArabicDigits(`${heroStats.parts_count || 97}+`, isArabic)}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    {isArabic ? "قطعة أصلية متوفرة" : "Verified OEM Parts"}
                  </p>
                </div>
                <div className="rounded-xl border border-white/80 bg-white/85 px-4 py-3 shadow-sm backdrop-blur-md">
                  <p className="text-xl sm:text-2xl font-black text-slate-950">
                    {toArabicDigits(`${heroStats.makes_count || 10}+`, isArabic)}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    {isArabic ? "مصنّع سيارات" : "Vehicle Makes"}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200/90 bg-white/90 px-4 py-3 shadow-sm backdrop-blur-md">
                  <p className="text-xl sm:text-2xl font-black text-[var(--sg-red)]">
                    {isArabic ? "نفس اليوم" : "Same-Day"}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    {isArabic ? "شحن فوري بالسعودية" : "KSA Express Dispatch"}
                  </p>
                </div>
              </motion.div>

              {heroSlides.length > 1 && (
                <div className="flex items-center gap-2 pt-1">
                  {heroSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Hero Slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === slideIdx ? "w-8 bg-[var(--sg-red)]" : "w-2 bg-slate-400/80 hover:bg-slate-600"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Frosted Glass Instant OEM / Part Search Card (Toggled via motion_hero_show_search) */}
            {motionShowSearch && (
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.6, delay: 0.14, ease: EASE_OUT_EXPO }}
                className="lg:col-span-5"
              >
                <Card className="border-white/80 bg-white/92 shadow-2xl shadow-slate-950/15 backdrop-blur-md">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-[var(--sg-red)]">
                          <Zap className="h-4 w-4" />
                        </span>
                        {isArabic ? "بحث فوري برقم OEM أو SKU" : "Instant OEM / SKU Lookup"}
                      </CardTitle>
                      <ShadcnBadge variant="success" className="text-[10px]">
                        {isArabic ? "مخزون مباشر" : "Live Stock"}
                      </ShadcnBadge>
                    </div>
                    <CardDescription>
                      {isArabic
                        ? "أدخل رقم القطعة الأصلي أو اسم القطعة للوصول الفوري للتوفر وأسعار الريال السعودي."
                        : "Enter an OEM part number, SKU, or part name for live stock & SAR pricing."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3.5">
                    <form onSubmit={handleOemSearch} className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={oemQuery}
                          onChange={(e) => setOemQuery(e.target.value)}
                          placeholder="e.g. 04465-33471 / 90915-YZZD4"
                          dir="ltr"
                          className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--sg-red)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--sg-red)]/15"
                        />
                      </div>
                      <ShadcnButton type="submit" size="md">
                        {isArabic ? "بحث" : "Find"}
                      </ShadcnButton>
                    </form>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      {[
                        { href: "/category/service", icon: Wrench, label: isArabic ? "قطع الصيانة الدورية" : "Service Parts" },
                        { href: "/categories", icon: Grid, label: isArabic ? "جميع الأقسام" : "All Categories" },
                        { href: "/quick-order", icon: Zap, label: isArabic ? "طلب سريع OEM" : "Quick Bulk Order" },
                        { href: "/rfq", icon: Building2, label: isArabic ? "طلب تسعيرة B2B" : "Submit Fleet RFQ" },
                      ].map((tile) => {
                        const Icon = tile.icon;
                        return (
                          <Link
                            key={tile.href}
                            href={tile.href}
                            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5 font-bold text-slate-700 transition-colors hover:border-[var(--sg-red)]/50 hover:bg-rose-50/60 hover:text-[var(--sg-red)]"
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--sg-red)]" />
                            <span className="truncate">{tile.label}</span>
                          </Link>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1.5 text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {isArabic ? "ضمان الأصالة 100%" : "100% Genuine Verified"}
                      </span>
                      <span>
                        {toArabicDigits(`${heroStats.brands_count || 12}+`, isArabic)}{" "}
                        {isArabic ? "ماركة أصلية" : "OEM Brands"}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </div>
        </section>

        {/* 2. DYNAMIC CASCADING VEHICLE FITMENT FINDER & 17-CHAR VIN DECODER */}
        <section
          id="sg-section-vehicle_finder"
          style={{
            background: "linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%)",
          }}
          className="py-10"
        >
          <div className="sg-container">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            >
              <Card
                style={{
                  background:
                    "linear-gradient(135deg, #FFFFFF 0%, #FFF8F8 55%, #F1F5F9 100%)",
                }}
                className="border-slate-200/90 p-6 shadow-lg shadow-slate-900/5 sm:p-7"
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-100 to-red-50 text-[var(--sg-red)] border border-red-200/60">
                      <Car className="h-6 w-6" />
                    </div>
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-red)]">
                        {isArabic ? "محدد توافق المركبة المباشر" : "LIVE VEHICLE FITMENT FINDER"}
                      </span>
                      <h2 className="text-lg font-black text-slate-950 sm:text-xl">
                        {vehicleSection?.title ||
                          (isArabic
                            ? "ابحث بالمركبة أو برقم الهيكل VIN"
                            : "Shop Parts Guaranteed to Fit Your Vehicle")}
                      </h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs shadow-2xs">
                      {(["vehicle", "vin"] as const).map((mode) => {
                        const active = finderMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setFinderMode(mode)}
                            className={`relative rounded-lg px-3.5 py-1.5 font-extrabold transition-colors cursor-pointer ${
                              active ? "text-white" : "text-slate-600 hover:text-slate-950"
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="sg-motion-finder-mode"
                                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                                className="absolute inset-0 rounded-lg bg-[var(--sg-red)]"
                              />
                            )}
                            <span className="relative z-10">
                              {mode === "vehicle"
                                ? isArabic
                                  ? "حسب المركبة"
                                  : "By Vehicle"
                                : isArabic
                                ? "برقم الهيكل VIN"
                                : "By 17-Char VIN"}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <Link
                      href="/customer/garage"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition-colors hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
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
                      placeholder={
                        isArabic
                          ? "أدخل رقم الهيكل VIN (17 خانة) مثل JTDKARFU..."
                          : "Enter 17-character VIN (e.g. JTDKARFU5J3051234)"
                      }
                      className="h-11 rounded-xl border border-slate-200 bg-white px-4 font-mono text-sm font-bold text-slate-900 focus:border-[var(--sg-red)] focus:outline-none sm:col-span-3"
                    />
                    <ShadcnButton type="submit" disabled={vinLoading} size="md">
                      <Search className="h-4 w-4" />
                      {vinLoading
                        ? isArabic
                          ? "جاري الفحص..."
                          : "Decoding..."
                        : isArabic
                        ? "فك رمز VIN"
                        : "Decode VIN"}
                    </ShadcnButton>
                  </form>
                ) : (
                  <form onSubmit={handleVehicleSubmit} className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {isArabic ? "الشركة المصنعة" : "Make"}
                      </label>
                      <SearchableSelect
                        variant="light"
                        value={makeId}
                        onChange={(val) => {
                          setMakeId(val);
                          setModelId("");
                          setYear("");
                          setEngineId("");
                        }}
                        options={vehicleMakes.map((m) => ({ value: String(m.id), label: m.name }))}
                        placeholder={isArabic ? "اختر المصنّع" : "Select Make"}
                        searchPlaceholder={isArabic ? "ابحث عن المصنّع..." : "Search make..."}
                        emptyText={isArabic ? "لا توجد نتائج" : "No makes found"}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {isArabic ? "الموديل" : "Model"}
                      </label>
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
                        placeholder={isArabic ? "اختر الموديل" : "Select Model"}
                        searchPlaceholder={isArabic ? "ابحث عن الموديل..." : "Search model..."}
                        emptyText={isArabic ? "لا توجد موديلات" : "No models found"}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {isArabic ? "سنة الصنع" : "Year"}
                      </label>
                      <SearchableSelect
                        variant="light"
                        value={year}
                        disabled={!modelId}
                        onChange={(val) => setYear(val)}
                        options={years.map((y) => ({ value: String(y), label: String(y) }))}
                        placeholder={isArabic ? "اختر السنة" : "Select Year"}
                        searchPlaceholder={isArabic ? "ابحث عن السنة..." : "Search year..."}
                        emptyText={isArabic ? "لا توجد سنوات" : "No years found"}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {isArabic ? "المحرك" : "Engine"}
                      </label>
                      <SearchableSelect
                        variant="light"
                        value={engineId}
                        disabled={!modelId}
                        onChange={(val) => setEngineId(val)}
                        options={engines.map((eng) => ({ value: String(eng.id), label: eng.name }))}
                        placeholder={isArabic ? "جميع المحركات" : "Any Engine"}
                        searchPlaceholder={isArabic ? "ابحث عن المحرك..." : "Search engine..."}
                        emptyText={isArabic ? "لا توجد محركات" : "No engines found"}
                      />
                    </div>

                    <div className="flex items-end">
                      <ShadcnButton type="submit" size="md" className="w-full">
                        <Search className="h-4 w-4" />
                        <span>{isArabic ? "ابحث عن القطع" : "Find Compatible Parts"}</span>
                      </ShadcnButton>
                    </div>
                  </form>
                )}
              </Card>
            </motion.div>
          </div>
        </section>

        {/* 3. VISUAL CATEGORIES GRID WITH REAL DYNAMIC IMAGES */}
        <LazyRevealSection
          eager={eagerReveal}
          minHeight={380}
          skeleton={
            <div className="sg-container py-12">
              <CategorySkeleton count={8} />
            </div>
          }
        >
          <section
            style={{
              background: "linear-gradient(180deg, #FFFFFF 0%, #FFF7F7 50%, #F8FAFC 100%)",
            }}
            className="py-12"
          >
            <div className="sg-container">
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <ShadcnBadge variant="default" className="mb-2">
                    {isArabic ? "كتالوج قطع الغيار" : "SPARE PARTS CATALOG"}
                  </ShadcnBadge>
                  <h2 className="text-2xl font-black text-slate-950 sm:text-3xl">
                    {categoriesSection?.title || (isArabic ? "تسوق حسب القسم" : "Shop by Category")}
                  </h2>
                  {categoriesSection?.subtitle && (
                    <p className="mt-1 text-sm text-slate-500">{categoriesSection.subtitle}</p>
                  )}
                </div>
                <Link
                  href="/categories"
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--sg-red)] hover:underline"
                >
                  <span>{isArabic ? "عرض جميع الأقسام" : "View All Categories"}</span>
                  <DirChevron className="h-4 w-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {categories.map((cat, idx) => {
                  const catImage = cat.banner || cat.cover_image || cat.icon || PLACEHOLDER_IMG;
                  return (
                    <motion.div
                      key={cat.id}
                      initial={{ opacity: 0, y: 16 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{ duration: 0.42, delay: Math.min(idx * 0.04, 0.28), ease: EASE_OUT_EXPO }}
                      whileHover={{ y: -4 }}
                    >
                      <Link
                        href={`/category/${cat.slug}`}
                        className="group block overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-colors hover:border-[var(--sg-red)]/60 hover:shadow-md"
                      >
                        <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-slate-100 to-rose-50/50">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={catImage}
                            alt={cat.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div
                            style={{
                              background:
                                "linear-gradient(to top, rgba(15,23,42,0.45) 0%, rgba(15,23,42,0) 55%)",
                            }}
                            className="pointer-events-none absolute inset-0"
                          />
                          <span className="absolute top-2.5 right-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-800 shadow-2xs backdrop-blur-xs">
                            {toArabicDigits(Math.max(1, cat.products_count || 1), isArabic)}{" "}
                            {isArabic ? "قطعة" : "Parts"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 p-4">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-extrabold text-slate-900 transition-colors group-hover:text-[var(--sg-red)]">
                              {cat.name}
                            </h3>
                            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                              {isArabic ? "قطع أصلية وبديلة معتمدة" : "Genuine OEM & OES"}
                            </p>
                          </div>
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-colors group-hover:bg-[var(--sg-red)] group-hover:text-white">
                            <DirChevron className="h-4 w-4" />
                          </span>
                        </div>
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>
        </LazyRevealSection>

        {/* 4. SHOP BY VEHICLE MANUFACTURER (DYNAMIC LOGOS & COUNTS) */}
        {vehicleMakers.length > 0 && (
          <LazyRevealSection eager={eagerReveal} minHeight={240}>
            <section className="border-t border-slate-100 bg-white py-12">
              <div className="sg-container">
                <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <ShadcnBadge variant="secondary" className="mb-2">
                      {isArabic ? "توافق حسب المصنّع" : "VEHICLE COMPATIBILITY"}
                    </ShadcnBadge>
                    <h2 className="text-2xl font-black text-slate-950">
                      {vehicleMakersSection?.title ||
                        (isArabic ? "تسوق حسب مصنّع المركبة" : "Shop by Vehicle Manufacturer")}
                    </h2>
                    {vehicleMakersSection?.subtitle && (
                      <p className="mt-1 text-sm text-slate-500">{vehicleMakersSection.subtitle}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-5">
                  {vehicleMakers.map((m, idx) => (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.36, delay: Math.min(idx * 0.03, 0.24), ease: EASE_OUT_EXPO }}
                      whileHover={{ y: -3 }}
                    >
                      <Link
                        href={`/search?make=${m.id}`}
                        className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 p-4 text-center shadow-2xs transition-colors hover:border-[var(--sg-red)]/60 hover:bg-rose-50/30"
                      >
                        {m.logo ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={m.logo} alt={m.name} className="mb-2.5 h-10 w-auto object-contain" />
                        ) : (
                          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-[var(--sg-red)]">
                            <Car className="h-5 w-5" />
                          </div>
                        )}
                        <span className="text-sm font-extrabold text-slate-900">{m.name}</span>
                        <span className="mt-0.5 text-[11px] font-medium text-slate-500">
                          {toArabicDigits(m.parts_count || 0, isArabic)}{" "}
                          {isArabic ? "قطعة متوافقة" : "compatible parts"}
                        </span>
                      </Link>
                    </motion.div>
                  ))}
                </div>
              </div>
            </section>
          </LazyRevealSection>
        )}

        {/* 5. INTERACTIVE TABBED PRODUCT SHOWCASE (SHARED layoutId + AnimatePresence) */}
        <LazyRevealSection
          eager={eagerReveal}
          minHeight={480}
          skeleton={
            <div className="bg-slate-50 py-14">
              <div className="sg-container">
                <ProductGridSkeleton count={8} />
              </div>
            </div>
          }
        >
          <section
            style={{
              background:
                "linear-gradient(135deg, #F8FAFC 0%, #FFFFFF 48%, #FFF5F5 100%)",
            }}
            className="border-y border-slate-200/70 py-14"
          >
            <div className="sg-container">
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <ShadcnBadge variant="default" className="mb-2">
                    {isArabic ? "مختارات إيكوميرس نكست المباشرة" : "CURATED LIVE INVENTORY"}
                  </ShadcnBadge>
                  <h2 className="text-2xl font-black text-slate-950 sm:text-3xl">
                    {isArabic ? "أفضل قطع الغيار المتوفرة الآن" : "Explore Top Auto Parts"}
                  </h2>
                </div>

                {/* Shared layoutId Tab Switcher */}
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-xs">
                  {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative rounded-lg px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                          isActive ? "text-white" : "text-slate-600 hover:text-slate-950"
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="sg-motion-product-tab"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-[var(--sg-red)]"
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
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                  className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                >
                  {tabProducts[activeTab].map((product) => (
                    <EcomerceNextProductCard key={product.id} product={product} />
                  ))}
                </motion.div>
              </AnimatePresence>
            </div>
          </section>
        </LazyRevealSection>

        {/* 6. LIGHT-GRADIENT DUAL PROMO & B2B PROCUREMENT HUB */}
        <LazyRevealSection eager={eagerReveal} minHeight={240}>
          <section className="bg-white py-12">
            <div className="sg-container grid gap-5 lg:grid-cols-12">
              <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.22 }} className="lg:col-span-5">
                <div
                  style={{
                    background: "linear-gradient(135deg, #FFF1F2 0%, #FFE4E6 55%, #FECDD3 100%)",
                  }}
                  className="flex h-full flex-col justify-between rounded-2xl border border-rose-200/80 p-7 shadow-xs"
                >
                  <div>
                    <ShadcnBadge variant="default" className="bg-white/90">
                      {isArabic ? "عروض الصيانة الموسمية" : "SEASONAL FLASH OFFERS"}
                    </ShadcnBadge>
                    <h3 className="mt-3 text-2xl font-black text-slate-950">
                      {isArabic ? "خصم حتى 25% على الفرامل والزيوت" : "Up to 25% Off Brakes & Engine Oils"}
                    </h3>
                    <p className="mt-2 text-xs font-medium text-slate-700">
                      Brembo • Mobil 1 • Denso • KYB • Bosch
                    </p>
                  </div>
                  <div className="mt-5">
                    <Link
                      href="/flash-deals"
                      className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white shadow-sm hover:bg-[var(--sg-red-dark)]"
                    >
                      {isArabic ? "تسوق العروض الآن" : "Shop Flash Deals"}
                      <DirArrow className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </motion.div>

              <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.22 }} className="lg:col-span-7">
                <div
                  style={{
                    background: "linear-gradient(135deg, #F8FAFC 0%, #EEF2FF 55%, #E0E7FF 100%)",
                  }}
                  className="flex h-full flex-col justify-between rounded-2xl border border-indigo-200/70 p-7 shadow-xs"
                >
                  <div>
                    <ShadcnBadge variant="secondary" className="border-indigo-200 bg-white/90 text-indigo-700">
                      {isArabic ? "بوابة الأعمال والمشتريات B2B" : "B2B WHOLESALE & PROCUREMENT"}
                    </ShadcnBadge>
                    <h3 className="mt-3 text-2xl font-black text-slate-950">
                      {b2bSection?.title ||
                        (isArabic
                          ? "أسعار جملة خاصة للورش والشركات"
                          : "Dedicated B2B Wholesale & Corporate Procurement")}
                    </h3>
                    <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-600">
                      {b2bSection?.subtitle ||
                        (isArabic
                          ? "احصل على خصومات متدرجة، طلب عروض أسعار متعدد الموردين، أوامر شراء الشركات، وفواتير ضريبية فورية."
                          : "Unlock tiered wholesale pricing, multi-supplier RFQs, quick OEM ordering, and corporate credit purchase orders.")}
                    </p>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <Link
                      href="/business/register"
                      className="inline-flex h-10 items-center rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800"
                    >
                      {isArabic ? "افتح حساب أعمال" : "Open B2B Account"}
                    </Link>
                    <Link
                      href="/rfq"
                      className="inline-flex h-10 items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-extrabold text-slate-900 hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
                    >
                      {isArabic ? "طلب عرض سعر RFQ" : "Request Quote (RFQ)"}
                    </Link>
                    <Link
                      href="/quick-order"
                      className="inline-flex h-10 items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-extrabold text-slate-900 hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
                    >
                      {isArabic ? "طلب سريع OEM" : "Quick OEM Order"}
                    </Link>
                    <Link
                      href="/customer/procurement"
                      className="inline-flex h-10 items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-extrabold text-slate-900 hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
                    >
                      {isArabic ? "أوامر الشراء والائتمان" : "Corporate POs & Credit"}
                    </Link>
                  </div>
                </div>
              </motion.div>
            </div>
          </section>
        </LazyRevealSection>

        {/* 7. WHY ecomerceNext TRUST PILLARS */}
        <LazyRevealSection eager={eagerReveal} minHeight={240}>
          <section
            style={{
              background: "linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%)",
            }}
            className="border-t border-slate-100 py-12"
          >
            <div className="sg-container">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <ShadcnBadge variant="success" className="mb-2">
                    {isArabic ? "حماية وضمان إيكوميرس نكست" : "ecomerceNext TRUST GUARANTEE"}
                  </ShadcnBadge>
                  <h2 className="text-2xl font-black text-slate-950">
                    {whySection?.title || (isArabic ? "لماذا إيكوميرس نكست؟" : "Why ecomerceNext")}
                  </h2>
                  {whySection?.subtitle && (
                    <p className="mt-1 text-sm text-slate-500">{whySection.subtitle}</p>
                  )}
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
                {pillars.map((p, idx) => {
                  const Icon = pillarIcons[idx % pillarIcons.length];
                  return (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE_OUT_EXPO }}
                      whileHover={{ y: -3 }}
                    >
                      <Card className="h-full border-slate-200/80 bg-white p-5 transition-colors hover:border-[var(--sg-red)]/50">
                        <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-rose-50 to-red-100/80 text-[var(--sg-red)]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-950">{p.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{p.desc}</p>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>
        </LazyRevealSection>

        {/* 8. TOP PARTS MANUFACTURERS (OEM BRANDS CONTINUOUS MARQUEE) */}
        <LazyRevealSection eager={eagerReveal} minHeight={170}>
          <section
            style={{
              background: "linear-gradient(90deg, #FFF5F5 0%, #FFFFFF 50%, #F8FAFC 100%)",
            }}
            className="border-y border-slate-200/70 py-10 overflow-hidden"
          >
            <div className="sg-container mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--sg-red)]">
                  {isArabic ? "الشركات المصنعة الأصلية المعتمدة" : "CERTIFIED OEM & OES MANUFACTURERS"}
                </p>
                <h2 className="text-lg font-black text-slate-950">
                  {brandsSection?.title || (isArabic ? "أفضل مصنّعي قطع الغيار" : "Top Parts Manufacturers")}
                </h2>
              </div>
              <Link href="/brands" className="text-xs font-extrabold text-[var(--sg-red)] hover:underline">
                {isArabic ? "جميع الماركات" : "All Brands →"}
              </Link>
            </div>

            <div
              dir="ltr"
              className="group relative flex w-full max-w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
            >
              {[0, 1].map((dup) => (
                <div
                  key={dup}
                  aria-hidden={dup === 1 ? "true" : undefined}
                  className="flex shrink-0 items-center gap-3.5 pr-3.5 animate-[sg-marquee_30s_linear_infinite] group-hover:[animation-play-state:paused] motion-reduce:animate-none"
                  style={{ willChange: "transform" }}
                >
                  {brands.map((b) => (
                    <Link
                      key={`b-${dup}-${b.id}`}
                      href={`/brand/${b.slug}`}
                      tabIndex={dup === 1 ? -1 : undefined}
                      className="inline-flex shrink-0 items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white px-5 py-3 text-xs font-extrabold text-slate-800 shadow-2xs transition-colors hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
                    >
                      {b.logo ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={b.logo} alt={b.name} className="h-6 w-auto object-contain" />
                      ) : (
                        <Award className="h-4 w-4 text-[var(--sg-red)]" />
                      )}
                      <span>{b.name}</span>
                      {typeof b.products_count === "number" && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                          {toArabicDigits(b.products_count, isArabic)}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              ))}
            </div>
            <style>{`@keyframes sg-marquee { from { transform: translate3d(0,0,0); } to { transform: translate3d(-100%,0,0); } }`}</style>
          </section>
        </LazyRevealSection>

        {/* 9. ANTI-COUNTERFEIT QR & EAN-13 VERIFICATION BANNER */}
        <LazyRevealSection eager={eagerReveal} minHeight={170}>
          <section className="bg-white py-10">
            <div className="sg-container">
              <div
                style={{
                  background: "linear-gradient(135deg, #ECFDF5 0%, #FFFFFF 55%, #F0FDF4 100%)",
                }}
                className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-emerald-200/80 p-6 shadow-xs lg:flex-row lg:items-center"
              >
                <div className="max-w-xl">
                  <ShadcnBadge variant="success" className="mb-2">
                    <QrCode className="h-3.5 w-3.5" />
                    {isArabic ? "الحماية ضد التقليد" : "ANTI-COUNTERFEIT QR & BARCODE VERIFICATION"}
                  </ShadcnBadge>
                  <h2 className="text-xl font-black text-slate-950">
                    {verifySection?.title ||
                      (isArabic ? "تحقق من أصالة قطع الغيار فوراً" : "Verify Genuine Parts Instantly")}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {verifySection?.subtitle ||
                      (isArabic
                        ? "أدخل رمز التحقق QR أو باركود EAN-13 للتأكد من أصالة القطعة قبل التركيب."
                        : "Enter the ecomerceNext serialized QR token or EAN-13 barcode to verify authenticity before installation.")}
                  </p>
                </div>
                <form onSubmit={handleVerifySubmit} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder={isArabic ? "أدخل رمز QR أو الباركود..." : "Enter QR token or EAN-13 barcode..."}
                    className="h-11 flex-1 rounded-xl border border-emerald-200 bg-white px-3.5 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                  <ShadcnButton type="submit" variant="dark" size="md">
                    <ShieldCheck className="h-4 w-4" />
                    {isArabic ? "تحقق الآن" : "Verify Part"}
                  </ShadcnButton>
                </form>
              </div>
            </div>
          </section>
        </LazyRevealSection>

        {/* 10. CERTIFIED PARTNER GARAGES, TESTIMONIALS, PARTNERS & LIVE NEWSLETTER */}
        <LazyRevealSection eager={eagerReveal} minHeight={440}>
          <section
            style={{
              background: "linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 55%, #FFF7F7 100%)",
            }}
            className="border-t border-slate-100 py-14"
          >
            <div className="sg-container space-y-12">
              {/* Verified Garages */}
              <div>
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <ShadcnBadge variant="default" className="mb-2">
                      <Wrench className="h-3.5 w-3.5" />
                      {isArabic ? "سوق مراكز الصيانة" : "VERIFIED GARAGE MARKETPLACE"}
                    </ShadcnBadge>
                    <h2 className="text-2xl font-black text-slate-950">
                      {garagesSection?.title ||
                        (isArabic ? "الورش ومراكز الصيانة المعتمدة" : "Verified Automotive Garages & Services")}
                    </h2>
                  </div>
                  <Link href="/garages" className="text-xs font-extrabold text-[var(--sg-red)] hover:underline">
                    {isArabic ? "تصفح جميع الورش" : "Explore All Garages →"}
                  </Link>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {liveGarages.length > 0
                    ? liveGarages.slice(0, 6).map((g, idx) => (
                        <motion.div
                          key={g.id}
                          initial={{ opacity: 0, y: 14 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, amount: 0.2 }}
                          transition={{ duration: 0.38, delay: idx * 0.05, ease: EASE_OUT_EXPO }}
                          whileHover={{ y: -3 }}
                        >
                          <Link
                            href={`/garages/${g.slug}`}
                            className="group block rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs transition-colors hover:border-[var(--sg-red)]/60"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-50 to-red-100 text-[var(--sg-red)]">
                                <Wrench className="h-5 w-5" />
                              </span>
                              <div className="flex items-center gap-2">
                                {g.is_verified && (
                                  <ShadcnBadge variant="success" className="text-[10px]">
                                    {isArabic ? "معتمد" : "Verified"}
                                  </ShadcnBadge>
                                )}
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                  {g.average_rating || 5.0}
                                </span>
                              </div>
                            </div>
                            <h3 className="mt-3 text-sm font-extrabold text-slate-900 group-hover:text-[var(--sg-red)]">
                              {g.name}
                            </h3>
                            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                                {g.city || (isArabic ? "السعودية" : "Saudi Arabia")}
                              </span>
                              <span className="font-bold text-slate-700">
                                {g.services_count ?? 0} {isArabic ? "خدمة" : "services"}
                              </span>
                            </div>
                          </Link>
                        </motion.div>
                      ))
                    : DEMO_GARAGES.map((g, idx) => (
                        <motion.div
                          key={g.id}
                          initial={{ opacity: 0, y: 14 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, amount: 0.2 }}
                          transition={{ duration: 0.38, delay: idx * 0.05, ease: EASE_OUT_EXPO }}
                          whileHover={{ y: -3 }}
                        >
                          <Card className="p-5 transition-colors hover:border-[var(--sg-red)]/50">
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
                            <h3 className="mt-2.5 text-sm font-extrabold text-slate-900">
                              {isArabic ? g.name_ar : g.name}
                            </h3>
                            <p className="mt-1 text-xs text-slate-500">
                              {isArabic ? g.specialty_ar : g.specialty}
                            </p>
                          </Card>
                        </motion.div>
                      ))}
                </div>
              </div>

              {/* Testimonials */}
              <div>
                <div className="mb-6 flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-[var(--sg-red)]">
                    <Quote className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-2xl font-black text-slate-950">
                      {testimonialsSection?.title ||
                        (isArabic ? "ثقة الورش وشركات الأساطيل في المملكة" : "Trusted by Workshops & Fleet Operators")}
                    </h2>
                    {testimonialsSection?.subtitle && (
                      <p className="text-xs text-slate-500">{testimonialsSection.subtitle}</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  {(liveTestimonials.length > 0
                    ? liveTestimonials.map((t) => ({
                        id: t.id,
                        quote: t.quote,
                        author: t.author_name,
                        role: [t.role, t.company].filter(Boolean).join(" • "),
                        rating: Math.min(5, Math.max(1, t.rating || 5)),
                      }))
                    : DEMO_TESTIMONIALS.map((t) => ({
                        id: t.id,
                        quote: isArabic ? t.quote_ar : t.quote,
                        author: isArabic ? t.author_ar : t.author,
                        role: isArabic ? t.role_ar : t.role,
                        rating: t.rating,
                      }))
                  ).map((item, idx) => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE_OUT_EXPO }}
                    >
                      <Card className="flex h-full flex-col bg-white/95 p-6">
                        <div className="flex gap-0.5 text-amber-400">
                          {Array.from({ length: item.rating }).map((_, i) => (
                            <Star key={i} className="h-3.5 w-3.5 fill-amber-400" />
                          ))}
                        </div>
                        <p className="mt-3 flex-1 text-xs leading-relaxed text-slate-700">
                          &ldquo;{item.quote}&rdquo;
                        </p>
                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <p className="text-xs font-extrabold text-slate-950">{item.author}</p>
                          <p className="text-[11px] text-slate-500">{item.role}</p>
                        </div>
                      </Card>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Partners Strip (Dynamic when present) */}
              {partners.length > 0 && (
                <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-6">
                  <p className="mb-4 text-center text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                    {partnersSection?.title || (isArabic ? "شركاء النجاح" : "TRUSTED LOGISTICS & FLEET PARTNERS")}
                  </p>
                  <div className="grid grid-cols-2 items-center gap-4 sm:grid-cols-3 md:grid-cols-6">
                    {partners.map((p) => (
                      <PartnerLogoTile key={p.id} partner={p} />
                    ))}
                  </div>
                </div>
              )}

              {/* Live B2B Newsletter Card (Light Gradient) */}
              <div
                style={{
                  background:
                    "linear-gradient(135deg, #FFF1F2 0%, #FFFFFF 48%, #EEF2FF 100%)",
                }}
                className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-rose-200/70 p-7 shadow-sm lg:flex-row lg:items-center"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--sg-red)] text-white shadow-md shadow-red-600/20">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-red)]">
                      {isArabic ? "النشرة البريدية للأعمال" : "B2B STOCK & WHOLESALE ALERTS"}
                    </span>
                    <h3 className="mt-0.5 text-xl font-black text-slate-950">
                      {newsletterSection?.title ||
                        (isArabic
                          ? "اشترك للحصول على تحديثات المخزون والأسعار"
                          : "Get Weekly Stock & Wholesale Price Updates")}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {newsletterSection?.subtitle ||
                        (isArabic
                          ? "تنبيهات أسبوعية حصرية للورش وأساطيل السيارات في المملكة."
                          : "Weekly OEM arrivals, trade discounts, and stock alerts delivered across Saudi Arabia.")}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleNewsletterSubmit}
                  className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row"
                >
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder={
                      isArabic ? "أدخل بريدك الإلكتروني للأعمال" : "Enter your business email address"
                    }
                    className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                  <ShadcnButton type="submit" disabled={newsletterLoading} size="md">
                    <Send className="h-4 w-4" />
                    <span>{newsletterLoading ? "..." : isArabic ? "اشتراك" : "Subscribe"}</span>
                  </ShadcnButton>
                </form>
              </div>
            </div>
          </section>
        </LazyRevealSection>
      </div>
    </MotionConfig>
  );
}
