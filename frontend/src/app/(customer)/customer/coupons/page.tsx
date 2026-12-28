"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Copy, Search, Sparkles, Ticket, UserPlus } from "lucide-react";
import { baseCurrencySymbol } from "@/lib/currency";
import { apiClient } from "@/lib/api-client";
import { notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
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

export default function CustomerCouponsPage() {
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ["customer-public-coupons"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<PublicCoupon[]>>("/coupons");
      return r.data.data || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter(
      (c) => !q || c.code.toLowerCase().includes(q) || (c.note || "").toLowerCase().includes(q)
    );
  }, [coupons, search]);

  const handleCopy = async (c: PublicCoupon) => {
    await navigator.clipboard.writeText(c.code);
    setCopiedId(c.id);
    await notifySuccess(tr("Copied coupon code {code}!", { code: c.code }));
    setTimeout(() => setCopiedId((cur) => (cur === c.id ? null : cur)), 2000);
  };

  if (isLoading) return <TableSkeleton rows={4} cols={3} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Coupons & Promo Vouchers")}
        subtitle={tr("Copy active storewide, product-wise, and new-user first-order codes to apply at checkout.")}
        badge={`${coupons.length} ${tr("Available")}`}
        actions={
          <Link href="/cart" className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black">
            {tr("Apply at Checkout")} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search coupon code...")}
            className="border-[var(--admin-line)] bg-[var(--admin-raised)] ps-9 text-[var(--admin-ink)]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState icon={<Ticket className="h-10 w-10" />} title={tr("No active coupons right now")} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => {
            const isNewUser = c.type === "welcome_base";
            const isProduct = c.type === "product_base";
            return (
              <div
                key={c.id}
                className="admin-card flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]"
              >
                <div
                  className="relative overflow-hidden p-5 text-white"
                  style={{ backgroundColor: c.voucher_color || "#4F46E5" }}
                >
                  {c.banner && (
                    <img src={c.banner} alt={c.code} className="absolute inset-0 h-full w-full object-cover opacity-35" />
                  )}
                  <div className="relative space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-black uppercase backdrop-blur-xs">
                        {isNewUser ? <UserPlus className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                        {isNewUser ? tr("New User") : isProduct ? tr("Product-Wise") : tr("Total Order")}
                      </span>
                      <Badge tone="success">{tr("Active")}</Badge>
                    </div>

                    <div className="flex items-baseline justify-between border-y border-dashed border-white/35 py-3">
                      <span className="font-mono text-2xl font-black tracking-widest">{c.code}</span>
                      <span className="text-2xl font-black">
                        {c.discount_type === "percent" ? `${c.discount}% OFF` : `${baseCurrencySymbol()}${c.discount} OFF`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 p-4 text-xs">
                  {c.note && <p className="font-bold text-[var(--admin-ink)]">{c.note}</p>}
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[var(--admin-muted)]">
                    <span>
                      {tr("Min Spend")}: {baseCurrencySymbol()}{c.min_buy || 0}
                    </span>
                    {c.end_date && (
                      <span>
                        {tr("Valid until")} {c.end_date}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 border-t border-[var(--admin-line)] pt-3">
                    <button
                      type="button"
                      onClick={() => handleCopy(c)}
                      className="admin-accent-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
                    >
                      {copiedId === c.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId === c.id ? tr("Copied!") : tr("Copy Code")}
                    </button>
                    <Link
                      href="/cart"
                      className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-2 text-xs font-bold text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)]"
                    >
                      {tr("Use")}
                    </Link>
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
