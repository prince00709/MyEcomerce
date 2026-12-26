"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Package, ShoppingBag } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { Button } from "@/components/ui/primitives";
import { tr } from "@/lib/i18n";

function OrderConfirmedContent() {
  const params = useSearchParams();
  const { user, isArabic } = useApp();
  const codes = (params.get("codes") || "").split(",").filter(Boolean);
  const total = params.get("total") || "";
  const paymentFailed = params.get("payment") === "failed";

  return (
    <div className="bg-[var(--sg-surface)] py-14">
      <div className="sg-container max-w-xl">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-8 text-center shadow-sm">
          <div
            className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${
              paymentFailed ? "bg-amber-100 text-amber-600" : "bg-emerald-100 text-emerald-600"
            }`}
          >
            {paymentFailed ? <AlertTriangle className="h-9 w-9" /> : <CheckCircle2 className="h-9 w-9" />}
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--sg-black)]">
            {paymentFailed
              ? tr("Order Placed — Payment Not Completed")
              : tr("Order Placed Successfully!")}
          </h1>
          {paymentFailed ? (
            <p className="mt-2 text-sm text-amber-700">
              {tr("Your order is saved as unpaid. Please retry the payment or contact support to complete it.")}
            </p>
          ) : (
            <p className="mt-2 text-sm text-[var(--sg-muted)]">
              {tr("Thank you for ordering from ecomerceNext. Our fulfillment warehouse is preparing your parts.")}
            </p>
          )}

          {codes.length > 0 && (
            <div className="mt-6 rounded-xl bg-[var(--sg-surface)] p-4">
              <div className="text-xs text-[var(--sg-muted)]">{tr("Order Reference")}</div>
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
                  {tr("View My Orders")}
                </Button>
              </Link>
            )}
            <Link href="/search">
              <Button variant="outline">
                <ShoppingBag className="h-4 w-4" />
                {tr("Continue Shopping")}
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
