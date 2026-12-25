"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Button, ErrorState, Input } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AiModelRecord } from "@/types/ai";

export default function AdminAiCostsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [limits, setLimits] = useState({
    global_daily_request_limit: "5000",
    global_monthly_request_limit: "100000",
    global_daily_token_limit: "10000000",
    global_monthly_spending_limit_usd: "250",
    warning_threshold_percent: "80",
    sar_per_usd: "3.75",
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
      (await apiClient.get<ApiResponse<{ sar_per_usd: number; models: AiModelRecord[] }>>("/admin/ai/pricing")).data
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
      sar_per_usd: String(settings.sar_per_usd ?? "3.75"),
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
          sar_per_usd: Number(limits.sar_per_usd || 3.75),
          guest_daily_limit: Number(limits.guest_daily_limit || 20),
          daily_chat_limit_customer: Math.max(0, Number(limits.daily_chat_limit_customer ?? 10)),
          daily_chat_limit_guest: Math.max(0, Number(limits.daily_chat_limit_guest ?? 10)),
        })
      ).data,
    onSuccess: async () => {
      notify.success("Global AI quotas and budget limits saved");
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-settings"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to save limits")),
  });

  const saveModelPriceMutation = useMutation({
    mutationFn: async ({ modelId, inCost, outCost, imgCost }: { modelId: number; inCost: number; outCost: number; imgCost: number }) =>
      (
        await apiClient.put(`/admin/ai/pricing/${modelId}`, {
          input_cost_per_1m_usd: inCost,
          output_cost_per_1m_usd: outCost,
          image_cost_usd: imgCost,
          sar_rate: Number(limits.sar_per_usd || 3.75),
        })
      ).data,
    onSuccess: async () => {
      notify.success("Model pricing updated");
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-pricing"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Pricing update failed")),
  });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={isArabic ? "إدارة التكاليف والميزانية" : "AI Cost & Quota Management"}
        subtitle={
          isArabic
            ? "ضبط حدود الطلبات اليومية والشهرية وحدود الإنفاق وسجل أسعار النماذج بالدولار والريال السعودي."
            : "Configure global usage quotas, monthly spending caps, warning thresholds, and per-model token pricing (USD / SAR)."
        }
      />

      <AiAdminNavBar />

      <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#111111]">Global Usage & Budget Controls</h3>
          <Button size="sm" loading={saveLimitsMutation.isPending} onClick={() => saveLimitsMutation.mutate()}>
            <Save className="me-1.5 h-3.5 w-3.5" /> Save Quotas
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          <Input
            label="Daily Request Limit"
            type="number"
            value={limits.global_daily_request_limit}
            onChange={(e) => setLimits({ ...limits, global_daily_request_limit: e.target.value })}
          />
          <Input
            label="Monthly Request Limit"
            type="number"
            value={limits.global_monthly_request_limit}
            onChange={(e) => setLimits({ ...limits, global_monthly_request_limit: e.target.value })}
          />
          <Input
            label="Daily Token Limit"
            type="number"
            value={limits.global_daily_token_limit}
            onChange={(e) => setLimits({ ...limits, global_daily_token_limit: e.target.value })}
          />
          <Input
            label="Monthly Spending Cap (USD)"
            type="number"
            step="0.01"
            value={limits.global_monthly_spending_limit_usd}
            onChange={(e) => setLimits({ ...limits, global_monthly_spending_limit_usd: e.target.value })}
          />
          <Input
            label="Warning Threshold (%)"
            type="number"
            value={limits.warning_threshold_percent}
            onChange={(e) => setLimits({ ...limits, warning_threshold_percent: e.target.value })}
          />
          <Input
            label="SAR / USD Rate"
            type="number"
            step="0.01"
            value={limits.sar_per_usd}
            onChange={(e) => setLimits({ ...limits, sar_per_usd: e.target.value })}
          />
          <Input
            label="Guest Daily Limit"
            type="number"
            value={limits.guest_daily_limit}
            onChange={(e) => setLimits({ ...limits, guest_daily_limit: e.target.value })}
          />
          <Input
            label="Daily Chat Limit (Customers, 0 = Unlimited)"
            type="number"
            value={limits.daily_chat_limit_customer}
            onChange={(e) => setLimits({ ...limits, daily_chat_limit_customer: e.target.value })}
          />
          <Input
            label="Daily Chat Limit (Guests, 0 = Unlimited)"
            type="number"
            value={limits.daily_chat_limit_guest}
            onChange={(e) => setLimits({ ...limits, daily_chat_limit_guest: e.target.value })}
          />
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : isError || !pricingData ? (
        <ErrorState title="Failed to load model pricing" onRetry={() => refetch()} />
      ) : (
        <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
          <h3 className="mb-4 text-sm font-bold text-[#111111]">Configurable Model Pricing Records (USD per 1M Tokens)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EC] text-[#666D7A]">
                  <th className="py-2 text-start">Provider / Model</th>
                  <th className="py-2 text-start">Input / 1M (USD)</th>
                  <th className="py-2 text-start">Output / 1M (USD)</th>
                  <th className="py-2 text-start">Per Image (USD)</th>
                  <th className="py-2 text-end">Action</th>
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
                          Save
                        </Button>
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
