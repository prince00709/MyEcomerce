"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Boxes, Filter, Package, Search, SlidersHorizontal, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button, EmptyState, Select } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

interface WholesaleSearchMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

function WholesaleCatalogContent() {
  const { bootstrap, isFeatureEnabled } = useApp();
  const wholesaleEnabled = isFeatureEnabled("wholesale");

  const [searchInput, setSearchInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [sort, setSort] = useState("newest");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["storefront-wholesale", keyword, category, brand, sort, inStockOnly, page],
    enabled: wholesaleEnabled,
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<ProductCardItem[]>>("/products/search", {
        params: {
          wholesale: 1,
          keyword: keyword || undefined,
          category: category || undefined,
          brand: brand || undefined,
          sort,
          in_stock: inStockOnly ? 1 : undefined,
          page,
          per_page: 20,
        },
      });
      return res.data;
    },
  });

  const products = useMemo(() => data?.data || [], [data?.data]);
  const meta = data?.meta as WholesaleSearchMeta | undefined;
  const categories = bootstrap?.all_mega_categories || bootstrap?.mega_categories || [];
  const brands = bootstrap?.brands || [];

  if (!wholesaleEnabled) {
    return (
      <div className="sg-container py-16">
        <EmptyState
          title={tr("Wholesale Catalog Unavailable")}
          description={tr("Wholesale ordering is currently disabled. Browse our retail catalog instead.")}
          action={
            <Link href="/search">
              <Button>{tr("Browse All Products")}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const hasFilters = Boolean(keyword || category || brand || inStockOnly);

  const resetFilters = () => {
    setSearchInput("");
    setKeyword("");
    setCategory("");
    setBrand("");
    setSort("newest");
    setInStockOnly(false);
    setPage(1);
  };

  return (
    <div className="bg-[var(--sg-surface)] pb-14">
      {/* Hero Header */}
      <section className="border-b border-[var(--sg-border)] bg-white">
        <div className="sg-container py-8 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sg-red)]/10 px-3 py-1 text-xs font-extrabold text-[var(--sg-red)]">
                <Boxes className="h-3.5 w-3.5" />
                {tr("Bulk & Wholesale Pricing")}
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-[var(--sg-black)] sm:text-3xl">
                {tr("Wholesale Products")}
              </h1>
              <p className="max-w-2xl text-sm text-[var(--sg-muted)]">
                {tr(
                  "Save automatically when ordering at or above each item's minimum tier quantity. Open any product to compare volume tiers and add bulk quantities directly to cart."
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isFeatureEnabled("quick_order") && (
                <Link
                  href="/quick-order"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-4 text-xs font-bold text-[var(--sg-ink)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
                >
                  <Package className="h-4 w-4 text-[var(--sg-red)]" />
                  {tr("Quick Order by SKU")}
                </Link>
              )}
              {isFeatureEnabled("b2b_rfq") && (
                <Link
                  href="/rfq"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white hover:opacity-90"
                >
                  {tr("Request Custom Quote")}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="sg-container pt-6 space-y-6">
        {/* Filter Bar */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setKeyword(searchInput.trim());
                setPage(1);
              }}
              className="relative lg:col-span-4"
            >
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sg-muted)]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (e.target.value === "") {
                    setKeyword("");
                    setPage(1);
                  }
                }}
                placeholder={tr("Search wholesale products, SKU, or OEM...")}
                className="h-10 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-9 pe-8 text-xs font-medium text-[var(--sg-ink)] focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setKeyword("");
                    setPage(1);
                  }}
                  aria-label={tr("Clear search")}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[var(--sg-muted)] hover:text-[var(--sg-black)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </form>

            <div className="lg:col-span-3">
              <Select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="h-10 text-xs"
              >
                <option value="">{tr("All Categories")}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="lg:col-span-2">
              <Select
                value={brand}
                onChange={(e) => {
                  setBrand(e.target.value);
                  setPage(1);
                }}
                className="h-10 text-xs"
              >
                <option value="">{tr("All Brands")}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="lg:col-span-3 flex items-center gap-2">
              <Select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="h-10 flex-1 text-xs"
              >
                <option value="newest">{tr("Newest First")}</option>
                <option value="popular">{tr("Most Popular")}</option>
                <option value="price_asc">{tr("Price: Low to High")}</option>
                <option value="price_desc">{tr("Price: High to Low")}</option>
              </Select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sg-border)] pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 font-semibold text-[var(--sg-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => {
                    setInStockOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-[var(--sg-border)] text-[var(--sg-red)]"
                />
                {tr("In Stock Only")}
              </label>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--sg-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--sg-ink)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] cursor-pointer"
                >
                  <Filter className="h-3 w-3" />
                  {tr("Reset Filters")}
                </button>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sg-muted)]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {tr("{n} wholesale product(s)", { n: meta?.total ?? products.length })}
            </span>
          </div>
        </div>

        {/* Product Grid */}
        {isLoading ? (
          <ProductGridSkeleton count={8} />
        ) : isError ? (
          <EmptyState
            title={tr("Could not load wholesale catalog")}
            action={<Button onClick={() => refetch()}>{tr("Retry")}</Button>}
          />
        ) : products.length === 0 ? (
          <EmptyState
            title={tr("No wholesale products found")}
            description={
              hasFilters
                ? tr("Try clearing your search or category filter.")
                : tr("Wholesale products will appear here once published.")
            }
            action={
              hasFilters ? (
                <Button onClick={resetFilters}>{tr("Clear Filters")}</Button>
              ) : (
                <Link href="/search">
                  <Button variant="outline">{tr("Browse Retail Catalog")}</Button>
                </Link>
              )
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {products.map((item) => (
              <EcomerceNextProductCard key={item.id} product={item} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {meta && meta.last_page > 1 && (
          <div className="flex items-center justify-between rounded-2xl border border-[var(--sg-border)] bg-white px-4 py-3 text-xs">
            <span className="text-[var(--sg-muted)]">
              {tr("Page")} <strong className="text-[var(--sg-black)]">{meta.current_page}</strong> / {meta.last_page}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {tr("Prev")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
              >
                {tr("Next")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function WholesalePage() {
  return (
    <Suspense fallback={<div className="sg-container py-10"><ProductGridSkeleton count={8} /></div>}>
      <WholesaleCatalogContent />
    </Suspense>
  );
}
