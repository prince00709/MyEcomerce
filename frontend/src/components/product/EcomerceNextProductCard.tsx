"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Heart, RefreshCw } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import { toArabicDigits } from "@/lib/utils";
import { AddToCartButton } from "@/components/product/AddToCartButton";
import type { ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

export function EcomerceNextProductCard({ product }: { product: ProductCardItem }) {
  const { user, isArabic, t } = useApp();
  const { addItem, updateItem, removeItem, isMutating } = useCartStore();
  const cartItem = useCartStore((s) => s.cart?.items.find((i) => i.product_id === product.id));
  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);
  const imgRef = React.useRef<HTMLImageElement>(null);

  const isInCart = Boolean(cartItem && cartItem.quantity > 0);
  const isCompared = compareIds.includes(product.id);
  const code = product.oem_number || product.sku;

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        isInCart ? "border-[var(--sg-red)]/50 ring-1 ring-[var(--sg-red)]/15" : "border-[var(--sg-border)]"
      }`}
    >
      {/* Media */}
      <div className="relative aspect-[4/3] overflow-hidden bg-[var(--sg-surface)]">
        <Link href={`/product/${product.slug}`} className="block h-full w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            data-product-image="true"
            src={product.thumbnail}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </Link>

        {/* Badges */}
        <div className="absolute start-2.5 top-2.5 flex flex-wrap gap-1.5">
          {product.discount_pct > 0 && (
            <span className="rounded-md bg-[var(--sg-red)] px-2 py-0.5 text-[11px] font-extrabold text-white">
              -{toArabicDigits(product.discount_pct, isArabic)}%
            </span>
          )}
          {product.part_type && (
            <span className="rounded-md bg-[#111111] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              {tr(product.part_type)}
            </span>
          )}
        </div>

        {/* Live In-Cart Pill */}
        {isInCart && cartItem && (
          <div className="absolute bottom-2.5 start-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {t("In Cart", "في السلة")}: {toArabicDigits(cartItem.quantity, isArabic)}
            </span>
          </div>
        )}

        {/* Quick Actions */}
        <div className="absolute end-2.5 top-2.5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => toggleWishlist(product.id, Boolean(user))}
            title={t("Wishlist", "المفضلة")}
            aria-label={t("Wishlist", "المفضلة")}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--sg-border)] bg-white/95 text-[var(--sg-ink)] shadow-xs transition hover:border-[var(--sg-red)] hover:text-[var(--sg-red)] cursor-pointer"
          >
            <Heart className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(product.id)}
            title={t("Compare", "مقارنة")}
            aria-label={t("Compare", "مقارنة")}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border shadow-xs transition cursor-pointer ${
              isCompared
                ? "border-[var(--sg-red)] bg-[var(--sg-red)] text-white"
                : "border-[var(--sg-border)] bg-white/95 text-[var(--sg-ink)] hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]"
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate font-bold text-[var(--sg-muted)]">
            {product.brand?.name || tr("MarketHub")}
          </span>
          {code && (
            <span className="shrink-0 rounded bg-[var(--sg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--sg-ink-2)]">
              {code}
            </span>
          )}
        </div>

        <h3 className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm font-bold leading-snug text-[var(--sg-ink)]">
          <Link href={`/product/${product.slug}`} className="hover:text-[var(--sg-red)] transition">
            {product.name}
          </Link>
        </h3>

        {/* Stock Status */}
        <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
          <span
            className={`h-2 w-2 rounded-full ${product.in_stock ? "bg-emerald-600" : "bg-red-500"}`}
          />
          <span className={product.in_stock ? "text-emerald-700" : "text-red-600"}>
            {product.in_stock
              ? `${t("In Stock", "متوفر")} (${toArabicDigits(product.total_qty ?? 0, isArabic)})`
              : t("Out of Stock", "نفذت الكمية")}
          </span>
        </div>

        {/* Pricing + Wholesale Pill */}
        <div className="mt-auto pt-3">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-extrabold text-[var(--sg-black)]">
              {product.price_formatted}
            </span>
            {product.has_discount && (
              <span className="text-xs text-[var(--sg-subtle)] line-through">
                {product.old_price_formatted}
              </span>
            )}
          </div>

          {product.lowest_wholesale_tier ? (
            <div className="mt-1.5 flex items-center justify-between rounded-md bg-[var(--sg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--sg-ink-2)]">
              <span>
                {t("Wholesale from", "سعر الجملة من")} {product.lowest_wholesale_tier.price_formatted}
              </span>
              <span className="font-bold text-[var(--sg-red)]">
                {toArabicDigits(product.lowest_wholesale_tier.min_qty, isArabic)}+ {t("pcs", "قطعة")}
              </span>
            </div>
          ) : product.min_qty > 1 ? (
            <div className="mt-1.5 rounded-md bg-[var(--sg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--sg-ink-2)]">
              {t("MOQ", "الحد الأدنى")}: {toArabicDigits(product.min_qty, isArabic)} {t("pcs", "قطعة")}
            </div>
          ) : null}

          {/* Dynamic Add to Cart Button / Live Stepper (Configured from Admin -> Website Appearance) */}
          <div className="mt-3.5">
            {product.variant_product && product.in_stock ? (
              <Link
                href={`/product/${product.slug}`}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[14px] bg-[#141824] text-xs font-bold text-white shadow-[0_4px_0_#07090F,0_8px_16px_-4px_rgba(15,23,42,0.32)] transition-all duration-150 hover:bg-[#1E2436] active:translate-y-[3px] active:shadow-[0_1px_0_#07090F]"
              >
                {t("Select Options", "اختر المواصفات")}
              </Link>
            ) : (
              <AddToCartButton
                quantity={isInCart && cartItem ? cartItem.quantity : 0}
                maxQty={cartItem?.max_qty ?? product.total_qty ?? 999}
                inStock={Boolean(product.in_stock)}
                isLoading={isMutating}
                label={t("Add to Cart", "أضف للسلة")}
                outOfStockLabel={t("Out of Stock", "غير متوفر")}
                productName={product.name}
                surface="light"
                onAdd={() =>
                  void addItem(product.id, product.min_qty || 1, "", true, {
                    image: product.thumbnail,
                    sourceEl: imgRef.current,
                  })
                }
                onIncrement={() => {
                  if (cartItem) void updateItem(cartItem.id, cartItem.quantity + 1);
                }}
                onDecrement={() => {
                  if (!cartItem) return;
                  if (cartItem.quantity <= (product.min_qty || 1)) {
                    void removeItem(cartItem.id, { image: product.thumbnail });
                  } else {
                    void updateItem(cartItem.id, cartItem.quantity - 1);
                  }
                }}
              />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
