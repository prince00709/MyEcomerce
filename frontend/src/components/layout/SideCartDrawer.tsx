"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Minus, Plus, ShoppingCart, Tag, Trash2, X } from "lucide-react";
import { useCartStore } from "@/stores/useCartStore";
import { useApp } from "@/providers/AppProviders";

export function SideCartDrawer() {
  const { isArabic, t } = useApp();
  const {
    cart,
    isDrawerOpen,
    lastAddedProductId,
    closeDrawer,
    updateItem,
    removeItem,
    clearCart,
    applyCoupon,
    removeCoupon,
    isMutating,
  } = useCartStore();

  const [couponOpen, setCouponOpen] = useState(false);
  const [couponCode, setCouponCode] = useState("");

  const items = cart?.items || [];
  const totalQty = cart?.total_quantity ?? 0;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim();
    if (!code) return;
    const ok = await applyCoupon(code);
    if (ok) {
      setCouponCode("");
    }
  };

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <div className="fixed inset-0 z-[90] flex justify-end p-2.5 sm:p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            onClick={closeDrawer}
          />

          {/* Floating Rounded Side Cart Card */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Shopping Cart"
            initial={{ x: "105%", opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "105%", opacity: 0.6 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="relative z-10 flex h-full w-full max-w-[400px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_70px_-16px_rgba(15,23,42,0.42)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="h-4.5 w-4.5 text-slate-900" />
                <h2 className="text-[15px] font-extrabold tracking-tight text-slate-950">
                  {isArabic ? "سلتك" : "Your cart"} ({totalQty})
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                {items.length > 0 && (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => void clearCart()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                    aria-label="Clear all items from cart"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isArabic ? "مسح الكل" : "Clear all"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  aria-label="Close Cart"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <ShoppingCart className="h-6 w-6" />
                  </div>
                  <p className="mt-4 text-sm font-bold text-slate-900">
                    {isArabic ? "سلة المشتريات فارغة" : "Your cart is empty"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {isArabic
                      ? "تصفح الإلكترونيات والأزياء والمنزل والمزيد."
                      : "Browse electronics, fashion, home & living, and more."}
                  </p>
                  <Link
                    href="/search"
                    onClick={closeDrawer}
                    className="mt-5 inline-flex min-h-[42px] items-center rounded-xl bg-[#C9321F] px-5 text-xs font-bold text-white transition hover:bg-[#a82617]"
                  >
                    {isArabic ? "تصفح المنتجات" : "Browse Products"}
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  <AnimatePresence initial={false}>
                    {items.map((item) => (
                      <motion.div
                        key={item.id}
                        layout
                        initial={{ opacity: 0, x: 24, scale: 0.96 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: -48, scale: 0.9 }}
                        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        className={`flex gap-3.5 py-4 first:pt-0 rounded-xl transition-colors duration-500 ${
                          lastAddedProductId === item.product_id
                            ? "bg-emerald-50/90 px-2.5 -mx-2.5 ring-1 ring-emerald-200"
                            : ""
                        }`}
                      >
                        {/* Thumbnail with top-left remove badge */}
                        <div className="relative h-16 w-16 shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            data-cart-row-img={item.id}
                            src={item.thumbnail}
                            alt={item.name}
                            className="h-16 w-16 rounded-xl border border-slate-200/80 bg-slate-50 object-cover"
                          />
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={(e) => {
                              const thumb = e.currentTarget.parentElement?.querySelector("img");
                              void removeItem(item.id, {
                                image: item.thumbnail,
                                sourceEl: thumb ?? e.currentTarget,
                              });
                            }}
                            aria-label={`Remove ${item.name}`}
                            className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-xs transition hover:border-red-500 hover:bg-red-500 hover:text-white cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>

                        {/* Details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/product/${item.slug}`}
                              onClick={closeDrawer}
                              className="line-clamp-2 text-[13px] font-bold leading-snug text-slate-900 hover:text-[#C9321F]"
                            >
                              {item.name}
                            </Link>
                            <span className="shrink-0 text-[13px] font-extrabold text-slate-950 tabular-nums">
                              {item.line_total_formatted}
                            </span>
                          </div>

                          {(item.variation || item.sku) && (
                            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                              {item.variation || item.sku}
                            </p>
                          )}

                          {/* Clean Bordered Quantity Pill Stepper */}
                          <div className="mt-2.5 inline-flex items-center rounded-lg border border-slate-200 bg-white">
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => {
                                if (item.quantity <= item.min_qty) {
                                  const thumb = document.querySelector<HTMLElement>(
                                    `[data-cart-row-img="${item.id}"]`
                                  );
                                  void removeItem(item.id, {
                                    image: item.thumbnail,
                                    sourceEl: thumb,
                                  });
                                } else {
                                  void updateItem(item.id, item.quantity - 1);
                                }
                              }}
                              className="flex h-7 w-8 items-center justify-center text-slate-600 transition hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-7 text-center text-xs font-extrabold text-slate-900 tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={isMutating || item.quantity >= item.max_qty}
                              onClick={() => void updateItem(item.id, item.quantity + 1)}
                              className="flex h-7 w-8 items-center justify-center text-slate-600 transition hover:bg-slate-50 hover:text-slate-950 disabled:opacity-40 cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Footer: Collapsible Discount Code + Subtotal + Checkout CTA */}
            {items.length > 0 && cart && (
              <div className="border-t border-slate-100 bg-white px-5 py-4 space-y-3.5">
                {/* Collapsible "Got a discount code?" */}
                <div className="border-b border-slate-100 pb-3">
                  <button
                    type="button"
                    onClick={() => setCouponOpen((o) => !o)}
                    className="flex w-full items-center justify-between text-xs font-bold text-slate-800 hover:text-slate-950 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-slate-500" />
                      {isArabic ? "هل لديك كود خصم؟" : "Got a discount code?"}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                        couponOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {couponOpen && (
                    <form onSubmit={handleApplyCoupon} className="mt-2.5 flex gap-2">
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        placeholder={isArabic ? "أدخل الكود..." : "Enter promo code"}
                        className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-900 focus:border-[#C9321F] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isMutating || !couponCode.trim()}
                        className="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        {isArabic ? "تطبيق" : "Apply"}
                      </button>
                    </form>
                  )}

                  {cart.summary.discount > 0 && (
                    <div className="mt-2 flex items-center justify-between rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700">
                      <span>Discount applied: -{cart.summary.discount_formatted}</span>
                      <button
                        type="button"
                        onClick={() => void removeCoupon()}
                        className="text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                {/* Subtotal */}
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {t("Subtotal", "المجموع الفرعي")}
                    </span>
                    <span className="text-base font-black text-slate-950 tabular-nums">
                      {cart.summary.subtotal_formatted}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {isArabic
                      ? "يتم حساب الشحن والضرائب عند إتمام الطلب"
                      : "Shipping & taxes calculated at checkout"}
                  </p>
                </div>

                {/* Primary Checkout CTA */}
                <Link
                  href="/checkout"
                  onClick={closeDrawer}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#C9321F] px-4 text-sm font-extrabold text-white shadow-[0_6px_18px_-4px_rgba(201,50,31,0.5)] transition hover:bg-[#b12918] active:scale-[0.99]"
                >
                  {isArabic ? "إتمام الطلب" : "Checkout"} · {cart.summary.subtotal_formatted}
                </Link>

                <Link
                  href="/cart"
                  onClick={closeDrawer}
                  className="block text-center text-xs font-bold text-slate-500 hover:text-slate-900"
                >
                  {t("View Full Cart", "عرض السلة الكاملة")}
                </Link>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
