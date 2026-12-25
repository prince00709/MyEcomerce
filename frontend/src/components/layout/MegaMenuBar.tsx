"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  BatteryCharging,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cog,
  Droplets,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Wind,
  Wrench,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { AiContextualTrigger } from "@/components/ai/AiContextualTrigger";
import { useAppStore } from "@/stores/useAppStore";
import type { BrandItem, CategoryItem } from "@/types";

function getPillarIcon(slug: string) {
  switch (slug) {
    case "car-parts":
      return <Cog className="h-4 w-4 shrink-0" />;
    case "engine-oils":
      return <Droplets className="h-4 w-4 shrink-0" />;
    case "batteries":
      return <BatteryCharging className="h-4 w-4 shrink-0" />;
    case "wipers":
      return <Wind className="h-4 w-4 shrink-0" />;
    case "maintenance-accessories":
      return <Sparkles className="h-4 w-4 shrink-0" />;
    case "tools-accessories":
      return <Wrench className="h-4 w-4 shrink-0" />;
    default:
      return <Cog className="h-4 w-4 shrink-0" />;
  }
}

export function MegaMenuBar({
  categories,
  brands = [],
}: {
  categories: CategoryItem[];
  brands?: BrandItem[];
}) {
  const { bootstrap, isArabic, t, isFeatureEnabled } = useApp();
  const selectedVehicle = useAppStore((s) => s.selectedVehicle);

  const menuCfg = bootstrap?.website?.header_mega_menu_config;
  const customLinks =
    menuCfg?.show_custom_links !== false
      ? (bootstrap?.website?.header_menu || []).filter((item) => item.enabled !== false)
      : [];
  const showShopByBrand = menuCfg?.show_shop_by_brand !== false;
  const showQuickOrder = menuCfg?.show_quick_order !== false && isFeatureEnabled("bulk_ordering");
  const showRfq = menuCfg?.show_rfq !== false && isFeatureEnabled("rfq");
  const showSelectVehicle = menuCfg?.show_select_vehicle !== false;
  const megaDisabledIds = new Set(menuCfg?.mega_menu_disabled_category_ids || []);

  const [activePillarIndex, setActivePillarIndex] = useState<number | null>(null);
  const [brandsOpen, setBrandsOpen] = useState(false);
  const [activeSubIndex, setActiveSubIndex] = useState<number>(0);
  const barRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateScrollButtons = () => {
    const el = navRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollButtons();
    const el = navRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        e.preventDefault();
        e.stopPropagation();
        el.scrollLeft += e.deltaY;
      }
    };

    el.addEventListener("scroll", updateScrollButtons, { passive: true });
    el.addEventListener("wheel", handleNativeWheel, { passive: false });
    window.addEventListener("resize", updateScrollButtons);
    return () => {
      el.removeEventListener("scroll", updateScrollButtons);
      el.removeEventListener("wheel", handleNativeWheel);
      window.removeEventListener("resize", updateScrollButtons);
    };
  }, [categories]);

  const scrollNavBy = (delta: number) => {
    navRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  const openPillar = (idx: number) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setBrandsOpen(false);
    setActivePillarIndex(idx);
    setActiveSubIndex(0);
  };

  const openBrandsPanel = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setActivePillarIndex(null);
    setBrandsOpen(true);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setActivePillarIndex(null);
      setBrandsOpen(false);
    }, 160);
  };

  const cancelClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActivePillarIndex(null);
        setBrandsOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setActivePillarIndex(null);
        setBrandsOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  const activePillar = activePillarIndex !== null ? categories[activePillarIndex] : null;
  const subCategories = activePillar?.children || [];
  const activeSub = subCategories[activeSubIndex] || subCategories[0] || null;
  const childGroups = activeSub?.children || [];
  const hasDeepGrandchildren = childGroups.some((g) => (g.children?.length || 0) > 0);

  return (
    <div
      ref={barRef}
      onMouseLeave={scheduleClose}
      className="relative hidden border-t border-[var(--sg-border)] bg-white text-[var(--sg-ink)] lg:block"
    >
      <div className="sg-container">
        <div className="flex h-14 items-center justify-between gap-2">
          {/* Primary Top-Level Category Pillars with Left/Right Scroll Arrows & Wheel Scroll */}
          <div className="relative flex min-w-0 flex-1 items-center">
            {canScrollLeft && (
              <button
                type="button"
                onClick={() => scrollNavBy(-260)}
                aria-label="Scroll categories left"
                className="z-10 mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--sg-border)] bg-white text-[var(--sg-ink)] shadow-xs transition hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <nav
              ref={navRef}
              className="flex min-w-0 flex-1 items-center gap-0.5 xl:gap-1 overflow-x-auto no-scrollbar scroll-smooth overscroll-contain"
              aria-label="Main Categories"
            >
            {categories.map((pillar, idx) => {
              const isOpen = activePillarIndex === idx;
              const isPrimaryPill = idx === 0 || pillar.slug === "car-parts";
              const displayName =
                pillar.slug === "tools-accessories"
                  ? isArabic
                    ? "الأدوات والورش"
                    : "Tools & Workshop"
                  : pillar.slug === "maintenance-accessories"
                    ? isArabic
                      ? "العناية والإكسسوارات"
                      : "Maintenance"
                    : pillar.name;
              return (
                <div
                  key={pillar.id}
                  onMouseEnter={() => {
                    if (!megaDisabledIds.has(pillar.id) && (pillar.children?.length || 0) > 0) {
                      openPillar(idx);
                    } else {
                      setActivePillarIndex(null);
                      setBrandsOpen(false);
                    }
                  }}
                  className="shrink-0"
                >
                  <Link
                    href={`/category/${pillar.slug}`}
                    onClick={() => setActivePillarIndex(null)}
                    className={`flex items-center gap-1 rounded-xl px-2 xl:px-2.5 py-2 text-[11px] xl:text-xs font-extrabold transition whitespace-nowrap ${
                      isPrimaryPill
                        ? isOpen
                          ? "bg-[var(--sg-red)] text-white shadow-xs"
                          : "bg-[#111111] text-white hover:bg-[#262930]"
                        : isOpen
                          ? "bg-red-50 text-[var(--sg-red)]"
                          : "text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] hover:text-[var(--sg-red)]"
                    }`}
                  >
                    <span className={isPrimaryPill ? "text-white" : "text-[var(--sg-red)]"}>
                      {getPillarIcon(pillar.slug)}
                    </span>
                    <span>{displayName}</span>
                    {!megaDisabledIds.has(pillar.id) && (pillar.children?.length || 0) > 0 && (
                      <ChevronDown
                        className={`h-3 w-3 transition-transform duration-150 ${
                          isOpen
                            ? isPrimaryPill
                              ? "rotate-180 text-white"
                              : "rotate-180 text-[var(--sg-red)]"
                            : isPrimaryPill
                              ? "text-white/75"
                              : "text-[var(--sg-muted)]"
                        }`}
                      />
                    )}
                  </Link>
                </div>
              );
            })}

            {customLinks.map((link) => (
              <Link
                key={link.id}
                href={link.url || "/"}
                target={link.new_tab ? "_blank" : undefined}
                rel={link.new_tab ? "noopener noreferrer" : undefined}
                onClick={() => {
                  setActivePillarIndex(null);
                  setBrandsOpen(false);
                }}
                className="flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] xl:text-xs font-extrabold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)] hover:text-[var(--sg-red)] whitespace-nowrap"
              >
                <span>{isArabic && link.label_ar ? link.label_ar : link.label_en}</span>
                {link.badge && (
                  <span className="rounded bg-[var(--sg-red)] px-1.5 py-0.5 text-[9px] font-black text-white">
                    {link.badge}
                  </span>
                )}
              </Link>
            ))}
          </nav>
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollNavBy(260)}
                aria-label="Scroll categories right"
                className="z-10 ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--sg-border)] bg-white text-[var(--sg-ink)] shadow-xs transition hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Guaranteed Non-Clipping Right Group: Shop by Brand + Quick Order + RFQ + Select Vehicle */}
          <div className="flex shrink-0 items-center gap-1.5">
            {showShopByBrand && (
              <div onMouseEnter={openBrandsPanel} className="shrink-0">
                <Link
                  href="/brands"
                  onClick={() => setBrandsOpen(false)}
                  className={`flex items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] xl:text-xs font-extrabold transition whitespace-nowrap ${
                    brandsOpen
                      ? "bg-red-50 text-[var(--sg-red)]"
                      : "text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] hover:text-[var(--sg-red)]"
                  }`}
                >
                  <Award className="h-3.5 w-3.5 text-[var(--sg-red)] shrink-0" />
                  <span>{t("Shop by Brand", "تسوق بالماركة")}</span>
                  {brands.length > 0 && (
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-150 ${
                        brandsOpen ? "rotate-180 text-[var(--sg-red)]" : "text-[var(--sg-muted)]"
                      }`}
                    />
                  )}
                </Link>
              </div>
            )}

            {showQuickOrder && (
              <Link
                href="/flash-deals"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 text-[11px] font-bold text-[var(--sg-ink)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] transition whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--sg-red)] shrink-0" />
                <span>{t("Flash Deals", "عروض سريعة")}</span>
              </Link>
            )}
            {showRfq && (
              <Link
                href="/track-your-order"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 text-[11px] font-bold text-[var(--sg-ink)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] transition whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--sg-red)] shrink-0" />
                <span>{t("Track Order", "تتبع الطلب")}</span>
              </Link>
            )}
            <AiContextualTrigger
              labelEn="AI Assistant"
              labelAr="المساعد الذكي"
              className="!h-8 !rounded-full !px-2.5 !py-0 !text-[11px]"
              context={{
                entrySource: "mega_menu_bar",
              }}
            />
          </div>
        </div>
      </div>

      {/* Full-Width Scrollable Mega Menu Dropdown Panel (Categories) */}
      {activePillar && subCategories.length > 0 && (
        <div
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          className="absolute inset-x-0 top-full z-50 border-b border-[var(--sg-border)] bg-white text-[var(--sg-ink)] shadow-2xl"
        >
          <div className="sg-container">
            <div className="grid grid-cols-12 min-h-[380px] max-h-[70vh]">
              {/* Left Rail: Scrollable Subcategories with Small Thumbnail Images */}
              <div className="col-span-3 border-e border-[var(--sg-border)] bg-[var(--sg-surface)] p-3 max-h-[70vh] overflow-y-auto space-y-1">
                {subCategories.map((sub, idx) => {
                  const isActive = idx === activeSubIndex;
                  const thumb = sub.icon || sub.banner || activePillar.icon;
                  return (
                    <Link
                      key={sub.id}
                      href={`/category/${sub.slug}`}
                      onMouseEnter={() => setActiveSubIndex(idx)}
                      onClick={() => setActivePillarIndex(null)}
                      className={`group flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                        isActive
                          ? "bg-[var(--sg-red)] text-white shadow-sm"
                          : "text-[var(--sg-ink)] hover:bg-white hover:text-[var(--sg-red)]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {thumb ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={thumb}
                            alt={sub.name}
                            className={`h-7 w-7 shrink-0 rounded-lg object-cover border ${
                              isActive ? "border-white/40 bg-white" : "border-[var(--sg-border)] bg-white"
                            }`}
                          />
                        ) : (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/80 text-[var(--sg-red)]">
                            <Cog className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <span className="truncate">{sub.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {typeof sub.products_count === "number" && sub.products_count > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              isActive ? "bg-white/20 text-white" : "bg-black/5 text-[var(--sg-muted)]"
                            }`}
                          >
                            {sub.products_count}
                          </span>
                        )}
                        <DirChevron className={`h-3.5 w-3.5 ${isActive ? "text-white" : "text-[var(--sg-muted)]"}`} />
                      </span>
                    </Link>
                  );
                })}
              </div>

              {/* Right Content Panel: Scrollable 3-Column Child & Leaf Categories */}
              <div className="col-span-9 p-6 max-h-[70vh] overflow-y-auto bg-white">
                {activeSub && (
                  <>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sg-border)] pb-3.5">
                      <div className="flex items-center gap-3">
                        {(activeSub.icon || activeSub.banner) && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={activeSub.icon || activeSub.banner || ""}
                            alt={activeSub.name}
                            className="h-10 w-10 rounded-xl border border-[var(--sg-border)] object-cover"
                          />
                        )}
                        <div>
                          <Link
                            href={`/category/${activeSub.slug}`}
                            onClick={() => setActivePillarIndex(null)}
                            className="text-base font-extrabold text-[var(--sg-black)] hover:text-[var(--sg-red)]"
                          >
                            {isArabic ? `تصفح الكل في ${activeSub.name}` : `View All ${activeSub.name}`}
                          </Link>
                          <div className="text-[11px] text-[var(--sg-muted)]">
                            {activePillar.name} • {childGroups.length}{" "}
                            {isArabic ? "أقسام فرعية" : "sub-sections"}
                          </div>
                        </div>
                      </div>

                      <Link
                        href={`/category/${activeSub.slug}`}
                        onClick={() => setActivePillarIndex(null)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--sg-surface)] px-3 py-1.5 text-xs font-extrabold text-[var(--sg-red)] hover:bg-[var(--sg-red)] hover:text-white transition"
                      >
                        <span>{isArabic ? "عرض جميع المنتجات" : "Shop All Products"}</span>
                        <DirChevron className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {childGroups.length === 0 ? (
                      <div className="py-6">
                        <Link
                          href={`/category/${activeSub.slug}`}
                          onClick={() => setActivePillarIndex(null)}
                          className="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--sg-red)] hover:underline"
                        >
                          <span>{isArabic ? `عرض جميع منتجات ${activeSub.name}` : `View All ${activeSub.name}`}</span>
                          <DirChevron className="h-4 w-4" />
                        </Link>
                      </div>
                    ) : hasDeepGrandchildren ? (
                      <div className="grid grid-cols-3 gap-x-7 gap-y-6">
                        {childGroups.map((group) => {
                          const leaves = group.children || [];
                          const visibleLeaves = leaves.slice(0, 6);
                          const hasMore = leaves.length > 6;
                          return (
                            <div key={group.id} className="space-y-2">
                              <Link
                                href={`/category/${group.slug}`}
                                onClick={() => setActivePillarIndex(null)}
                                className="flex items-center gap-2 text-sm font-extrabold text-[var(--sg-black)] hover:text-[var(--sg-red)] transition"
                              >
                                {(group.icon || group.banner) && (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={group.icon || group.banner || ""}
                                    alt={group.name}
                                    className="h-6 w-6 rounded-md border border-[var(--sg-border)] object-cover shrink-0"
                                  />
                                )}
                                <span className="truncate">{group.name}</span>
                              </Link>
                              {visibleLeaves.length > 0 && (
                                <ul className="space-y-1.5 ps-8">
                                  {visibleLeaves.map((leaf) => (
                                    <li key={leaf.id}>
                                      <Link
                                        href={`/category/${leaf.slug}`}
                                        onClick={() => setActivePillarIndex(null)}
                                        className="flex items-center justify-between gap-2 text-xs text-[var(--sg-ink-2)] hover:text-[var(--sg-red)] hover:underline"
                                      >
                                        <span className="truncate">{leaf.name}</span>
                                        {typeof leaf.products_count === "number" && leaf.products_count > 0 && (
                                          <span className="text-[10px] text-[var(--sg-muted)]">
                                            ({leaf.products_count})
                                          </span>
                                        )}
                                      </Link>
                                    </li>
                                  ))}
                                  <li>
                                    <Link
                                      href={`/category/${group.slug}`}
                                      onClick={() => setActivePillarIndex(null)}
                                      className="inline-block pt-0.5 text-xs font-extrabold text-[var(--sg-black)] hover:text-[var(--sg-red)]"
                                    >
                                      {hasMore
                                        ? isArabic
                                          ? `عرض المزيد (${leaves.length})`
                                          : `View More (${leaves.length})`
                                        : isArabic
                                          ? "عرض الكل"
                                          : "View More"}
                                    </Link>
                                  </li>
                                </ul>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-3.5">
                        {childGroups.map((leaf) => (
                          <Link
                            key={leaf.id}
                            href={`/category/${leaf.slug}`}
                            onClick={() => setActivePillarIndex(null)}
                            className="group flex items-center gap-3 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/50 p-3 transition hover:border-[var(--sg-red)] hover:bg-white hover:shadow-xs"
                          >
                            {(leaf.icon || leaf.banner) && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={leaf.icon || leaf.banner || ""}
                                alt={leaf.name}
                                className="h-11 w-11 shrink-0 rounded-lg border border-[var(--sg-border)] bg-white object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-extrabold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)]">
                                {leaf.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[var(--sg-muted)]">
                                {typeof leaf.products_count === "number" && leaf.products_count > 0
                                  ? `${leaf.products_count} ${isArabic ? "منتج" : "items"}`
                                  : isArabic
                                    ? "تصفح المنتجات"
                                    : "Browse products"}
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Width Scrollable Shop by Brand Logo Mega Dropdown */}
      {brandsOpen && brands.length > 0 && (
        <div
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          className="absolute inset-x-0 top-full z-50 border-b border-[var(--sg-border)] bg-white text-[var(--sg-ink)] shadow-2xl"
        >
          <div className="sg-container py-6 max-h-[70vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--sg-border)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--sg-black)]">
                  {isArabic ? "تسوّق حسب الماركة والمصنّع الأصلي" : "Shop by Brand & OEM Manufacturer"}
                </h3>
                <p className="text-xs text-[var(--sg-muted)]">
                  {isArabic
                    ? `${brands.length} علامة تجارية أصلية ومعتمدة لقطع غيار السيارات`
                    : `${brands.length} verified OEM & Tier-1 automotive manufacturers in stock`}
                </p>
              </div>
              <Link
                href="/brands"
                onClick={() => setBrandsOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--sg-red)] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[var(--sg-red-dark)] transition"
              >
                <span>{isArabic ? "عرض جميع الماركات" : "View All Brands"}</span>
                <DirChevron className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-4 xl:grid-cols-6 gap-3">
              {brands.map((brand) => (
                <Link
                  key={brand.id}
                  href={`/brand/${brand.slug}`}
                  onClick={() => setBrandsOpen(false)}
                  className="group flex flex-col items-center justify-center rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/40 p-3 text-center transition hover:border-[var(--sg-red)] hover:bg-white hover:shadow-sm"
                >
                  <div className="mb-2 flex h-12 w-full items-center justify-center rounded-lg bg-white p-1.5 border border-[var(--sg-border)]/70">
                    {brand.logo ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={brand.logo}
                        alt={brand.name}
                        className="h-full max-h-10 w-auto object-contain transition group-hover:scale-105"
                      />
                    ) : (
                      <Award className="h-6 w-6 text-[var(--sg-red)]" />
                    )}
                  </div>
                  <span className="truncate w-full text-xs font-extrabold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)]">
                    {brand.name}
                  </span>
                  <span className="mt-0.5 text-[10px] font-semibold text-[var(--sg-muted)]">
                    {brand.products_count ?? 0} {isArabic ? "منتج" : "items"}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
