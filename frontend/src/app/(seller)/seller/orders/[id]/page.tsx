"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { OrderDetailsSkeleton } from "@/components/skeletons";
import { Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const qc = useQueryClient();

  const { data: order, isLoading } = useQuery({
    queryKey: ["seller-order", params.id],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<{
          id: number;
          code: string;
          delivery_status: string;
          payment_status: string;
          grand_total_formatted: string;
          items: Array<{ id: number; product_name: string; quantity: number; price_formatted: string }>;
        }>
      >(`/seller/orders/${params.id}`);
      return r.data.data;
    },
  });

  if (isLoading || !order) return <OrderDetailsSkeleton />;

  const updateStatus = async (payload: { delivery_status?: string; payment_status?: string }) => {
    try {
      const r = await apiClient.put(`/seller/orders/${order.id}/status`, payload);
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["seller-order", params.id] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <div>
          <h1 className="font-mono text-xl font-extrabold">#{order.code}</h1>
          <div className="mt-1 text-sm font-bold text-[var(--sg-red)]">{order.grand_total_formatted}</div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Select
            value={order.delivery_status}
            onChange={(e) => updateStatus({ delivery_status: e.target.value })}
            className="w-44"
          >
            <option value="pending">{tr("Pending")}</option>
            <option value="confirmed">{tr("Confirmed")}</option>
            <option value="picked_up">{tr("Picked Up")}</option>
            <option value="on_the_way">{tr("On The Way")}</option>
            <option value="delivered">{tr("Delivered")}</option>
            <option value="cancelled">{tr("Cancelled")}</option>
          </Select>
          <Select
            value={order.payment_status}
            onChange={(e) => updateStatus({ payment_status: e.target.value })}
            className="w-36"
          >
            <option value="unpaid">{tr("Unpaid")}</option>
            <option value="paid">{tr("Paid")}</option>
          </Select>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-3">
        {order.items.map((item) => (
          <div key={item.id} className="flex items-center justify-between border-b border-[var(--sg-border)] pb-3 text-sm">
            <span>{item.product_name} × {item.quantity}</span>
            <span className="font-bold">{item.price_formatted}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
