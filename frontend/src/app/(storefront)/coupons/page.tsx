"use client";

import React from "react";
import { baseCurrencyCode } from "@/lib/currency";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Copy, Tag, Calendar, ArrowRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface PublicCoupon {
  id: number;
  code: string;
  type: string;
  discount: number;
  discount_type: string;
  start_date: string | null;
  end_date: string | null;
}

export default function CouponsPage() {
  const { isArabic } = useApp();
  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ["public-coupons"],
    queryFn: async () => (await apiClient.get<ApiResponse<PublicCoupon[]>>("/coupons")).data.data || [],
  });

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify.success(tr("Coupon code {code} copied!", { code: code }));
    } catch {
      notify.info(tr("Code: {code}", { code: code }));
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container space-y-6">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-[var(--sg-red)]">
            <Tag className="h-3.5 w-3.5" />
            <span>{tr("Active Discount Vouchers")}</span>
          </div>
          <h1 className="mt-2 text-2xl font-black text-[var(--sg-black)] sm:text-3xl">
            {tr("Available Promo Coupons")}
          </h1>
          <p className="mt-1 text-sm text-[var(--sg-muted)]">
            {tr("Copy any active voucher code below and apply it in your cart at checkout.")}
          </p>
        </div>

        {isLoading ? (
          <ProductGridSkeleton count={4} />
        ) : coupons.length === 0 ? (
          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-12 text-center">
            <Tag className="mx-auto h-10 w-10 text-[var(--sg-muted)]" />
            <h2 className="mt-3 text-base font-extrabold">{tr("No Active Coupons Right Now")}</h2>
            <p className="mt-1 text-sm text-[var(--sg-muted)]">
              {tr("Explore Today's Deals and wholesale discounts in the catalog.")}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link href="/todays-deal"><Button>{tr("Browse Today's Deals")} <ArrowRight className="h-4 w-4" /></Button></Link>
              <Link href="/search"><Button variant="outline">{tr("Browse Catalog")}</Button></Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {coupons.map((c) => (
              <div key={c.id} className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-xs">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-red-50 px-3 py-1 font-mono text-sm font-black tracking-wider text-[var(--sg-red)]">
                      {c.code}
                    </span>
                    <span className="text-lg font-black text-[var(--sg-black)]">
                      {c.discount_type === "percent" ? tr("{discount}% OFF", { discount: c.discount }) : tr("{discount} {currency} OFF", { discount: c.discount, currency: baseCurrencyCode() })}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-[var(--sg-muted)]">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{c.end_date ? tr("Valid until {end_date}", { end_date: c.end_date }) : tr("Limited-time offer")}</span>
                  </div>
                </div>
                <div className="mt-5 flex items-center gap-2">
                  <Button type="button" size="sm" className="flex-1" onClick={() => copyCode(c.code)}>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{tr("Copy Code")}</span>
                  </Button>
                  <Link href="/cart">
                    <Button type="button" size="sm" variant="outline">{tr("Use in Cart")}</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
