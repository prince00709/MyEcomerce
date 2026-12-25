"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { OrderListSkeleton } from "@/components/skeletons";
import { Button, EmptyState, PaginationBar } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerOrdersPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const fetchCart = useCartStore((s) => s.fetchCart);
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-orders", page],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<
          Array<{
            id: number;
            code: string;
            date: string;
            grand_total_formatted: string;
            delivery_status: string;
            payment_status: string;
            items_count: number;
          }>
        > & { meta: { current_page: number; last_page: number } }
      >(`/customer/orders?page=${page}`);
      return r.data;
    },
  });

  const handleReorder = async (id: number) => {
    try {
      const r = await apiClient.post(`/customer/orders/${id}/reorder`);
      await fetchCart();
      notify.success(r.data.message);
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const handleCancel = async (id: number) => {
    try {
      const r = await apiClient.post(`/customer/orders/${id}/cancel`);
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["customer-orders"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <OrderListSkeleton />;
  const orders = data?.data || [];

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
        {isArabic ? "سجل طلباتي" : "Purchase History & Orders"}
      </h1>

      {orders.length === 0 ? (
        <EmptyState title={isArabic ? "لا توجد طلبات حتى الآن" : "No orders found"} />
      ) : (
        <div className="space-y-3">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--sg-border)] bg-white p-5"
            >
              <div>
                <Link href={`/customer/orders/${ord.id}`} className="font-mono text-sm font-extrabold hover:text-[var(--sg-red)]">
                  #{ord.code}
                </Link>
                <div className="mt-1 text-xs text-[var(--sg-muted)]">
                  {ord.date} • {ord.items_count} {isArabic ? "منتجات" : "items"}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[var(--sg-surface)] px-3 py-1 text-xs font-bold uppercase">
                  {ord.delivery_status}
                </span>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase text-emerald-700">
                  {ord.payment_status}
                </span>
                <span className="text-sm font-extrabold text-[var(--sg-red)]">{ord.grand_total_formatted}</span>
              </div>

              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => handleReorder(ord.id)}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  {isArabic ? "إعادة الطلب" : "Reorder"}
                </Button>
                {ord.delivery_status === "pending" && (
                  <Button size="sm" variant="danger" onClick={() => handleCancel(ord.id)}>
                    {isArabic ? "إلغاء" : "Cancel"}
                  </Button>
                )}
                <Link href={`/customer/orders/${ord.id}`}>
                  <Button size="sm">{isArabic ? "التفاصيل" : "View"}</Button>
                </Link>
              </div>
            </div>
          ))}

          {data?.meta && (
            <PaginationBar
              currentPage={data.meta.current_page}
              lastPage={data.meta.last_page}
              onPageChange={setPage}
            />
          )}
        </div>
      )}
    </div>
  );
}
