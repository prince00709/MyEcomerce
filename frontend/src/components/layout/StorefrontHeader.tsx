"use client";

import React, { useEffect, useRef, useState } from "react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import { AllCategoriesMegaDropdown } from "@/components/layout/AllCategoriesMegaDropdown";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr, localizePair } from "@/lib/i18n";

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

const DEFAULT_POPULAR_SEARCHES = [
  { get labelEn() { return tr("Headphones"); }, labelAr: "سماعات", query: "headphones" },
  { get labelEn() { return tr("Smart Watch"); }, labelAr: "ساعة ذكية", query: "smart watch" },
  { get labelEn() { return tr("Sneakers"); }, labelAr: "أحذية رياضية", query: "sneakers" },
  { get labelEn() { return tr("Coffee Maker"); }, labelAr: "صانعة قهوة", query: "coffee" },
  { get labelEn() { return tr("Skincare"); }, labelAr: "العناية بالبشرة", query: "skincare" },
  { get labelEn() { return tr("Laptop"); }, labelAr: "لابتوب", query: "laptop" },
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
  search_placeholder?: string;
  popular_searches?: string[];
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
  const { bootstrap, user, isArabic, t, switchCurrency, logout, isFeatureEnabled } = useApp();
  const cart = useCartStore((s) => s.cart);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const compareIds = useAppStore((s) => s.compareIds);
  const wishlistCount = useAppStore((s) => s.wishlistCount);
  const mobileMenuOpen = useAppStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);

  const [topbarVisible, setTopbarVisible] = useState(true);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [accountOpen, setAccountOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  // Smart Search state
  const [keyword, setKeyword] = useState("");
  const [suggestions, setSuggestions] = useState<SearchSuggestionPayload | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const currencyRef = useRef<HTMLDivElement>(null);

  // Mobile category accordion state
  const [openMobilePillar, setOpenMobilePillar] = useState<number | null>(null);
  const [openMobileSub, setOpenMobileSub] = useState<number | null>(null);

  const topBanners = bootstrap?.top_banners || [];
  const megaCategories = bootstrap?.mega_categories || [];
  const allMegaCategories = bootstrap?.all_mega_categories || megaCategories;
  const menuCfg = bootstrap?.website?.header_mega_menu_config;
  const showAllCategories = menuCfg?.show_all_categories !== false;
  const headerCustomLinks =
    menuCfg?.show_custom_links !== false
      ? (bootstrap?.website?.header_menu || []).filter((item) => item.enabled !== false && item.url !== "/garages")
      : [];
  const cartCount = cart?.total_quantity ?? bootstrap?.counts.cart ?? 0;
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  // Lightweight scroll state toggle (only triggers state transition when crossing 12px threshold)
  useEffect(() => {
    if (previewOverride?.preview_mode || typeof window === "undefined") return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const next = window.scrollY > 12;
        setIsScrolled((prev) => (prev === next ? prev : next));
        ticking = false;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [previewOverride?.preview_mode]);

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
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setShowSuggestions(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
      if (currencyRef.current && !currencyRef.current.contains(target)) {
        setCurrencyOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const productList = suggestions?.products || [];
  const categoryList = suggestions?.categories || [];
  const brandList = suggestions?.brands || [];
  const hasAnyResults = productList.length > 0 || categoryList.length > 0 || brandList.length > 0;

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

  const isAdminAccount = Boolean(user && ["admin", "staff"].includes(user.user_type));
  const dashboardHref =
    isAdminAccount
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
  const headerExtra = (headerCfg || {}) as {
    search_placeholder?: string;
    popular_searches?: string[];
  };

  const isCompact = headerLayout === "compact";
  const isDarkMega = headerLayout === "mega_bar";
  const isSplitSearch = headerLayout === "split_search";
  const isCenteredBrand = headerLayout === "centered_brand";
  const isGlassFloating = headerLayout === "glass_floating";
  const isNapaPro = headerLayout === "napa_pro";

  const customTopbarTextEn =
    previewOverride?.topbar_banner_text_en ??
    (headerCfg as Record<string, unknown> | undefined)?.topbar_banner_text_en as string | undefined ??
    "";
  const customTopbarTextAr =
    previewOverride?.topbar_banner_text_ar ??
    (headerCfg as Record<string, unknown> | undefined)?.topbar_banner_text_ar as string | undefined ??
    "";
  const hasCustomTopbarCopy = Boolean(customTopbarTextEn?.trim() || customTopbarTextAr?.trim());

  const showTopbar =
    topbarVisible &&
    (topBanners.length > 0 || hasCustomTopbarCopy) &&
    headerCfg?.topbar_banner_enabled !== false;
  const isSticky = previewOverride?.preview_mode ? false : headerCfg?.header_sticky !== false;
  const showLanguageSwitcher = headerCfg?.show_language_switcher !== false;
  const showCurrencySwitcher = headerCfg?.show_currency_switcher !== false;
  const showWishlistIcon = headerCfg?.show_wishlist_icon !== false;
  const showCompareIcon = headerCfg?.show_compare_icon !== false;

  const helplineNumber =
    headerCfg?.helpline_number || bootstrap?.site.contact_phone || "+880 1700-000000";
  const searchPlaceholder =
    headerExtra.search_placeholder ||
    tr("Search products, brands, SKU, or category (e.g. Headphones, Sneakers, Skincare)");
  const popularSearchChips =
    Array.isArray(headerExtra.popular_searches) && headerExtra.popular_searches.length > 0
      ? headerExtra.popular_searches.map((term) => ({
          labelEn: term,
          labelAr: term,
          query: term,
        }))
      : DEFAULT_POPULAR_SEARCHES;

  const customHeaderBg = headerCfg?.header_bg_color || "";
  const customHeaderText = headerCfg?.header_text_color || "";
  const customAccent = headerCfg?.header_accent_color || "";
  const customTopbarBg = headerCfg?.topbar_bg_color || "";
  const customTopbarText = headerCfg?.topbar_text_color || "";
  const hasCustomHeaderBg = Boolean(customHeaderBg && customHeaderBg.toUpperCase() !== "#FFFFFF");
  const hasCustomHeaderText = Boolean(customHeaderText && customHeaderText.toUpperCase() !== "#0F172A");

  // Layout 7: Royal Navy & Gold Commerce
  if (isNapaPro) {
    const napaBg = customHeaderBg && customHeaderBg.toUpperCase() !== "#FFFFFF" ? customHeaderBg : "#0B1B7A";
    const napaText = hasCustomHeaderText ? customHeaderText : "#FFFFFF";
    const napaAccent = customAccent && customAccent.toUpperCase() !== "#E31824" ? customAccent : "#F6BE13";
    const napaTopBg = customTopbarBg && customTopbarBg.toUpperCase() !== "#0F172A" ? customTopbarBg : "#081259";
    const napaTopText = customTopbarText && customTopbarText.toUpperCase() !== "#FFFFFF" ? customTopbarText : "#DBEAFE";
    return (
      <header
        data-header-layout="napa_pro"
        style={{
          ...(customAccent ? ({ "--sg-red": customAccent } as React.CSSProperties) : {}),
        }}
        className={`${isSticky ? "sticky top-0" : "relative"} z-40 w-full transition-shadow duration-200 ${
          isScrolled ? "shadow-xl" : "shadow-md"
        }`}
      >
        {/* 1. Deep Navy Utility / Announcement Bar (respects Header Settings topbar toggle & text) */}
        {headerCfg?.topbar_banner_enabled !== false && topbarVisible && (
          <div style={{ backgroundColor: napaTopBg, color: napaTopText }} className="border-b border-white/10 text-[11px] font-semibold">
            <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 py-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                {hasCustomTopbarCopy ? (
                  <span className="truncate">
                    {localizePair(
                      customTopbarTextEn || customTopbarTextAr,
                      customTopbarTextAr || customTopbarTextEn,
                      (headerCfg as Record<string, unknown> | undefined)?.topbar_banner_text_bd
                    )}
                  </span>
                ) : (
                  <>
                    <span>{t("Express Nationwide Delivery", "شحن سريع لكافة المناطق")}</span>
                    <span className="hidden sm:inline opacity-40">·</span>
                    <span className="hidden sm:inline">{t("100% Authentic Marketplace", "منتجات أصلية 100%")}</span>
                  </>
                )}
                <span className="hidden md:inline opacity-40">·</span>
                <span className="hidden md:inline" dir="ltr">{helplineNumber}</span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {showCurrencySwitcher && (bootstrap?.currencies?.length || 0) > 0 && (
                  <div className="relative" ref={currencyRef}>
                    <button
                      type="button"
                      onClick={() => setCurrencyOpen((v) => !v)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold hover:bg-white/10 cursor-pointer"
                    >
                      <span>{bootstrap?.currency?.code || "BDT"}</span>
                      <ChevronDown className="h-3 w-3" />
                    </button>
                    {currencyOpen && (
                      <div className="absolute end-0 top-full z-50 mt-1.5 w-36 rounded-xl border border-slate-200 bg-white p-1 text-slate-800 shadow-lg">
                        {(bootstrap?.currencies || []).map((c) => (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => {
                              switchCurrency(c.code);
                              setCurrencyOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-bold hover:bg-slate-100 cursor-pointer"
                          >
                            <span>{c.code}</span>
                            <span className="text-slate-400">{c.symbol}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {showLanguageSwitcher && <LanguageSwitcher variant="dark" />}
              </div>
            </div>
          </div>
        )}

        {/* 2. Royal Navy Main Bar */}
        <div style={{ backgroundColor: napaBg, color: napaText }}>
          <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 py-3 md:gap-6">
            <Link href="/" className="shrink-0 transition-transform duration-150 active:scale-[0.98]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={headerCfg?.header_logo || bootstrap?.site.logo_white || "/images/ecomercenext-logo-white.png"}
                alt={bootstrap?.site.name || "ecomerceNext"}
                style={{ height: 36, maxWidth: 165 }}
                className="object-contain"
              />
            </Link>

            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-1 items-center overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-white/15 focus-within:ring-2 focus-within:ring-[#F6BE13]"
              style={{ maxWidth: 640 }}
            >
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-10 flex-1 bg-transparent px-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                style={{ backgroundColor: napaAccent, color: "#081259" }}
                className="flex h-10 items-center justify-center px-4 transition duration-150 hover:brightness-105 active:scale-[0.97] cursor-pointer"
                aria-label={tr("Search")}
              >
                <Search className="h-4 w-4 stroke-[2.5]" />
              </button>
            </form>

            <div className="flex shrink-0 items-center gap-1.5 text-xs font-bold">
              {showCompareIcon && (
                <Link
                  href="/compare"
                  title={tr("Compare")}
                  className="relative hidden h-9 w-9 items-center justify-center rounded-lg text-white transition hover:bg-white/10 sm:inline-flex"
                >
                  <RefreshCw className="h-4 w-4" style={{ color: napaAccent }} />
                  {compareIds.length > 0 && (
                    <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-black text-slate-950">
                      {compareIds.length}
                    </span>
                  )}
                </Link>
              )}
              {showWishlistIcon && !isAdminAccount && (
                <Link
                  href="/customer/wishlist"
                  title={tr("Wishlist")}
                  className="relative hidden h-9 w-9 items-center justify-center rounded-lg text-white transition hover:bg-white/10 sm:inline-flex"
                >
                  <Heart className="h-4 w-4" style={{ color: napaAccent }} />
                  {wishlistCount > 0 && (
                    <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-black text-slate-950">
                      {wishlistCount}
                    </span>
                  )}
                </Link>
              )}
              <Link
                href={user ? dashboardHref : "/login"}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition hover:bg-white/10 active:scale-[0.97]"
                style={{ color: napaText }}
              >
                <User className="h-4 w-4" style={{ color: napaAccent }} />
                <span>{user ? user.name.split(" ")[0] : t("Account", "حسابي")}</span>
              </Link>
              {!isAdminAccount && (
              <button
                type="button"
                data-cart-target="true"
                onClick={openDrawer}
                className="relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition hover:bg-white/10 active:scale-[0.97] cursor-pointer"
                style={{ color: napaText }}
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
              </button>
              )}
            </div>
          </div>
        </div>

        {/* 3. Signature Royal Gold Department Bar (respects All Categories toggle, visible L1 & custom links) */}
        {(showAllCategories || megaCategories.length > 0 || headerCustomLinks.length > 0) && (
          <div style={{ backgroundColor: napaAccent, color: "#081259" }} className="border-t border-black/10">
            <div className="mx-auto flex max-w-[1320px] items-center gap-4 px-4 py-1.5 text-xs font-black uppercase tracking-wide">
              {showAllCategories && allMegaCategories.length > 0 && (
                <div className="shrink-0">
                  <AllCategoriesMegaDropdown
                    categories={allMegaCategories}
                    buttonBgColor="#081259"
                    buttonTextColor="#FFFFFF"
                    compact
                  />
                </div>
              )}
              <div className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto no-scrollbar">
                {megaCategories.slice(0, 7).map((cat) => (
                  <Link key={cat.id} href={`/category/${cat.slug}`} className="shrink-0 hover:underline">
                    {cat.name}
                  </Link>
                ))}
                {headerCustomLinks.map((link) => (
                  <Link
                    key={link.id}
                    href={link.url || "/"}
                    target={link.new_tab ? "_blank" : undefined}
                    rel={link.new_tab ? "noopener noreferrer" : undefined}
                    className="shrink-0 hover:underline"
                  >
                    {localizePair(
                      link.label_en,
                      isArabic && link.label_ar ? link.label_ar : undefined,
                      (link as unknown as Record<string, unknown> | null | undefined)?.["label_bd"]
                    )}
                  </Link>
                ))}
              </div>
              <Link
                href="/flash-deals"
                style={{ backgroundColor: "#0B1B7A", color: "#FFFFFF" }}
                className="ms-auto shrink-0 rounded-md px-2.5 py-1 text-[11px] font-black transition hover:brightness-110 active:scale-[0.97]"
              >
                {t("HOT DEALS", "أقوى العروض")}
              </Link>
            </div>
          </div>
        )}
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
          className={`border-b text-xs print:hidden ${
            isDarkMega ? "border-red-700/40" : "border-white/10"
          }`}
        >
          <div className="sg-container flex h-[38px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 rounded bg-[var(--sg-red)] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                {topBanners[bannerIndex]?.badge || tr("EXPRESS")}
              </span>
              <div className="truncate font-medium opacity-95">
                {hasCustomTopbarCopy ? (
                  <span>
                    {localizePair(
                      customTopbarTextEn || customTopbarTextAr,
                      customTopbarTextAr || customTopbarTextEn,
                      (previewOverride as unknown as Record<string, unknown> | undefined)?.["topbar_banner_text_bd"] ??
                        (headerCfg as Record<string, unknown> | undefined)?.["topbar_banner_text_bd"]
                    )}
                  </span>
                ) : topBanners[bannerIndex]?.link ? (
                  <Link href={topBanners[bannerIndex].link!} className="underline-offset-4 hover:underline">
                    {topBanners[bannerIndex]?.content}
                  </Link>
                ) : (
                  <span>{topBanners[bannerIndex]?.content}</span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-4 opacity-90">
              <a
                href={`tel:${helplineNumber.replace(/\s+/g, "")}`}
                className="hidden items-center gap-1.5 transition hover:opacity-100 md:inline-flex"
                dir="ltr"
              >
                <Phone className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                <span>{helplineNumber}</span>
              </a>
              <Link href="/track-your-order" className="hidden items-center gap-1.5 transition hover:opacity-100 sm:inline-flex">
                <Truck className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                <span>{t("Track Order", "تتبع الطلب")}</span>
              </Link>
              {isFeatureEnabled("business_buyer_registration") && (
                <Link href="/business/register" className="hidden font-bold text-[var(--sg-red)] transition hover:opacity-100 md:inline">
                  {t("Wholesale B2B", "حساب أعمال B2B")}
                </Link>
              )}
              <button
                type="button"
                onClick={() => setTopbarVisible(false)}
                aria-label={tr("Close announcement")}
                className="rounded p-1 opacity-75 transition hover:bg-white/10 hover:opacity-100 cursor-pointer"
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
                      "linear-gradient(90deg, rgba(248,250,252,0.85) 0%, rgba(255,255,255,0.92) 50%, rgba(238,242,255,0.85) 100%)",
                  }
              : hasCustomHeaderBg
                ? { backgroundColor: customHeaderBg }
                : {}),
          ...(customHeaderText
            ? ({
                color: customHeaderText,
                "--sg-ink": customHeaderText,
                "--sg-ink-2": customHeaderText,
              } as React.CSSProperties)
            : {}),
          ...(customAccent
            ? ({
                "--sg-red": customAccent,
                "--sg-red-dark": customAccent,
              } as React.CSSProperties)
            : {}),
        }}
        className={`${isSticky ? "sticky top-0" : "relative"} z-40 transition-[background-color,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          isDarkMega
            ? `border-b border-white/10 bg-[#111111] text-white ${isScrolled ? "shadow-xl shadow-black/25" : ""}`
            : isGlassFloating
              ? `border-b border-slate-200/70 py-2.5 text-[var(--sg-ink)] backdrop-blur-md ${isScrolled ? "shadow-md" : ""}`
              : `border-b border-[var(--sg-border)] bg-white/95 backdrop-blur-md text-[var(--sg-ink)] ${isScrolled ? "shadow-[0_6px_24px_-12px_rgba(15,23,42,0.16)]" : ""}`
        }`}
      >
        <div className="sg-container">
          <div
            style={
              isGlassFloating && hasCustomHeaderBg
                ? { backgroundColor: customHeaderBg, borderColor: "rgba(255,255,255,0.18)" }
                : undefined
            }
            className={`flex items-center justify-between gap-3 md:gap-5 ${
              isCompact
                ? "h-[68px]"
                : isGlassFloating
                  ? "h-[66px] rounded-2xl border border-white/70 bg-white/85 px-4 shadow-[0_8px_30px_-10px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/70 backdrop-blur-xl"
                  : isCenteredBrand
                    ? "h-[78px]"
                    : "h-[74px]"
            }`}
          >
            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={tr("Open menu")}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition active:scale-[0.95] lg:hidden cursor-pointer ${
                isDarkMega
                  ? "border-white/20 text-white hover:bg-white/10"
                  : "border-[var(--sg-border)] text-[var(--sg-ink)] hover:bg-[var(--sg-surface)]"
              }`}
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Brand Logo */}
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2 transition-transform duration-150 active:scale-[0.98] sm:shrink-0"
              aria-label={bootstrap?.site.name || "ecomerceNext"}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  previewOverride?.header_logo
                    ? previewOverride.header_logo
                    : isDarkMega
                      ? bootstrap?.website?.footer?.footer_logo ||
                        bootstrap?.site.logo_white ||
                        "/images/ecomercenext-logo-white.png"
                      : bootstrap?.website?.header?.header_logo ||
                        bootstrap?.site.logo ||
                        "/images/ecomercenext-logo.png"
                }
                alt={bootstrap?.site.name || "ecomerceNext"}
                onError={(e) => {
                  const fallback = isDarkMega
                    ? bootstrap?.site.logo_white || "/images/ecomercenext-logo-white.png"
                    : bootstrap?.site.logo || "/images/ecomercenext-logo.png";
                  if (e.currentTarget.src !== fallback) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className={
                  isCompact
                    ? "h-11 w-auto max-w-[180px] object-contain max-sm:min-w-0 max-sm:max-w-full sm:h-12 sm:max-w-[200px]"
                    : "h-14 w-auto max-w-[225px] object-contain max-sm:min-w-0 max-sm:max-w-full sm:h-15 sm:max-w-[265px]"
                }
              />
            </Link>

            {/* Compact & Glass Floating Mode Inline Nav Links */}
            {(isCompact || isGlassFloating) && (
              <nav className="hidden items-center gap-4 lg:flex">
                <Link href="/categories" className="text-xs font-extrabold text-slate-700 transition hover:text-[var(--sg-red)]">
                  {tr("Categories")}
                </Link>
                <Link href="/brands" className="text-xs font-extrabold text-slate-700 transition hover:text-[var(--sg-red)]">
                  {tr("Brands")}
                </Link>
                <Link href="/flash-deals" className="text-xs font-extrabold text-slate-700 transition hover:text-[var(--sg-red)]">
                  {tr("Deals")}
                </Link>
                {isFeatureEnabled("wholesale") && (
                  <Link href="/wholesale" className="text-xs font-extrabold text-slate-700 transition hover:text-[var(--sg-red)]">
                    {tr("Wholesale")}
                  </Link>
                )}
                {isFeatureEnabled("products.groups") && (
                  <Link href="/bundles" className="text-xs font-extrabold text-slate-700 transition hover:text-[var(--sg-red)]">
                    {tr("Bundles")}
                  </Link>
                )}
                {isFeatureEnabled("rfq") && (
                  <Link
                    href="/rfq"
                    className={
                      isGlassFloating
                        ? "rounded-full bg-rose-50 px-3 py-1 text-xs font-extrabold text-[var(--sg-red)] transition hover:bg-rose-100"
                        : "text-xs font-extrabold text-[var(--sg-red)] hover:underline"
                    }
                  >
                    {tr("Bulk RFQ")}
                  </Link>
                )}
              </nav>
            )}

            {/* Centered Brand Mode: Left Quick Nav Pill */}
            {isCenteredBrand && (
              <div className="order-first hidden items-center gap-3 lg:flex">
                <Link
                  href="/categories"
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-800 transition hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
                >
                  {tr("Shop")}
                </Link>
                <Link href="/brands" className="text-xs font-bold text-slate-600 transition hover:text-[var(--sg-red)]">
                  {tr("Brands")}
                </Link>
                <Link href="/flash-deals" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                  {tr("Deals")}
                </Link>
                {isFeatureEnabled("wholesale") && (
                  <Link href="/wholesale" className="text-xs font-bold text-slate-600 transition hover:text-[var(--sg-red)]">
                    {tr("Wholesale")}
                  </Link>
                )}
                {isFeatureEnabled("products.groups") && (
                  <Link href="/bundles" className="text-xs font-bold text-slate-600 transition hover:text-[var(--sg-red)]">
                    {tr("Bundles")}
                  </Link>
                )}
              </div>
            )}

            {/* Smart Live Search */}
            <div ref={searchRef} className="relative hidden max-w-2xl flex-1 md:block">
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
                    placeholder={searchPlaceholder}
                    className={`h-11 w-full border border-e-0 border-[var(--sg-border)] bg-[var(--sg-surface)] ps-4 pe-10 text-sm text-[var(--sg-ink)] placeholder:text-[var(--sg-subtle)] transition-colors focus:border-[var(--sg-red)] focus:bg-white focus:outline-none ${
                      isGlassFloating ? "rounded-s-full" : "rounded-s-xl"
                    }`}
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
                      aria-label={tr("Clear search")}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--sg-muted)] transition hover:bg-black/5 hover:text-[var(--sg-black)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                <button
                  type="submit"
                  className={`inline-flex h-11 items-center gap-2 bg-[var(--sg-red)] px-5 text-sm font-bold text-white transition duration-150 hover:bg-[var(--sg-red-dark)] active:scale-[0.98] cursor-pointer ${
                    isGlassFloating ? "rounded-e-full" : "rounded-e-xl"
                  }`}
                >
                  <Search className="h-4 w-4" />
                  <span className="hidden xl:inline">{t("Search", "بحث")}</span>
                </button>
              </form>

              {/* Rich Live Search Dropdown */}
              {showSuggestions && (
                <div
                  className="absolute inset-x-0 top-[calc(100%+6px)] z-50 origin-top overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xl"
                  style={{ animation: "sgPopoverIn 180ms cubic-bezier(0.23, 1, 0.32, 1) both" }}
                >
                  {keyword.trim().length < 2 ? (
                    <div className="p-4">
                      <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                        {tr("Popular Marketplace Searches")}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {popularSearchChips.map((item) => (
                          <button
                            key={item.query}
                            type="button"
                            onClick={() => {
                              setKeyword(item.query);
                              setShowSuggestions(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sg-border)] bg-[var(--sg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--sg-ink)] transition hover:border-[var(--sg-red)] hover:bg-red-50 hover:text-[var(--sg-red)] active:scale-[0.97] cursor-pointer"
                          >
                            <Search className="h-3 w-3 text-[var(--sg-red)]" />
                            <span>
                              {localizePair(
                                item.labelEn,
                                item.labelAr,
                                (item as unknown as Record<string, unknown>)["labelBd"]
                              )}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : searchLoading && !suggestions ? (
                    <div className="flex items-center justify-center gap-2 p-6 text-xs font-semibold text-[var(--sg-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--sg-red)]" />
                      <span>{tr("Searching catalog...")}</span>
                    </div>
                  ) : !hasAnyResults ? (
                    <div className="p-6 text-center">
                      <p className="text-sm font-bold text-[var(--sg-ink)]">
                        {tr('No instant matches for "{keyword}"', { keyword })}
                      </p>
                      <p className="mt-1 text-xs text-[var(--sg-muted)]">
                        {tr("Press Enter for full catalog search or try another product or brand keyword.")}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid max-h-[68vh] grid-cols-12 overflow-y-auto">
                        <div className="col-span-12 border-b border-[var(--sg-border)] p-3 md:col-span-8 md:border-b-0 md:border-e">
                          <div className="mb-2 flex items-center justify-between px-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                              {tr("Matching Products")}
                            </span>
                            {typeof suggestions?.total_products === "number" && suggestions.total_products > 0 && (
                              <span className="rounded-full bg-[var(--sg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--sg-ink-2)]">
                                {suggestions.total_products} {tr("found")}
                              </span>
                            )}
                          </div>

                          {productList.length === 0 ? (
                            <p className="px-2 py-4 text-xs text-[var(--sg-muted)]">
                              {tr("Explore matching categories and brands on the side.")}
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
                                        {p.sku && (
                                          <span className="rounded bg-[var(--sg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sg-ink)]">
                                            <HighlightMatch text={p.sku} query={keyword} />
                                          </span>
                                        )}
                                        {p.show_stock !== false && p.stock_status !== "hidden" && p.in_stock && (
                                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600">
                                            <CheckCircle2 className="h-3 w-3" />
                                            {tr("In Stock")}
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
                                          {tr("Ask for Price")}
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

                        <div className="col-span-12 space-y-4 bg-[var(--sg-surface)]/70 p-3 md:col-span-4">
                          {categoryList.length > 0 && (
                            <div>
                              <div className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                                <Layers className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                                <span>{tr("Categories")}</span>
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
                                <span>{tr("Brands")}</span>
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

                      <div className="flex items-center justify-between border-t border-[var(--sg-border)] bg-[var(--sg-surface)] px-4 py-2.5">
                        <span className="text-[11px] text-[var(--sg-muted)]">
                          {tr("Use ↑↓ arrows to navigate, Enter to open")}
                        </span>
                        <button
                          type="button"
                          onClick={handleSearchSubmit}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--sg-red)] hover:underline cursor-pointer"
                        >
                          <span>
                            {tr("View all {productList} results", {
                              productList: suggestions?.total_products ?? productList.length,
                            })}
                          </span>
                          <ArrowRight className={`h-3.5 w-3.5 ${isArabic ? "rotate-180" : ""}`} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Split Search Mode: Dedicated Support Helpline Badge */}
            {isSplitSearch && (
              <a
                href={`tel:${helplineNumber.replace(/\s+/g, "")}`}
                className="hidden shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-emerald-900 transition hover:bg-emerald-100/90 lg:inline-flex"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Phone className="h-3.5 w-3.5" />
                </span>
                <span className="leading-tight">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-emerald-700">
                    {tr("Customer Support")}
                  </span>
                  <span className="block text-xs font-black" dir="ltr">
                    {helplineNumber}
                  </span>
                </span>
              </a>
            )}

            {/* Right Utility Icons */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {showLanguageSwitcher && <LanguageSwitcher className="max-sm:hidden" />}

              {/* Currency Switch Pill (custom single-line popover matching LanguageSwitcher) */}
              {showCurrencySwitcher &&
                bootstrap?.currencies &&
                bootstrap.currencies.length > 0 &&
                (() => {
                  const activeCode = bootstrap.currency?.code || "BDT";
                  const activeCurr =
                    bootstrap.currencies.find((c) => c.code === activeCode) || bootstrap.currencies[0];
                  const orderedCurrencies = [
                    ...bootstrap.currencies.filter((c) => c.code === activeCode),
                    ...bootstrap.currencies.filter((c) => c.code !== activeCode),
                  ].slice(0, 8);
                  return (
                    <div ref={currencyRef} className="relative hidden shrink-0 xl:block">
                      <button
                        type="button"
                        aria-label={tr("Currency")}
                        aria-expanded={currencyOpen}
                        onClick={() => setCurrencyOpen((o) => !o)}
                        className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer ${
                          isDarkMega
                            ? "border-white/20 bg-white/10 text-white hover:border-white/40"
                            : "border-[var(--sg-border)] bg-[var(--sg-surface)] text-[var(--sg-ink)] hover:border-slate-400"
                        }`}
                      >
                        <span className="whitespace-nowrap">
                          {activeCurr?.code || activeCode} ({activeCurr?.symbol || ""})
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
                            currencyOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {currencyOpen && (
                        <div
                          className="absolute end-0 top-[calc(100%+6px)] z-50 min-w-[140px] origin-top-right rounded-xl border border-[var(--sg-border)] bg-white p-1.5 text-[var(--sg-ink)] shadow-xl"
                          style={{ animation: "sgPopoverIn 150ms cubic-bezier(0.23, 1, 0.32, 1) both" }}
                        >
                          {orderedCurrencies.map((c) => {
                            const selected = c.code === activeCode;
                            return (
                              <button
                                key={c.code}
                                type="button"
                                onClick={() => {
                                  setCurrencyOpen(false);
                                  if (!selected) void switchCurrency(c.code);
                                }}
                                className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                                  selected
                                    ? "bg-slate-950 text-white"
                                    : "text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                <span>{c.code}</span>
                                <span className="opacity-75">{c.symbol}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {showCompareIcon && (
                <Link
                  href="/compare"
                  title={t("Compare", "مقارنة")}
                  className={`relative hidden h-9 w-9 items-center justify-center rounded-full transition active:scale-[0.95] sm:inline-flex ${
                    isDarkMega ? "text-white hover:bg-white/10" : "text-[var(--sg-ink)] hover:bg-[var(--sg-surface)]"
                  }`}
                >
                  <RefreshCw className="h-4 w-4" />
                  {compareIds.length > 0 && (
                    <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#111111] px-1 text-[10px] font-extrabold text-white">
                      {compareIds.length}
                    </span>
                  )}
                </Link>
              )}

              {showWishlistIcon && !isAdminAccount && (
                <Link
                  href={user ? "/customer/wishlist" : "/login"}
                  title={t("Wishlist", "المفضلة")}
                  className={`relative hidden h-9 w-9 items-center justify-center rounded-full transition active:scale-[0.95] sm:inline-flex ${
                    isDarkMega ? "text-white hover:bg-white/10" : "text-[var(--sg-ink)] hover:bg-[var(--sg-surface)]"
                  }`}
                >
                  <Heart className="h-4 w-4" />
                  {wishlistCount > 0 && (
                    <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sg-red)] px-1 text-[10px] font-extrabold text-white">
                      {wishlistCount}
                    </span>
                  )}
                </Link>
              )}

              {/* Account Dropdown */}
              <div ref={accountRef} className="relative">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setAccountOpen((o) => !o)}
                      className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-bold transition active:scale-[0.97] cursor-pointer ${
                        isDarkMega
                          ? "border-white/20 text-white hover:border-white/40"
                          : "border-[var(--sg-border)] text-[var(--sg-ink)] hover:border-[#111111]"
                      }`}
                    >
                      <User className="h-4 w-4 text-[var(--sg-red)]" />
                      <span className="hidden max-w-[96px] truncate lg:inline">{user.name}</span>
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${accountOpen ? "rotate-180" : ""}`} />
                    </button>
                    {accountOpen && (
                      <div
                        className="absolute end-0 top-[calc(100%+6px)] z-50 w-56 origin-top-right rounded-xl border border-[var(--sg-border)] bg-white p-2 text-[var(--sg-ink)] shadow-xl"
                        style={{ animation: "sgPopoverIn 160ms cubic-bezier(0.23, 1, 0.32, 1) both" }}
                      >
                        <div className="mb-1 border-b border-[var(--sg-border)] px-3 py-2">
                          <div className="truncate text-sm font-bold text-[var(--sg-ink)]">{user.name}</div>
                          <div className="truncate text-xs text-[var(--sg-muted)]">{user.email}</div>
                          <span className="mt-1 inline-block rounded bg-[var(--sg-surface)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--sg-ink-2)]">
                            {tr(user.user_type.charAt(0).toUpperCase() + user.user_type.slice(1))}
                          </span>
                        </div>
                        <Link
                          href={dashboardHref}
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
                        >
                          <LayoutDashboard className="h-4 w-4 text-[var(--sg-red)]" />
                          {t("Dashboard", "لوحة التحكم")}
                        </Link>
                        {user.user_type === "seller" && (
                          <Link
                            href="/customer/dashboard"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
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
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 cursor-pointer"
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
                    className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-bold transition active:scale-[0.97] ${
                      isDarkMega
                        ? "border-white/20 text-white hover:border-white/40"
                        : "border-[var(--sg-border)] text-[var(--sg-ink)] hover:border-[#111111]"
                    }`}
                  >
                    <User className="h-4 w-4 text-[var(--sg-red)]" />
                    <span className="hidden sm:inline">{t("Sign In", "دخول")}</span>
                  </Link>
                )}
              </div>

              {/* Cart Button (hidden for Admin/Staff accounts; show Admin Panel shortcut instead) */}
              {isAdminAccount ? (
                <Link
                  href="/admin/dashboard"
                  className="relative inline-flex h-10 items-center gap-2 rounded-lg bg-[#111111] px-3.5 text-xs font-bold text-white transition duration-150 hover:bg-[#262930] active:scale-[0.97]"
                >
                  <LayoutDashboard className="h-4 w-4 text-[var(--sg-red)]" />
                  <span className="hidden sm:inline">{tr("Admin Panel")}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  data-cart-target="true"
                  onClick={openDrawer}
                  className="relative inline-flex h-10 items-center gap-2 rounded-lg bg-[#111111] px-3.5 text-xs font-bold text-white transition duration-150 hover:bg-[#262930] active:scale-[0.97] cursor-pointer"
                  aria-label={tr("Open Cart")}
                >
                  <ShoppingCart className="h-4 w-4 text-[var(--sg-red)]" />
                  <span className="hidden sm:inline">{t("Cart", "السلة")}</span>
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sg-red)] px-1.5 text-[10px] font-extrabold text-white">
                    {cartCount}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 3. Full-Width Mega Menu Bar (maintained across all header layouts with compact variant for compact/glass_floating) */}
        <div className={isDarkMega ? "border-t border-white/10 bg-[#1A1D24]" : ""}>
          <MegaMenuBar
            categories={megaCategories}
            allCategories={allMegaCategories}
            brands={bootstrap?.brands || []}
            accentColor={customAccent || undefined}
            bgColor={hasCustomHeaderBg ? customHeaderBg : undefined}
            textColor={customHeaderText || undefined}
            darkMode={isDarkMega}
            compact={isCompact || isGlassFloating}
          />
        </div>

        {/* Mobile Search Bar */}
        <div className="flex items-center gap-2 border-t border-[var(--sg-border)] px-4 py-2 md:hidden">
          <form onSubmit={handleSearchSubmit} className="flex min-w-0 flex-1 items-center">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={tr("Search products, brands, or SKU...")}
              className="h-10 min-w-0 flex-1 rounded-s-lg border border-e-0 border-[var(--sg-border)] bg-[var(--sg-surface)] px-3 text-sm text-[var(--sg-ink)] focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              aria-label={tr("Search")}
              className="flex h-10 w-11 items-center justify-center rounded-e-lg bg-[var(--sg-red)] text-white active:scale-[0.97]"
            >
              <Search className="h-4 w-4" />
            </button>
          </form>
          {showLanguageSwitcher && <LanguageSwitcher className="!h-10 sm:hidden" />}
        </div>

        {/* Tablet & Mobile Compact Sub-Header Strip (Dynamic Modern Categories) */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto border-t border-[var(--sg-border)] bg-white px-4 py-2 no-scrollbar lg:hidden">
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/search"
              className="whitespace-nowrap rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-extrabold text-white active:scale-[0.97]"
            >
              {tr("Shop All")}
            </Link>
            <Link
              href="/brands"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--sg-border)] bg-[var(--sg-surface)] px-3 py-1.5 text-xs font-extrabold text-[var(--sg-ink)] transition hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
            >
              <Award className="h-3.5 w-3.5 text-[var(--sg-red)]" />
              <span>{t("Shop by Brand", "تسوق بالماركة")}</span>
            </Link>
            {megaCategories.slice(0, 4).map((cat) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink-2)] hover:bg-[var(--sg-surface)]"
              >
                {cat.name}
              </Link>
            ))}
            {isFeatureEnabled("flash_deals") && (
              <Link
                href="/flash-deals"
                className="whitespace-nowrap rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-extrabold text-[var(--sg-red)]"
              >
                {tr("Flash Deals")}
              </Link>
            )}
            {isFeatureEnabled("wholesale") && (
              <Link
                href="/wholesale"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink)]"
              >
                {tr("Wholesale")}
              </Link>
            )}
            {isFeatureEnabled("products.groups") && (
              <Link
                href="/bundles"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink)]"
              >
                {tr("Bundles")}
              </Link>
            )}
            {isFeatureEnabled("bulk_ordering") && isFeatureEnabled("quick_order") && (
              <Link
                href="/quick-order"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink)]"
              >
                {tr("Quick Order")}
              </Link>
            )}
            {isFeatureEnabled("rfq") && isFeatureEnabled("b2b_rfq") && (
              <Link
                href="/rfq"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--sg-ink)]"
              >
                {tr("RFQ")}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer with Multi-Level Category Accordion */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col bg-white shadow-2xl"
            style={{ animation: "sgDrawerIn 240ms cubic-bezier(0.32, 0.72, 0, 1) both" }}
          >
            <div className="flex items-center justify-between border-b border-[var(--sg-border)] bg-[#111111] px-4 py-4 text-white">
              <span className="text-base font-extrabold">{bootstrap?.site.name || "ecomerceNext"}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              <div className="flex gap-2">
                {showLanguageSwitcher && <LanguageSwitcher className="flex-1" />}
                {isFeatureEnabled("business_buyer_registration") && (
                  <Link
                    href="/business/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-lg bg-[var(--sg-red)] py-2 text-center text-xs font-bold text-white"
                  >
                    {tr("Wholesale B2B")}
                  </Link>
                )}
              </div>

              {megaCategories.length > 0 && (
                <div>
                  <div className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                    {tr("Shop Categories")}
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
                                className="rounded p-1 text-[var(--sg-muted)] hover:bg-white cursor-pointer"
                              >
                                <ChevronDown className={`h-4 w-4 transition ${isPillarOpen ? "rotate-180 text-[var(--sg-red)]" : ""}`} />
                              </button>
                            )}
                          </div>

                          {isPillarOpen && pillar.children && (
                            <div className="space-y-1 border-t border-[var(--sg-border)] bg-white px-2.5 py-2">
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
                                          className="rounded p-1 text-[var(--sg-muted)] cursor-pointer"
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

              <nav className="space-y-1 border-t border-[var(--sg-border)] pt-3 text-sm font-semibold">
                {[
                  { href: "/search", label: tr("Shop All Products"), show: true },
                  { href: "/brands", label: tr("Shop by Brand"), show: isFeatureEnabled("catalog.brands") },
                  { href: "/wholesale", label: tr("Wholesale Products"), show: isFeatureEnabled("wholesale") },
                  { href: "/bundles", label: tr("Bundle Deals"), show: isFeatureEnabled("products.groups") },
                  { href: "/quick-order", label: tr("Quick Order by SKU"), show: isFeatureEnabled("bulk_ordering") && isFeatureEnabled("quick_order") },
                  { href: "/rfq", label: tr("Request Quote (RFQ)"), show: isFeatureEnabled("rfq") && isFeatureEnabled("b2b_rfq") },
                  { href: "/flash-deals", label: tr("Flash Deals"), show: isFeatureEnabled("promotions") && isFeatureEnabled("flash_deals") },
                  { href: "/sellers", label: tr("Verified Sellers"), show: isFeatureEnabled("seller_storefronts") && isFeatureEnabled("sellers") },
                  { href: "/track-your-order", label: tr("Track Order"), show: true },
                  { href: "/compare", label: tr("Compare"), show: isFeatureEnabled("catalog.compare") },
                  { href: "/blogs", label: tr("Journal & Guides"), show: isFeatureEnabled("blog") },
                  { href: "/contact-us", label: tr("Contact Us"), show: true },
                ]
                  .filter((item) => item.show)
                  .map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)] hover:text-[var(--sg-red)]"
                    >
                      {item.label}
                    </Link>
                  ))}
              </nav>
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes sgPopoverIn {
          from {
            opacity: 0;
            transform: translateY(-4px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes sgDrawerIn {
          from {
            transform: translateX(-100%);
          }
          to {
            transform: translateX(0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes sgPopoverIn {
            from { opacity: 1; transform: none; }
            to { opacity: 1; transform: none; }
          }
          @keyframes sgDrawerIn {
            from { transform: none; }
            to { transform: none; }
          }
        }
      `}</style>
    </>
  );
}
