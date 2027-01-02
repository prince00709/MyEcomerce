"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminChartCard, AdminPageHeader, useAdminThemeColors } from "@/components/admin/AdminViewPrimitives";
import { ErrorState } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

export default function AdminAiUsagePage() {
  const { isArabic } = useApp();
  const themeColors = useAdminThemeColors();
  const [days, setDays] = useState(30);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, isLoading, isError, refetch } = useQuery<any>({
    queryKey: ["admin-ai-usage", days],
    queryFn: async () => (await apiClient.get<ApiResponse<unknown>>(`/admin/ai/dashboard?days=${days}`)).data.data,
  });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("AI Usage & Analytics")}
        subtitle={
          tr("Daily and monthly volume, token throughput, failure rates, latency, and cost distribution by provider, model, and feature.")
        }
        actions={
          <div className="flex rounded-lg border border-[#E2E5EC] bg-white p-0.5 text-xs">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  days === d ? "bg-[#111111] text-white" : "text-[#666D7A]"
                }`}
              >
                {tr("Last")}{" "}{d} {tr("Days")}</button>
            ))}
          </div>
        }
      />

      <AiAdminNavBar />

      {isLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : isError || !data ? (
        <ErrorState title={tr("Failed to load analytics")} onRetry={() => refetch()} />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <AdminChartCard title={tr("Token Usage Trend")}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.daily_trend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke={themeColors.line} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: themeColors.muted }} />
                    <YAxis tick={{ fontSize: 11, fill: themeColors.muted }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="tokens" stroke={themeColors.accent} strokeWidth={2.5} name={tr("Tokens")} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </AdminChartCard>

            <AdminChartCard title={`${tr("Estimated Daily Spend")} (${data.cost_currency?.code || data.kpis?.cost_currency_code || "USD"})`}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily_trend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke={themeColors.line} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: themeColors.muted }} />
                    <YAxis tick={{ fontSize: 11, fill: themeColors.muted }} />
                    <Tooltip />
                    <Bar
                      dataKey="cost_local"
                      fill={themeColors.accentStrong}
                      radius={[6, 6, 0, 0]}
                      name={`${tr("Cost")} (${data.cost_currency?.code || data.kpis?.cost_currency_code || "USD"})`}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AdminChartCard>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
              <h3 className="mb-3 text-sm font-bold text-[#111111]">{tr("Usage by Provider")}</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EC] text-[#666D7A]">
                      <th className="py-2 text-start">{tr("Provider")}</th>
                      <th className="py-2 text-end">{tr("Requests")}</th>
                      <th className="py-2 text-end">{tr("Failed")}</th>
                      <th className="py-2 text-end">{tr("Fallbacks")}</th>
                      <th className="py-2 text-end">{tr("Avg ms")}</th>
                      <th className="py-2 text-end">{data.cost_currency?.code || data.kpis?.cost_currency_code || "USD"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F2F6]">
                    {(data.by_provider || []).map((row: Record<string, string | number>) => (
                      <tr key={String(row.provider_slug)}>
                        <td className="py-2.5 font-mono font-semibold">{row.provider_slug}</td>
                        <td className="py-2.5 text-end">{Number(row.requests).toLocaleString(intlLocale())}</td>
                        <td className="py-2.5 text-end text-red-600">{Number(row.failed)}</td>
                        <td className="py-2.5 text-end text-amber-700">{Number(row.fallbacks)}</td>
                        <td className="py-2.5 text-end">{Number(row.avg_latency_ms)} ms</td>
                        <td className="py-2.5 text-end font-semibold">
                          {data.cost_currency?.code || data.kpis?.cost_currency_code || "USD"}{" "}
                          {Number(row.cost_local ?? row.cost_usd ?? 0).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
              <h3 className="mb-3 text-sm font-bold text-[#111111]">{tr("Usage by Model")}</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EC] text-[#666D7A]">
                      <th className="py-2 text-start">{tr("Model")}</th>
                      <th className="py-2 text-end">{tr("Requests")}</th>
                      <th className="py-2 text-end">{tr("Tokens")}</th>
                      <th className="py-2 text-end">{tr("Est.")} {data.cost_currency?.code || data.kpis?.cost_currency_code || "USD"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F2F6]">
                    {(data.by_model || []).map((row: Record<string, string | number>, idx: number) => (
                      <tr key={`${row.provider_slug}-${row.model_identifier}-${idx}`}>
                        <td className="py-2.5">
                          <div className="font-mono font-semibold">{row.model_identifier}</div>
                          <div className="text-[10px] text-[#666D7A]">{row.provider_slug}</div>
                        </td>
                        <td className="py-2.5 text-end">{Number(row.requests).toLocaleString(intlLocale())}</td>
                        <td className="py-2.5 text-end">{Number(row.tokens).toLocaleString(intlLocale())}</td>
                        <td className="py-2.5 text-end font-semibold">
                          {data.cost_currency?.code || data.kpis?.cost_currency_code || "USD"}{" "}
                          {Number(row.cost_local ?? row.cost_usd ?? 0).toFixed(3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
