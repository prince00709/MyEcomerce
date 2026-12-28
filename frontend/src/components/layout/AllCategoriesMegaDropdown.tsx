"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  Layers,
  Package,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { apiClient } from "@/lib/api-client";
import type { ApiResponse, CategoryItem } from "@/types";
import { tr } from "@/lib/i18n";

interface QuickProductCard {
  id: number;
  name: string;
  slug: string;
  thumbnail?: string | null;
  price?: number;
  formatted_price?: string;
}

function getCategoryImage(cat?: CategoryItem | null): string | null {
  if (!cat) return null;
  return cat.icon || cat.banner || cat.cover_image || null;
}

function CategoryThumb({
  src,
  name,
  size = "sm",
  active = false,
}: {
  src?: string | null;
  name: string;
  size?: "sm" | "md";
  active?: boolean;
}) {
  const dim = size === "md" ? "h-11 w-11 rounded-xl" : "h-8 w-8 rounded-lg";
  if (src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={name}
        loading="lazy"
        className={`${dim} shrink-0 border object-cover transition-transform duration-200 group-hover/cat:scale-105 ${
          active ? "border-indigo-300 shadow-xs" : "border-slate-200/80 bg-white"
        }`}
      />
    );
  }
  const initial = (name || "?").trim().charAt(0).toUpperCase();
  return (
    <span
      className={`${dim} inline-flex shrink-0 items-center justify-center border text-xs font-black ${
        active
          ? "border-indigo-200 bg-indigo-50 text-indigo-700"
          : "border-slate-200/80 bg-slate-100 text-slate-500"
      }`}
    >
      {initial}
    </span>
  );
}

export function AllCategoriesMegaDropdown({
  categories,
  accentColor,
  buttonBgColor,
  buttonTextColor,
  compact = false,
}: {
  categories: CategoryItem[];
  accentColor?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
  compact?: boolean;
}) {
  const { isArabic, bootstrap } = useApp();
  const currencySymbol = bootstrap?.currency?.symbol || "৳";
  const [open, setOpen] = useState(false);
  const [activeCatId, setActiveCatId] = useState<number | null>(null);
  const [activeSubSlug, setActiveSubSlug] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeCategory = useMemo(() => {
    if (!categories.length) return null;
    return categories.find((c) => c.id === activeCatId) || categories[0];
  }, [categories, activeCatId]);

  const querySlug = activeSubSlug || activeCategory?.slug || "";

  const { data: previewProducts, isLoading: loadingProducts } = useQuery({
    queryKey: ["header-mega-products", querySlug],
    enabled: open && Boolean(querySlug),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const res = await apiClient.get<
        ApiResponse<QuickProductCard[] | { data?: QuickProductCard[]; products?: QuickProductCard[] }>
      >("/products", {
        params: { category: querySlug, per_page: 4 },
      });
      const raw = res.data.data;
      if (Array.isArray(raw)) return raw;
      if (raw && Array.isArray(raw.data)) return raw.data;
      if (raw && Array.isArray(raw.products)) return raw.products;
      return [];
    },
  });

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleOpen = () => {
    clearCloseTimer();
    setOpen(true);
  };

  const handleScheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
      setActiveSubSlug(null);
    }, 180);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setActiveSubSlug(null);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveSubSlug(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      clearCloseTimer();
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  if (categories.length === 0) return null;
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;
  const subCategories = activeCategory?.children || [];

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={handleOpen}
      onMouseLeave={handleScheduleClose}
    >
      <button
        type="button"
        onClick={() => {
          clearCloseTimer();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="true"
        className={`inline-flex items-center gap-1.5 rounded-full font-extrabold shadow-xs transition duration-150 hover:brightness-105 active:scale-[0.97] cursor-pointer ${
          compact ? "h-8 px-3 text-[11px]" : "h-9 px-3.5 text-xs"
        }`}
        style={{
          backgroundColor: buttonBgColor || accentColor || "var(--sg-red, #111827)",
          color: buttonTextColor || "#ffffff",
        }}
      >
        <Grid2X2 className="h-3.5 w-3.5 shrink-0" />
        <span className="whitespace-nowrap">{tr("All Categories")}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        /* Invisible hover-bridge (pt-2) eliminates the dead gap between trigger button and panel */
        <div
          onMouseEnter={handleOpen}
          onMouseLeave={handleScheduleClose}
          className="absolute start-0 top-full z-[95] pt-2 w-[min(94vw,1060px)]"
        >
          <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_28px_70px_rgba(15,23,42,0.22)] ring-1 ring-black/[0.04]">
            <div className="grid min-h-[380px] grid-cols-12">
              {/* Column 1: Level 1 Departments with Thumbnails */}
              <div className="col-span-3 max-h-[460px] overflow-y-auto border-e border-slate-100 bg-slate-50/75 p-2.5">
                <div className="flex items-center justify-between px-2.5 pb-2 pt-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    {tr("All Departments")} ({categories.length})
                  </span>
                </div>
                <div className="space-y-1">
                  {categories.map((cat) => {
                    const isActive = activeCategory?.id === cat.id;
                    const img = getCategoryImage(cat);
                    const subCount = (cat.children || []).length;
                    return (
                      <Link
                        key={cat.id}
                        href={`/category/${cat.slug}`}
                        onMouseEnter={() => {
                          setActiveCatId(cat.id);
                          setActiveSubSlug(null);
                        }}
                        onClick={() => setOpen(false)}
                        className={`group/cat flex items-center gap-2.5 rounded-2xl px-2.5 py-2 text-xs font-bold transition duration-150 ${
                          isActive
                            ? "bg-white text-slate-950 shadow-xs ring-1 ring-slate-200/90"
                            : "text-slate-600 hover:bg-white/80 hover:text-slate-950"
                        }`}
                      >
                        <CategoryThumb src={img} name={cat.name} size="sm" active={isActive} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-extrabold leading-tight">{cat.name}</div>
                          {subCount > 0 && (
                            <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                              {subCount} {tr("subcategories")}
                            </div>
                          )}
                        </div>
                        <DirChevron
                          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                            isActive ? "translate-x-0.5 text-slate-900" : "opacity-40"
                          }`}
                        />
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Column 2: Visual Subcategories Grid (L2 with Images + L3 Chips) */}
              <div className="col-span-5 max-h-[460px] overflow-y-auto border-e border-slate-100 p-4">
                {activeCategory ? (
                  <>
                    <div className="mb-3.5 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CategoryThumb
                          src={getCategoryImage(activeCategory)}
                          name={activeCategory.name}
                          size="md"
                          active
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/category/${activeCategory.slug}`}
                            onClick={() => setOpen(false)}
                            className="block truncate text-sm font-black text-slate-950 hover:underline"
                          >
                            {activeCategory.name}
                          </Link>
                          <p className="text-[11px] font-medium text-slate-400">
                            {subCategories.length > 0
                              ? `${subCategories.length} ${tr("subcategories available")}`
                              : tr("Explore curated products")}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/category/${activeCategory.slug}`}
                        onClick={() => setOpen(false)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-extrabold text-slate-800 transition hover:bg-slate-900 hover:text-white"
                      >
                        {tr("View all")} <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                      </Link>
                    </div>

                    {subCategories.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
                        <Layers className="mb-2 h-6 w-6 text-slate-300" />
                        <p className="text-xs font-bold text-slate-600">
                          {tr("Browse all products in this category directly.")}
                        </p>
                        <Link
                          href={`/category/${activeCategory.slug}`}
                          onClick={() => setOpen(false)}
                          className="mt-3 inline-flex items-center gap-1 rounded-full bg-slate-900 px-3.5 py-1.5 text-[11px] font-bold text-white"
                        >
                          {tr("Explore Category")} <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                        </Link>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        {subCategories.map((sub) => {
                          const subImg = getCategoryImage(sub);
                          const isSubActive = activeSubSlug === sub.slug;
                          const leaves = sub.children || [];
                          return (
                            <div
                              key={sub.id}
                              onMouseEnter={() => setActiveSubSlug(sub.slug)}
                              className={`group/cat rounded-2xl border p-2.5 transition duration-150 ${
                                isSubActive
                                  ? "border-indigo-300 bg-indigo-50/40 shadow-xs"
                                  : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                              }`}
                            >
                              <Link
                                href={`/category/${sub.slug}`}
                                onClick={() => setOpen(false)}
                                className="flex items-center gap-2.5"
                              >
                                <CategoryThumb src={subImg} name={sub.name} size="md" active={isSubActive} />
                                <div className="min-w-0 flex-1">
                                  <div className="line-clamp-2 text-xs font-extrabold leading-snug text-slate-900 group-hover/cat:text-indigo-700">
                                    {sub.name}
                                  </div>
                                  {typeof sub.products_count === "number" && sub.products_count > 0 && (
                                    <div className="mt-0.5 text-[10px] font-semibold text-slate-400">
                                      {sub.products_count} {tr("items")}
                                    </div>
                                  )}
                                </div>
                              </Link>

                              {leaves.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
                                  {leaves.slice(0, 5).map((leaf) => {
                                    const leafImg = getCategoryImage(leaf);
                                    return (
                                      <Link
                                        key={leaf.id}
                                        href={`/category/${leaf.slug}`}
                                        onMouseEnter={() => setActiveSubSlug(leaf.slug)}
                                        onClick={() => setOpen(false)}
                                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 transition hover:bg-indigo-600 hover:text-white"
                                      >
                                        {leafImg && (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={leafImg}
                                            alt=""
                                            className="h-3.5 w-3.5 rounded-full object-cover"
                                          />
                                        )}
                                        <span>{leaf.name}</span>
                                      </Link>
                                    );
                                  })}
                                  {leaves.length > 5 && (
                                    <Link
                                      href={`/category/${sub.slug}`}
                                      onClick={() => setOpen(false)}
                                      className="rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-indigo-600 hover:underline"
                                    >
                                      +{leaves.length - 5}
                                    </Link>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : null}
              </div>

              {/* Column 3: Dynamic Top Products for Hovered Category/Subcategory */}
              <div className="col-span-4 max-h-[460px] overflow-y-auto bg-slate-50/45 p-4">
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                    {tr("Top Products")}
                  </span>
                  {querySlug && (
                    <Link
                      href={`/category/${querySlug}`}
                      onClick={() => setOpen(false)}
                      className="text-[11px] font-extrabold text-indigo-600 hover:underline"
                    >
                      {tr("Shop all")}
                    </Link>
                  )}
                </div>

                {loadingProducts ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-200/70" />
                    ))}
                  </div>
                ) : (previewProducts || []).length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/70 px-4 py-10 text-center">
                    <Package className="mb-2 h-6 w-6 text-slate-300" />
                    <p className="text-xs font-semibold text-slate-400">
                      {tr("No featured products in this category yet.")}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(previewProducts || []).slice(0, 4).map((prod) => (
                      <Link
                        key={prod.id}
                        href={`/product/${prod.slug}`}
                        onClick={() => setOpen(false)}
                        className="group/prod flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-2.5 transition duration-150 hover:border-indigo-300 hover:shadow-xs"
                      >
                        {prod.thumbnail ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={prod.thumbnail}
                            alt={prod.name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-slate-100 object-cover transition-transform duration-200 group-hover/prod:scale-105"
                          />
                        ) : (
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                            <Package className="h-4 w-4" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-900 group-hover/prod:text-indigo-700">
                            {prod.name}
                          </p>
                          <p className="mt-1 text-xs font-black text-indigo-700">
                            {prod.formatted_price ||
                              (prod.price !== undefined
                                ? `${currencySymbol}${Number(prod.price).toLocaleString()}`
                                : "")}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                <div className="mt-4 border-t border-slate-200/70 pt-3">
                  <Link
                    href="/categories"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                  >
                    <span>{tr("Browse All Categories Directory")}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
