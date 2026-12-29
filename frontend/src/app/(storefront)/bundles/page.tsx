"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Layers, Search, Sparkles, Tag, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button, EmptyState, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export interface BundleCardItem {
  id: number;
  name: string;
  slug: string;
  thumbnail: string;
  category?: { id: number; name: string; slug: string } | null;
  pricing_mode: "fixed" | "sum_slots";
  deal_type: string;
  featured: boolean;
  slots_count: number;
  price: number;
  price_formatted: string;
  standalone_total: number;
  standalone_total_formatted: string;
  real_savings: number;
  real_savings_formatted: string;
  savings_pct: number;
  has_savings: boolean;
  in_stock: boolean;
}

function BundlesListingContent() {
  const { bootstrap, isFeatureEnabled } = useApp();
  const enabled = isFeatureEnabled("products.groups");

  const [searchInput, setSearchInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["storefront-bundles", keyword, category, sort, page],
    enabled,
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<BundleCardItem[]>>("/bundles", {
          params: {
            keyword: keyword || undefined,
            category: category || undefined,
            sort,
            page,
            per_page: 12,
          },
        })
      ).data,
  });

  const bundles = useMemo(() => data?.data || [], [data?.data]);
  const meta = data?.meta as { current_page: number; last_page: number; total: number } | undefined;
  const categories = bootstrap?.all_mega_categories || bootstrap?.mega_categories || [];

  if (!enabled) {
    return (
      <div className="sg-container py-16">
        <EmptyState
          title={tr("Bundles Unavailable")}
          description={tr("Group product bundles are currently disabled.")}
          action={
            <Link href="/search">
              <Button>{tr("Browse All Products")}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="bg-[var(--sg-surface)] pb-14">
      <section className="border-b border-[var(--sg-border)] bg-white">
        <div className="sg-container py-8 sm:py-10">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sg-red)]/10 px-3 py-1 text-xs font-extrabold text-[var(--sg-red)]">
              <Layers className="h-3.5 w-3.5" />
              {tr("Curated Value Bundles")}
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--sg-black)] sm:text-3xl">
              {tr("Bundle Deals & Group Products")}
            </h1>
            <p className="max-w-2xl text-sm text-[var(--sg-muted)]">
              {tr("Customize each slot with your preferred products and variants, and save automatically compared to buying items separately.")}
            </p>
          </div>
        </div>
      </section>

      <div className="sg-container pt-6 space-y-6">
        <div className="grid gap-3 rounded-2xl border border-[var(--sg-border)] bg-white p-4 sm:grid-cols-2 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setKeyword(searchInput.trim());
              setPage(1);
            }}
            className="relative lg:col-span-5"
          >
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sg-muted)]" />
            <input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (e.target.value === "") {
                  setKeyword("");
                  setPage(1);
                }
              }}
              placeholder={tr("Search bundles...")}
              className="h-10 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-9 pe-8 text-xs font-medium focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setKeyword("");
                  setPage(1);
                }}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[var(--sg-muted)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          <div className="lg:col-span-4">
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

          <div className="lg:col-span-3">
            <Select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="h-10 text-xs"
            >
              <option value="newest">{tr("Featured & Newest")}</option>
              <option value="price_asc">{tr("Price: Low to High")}</option>
              <option value="price_desc">{tr("Price: High to Low")}</option>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <ProductGridSkeleton count={6} />
        ) : isError ? (
          <EmptyState title={tr("Could not load bundles")} action={<Button onClick={() => refetch()}>{tr("Retry")}</Button>} />
        ) : bundles.length === 0 ? (
          <EmptyState
            title={tr("No bundles available yet")}
            description={tr("Check back soon for new curated bundles.")}
            action={
              <Link href="/search">
                <Button variant="outline">{tr("Browse All Products")}</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {bundles.map((b) => (
              <Link
                key={b.id}
                href={`/bundles/${b.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white transition hover:-translate-y-0.5 hover:border-[var(--sg-red)] hover:shadow-md"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--sg-surface)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={b.thumbnail}
                    alt={b.name}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/85 px-2.5 py-1 text-[10.5px] font-extrabold text-white">
                      <Layers className="h-3 w-3" /> {b.slots_count} {tr("Slots")}
                    </span>
                    {b.has_savings && b.savings_pct > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[10.5px] font-extrabold text-white">
                        <Sparkles className="h-3 w-3" /> {tr("Save")} {b.savings_pct}%
                      </span>
                    )}
                  </div>
                  {!b.in_stock && (
                    <span className="absolute end-3 top-3 rounded-full bg-rose-600 px-2.5 py-1 text-[10.5px] font-extrabold text-white">
                      {tr("Out of Stock")}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                  <div>
                    {b.category && (
                      <span className="text-[11px] font-bold text-[var(--sg-red)]">{b.category.name}</span>
                    )}
                    <h2 className="mt-0.5 line-clamp-2 text-base font-extrabold text-[var(--sg-black)] group-hover:text-[var(--sg-red)]">
                      {b.name}
                    </h2>
                  </div>

                  <div className="space-y-1.5 border-t border-[var(--sg-border)] pt-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-extrabold text-[var(--sg-red)]">{b.price_formatted}</span>
                      {b.has_savings && (
                        <span className="text-xs text-[var(--sg-muted)] line-through">
                          {b.standalone_total_formatted}
                        </span>
                      )}
                    </div>
                    {b.has_savings && (
                      <div className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        <Tag className="h-3 w-3" />
                        {tr("You save {amt} vs buying separately", { amt: b.real_savings_formatted })}
                      </div>
                    )}
                    <div className="pt-1 text-xs font-extrabold text-[var(--sg-black)] group-hover:text-[var(--sg-red)]">
                      {tr("Configure & Order Bundle")} →
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {meta && meta.last_page > 1 && (
          <div className="flex items-center justify-between rounded-2xl border border-[var(--sg-border)] bg-white px-4 py-3 text-xs">
            <span>
              {tr("Page")} <strong>{meta.current_page}</strong> / {meta.last_page}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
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

export default function BundlesPage() {
  return (
    <Suspense fallback={<div className="sg-container py-10"><ProductGridSkeleton count={6} /></div>}>
      <BundlesListingContent />
    </Suspense>
  );
}
