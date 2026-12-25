"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { CategorySkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function FlashDealsPage() {
  const { isArabic } = useApp();
  const { data: deals = [], isLoading } = useQuery({
    queryKey: ["flash-deals"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; title: string; slug: string; banner?: string; end_date: number; products_count: number }>>>("/flash-deals");
      return r.data.data || [];
    },
  });

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <div className="mb-7 flex items-center gap-2.5">
          <Flame className="h-6 w-6 text-[var(--sg-red)]" />
          <h1 className="text-2xl font-extrabold text-[var(--sg-black)]">
            {isArabic ? "العروض السريعة والخصومات" : "Flash Deals & Wholesale Offers"}
          </h1>
        </div>

        {isLoading ? (
          <CategorySkeleton count={4} />
        ) : deals.length === 0 ? (
          <EmptyState title={isArabic ? "لا توجد عروض نشطة حالياً" : "No active flash deals right now"} />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {deals.map((deal) => (
              <Link
                key={deal.id}
                href={`/flash-deal/${deal.slug}`}
                className="group overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white transition hover:border-[var(--sg-red)] hover:shadow-md"
              >
                <div className="aspect-[16/7] overflow-hidden bg-[#111111]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={deal.banner || "http://localhost/ecommerceNext/public/assets/img/placeholder.jpg"}
                    alt={deal.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center justify-between p-5">
                  <div>
                    <h2 className="text-lg font-extrabold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)]">
                      {deal.title}
                    </h2>
                    <p className="text-xs text-[var(--sg-muted)]">
                      {deal.products_count} {isArabic ? "منتج مشمول بالعرض" : "products in this deal"}
                    </p>
                  </div>
                  <span className="rounded-lg bg-[var(--sg-red)] px-3 py-1.5 text-xs font-bold text-white">
                    {isArabic ? "تسوق الآن" : "Shop Deal"}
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
