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

interface CategoryLike {
  id: number;
  name: string;
  slug: string;
  products_count?: number;
}

interface ShopByCategorySectionProps {
  categories: CategoryLike[];
  isArabic: boolean;
  /** Optional accent color for active tab pill */
  accentColor?: string;
}

export function ShopByCategorySection({
  categories,
  isArabic,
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
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white shadow-xs"
            style={{ backgroundColor: accentColor }}
          >
            <Layers className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-base font-black uppercase tracking-wider text-zinc-950">
              {isArabic ? "تصفح الأقسام" : "Shop by Category"}
            </h2>
            <p className="text-[11px] font-medium text-zinc-500">
              {isArabic
                ? "اختر قسماً لعرض المنتجات فوراً في نفس الصفحة"
                : "Click any category to preview products live on this page"}
            </p>
          </div>
        </div>
        <Link
          href="/categories"
          className="text-xs font-bold text-[var(--sg-red)] hover:underline"
        >
          {isArabic ? "كل الأقسام" : "All Categories"}
        </Link>
      </div>

      {/* Category Selector Tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
        {visibleCategories.map((cat, idx, arr) => {
          const isActive = activeCategory?.slug === cat.slug;
          return (
            <CategoryRippleTile key={cat.id} index={idx} total={arr.length}>
              <button
                type="button"
                onClick={() => setSelectedSlug(cat.slug)}
                className={`relative w-full overflow-hidden rounded-xl border p-4 text-center transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "border-transparent text-white shadow-lg scale-[1.02]"
                    : "border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-zinc-900 hover:bg-white"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="shop-cat-active-bg"
                    transition={{ type: "spring", stiffness: 360, damping: 30 }}
                    className="absolute inset-0 rounded-xl"
                    style={{
                      background: `linear-gradient(135deg, ${accentColor}, #111827)`,
                    }}
                  />
                )}
                <div className="relative z-10">
                  <p className="text-xs font-extrabold truncate">{cat.name}</p>
                  <p
                    className={`mt-1 text-[10px] font-semibold ${
                      isActive ? "text-white/80" : "text-zinc-500"
                    }`}
                  >
                    {cat.products_count && cat.products_count > 0
                      ? `${cat.products_count} ${isArabic ? "منتج" : "items"}`
                      : isActive && products.length > 0
                      ? `${products.length} ${isArabic ? "منتج" : "items"}`
                      : isArabic
                      ? "استكشف"
                      : "Explore"}
                  </p>
                </div>
              </button>
            </CategoryRippleTile>
          );
        })}
      </div>

      {/* Animated Same-Page Category Products Grid */}
      <div className="mt-6 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--sg-red)]" />
            <h3 className="text-sm font-black tracking-tight text-zinc-950">
              {activeCategory?.name}
            </h3>
            <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
              {isFetching && products.length === 0
                ? "..."
                : `${products.length} ${isArabic ? "منتج" : "products"}`}
            </span>
          </div>

          {activeCategory && (
            <Link
              href={`/category/${activeCategory.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sg-red)] hover:underline"
            >
              <span>
                {isArabic
                  ? `عرض كل ${activeCategory.name}`
                  : `View all in ${activeCategory.name}`}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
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
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[310px] animate-pulse rounded-xl border border-zinc-200 bg-white p-3"
                >
                  <div className="aspect-[4/3] rounded-lg bg-zinc-100" />
                  <div className="mt-3 h-3.5 w-3/4 rounded bg-zinc-100" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-zinc-100" />
                  <div className="mt-5 h-10 w-full rounded-lg bg-zinc-100" />
                </div>
              ))}
            </motion.div>
          ) : (
            <motion.div
              key={activeCategory?.slug || "empty"}
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.985 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            >
              {products.slice(0, 8).map((product, idx) => (
                <motion.div
                  key={product.id}
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: 0.28,
                    delay: idx * 0.035,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <EcomerceNextProductCard product={product} />
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </CategoryClipSection>
  );
}
