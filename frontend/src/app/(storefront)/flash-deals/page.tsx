"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock, Flame, Search, Sparkles, Star, Tag } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { CategorySkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface FlashDealPublicCard {
  id: number;
  title: string;
  slug: string;
  banner?: string | null;
  background_color?: string;
  text_color?: string;
  featured?: boolean;
  start_date: number;
  end_date: number;
  products_count: number;
  max_discount_pct?: number | null;
  preview_images?: string[];
}

function CountdownPills({ endDate }: { endDate: number }) {
  const [rem, setRem] = useState<{ d: number; h: number; m: number; s: number } | null>(null);

  useEffect(() => {
    const tick = () => {
      const diff = Math.max(0, endDate - Math.floor(Date.now() / 1000));
      setRem({
        d: Math.floor(diff / 86400),
        h: Math.floor((diff % 86400) / 3600),
        m: Math.floor((diff % 3600) / 60),
        s: diff % 60,
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endDate]);

  if (!rem) return null;

  return (
    <div className="flex items-center gap-1 font-mono text-[11px] font-black text-white">
      <Clock className="me-0.5 h-3.5 w-3.5 text-amber-300" />
      {[
        { v: rem.d, u: "D" },
        { v: rem.h, u: "H" },
        { v: rem.m, u: "M" },
        { v: rem.s, u: "S" },
      ].map((x) => (
        <span key={x.u} className="rounded-lg bg-black/45 px-2 py-1 backdrop-blur-xs">
          {String(x.v).padStart(2, "0")}
          {x.u}
        </span>
      ))}
    </div>
  );
}

export default function FlashDealsPage() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "featured" | "ending">("all");

  const { data: deals = [], isLoading } = useQuery({
    queryKey: ["flash-deals"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<FlashDealPublicCard[]>>("/flash-deals");
      return r.data.data || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Math.floor(Date.now() / 1000);
    return deals.filter((d) => {
      if (q && !d.title.toLowerCase().includes(q)) return false;
      if (filter === "featured" && !d.featured) return false;
      if (filter === "ending" && d.end_date - now > 86400 * 3) return false;
      return true;
    });
  }, [deals, search, filter]);

  return (
    <div className="min-h-screen bg-[var(--sg-surface)] pb-16">
      {/* Editorial Hero Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-rose-950 to-slate-900 py-12 text-white sm:py-16">
        <div className="pointer-events-none absolute -end-20 -top-20 h-72 w-72 rounded-full bg-rose-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 start-1/4 h-64 w-64 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="sg-container relative">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11px] font-black uppercase tracking-widest text-amber-300 backdrop-blur-xs">
                <Flame className="h-3.5 w-3.5" />
                {tr("Limited-Time Campaigns")}
              </span>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
                {tr("Flash Deals & Exclusive Drops")}
              </h1>
              <p className="text-sm text-slate-300 sm:text-base">
                {tr("Curated time-limited markdowns across verified flagship brands. Grab your favorites before the countdown hits zero.")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Search flash deals...")}
                  className="h-11 w-full rounded-2xl border border-white/15 bg-white/10 ps-10 pe-4 text-xs font-semibold text-white placeholder:text-slate-400 backdrop-blur-xs focus:border-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="mt-7 flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: `${tr("All Active Deals")} (${deals.length})` },
                { id: "featured", label: tr("Featured Drops") },
                { id: "ending", label: tr("Ending Soon (≤ 3 Days)") },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`rounded-full px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                  filter === pill.id
                    ? "bg-white text-slate-950 shadow-sm"
                    : "bg-white/10 text-white/85 hover:bg-white/20"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Campaigns Grid */}
      <div className="sg-container mt-10">
        {isLoading ? (
          <CategorySkeleton count={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={tr("No matching flash deals right now")}
            description={tr("Check back shortly or browse our full catalog for everyday savings.")}
          />
        ) : (
          <div className="grid gap-7 md:grid-cols-2">
            {filtered.map((deal) => (
              <Link
                key={deal.id}
                href={`/flash-deal/${deal.slug}`}
                data-sg-follow="1"
                className="sg-follow group flex flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm transition hover:border-rose-300 hover:shadow-xl"
              >
                {/* Visual Banner Stage */}
                <div
                  className="relative aspect-[16/8] overflow-hidden p-5 flex flex-col justify-between"
                  style={{
                    background: `linear-gradient(135deg, ${deal.background_color || "#111827"} 0%, #be123c 100%)`,
                  }}
                >
                  {deal.banner && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={deal.banner}
                      alt={deal.title}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45 transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

                  <div className="relative flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {deal.featured && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-black uppercase text-slate-950 shadow-xs">
                          <Star className="h-3 w-3 fill-current" /> {tr("Featured")}
                        </span>
                      )}
                      {deal.max_discount_pct && deal.max_discount_pct > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-black uppercase text-white shadow-xs">
                          <Tag className="h-3 w-3" /> {tr("Up to {n}% OFF", { n: Math.round(deal.max_discount_pct) })}
                        </span>
                      )}
                    </div>
                    <CountdownPills endDate={deal.end_date} />
                  </div>

                  <div className="relative space-y-1 text-white">
                    <h2 className="text-xl font-black tracking-tight sm:text-2xl group-hover:text-amber-300 transition-colors">
                      {deal.title}
                    </h2>
                    <p className="text-xs font-semibold text-white/80">
                      {deal.products_count > 0
                        ? tr("{n} curated products included", { n: deal.products_count })
                        : tr("Curated limited-time marketplace offers")}
                    </p>
                  </div>
                </div>

                {/* Footer Strip with Product Thumbs + CTA */}
                <div className="flex items-center justify-between gap-4 p-5">
                  <div className="flex items-center gap-2">
                    {deal.preview_images && deal.preview_images.length > 0 ? (
                      <div className="flex -space-x-2">
                        {deal.preview_images.slice(0, 4).map((img, i) => (
                          <div key={i} className="h-10 w-10 overflow-hidden rounded-xl border-2 border-white bg-slate-100 shadow-2xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img} alt="" className="h-full w-full object-contain p-0.5" />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
                        <Sparkles className="h-4 w-4 text-rose-500" />
                        {tr("Verified Flash Offers")}
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-black text-white transition group-hover:bg-rose-600">
                    {tr("Shop Campaign")}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
