"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Package, ShoppingBag } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { Button } from "@/components/ui/primitives";

function OrderConfirmedContent() {
  const params = useSearchParams();
  const { user, isArabic } = useApp();
  const codes = (params.get("codes") || "").split(",").filter(Boolean);
  const total = params.get("total") || "";

  return (
    <div className="bg-[var(--sg-surface)] py-14">
      <div className="sg-container max-w-xl">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--sg-black)]">
            {isArabic ? "تم استلام طلبك بنجاح!" : "Order Placed Successfully!"}
          </h1>
          <p className="mt-2 text-sm text-[var(--sg-muted)]">
            {isArabic
              ? "شكراً لتسوقك من إيكوميرس نكست. سنبدأ بتجهيز قطع الغيار فوراً."
              : "Thank you for ordering from ecomerceNext. Our fulfillment warehouse is preparing your parts."}
          </p>

          {codes.length > 0 && (
            <div className="mt-6 rounded-xl bg-[var(--sg-surface)] p-4">
              <div className="text-xs text-[var(--sg-muted)]">{isArabic ? "رقم الطلب" : "Order Reference"}</div>
              <div className="mt-1 font-mono text-lg font-extrabold text-[var(--sg-black)]">
                {codes.join(" • ")}
              </div>
              {total && <div className="mt-1 text-sm font-bold text-[var(--sg-red)]">{total}</div>}
            </div>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {user && (
              <Link href="/customer/orders">
                <Button>
                  <Package className="h-4 w-4" />
                  {isArabic ? "عرض طلباتي" : "View My Orders"}
                </Button>
              </Link>
            )}
            <Link href="/search">
              <Button variant="outline">
                <ShoppingBag className="h-4 w-4" />
                {isArabic ? "متابعة التسوق" : "Continue Shopping"}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderConfirmedPage() {
  return (
    <Suspense fallback={<div className="sg-container py-14" />}>
      <OrderConfirmedContent />
    </Suspense>
  );
}
