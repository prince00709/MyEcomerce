"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { OrderDetailsSkeleton } from "@/components/skeletons";
import { Button, ErrorState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { isArabic } = useApp();

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["customer-order", params.id],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<{
          id: number;
          code: string;
          date: string;
          delivery_status: string;
          payment_status: string;
          payment_type: string;
          grand_total_formatted: string;
          shipping_address: Record<string, string>;
          invoice_url: string;
          items: Array<{
            id: number;
            product_name: string;
            variation?: string;
            quantity: number;
            price_formatted: string;
            delivery_status: string;
          }>;
        }>
      >(`/customer/orders/${params.id}`);
      return r.data.data;
    },
  });

  if (isLoading) return <OrderDetailsSkeleton />;
  if (isError || !order) return <ErrorState message="Order not found." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <div>
          <h1 className="font-mono text-xl font-extrabold">#{order.code}</h1>
          <p className="text-xs text-[var(--sg-muted)]">
            {order.date} • {order.payment_type}
          </p>
        </div>
        <a href={order.invoice_url} target="_blank" rel="noreferrer">
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4" />
            {isArabic ? "تحميل الفاتورة PDF" : "Download PDF Invoice"}
          </Button>
        </a>
      </div>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
        <h2 className="text-sm font-extrabold">{isArabic ? "القطع المطلوبة" : "Order Items"}</h2>
        {order.items.map((item) => (
          <div key={item.id} className="flex items-center justify-between border-b border-[var(--sg-border)] pb-3 text-sm">
            <div>
              <div className="font-bold">{item.product_name}</div>
              {item.variation && <div className="text-xs text-[var(--sg-muted)]">{item.variation}</div>}
              <div className="text-xs text-[var(--sg-muted)]">Qty: {item.quantity} • {item.delivery_status}</div>
            </div>
            <span className="font-extrabold">{item.price_formatted}</span>
          </div>
        ))}
        <div className="flex justify-between pt-2 text-base font-extrabold">
          <span>{isArabic ? "الإجمالي" : "Grand Total"}</span>
          <span className="text-[var(--sg-red)]">{order.grand_total_formatted}</span>
        </div>
      </div>
    </div>
  );
}
