"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";

export default function TodaysDealPage() {
  const { isArabic } = useApp();
  const { data: products = [], isLoading } = useQuery({
    queryKey: ["todays-deal"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<ProductCardItem[]>>("/todays-deal");
      return r.data.data || [];
    },
  });

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <h1 className="mb-6 text-2xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "عروض اليوم" : "Today's Deals"}
        </h1>
        {isLoading ? (
          <ProductGridSkeleton count={8} />
        ) : products.length === 0 ? (
          <EmptyState title={isArabic ? "لا توجد عروض اليوم" : "No deals today"} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => (
              <EcomerceNextProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
