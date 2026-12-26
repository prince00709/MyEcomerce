"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerReviewsPage() {
  const { isArabic } = useApp();
  const { data: reviews = [] } = useQuery({
    queryKey: ["seller-reviews"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Array<{ id: number; rating: number; comment: string; user?: { name: string }; product?: { name: string } }>>>("/seller/reviews")).data.data || [],
  });

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold">{tr("Customer Reviews")}</h1>
      {reviews.length === 0 ? (
        <EmptyState title={tr("No product reviews yet")} />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="flex justify-between">
                <div className="font-bold">{r.product?.name} — {r.user?.name}</div>
                <div className="flex text-amber-400">
                  {Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="h-4 w-4 fill-current" />)}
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
