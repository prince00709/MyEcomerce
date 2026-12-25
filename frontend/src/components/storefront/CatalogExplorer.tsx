"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  Home,
  Layers,
  LayoutGrid,
  List,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button, EmptyState, Input, PaginationBar, Select } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";

interface CatalogExplorerProps {
  fixedCategorySlug?: string;
  fixedBrandSlug?: string;
  title?: string;
  subtitle?: string;
}

interface MiniCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  banner?: string | null;
  products_count?: number;
}

interface FacetBrand {
  id: number;
  name: string;
  slug: string;
  logo?: string | null;
  products_count?: number;
}

interface FacetPartType {
  value: string;
  label: string;
  count: number;
}

interface SearchMeta {
  current_page: number;
  last_page: number;
  total: number;
  active_category?: {
    id: number;
    name: string;
    slug: string;
    icon?: string | null;
    banner?: string | null;
    products_count?: number;
  } | null;
  active_brand?: {
    id: number;
    name: string;
    slug: string;
    logo?: string | null;
  } | null;
  category_breadcrumb?: Array<{ id: number; name: string; slug: string; icon?: string | null }>;
  subcategories?: MiniCategory[];
  related_categories?: MiniCategory[];
  filters?: {
    categories?: MiniCategory[];
    brands?: FacetBrand[];
    price_bounds?: { min: number; max: number };
    part_types?: FacetPartType[];
  };
}

function SidebarAccordion({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[var(--sg-border)] pb-4 last:border-b-0 last:pb-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--sg-ink)] cursor-pointer"
      >
        <span>{title}</span>
        <ChevronDown className={`h-4 w-4 text-[var(--sg-muted)] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}

function ProductListCard({ product, isArabic }: { product: ProductCardItem; isArabic: boolean }) {
  const addItem = useCartStore((s) => s.addItem);
  const [adding, setAdding] = useState(false);
  const imgRef = React.useRef<HTMLImageElement>(null);

  const handleAdd = async () => {
    setAdding(true);
    try {
      await addItem(product.id, Math.max(1, product.min_qty || 1), "", true, {
        image: product.thumbnail,
        sourceEl: imgRef.current,
      });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-[var(--sg-border)] bg-white p-4 transition hover:border-[var(--sg-red)]/50 hover:shadow-md sm:flex-row sm:items-center">
      <Link
        href={`/product/${product.slug}`}
        className="relative h-32 w-full shrink-0 overflow-hidden rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] sm:h-28 sm:w-32"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          data-product-image="true"
          src={product.thumbnail}
          alt={product.name}
          className="h-full w-full object-cover transition duration-300 hover:scale-105"
        />
        {product.has_discount && product.discount_pct > 0 && (
          <span className="absolute start-2 top-2 rounded bg-[var(--sg-red)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
            -{product.discount_pct}%
          </span>
        )}
      </Link>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {product.brand?.name && (
            <span className="font-extrabold uppercase tracking-wide text-[var(--sg-red)]">
              {product.brand.name}
            </span>
          )}
          {product.part_type && (
            <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
              {product.part_type}
            </span>
          )}
          {(product.oem_number || product.sku) && (
            <span className="rounded bg-[var(--sg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--sg-ink-2)]">
              SKU: {product.sku || product.oem_number}
            </span>
          )}
        </div>

        <Link
          href={`/product/${product.slug}`}
          className="block text-sm font-extrabold text-[var(--sg-black)] hover:text-[var(--sg-red)] transition sm:text-base"
        >
          {product.name}
        </Link>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--sg-muted)]">
          {product.rating > 0 && (
            <span className="inline-flex items-center gap-1 font-bold text-amber-500">
              <Star className="h-3.5 w-3.5 fill-amber-400" />
              {Number(product.rating).toFixed(1)}
            </span>
          )}
          {product.in_stock ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isArabic ? "متوفر للشحن الفوري" : "In Stock — Ready to Ship"}
            </span>
          ) : (
            <span className="font-semibold text-red-600">
              {isArabic ? "نفد المخزون" : "Out of Stock"}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-[var(--sg-border)] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
        <div className="text-start sm:text-end">
          <div className="text-lg font-black text-[var(--sg-red)]">{product.price_formatted}</div>
          {product.has_discount && product.old_price_formatted && (
            <div className="text-xs text-[var(--sg-muted)] line-through">{product.old_price_formatted}</div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/product/${product.slug}`}
            className="rounded-lg border border-[var(--sg-border)] px-3 py-2 text-xs font-bold text-[var(--sg-ink)] hover:border-[var(--sg-black)] transition"
          >
            {isArabic ? "التفاصيل" : "Details"}
          </Link>
          <Button
            type="button"
            size="sm"
            disabled={!product.in_stock || adding}
            onClick={handleAdd}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>{adding ? "..." : isArabic ? "أضف للسلة" : "Add"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CatalogExplorer({
  fixedCategorySlug,
  fixedBrandSlug,
  title,
  subtitle,
}: CatalogExplorerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isArabic, bootstrap } = useApp();
  const relatedScrollRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = relatedScrollRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        e.preventDefault();
        e.stopPropagation();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  });
  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  const [keyword, setKeyword] = useState(searchParams.get("keyword") || "");
  const [makeId, setMakeId] = useState(searchParams.get("make") || "");
  const [modelId, setModelId] = useState(searchParams.get("model") || "");
  const [year, setYear] = useState(searchParams.get("year") || "");
  const [engineId, setEngineId] = useState(searchParams.get("engine") || "");
  const [categorySlug, setCategorySlug] = useState(fixedCategorySlug || searchParams.get("category") || "");
  const [brandSlug, setBrandSlug] = useState(fixedBrandSlug || searchParams.get("brand") || "");
  const [partType, setPartType] = useState(searchParams.get("part_type") || "");
  const [minPrice, setMinPrice] = useState(searchParams.get("min_price") || "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("max_price") || "");
  const [minRating, setMinRating] = useState(searchParams.get("rating") || "");
  const [inStock, setInStock] = useState(searchParams.get("in_stock") === "1");
  const [discountOnly, setDiscountOnly] = useState(searchParams.get("discount_only") === "1");
  const [sortBy, setSortBy] = useState(searchParams.get("sort_by") || "newest");
  const [page, setPage] = useState(Number(searchParams.get("page") || 1));
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [brandSearch, setBrandSearch] = useState("");

  useEffect(() => {
    setKeyword(searchParams.get("keyword") || "");
    setMakeId(searchParams.get("make") || "");
    setModelId(searchParams.get("model") || "");
    setYear(searchParams.get("year") || "");
    setEngineId(searchParams.get("engine") || "");
    if (!fixedCategorySlug) setCategorySlug(searchParams.get("category") || "");
    if (!fixedBrandSlug) setBrandSlug(searchParams.get("brand") || "");
    setPartType(searchParams.get("part_type") || "");
    setMinPrice(searchParams.get("min_price") || "");
    setMaxPrice(searchParams.get("max_price") || "");
    setMinRating(searchParams.get("rating") || "");
    setInStock(searchParams.get("in_stock") === "1");
    setDiscountOnly(searchParams.get("discount_only") === "1");
    setSortBy(searchParams.get("sort_by") || "newest");
    setPage(Number(searchParams.get("page") || 1));
  }, [searchParams, fixedCategorySlug, fixedBrandSlug]);

  const { data: makes = [] } = useQuery({
    queryKey: ["vehicle-makes"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>("/vehicles/makes");
      return r.data.data || [];
    },
    staleTime: 300_000,
  });

  const { data: models = [] } = useQuery({
    queryKey: ["vehicle-models", makeId],
    enabled: Boolean(makeId),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/vehicles/makes/${makeId}/models`);
      return r.data.data || [];
    },
  });

  const { data: years = [] } = useQuery({
    queryKey: ["vehicle-years", modelId],
    enabled: Boolean(modelId),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<{ years: number[] }>>(`/vehicles/models/${modelId}/years`);
      return r.data.data?.years || [];
    },
  });

  const { data: engines = [] } = useQuery({
    queryKey: ["vehicle-engines", modelId],
    enabled: Boolean(modelId),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/vehicles/models/${modelId}/engines`);
      return r.data.data || [];
    },
  });

  const queryParams = {
    keyword: keyword || undefined,
    make: makeId || undefined,
    model: modelId || undefined,
    year: year || undefined,
    engine: engineId || undefined,
    category: fixedCategorySlug || categorySlug || undefined,
    brand: fixedBrandSlug || brandSlug || undefined,
    part_type: partType || undefined,
    min_price: minPrice || undefined,
    max_price: maxPrice || undefined,
    rating: minRating || undefined,
    in_stock: inStock ? 1 : undefined,
    discount_only: discountOnly ? 1 : undefined,
    sort_by: sortBy,
    page,
    per_page: 20,
  };

  const { data: searchRes, isLoading } = useQuery({
    queryKey: ["products-search", queryParams],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<ProductCardItem[]> & { meta: SearchMeta }>("/products/search", {
        params: queryParams,
      });
      return r.data;
    },
  });

  const products = searchRes?.data || [];
  const meta = searchRes?.meta;
  const breadcrumbs = meta?.category_breadcrumb || [];
  const subcategories = meta?.subcategories || [];
  const relatedCategories = meta?.related_categories || [];
  const facetCategories = meta?.filters?.categories || [];
  const facetBrands = meta?.filters?.brands || [];
  const facetPartTypes = meta?.filters?.part_types || [];
  const priceBounds = meta?.filters?.price_bounds || { min: 0, max: 2000 };

  const filteredBrands = facetBrands.filter((b) =>
    brandSearch.trim() ? b.name.toLowerCase().includes(brandSearch.trim().toLowerCase()) : true
  );

  const pushFiltersToUrl = (overrides: Record<string, string | number | boolean | undefined> = {}) => {
    const merged: Record<string, string> = {};
    const state: Record<string, string | number | boolean | undefined> = {
      keyword,
      make: makeId,
      model: modelId,
      year,
      engine: engineId,
      category: fixedCategorySlug ? undefined : categorySlug,
      brand: fixedBrandSlug ? undefined : brandSlug,
      part_type: partType,
      min_price: minPrice,
      max_price: maxPrice,
      rating: minRating,
      in_stock: inStock ? "1" : "",
      discount_only: discountOnly ? "1" : "",
      sort_by: sortBy,
      page: 1,
      ...overrides,
    };

    Object.entries(state).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== false) {
        merged[k] = String(v);
      }
    });

    const qs = new URLSearchParams(merged).toString();
    const basePath = fixedCategorySlug
      ? `/category/${fixedCategorySlug}`
      : fixedBrandSlug
        ? `/brand/${fixedBrandSlug}`
        : "/search";
    router.push(qs ? `${basePath}?${qs}` : basePath);
  };

  const resetAll = () => {
    setKeyword("");
    setMakeId("");
    setModelId("");
    setYear("");
    setEngineId("");
    if (!fixedCategorySlug) setCategorySlug("");
    if (!fixedBrandSlug) setBrandSlug("");
    setPartType("");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("");
    setInStock(false);
    setDiscountOnly(false);
    setSortBy("newest");
    setPage(1);
    const basePath = fixedCategorySlug
      ? `/category/${fixedCategorySlug}`
      : fixedBrandSlug
        ? `/brand/${fixedBrandSlug}`
        : "/search";
    router.push(basePath);
  };

  const heading =
    title ||
    meta?.active_category?.name ||
    meta?.active_brand?.name ||
    (keyword
      ? isArabic
        ? `نتائج البحث عن "${keyword}"`
        : `Search Results for "${keyword}"`
      : isArabic
        ? "كتالوج قطع الغيار"
        : "Auto Parts Catalog");

  // Active filter chips for quick removal
  const activeChips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (keyword) {
    activeChips.push({
      key: "keyword",
      label: `${isArabic ? "بحث" : "Search"}: "${keyword}"`,
      onRemove: () => {
        setKeyword("");
        pushFiltersToUrl({ keyword: "" });
      },
    });
  }
  if (makeId) {
    const mk = makes.find((m) => String(m.id) === String(makeId))?.name || makeId;
    activeChips.push({
      key: "vehicle",
      label: `${isArabic ? "المركبة" : "Vehicle"}: ${mk}${year ? ` ${year}` : ""}`,
      onRemove: () => {
        setMakeId("");
        setModelId("");
        setYear("");
        setEngineId("");
        pushFiltersToUrl({ make: "", model: "", year: "", engine: "" });
      },
    });
  }
  if (!fixedBrandSlug && brandSlug) {
    const br = facetBrands.find((b) => b.slug === brandSlug)?.name || brandSlug;
    activeChips.push({
      key: "brand",
      label: `${isArabic ? "الماركة" : "Brand"}: ${br}`,
      onRemove: () => {
        setBrandSlug("");
        pushFiltersToUrl({ brand: "" });
      },
    });
  }
  if (partType) {
    activeChips.push({
      key: "part_type",
      label: `${isArabic ? "النوع" : "Type"}: ${partType}`,
      onRemove: () => {
        setPartType("");
        pushFiltersToUrl({ part_type: "" });
      },
    });
  }
  if (minPrice || maxPrice) {
    activeChips.push({
      key: "price",
      label: `${isArabic ? "السعر" : "Price"}: ${minPrice || priceBounds.min} – ${maxPrice || priceBounds.max} ${bootstrap?.currency?.code || "BDT"}`,
      onRemove: () => {
        setMinPrice("");
        setMaxPrice("");
        pushFiltersToUrl({ min_price: "", max_price: "" });
      },
    });
  }
  if (minRating) {
    activeChips.push({
      key: "rating",
      label: `${minRating}★+`,
      onRemove: () => {
        setMinRating("");
        pushFiltersToUrl({ rating: "" });
      },
    });
  }
  if (inStock) {
    activeChips.push({
      key: "in_stock",
      label: isArabic ? "متوفر فقط" : "In Stock Only",
      onRemove: () => {
        setInStock(false);
        pushFiltersToUrl({ in_stock: "" });
      },
    });
  }
  if (discountOnly) {
    activeChips.push({
      key: "discount_only",
      label: isArabic ? "عروض وخصومات" : "On Sale",
      onRemove: () => {
        setDiscountOnly(false);
        pushFiltersToUrl({ discount_only: "" });
      },
    });
  }

  const sliderMax = Math.max(priceBounds.max, 100);
  const currentMaxSlider = maxPrice ? Math.min(Number(maxPrice), sliderMax) : sliderMax;

  const FilterPanel = (
    <div className="space-y-4">
      {/* 1. Subcategories / Related Categories / Browse Pillars */}
      <SidebarAccordion
        title={
          subcategories.length > 0
            ? isArabic
              ? "الأقسام الفرعية"
              : "Subcategories"
            : relatedCategories.length > 0
              ? isArabic
                ? "أقسام ذات صلة"
                : "Related Categories"
              : isArabic
                ? "تصفح الأقسام"
                : "Categories"
        }
        defaultOpen={true}
      >
        <div className="max-h-60 space-y-1 overflow-y-auto pe-1">
          {(subcategories.length > 0
            ? subcategories
            : relatedCategories.length > 0
              ? relatedCategories
              : facetCategories
          ).map((cat) => {
            const isCurrent = (fixedCategorySlug || categorySlug) === cat.slug;
            return (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                onClick={() => setMobileFilterOpen(false)}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                  isCurrent
                    ? "bg-[var(--sg-red)] text-white"
                    : "text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] hover:text-[var(--sg-red)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {(cat.icon || cat.banner) && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={cat.icon || cat.banner || ""}
                      alt={cat.name}
                      className="h-6 w-6 shrink-0 rounded-md border border-[var(--sg-border)] bg-white object-cover"
                    />
                  )}
                  <span className="truncate">{cat.name}</span>
                </span>
                {typeof cat.products_count === "number" && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      isCurrent ? "bg-white/20 text-white" : "bg-[var(--sg-surface)] text-[var(--sg-muted)]"
                    }`}
                  >
                    {cat.products_count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </SidebarAccordion>

      {/* 3. Interactive Price Range (Slider + Inputs + Presets) */}
      <SidebarAccordion
        title={`${isArabic ? "نطاق السعر" : "Price Range"} (${bootstrap?.currency?.code || "BDT"})`}
        defaultOpen={true}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--sg-muted)]">
            <span>
              {priceBounds.min} {bootstrap?.currency?.code || "BDT"}
            </span>
            <span className="font-extrabold text-[var(--sg-red)]">
              {isArabic
                ? `حتى ${currentMaxSlider} ${bootstrap?.currency?.symbol || "৳"}`
                : `Up to ${currentMaxSlider} ${bootstrap?.currency?.code || "BDT"}`}
            </span>
          </div>
          <input
            type="range"
            min={priceBounds.min}
            max={sliderMax}
            value={currentMaxSlider}
            onChange={(e) => setMaxPrice(e.target.value)}
            onMouseUp={() => pushFiltersToUrl({ min_price: minPrice, max_price: maxPrice })}
            onTouchEnd={() => pushFiltersToUrl({ min_price: minPrice, max_price: maxPrice })}
            className="h-1.5 w-full cursor-pointer accent-[var(--sg-red)]"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              min={0}
              placeholder={`${isArabic ? "من" : "Min"} (${priceBounds.min})`}
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
            />
            <Input
              type="number"
              min={0}
              placeholder={`${isArabic ? "إلى" : "Max"} (${sliderMax})`}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: isArabic ? "< 5,000" : "Under 5,000", min: "", max: "5000" },
              { label: "5,000–25,000", min: "5000", max: "25000" },
              {
                label: `25,000+ ${bootstrap?.currency?.code || "BDT"}`,
                min: "25000",
                max: "",
              },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMinPrice(preset.min);
                  setMaxPrice(preset.max);
                  pushFiltersToUrl({ min_price: preset.min, max_price: preset.max });
                }}
                className="rounded-md border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2 py-1 text-[10px] font-bold text-[var(--sg-ink-2)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => pushFiltersToUrl({ min_price: minPrice, max_price: maxPrice })}
          >
            {isArabic ? "تطبيق السعر" : "Apply Price"}
          </Button>
        </div>
      </SidebarAccordion>

      {/* 4. Brands with Search & Counts */}
      {!fixedBrandSlug && (
        <SidebarAccordion title={isArabic ? "الماركات" : "Brands"} defaultOpen={true}>
          <div className="space-y-2">
            <Input
              value={brandSearch}
              onChange={(e) => setBrandSearch(e.target.value)}
              placeholder={isArabic ? "ابحث عن ماركة..." : "Search brand..."}
              className="h-8 text-xs"
            />
            <div className="max-h-48 space-y-1 overflow-y-auto pe-1">
              {filteredBrands.map((b) => {
                const selected = brandSlug === b.slug;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      const next = selected ? "" : b.slug;
                      setBrandSlug(next);
                      pushFiltersToUrl({ brand: next });
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs transition cursor-pointer ${
                      selected
                        ? "bg-red-50 font-extrabold text-[var(--sg-red)]"
                        : "font-medium text-[var(--sg-ink)] hover:bg-[var(--sg-surface)]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                          selected ? "border-[var(--sg-red)] bg-[var(--sg-red)] text-white" : "border-[var(--sg-border)]"
                        }`}
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="truncate">{b.name}</span>
                    </span>
                    <span className="text-[10px] font-bold text-[var(--sg-muted)]">
                      ({b.products_count ?? 0})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </SidebarAccordion>
      )}

      {/* 5. Product Tier */}
      <SidebarAccordion title={isArabic ? "فئة المنتج" : "Product Tier"} defaultOpen={true}>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPartType("");
              pushFiltersToUrl({ part_type: "" });
            }}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              !partType
                ? "border-[var(--sg-red)] bg-[var(--sg-red)] text-white"
                : "border-[var(--sg-border)] bg-white text-[var(--sg-ink)] hover:border-[var(--sg-black)]"
            }`}
          >
            {isArabic ? "الكل" : "All"}
          </button>
          {(facetPartTypes.length > 0
            ? facetPartTypes
            : [
                { value: "Official", label: "Official Brand", count: 0 },
                { value: "Premium", label: "Premium", count: 0 },
                { value: "Best Value", label: "Best Value", count: 0 },
              ]
          ).map((pt) => {
            const active = partType.toLowerCase() === pt.value.toLowerCase();
            return (
              <button
                key={pt.value}
                type="button"
                onClick={() => {
                  const next = active ? "" : pt.value;
                  setPartType(next);
                  pushFiltersToUrl({ part_type: next });
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "border-[var(--sg-red)] bg-[var(--sg-red)] text-white"
                    : "border-[var(--sg-border)] bg-white text-[var(--sg-ink)] hover:border-[var(--sg-black)]"
                }`}
              >
                {pt.label} {pt.count > 0 ? `(${pt.count})` : ""}
              </button>
            );
          })}
        </div>
      </SidebarAccordion>

      {/* 6. Minimum Rating */}
      <SidebarAccordion title={isArabic ? "تقييم العملاء" : "Customer Rating"} defaultOpen={false}>
        <div className="space-y-1.5">
          {["4", "3"].map((stars) => {
            const active = minRating === stars;
            return (
              <button
                key={stars}
                type="button"
                onClick={() => {
                  const next = active ? "" : stars;
                  setMinRating(next);
                  pushFiltersToUrl({ rating: next });
                }}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "border-[var(--sg-red)] bg-red-50 text-[var(--sg-red)]"
                    : "border-[var(--sg-border)] bg-white text-[var(--sg-ink)] hover:bg-[var(--sg-surface)]"
                }`}
              >
                <span className="inline-flex items-center gap-1 text-amber-500">
                  {Array.from({ length: Number(stars) }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-amber-400" />
                  ))}
                  <span className="ms-1 text-[var(--sg-ink)]">{isArabic ? "فأعلى" : "& Up"}</span>
                </span>
              </button>
            );
          })}
        </div>
      </SidebarAccordion>

      {/* 7. Availability & Deals */}
      <SidebarAccordion title={isArabic ? "التوفر والعروض" : "Availability & Deals"} defaultOpen={true}>
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-xs font-bold text-[var(--sg-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => {
                setInStock(e.target.checked);
                pushFiltersToUrl({ in_stock: e.target.checked ? "1" : "" });
              }}
              className="h-4 w-4 accent-[var(--sg-red)]"
            />
            {isArabic ? "المتوفر في المخزون فقط" : "In Stock Only"}
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-[var(--sg-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={discountOnly}
              onChange={(e) => {
                setDiscountOnly(e.target.checked);
                pushFiltersToUrl({ discount_only: e.target.checked ? "1" : "" });
              }}
              className="h-4 w-4 accent-[var(--sg-red)]"
            />
            <span className="inline-flex items-center gap-1">
              <Tag className="h-3.5 w-3.5 text-[var(--sg-red)]" />
              {isArabic ? "عروض وخصومات فقط" : "On Sale / Deals Only"}
            </span>
          </label>
        </div>
      </SidebarAccordion>

      <Button type="button" variant="ghost" size="sm" className="w-full" onClick={resetAll}>
        <RotateCcw className="h-3.5 w-3.5" />
        {isArabic ? "إعادة ضبط جميع الفلاتر" : "Reset All Filters"}
      </Button>
    </div>
  );

  return (
    <div className="bg-[var(--sg-surface)] py-6 sm:py-8">
      <div className="sg-container">
        {/* Breadcrumb Trail */}
        <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--sg-muted)]">
          <Link href="/" className="inline-flex items-center gap-1 hover:text-[var(--sg-red)]">
            <Home className="h-3.5 w-3.5" />
            <span>{isArabic ? "الرئيسية" : "Home"}</span>
          </Link>
          {breadcrumbs.length > 0 ? (
            breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  <DirChevron className="h-3.5 w-3.5 text-[var(--sg-subtle)]" />
                  {isLast ? (
                    <span className="font-extrabold text-[var(--sg-black)]">{crumb.name}</span>
                  ) : (
                    <Link href={`/category/${crumb.slug}`} className="hover:text-[var(--sg-red)]">
                      {crumb.name}
                    </Link>
                  )}
                </React.Fragment>
              );
            })
          ) : (
            <>
              <DirChevron className="h-3.5 w-3.5 text-[var(--sg-subtle)]" />
              <span className="font-extrabold text-[var(--sg-black)]">{heading}</span>
            </>
          )}
        </nav>

        {/* Category / Search Hero Header Card */}
        <div className="mb-5 rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3.5">
              {(meta?.active_category?.icon || meta?.active_category?.banner) && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={meta.active_category.icon || meta.active_category.banner || ""}
                  alt={heading}
                  className="h-14 w-14 shrink-0 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] object-cover"
                />
              )}
              {!meta?.active_category && meta?.active_brand?.logo && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={meta.active_brand.logo}
                  alt={meta.active_brand.name}
                  className="h-14 w-32 shrink-0 rounded-xl border border-[var(--sg-border)] bg-white p-1.5 object-contain"
                />
              )}
              <div>
                <h1 className="text-xl font-black text-[var(--sg-black)] sm:text-2xl">{heading}</h1>
                <p className="mt-0.5 text-xs text-[var(--sg-muted)]">
                  {subtitle ||
                    (isArabic
                      ? `تم العثور على ${meta?.total ?? 0} قطعة غيار متوافقة`
                      : `Showing ${meta?.total ?? 0} verified products`)}
                </p>
              </div>
            </div>

            {/* Inline Search-Within-Category + Sort + View Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-56 sm:flex-none">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && pushFiltersToUrl({ keyword })}
                  placeholder={isArabic ? "بحث داخل القسم / SKU..." : "Filter by SKU / name..."}
                  className="h-9 w-full rounded-lg border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-3 pe-8 text-xs focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => pushFiltersToUrl({ keyword })}
                  aria-label="Filter within category"
                  className="absolute end-2 top-1/2 -translate-y-1/2 text-[var(--sg-muted)] hover:text-[var(--sg-red)] cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="lg:hidden"
                onClick={() => setMobileFilterOpen(true)}
              >
                <Filter className="h-4 w-4" />
                {isArabic ? "الفلاتر" : "Filters"}
              </Button>

              <Select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  pushFiltersToUrl({ sort_by: e.target.value });
                }}
                className="h-9 w-44 text-xs"
              >
                <option value="newest">{isArabic ? "الأحدث أولاً" : "Newest First"}</option>
                <option value="best-selling">{isArabic ? "الأكثر مبيعاً" : "Best Selling"}</option>
                <option value="price-asc">{isArabic ? "السعر: من الأقل" : "Price: Low to High"}</option>
                <option value="price-desc">{isArabic ? "السعر: من الأعلى" : "Price: High to Low"}</option>
                <option value="top-rated">{isArabic ? "الأعلى تقييماً" : "Top Rated"}</option>
                <option value="discount">{isArabic ? "أعلى خصم" : "Biggest Discount"}</option>
              </Select>

              <div className="hidden items-center rounded-lg border border-[var(--sg-border)] p-0.5 sm:flex">
                <button
                  type="button"
                  aria-label="Grid view"
                  onClick={() => setViewMode("grid")}
                  className={`rounded-md p-1.5 cursor-pointer ${
                    viewMode === "grid" ? "bg-[var(--sg-black)] text-white" : "text-[var(--sg-muted)]"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="List view"
                  onClick={() => setViewMode("list")}
                  className={`rounded-md p-1.5 cursor-pointer ${
                    viewMode === "list" ? "bg-[var(--sg-black)] text-white" : "text-[var(--sg-muted)]"
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Subcategories Strip (when current category has direct children) */}
          {subcategories.length > 0 && (
            <div className="mt-4 border-t border-[var(--sg-border)] pt-4">
              <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                <Layers className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                <span>{isArabic ? "تصفح الأقسام الفرعية" : "Shop Subcategories"}</span>
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                {subcategories.map((sub) => (
                  <Link
                    key={sub.id}
                    href={`/category/${sub.slug}`}
                    className="group flex shrink-0 items-center gap-2.5 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/60 px-3 py-2 transition hover:border-[var(--sg-red)] hover:bg-white"
                  >
                    {(sub.icon || sub.banner) && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={sub.icon || sub.banner || ""}
                        alt={sub.name}
                        className="h-9 w-9 rounded-lg border border-[var(--sg-border)] bg-white object-cover"
                      />
                    )}
                    <div>
                      <div className="text-xs font-extrabold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)] whitespace-nowrap">
                        {sub.name}
                      </div>
                      <div className="text-[10px] font-semibold text-[var(--sg-muted)]">
                        {sub.products_count ?? 0} {isArabic ? "منتج" : "items"}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Related / Sibling Categories Strip */}
          {relatedCategories.length > 0 && (
            <div className="mt-4 border-t border-[var(--sg-border)] pt-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                  <span>{isArabic ? "أقسام مشابهة وذات صلة" : "Related Categories"}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => relatedScrollRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                    aria-label="Scroll related categories left"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--sg-border)] bg-white text-[var(--sg-ink)] transition hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => relatedScrollRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                    aria-label="Scroll related categories right"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--sg-border)] bg-white text-[var(--sg-ink)] transition hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div
                ref={relatedScrollRef}
                className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar scroll-smooth overscroll-contain"
              >
                {relatedCategories.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/category/${rel.slug}`}
                    className="group flex shrink-0 items-center gap-2.5 rounded-xl border border-[var(--sg-border)] bg-white px-3 py-2 transition hover:border-[var(--sg-red)] hover:shadow-xs"
                  >
                    {(rel.icon || rel.banner) && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={rel.icon || rel.banner || ""}
                        alt={rel.name}
                        className="h-8 w-8 rounded-lg border border-[var(--sg-border)] bg-[var(--sg-surface)] object-cover"
                      />
                    )}
                    <div>
                      <div className="text-xs font-bold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)] whitespace-nowrap">
                        {rel.name}
                      </div>
                      <div className="text-[10px] text-[var(--sg-muted)]">
                        {rel.products_count ?? 0} {isArabic ? "منتج" : "items"}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active Filter Chips Bar */}
        {activeChips.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[var(--sg-muted)]">
              {isArabic ? "الفلاتر النشطة:" : "Active filters:"}
            </span>
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sg-red)]/30 bg-red-50 px-3 py-1 text-xs font-bold text-[var(--sg-red)]"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label}`}
                  className="rounded-full p-0.5 hover:bg-[var(--sg-red)] hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={resetAll}
              className="text-xs font-extrabold text-[var(--sg-ink-2)] underline hover:text-[var(--sg-red)] cursor-pointer"
            >
              {isArabic ? "مسح الكل" : "Clear all"}
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Desktop Collapsible Filters Sidebar */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-28 rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between border-b border-[var(--sg-border)] pb-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--sg-black)]">
                  <SlidersHorizontal className="h-4 w-4 text-[var(--sg-red)]" />
                  <span>{isArabic ? "تصفية المنتجات" : "Filter Products"}</span>
                </div>
                {activeChips.length > 0 && (
                  <button
                    type="button"
                    onClick={resetAll}
                    className="text-[11px] font-bold text-[var(--sg-red)] hover:underline cursor-pointer"
                  >
                    {isArabic ? "إعادة ضبط" : "Reset"}
                  </button>
                )}
              </div>
              {FilterPanel}
            </div>
          </aside>

          {/* Product Results Grid / List */}
          <div className="lg:col-span-9">
            {isLoading ? (
              <ProductGridSkeleton count={8} />
            ) : products.length === 0 ? (
              <EmptyState
                title={isArabic ? "لا توجد منتجات مطابقة لبحثك" : "No matching products found"}
                description={
                  isArabic
                    ? "جرّب إزالة بعض الفلاتر أو استكشاف الأقسام ذات الصلة أعلاه."
                    : "Try clearing one or more filters or browsing one of the related categories above."
                }
                action={<Button onClick={resetAll}>{isArabic ? "عرض جميع القطع" : "Clear Filters"}</Button>}
              />
            ) : (
              <>
                {viewMode === "grid" ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {products.map((product) => (
                      <EcomerceNextProductCard key={product.id} product={product} />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {products.map((product) => (
                      <ProductListCard key={product.id} product={product} isArabic={isArabic} />
                    ))}
                  </div>
                )}

                {meta && (
                  <PaginationBar
                    currentPage={meta.current_page}
                    lastPage={meta.last_page}
                    onPageChange={(p) => {
                      setPage(p);
                      pushFiltersToUrl({ page: p });
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileFilterOpen(false)} />
          <div className="absolute inset-y-0 start-0 w-80 max-w-[90vw] overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--sg-border)] pb-3">
              <span className="font-extrabold">{isArabic ? "تصفية النتائج" : "Filters"}</span>
              <button type="button" onClick={() => setMobileFilterOpen(false)} className="cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            {FilterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
