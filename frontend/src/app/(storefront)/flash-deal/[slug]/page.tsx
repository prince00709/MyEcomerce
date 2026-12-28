"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Clock,
  Flame,
  Grid2x2,
  LayoutGrid,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { baseCurrencySymbol } from "@/lib/currency";
import { notifySuccess } from "@/lib/alert";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { AnimatedFlipTimer } from "@/components/ui/AnimatedFlipTimer";
import { ProductGridSkeleton } from "@/components/skeletons";
import { EmptyState, ErrorState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

interface FlashDealDetailResponse {
  deal: {
    id: number;
    title: string;
    slug: string;
    banner?: string | null;
    background_color?: string;
    text_color?: string;
    featured?: boolean;
    start_date: number;
    end_date: number;
  };
  facets?: {
    categories: Array<{ id: number; name: string }>;
    brands: Array<{ id: number; name: string }>;
    min_price: number;
    max_price: number;
  };
  products: ProductCardItem[];
}

type SortKey = "featured" | "discount_desc" | "price_asc" | "price_desc" | "rating_desc";

export default function FlashDealDetailPage() {
  const params = useParams<{ slug: string }>();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [selectedBrand, setSelectedBrand] = useState<string>("");
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("featured");
  const [density, setDensity] = useState<"standard" | "compact">("standard");
  const [copiedLink, setCopiedLink] = useState(false);
  const [remaining, setRemaining] = useState<{ d: number; h: number; m: number; s: number } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["flash-deal", params.slug],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<FlashDealDetailResponse>>(`/flash-deals/${params.slug}`);
      return r.data.data;
    },
  });

  const endTs = data?.deal?.end_date || 0;
  useEffect(() => {
    if (!endTs) return;
    const tick = () => {
      const diff = Math.max(0, endTs - Math.floor(Date.now() / 1000));
      setRemaining({
        d: Math.floor(diff / 86400),
        h: Math.floor((diff % 86400) / 3600),
        m: Math.floor((diff % 3600) / 60),
        s: diff % 60,
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endTs]);

  const products = data?.products || [];

  // Derive filter lists gracefully from facets OR product items
  const brandOptions = useMemo(() => {
    if (data?.facets?.brands?.length) return data.facets.brands.map((b) => b.name);
    const set = new Set<string>();
    for (const p of products) {
      const bName = typeof p.brand === "string" ? p.brand : p.brand?.name;
      if (bName) set.add(bName);
    }
    return Array.from(set).sort();
  }, [data?.facets?.brands, products]);

  const categoryOptions = useMemo(() => {
    if (data?.facets?.categories?.length) return data.facets.categories;
    return [];
  }, [data?.facets?.categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minP = minPrice.trim() !== "" ? Number(minPrice) : null;
    const maxP = maxPrice.trim() !== "" ? Number(maxPrice) : null;

    const list = products.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (selectedBrand) {
        const bName = typeof p.brand === "string" ? p.brand : p.brand?.name || "";
        if (bName !== selectedBrand) return false;
      }
      if (selectedCategory) {
        const catId = (p as ProductCardItem & { category_id?: number; category?: { id?: number; name?: string } }).category_id;
        const catObj = (p as ProductCardItem & { category?: { id?: number; name?: string } }).category;
        if (String(catId || catObj?.id || "") !== selectedCategory && (catObj?.name || "") !== selectedCategory) {
          return false;
        }
      }
      const priceVal = Number((p as ProductCardItem & { price?: number; discounted_price?: number }).discounted_price ?? p.price ?? 0);
      if (minP !== null && !Number.isNaN(minP) && priceVal < minP) return false;
      if (maxP !== null && !Number.isNaN(maxP) && priceVal > maxP) return false;
      if (inStockOnly) {
        const pExt = p as ProductCardItem & { current_stock?: number; in_stock?: boolean };
        if (pExt.in_stock === false || (typeof pExt.current_stock === "number" && pExt.current_stock <= 0)) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "price_asc") {
      sorted.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (sortBy === "price_desc") {
      sorted.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    } else if (sortBy === "discount_desc") {
      sorted.sort((a, b) => Number((b as ProductCardItem & { discount_pct?: number }).discount_pct || 0) - Number((a as ProductCardItem & { discount_pct?: number }).discount_pct || 0));
    } else if (sortBy === "rating_desc") {
      sorted.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    }
    return sorted;
  }, [products, search, selectedBrand, selectedCategory, minPrice, maxPrice, inStockOnly, sortBy]);

  const activeFiltersCount =
    (search.trim() ? 1 : 0) +
    (selectedCategory ? 1 : 0) +
    (selectedBrand ? 1 : 0) +
    (minPrice.trim() ? 1 : 0) +
    (maxPrice.trim() ? 1 : 0) +
    (inStockOnly ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setSelectedCategory("");
    setSelectedBrand("");
    setMinPrice("");
    setMaxPrice("");
    setInStockOnly(false);
    setSortBy("featured");
  };

  if (isLoading) {
    return (
      <div className="sg-container py-10">
        <ProductGridSkeleton count={8} />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="sg-container py-10">
        <ErrorState message={tr("Flash deal not found.")} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--sg-surface)] pb-16">
      {/* Immersive Campaign Hero */}
      <section
        className="relative overflow-hidden py-10 text-white sm:py-14"
        style={{
          background: `linear-gradient(135deg, ${data.deal.background_color || "#111827"} 0%, #9f1239 100%)`,
        }}
      >
        {data.deal.banner && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={data.deal.banner}
            alt={data.deal.title}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-transparent" />

        <div className="sg-container relative space-y-5">
          <Link
            href="/flash-deals"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white/90 backdrop-blur-xs transition hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            {tr("All Flash Deals")}
          </Link>

          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-white shadow-xs">
                <Flame className="h-3 w-3" /> {tr("LIVE FLASH CAMPAIGN")}
              </span>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{data.deal.title}</h1>
              <p className="text-xs text-white/80 sm:text-sm">
                {tr("Showing {count} verified deal products — filter by category, brand, price, or stock availability.", {
                  count: products.length,
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {endTs > 0 && (
                <AnimatedFlipTimer
                  endTimestamp={endTs}
                  mode="countdown"
                  variant="hero-glass"
                  label={tr("Flash Deal Ends In")}
                />
              )}
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href);
                  setCopiedLink(true);
                  void notifySuccess(tr("Deal link copied!"));
                  setTimeout(() => setCopiedLink(false), 2000);
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/15 px-4 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25 cursor-pointer"
              >
                {copiedLink ? <Check className="h-4 w-4 text-emerald-300" /> : <Share2 className="h-4 w-4" />}
                {copiedLink ? tr("Copied") : tr("Share Deal")}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Full Interactive Filter & Sort Bar */}
      <div className="sg-container mt-8 space-y-6">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-4 sm:p-5">
          <div className="grid gap-3 md:grid-cols-12">
            {/* Search */}
            <div className="relative md:col-span-3">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search deal products...")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 text-xs font-medium outline-none focus:border-rose-400 focus:bg-white"
              />
            </div>

            {/* Category */}
            {categoryOptions.length > 0 && (
              <div className="md:col-span-2">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 outline-none focus:border-rose-400"
                >
                  <option value="">{tr("All Categories")}</option>
                  {categoryOptions.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Brand */}
            <div className="md:col-span-2">
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 outline-none focus:border-rose-400"
              >
                <option value="">{tr("All Brands")}</option>
                {brandOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* Price Range */}
            <div className="flex items-center gap-1.5 md:col-span-2">
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={`${tr("Min")} ${baseCurrencySymbol()}`}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-rose-400"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={`${tr("Max")} ${baseCurrencySymbol()}`}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs outline-none focus:border-rose-400"
              />
            </div>

            {/* Sort */}
            <div className={categoryOptions.length > 0 ? "md:col-span-3" : "md:col-span-5"}>
              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 outline-none focus:border-rose-400"
                >
                  <option value="featured">{tr("Sort: Featured")}</option>
                  <option value="discount_desc">{tr("Sort: Biggest Discount")}</option>
                  <option value="price_asc">{tr("Sort: Price Low → High")}</option>
                  <option value="price_desc">{tr("Sort: Price High → Low")}</option>
                  <option value="rating_desc">{tr("Sort: Highest Rated")}</option>
                </select>
                <div className="hidden sm:inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setDensity("standard")}
                    className={`rounded-lg p-1.5 cursor-pointer ${density === "standard" ? "bg-slate-900 text-white" : "text-slate-500"}`}
                    title={tr("Standard 4-col grid")}
                  >
                    <Grid2x2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDensity("compact")}
                    className={`rounded-lg p-1.5 cursor-pointer ${density === "compact" ? "bg-slate-900 text-white" : "text-slate-500"}`}
                    title={tr("Compact 5-col grid")}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Secondary Filter Bar: In-Stock + Active Chips + Count */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-rose-600"
                />
                {tr("In Stock Only")}
              </label>

              {selectedBrand && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">
                  {selectedBrand}
                  <button type="button" onClick={() => setSelectedBrand("")} className="cursor-pointer"><X className="h-3 w-3" /></button>
                </span>
              )}

              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" /> {tr("Clear Filters")} ({activeFiltersCount})
                </button>
              )}
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {tr("Showing {n} of {total} products", { n: filteredProducts.length, total: products.length })}
              </span>
            </div>
          </div>
        </div>

        {/* Filtered Product Grid */}
        {filteredProducts.length === 0 ? (
          <EmptyState
            title={tr("No products match your filters")}
            description={tr("Try clearing a filter or broadening your price range.")}
          />
        ) : (
          <div
            className={
              density === "compact"
                ? "grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
                : "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
            }
          >
            {filteredProducts.map((p) => (
              <EcomerceNextProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
