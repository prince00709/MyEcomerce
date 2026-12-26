"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { AiAssistantWorkspace } from "@/components/ai/AiAssistantWorkspace";
import { useApp } from "@/providers/AppProviders";
import { tr } from "@/lib/i18n";

export default function StorefrontAiAssistantPage() {
  const { isArabic } = useApp();

  return (
    <div className="sg-container py-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-[11px] font-bold text-[#E31824]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{tr("Saudi Arabia Automotive AI Assistant")}</span>
          </div>
          <h1 className="mt-2 text-xl font-extrabold text-[#111111] sm:text-2xl">
            {tr("ecomerceNext AI Spare Parts & Garage Assistant")}
          </h1>
          <p className="mt-1 text-xs text-[#666D7A]">
            {tr("Describe symptoms, enter VIN/OEM numbers, or upload part photos to discover real ecomerceNext parts, verified fitment, and certified workshops.")}
          </p>
        </div>
      </div>

      <AiAssistantWorkspace entrySource="storefront_page" />
    </div>
  );
}
