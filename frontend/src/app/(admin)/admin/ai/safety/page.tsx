"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Save, ShieldAlert } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState, Input, Textarea } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { localizePair } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

export default function AdminAiSafetyPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [noticeEn, setNoticeEn] = useState("");
  const [noticeAr, setNoticeAr] = useState("");
  const [retentionDays, setRetentionDays] = useState("90");
  const [scopeEnabled, setScopeEnabled] = useState(true);
  const [scopeAllowedTopics, setScopeAllowedTopics] = useState("");
  const [scopeBlockedTopics, setScopeBlockedTopics] = useState("");
  const [scopeRefusalEn, setScopeRefusalEn] = useState("");
  const [scopeRefusalAr, setScopeRefusalAr] = useState("");
  const [scopeRefusalBn, setScopeRefusalBn] = useState("");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, isLoading, isError, refetch } = useQuery<any>({
    queryKey: ["admin-ai-safety"],
    queryFn: async () => (await apiClient.get<ApiResponse<unknown>>("/admin/ai/safety")).data.data,
  });

  useEffect(() => {
    if (!data?.config) return;
    setNoticeEn(data.config.safety_custom_notice_en || "");
    setNoticeAr(data.config.safety_custom_notice_ar || "");
    setRetentionDays(String(data.config.retention_days ?? 90));
    setScopeEnabled(data.config.scope_validation_enabled !== false);
    setScopeAllowedTopics(
      Array.isArray(data.config.scope_allowed_topics) ? data.config.scope_allowed_topics.join(", ") : ""
    );
    setScopeBlockedTopics(
      Array.isArray(data.config.scope_blocked_topics) ? data.config.scope_blocked_topics.join(", ") : ""
    );
    setScopeRefusalEn(data.config.scope_refusal_message_en || "");
    setScopeRefusalAr(data.config.scope_refusal_message_ar || "");
    setScopeRefusalBn(data.config.scope_refusal_message_bn || "");
  }, [data]);

  const parseKeywordList = (raw: string): string[] =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const saveMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.put("/admin/ai/settings", {
          safety_custom_notice_en: noticeEn,
          safety_custom_notice_ar: noticeAr,
          retention_days: Number(retentionDays || 90),
          scope_validation_enabled: scopeEnabled,
          scope_allowed_topics: parseKeywordList(scopeAllowedTopics),
          scope_blocked_topics: parseKeywordList(scopeBlockedTopics),
          scope_refusal_message_en: scopeRefusalEn,
          scope_refusal_message_ar: scopeRefusalAr,
          scope_refusal_message_bn: scopeRefusalBn,
        })
      ).data,
    onSuccess: async () => {
      notifySuccess(tr("Safety, domain scope & retention configuration saved"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-safety"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Save failed"))),
  });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Automotive Safety & Data Retention Configuration")}
        subtitle={
          tr("Model-independent automotive safety rules covering brakes, steering, tires, airbags, fuel leaks, overheating, electrical smoke, and suspension.")
        }
      />

      <AiAdminNavBar />

      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : isError || !data ? (
        <ErrorState title={tr("Failed to load safety configuration")} onRetry={() => refetch()} />
      ) : (
        <div className="space-y-5">
          {/* Mandatory Protected Categories */}
          <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#E31824]" />
              <h3 className="text-sm font-bold text-[#111111]">
                {tr("Mandatory Model-Independent Safety Categories (Protected)")}</h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(data.categories || []).map((cat: Record<string, string | number | boolean>) => (
                <div key={String(cat.category)} className="rounded-xl border border-[#E2E5EC] bg-[#F8F9FB] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold capitalize text-[#111111]">{String(cat.category).replace("_", " ")}</span>
                    <Badge variant={cat.severity === "critical" ? "danger" : "warning"}>{String(cat.severity)}</Badge>
                  </div>
                  <div className="mt-1 text-[11px] text-[#3F444E]">{localizePair(String(cat.label_en), String(cat.label_ar), (cat as unknown as Record<string, unknown> | null | undefined)?.["label_bd"])}</div>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-[#666D7A]">
                    <span>{cat.stop_driving ? tr("Stop Driving Warning") : tr("Inspection Warning")}</span>
                    <span className="font-semibold">
                      {Number(data.category_counts?.[String(cat.category)] || 0)} events
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Supplementary Notice & Retention */}
          <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111111]">{tr("Supplementary Safety Notices & Conversation Retention")}</h3>
              <Button size="sm" loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                <Save className="me-1.5 h-3.5 w-3.5" /> {tr("Save Settings")}</Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Textarea
                label={tr("Supplementary Safety Notice (English)")}
                rows={3}
                value={noticeEn}
                onChange={(e) => setNoticeEn(e.target.value)}
                placeholder={tr("Optional KSA roadside assistance or workshop hotline appended to critical warnings...")}
              />
              <Textarea
                label={tr("Supplementary Safety Notice (Arabic)")}
                rows={3}
                value={noticeAr}
                onChange={(e) => setNoticeAr(e.target.value)}
                placeholder="ملاحظة سلامة إضافية بالعربية تُرفق مع التحذيرات الحرجة..."
              />
              <Input
                label={tr("AI Conversation Data Retention (Days)")}
                type="number"
                min={1}
                max={3650}
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
              />
            </div>
          </div>

          {/* Domain Scope Validation & Polite Refusal Configuration */}
          <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111111]">
                  {tr("Domain Scope Validation & Polite Off-Topic Guidance")}
                </h3>
                <p className="mt-0.5 text-xs text-[#666D7A]">
                  {tr("Prevents wasted LLM tokens on unrelated topics and replies politely with ecomerceNext's live enabled capabilities and zero product/garage clutter.")}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E2E5EC] bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-[#111111]">
                <input
                  type="checkbox"
                  checked={scopeEnabled}
                  onChange={(e) => setScopeEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#E31824]"
                />
                <span>{scopeEnabled ? tr("Scope Guard Active") : tr("Scope Guard Disabled")}</span>
              </label>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label={tr("Extra Allowed In-Scope Keywords (comma-separated)")}
                value={scopeAllowedTopics}
                onChange={(e) => setScopeAllowedTopics(e.target.value)}
                placeholder={tr("e.g. fleet, workshop, coolant, dashcam")}
              />
              <Input
                label={tr("Extra Blocked Off-Topic Keywords (comma-separated)")}
                value={scopeBlockedTopics}
                onChange={(e) => setScopeBlockedTopics(e.target.value)}
                placeholder={tr("e.g. horoscope, lottery, real estate")}
              />
              <Textarea
                label={tr("Custom Polite Refusal Intro (English — optional)")}
                rows={2}
                value={scopeRefusalEn}
                onChange={(e) => setScopeRefusalEn(e.target.value)}
                placeholder={tr("Leave blank to use the built-in polite ecomerceNext automotive scope reply...")}
              />
              <Textarea
                label={tr("Custom Polite Refusal Intro (Arabic — optional)")}
                rows={2}
                value={scopeRefusalAr}
                onChange={(e) => setScopeRefusalAr(e.target.value)}
                placeholder="اتركه فارغاً لاستخدام الرد الافتراضي المهذب بالعربية..."
              />
              <Textarea
                label={tr("Custom Polite Refusal Intro (Bangla — optional)")}
                rows={2}
                value={scopeRefusalBn}
                onChange={(e) => setScopeRefusalBn(e.target.value)}
                placeholder="ডিফল্ট ভদ্র বাংলা উত্তর ব্যবহার করতে খালি রাখুন..."
              />
            </div>
          </div>

          {/* Immutable Policy Preview */}
          <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-red-900">
              <Lock className="h-4 w-4" /> {tr("Immutable Core Safety Policy")}</div>
            <pre className="whitespace-pre-wrap font-mono text-[11px] text-red-900/90">{data.immutable_policy}</pre>
          </div>

          {/* Recent Safety Events */}
          <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
            <h3 className="mb-3 text-sm font-bold text-[#111111]">{tr("Recent Safety Events Log")}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-[#E2E5EC] text-[#666D7A]">
                    <th className="py-2 text-start">{tr("Time")}</th>
                    <th className="py-2 text-start">{tr("Category")}</th>
                    <th className="py-2 text-start">{tr("Severity")}</th>
                    <th className="py-2 text-start">{tr("Action Taken")}</th>
                    <th className="py-2 text-start">{tr("Matched Excerpt")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F2F6]">
                  {(data.events?.items || []).map((ev: Record<string, string | number>) => (
                    <tr key={String(ev.id)}>
                      <td className="py-2.5 text-[11px] text-[#666D7A]">
                        {new Date(String(ev.created_at)).toLocaleString(intlLocale())}
                      </td>
                      <td className="py-2.5 font-semibold capitalize">{String(ev.category).replace("_", " ")}</td>
                      <td className="py-2.5">
                        <Badge variant={ev.severity === "critical" ? "danger" : "warning"}>{String(ev.severity)}</Badge>
                      </td>
                      <td className="py-2.5 font-mono text-[11px]">{String(ev.action_taken)}</td>
                      <td className="py-2.5 max-w-md truncate text-[#3F444E]">{String(ev.input_excerpt || "")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
