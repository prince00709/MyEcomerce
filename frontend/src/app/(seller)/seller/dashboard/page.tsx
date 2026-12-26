"use client";

import React from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Box, DollarSign, Package, Star } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { SellerDashboardSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { currentLocale, formatLocaleDate, formatLocaleNumber, tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

interface SellerDashboardData {
  shop?: { name: string; rating: number; verification_status: number };
  stats: {
    products_count: number;
    orders_count: number;
    pending_orders: number;
    total_sales_formatted: string;
    balance_formatted: string;
    rating: number;
  };
  sales_chart: Array<{ day: string; total: number }>;
  recent_orders: Array<{
    id: number;
    code: string;
    date: string;
    grand_total_formatted: string;
    delivery_status: string;
  }>;
}

export default function SellerDashboardPage() {
  const { isArabic } = useApp();
  const { data, isLoading } = useQuery({
    queryKey: ["seller-dashboard"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<SellerDashboardData>>("/seller/dashboard");
      return r.data.data;
    },
  });

  if (isLoading || !data) return <SellerDashboardSkeleton />;

  const stats = data.stats ?? {
    products_count: 0,
    orders_count: 0,
    pending_orders: 0,
    total_sales_formatted: `${baseCurrencySymbol()} 0.00`,
    balance_formatted: `${baseCurrencySymbol()} 0.00`,
    rating: 0,
  };

  const kpis = [
    { label: tr("Total Products"), value: formatLocaleNumber(Number(stats.products_count ?? 0)), icon: Box },
    { label: tr("Total Orders"), value: formatLocaleNumber(Number(stats.orders_count ?? 0)), icon: Package },
    { label: tr("Total Sales"), value: stats.total_sales_formatted || `${baseCurrencySymbol()} 0.00`, icon: DollarSign },
    { label: tr("Shop Rating"), value: formatLocaleNumber(Number(stats.rating || 0), { minimumFractionDigits: 1, maximumFractionDigits: 1 }), icon: Star },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--sg-muted)]">{k.label}</span>
                <Icon className="h-5 w-5 text-[var(--sg-red)]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[var(--sg-black)]">{k.value}</div>
            </div>
          );
        })}
      </div>

      {/* Sales Analytics Chart */}
      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <h3 className="mb-4 text-base font-extrabold text-[var(--sg-black)]">
          {tr("14-Day Sales Performance")}
        </h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart key={currentLocale()} data={data.sales_chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EC" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} tickFormatter={(value: string) => formatLocaleDate(`1 ${value}`, { month: "short", year: "numeric" })} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(value: number) => formatLocaleNumber(value)} />
              <Tooltip labelFormatter={(value) => formatLocaleDate(`1 ${value}`, { month: "short", year: "numeric" })} />
              <Bar dataKey="total" name={tr("Total Sales")} fill="#E31824" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-extrabold">{tr("Recent Shop Orders")}</h3>
          <Link href="/seller/orders" className="text-xs font-bold text-[var(--sg-red)] hover:underline">
            {tr("View All")}
          </Link>
        </div>
        <div className="space-y-2.5">
          {data.recent_orders.map((ord) => (
            <Link
              key={ord.id}
              href={`/seller/orders/${ord.id}`}
              className="flex items-center justify-between rounded-xl border border-[var(--sg-border)] p-3.5 hover:border-[var(--sg-red)]"
            >
              <div>
                <div className="font-mono text-xs font-extrabold">#{ord.code}</div>
                <div className="text-[11px] text-[var(--sg-muted)]">{formatLocaleDate(ord.date)}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-[var(--sg-surface)] px-2.5 py-0.5 text-[11px] font-bold uppercase">
                  {formatStatusLabel(ord.delivery_status)}
                </span>
                <span className="text-sm font-extrabold text-[var(--sg-red)]">{ord.grand_total_formatted}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
