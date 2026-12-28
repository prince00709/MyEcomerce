"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  Package,
  Search,
  ShoppingCart,
  Sparkles,
  Tag,
  Ticket,
  UserPlus,
} from "lucide-react";
import { baseCurrencySymbol } from "@/lib/currency";
import { apiClient } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useCartStore } from "@/stores/useCartStore";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface PublicCoupon {
  id: number;
  code: string;
  type: string;
  discount: number;
  discount_type: string;
  min_buy?: number;
  max_discount?: number;
  end_date?: string;
  note?: string;
  voucher_color?: string;
  banner?: string;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerCouponsPage() {
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const cart = useCartStore((s) => s.cart);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "cart_base" | "product_base" | "welcome_base">("all");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [applyingId, setApplyingId] = useState<number | null>(null);

  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ["customer-public-coupons"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<PublicCoupon[]>>("/coupons");
      return r.data.data || [];
    },
  });

  const stats = useMemo(() => {
    const cartWide = coupons.filter((c) => c.type === "cart_base" || (!c.type && c.type !== "product_base")).length;
    const productWise = coupons.filter((c) => c.type === "product_base").length;
    const welcome = coupons.filter((c) => c.type === "welcome_base").length;
    return { cartWide, productWise, welcome };
  }, [coupons]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      if (typeFilter !== "all" && c.type !== typeFilter) return false;
      if (q && !c.code.toLowerCase().includes(q) && !(c.note || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [coupons, search, typeFilter]);

  const handleCopy = async (c: PublicCoupon) => {
    await navigator.clipboard.writeText(c.code);
    setCopiedId(c.id);
    await notifySuccess(tr("Copied coupon code {code}!", { code: c.code }));
    setTimeout(() => setCopiedId((cur) => (cur === c.id ? null : cur)), 2000);
  };

  const handleApplyToCart = async (c: PublicCoupon) => {
    const ok = await confirmAction({
      title: tr("Apply coupon {code} to your cart?", { code: c.code }),
      text:
        c.discount_type === "percent"
          ? tr("Save {val}% on eligible items.", { val: c.discount })
          : tr("Save {sym}{val} on eligible items.", { sym: baseCurrencySymbol(), val: c.discount }),
      confirmButtonText: tr("Apply to Cart"),
      icon: "question",
    });
    if (!ok) return;
    setApplyingId(c.id);
    try {
      const success = await applyCoupon(c.code);
      if (success) {
        await notifySuccess(tr("Coupon {code} applied to your cart!", { code: c.code }));
      }
    } catch {
      await notifyError(tr("Could not apply coupon to current cart."));
    } finally {
      setApplyingId(null);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={3} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Coupons & Promo Vouchers")}
        subtitle={tr("Copy active storewide, product-wise, and welcome vouchers or apply them straight to your cart.")}
        badge={`${coupons.length} ${tr("Active Vouchers")}`}
        actions={
          <Link
            href="/cart"
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black active:scale-[0.98]"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            {tr("Go to Cart")} ({cart?.items?.length || 0}) <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <StatStrip
        items={[
          { label: tr("Available Vouchers"), value: coupons.length },
          { label: tr("Total Order Deals"), value: stats.cartWide, tone: "success" },
          { label: tr("Product-Wise"), value: stats.productWise },
          { label: tr("Welcome Perks"), value: stats.welcome, tone: "warning" },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative min-w-[210px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search coupon code or description...")}
            className={`ps-9 ${fieldCls}`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
          {(
            [
              { id: "all", label: tr("All") },
              { id: "cart_base", label: tr("Total Order") },
              { id: "product_base", label: tr("Product-Wise") },
              { id: "welcome_base", label: tr("New User") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                typeFilter === tab.id
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Ticket className="h-10 w-10" />}
            title={tr("No matching coupons right now")}
            description={tr("Check back soon for new seasonal discounts and member promo codes.")}
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => {
            const isNewUser = c.type === "welcome_base";
            const isProduct = c.type === "product_base";
            const isApplied = cart?.coupon_code && cart.coupon_code.toLowerCase() === c.code.toLowerCase();
            return (
              <div
                key={c.id}
                className="admin-card group flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] transition hover:border-[var(--admin-accent-border)]"
              >
                {/* Ticket Top Banner with Serrated Cutout Notches */}
                <div
                  className="relative overflow-hidden p-5 text-white"
                  style={{ backgroundColor: c.voucher_color || "#4F46E5" }}
                >
                  {c.banner && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.banner}
                      alt={c.code}
                      className="absolute inset-0 h-full w-full object-cover opacity-30 transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-br from-black/20 via-transparent to-black/35" />
                  {/* Ticket circular side notches */}
                  <span className="pointer-events-none absolute -bottom-2.5 -start-2.5 h-5 w-5 rounded-full bg-[var(--admin-card)]" />
                  <span className="pointer-events-none absolute -bottom-2.5 -end-2.5 h-5 w-5 rounded-full bg-[var(--admin-card)]" />

                  <div className="relative space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-black uppercase backdrop-blur-xs">
                        {isNewUser ? (
                          <UserPlus className="h-3 w-3" />
                        ) : isProduct ? (
                          <Package className="h-3 w-3" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        {isNewUser
                          ? tr("New User")
                          : isProduct
                          ? tr("Product-Wise")
                          : tr("Total Order")}
                      </span>
                      <Badge tone={isApplied ? "success" : "default"}>
                        {isApplied ? tr("Applied") : tr("Active")}
                      </Badge>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 border-y border-dashed border-white/35 py-3">
                      <span className="font-mono text-xl font-black tracking-widest">{c.code}</span>
                      <span className="shrink-0 text-2xl font-black tabular-nums">
                        {c.discount_type === "percent"
                          ? `${c.discount}% OFF`
                          : `${baseCurrencySymbol()}${c.discount} OFF`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 p-4 text-xs">
                  <p className="min-h-[2rem] font-bold text-[var(--admin-ink)]">
                    {c.note ||
                      (isProduct
                        ? tr("Valid on selected promotional catalog products.")
                        : tr("Apply on your shopping cart to unlock instant savings."))}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 py-2 text-[11px] text-[var(--admin-muted)]">
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--admin-ink)]">
                      <Tag className="h-3 w-3 text-[var(--admin-muted)]" />
                      {tr("Min Spend")}: {baseCurrencySymbol()}
                      {c.min_buy || 0}
                    </span>
                    {c.end_date && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" />
                        {c.end_date}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(c)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.98]"
                    >
                      {copiedId === c.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === c.id ? tr("Copied!") : tr("Copy Code")}
                    </button>
                    <button
                      type="button"
                      disabled={applyingId === c.id}
                      onClick={() => handleApplyToCart(c)}
                      className="admin-accent-btn inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-black cursor-pointer active:scale-[0.98] disabled:opacity-50"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      {applyingId === c.id ? tr("Applying...") : tr("Apply to Cart")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
