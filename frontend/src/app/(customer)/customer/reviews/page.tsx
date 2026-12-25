"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerReviewsPage() {
  const { isArabic } = useApp();
  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["customer-reviews"],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<Array<{ id: number; product_name?: string; product_slug?: string; rating: number; comment: string; created_at: string }>>
      >("/customer/reviews");
      return r.data.data || [];
    },
  });

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
        {isArabic ? "تقييماتي للمنتجات" : "My Product Reviews"}
      </h1>
      {reviews.length === 0 ? (
        <EmptyState title={isArabic ? "لا توجد تقييمات حتى الآن" : "You haven't reviewed any parts yet"} />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="flex items-center justify-between">
                <Link href={`/product/${r.product_slug || ""}`} className="font-bold hover:text-[var(--sg-red)]">
                  {r.product_name || "Part"}
                </Link>
                <div className="flex gap-0.5 text-amber-400">
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-current" />
                  ))}
                </div>
              </div>
              <p className="mt-2 text-sm text-[var(--sg-ink-2)]">{r.comment}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
