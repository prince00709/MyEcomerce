"use client";

import React, { useState } from "react";
import { baseCurrencySymbol, baseCurrencyCode } from "@/lib/currency";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  LayoutGrid,
  Tag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAdminThemeColors } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import {
  ExportCsvButton,
  IntervalTabs,
  exportRowsToCsv,
  formatCompact,
  formatSar,
} from "./reportUtils";
import { tr } from "@/lib/i18n";

interface EarningPayoutPayload {
  year: number;
  available_years: number[];
  total_sales_alltime: number;
  total_sales_alltime_formatted: string;
  sales_this_month: number;
  sales_this_month_formatted: string;
  sales_growth_pct: number;
  total_payouts: number;
  total_payouts_formatted: string;
  payout_this_month: number;
  payout_this_month_formatted: string;
  net_retained: number;
  net_retained_formatted: string;
  total_commission: number;
  total_commission_formatted: string;
  total_categories: number;
  top_categories: Array<{
    id: number;
    name: string;
    total: number;
    formatted: string;
    units_sold: number;
    share_pct: number;
  }>;
  total_brands: number;
  top_brands: Array<{
    id: number;
    name: string;
    total: number;
    formatted: string;
    units_sold: number;
    share_pct: number;
  }>;
  sales_stat: Array<{ month: string; short: string; total: number; orders: number; formatted_price: string }>;
  payout_stat: Array<{ month: string; short: string; total: number; formatted_price: string }>;
}

interface CategoryBreakdownPayload {
  interval_type: string;
  total: number;
  total_formatted: string;
  items: Array<{ key: string; label: string; value: number; color: string }>;
}

interface AnalyticSeriesPayload {
  interval_type: string;
  total: number;
  series: Array<{ time: string; full_label: string; total: number; orders?: number; highlight: boolean }>;
}

const CAT_COLORS = ["#F0416C", "#FFC700", "#1D82FA", "#51CC8A", "#8F60EE"];
const BRAND_COLORS = ["#22C55E", "#1D82FA", "#8F60EE", "#FE884D", "#F0416C"];

export function EarningPayoutReportTab() {
  const themeColors = useAdminThemeColors();
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [netSalesInterval, setNetSalesInterval] = useState<"ALL" | "DAY" | "WEEK" | "MONTH">("ALL");
  const [payoutsInterval, setPayoutsInterval] = useState<"ALL" | "DAY" | "WEEK" | "MONTH">("ALL");
  const [saleAnalyticInterval, setSaleAnalyticInterval] = useState<"ALL" | "TODAY" | "WEEK" | "MONTH">("ALL");
  const [payoutAnalyticInterval, setPayoutAnalyticInterval] = useState<"ALL" | "TODAY" | "WEEK" | "MONTH">("ALL");

  const { data: overview, isLoading } = useQuery({
    queryKey: ["admin-report-earning-payout", year],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<EarningPayoutPayload>>("/admin/reports/earning-payout", { params: { year } }))
        .data.data,
  });

  const { data: netSales, isFetching: loadingNetSales } = useQuery({
    queryKey: ["admin-report-net-sales", netSalesInterval],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<CategoryBreakdownPayload>>("/admin/reports/earning-payout/net-sales", {
          params: { interval_type: netSalesInterval },
        })
      ).data.data,
  });

  const { data: payoutsData, isFetching: loadingPayouts } = useQuery({
    queryKey: ["admin-report-payouts-breakdown", payoutsInterval],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<CategoryBreakdownPayload>>("/admin/reports/earning-payout/payouts", {
          params: { interval_type: payoutsInterval },
        })
      ).data.data,
  });

  const { data: saleAnalytic, isFetching: loadingSaleAnalytic } = useQuery({
    queryKey: ["admin-report-sale-analytic", saleAnalyticInterval, year],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<AnalyticSeriesPayload>>("/admin/reports/earning-payout/sale-analytic", {
          params: { interval_type: saleAnalyticInterval, year },
        })
      ).data.data,
  });

  const { data: payoutAnalytic, isFetching: loadingPayoutAnalytic } = useQuery({
    queryKey: ["admin-report-payout-analytic", payoutAnalyticInterval, year],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<AnalyticSeriesPayload>>("/admin/reports/earning-payout/payout-analytic", {
          params: { interval_type: payoutAnalyticInterval, year },
        })
      ).data.data,
  });

  if (isLoading || !overview) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-2xl bg-white" />
          <div className="h-80 animate-pulse rounded-2xl bg-white" />
        </div>
      </div>
    );
  }

  const handleExportMonthly = () => {
    exportRowsToCsv(
      `earning-payout-report-${overview.year}`,
      [tr("Month"), tr("Sales ({currency})", { currency: baseCurrencyCode() }), tr("Orders"), tr("Payouts ({currency})", { currency: baseCurrencyCode() }), tr("Net ({currency})", { currency: baseCurrencyCode() })],
      overview.sales_stat.map((s, idx) => {
        const p = overview.payout_stat[idx]?.total ?? 0;
        return [s.month, s.total, s.orders, p, (s.total - p).toFixed(2)];
      }),
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Year Selector + Net Retained Pill + CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--sg-border)] bg-white px-5 py-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--sg-muted)]">
                {tr("Net Retained (Sales − Payouts)")}</div>
              <div className="text-sm font-black tabular-nums text-[var(--sg-black)]">
                {overview.net_retained_formatted}
              </div>
            </div>
          </div>
          <div className="hidden h-7 w-px bg-[var(--sg-border)] sm:block" />
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Wallet className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--sg-muted)]">
                {tr("Platform Commission Earned")}</div>
              <div className="text-sm font-black tabular-nums text-[var(--sg-black)]">
                {overview.total_commission_formatted}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-extrabold text-[var(--sg-black)]"
          >
            {overview.available_years.map((y) => (
              <option key={y} value={y}>
                {tr("Year")}{" "}{y}
              </option>
            ))}
          </select>
          <ExportCsvButton onClick={handleExportMonthly} />
        </div>
      </div>

      {/* 4 Signature Hero Cards (Matching PartsHub Earning Report + Enhanced Sparklines & Shares) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Sales Alltime */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs min-h-[320px]">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-2xl font-black tracking-tight tabular-nums text-[var(--sg-black)]">
                  {overview.total_sales_alltime_formatted}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--sg-muted)]">
                  <span>{tr("Total Sales Alltime")}</span>
                  {overview.sales_growth_pct !== 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        overview.sales_growth_pct > 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {overview.sales_growth_pct > 0 ? (
                        <ArrowUpRight className="h-3 w-3" />
                      ) : (
                        <ArrowDownRight className="h-3 w-3" />
                      )}
                      {Math.abs(overview.sales_growth_pct)}%
                    </span>
                  )}
                </div>
              </div>
              <Users className="h-7 w-7 text-slate-300 shrink-0" />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[#009EF7] px-3.5 py-2.5 text-xs font-extrabold text-white shadow-2xs">
              <span>{tr("Sales this month")}</span>
              <span className="tabular-nums">{overview.sales_this_month_formatted}</span>
            </div>
          </div>

          <div className="mt-4 h-32 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={overview.sales_stat} margin={{ top: 6, right: 2, left: 2, bottom: 0 }}>
                <Tooltip
                  cursor={{ fill: "rgba(29, 130, 250, 0.08)" }}
                  contentStyle={{ borderRadius: 10, border: "1px solid #E5E7EB", fontSize: 11 }}
                  formatter={(v) => [formatSar(Number(v || 0)), "Sales"]}
                  labelFormatter={(l) => `${l} ${overview.year}`}
                />
                <XAxis dataKey="short" tick={{ fontSize: 9, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                <Bar dataKey="total" fill={themeColors.accent} radius={[4, 4, 0, 0]} maxBarSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 2: Payouts */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs min-h-[320px]">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-2xl font-black tracking-tight tabular-nums text-[var(--sg-black)]">
                  {overview.total_payouts_formatted}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--sg-muted)]">{tr("Payouts")}</div>
              </div>
              <Users className="h-7 w-7 text-slate-300 shrink-0" />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[#F0416C] px-3.5 py-2.5 text-xs font-extrabold text-white shadow-2xs">
              <span>{tr("Payouts this month")}</span>
              <span className="tabular-nums">{overview.payout_this_month_formatted}</span>
            </div>
          </div>

          <div className="mt-4 h-32 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={overview.payout_stat} margin={{ top: 6, right: 2, left: 2, bottom: 0 }}>
                <Tooltip
                  cursor={{ fill: "rgba(240, 65, 108, 0.08)" }}
                  contentStyle={{ borderRadius: 10, border: "1px solid #E5E7EB", fontSize: 11 }}
                  formatter={(v) => [formatSar(Number(v || 0)), "Payouts"]}
                  labelFormatter={(l) => `${l} ${overview.year}`}
                />
                <XAxis dataKey="short" tick={{ fontSize: 9, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                <Bar dataKey="total" fill={themeColors.accentStrong} radius={[4, 4, 0, 0]} maxBarSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 3: Total Categories + Top Categories */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs min-h-[320px]">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <div className="text-2xl font-black tracking-tight tabular-nums text-[var(--sg-black)]">
                  {overview.total_categories}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--sg-muted)]">{tr("Total Category")}</div>
              </div>
              <LayoutGrid className="h-7 w-7 text-slate-300 shrink-0" />
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--sg-muted)] mb-2.5">
              {tr("Top Categories")}</div>
            <div className="space-y-3">
              {overview.top_categories.map((cat, idx) => (
                <div key={cat.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-1.5 w-4 shrink-0 rounded-full"
                        style={{ backgroundColor: CAT_COLORS[idx % CAT_COLORS.length] }}
                      />
                      <span className="truncate font-semibold text-[var(--sg-ink)]" title={cat.name}>
                        {cat.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-extrabold tabular-nums text-[var(--sg-black)]">
                      {cat.formatted}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(cat.share_pct, 4)}%`,
                        backgroundColor: CAT_COLORS[idx % CAT_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))}
              {overview.top_categories.length === 0 && (
                <p className="py-6 text-center text-xs text-[var(--sg-muted)]">{tr("No category sales recorded yet.")}</p>
              )}
            </div>
          </div>
        </div>

        {/* Card 4: Total Brands + Top Brands */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs min-h-[320px]">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <div className="text-2xl font-black tracking-tight tabular-nums text-[var(--sg-black)]">
                  {overview.total_brands}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--sg-muted)]">{tr("Total Brands")}</div>
              </div>
              <Tag className="h-7 w-7 text-slate-300 shrink-0" />
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--sg-muted)] mb-2.5">
              {tr("Top Brands")}</div>
            <div className="space-y-3">
              {overview.top_brands.map((brand, idx) => (
                <div key={brand.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: BRAND_COLORS[idx % BRAND_COLORS.length] }}
                      />
                      <span className="truncate font-semibold text-[var(--sg-ink)]" title={brand.name}>
                        {brand.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-extrabold tabular-nums text-[var(--sg-black)]">
                      {brand.formatted}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(brand.share_pct, 4)}%`,
                        backgroundColor: BRAND_COLORS[idx % BRAND_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))}
              {overview.top_brands.length === 0 && (
                <p className="py-6 text-center text-xs text-[var(--sg-muted)]">{tr("No brand sales recorded yet.")}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Net Sales (By Sale Category) + Payouts (By Expense Category) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Net Sales Horizontal Bar Chart */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Net Sales")}</h2>
              <p className="text-xs text-[var(--sg-muted)]">
                {tr("By Sale Category •")}{" "}
                <strong className="text-[var(--sg-black)] tabular-nums">
                  {netSales?.total_formatted ?? `${baseCurrencySymbol()} 0.00`}
                </strong>
              </p>
            </div>
            <IntervalTabs
              value={netSalesInterval}
              onChange={setNetSalesInterval}
              options={[
                { value: "ALL", label: tr("All") },
                { value: "DAY", label: tr("Today") },
                { value: "WEEK", label: tr("Week") },
                { value: "MONTH", label: tr("Month") },
              ]}
            />
          </div>

          <div className={`h-64 w-full transition-opacity ${loadingNetSales ? "opacity-60" : "opacity-100"}`}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={netSales?.items || []}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 24, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="4 4" stroke="#E5E7EB" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={125}
                  tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }}
                  formatter={(v) => [formatSar(Number(v || 0)), "Amount"]}
                />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={24}>
                  {(netSales?.items || []).map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--sg-border)] pt-3 sm:grid-cols-3">
            {(netSales?.items || []).map((item) => (
              <div key={item.key} className="flex items-center gap-2 text-[11px]">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <div className="min-w-0">
                  <div className="truncate text-[var(--sg-muted)]">{item.label}</div>
                  <div className="font-extrabold tabular-nums text-[var(--sg-black)]">{formatSar(item.value)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Payouts Horizontal Bar Chart */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Payouts")}</h2>
              <p className="text-xs text-[var(--sg-muted)]">
                {tr("By Expense Category •")}{" "}
                <strong className="text-[var(--sg-black)] tabular-nums">
                  {payoutsData?.total_formatted ?? `${baseCurrencySymbol()} 0.00`}
                </strong>
              </p>
            </div>
            <IntervalTabs
              value={payoutsInterval}
              onChange={setPayoutsInterval}
              options={[
                { value: "ALL", label: tr("All") },
                { value: "DAY", label: tr("Today") },
                { value: "WEEK", label: tr("Week") },
                { value: "MONTH", label: tr("Month") },
              ]}
            />
          </div>

          <div className={`h-64 w-full transition-opacity ${loadingPayouts ? "opacity-60" : "opacity-100"}`}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={payoutsData?.items || []}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="4 4" stroke="#E5E7EB" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={110}
                  tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }}
                  formatter={(v) => [formatSar(Number(v || 0)), "Payout"]}
                />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={28}>
                  {(payoutsData?.items || []).map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--sg-border)] pt-3">
            {(payoutsData?.items || []).map((item) => (
              <div key={item.key} className="flex items-center gap-2 text-[11px]">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <div className="min-w-0">
                  <div className="truncate text-[var(--sg-muted)]">{item.label}</div>
                  <div className="font-extrabold tabular-nums text-[var(--sg-black)]">{formatSar(item.value)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Sale Analytics + Payouts Analytics */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Sale Analytics */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Sale Analytics")}</h2>
              <p className="text-xs text-[var(--sg-muted)]">
                {tr("Period Total:")}{" "}
                <strong className="text-[var(--sg-black)] tabular-nums">
                  {formatSar(saleAnalytic?.total ?? 0)}
                </strong>
              </p>
            </div>
            <IntervalTabs
              value={saleAnalyticInterval}
              onChange={setSaleAnalyticInterval}
              options={[
                { value: "ALL", label: tr("All") },
                { value: "TODAY", label: tr("Today") },
                { value: "WEEK", label: tr("Week") },
                { value: "MONTH", label: tr("Month") },
              ]}
            />
          </div>
          <div className={`h-64 w-full transition-opacity ${loadingSaleAnalytic ? "opacity-60" : "opacity-100"}`}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={saleAnalytic?.series || []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }}
                  formatter={(v) => [formatSar(Number(v || 0)), "Sales"]}
                />
                <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={20}>
                  {(saleAnalytic?.series || []).map((entry, idx) => (
                    <Cell key={idx} fill={entry.highlight ? themeColors.accent : themeColors.line} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payouts Analytics */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Payouts Analytics")}</h2>
              <p className="text-xs text-[var(--sg-muted)]">
                {tr("Period Total:")}{" "}
                <strong className="text-[var(--sg-black)] tabular-nums">
                  {formatSar(payoutAnalytic?.total ?? 0)}
                </strong>
              </p>
            </div>
            <IntervalTabs
              value={payoutAnalyticInterval}
              onChange={setPayoutAnalyticInterval}
              options={[
                { value: "ALL", label: tr("All") },
                { value: "TODAY", label: tr("Today") },
                { value: "WEEK", label: tr("Week") },
                { value: "MONTH", label: tr("Month") },
              ]}
            />
          </div>
          <div className={`h-64 w-full transition-opacity ${loadingPayoutAnalytic ? "opacity-60" : "opacity-100"}`}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={payoutAnalytic?.series || []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={formatCompact}
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }}
                  formatter={(v) => [formatSar(Number(v || 0)), "Payouts"]}
                />
                <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={20}>
                  {(payoutAnalytic?.series || []).map((entry, idx) => (
                    <Cell key={idx} fill={entry.highlight ? themeColors.accentStrong : themeColors.line} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
