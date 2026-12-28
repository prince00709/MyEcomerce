"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  Scale,
  ShoppingBag,
  ShoppingCart,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { confirmAction, notifySuccess } from "@/lib/alert";
import { useAppStore } from "@/stores/useAppStore";
import { useCartStore } from "@/stores/useCartStore";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

export default function CustomerComparePage() {
  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const clearCompare = useAppStore((s) => s.clearCompare);
  const addItem = useCartStore((s) => s.addItem);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["customer-compare-products", compareIds.join(",")],
    enabled: compareIds.length > 0,
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<ProductCardItem[]>>(
        `/products/compare?ids=${compareIds.join(",")}`
      );
      return r.data.data || [];
    },
  });

  const bestPriceId = useMemo(() => {
    if (products.length < 2) return null;
    const sorted = [...products].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    return sorted[0]?.id ?? null;
  }, [products]);

  const inStockCount = products.filter((p) => p.in_stock).length;
  const highestRating = products.reduce((max, p) => Math.max(max, Number(p.rating || 0)), 0);

  const handleRemove = async (p: ProductCardItem) => {
    const ok = await confirmAction({
      title: tr("Remove from comparison?"),
      text: p.name,
      confirmButtonText: tr("Remove"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    await toggleCompare(p.id);
    await notifySuccess(tr("Removed from compare list"));
  };

  const handleClearAll = async () => {
    const ok = await confirmAction({
      title: tr("Clear entire compare list?"),
      text: tr("This removes all {count} products from your side-by-side comparison.", {
        count: compareIds.length,
      }),
      confirmButtonText: tr("Clear All"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    clearCompare();
    await notifySuccess(tr("Comparison list cleared"));
  };

  const handleAddToCart = async (p: ProductCardItem) => {
    const ok = await addItem(p.id, 1, "", false);
    if (ok) {
      await notifySuccess(tr("Added {name} to cart", { name: p.name }));
    }
  };

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Product Comparison Studio")}
        subtitle={tr("Compare pricing, specifications, brands, ratings, and availability side by side.")}
        badge={`${compareIds.length} / 4 ${tr("Selected")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-3.5 text-xs font-bold text-[var(--admin-danger)] cursor-pointer active:scale-[0.98]"
              >
                <Trash2 className="h-3.5 w-3.5" /> {tr("Clear All")}
              </button>
            )}
            <Link
              href="/search"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black active:scale-[0.98]"
            >
              <ShoppingBag className="h-3.5 w-3.5" /> {tr("Add More Products")}
            </Link>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Compared Items"), value: `${products.length} / 4` },
          { label: tr("Ready In Stock"), value: inStockCount, tone: "success" },
          { label: tr("Top Rating"), value: highestRating > 0 ? `★ ${highestRating.toFixed(1)}` : "—" },
          {
            label: tr("Best Deal Found"),
            value: products.find((p) => p.id === bestPriceId)?.price_formatted || "—",
            tone: bestPriceId ? "success" : "default",
          },
        ]}
      />

      {compareIds.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Scale className="h-10 w-10" />}
            title={tr("No products in your compare list")}
            description={tr("Select up to 4 products from the storefront or your wishlist to compare them here.")}
            action={
              <Link href="/search" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Browse Storefront")}
              </Link>
            }
          />
        </div>
      ) : isLoading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full min-w-[680px] text-start text-xs">
            <tbody>
              <tr className="border-b border-[var(--admin-line)]">
                <th className="w-44 bg-[var(--admin-bg)] p-4 text-start text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Product")}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="min-w-[210px] border-s border-[var(--admin-line)] p-4 align-top">
                    <div className="flex items-center justify-between gap-2 pb-2">
                      {p.id === bestPriceId ? (
                        <Badge tone="success">{tr("Best Value")}</Badge>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemove(p)}
                        className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                        title={tr("Remove")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Link href={`/product/${p.slug}`} className="group block text-center">
                      <div className="mx-auto flex h-32 w-full items-center justify-center rounded-xl bg-[var(--admin-bg)] p-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.thumbnail || "/placeholder.svg"}
                          alt={p.name}
                          className="max-h-28 max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-3 line-clamp-2 text-sm font-black text-[var(--admin-ink)] group-hover:underline">
                        {p.name}
                      </p>
                    </Link>
                  </td>
                ))}
              </tr>

              <tr className="border-b border-[var(--admin-line)]">
                <th className="bg-[var(--admin-bg)] p-4 text-start text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Price")}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="border-s border-[var(--admin-line)] p-4">
                    <span className="text-base font-black tabular-nums text-[var(--admin-ink)]">
                      {p.price_formatted}
                    </span>
                    {p.has_discount && p.old_price_formatted && (
                      <span className="ms-2 text-[11px] line-through text-[var(--admin-muted)]">
                        {p.old_price_formatted}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr className="border-b border-[var(--admin-line)]">
                <th className="bg-[var(--admin-bg)] p-4 text-start text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Customer Rating")}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="border-s border-[var(--admin-line)] p-4">
                    <span className="inline-flex items-center gap-1 font-black text-amber-500">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {Number(p.rating || 0) > 0 ? Number(p.rating).toFixed(1) : tr("New")}
                    </span>
                  </td>
                ))}
              </tr>

              <tr className="border-b border-[var(--admin-line)]">
                <th className="bg-[var(--admin-bg)] p-4 text-start text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Brand")}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="border-s border-[var(--admin-line)] p-4 font-bold text-[var(--admin-ink)]">
                    {p.brand?.name || "—"}
                  </td>
                ))}
              </tr>

              <tr className="border-b border-[var(--admin-line)]">
                <th className="bg-[var(--admin-bg)] p-4 text-start text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("SKU / Code")}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="border-s border-[var(--admin-line)] p-4 font-mono text-[11px] text-[var(--admin-muted)]">
                    {p.sku || p.oem_number || `#${p.id}`}
                  </td>
                ))}
              </tr>

              <tr className="border-b border-[var(--admin-line)]">
                <th className="bg-[var(--admin-bg)] p-4 text-start text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Availability")}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="border-s border-[var(--admin-line)] p-4">
                    {p.in_stock ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {tr("In Stock")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                        <XCircle className="h-3.5 w-3.5" /> {tr("Out of Stock")}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <th className="bg-[var(--admin-bg)] p-4 text-start text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Quick Action")}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="border-s border-[var(--admin-line)] p-4">
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={!p.in_stock}
                        onClick={() => handleAddToCart(p)}
                        className="admin-accent-btn inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-black cursor-pointer disabled:opacity-45"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" /> {tr("Add to Cart")}
                      </button>
                      <Link
                        href={`/product/${p.slug}`}
                        className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[11px] font-bold text-[var(--admin-ink)]"
                      >
                        {tr("Full Specs")} <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
