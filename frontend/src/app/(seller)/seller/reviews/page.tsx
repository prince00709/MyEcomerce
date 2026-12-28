"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, Printer, RotateCcw, Search, Star } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerReviewRow {
  id: number;
  product_name: string;
  product_slug?: string | null;
  customer_name: string;
  rating: number;
  comment: string;
  status: boolean;
  created_at: string;
}

export default function SellerReviewsPage() {
  const [search, setSearch] = useState("");
  const [starFilter, setStarFilter] = useState<number>(0);
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "lowest">("newest");

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["seller-reviews"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerReviewRow[]>>("/seller/reviews")).data.data || [],
  });

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    return reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
  }, [reviews]);

  const distribution = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((stars) => {
        const count = reviews.filter((r) => r.rating === stars).length;
        const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
        return { stars, count, pct };
      }),
    [reviews]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = reviews.filter((r) => {
      if (starFilter > 0 && r.rating !== starFilter) return false;
      if (!q) return true;
      return `${r.product_name} ${r.customer_name} ${r.comment}`.toLowerCase().includes(q);
    });
    if (sortBy === "highest") return [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === "lowest") return [...list].sort((a, b) => a.rating - b.rating);
    return list;
  }, [reviews, search, starFilter, sortBy]);

  const handleExportCsv = () => {
    if (!filtered.length) return void notifyError(tr("No reviews to export."));
    downloadCsv(
      `seller-reviews-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Product"), tr("Customer"), tr("Rating"), tr("Comment"), tr("Date")],
      filtered.map((r) => [r.product_name, r.customer_name, r.rating, r.comment, r.created_at])
    );
    void notifySuccess(tr("Reviews CSV downloaded"));
  };

  const handlePrint = () => {
    if (!filtered.length) return void notifyError(tr("No reviews to print."));
    printTableReport({
      title: tr("Customer Reviews & Ratings Report"),
      kpis: [
        { label: tr("Total Reviews"), value: reviews.length },
        { label: tr("Average Rating"), value: `${avgRating.toFixed(1)} ★` },
        { label: tr("5-Star Reviews"), value: distribution[0].count },
      ],
      headers: [tr("Product"), tr("Customer"), tr("Rating"), tr("Comment"), tr("Date")],
      rows: filtered.map((r) => [r.product_name, r.customer_name, `${r.rating} ★`, r.comment, r.created_at]),
    });
  };

  if (isLoading) return <TableSkeleton rows={5} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Reviews & Ratings")}
        subtitle={tr("Track shopper satisfaction, star breakdowns, and verified feedback across your products.")}
        badge={`${avgRating.toFixed(1)} ★`}
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Printer className="h-3.5 w-3.5" /> {tr("Print")}
            </button>
            <button type="button" onClick={handleExportCsv} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Download className="h-3.5 w-3.5" /> {tr("CSV")}
            </button>
          </div>
        }
      />

      {/* Rating Breakdown Card */}
      <div className="admin-card grid gap-5 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 md:grid-cols-12">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-5 text-center md:col-span-4">
          <p className="text-4xl font-black text-[var(--admin-ink)] tabular-nums">{avgRating.toFixed(1)}</p>
          <div className="mt-2 flex items-center gap-0.5 text-amber-400">
            {[1, 2, 3, 4, 5].map((i) => (
              <Star key={i} className={`h-4 w-4 ${i <= Math.round(avgRating) ? "fill-current" : "opacity-30"}`} />
            ))}
          </div>
          <p className="mt-1.5 text-xs font-semibold text-[var(--admin-muted)]">
            {reviews.length} {tr("verified product reviews")}
          </p>
        </div>

        <div className="flex flex-col justify-center space-y-2 md:col-span-8">
          {distribution.map((row) => (
            <button
              key={row.stars}
              type="button"
              onClick={() => setStarFilter((prev) => (prev === row.stars ? 0 : row.stars))}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1 text-xs transition ${
                starFilter === row.stars ? "bg-[var(--admin-accent-soft)]" : "hover:bg-[var(--admin-bg)]"
              }`}
            >
              <span className="flex w-12 shrink-0 items-center gap-1 font-bold text-[var(--admin-ink)]">
                {row.stars} <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--admin-bg)]">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${row.pct}%` }} />
              </div>
              <span className="w-16 shrink-0 text-end font-mono text-[11px] text-[var(--admin-muted)] tabular-nums">
                {row.count} ({row.pct}%)
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="admin-card flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search by product, buyer name, or review text...")}
            className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-10 pe-3 text-xs text-[var(--admin-ink)] outline-none"
          />
        </div>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]">
          <option value="newest">{tr("Newest First")}</option>
          <option value="highest">{tr("Highest Rating")}</option>
          <option value="lowest">{tr("Lowest Rating")}</option>
        </select>
        {(search || starFilter > 0 || sortBy !== "newest") && (
          <button type="button" onClick={() => { setSearch(""); setStarFilter(0); setSortBy("newest"); }} className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] px-3 text-xs font-bold text-[var(--admin-muted)]">
            <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] py-14 text-center">
          <Star className="mx-auto h-10 w-10 text-[var(--admin-muted)] opacity-45" />
          <p className="mt-2.5 text-sm font-bold text-[var(--admin-ink)]">{tr("No product reviews match your filter")}</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((r) => (
            <div key={r.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--admin-ink)]">{r.product_name}</p>
                  <p className="text-[11px] text-[var(--admin-muted)]">{r.customer_name} · {r.created_at}</p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 text-amber-400">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className={`h-3.5 w-3.5 ${i <= r.rating ? "fill-current" : "opacity-25"}`} />
                  ))}
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--admin-ink)]">{r.comment}</p>
              {r.product_slug && (
                <div className="border-t border-[var(--admin-line)] pt-2.5">
                  <Link href={`/product/${r.product_slug}`} target="_blank" className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--admin-accent-strong)] hover:underline">
                    <ExternalLink className="h-3 w-3" /> {tr("View Product Page")}
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
