"use client";

import React, { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { AiMarkdownText } from "@/components/ai/AiMarkdownText";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useAiAssistantStore } from "@/stores/useAiAssistantStore";
import type { ApiResponse } from "@/types";

interface AiComparisonExplainerProps {
  productIds: number[];
  quantity: number;
  priority: string;
  makeId?: number | null;
  modelId?: number | null;
  year?: number | null;
  vin?: string | null;
}

export function AiComparisonExplainer({
  productIds,
  quantity,
  priority,
  makeId,
  modelId,
  year,
  vin,
}: AiComparisonExplainerProps) {
  const { isArabic, isAiEnabled, isAiFeatureEnabled, user } = useApp();
  const guestToken = useAiAssistantStore((s) => s.guestToken);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    explanation: string;
    provider_slug: string;
    model_identifier: string;
    duration_ms: number;
  } | null>(null);

  if (!isAiEnabled || !(isAiFeatureEnabled?.("ai_product_comparison") ?? false) || productIds.length < 2) {
    return null;
  }

  const runExplain = async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (!user && guestToken) headers["X-AI-Guest-Token"] = guestToken;

      const res = await apiClient.post<
        ApiResponse<{
          explanation: string;
          provider_slug: string;
          model_identifier: string;
          duration_ms: number;
        }>
      >(
        "/ai/compare/explain",
        {
          product_ids: productIds.slice(0, 4),
          quantity,
          priority,
          make_id: makeId || null,
          model_id: modelId || null,
          year: year || null,
          vin: vin || null,
          language: isArabic ? "ar" : "en",
        },
        { headers }
      );
      setResult(res.data.data);
    } catch (err) {
      notify.error(getApiErrorMessage(err, "AI comparison explanation failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#CBD1DC] bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111111] text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#111111]">
              {isArabic ? "تحليل الفروقات بالذكاء الاصطناعي" : "AI Smart Comparison Explainer"}
            </div>
            <div className="text-[11px] text-[#666D7A]">
              {isArabic
                ? "شرح موضوعي مبني فقط على بيانات سبير جيت الحقيقية (المواصفات، OEM، الضمان، التوافق، والأسعار الظاهرة)."
                : "Objective differences grounded strictly in real ecomerceNext specs, OEM numbers, warranties, fitment, and visible SAR prices."}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={runExplain}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E31824] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>{isArabic ? "اشرح المقارنة بالذكاء" : "Explain Comparison with AI"}</span>
        </button>
      </div>

      {result && (
        <div className="mt-3 rounded-xl border border-[#E2E5EC] bg-[#F8F9FB] p-3.5 text-xs leading-relaxed text-[#181A1F]">
          <AiMarkdownText content={result.explanation} />
          <div className="mt-2 text-[10px] text-[#666D7A]">
            {result.provider_slug} • {result.model_identifier} • {result.duration_ms}ms
          </div>
        </div>
      )}
    </div>
  );
}
