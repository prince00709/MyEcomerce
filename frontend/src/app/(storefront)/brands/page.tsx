"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, ChevronLeft, ChevronRight, Home, Search } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { CategorySkeleton } from "@/components/skeletons";
import { Input } from "@/components/ui/primitives";
import type { ApiResponse, BrandItem } from "@/types";

export default function BrandsPage() {
  const { isArabic } = useApp();
  const [filter, setFilter] = useState("");
  const [letter, setLetter] = useState<string>("ALL");

  const { data: brands = [], isLoading } = useQuery({
    queryKey: ["all-brands"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<BrandItem[]>>("/brands");
      return r.data.data || [];
    },
  });

  const letters = useMemo(() => {
    const set = new Set<string>();
    brands.forEach((b) => {
      const ch = b.name.trim().charAt(0).toUpperCase();
      if (ch) set.add(ch);
    });
    return Array.from(set).sort();
  }, [brands]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return brands.filter((b) => {
      const matchesQuery = !q || b.name.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q);
      const matchesLetter = letter === "ALL" || b.name.trim().charAt(0).toUpperCase() === letter;
      return matchesQuery && matchesLetter;
    });
  }, [brands, filter, letter]);

  const totalParts = useMemo(
    () => brands.reduce((sum, b) => sum + (b.products_count ?? 0), 0),
    [brands]
  );

  const DirChevron = isArabic ? ChevronLeft : ChevronRight;

  return (
    <div className="bg-[var(--sg-surface)] py-8 sm:py-10">
      <div className="sg-container">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs font-semibold text-[var(--sg-muted)]">
          <Link href="/" className="inline-flex items-center gap-1 hover:text-[var(--sg-red)]">
            <Home className="h-3.5 w-3.5" />
            <span>{isArabic ? "الرئيسية" : "Home"}</span>
          </Link>
          <DirChevron className="h-3.5 w-3.5 text-[var(--sg-subtle)]" />
          <span className="font-extrabold text-[var(--sg-black)]">
            {isArabic ? "تسوق بالماركة" : "Shop by Brand"}
          </span>
        </nav>

        {/* Header Banner */}
        <div className="mb-6 rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-[11px] font-extrabold text-[var(--sg-red)]">
                <Award className="h-3.5 w-3.5" />
                {isArabic
                  ? `${brands.length} مصنّع معتمد • ${totalParts} قطعة غيار`
                  : `${brands.length} Verified Brands • ${totalParts} Parts in Stock`}
              </span>
              <h1 className="mt-2 text-2xl font-black text-[var(--sg-black)] sm:text-3xl">
                {isArabic ? "تسوّق حسب الماركة والمصنّع الأصلي" : "Shop by Auto Parts Brand"}
              </h1>
              <p className="mt-1 text-sm text-[var(--sg-muted)]">
                {isArabic
                  ? "قطع غيار أصلية OEM وبدائل عالمية معتمدة من أشهر مصنّعي السيارات والقطع في العالم."
                  : "Browse genuine OEM and Tier-1 aftermarket manufacturers stocked across Riyadh, Jeddah & Dammam."}
              </p>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sg-muted)]" />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={isArabic ? "ابحث عن ماركة (مثال: Bosch, Toyota)..." : "Search brand (e.g. Bosch, Toyota)..."}
                className="ps-9"
              />
            </div>
          </div>

          {/* A-Z Alphabet Filter Bar */}
          {letters.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-[var(--sg-border)] pt-4">
              <button
                type="button"
                onClick={() => setLetter("ALL")}
                className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                  letter === "ALL"
                    ? "bg-[var(--sg-red)] text-white"
                    : "bg-[var(--sg-surface)] text-[var(--sg-ink)] hover:bg-black/10"
                }`}
              >
                {isArabic ? "الكل" : "ALL"} ({brands.length})
              </button>
              {letters.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setLetter(ch)}
                  className={`min-w-8 rounded-lg px-2 py-1 text-xs font-extrabold transition cursor-pointer ${
                    letter === ch
                      ? "bg-[var(--sg-black)] text-white"
                      : "bg-[var(--sg-surface)] text-[var(--sg-ink-2)] hover:bg-black/10"
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Brands Logo Grid */}
        {isLoading ? (
          <CategorySkeleton count={12} />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-10 text-center">
            <p className="text-sm font-bold text-[var(--sg-ink)]">
              {isArabic ? "لم يتم العثور على ماركات مطابقة" : "No brands matched your filter"}
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter("");
                setLetter("ALL");
              }}
              className="mt-3 text-xs font-extrabold text-[var(--sg-red)] underline cursor-pointer"
            >
              {isArabic ? "عرض جميع الماركات" : "Show all brands"}
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white shadow-xs">
            <div className="grid grid-cols-2 divide-x divide-y divide-[var(--sg-border)] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {filtered.map((brand) => (
                <Link
                  key={brand.id}
                  href={`/brand/${brand.slug}`}
                  className="group flex flex-col items-center justify-between bg-white p-5 text-center transition hover:bg-[var(--sg-surface)]/50"
                >
                  <div className="mb-3 flex h-24 w-full items-center justify-center rounded-xl border border-[var(--sg-border)]/70 bg-white p-3 transition group-hover:border-[var(--sg-red)] group-hover:shadow-sm">
                    {brand.logo ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={brand.logo}
                        alt={brand.name}
                        className="h-full max-h-16 max-w-full w-auto object-contain transition duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center rounded-lg bg-[var(--sg-surface)] px-2 text-center">
                        <span className="line-clamp-1 text-sm font-black uppercase tracking-wide text-[var(--sg-ink)]">
                          {brand.name}
                        </span>
                        <span className="mt-1 rounded bg-[var(--sg-red)]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--sg-red)]">
                          OEM / OES
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="w-full">
                    <div className="truncate text-sm font-extrabold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)]">
                      {brand.name}
                    </div>
                    <div className="mt-1.5 inline-flex items-center justify-center gap-1 rounded-full bg-[var(--sg-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--sg-muted)] group-hover:bg-red-50 group-hover:text-[var(--sg-red)]">
                      <span>
                        {brand.products_count ?? 0} {isArabic ? "قطعة غيار" : "parts"}
                      </span>
                      <ArrowRight
                        className={`h-3 w-3 ${isArabic ? "rotate-180" : ""}`}
                      />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
