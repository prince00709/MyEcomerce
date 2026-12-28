"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Layers, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import {
  CategoryClipSection,
  CategoryRippleTile,
} from "@/components/storefront/HomepageScrollChoreography";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

interface CategoryLike {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  banner?: string | null;
  cover_image?: string | null;
  products_count?: number;
}

interface ShopByCategorySectionProps {
  categories: CategoryLike[];
  isArabic: boolean;
  /** Optional accent color for active tab pill */
  accentColor?: string;
}

function getCatImage(cat: CategoryLike): string | null {
  return cat.icon || cat.banner || cat.cover_image || null;
}

export function ShopByCategorySection({
  categories,
  accentColor = "#C9321F",
}: ShopByCategorySectionProps) {
  const visibleCategories = categories.slice(0, 6);
  const [selectedSlug, setSelectedSlug] = useState<string>(
    visibleCategories[0]?.slug || ""
  );

  useEffect(() => {
    if (!selectedSlug && visibleCategories[0]?.slug) {
      setSelectedSlug(visibleCategories[0].slug);
    }
  }, [selectedSlug, visibleCategories]);

  const activeCategory =
    visibleCategories.find((c) => c.slug === selectedSlug) || visibleCategories[0];

  const { data: products = [], isFetching } = useQuery({
    queryKey: ["shop-by-category-products", activeCategory?.slug],
    enabled: Boolean(activeCategory?.slug),
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const res = await apiClient.get<
        ApiResponse<ProductCardItem[] | { data?: ProductCardItem[] }>
      >("/products/search", {
        params: {
          category: activeCategory!.slug,
          per_page: 8,
        },
      });
      const payload = res.data.data;
      if (Array.isArray(payload)) return payload;
      return payload?.data || [];
    },
  });

  if (visibleCategories.length === 0) return null;

  return (
    <CategoryClipSection>
      {/* Editorial Section Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm"
            style={{ background: `linear-gradient(135deg, ${accentColor}, #111827)` }}
          >
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-lg font-black uppercase tracking-tight text-zinc-950">
              {tr("Shop by Category")}
            </h2>
            <p className="text-xs font-medium text-zinc-500">
              {tr("Select any department to preview curated products live")}
            </p>
          </div>
        </div>
        <Link
          href="/categories"
          className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-zinc-900 shadow-2xs transition hover:border-zinc-950 hover:bg-zinc-950 hover:text-white active:scale-[0.97]"
        >
          <span>{tr("All Categories")}</span>
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </Link>
      </div>

      {/* Visual Category Cards with Images & Mouse Hover Stretch/Tilt (.sg-follow) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {visibleCategories.map((cat, idx, arr) => {
          const isActive = activeCategory?.slug === cat.slug;
          const img = getCatImage(cat);
          const countLabel =
            cat.products_count && cat.products_count > 0
              ? `${cat.products_count} ${tr("items")}`
              : isActive && products.length > 0
                ? `${products.length} ${tr("items")}`
                : tr("Explore");

          return (
            <CategoryRippleTile key={cat.id} index={idx} total={arr.length}>
              <button
                type="button"
                data-sg-follow="1"
                onClick={() => setSelectedSlug(cat.slug)}
                style={
                  isActive
                    ? {
                        background: `linear-gradient(145deg, #0F172A 0%, #1E1B4B 55%, ${accentColor} 100%)`,
                      }
                    : undefined
                }
                className={`sg-follow group relative flex w-full flex-col items-center gap-2.5 overflow-hidden rounded-2xl border p-3.5 text-center transition-[border-color,box-shadow,background-color] duration-200 cursor-pointer ${
                  isActive
                    ? "border-transparent text-white shadow-[0_14px_30px_-10px_rgba(15,23,42,0.45)] ring-2 ring-zinc-950/15"
                    : "border-zinc-200/90 bg-white text-zinc-900 shadow-2xs hover:border-zinc-400 hover:shadow-md"
                }`}
              >
                {/* Category Thumbnail */}
                <div
                  className={`relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border transition-transform duration-300 group-hover:scale-105 ${
                    isActive
                      ? "border-white/25 bg-white/15 shadow-inner"
                      : "border-zinc-200/80 bg-zinc-50"
                  }`}
                >
                  {img ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={img}
                      alt={cat.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span
                      className={`text-lg font-black ${
                        isActive ? "text-white" : "text-zinc-500"
                      }`}
                    >
                      {(cat.name || "?").trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                {/* Title & Count */}
                <div className="w-full min-w-0">
                  <p
                    className={`truncate text-xs font-extrabold leading-snug ${
                      isActive ? "text-white" : "text-zinc-950"
                    }`}
                  >
                    {cat.name}
                  </p>
                  <span
                    className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-zinc-100 text-zinc-500 group-hover:bg-zinc-900 group-hover:text-white transition-colors"
                    }`}
                  >
                    {countLabel}
                  </span>
                </div>
              </button>
            </CategoryRippleTile>
          );
        })}
      </div>

      {/* Animated Same-Page Category Products Grid */}
      <div className="mt-6 rounded-3xl border border-zinc-200/80 bg-zinc-50/75 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {activeCategory && getCatImage(activeCategory) && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={getCatImage(activeCategory)!}
                alt={activeCategory.name}
                className="h-8 w-8 rounded-lg border border-zinc-200 object-cover"
              />
            )}
            <Sparkles className="h-4 w-4 text-[var(--sg-red)]" />
            <h3 className="text-sm font-black tracking-tight text-zinc-950">
              {activeCategory?.name}
            </h3>
            <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
              {isFetching && products.length === 0
                ? "..."
                : `${products.length} ${tr("products")}`}
            </span>
          </div>

          {activeCategory && (
            <Link
              href={`/category/${activeCategory.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--sg-red)] hover:underline"
            >
              <span>
                {tr("View all in {name}", { name: activeCategory.name })}
              </span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          )}
        </div>

        <AnimatePresence mode="wait">
          {isFetching && products.length === 0 ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            >
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-72 animate-pulse rounded-2xl bg-zinc-200/70"
                />
              ))}
            </motion.div>
          ) : products.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-10 text-center text-xs font-semibold text-zinc-500"
            >
              {tr("No products found in this category yet.")}
            </motion.div>
          ) : (
            <motion.div
              key={activeCategory?.slug}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            >
              {products.slice(0, 8).map((p) => (
                <EcomerceNextProductCard key={p.id} product={p} />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </CategoryClipSection>
  );
}
