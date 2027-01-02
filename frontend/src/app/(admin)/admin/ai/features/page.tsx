"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Save, Sliders } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState, Input, Select } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AiFeatureRecord, AiModelRecord, AiPromptTemplateRecord, AiProviderRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";
import { localizePair } from "@/lib/i18n";

export default function AdminAiFeaturesPage() {
  const { isArabic, refreshBootstrap } = useApp();
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, Partial<AiFeatureRecord>>>({});

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-features"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ master_enabled: boolean; features: AiFeatureRecord[] }>>("/admin/ai/features"))
        .data.data,
  });

  const { data: providersResponse } = useQuery({
    queryKey: ["admin-ai-providers"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ providers: AiProviderRecord[]; supported_drivers?: unknown[] }>>("/admin/ai/providers")).data.data,
  });
  const providers = Array.isArray(providersResponse?.providers) ? providersResponse.providers : [];

  const { data: models } = useQuery({
    queryKey: ["admin-ai-models"],
    queryFn: async () => (await apiClient.get<ApiResponse<AiModelRecord[]>>("/admin/ai/models")).data.data,
  });

  const { data: promptsResponse } = useQuery({
    queryKey: ["admin-ai-prompts"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ templates: AiPromptTemplateRecord[]; immutable_safety_directive?: string }>>("/admin/ai/prompts")).data.data,
  });
  const promptsData = Array.isArray(promptsResponse?.templates) ? promptsResponse.templates : [];

  const updateMutation = useMutation({
    mutationFn: async ({ featureKey, body }: { featureKey: string; body: Record<string, unknown> }) =>
      (await apiClient.put(`/admin/ai/features/${featureKey}`, body)).data,
    onSuccess: async (res) => {
      notifySuccess(res.message || tr("Feature configuration saved"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-features"] });
      await refreshBootstrap();
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Failed to update feature"))),
  });

  const getVal = <K extends keyof AiFeatureRecord>(f: AiFeatureRecord, key: K): AiFeatureRecord[K] => {
    const d = drafts[f.feature_key];
    return d && key in d ? (d[key] as AiFeatureRecord[K]) : f[key];
  };

  const setVal = (featureKey: string, patch: Partial<AiFeatureRecord>) => {
    setDrafts((prev) => ({ ...prev, [featureKey]: { ...(prev[featureKey] || {}), ...patch } }));
  };

  const saveFeature = (f: AiFeatureRecord) => {
    const d = drafts[f.feature_key] || {};
    updateMutation.mutate({
      featureKey: f.feature_key,
      body: {
        is_enabled: d.is_enabled ?? f.is_enabled,
        primary_provider_id: d.primary_provider_id !== undefined ? d.primary_provider_id : f.primary_provider_id,
        primary_model_id: d.primary_model_id !== undefined ? d.primary_model_id : f.primary_model_id,
        secondary_provider_id: d.secondary_provider_id !== undefined ? d.secondary_provider_id : f.secondary_provider_id,
        secondary_model_id: d.secondary_model_id !== undefined ? d.secondary_model_id : f.secondary_model_id,
        routing_strategy: d.routing_strategy ?? f.routing_strategy,
        fallback_enabled: d.fallback_enabled ?? f.fallback_enabled,
        max_retries: Number(d.max_retries ?? f.max_retries),
        timeout_seconds: Number(d.timeout_seconds ?? f.timeout_seconds),
        prompt_template_id: d.prompt_template_id !== undefined ? d.prompt_template_id : f.prompt_template_id,
        daily_request_limit: d.daily_request_limit !== undefined ? d.daily_request_limit : f.daily_request_limit,
        per_customer_daily_limit:
          d.per_customer_daily_limit !== undefined ? d.per_customer_daily_limit : f.per_customer_daily_limit,
        max_tokens: Number(d.max_tokens ?? f.max_tokens),
        temperature: Number(d.temperature ?? f.temperature),
      },
    });
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("AI Feature Configuration & Model Routing")}
        subtitle={
          tr("Configure each of the 7 AI features independently with primary/secondary providers, routing strategy, fallback, retries, and limits.")
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="me-1.5 h-3.5 w-3.5" />
            {tr("Refresh")}</Button>
        }
      />

      <AiAdminNavBar />

      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : isError || !data ? (
        <ErrorState title={tr("Failed to load AI features")} onRetry={() => refetch()} />
      ) : data.features.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD1DC] bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#111111]">
            <Sliders className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-sm font-bold text-[#111111]">
            {tr("No AI feature routing profiles initialized yet")}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#666D7A]">
            {tr("Configure an AI provider first or run the AI System Seeder to populate per-feature model routing profiles. You can toggle individual AI modules on or off at any time in Addons & Modules.")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/admin/ai/providers">
              <Button size="sm">{tr("Configure AI Providers")}</Button>
            </Link>
            <Link href="/admin/addons">
              <Button size="sm" variant="outline">{tr("Open Module Switchboard")}</Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {data.features.map((f) => {
            const p1Id = getVal(f, "primary_provider_id");
            const p2Id = getVal(f, "secondary_provider_id");
            const primaryModels = (models || []).filter((m) => !p1Id || m.ai_provider_id === Number(p1Id));
            const secondaryModels = (models || []).filter((m) => !p2Id || m.ai_provider_id === Number(p2Id));
            const enabled = Boolean(getVal(f, "is_enabled"));

            return (
              <div key={f.feature_key} className="rounded-2xl border border-[#E2E5EC] bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0F2F6] pb-3.5">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F6F8] text-[#111111]">
                      <Sliders className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[#111111]">{localizePair(f.name_en, f.name_ar, (f as unknown as Record<string, unknown> | null | undefined)?.["name_bd"])}</h3>
                        <Badge variant={enabled ? "success" : "default"}>{enabled ? tr("Enabled") : tr("Disabled")}</Badge>
                        {(f.required_capabilities || []).map((c) => (
                          <Badge key={c} variant="info">
                            {tr("Requires:")}{" "}{c}
                          </Badge>
                        ))}
                      </div>
                      <p className="mt-0.5 text-xs text-[#666D7A]">{localizePair(f.description_en, f.description_ar, (f as unknown as Record<string, unknown> | null | undefined)?.["description_bd"])}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => setVal(f.feature_key, { is_enabled: e.target.checked })}
                      />
                      {tr("Enabled")}</label>
                    <Button
                      size="sm"
                      loading={updateMutation.isPending && updateMutation.variables?.featureKey === f.feature_key}
                      onClick={() => saveFeature(f)}
                    >
                      <Save className="me-1.5 h-3.5 w-3.5" />
                      {tr("Save")}</Button>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Select
                    label={tr("Primary Provider")}
                    value={p1Id ? String(p1Id) : ""}
                    onChange={(e) =>
                      setVal(f.feature_key, {
                        primary_provider_id: e.target.value ? Number(e.target.value) : null,
                        primary_model_id: null,
                      })
                    }
                  >
                    <option value="">{tr("Auto / Priority")}</option>
                    {(providers || []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name} {!p.is_active ? tr("(Inactive)") : ""}
                      </option>
                    ))}
                  </Select>

                  <Select
                    label={tr("Primary Model")}
                    value={getVal(f, "primary_model_id") ? String(getVal(f, "primary_model_id")) : ""}
                    onChange={(e) =>
                      setVal(f.feature_key, { primary_model_id: e.target.value ? Number(e.target.value) : null })
                    }
                  >
                    <option value="">{tr("Provider Default")}</option>
                    {primaryModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.model_identifier}
                      </option>
                    ))}
                  </Select>

                  <Select
                    label={tr("Secondary (Fallback) Provider")}
                    value={p2Id ? String(p2Id) : ""}
                    onChange={(e) =>
                      setVal(f.feature_key, {
                        secondary_provider_id: e.target.value ? Number(e.target.value) : null,
                        secondary_model_id: null,
                      })
                    }
                  >
                    <option value="">{tr("Auto Next Priority")}</option>
                    {(providers || []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name}
                      </option>
                    ))}
                  </Select>

                  <Select
                    label={tr("Secondary Model")}
                    value={getVal(f, "secondary_model_id") ? String(getVal(f, "secondary_model_id")) : ""}
                    onChange={(e) =>
                      setVal(f.feature_key, { secondary_model_id: e.target.value ? Number(e.target.value) : null })
                    }
                  >
                    <option value="">{tr("Provider Default")}</option>
                    {secondaryModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.model_identifier}
                      </option>
                    ))}
                  </Select>

                  <Select
                    label={tr("Routing Strategy")}
                    value={String(getVal(f, "routing_strategy"))}
                    onChange={(e) =>
                      setVal(f.feature_key, {
                        routing_strategy: e.target.value as AiFeatureRecord["routing_strategy"],
                      })
                    }
                  >
                    <option value="priority">{tr("Priority-Based")}</option>
                    <option value="manual">{tr("Manual Provider Selection")}</option>
                    <option value="default">{tr("Default Provider/Model")}</option>
                    <option value="cost_aware">{tr("Cost-Aware (Cheapest Eligible)")}</option>
                    <option value="capability_aware">{tr("Capability-Aware")}</option>
                  </Select>

                  <Select
                    label={tr("Prompt Template")}
                    value={getVal(f, "prompt_template_id") ? String(getVal(f, "prompt_template_id")) : ""}
                    onChange={(e) =>
                      setVal(f.feature_key, { prompt_template_id: e.target.value ? Number(e.target.value) : null })
                    }
                  >
                    <option value="">{tr("Default System Prompt")}</option>
                    {(promptsData || []).map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </Select>

                  <Input
                    label={tr("Max Retries (0-3) / Timeout (s)")}
                    type="number"
                    min={0}
                    max={3}
                    value={String(getVal(f, "max_retries"))}
                    onChange={(e) => setVal(f.feature_key, { max_retries: Number(e.target.value) })}
                  />

                  <Input
                    label={tr("Per-Customer Daily Limit")}
                    type="number"
                    value={getVal(f, "per_customer_daily_limit") ? String(getVal(f, "per_customer_daily_limit")) : ""}
                    onChange={(e) =>
                      setVal(f.feature_key, {
                        per_customer_daily_limit: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-6 text-xs text-[#3F444E]">
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(getVal(f, "fallback_enabled"))}
                      onChange={(e) => setVal(f.feature_key, { fallback_enabled: e.target.checked })}
                    />
                    {tr("Automatic Fallback on Outage / Rate Limit / Timeout / 5xx")}</label>
                  <span>{tr("Timeout:")}{" "}{getVal(f, "timeout_seconds")}s</span>
                  <span>{tr("Max Tokens:")}{" "}{getVal(f, "max_tokens")}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
