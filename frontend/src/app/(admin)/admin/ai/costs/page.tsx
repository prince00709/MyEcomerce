"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Button, ErrorState, Input } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AiModelRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";

export default function AdminAiCostsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [limits, setLimits] = useState({
    global_daily_request_limit: "5000",
    global_monthly_request_limit: "100000",
    global_daily_token_limit: "10000000",
    global_monthly_spending_limit_usd: "250",
    warning_threshold_percent: "80",
    ai_cost_currency_code: "",
    ai_cost_currency_rate: "",
    guest_daily_limit: "20",
    daily_chat_limit_customer: "10",
    daily_chat_limit_guest: "10",
  });

  const [priceDrafts, setPriceDrafts] = useState<
    Record<number, { inCost: string; outCost: string; imgCost: string }>
  >({});

  const { data: settings } = useQuery({
    queryKey: ["admin-ai-settings"],
    queryFn: async () => (await apiClient.get<ApiResponse<Record<string, unknown>>>("/admin/ai/settings")).data.data,
  });

  const { data: pricingData, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-pricing"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ cost_currency_code?: string; cost_currency_rate?: number; sar_per_usd?: number; models: AiModelRecord[] }>>("/admin/ai/pricing")).data
        .data,
  });

  useEffect(() => {
    if (!settings) return;
    setLimits({
      global_daily_request_limit: String(settings.global_daily_request_limit ?? ""),
      global_monthly_request_limit: String(settings.global_monthly_request_limit ?? ""),
      global_daily_token_limit: String(settings.global_daily_token_limit ?? ""),
      global_monthly_spending_limit_usd: String(settings.global_monthly_spending_limit_usd ?? ""),
      warning_threshold_percent: String(settings.warning_threshold_percent ?? "80"),
      ai_cost_currency_code: String(settings.ai_cost_currency_code ?? ""),
      ai_cost_currency_rate: String(settings.ai_cost_currency_rate ?? ""),
      guest_daily_limit: String(settings.guest_daily_limit ?? "20"),
      daily_chat_limit_customer: String(settings.daily_chat_limit_customer ?? "10"),
      daily_chat_limit_guest: String(settings.daily_chat_limit_guest ?? "10"),
    });
  }, [settings]);

  const saveLimitsMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.put("/admin/ai/settings", {
          global_daily_request_limit: limits.global_daily_request_limit ? Number(limits.global_daily_request_limit) : null,
          global_monthly_request_limit: limits.global_monthly_request_limit ? Number(limits.global_monthly_request_limit) : null,
          global_daily_token_limit: limits.global_daily_token_limit ? Number(limits.global_daily_token_limit) : null,
          global_monthly_spending_limit_usd: limits.global_monthly_spending_limit_usd
            ? Number(limits.global_monthly_spending_limit_usd)
            : null,
          warning_threshold_percent: Number(limits.warning_threshold_percent || 80),
          ai_cost_currency_code: limits.ai_cost_currency_code.trim() || null,
          ai_cost_currency_rate: limits.ai_cost_currency_rate ? Number(limits.ai_cost_currency_rate) : null,
          guest_daily_limit: Number(limits.guest_daily_limit || 20),
          daily_chat_limit_customer: Math.max(0, Number(limits.daily_chat_limit_customer ?? 10)),
          daily_chat_limit_guest: Math.max(0, Number(limits.daily_chat_limit_guest ?? 10)),
        })
      ).data,
    onSuccess: async () => {
      notifySuccess(tr("Global AI quotas and budget limits saved"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-settings"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-pricing"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Failed to save limits"))),
  });

  const saveModelPriceMutation = useMutation({
    mutationFn: async ({ modelId, inCost, outCost, imgCost }: { modelId: number; inCost: number; outCost: number; imgCost: number }) =>
      (
        await apiClient.put(`/admin/ai/pricing/${modelId}`, {
          input_cost_per_1m_usd: inCost,
          output_cost_per_1m_usd: outCost,
          image_cost_usd: imgCost,
          cost_currency_rate: limits.ai_cost_currency_rate
            ? Number(limits.ai_cost_currency_rate)
            : pricingData?.cost_currency_rate ?? 1,
        })
      ).data,
    onSuccess: async () => {
      notifySuccess(tr("Model pricing updated"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-pricing"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Pricing update failed"))),
  });

  const activeCurrencyCode = limits.ai_cost_currency_code.trim() || pricingData?.cost_currency_code || "USD";

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("AI Cost & Quota Management")}
        subtitle={
          tr("Configure global usage quotas, monthly spending caps, warning thresholds, and per-model token pricing (USD / store currency).")
        }
      />

      <AiAdminNavBar />

      <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#111111]">{tr("Global Usage & Budget Controls")}</h3>
          <Button size="sm" loading={saveLimitsMutation.isPending} onClick={() => saveLimitsMutation.mutate()}>
            <Save className="me-1.5 h-3.5 w-3.5" /> {tr("Save Quotas")}</Button>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          <Input
            label={tr("Daily Request Limit")}
            type="number"
            value={limits.global_daily_request_limit}
            onChange={(e) => setLimits({ ...limits, global_daily_request_limit: e.target.value })}
          />
          <Input
            label={tr("Monthly Request Limit")}
            type="number"
            value={limits.global_monthly_request_limit}
            onChange={(e) => setLimits({ ...limits, global_monthly_request_limit: e.target.value })}
          />
          <Input
            label={tr("Daily Token Limit")}
            type="number"
            value={limits.global_daily_token_limit}
            onChange={(e) => setLimits({ ...limits, global_daily_token_limit: e.target.value })}
          />
          <Input
            label={tr("Monthly Spending Cap (USD)")}
            type="number"
            step="0.01"
            value={limits.global_monthly_spending_limit_usd}
            onChange={(e) => setLimits({ ...limits, global_monthly_spending_limit_usd: e.target.value })}
          />
          <Input
            label={tr("Warning Threshold (%)")}
            type="number"
            value={limits.warning_threshold_percent}
            onChange={(e) => setLimits({ ...limits, warning_threshold_percent: e.target.value })}
          />
          <Input
            label={tr("Display Currency Code (blank = store base)")}
            value={limits.ai_cost_currency_code}
            placeholder={activeCurrencyCode}
            onChange={(e) => setLimits({ ...limits, ai_cost_currency_code: e.target.value.toUpperCase() })}
          />
          <Input
            label={`${activeCurrencyCode} / USD ${tr("Rate (optional)")}`}
            type="number"
            step="0.0001"
            placeholder={String(pricingData?.cost_currency_rate ?? 1)}
            value={limits.ai_cost_currency_rate}
            onChange={(e) => setLimits({ ...limits, ai_cost_currency_rate: e.target.value })}
          />
          <Input
            label={tr("Guest Daily Limit")}
            type="number"
            value={limits.guest_daily_limit}
            onChange={(e) => setLimits({ ...limits, guest_daily_limit: e.target.value })}
          />
          <Input
            label={tr("Daily Chat Limit (Customers, 0 = Unlimited)")}
            type="number"
            value={limits.daily_chat_limit_customer}
            onChange={(e) => setLimits({ ...limits, daily_chat_limit_customer: e.target.value })}
          />
          <Input
            label={tr("Daily Chat Limit (Guests, 0 = Unlimited)")}
            type="number"
            value={limits.daily_chat_limit_guest}
            onChange={(e) => setLimits({ ...limits, daily_chat_limit_guest: e.target.value })}
          />
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : isError || !pricingData ? (
        <ErrorState title={tr("Failed to load model pricing")} onRetry={() => refetch()} />
      ) : (
        <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
          <h3 className="mb-4 text-sm font-bold text-[#111111]">{tr("Configurable Model Pricing Records (USD per 1M Tokens)")}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EC] text-[#666D7A]">
                  <th className="py-2 text-start">{tr("Provider / Model")}</th>
                  <th className="py-2 text-start">{tr("Input / 1M (USD)")}</th>
                  <th className="py-2 text-start">{tr("Output / 1M (USD)")}</th>
                  <th className="py-2 text-start">{tr("Per Image (USD)")}</th>
                  <th className="py-2 text-end">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F6]">
                {pricingData.models.map((m) => {
                  const d = priceDrafts[m.id] || {
                    inCost: String(m.active_pricing?.input_cost_per_1m_usd ?? 0),
                    outCost: String(m.active_pricing?.output_cost_per_1m_usd ?? 0),
                    imgCost: String(m.active_pricing?.image_cost_usd ?? 0),
                  };
                  return (
                    <tr key={m.id}>
                      <td className="py-2.5">
                        <div className="font-mono font-semibold">{m.model_identifier}</div>
                        <div className="text-[10px] text-[#666D7A]">{m.provider?.display_name}</div>
                      </td>
                      <td className="py-2.5">
                        <input
                          type="number"
                          step="0.0001"
                          value={d.inCost}
                          onChange={(e) => setPriceDrafts({ ...priceDrafts, [m.id]: { ...d, inCost: e.target.value } })}
                          className="w-28 rounded border border-[#E2E5EC] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5">
                        <input
                          type="number"
                          step="0.0001"
                          value={d.outCost}
                          onChange={(e) => setPriceDrafts({ ...priceDrafts, [m.id]: { ...d, outCost: e.target.value } })}
                          className="w-28 rounded border border-[#E2E5EC] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5">
                        <input
                          type="number"
                          step="0.0001"
                          value={d.imgCost}
                          onChange={(e) => setPriceDrafts({ ...priceDrafts, [m.id]: { ...d, imgCost: e.target.value } })}
                          className="w-28 rounded border border-[#E2E5EC] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5 text-end">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            saveModelPriceMutation.mutate({
                              modelId: m.id,
                              inCost: Number(d.inCost || 0),
                              outCost: Number(d.outCost || 0),
                              imgCost: Number(d.imgCost || 0),
                            })
                          }
                        >
                          {tr("Save")}</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
