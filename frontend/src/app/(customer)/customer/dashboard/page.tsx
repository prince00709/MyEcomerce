"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Building2, FileText, Heart, Package, ShoppingCart, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { CustomerDashboardSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";

interface CustomerDashboardData {
  stats: {
    orders_count: number;
    pending_orders: number;
    wishlist_count: number;
    cart_count: number;
    rfq_count: number;
    wallet_balance_formatted: string;
    total_spent_formatted: string;
  };
  recent_orders: Array<{
    id: number;
    code: string;
    date: string;
    grand_total_formatted: string;
    delivery_status: string;
    payment_status: string;
  }>;
  b2b: {
    is_b2b: boolean;
    company_name?: string;
    status?: string;
  };
}

export default function CustomerDashboardPage() {
  const { isArabic } = useApp();
  const { data, isLoading } = useQuery({
    queryKey: ["customer-dashboard"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerDashboardData>>("/customer/dashboard");
      return r.data.data;
    },
  });

  if (isLoading || !data) return <CustomerDashboardSkeleton />;

  const cards = [
    { label: isArabic ? "إجمالي الطلبات" : "Total Orders", value: data.stats?.orders_count ?? 0, icon: Package, href: "/customer/orders" },
    { label: isArabic ? "المفضلة" : "Saved Parts", value: data.stats?.wishlist_count ?? 0, icon: Heart, href: "/customer/wishlist" },
    { label: isArabic ? "طلبات التسعير" : "My RFQs", value: data.stats?.rfq_count ?? 0, icon: FileText, href: "/customer/rfqs" },
    { label: isArabic ? "رصيد المحفظة" : "Wallet Balance", value: data.stats?.wallet_balance_formatted ?? "SAR 0.00", icon: Wallet, href: "/customer/wallet" },
  ];

  return (
    <div className="space-y-6">
      {data.b2b?.is_b2b && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#111111] p-5 text-white">
          <div className="flex items-center gap-3">
            <Building2 className="h-6 w-6 text-[var(--sg-red)]" />
            <div>
              <div className="text-sm font-extrabold">{data.b2b.company_name}</div>
              <div className="text-xs text-white/70">
                {isArabic ? "حالة حساب الأعمال:" : "B2B Account Status:"}{" "}
                <span className="font-bold uppercase text-emerald-400">{data.b2b.status}</span>
              </div>
            </div>
          </div>
          <Link href="/quick-order" className="rounded-lg bg-[var(--sg-red)] px-4 py-2 text-xs font-bold text-white">
            {isArabic ? "الطلب السريع برقم SKU" : "Launch Quick Order"}
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              href={c.href}
              className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 transition hover:border-[var(--sg-red)]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--sg-muted)]">{c.label}</span>
                <Icon className="h-5 w-5 text-[var(--sg-red)]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[var(--sg-black)]">{c.value}</div>
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[var(--sg-black)]">
            {isArabic ? "أحدث الطلبات" : "Recent Orders"}
          </h3>
          <Link href="/customer/orders" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
            {isArabic ? "عرض الكل" : "View All"}
          </Link>
        </div>

        {data.recent_orders.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--sg-muted)]">
            <ShoppingCart className="mx-auto mb-2 h-8 w-8 opacity-40" />
            {isArabic ? "لم تقم بأي طلبات بعد." : "You haven't placed any orders yet."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--sg-border)] text-start text-xs text-[var(--sg-muted)]">
                  <th className="py-2.5 text-start">{isArabic ? "رقم الطلب" : "Code"}</th>
                  <th className="py-2.5 text-start">{isArabic ? "التاريخ" : "Date"}</th>
                  <th className="py-2.5 text-start">{isArabic ? "الإجمالي" : "Total"}</th>
                  <th className="py-2.5 text-start">{isArabic ? "الحالة" : "Status"}</th>
                  <th className="py-2.5 text-end">{isArabic ? "الإجراء" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_orders.map((ord) => (
                  <tr key={ord.id} className="border-b border-[var(--sg-border)]">
                    <td className="py-3 font-mono text-xs font-bold">{ord.code}</td>
                    <td className="py-3 text-xs text-[var(--sg-muted)]">{ord.date}</td>
                    <td className="py-3 font-bold">{ord.grand_total_formatted}</td>
                    <td className="py-3">
                      <span className="rounded-full bg-[var(--sg-surface)] px-2.5 py-0.5 text-[11px] font-bold uppercase">
                        {ord.delivery_status}
                      </span>
                    </td>
                    <td className="py-3 text-end">
                      <Link
                        href={`/customer/orders/${ord.id}`}
                        className="text-xs font-bold text-[var(--sg-red)] hover:underline"
                      >
                        {isArabic ? "التفاصيل" : "Details"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
