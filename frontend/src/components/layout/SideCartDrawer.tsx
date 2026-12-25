"use client";

import React from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useCartStore } from "@/stores/useCartStore";
import { useApp } from "@/providers/AppProviders";

export function SideCartDrawer() {
  const { isArabic, t } = useApp();
  const { cart, isDrawerOpen, closeDrawer, updateItem, removeItem, isMutating } = useCartStore();

  if (!isDrawerOpen) return null;

  const items = cart?.items || [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={closeDrawer} />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--sg-border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[var(--sg-red)]" />
            <h2 className="text-base font-extrabold text-[var(--sg-black)]">
              {t("Shopping Cart", "سلة المشتريات")} ({cart?.total_quantity ?? 0})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            className="rounded-lg p-1.5 text-[var(--sg-muted)] hover:bg-[var(--sg-surface)] cursor-pointer"
            aria-label="Close Cart"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="h-12 w-12 text-[var(--sg-border-strong)]" />
              <p className="mt-3 text-sm font-bold text-[var(--sg-ink)]">
                {isArabic ? "سلة المشتريات فارغة" : "Your cart is empty"}
              </p>
              <p className="mt-1 text-xs text-[var(--sg-muted)]">
                {isArabic
                  ? "أضف قطع غيار أصلية لبدء طلبك السريع."
                  : "Browse electronics, fashion, home & living, and more."}
              </p>
              <Link
                href="/search"
                onClick={closeDrawer}
                className="mt-5 inline-flex h-10 items-center rounded-lg bg-[var(--sg-red)] px-5 text-xs font-bold text-white hover:bg-[var(--sg-red-dark)]"
              >
                {isArabic ? "تصفح قطع الغيار" : "Browse Auto Parts"}
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-3 rounded-xl border border-[var(--sg-border)] p-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.thumbnail}
                    alt={item.name}
                    className="h-18 w-18 shrink-0 rounded-lg border border-[var(--sg-border)] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/product/${item.slug}`}
                      onClick={closeDrawer}
                      className="line-clamp-2 text-xs font-bold text-[var(--sg-ink)] hover:text-[var(--sg-red)]"
                    >
                      {item.name}
                    </Link>
                    {(item.oem_number || item.sku) && (
                      <div className="mt-0.5 font-mono text-[11px] text-[var(--sg-muted)]">
                        {item.oem_number || item.sku}
                      </div>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-[var(--sg-border)]">
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() =>
                            item.quantity <= item.min_qty
                              ? removeItem(item.id)
                              : updateItem(item.id, item.quantity - 1)
                          }
                          className="flex h-7 w-7 items-center justify-center text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-7 text-center text-xs font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          disabled={isMutating || item.quantity >= item.max_qty}
                          onClick={() => updateItem(item.id, item.quantity + 1)}
                          className="flex h-7 w-7 items-center justify-center text-[var(--sg-ink)] hover:bg-[var(--sg-surface)] cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-[var(--sg-black)]">
                          {item.line_total_formatted}
                        </span>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => removeItem(item.id)}
                          className="rounded p-1 text-[var(--sg-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && cart && (
          <div className="border-t border-[var(--sg-border)] bg-[var(--sg-surface)]/70 p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[var(--sg-muted)]">{t("Subtotal", "المجموع الفرعي")}</span>
              <span className="font-extrabold text-[var(--sg-black)]">{cart.summary.subtotal_formatted}</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="flex h-11 items-center justify-center rounded-xl border border-[var(--sg-border-strong)] bg-white text-xs font-bold text-[var(--sg-ink)] hover:border-[#111111]"
              >
                {t("View Cart", "عرض السلة")}
              </Link>
              <Link
                href="/checkout"
                onClick={closeDrawer}
                className="flex h-11 items-center justify-center rounded-xl bg-[var(--sg-red)] text-xs font-bold text-white hover:bg-[var(--sg-red-dark)]"
              >
                {t("Checkout", "إتمام الطلب")}
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
