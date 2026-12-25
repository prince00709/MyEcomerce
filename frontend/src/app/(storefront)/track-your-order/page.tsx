"use client";

import React, { useState } from "react";
import { PackageSearch } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

interface TrackedOrder {
  code: string;
  date: string;
  delivery_status: string;
  payment_status: string;
  grand_total_formatted: string;
  items: Array<{ product_name: string; quantity: number; price_formatted: string; delivery_status: string }>;
}

export default function TrackOrderPage() {
  const { isArabic } = useApp();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    try {
      const res = await apiClient.get<ApiResponse<TrackedOrder>>(
        `/orders/track?order_code=${encodeURIComponent(code.trim())}`
      );
      setOrder(res.data.data);
    } catch (err) {
      setOrder(null);
      notify.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-12">
      <div className="sg-container max-w-2xl space-y-6">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--sg-red)]">
            <PackageSearch className="h-4 w-4" />
            <span>{isArabic ? "تتبع شحنتك" : "ORDER TRACKING"}</span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold text-[var(--sg-black)]">
            {isArabic ? "تتبع حالة طلبك" : "Track Your ecomerceNext Order"}
          </h1>
          <form onSubmit={handleTrack} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Input
              required
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={isArabic ? "أدخل رقم الطلب (مثال: 20260101-123456)" : "Enter order code (e.g. 20260101-123456)"}
              className="flex-1"
            />
            <Button type="submit" disabled={loading}>
              {loading ? "..." : isArabic ? "تتبع الآن" : "Track Order"}
            </Button>
          </form>
        </div>

        {order && (
          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sg-border)] pb-3">
              <div>
                <div className="text-xs text-[var(--sg-muted)]">{isArabic ? "رقم الطلب" : "Order Code"}</div>
                <div className="font-mono text-base font-extrabold">{order.code}</div>
              </div>
              <div className="flex gap-2">
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase text-amber-800">
                  {order.delivery_status}
                </span>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase text-emerald-800">
                  {order.payment_status}
                </span>
              </div>
            </div>
            <div className="space-y-2">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-sm">
                  <span>
                    {item.product_name} × {item.quantity}
                  </span>
                  <span className="font-bold">{item.price_formatted}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-between border-t border-[var(--sg-border)] pt-3 text-base font-extrabold">
              <span>{isArabic ? "الإجمالي" : "Grand Total"}</span>
              <span className="text-[var(--sg-red)]">{order.grand_total_formatted}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
