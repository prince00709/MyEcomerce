"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerOrdersPage() {
  const { isArabic } = useApp();
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["seller-orders"],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<
          Array<{
            id: number;
            code: string;
            customer_name: string;
            date: string;
            grand_total_formatted: string;
            delivery_status: string;
            payment_status: string;
          }>
        >
      >("/seller/orders");
      return r.data.data || [];
    },
  });

  if (isLoading) return <TableSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
        {tr("Shop Orders")}
      </h1>
      {orders.length === 0 ? (
        <EmptyState title={tr("No shop orders yet")} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--sg-border)] bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-xs text-[var(--sg-muted)]">
                <th className="p-3.5 text-start">{tr("Code")}</th>
                <th className="p-3.5 text-start">{tr("Customer")}</th>
                <th className="p-3.5 text-start">{tr("Date")}</th>
                <th className="p-3.5 text-start">{tr("Total")}</th>
                <th className="p-3.5 text-start">{tr("Status")}</th>
                <th className="p-3.5 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((ord) => (
                <tr key={ord.id} className="border-b border-[var(--sg-border)]">
                  <td className="p-3.5 font-mono text-xs font-bold">#{ord.code}</td>
                  <td className="p-3.5">{ord.customer_name}</td>
                  <td className="p-3.5 text-xs text-[var(--sg-muted)]">{ord.date}</td>
                  <td className="p-3.5 font-bold text-[var(--sg-red)]">{ord.grand_total_formatted}</td>
                  <td className="p-3.5">
                    <span className="rounded-full bg-[var(--sg-surface)] px-2.5 py-0.5 text-[11px] font-bold uppercase">
                      {ord.delivery_status}
                    </span>
                  </td>
                  <td className="p-3.5 text-end">
                    <Link href={`/seller/orders/${ord.id}`} className="text-xs font-bold text-[var(--sg-red)] hover:underline">
                      {tr("Manage")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
