"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingCart, Tag, Trash2 } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { Button, EmptyState, Input } from "@/components/ui/primitives";
import { tr } from "@/lib/i18n";

export default function CartPage() {
  const { user, isArabic } = useApp();
  const cart = useCartStore((s) => s.cart);
  const updateItem = useCartStore((s) => s.updateItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);
  const [couponCode, setCouponCode] = useState("");
  const DirArrow = isArabic ? ArrowLeft : ArrowRight;
  const items = cart?.items || [];
  const isAdminAccount = Boolean(user && ["admin", "staff"].includes(user.user_type));

  if (isAdminAccount) {
    return (
      <div className="bg-[var(--sg-surface)] py-14">
        <div className="sg-container max-w-xl">
          <EmptyState
            icon={<ShoppingCart className="h-12 w-12" />}
            title={tr("Shopping cart is disabled for Admin accounts")}
            description={tr("Admin and staff accounts cannot add products to cart or place storefront orders. Sign in with a customer account or use Customer Impersonation from the Admin Panel.")}
            action={
              <Link href="/admin/dashboard">
                <Button>{tr("Return to Admin Panel")}</Button>
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-[var(--sg-black)]">
            {tr("Shopping Cart")}
          </h1>
          {items.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => clearCart()}>
              {tr("Clear Cart")}
            </Button>
          )}
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<ShoppingCart className="h-12 w-12" />}
            title={tr("Your cart is empty")}
            description={
              tr("Add products to your cart to start your order.")
            }
            action={
              <Link href="/search">
                <Button>{tr("Browse Products")}</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Cart Items */}
            <div className="lg:col-span-8 space-y-3">
              <AnimatePresence initial={false}>
                {items.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -48, scale: 0.94 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col gap-4 rounded-2xl border border-[var(--sg-border)] bg-white p-4 sm:flex-row sm:items-center"
                  >
                    <Link href={`/product/${item.slug}`} className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        data-cart-page-img={item.id}
                        src={item.thumbnail}
                        alt={item.name}
                        className="h-24 w-24 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] object-contain p-1.5"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/product/${item.slug}`}
                        className="line-clamp-2 text-sm font-bold text-[var(--sg-ink)] hover:text-[var(--sg-red)]"
                      >
                        {item.name}
                      </Link>
                      {(item.oem_number || item.sku) && (
                        <div className="mt-1 font-mono text-[11px] text-[var(--sg-muted)]">
                          {item.oem_number || item.sku}
                        </div>
                      )}
                      {item.variation && (
                        <div className="mt-0.5 text-xs text-[var(--sg-muted)]">{item.variation}</div>
                      )}
                      <div className="mt-2 text-sm font-extrabold text-[var(--sg-red)]">
                        {item.unit_price_formatted}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                      <div className="flex items-center rounded-xl border border-[var(--sg-border)]">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.quantity <= item.min_qty) {
                              const thumb = document.querySelector<HTMLElement>(
                                `[data-cart-page-img="${item.id}"]`
                              );
                              void removeItem(item.id, {
                                image: item.thumbnail,
                                sourceEl: thumb,
                              });
                            } else {
                              void updateItem(item.id, item.quantity - 1);
                            }
                          }}
                          className="p-2 text-[var(--sg-ink)] hover:text-[var(--sg-red)] cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-10 text-center text-sm font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, item.quantity + 1)}
                          className="p-2 text-[var(--sg-ink)] hover:text-[var(--sg-red)] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-extrabold text-[var(--sg-black)]">{item.line_total_formatted}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const thumb = document.querySelector<HTMLElement>(
                              `[data-cart-page-img="${item.id}"]`
                            );
                            void removeItem(item.id, {
                              image: item.thumbnail,
                              sourceEl: thumb,
                            });
                          }}
                          className="text-[var(--sg-muted)] hover:text-red-600 cursor-pointer"
                          aria-label={tr("Remove item")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-4">
              <div className="sticky top-24 rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-5">
                <h2 className="text-base font-extrabold text-[var(--sg-black)]">
                  {tr("Order Summary")}
                </h2>

                {/* Coupon */}
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--sg-ink)]">
                    <Tag className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                    {tr("Promo / Coupon Code")}
                  </label>
                  {cart?.coupon_code ? (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                      <span>{cart.coupon_code}</span>
                      <button type="button" onClick={() => removeCoupon()} className="underline cursor-pointer">
                        {tr("Remove")}
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!couponCode.trim()) return;
                        await applyCoupon(couponCode.trim());
                        setCouponCode("");
                      }}
                      className="flex gap-2"
                    >
                      <Input
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        placeholder={tr("Enter code")}
                      />
                      <Button type="submit" variant="secondary" size="sm">
                        {tr("Apply")}
                      </Button>
                    </form>
                  )}
                </div>

                {/* Totals */}
                <div className="space-y-2.5 border-t border-[var(--sg-border)] pt-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[var(--sg-muted)]">{tr("Subtotal")}</span>
                    <span className="font-bold">{cart?.summary.subtotal_formatted}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--sg-muted)]">{tr("Tax")}</span>
                    <span className="font-bold">{cart?.summary.tax_formatted}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--sg-muted)]">{tr("Shipping")}</span>
                    <span className="font-bold">{cart?.summary.shipping_formatted}</span>
                  </div>
                  {(cart?.summary.discount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>{tr("Discount")}</span>
                      <span className="font-bold">-{cart?.summary.discount_formatted}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[var(--sg-border)] pt-3 text-base font-extrabold">
                    <span>{tr("Grand Total")}</span>
                    <span className="text-[var(--sg-red)]">{cart?.summary.grand_total_formatted}</span>
                  </div>
                </div>

                <Link href="/checkout" className="block">
                  <Button size="lg" className="w-full">
                    <span>{tr("Proceed to Checkout")}</span>
                    <DirArrow className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
