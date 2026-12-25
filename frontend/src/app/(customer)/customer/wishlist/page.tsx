"use client";

import React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Trash2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";

type RawWishlistEntry =
  | ProductCardItem
  | { wishlist_id?: number; id?: number; product?: ProductCardItem | null };

export default function CustomerWishlistPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["customer-wishlists"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<RawWishlistEntry[]>>("/customer/wishlists");
      const raw = Array.isArray(r.data.data) ? r.data.data : [];
      return raw
        .map((entry) =>
          entry && "product" in entry && entry.product
            ? entry.product
            : (entry as ProductCardItem)
        )
        .filter((p): p is ProductCardItem => Boolean(p && typeof p.id === "number"));
    },
  });

  if (isLoading) return <ProductGridSkeleton count={4} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "قائمة المفضلة" : "My Saved Wishlist"}
        </h1>
        {products.length > 0 && (
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-700">
            {products.length} {isArabic ? "منتج" : "items"}
          </span>
        )}
      </div>

      {products.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-10 w-10" />}
          title={isArabic ? "قائمة المفضلة فارغة" : "Your wishlist is empty"}
          action={
            <Link href="/search">
              <Button>{isArabic ? "تصفح المنتجات" : "Browse Products"}</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <div key={product.id} className="relative">
              <EcomerceNextProductCard product={product} />
              <button
                type="button"
                onClick={async () => {
                  await apiClient.post("/customer/wishlists/toggle", { product_id: product.id });
                  notify.info(isArabic ? "تمت الإزالة من المفضلة" : "Removed from wishlist");
                  qc.invalidateQueries({ queryKey: ["customer-wishlists"] });
                }}
                className="absolute end-3 bottom-16 z-10 rounded-full bg-white p-1.5 text-red-600 shadow hover:bg-red-50 cursor-pointer"
                title={isArabic ? "إزالة" : "Remove"}
                aria-label={`Remove ${product.name}`}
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
