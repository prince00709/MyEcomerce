"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Star, Store } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { CategorySkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";

export default function SellersPage() {
  const { isArabic } = useApp();
  const { data: shops = [], isLoading } = useQuery({
    queryKey: ["all-shops"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string; slug: string; logo?: string; rating: number; address?: string }>>>("/shops");
      return r.data.data || [];
    },
  });

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <h1 className="mb-2 text-2xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "الموزعون والمتاجر المعتمدة" : "Verified Auto Parts Sellers & Distributors"}
        </h1>
        <p className="mb-7 text-sm text-[var(--sg-muted)]">
          {isArabic ? "تصفح الموردين المعتمدين في المملكة العربية السعودية." : "Shop directly from verified KSA spare parts distributors."}
        </p>

        {isLoading ? (
          <CategorySkeleton count={8} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shops.map((shop) => (
              <Link
                key={shop.id}
                href={`/shop/${shop.slug}`}
                className="flex items-center gap-4 rounded-xl border border-[var(--sg-border)] bg-white p-5 transition hover:border-[var(--sg-red)] hover:shadow-sm"
              >
                {shop.logo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={shop.logo} alt={shop.name} className="h-14 w-14 rounded-xl object-contain border border-[var(--sg-border)] p-1" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--sg-surface)] text-[var(--sg-red)]">
                    <Store className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-extrabold text-[var(--sg-ink)]">{shop.name}</h2>
                  <div className="mt-1 flex items-center gap-1 text-xs text-amber-500">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span className="font-bold text-[var(--sg-ink)]">{Number(shop.rating || 0).toFixed(1)}</span>
                  </div>
                  {shop.address && <p className="mt-0.5 truncate text-xs text-[var(--sg-muted)]">{shop.address}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
