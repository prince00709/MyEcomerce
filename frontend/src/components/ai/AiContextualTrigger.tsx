"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { useAiAssistantStore, type AiLaunchContext } from "@/stores/useAiAssistantStore";
import { localizePair } from "@/lib/i18n";

interface AiContextualTriggerProps {
  labelEn: string;
  labelAr: string;
  context?: AiLaunchContext;
  className?: string;
}

export function AiContextualTrigger({
  labelEn,
  labelAr,
  context,
  className = "",
}: AiContextualTriggerProps) {
  const { isArabic, isAiEnabled, isAiFeatureEnabled } = useApp();
  const openAssistant = useAiAssistantStore((s) => s.openAssistant);

  if (!isAiEnabled || !(isAiFeatureEnabled?.("ai_shopping_assistant") || isAiFeatureEnabled?.("ai_parts_assistant"))) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => openAssistant(context)}
      className={`inline-flex items-center gap-1.5 rounded-xl border border-[#111111] bg-[#111111] px-3 py-2 text-xs font-bold text-white transition-colors hover:border-[#E31824] hover:bg-[#E31824] cursor-pointer ${className}`}
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0" />
      <span>{localizePair(labelEn, labelAr)}</span>
    </button>
  );
}
