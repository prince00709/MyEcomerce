"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Heart,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Phone,
  RefreshCw,
  Search,
  ShoppingCart,
  Star,
  Truck,
  User,
  X,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import { apiClient } from "@/lib/api-client";
import { MegaMenuBar } from "@/components/layout/MegaMenuBar";
import type { ApiResponse, ProductCardItem } from "@/types";

interface SuggestionCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  parent_name?: string | null;
  products_count?: number;
}

interface SuggestionBrand {
  id: number;
  name: string;
  slug: string;
  logo?: string | null;
  products_count?: number;
}

interface SearchSuggestionPayload {
  products: ProductCardItem[];
  categories: SuggestionCategory[];
  brands: SuggestionBrand[];
  total_products?: number;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q || q.length < 2) return <>{text}</>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark key={i} className="rounded bg-red-100 px-0.5 font-extrabold text-[var(--sg-red)]">
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

const POPULAR_SEARCHES = [
  { labelEn: "Oil Filter", labelAr: "فلتر زيت", query: "oil filter" },
  { labelEn: "Brake Pads", labelAr: "فحمات فرامل", query: "brake" },
  { labelEn: "5W-30 Oil", labelAr: "زيت 5W-30", query: "5W-30" },
  { labelEn: "AGM Battery", labelAr: "بطارية AGM", query: "battery" },
  { labelEn: "04465-33471", labelAr: "04465-33471", query: "04465" },
  { labelEn: "Wiper Blades", labelAr: "مساحات زجاج", query: "wiper" },
];

export interface StorefrontHeaderPreviewOverride {
  header_element?: string;
  header_logo?: string;
  header_sticky?: boolean;
  topbar_banner_enabled?: boolean;
  topbar_banner_text_en?: string;
  topbar_banner_text_ar?: string;
  helpline_number?: string;
  show_language_switcher?: boolean;
  show_currency_switcher?: boolean;
  show_wishlist_icon?: boolean;
  show_compare_icon?: boolean;
  show_vehicle_selector?: boolean;
  header_bg_color?: string;
  header_text_color?: string;
  header_accent_color?: string;
  topbar_bg_color?: string;
  topbar_text_color?: string;
  preview_mode?: boolean;
}

export function StorefrontHeader({
  previewOverride,
}: {
  previewOverride?: StorefrontHeaderPreviewOverride;
} = {}) {
  const router = useRouter();
  const { bootstrap, user, isArabic, t, switchLocale, switchCurrency, logout, isFeatureEnabled } = useApp();
  const cart = useCartStore((s) => s.cart);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const compareIds = useAppStore((s) => s.compareIds);
  const wishlistCount = useAppStore((s) => s.wishlistCount);
  const mobileMenuOpen = useAppStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);

  const [topbarVisible, setTopbarVisible] = useState(true);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [accountOpen, setAccountOpen] = useState(false);

  // Smart Search state
  const [keyword, setKeyword] = useState("");
  const [suggestions, setSuggestions] = useState<SearchSuggestionPayload | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);

  // Mobile category accordion state
  const [openMobilePillar, setOpenMobilePillar] = useState<number | null>(null);
  const [openMobileSub, setOpenMobileSub] = useState<number | null>(null);

  const topBanners = bootstrap?.top_banners || [];
  const megaCategories = bootstrap?.mega_categories || [];
  const cartCount = cart?.total_quantity ?? bootstrap?.counts.cart ?? 0;
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  useEffect(() => {
    if (topBanners.length <= 1) return;
    const id = setInterval(() => {
      setBannerIndex((i) => (i + 1) % topBanners.length);
    }, 5000);
    return () => clearInterval(id);
  }, [topBanners.length]);

  useEffect(() => {
    const trimmed = keyword.trim();
    if (trimmed.length < 2) {
      setSuggestions(null);
      setSearchLoading(false);
      setActiveIndex(-1);
      return;
    }
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get<ApiResponse<SearchSuggestionPayload>>(
          `/products/suggestions?keyword=${encodeURIComponent(trimmed)}`
        );
        if (res.data.success) {
          setSuggestions(res.data.data);
          setActiveIndex(-1);
          setShowSuggestions(true);
        }
      } catch {
        setSuggestions(null);
      } finally {
        setSearchLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const productList = suggestions?.products || [];
  const categoryList = suggestions?.categories || [];
  const brandList = suggestions?.brands || [];
  const hasAnyResults = productList.length > 0 || categoryList.length > 0 || brandList.length > 0;

  // Flat navigable items for keyboard ArrowUp/ArrowDown/Enter
  const flatNavTargets = [
    ...productList.map((p) => `/product/${p.slug}`),
    ...categoryList.map((c) => `/category/${c.slug}`),
    ...brandList.map((b) => `/brand/${b.slug}`),
  ];

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;
    if (e.key === "Escape") {
      setShowSuggestions(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flatNavTargets.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatNavTargets.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flatNavTargets.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? flatNavTargets.length - 1 : prev - 1));
      }
    } else if (e.key === "Enter" && activeIndex >= 0 && flatNavTargets[activeIndex]) {
      e.preventDefault();
      setShowSuggestions(false);
      router.push(flatNavTargets[activeIndex]);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    const q = keyword.trim();
    router.push(q ? `/search?keyword=${encodeURIComponent(q)}` : "/search");
  };

  const dashboardHref =
    user?.user_type === "admin" || user?.user_type === "staff"
      ? "/admin/dashboard"
      : user?.user_type === "seller"
        ? "/seller/dashboard"
        : "/customer/dashboard";

  // Dynamic Header Layout Selection (supports ?preview_header=<id> or saved bootstrap.website.header_element)
  const [previewHeader, setPreviewHeader] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const p = params.get("preview_header");
      if (
        p &&
        ["classic", "compact", "mega_bar", "split_search", "centered_brand", "glass_floating", "napa_pro"].includes(p)
      ) {
        setPreviewHeader(p);
      } else {
        setPreviewHeader(null);
      }
    }
  }, []);

  const headerLayout =
    previewOverride?.header_element ||
    previewHeader ||
    bootstrap?.website?.header_element ||
    "classic";
  const headerCfg = previewOverride
    ? { ...(bootstrap?.website?.header || {}), ...previewOverride }
    : bootstrap?.website?.header;
  const isCompact = headerLayout === "compact";
  const isDarkMega = headerLayout === "mega_bar";
  const isSplitSearch = headerLayout === "split_search";
  const isCenteredBrand = headerLayout === "centered_brand";
  const isGlassFloating = headerLayout === "glass_floating";
  const isNapaPro = headerLayout === "napa_pro";
  const showTopbar =
    !isCompact &&
    !isGlassFloating &&
    topbarVisible &&
    (topBanners.length > 0 || Boolean(previewOverride?.topbar_banner_text_en || previewOverride?.topbar_banner_text_ar)) &&
    headerCfg?.topbar_banner_enabled !== false;
  const isSticky = previewOverride?.preview_mode ? false : headerCfg?.header_sticky !== false;
  const helplineNumber =
    headerCfg?.helpline_number || bootstrap?.site.contact_phone || "+966 11 510 8420";
  const customHeaderBg = headerCfg?.header_bg_color || "";
  const customHeaderText = headerCfg?.header_text_color || "";
  const customAccent = headerCfg?.header_accent_color || "";
  const customTopbarBg = headerCfg?.topbar_bg_color || "";
  const customTopbarText = headerCfg?.topbar_text_color || "";
  const hasCustomHeaderBg = Boolean(customHeaderBg && customHeaderBg.toUpperCase() !== "#FFFFFF");
  const hasCustomHeaderText = Boolean(customHeaderText && customHeaderText.toUpperCase() !== "#0F172A");

  if (isNapaPro) {
    const napaBg = customHeaderBg && customHeaderBg.toUpperCase() !== "#FFFFFF" ? customHeaderBg : "#0B1B7A";
    const napaAccent = customAccent && customAccent.toUpperCase() !== "#E31824" ? customAccent : "#F6BE13";
    const napaTopBg = customTopbarBg && customTopbarBg.toUpperCase() !== "#0F172A" ? customTopbarBg : "#081259";
    return (
      <header
        data-header-layout="napa_pro"
        className={`${isSticky ? "sticky top-0" : "relative"} z-40 w-full shadow-md`}
      >
        {/* 1. Deep Navy Utility Bar */}
        <div style={{ backgroundColor: napaTopBg, color: "#DBEAFE" }} className="border-b border-white/10 text-[11px] font-semibold">
          <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 py-1.5">
            <div className="flex flex-wrap items-center gap-4">
              <span>{t("Express Nationwide Delivery", "شحن سريع لكافة المناطق")}</span>
              <span className="hidden sm:inline opacity-40">•</span>
              <span className="hidden sm:inline">{t("100% Authentic Products", "منتجات أصلية 100%")}</span>
              <span className="hidden md:inline opacity-40">•</span>
              <span className="hidden md:inline" dir="ltr">{helplineNumber}</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => switchLocale(isArabic ? "en" : "sa")}
                className="rounded px-2 py-0.5 text-[11px] font-bold text-white hover:bg-white/10 cursor-pointer"
              >
                {isArabic ? "English" : "العربية"}
              </button>
            </div>
          </div>
        </div>

        {/* 2. Royal Navy Main Bar */}
        <div style={{ backgroundColor: napaBg, color: "#FFFFFF" }}>
          <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-6 px-4 py-3">
            <Link href="/" className="shrink-0">
              <img
                src={headerCfg?.header_logo || "/images/sparegate-logo-white.png"}
                alt={bootstrap?.site.name || "SpareGate"}
                style={{ height: 36, maxWidth: 165 }}
                className="object-contain"
              />
            </Link>

            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-1 items-center overflow-hidden rounded-md bg-white shadow-sm"
              style={{ maxWidth: 640 }}
            >
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={t("Search products, brands, SKU or categories...", "ابحث عن المنتجات أو الماركات أو الأقسام...")}
                className="h-10 flex-1 bg-transparent px-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                style={{ backgroundColor: napaAccent, color: "#081259" }}
                className="flex h-10 items-center justify-center px-4 transition hover:brightness-105 cursor-pointer"
                aria-label="Search"
              >
                <Search className="h-4 w-4 stroke-[2.5]" />
              </button>
            </form>

            <div className="flex shrink-0 items-center gap-3 text-xs font-bold">
              <Link
                href={user ? (user.user_type === "admin" ? "/admin/dashboard" : "/customer/dashboard") : "/login"}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-white hover:bg-white/10"
              >
                <User className="h-4 w-4" style={{ color: napaAccent }} />
                <span>{user ? user.name.split(" ")[0] : t("Account", "حسابي")}</span>
              </Link>
              <Link
                href="/cart"
                data-cart-target="true"
                className="relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-white hover:bg-white/10"
              >
                <ShoppingCart className="h-4 w-4" style={{ color: napaAccent }} />
                <span>{t("Cart", "السلة")}</span>
                {cartCount > 0 && (
                  <span
                    style={{ backgroundColor: napaAccent, color: "#081259" }}
                    className="flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-black"
                  >
                    {cartCount}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </div>

        {/* 3. Signature NAPA Gold Category Bar */}
        <div style={{ backgroundColor: napaAccent, color: "#081259" }} className="border-t border-black/10">
          <div className="mx-auto flex max-w-[1320px] items-center gap-5 overflow-x-auto px-4 py-2 text-xs font-black uppercase tracking-wide no-scrollbar">
            <Link href="/categories" className="shrink-0 hover:underline">
              {t("All Categories", "جميع الأقسام")}
            </Link>
            {megaCategories.slice(0, 7).map((cat) => (
              <Link key={cat.id} href={`/category/${cat.slug}`} className="shrink-0 hover:underline">
                {cat.name}
              </Link>
            ))}
            <Link
              href="/flash-deals"
              style={{ backgroundColor: "#0B1B7A", color: "#FFFFFF" }}
              className="ml-auto shrink-0 rounded px-2.5 py-0.5 text-[11px] font-black"
            >
              {t("HOT DEALS", "أقوى العروض")}
            </Link>
          </div>
        </div>
      </header>
    );
  }

  return (
    <>
      {/* 1. Top Announcement Ticker */}
      {showTopbar && (
        <div
          style={{
            backgroundColor: customTopbarBg || (isDarkMega ? "var(--sg-red)" : "#111111"),
            color: customTopbarText || "#FFFFFF",
            ...(customAccent ? ({ "--sg-red": customAccent } as React.CSSProperties) : {}),
          }}
          className={`text-xs border-b print:hidden ${
            isDarkMega ? "border-red-700/40" : "border-white/10"
          }`}
        >
          <div className="sg-container flex h-[38px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 rounded bg-[var(--sg-red)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                {topBanners[bannerIndex]?.badge || (isArabic ? "شحن سريع" : "EXPRESS KSA")}
              </span>
              <div className="truncate font-medium text-white/90">
                {previewOverride?.topbar_banner_text_en || previewOverride?.topbar_banner_text_ar ? (
                  <span>
                    {isArabic
                      ? previewOverride.topbar_banner_text_ar || previewOverride.topbar_banner_text_en
                      : previewOverride.topbar_banner_text_en || previewOverride.topbar_banner_text_ar}
                  </span>
                ) : topBanners[bannerIndex]?.link ? (
                  <Link href={topBanners[bannerIndex].link!} className="hover:text-white underline-offset-4 hover:underline">
                    {topBanners[bannerIndex]?.content}
                  </Link>
                ) : (
                  <span>{topBanners[bannerIndex]?.content}</span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-4 text-white/80">
              <a
                href={`tel:${helplineNumber.replace(/\s+/g, "")}`}
                className="hidden items-center gap-1.5 hover:text-white md:inline-flex"
                dir="ltr"
              >
                <Phone className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                <span>{helplineNumber}</span>
              </a>
              <Link href="/track-your-order" className="hidden items-center gap-1.5 hover:text-white sm:inline-flex">
                <Truck className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                <span>{t("Track Order", "تتبع الطلب")}</span>
              </Link>
              {isFeatureEnabled("business_buyer_registration") && (
                <Link href="/business/register" className="hidden font-bold text-[var(--sg-red)] hover:text-white md:inline">
                  {t("B2B Account", "حساب أعمال B2B")}
                </Link>
              )}
              <button
                type="button"
                onClick={() => setTopbarVisible(false)}
                aria-label="Close announcement"
                className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Sticky Navigation Header */}
      <header
        data-header-layout={headerLayout}
        style={{
          ...(isDarkMega
            ? { backgroundColor: hasCustomHeaderBg ? customHeaderBg : "#111111" }
            : isGlassFloating
              ? hasCustomHeaderBg
                ? { backgroundColor: customHeaderBg }
                : {
                    background:
                      "linear-gradient(90deg, #FFF5F5 0%, #FFFFFF 48%, #EEF2FF 100%)",
                  }
              : hasCustomHeaderBg
                ? { backgroundColor: customHeaderBg }
                : {}),
          ...(hasCustomHeaderText ? { color: customHeaderText } : {}),
          ...(customAccent ? ({ "--sg-red": customAccent } as React.CSSProperties) : {}),
        }}
        className={`${isSticky ? "sticky top-0" : "relative"} z-40 transition-colors ${
          isDarkMega
            ? "border-b border-white/10 bg-[#111111] text-white"
            : isGlassFloating
              ? "border-b border-slate-200/70 py-2.5 text-[var(--sg-ink)]"
              : "border-b border-[var(--sg-border)] bg-white/95 backdrop-blur-md text-[var(--sg-ink)]"
        }`}
      >
        <div className="sg-container">
          <div
            className={`flex items-center justify-between gap-3 md:gap-5 ${
              isCompact
                ? "h-[68px]"
                : isGlassFloating
                  ? "h-[66px] rounded-2xl border border-slate-200/90 bg-white/90 px-4 shadow-md shadow-slate-900/5 backdrop-blur-xl"
                  : isCenteredBrand
                    ? "h-[78px]"
                    : "h-[74px]"
            }`}
          >
            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className={`flex h-10 w-10 items-center justify-center rounded-lg border lg:hidden cursor-pointer ${
                isDarkMega
                  ? "border-white/20 text-white"
                  : "border-[var(--sg-border)] text-[var(--sg-ink)]"
              }`}
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Brand Logo (+25% size on default, white logo on dark mega_bar, compact on compact) */}
            <Link href="/" className="flex shrink-0 items-center gap-2" aria-label={bootstrap?.site.name || "Sparegate"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  previewOverride?.header_logo
                    ? previewOverride.header_logo
                    : isDarkMega
                      ? bootstrap?.website?.footer?.footer_logo ||
                        bootstrap?.site.logo_white ||
                        "http://localhost/sparegate/public/assets/img/sparegate-logo-white.png"
                      : bootstrap?.website?.header?.header_logo ||
                        bootstrap?.site.logo ||
                        "http://localhost/sparegate/public/assets/img/sparegate-logo.png"
                }
                alt={bootstrap?.site.name || "Sparegate Auto Parts"}
                onError={(e) => {
                  const fallback = isDarkMega
                    ? bootstrap?.site.logo_white ||
                      "http://localhost/sparegate/public/assets/img/sparegate-logo-white.png"
                    : bootstrap?.site.logo ||
                      "http://localhost/sparegate/public/assets/img/sparegate-logo.png";
                  if (e.currentTarget.src !== fallback) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className={
                  isCompact
                    ? "h-11 w-auto max-w-[180px] object-contain sm:h-12 sm:max-w-[200px]"
                    : "h-14 w-auto max-w-[225px] object-contain sm:h-15 sm:max-w-[265px]"
                }
              />
            </Link>

            {/* Compact & Glass Floating Mode Inline Nav Links */}
            {(isCompact || isGlassFloating) && (
              <nav className="hidden items-center gap-4 lg:flex">
                <Link href="/categories" className="text-xs font-extrabold text-slate-700 hover:text-[var(--sg-red)]">
                  {isArabic ? "الأقسام" : "Categories"}
                </Link>
                <Link href="/brands" className="text-xs font-extrabold text-slate-700 hover:text-[var(--sg-red)]">
                  {isArabic ? "الماركات" : "Brands"}
                </Link>
                <Link href="/quick-order" className="text-xs font-extrabold text-slate-700 hover:text-[var(--sg-red)]">
                  {isArabic ? "طلب سريع" : "Quick Order"}
                </Link>
                <Link
                  href="/rfq"
                  className={
                    isGlassFloating
                      ? "rounded-full bg-rose-50 px-3 py-1 text-xs font-extrabold text-[var(--sg-red)] hover:bg-rose-100"
                      : "text-xs font-extrabold text-[var(--sg-red)] hover:underline"
                  }
                >
                  {isArabic ? "تسعيرة B2B" : "B2B RFQ"}
                </Link>
              </nav>
            )}

            {/* Centered Brand Mode: Left Quick Nav Pill */}
            {isCenteredBrand && (
              <div className="hidden items-center gap-3 lg:flex order-first">
                <Link href="/categories" className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]">
                  {isArabic ? "الأقسام" : "Catalog"}
                </Link>
                <Link href="/brands" className="text-xs font-bold text-slate-600 hover:text-[var(--sg-red)]">
                  {isArabic ? "الماركات" : "Brands"}
                </Link>
                <Link href="/rfq" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                  {isArabic ? "تسعيرة B2B" : "B2B RFQ"}
                </Link>
              </div>
            )}

            {/* Upgraded Smart OEM / SKU / Part Name Live Search */}
            <div ref={searchRef} className="relative hidden flex-1 max-w-2xl md:block">
              <form onSubmit={handleSearchSubmit} className="flex items-center">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => {
                      setKeyword(e.target.value);
                      setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={
                      isArabic
                        ? "ابحث عن المنتجات أو الماركات أو الأقسام (مثال: iPhone, Headphones, Nike)"
                        : "Search products, brands, SKU, or category (e.g. Headphones, iPhone, Nike)"
                    }
                    className="h-11 w-full rounded-s-xl border border-e-0 border-[var(--sg-border)] bg-[var(--sg-surface)] ps-4 pe-10 text-sm text-[var(--sg-ink)] placeholder:text-[var(--sg-subtle)] focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
                  />
                  {searchLoading ? (
                    <Loader2 className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--sg-red)]" />
                  ) : keyword ? (
                    <button
                      type="button"
                      onClick={() => {
                        setKeyword("");
                        setSuggestions(null);
                      }}
                      aria-label="Clear search"
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--sg-muted)] hover:bg-black/5 hover:text-[var(--sg-black)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center gap-2 rounded-e-xl bg-[var(--sg-red)] px-5 text-sm font-bold text-white transition hover:bg-[var(--sg-red-dark)] cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                  <span className="hidden xl:inline">{t("Search", "بحث")}</span>
                </button>
              </form>

              {/* Rich Live Search Dropdown */}
              {showSuggestions && (
                <div className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xl">
                  {keyword.trim().length < 2 ? (
                    /* Empty focus: Popular Auto Parts Quick Chips */
                    <div className="p-4">
                      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                        {isArabic ? "الأكثر بحثاً في المتجر" : "Popular Marketplace Searches"}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {POPULAR_SEARCHES.map((item) => (
                          <button
                            key={item.query}
                            type="button"
                            onClick={() => {
                              setKeyword(item.query);
                              setShowSuggestions(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sg-border)] bg-[var(--sg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--sg-ink)] hover:border-[var(--sg-red)] hover:bg-red-50 hover:text-[var(--sg-red)] transition cursor-pointer"
                          >
                            <Search className="h-3 w-3 text-[var(--sg-red)]" />
                            <span>{isArabic ? item.labelAr : item.labelEn}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : searchLoading && !suggestions ? (
                    <div className="flex items-center justify-center gap-2 p-6 text-xs font-semibold text-[var(--sg-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--sg-red)]" />
                      <span>{isArabic ? "جاري البحث في الكتالوج..." : "Searching products catalog..."}</span>
                    </div>
                  ) : !hasAnyResults ? (
                    <div className="p-6 text-center">
                      <p className="text-sm font-bold text-[var(--sg-ink)]">
                        {isArabic ? `لا توجد نتائج فورية لـ "${keyword}"` : `No instant matches for "${keyword}"`}
                      </p>
                      <p className="mt-1 text-xs text-[var(--sg-muted)]">
                        {isArabic
                          ? "اضغط Enter للبحث الموسّع أو جرّب رقم OEM آخر"
                          : "Press Enter for full catalog search or try another OEM/part term."}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid max-h-[68vh] grid-cols-12 overflow-y-auto">
                        {/* Left Column: Matching Products */}
                        <div className="col-span-12 border-b border-[var(--sg-border)] p-3 md:col-span-8 md:border-b-0 md:border-e">
                          <div className="mb-2 flex items-center justify-between px-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                              {isArabic ? "المنتجات المطابقة" : "Matching Products"}
                            </span>
                            {typeof suggestions?.total_products === "number" && suggestions.total_products > 0 && (
                              <span className="rounded-full bg-[var(--sg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--sg-ink-2)]">
                                {suggestions.total_products} {isArabic ? "قطعة" : "found"}
                              </span>
                            )}
                          </div>

                          {productList.length === 0 ? (
                            <p className="px-2 py-4 text-xs text-[var(--sg-muted)]">
                              {isArabic ? "تصفح الأقسام المطابقة في القائمة المجاورة." : "Explore matching categories and brands on the side."}
                            </p>
                          ) : (
                            <div className="space-y-1">
                              {productList.map((p, idx) => {
                                const isSelected = activeIndex === idx;
                                return (
                                  <Link
                                    key={p.id}
                                    href={`/product/${p.slug}`}
                                    onClick={() => setShowSuggestions(false)}
                                    onMouseEnter={() => setActiveIndex(idx)}
                                    className={`flex items-center gap-3 rounded-xl p-2 transition ${
                                      isSelected ? "bg-red-50/80 ring-1 ring-[var(--sg-red)]/30" : "hover:bg-[var(--sg-surface)]"
                                    }`}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={p.thumbnail}
                                      alt={p.name}
                                      className="h-12 w-12 shrink-0 rounded-lg border border-[var(--sg-border)] bg-white object-cover"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-xs font-extrabold text-[var(--sg-ink)]">
                                        <HighlightMatch text={p.name} query={keyword} />
                                      </div>
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--sg-muted)]">
                                        {p.brand?.name && (
                                          <span className="font-bold text-[var(--sg-ink-2)]">{p.brand.name}</span>
                                        )}
                                        {(p.oem_number || p.sku) && (
                                          <span className="rounded bg-[var(--sg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sg-ink)]">
                                            <HighlightMatch text={p.oem_number || p.sku || ""} query={keyword} />
                                          </span>
                                        )}
                                        {p.part_type && (
                                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                            {p.part_type}
                                          </span>
                                        )}
                                        {p.show_stock !== false && p.stock_status !== "hidden" && p.in_stock && (
                                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600">
                                            <CheckCircle2 className="h-3 w-3" />
                                            {isArabic ? "متوفر" : "In Stock"}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="shrink-0 text-end">
                                      {p.show_price !== false && !p.ask_for_price ? (
                                        <>
                                          <div className="text-xs font-extrabold text-[var(--sg-red)]">{p.price_formatted}</div>
                                          {p.has_discount && p.old_price_formatted && (
                                            <div className="text-[10px] text-[var(--sg-muted)] line-through">
                                              {p.old_price_formatted}
                                            </div>
                                          )}
                                        </>
                                      ) : (
                                        <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 ring-1 ring-amber-200">
                                          {isArabic ? "اطلب السعر" : "Ask for Price"}
                                        </span>
                                      )}
                                      {p.rating > 0 && (
                                        <div className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-500">
                                          <Star className="h-2.5 w-2.5 fill-amber-400" />
                                          {Number(p.rating).toFixed(1)}
                                        </div>
                                      )}
                                    </div>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Right Column: Matching Categories & Brands */}
                        <div className="col-span-12 bg-[var(--sg-surface)]/70 p-3 md:col-span-4 space-y-4">
                          {categoryList.length > 0 && (
                            <div>
                              <div className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                                <Layers className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                                <span>{isArabic ? "الأقسام" : "Categories"}</span>
                              </div>
                              <div className="space-y-1">
                                {categoryList.map((c, idx) => {
                                  const flatIdx = productList.length + idx;
                                  const isSelected = activeIndex === flatIdx;
                                  return (
                                    <Link
                                      key={c.id}
                                      href={`/category/${c.slug}`}
                                      onClick={() => setShowSuggestions(false)}
                                      onMouseEnter={() => setActiveIndex(flatIdx)}
                                      className={`flex items-center gap-2.5 rounded-lg p-1.5 text-xs transition ${
                                        isSelected ? "bg-white text-[var(--sg-red)] shadow-xs" : "hover:bg-white"
                                      }`}
                                    >
                                      {c.icon && (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img
                                          src={c.icon}
                                          alt={c.name}
                                          className="h-7 w-7 shrink-0 rounded-md border border-[var(--sg-border)] bg-white object-cover"
                                        />
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className="truncate font-bold text-[var(--sg-ink)]">
                                          <HighlightMatch text={c.name} query={keyword} />
                                        </div>
                                        {c.parent_name && (
                                          <div className="truncate text-[10px] text-[var(--sg-muted)]">{c.parent_name}</div>
                                        )}
                                      </div>
                                      {typeof c.products_count === "number" && c.products_count > 0 && (
                                        <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-bold text-[var(--sg-muted)]">
                                          {c.products_count}
                                        </span>
                                      )}
                                    </Link>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {brandList.length > 0 && (
                            <div>
                              <div className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                                <Award className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                                <span>{isArabic ? "الماركات" : "Brands"}</span>
                              </div>
                              <div className="space-y-1">
                                {brandList.map((b, idx) => {
                                  const flatIdx = productList.length + categoryList.length + idx;
                                  const isSelected = activeIndex === flatIdx;
                                  return (
                                    <Link
                                      key={b.id}
                                      href={`/brand/${b.slug}`}
                                      onClick={() => setShowSuggestions(false)}
                                      onMouseEnter={() => setActiveIndex(flatIdx)}
                                      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                                        isSelected ? "bg-white text-[var(--sg-red)] shadow-xs" : "hover:bg-white"
                                      }`}
                                    >
                                      <span className="truncate">
                                        <HighlightMatch text={b.name} query={keyword} />
                                      </span>
                                      {typeof b.products_count === "number" && b.products_count > 0 && (
                                        <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] text-[var(--sg-muted)]">
                                          {b.products_count}
                                        </span>
                                      )}
                                    </Link>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Footer Action Bar */}
                      <div className="flex items-center justify-between border-t border-[var(--sg-border)] bg-[var(--sg-surface)] px-4 py-2.5">
                        <span className="text-[11px] text-[var(--sg-muted)]">
                          {isArabic ? "استخدم الأسهم للتنقل و Enter للفتح" : "Use ↑↓ arrows to navigate, Enter to open"}
                        </span>
                        <button
                          type="button"
                          onClick={handleSearchSubmit}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--sg-red)] hover:underline cursor-pointer"
                        >
                          <span>
                            {isArabic
                              ? `عرض جميع النتائج (${suggestions?.total_products ?? productList.length})`
                              : `View all ${suggestions?.total_products ?? productList.length} results`}
                          </span>
                          <ArrowRight className={`h-3.5 w-3.5 ${isArabic ? "rotate-180" : ""}`} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Split Search Mode: Dedicated KSA Helpline Badge */}
            {isSplitSearch && (
              <a
                href={`tel:${helplineNumber.replace(/\s+/g, "")}`}
                className="hidden items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-emerald-900 transition hover:bg-emerald-100/90 lg:inline-flex shrink-0"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Phone className="h-3.5 w-3.5" />
                </span>
                <span className="leading-tight">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-emerald-700">
                    {isArabic ? "خط الدعم B2B" : "KSA B2B Helpline"}
                  </span>
                  <span className="block text-xs font-black" dir="ltr">
                    {helplineNumber}
                  </span>
                </span>
              </a>
            )}

            {/* Right Utility Icons (Matched to Reference Design) */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Pill Language Switcher: Globe + EN | العربية */}
              <div
                className="hidden items-center gap-1 rounded-full border border-[var(--sg-border)] bg-[var(--sg-surface)] p-1 sm:inline-flex"
                role="group"
                aria-label="Language Switcher"
              >
                <Globe className="ms-1.5 h-3.5 w-3.5 text-[var(--sg-muted)]" />
                <button
                  type="button"
                  onClick={() => switchLocale("en")}
                  className={`rounded-full px-2.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                    !isArabic
                      ? "bg-[#111111] text-white shadow-xs"
                      : "text-[var(--sg-ink-2)] hover:text-[#111111]"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => switchLocale("sa")}
                  className={`rounded-full px-2.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                    isArabic
                      ? "bg-[#111111] text-white shadow-xs"
                      : "text-[var(--sg-ink-2)] hover:text-[#111111]"
                  }`}
                >
                  العربية
                </button>
              </div>

              {/* Currency Switch (Active/BDT Default First) */}
              {bootstrap?.currencies && bootstrap.currencies.length > 0 && (() => {
                const activeCode = bootstrap.currency?.code || "BDT";
                const orderedCurrencies = [
                  ...bootstrap.currencies.filter((c) => c.code === activeCode),
                  ...bootstrap.currencies.filter((c) => c.code !== activeCode),
                ].slice(0, 8);
                return (
                  <select
                    aria-label="Currency"
                    value={activeCode}
                    onChange={(e) => switchCurrency(e.target.value)}
                    className="hidden h-9 rounded-full border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 text-xs font-extrabold text-[var(--sg-ink)] focus:border-[var(--sg-red)] focus:outline-none xl:block cursor-pointer"
                  >
                    {orderedCurrencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol})
                      </option>
                    ))}
                  </select>
                );
              })()}

              <Link
                href="/compare"
                title={t("Compare", "مقارنة")}
                className="relative hidden h-9 w-9 items-center justify-center rounded-full text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] sm:inline-flex"
              >
                <RefreshCw className="h-4 w-4" />
                {compareIds.length > 0 && (
                  <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#111111] px-1 text-[10px] font-extrabold text-white">
                    {compareIds.length}
                  </span>
                )}
              </Link>

              <Link
                href={user ? "/customer/wishlist" : "/login"}
                title={t("Wishlist", "المفضلة")}
                className="relative hidden h-9 w-9 items-center justify-center rounded-full text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] sm:inline-flex"
              >
                <Heart className="h-4 w-4" />
                {wishlistCount > 0 && (
                  <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sg-red)] px-1 text-[10px] font-extrabold text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>

              {/* Account Dropdown */}
              <div className="relative">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setAccountOpen((o) => !o)}
                      className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--sg-border)] px-3 text-xs font-bold text-[var(--sg-ink)] hover:border-[#111111] cursor-pointer"
                    >
                      <User className="h-4 w-4 text-[var(--sg-red)]" />
                      <span className="hidden max-w-[96px] truncate lg:inline">{user.name}</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                    {accountOpen && (
                      <div className="absolute end-0 top-[calc(100%+6px)] z-50 w-56 rounded-xl border border-[var(--sg-border)] bg-white p-2 shadow-xl">
                        <div className="border-b border-[var(--sg-border)] px-3 py-2 mb-1">
                          <div className="truncate text-sm font-bold text-[var(--sg-ink)]">{user.name}</div>
                          <div className="truncate text-xs text-[var(--sg-muted)]">{user.email}</div>
                          <span className="mt-1 inline-block rounded bg-[var(--sg-surface)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--sg-ink-2)]">
                            {user.user_type}
                          </span>
                        </div>
                        <Link
                          href={dashboardHref}
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--sg-ink)] hover:bg-[var(--sg-surface)]"
                        >
                          <LayoutDashboard className="h-4 w-4 text-[var(--sg-red)]" />
                          {t("Dashboard", "لوحة التحكم")}
                        </Link>
                        {user.user_type !== "customer" && (
                          <Link
                            href="/customer/dashboard"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--sg-ink)] hover:bg-[var(--sg-surface)]"
                          >
                            <User className="h-4 w-4 text-[var(--sg-muted)]" />
                            {t("My Account", "حسابي")}
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            setAccountOpen(false);
                            await logout();
                            router.push("/");
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <LogOut className="h-4 w-4" />
                          {t("Logout", "تسجيل الخروج")}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--sg-border)] px-3 text-xs font-bold text-[var(--sg-ink)] hover:border-[#111111]"
                  >
                    <User className="h-4 w-4 text-[var(--sg-red)]" />
                    <span className="hidden sm:inline">{t("Sign In", "دخول")}</span>
                  </Link>
                )}
              </div>

              {/* Cart Button */}
              <button
                type="button"
                data-cart-target="true"
                onClick={openDrawer}
                className="relative inline-flex h-10 items-center gap-2 rounded-lg bg-[#111111] px-3.5 text-xs font-bold text-white hover:bg-[#262930] cursor-pointer"
                aria-label="Open Cart"
              >
                <ShoppingCart className="h-4 w-4 text-[var(--sg-red)]" />
                <span className="hidden sm:inline">{t("Cart", "السلة")}</span>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sg-red)] px-1.5 text-[10px] font-extrabold text-white">
                  {cartCount}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* 3. Full-Width Scrollable NAPA-Style Mega Menu Bar (hidden on compact & glass_floating layouts) */}
        {!isCompact && !isGlassFloating && (
          <div className={isDarkMega ? "bg-[#1A1D24] border-t border-white/10" : ""}>
            <MegaMenuBar categories={megaCategories} brands={bootstrap?.brands || []} />
          </div>
        )}

        {/* Mobile Search Bar + Quick Links (Car Parts, Shop by Brand, EN/AR) */}
        <div className="border-t border-[var(--sg-border)] px-4 py-2 md:hidden">
          <form onSubmit={handleSearchSubmit} className="flex items-center">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={isArabic ? "ابحث عن منتج أو ماركة أو SKU..." : "Search products, brands, or SKU..."}
              className="h-10 flex-1 rounded-s-lg border border-e-0 border-[var(--sg-border)] bg-[var(--sg-surface)] px-3 text-sm focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Search"
              className="flex h-10 w-11 items-center justify-center rounded-e-lg bg-[var(--sg-red)] text-white"
            >
              <Search className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Tablet & Mobile Compact Sub-Header Strip so Shop by Brand is always visible */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto border-t border-[var(--sg-border)] bg-white px-4 py-2 no-scrollbar lg:hidden">
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/category/car-parts"
              className="rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-extrabold text-white whitespace-nowrap"
            >
              {isArabic ? "جميع المنتجات" : "Shop All"}
            </Link>
            <Link
              href="/brands"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--sg-border)] bg-[var(--sg-surface)] px-3 py-1.5 text-xs font-extrabold text-[var(--sg-ink)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] whitespace-nowrap"
            >
              <Award className="h-3.5 w-3.5 text-[var(--sg-red)]" />
              <span>{t("Shop by Brand", "تسوق بالماركة")}</span>
            </Link>
            <Link
              href="/category/engine-oils"
              className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink-2)] whitespace-nowrap"
            >
              {isArabic ? "زيوت المحرك" : "Engine Oils"}
            </Link>
            <Link
              href="/category/batteries"
              className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink-2)] whitespace-nowrap"
            >
              {isArabic ? "البطاريات" : "Batteries"}
            </Link>
            {isFeatureEnabled("bulk_ordering") && (
              <Link
                href="/quick-order"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink)] whitespace-nowrap"
              >
                {isArabic ? "طلب سريع" : "Quick Order"}
              </Link>
            )}
            {isFeatureEnabled("rfq") && (
              <Link
                href="/rfq"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink)] whitespace-nowrap"
              >
                {isArabic ? "تسعيرة" : "RFQ"}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer with Multi-Level Category Accordion */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--sg-border)] bg-[#111111] px-4 py-4 text-white">
              <span className="text-base font-extrabold">{bootstrap?.site.name || "Sparegate"}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    switchLocale(isArabic ? "en" : "sa");
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 rounded-lg border border-[var(--sg-border)] py-2 text-xs font-bold"
                >
                  {isArabic ? "Switch to English" : "التبديل للعربية"}
                </button>
                {isFeatureEnabled("business_buyer_registration") && (
                  <Link
                    href="/business/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-lg bg-[var(--sg-red)] py-2 text-center text-xs font-bold text-white"
                  >
                    {isArabic ? "تسجيل أعمال" : "B2B Account"}
                  </Link>
                )}
              </div>

              {/* Expandable Categories Accordion with Small Images */}
              {megaCategories.length > 0 && (
                <div>
                  <div className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                    {isArabic ? "أقسام المتجر" : "Shop Categories"}
                  </div>
                  <div className="space-y-1">
                    {megaCategories.map((pillar) => {
                      const isPillarOpen = openMobilePillar === pillar.id;
                      return (
                        <div key={pillar.id} className="rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/40">
                          <div className="flex items-center justify-between px-3 py-2.5">
                            <Link
                              href={`/category/${pillar.slug}`}
                              onClick={() => setMobileMenuOpen(false)}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-xs font-extrabold text-[var(--sg-ink)]"
                            >
                              {(pillar.icon || pillar.banner) && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={pillar.icon || pillar.banner || ""}
                                  alt={pillar.name}
                                  className="h-7 w-7 shrink-0 rounded-lg border border-[var(--sg-border)] object-cover"
                                />
                              )}
                              <span className="truncate">{pillar.name}</span>
                            </Link>
                            {(pillar.children?.length || 0) > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMobilePillar(isPillarOpen ? null : pillar.id);
                                  setOpenMobileSub(null);
                                }}
                                className="rounded p-1 text-[var(--sg-muted)] hover:bg-white"
                              >
                                <ChevronDown className={`h-4 w-4 transition ${isPillarOpen ? "rotate-180 text-[var(--sg-red)]" : ""}`} />
                              </button>
                            )}
                          </div>

                          {isPillarOpen && pillar.children && (
                            <div className="border-t border-[var(--sg-border)] bg-white px-2.5 py-2 space-y-1">
                              {pillar.children.map((sub) => {
                                const isSubOpen = openMobileSub === sub.id;
                                return (
                                  <div key={sub.id}>
                                    <div className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-[var(--sg-surface)]">
                                      <Link
                                        href={`/category/${sub.slug}`}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="flex min-w-0 flex-1 items-center gap-2 text-xs font-bold text-[var(--sg-ink-2)]"
                                      >
                                        {(sub.icon || sub.banner) && (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={sub.icon || sub.banner || ""}
                                            alt={sub.name}
                                            className="h-6 w-6 shrink-0 rounded border border-[var(--sg-border)] object-cover"
                                          />
                                        )}
                                        <span className="truncate">{sub.name}</span>
                                      </Link>
                                      {(sub.children?.length || 0) > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => setOpenMobileSub(isSubOpen ? null : sub.id)}
                                          className="rounded p-1 text-[var(--sg-muted)]"
                                        >
                                          <DirChevron className={`h-3.5 w-3.5 transition ${isSubOpen ? "rotate-90 text-[var(--sg-red)]" : ""}`} />
                                        </button>
                                      )}
                                    </div>
                                    {isSubOpen && sub.children && (
                                      <div className="ms-7 mt-1 space-y-1 border-s border-[var(--sg-border)] ps-2.5 pb-1">
                                        {sub.children.map((child) => (
                                          <Link
                                            key={child.id}
                                            href={`/category/${child.slug}`}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="block py-1 text-[11px] font-semibold text-[var(--sg-muted)] hover:text-[var(--sg-red)]"
                                          >
                                            {child.name}
                                          </Link>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Store Links */}
              <nav className="border-t border-[var(--sg-border)] pt-3 space-y-1 text-sm font-semibold">
                {[
                  { href: "/search", label: isArabic ? "جميع المنتجات" : "Shop All Products", show: true },
                  { href: "/brands", label: isArabic ? "الماركات" : "Shop by Brand", show: true },
                  { href: "/quick-order", label: isArabic ? "طلب سريع SKU" : "Quick Order by SKU", show: isFeatureEnabled("bulk_ordering") },
                  { href: "/rfq", label: isArabic ? "طلب عرض سعر RFQ" : "Request Quote (RFQ)", show: isFeatureEnabled("rfq") },
                  { href: "/flash-deals", label: isArabic ? "العروض السريعة" : "Flash Deals", show: isFeatureEnabled("promotions") },
                  { href: "/sellers", label: isArabic ? "الموردون" : "Suppliers", show: isFeatureEnabled("seller_storefronts") },
                  { href: "/track-your-order", label: isArabic ? "تتبع الطلب" : "Track Order", show: true },
                  { href: "/compare", label: isArabic ? "المقارنة" : "Compare", show: true },
                  { href: "/blogs", label: isArabic ? "المدونة" : "Blog", show: true },
                  { href: "/contact", label: isArabic ? "تواصل معنا" : "Contact Us", show: true },
                ].filter((item) => item.show).map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block rounded-lg px-3 py-2 text-xs font-bold text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] hover:text-[var(--sg-red)]"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
