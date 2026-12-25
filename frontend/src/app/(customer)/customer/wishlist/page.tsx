"use client";

import React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Trash2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { SparegateProductCard } from "@/components/product/SparegateProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";

export default function CustomerWishlistPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["customer-wishlists"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ wishlist_id: number; product: ProductCardItem }>>>("/customer/wishlists");
      return r.data.data || [];
    },
  });

  if (isLoading) return <ProductGridSkeleton count={4} />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
        {isArabic ? "قطع الغيار المفضلة" : "Saved Parts Wishlist"}
      </h1>

      {items.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-10 w-10" />}
          title={isArabic ? "قائمة المفضلة فارغة" : "Your wishlist is empty"}
          action={
            <Link href="/search">
              <Button>{isArabic ? "تصفح القطع" : "Browse Parts"}</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item.wishlist_id} className="relative">
              <SparegateProductCard product={item.product} />
              <button
                type="button"
                onClick={async () => {
                  await apiClient.post("/customer/wishlists/toggle", { product_id: item.product.id });
                  notify.info(isArabic ? "تمت الإزالة من المفضلة" : "Removed from wishlist");
                  qc.invalidateQueries({ queryKey: ["customer-wishlists"] });
                }}
                className="absolute end-3 bottom-14 z-10 rounded-full bg-white p-1.5 text-red-600 shadow hover:bg-red-50 cursor-pointer"
                title="Remove"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
