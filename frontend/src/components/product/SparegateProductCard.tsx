"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Heart, Minus, Plus, RefreshCw, ShoppingCart } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import { toArabicDigits } from "@/lib/utils";
import type { ProductCardItem } from "@/types";

export function SparegateProductCard({ product }: { product: ProductCardItem }) {
  const { user, isArabic, t } = useApp();
  const { addItem, updateItem, removeItem, isMutating } = useCartStore();
  const cartItem = useCartStore((s) => s.cart?.items.find((i) => i.product_id === product.id));
  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);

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
              {product.part_type}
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
            {product.brand?.name || "Sparegate OEM"}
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

          {/* Add to Cart / Live Stepper */}
          <div className="mt-3">
            {!product.in_stock ? (
              <button
                type="button"
                disabled
                className="h-10 w-full rounded-lg border border-[var(--sg-border)] bg-[var(--sg-surface)] text-xs font-bold text-[var(--sg-muted)] cursor-not-allowed"
              >
                {t("Out of Stock", "غير متوفر")}
              </button>
            ) : product.variant_product ? (
              <Link
                href={`/product/${product.slug}`}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#111111] text-xs font-bold text-white hover:bg-[#262930] transition"
              >
                {t("Select Options", "اختر المواصفات")}
              </Link>
            ) : isInCart && cartItem ? (
              <div className="flex h-10 items-center justify-between rounded-lg border border-[var(--sg-red)] bg-[var(--sg-red)]/5 px-1">
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() =>
                    cartItem.quantity <= product.min_qty
                      ? removeItem(cartItem.id)
                      : updateItem(cartItem.id, cartItem.quantity - 1)
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-[var(--sg-red)] shadow-xs hover:bg-[var(--sg-red)] hover:text-white transition cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-extrabold text-[var(--sg-black)]">
                  {toArabicDigits(cartItem.quantity, isArabic)}
                </span>
                <button
                  type="button"
                  disabled={isMutating || cartItem.quantity >= cartItem.max_qty}
                  onClick={() => updateItem(cartItem.id, cartItem.quantity + 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--sg-red)] text-white shadow-xs hover:bg-[var(--sg-red-dark)] transition cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => addItem(product.id, product.min_qty)}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--sg-red)] text-xs font-bold text-white transition hover:bg-[var(--sg-red-dark)] active:scale-[0.985] cursor-pointer"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                <span>{t("Add to Cart", "أضف للسلة")}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
