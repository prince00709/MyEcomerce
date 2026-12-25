"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { useAppStore } from "@/stores/useAppStore";
import { Button, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";

export default function ComparePage() {
  const { isArabic } = useApp();
  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const clearCompare = useAppStore((s) => s.clearCompare);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["compare-products", compareIds.join(",")],
    enabled: compareIds.length > 0,
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<ProductCardItem[]>>(
        `/products/compare?ids=${compareIds.join(",")}`
      );
      return r.data.data || [];
    },
  });

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-[var(--sg-black)]">
            {isArabic ? "مقارنة قطع الغيار" : "Compare Auto Parts"}
          </h1>
          {compareIds.length > 0 && (
            <Button variant="outline" size="sm" onClick={clearCompare}>
              {isArabic ? "مسح الكل" : "Clear All"}
            </Button>
          )}
        </div>

        {compareIds.length === 0 ? (
          <EmptyState
            title={isArabic ? "قائمة المقارنة فارغة" : "No parts in compare list"}
            description={
              isArabic
                ? "أضف حتى 4 قطع غيار للمقارنة بين أرقام OEM والأسعار والمخزون."
                : "Add up to 4 auto parts to compare OEM numbers, brands, pricing, and availability."
            }
            action={
              <Link href="/search">
                <Button>{isArabic ? "تصفح المنتجات" : "Browse Products"}</Button>
              </Link>
            }
          />
        ) : isLoading ? (
          <div className="h-64 animate-pulse rounded-xl bg-white" />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[var(--sg-border)] bg-white">
            <table className="w-full min-w-[640px] text-sm">
              <tbody>
                <tr className="border-b border-[var(--sg-border)]">
                  <th className="w-40 bg-[var(--sg-surface)] p-4 text-start font-bold">
                    {isArabic ? "القطعة" : "Part"}
                  </th>
                  {products.map((p) => (
                    <td key={p.id} className="p-4 align-top">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id)}
                          className="text-[var(--sg-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <Link href={`/product/${p.slug}`} className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.thumbnail} alt={p.name} className="mx-auto h-32 w-32 object-contain" />
                        <div className="mt-2 font-bold text-[var(--sg-ink)] hover:text-[var(--sg-red)]">{p.name}</div>
                      </Link>
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-[var(--sg-border)]">
                  <th className="bg-[var(--sg-surface)] p-4 text-start font-bold">{isArabic ? "السعر" : "Price"}</th>
                  {products.map((p) => (
                    <td key={p.id} className="p-4 font-extrabold text-[var(--sg-red)]">
                      {p.price_formatted}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-[var(--sg-border)]">
                  <th className="bg-[var(--sg-surface)] p-4 text-start font-bold">OEM / SKU</th>
                  {products.map((p) => (
                    <td key={p.id} className="p-4 font-mono text-xs">
                      {p.oem_number || p.sku || "—"}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-[var(--sg-border)]">
                  <th className="bg-[var(--sg-surface)] p-4 text-start font-bold">{isArabic ? "الماركة" : "Brand"}</th>
                  {products.map((p) => (
                    <td key={p.id} className="p-4">
                      {p.brand?.name || "—"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[var(--sg-surface)] p-4 text-start font-bold">{isArabic ? "المخزون" : "Stock"}</th>
                  {products.map((p) => (
                    <td key={p.id} className="p-4">
                      {p.in_stock ? (
                        <span className="font-semibold text-emerald-600">{isArabic ? "متوفر" : "In Stock"}</span>
                      ) : (
                        <span className="text-red-600">{isArabic ? "غير متوفر" : "Out of Stock"}</span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
