"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { ErrorState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

export default function FlashDealDetailPage() {
  const params = useParams<{ slug: string }>();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["flash-deal", params.slug],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<{ deal: { title: string; banner?: string }; products: ProductCardItem[] }>
      >(`/flash-deals/${params.slug}`);
      return r.data.data;
    },
  });

  if (isLoading) {
    return (
      <div className="sg-container py-10">
        <ProductGridSkeleton count={8} />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="sg-container py-10">
        <ErrorState message={tr("Flash deal not found.")} />
      </div>
    );
  }

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container space-y-6">
        <div className="overflow-hidden rounded-2xl bg-[#111111] text-white">
          {data.deal.banner && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={data.deal.banner} alt={data.deal.title} className="max-h-64 w-full object-cover opacity-80" />
          )}
          <div className="p-6">
            <h1 className="text-2xl font-extrabold">{data.deal.title}</h1>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.products.map((p) => (
            <EcomerceNextProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </div>
  );
}
