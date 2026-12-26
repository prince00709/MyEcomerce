"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Star, Store } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { ErrorState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

export default function ShopDetailPage() {
  const params = useParams<{ slug: string }>();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["shop-detail", params.slug],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<{
          shop: { name: string; logo?: string; rating: number; address?: string };
          products: ProductCardItem[];
        }>
      >(`/shops/${params.slug}`);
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
        <ErrorState message={tr("Shop not found.")} />
      </div>
    );
  }

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container space-y-6">
        <div className="flex flex-wrap items-center gap-5 rounded-2xl bg-[#111111] p-7 text-white">
          {data.shop.logo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={data.shop.logo} alt={data.shop.name} className="h-16 w-16 rounded-xl bg-white p-1 object-contain" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/10">
              <Store className="h-7 w-7 text-[var(--sg-red)]" />
            </div>
          )}
          <div>
            <h1 className="text-2xl font-extrabold">{data.shop.name}</h1>
            <div className="mt-1 flex items-center gap-3 text-xs text-white/75">
              <span className="inline-flex items-center gap-1 text-amber-400">
                <Star className="h-3.5 w-3.5 fill-current" /> {Number(data.shop.rating || 0).toFixed(1)}
              </span>
              {data.shop.address && <span>{data.shop.address}</span>}
            </div>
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
