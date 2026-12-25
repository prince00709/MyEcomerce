"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Copy, Tag, Calendar, ArrowRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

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
      notify.success(isArabic ? `تم نسخ الكود ${code}` : `Coupon code ${code} copied!`);
    } catch {
      notify.info(`Code: ${code}`);
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container space-y-6">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-[var(--sg-red)]">
            <Tag className="h-3.5 w-3.5" />
            <span>{isArabic ? "عروض وكوبونات إيكوميرس نكست" : "Active Discount Vouchers"}</span>
          </div>
          <h1 className="mt-2 text-2xl font-black text-[var(--sg-black)] sm:text-3xl">
            {isArabic ? "كوبونات الخصم المتاحة" : "Available Promo Coupons"}
          </h1>
          <p className="mt-1 text-sm text-[var(--sg-muted)]">
            {isArabic
              ? "انسخ الكود وطبّقه في سلة المشتريات للحصول على خصم فوري على قطع الغيار."
              : "Copy any active voucher code below and apply it in your cart at checkout."}
          </p>
        </div>

        {isLoading ? (
          <ProductGridSkeleton count={4} />
        ) : coupons.length === 0 ? (
          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-12 text-center">
            <Tag className="mx-auto h-10 w-10 text-[var(--sg-muted)]" />
            <h2 className="mt-3 text-base font-extrabold">{isArabic ? "لا توجد كوبونات نشطة حالياً" : "No Active Coupons Right Now"}</h2>
            <p className="mt-1 text-sm text-[var(--sg-muted)]">
              {isArabic ? "تصفح عروض اليوم والصفقات المخفضة بدلاً من ذلك." : "Explore Today's Deals and wholesale discounts in the catalog."}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link href="/todays-deal"><Button>{isArabic ? "عروض اليوم" : "Browse Today's Deals"} <ArrowRight className="h-4 w-4" /></Button></Link>
              <Link href="/search"><Button variant="outline">{isArabic ? "تصفح الكتالوج" : "Browse Catalog"}</Button></Link>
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
                      {c.discount_type === "percent" ? `${c.discount}% OFF` : `${c.discount} SAR OFF`}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-[var(--sg-muted)]">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{c.end_date ? `Valid until ${c.end_date}` : "Limited-time offer"}</span>
                  </div>
                </div>
                <div className="mt-5 flex items-center gap-2">
                  <Button type="button" size="sm" className="flex-1" onClick={() => copyCode(c.code)}>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{isArabic ? "نسخ الكود" : "Copy Code"}</span>
                  </Button>
                  <Link href="/cart">
                    <Button type="button" size="sm" variant="outline">{isArabic ? "السلة" : "Use in Cart"}</Button>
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
