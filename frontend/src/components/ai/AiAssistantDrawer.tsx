"use client";

import React from "react";
import Link from "next/link";
import { Maximize2, Sparkles, X } from "lucide-react";
import { AiAssistantWorkspace } from "@/components/ai/AiAssistantWorkspace";
import { useApp } from "@/providers/AppProviders";
import { useAiAssistantStore } from "@/stores/useAiAssistantStore";

export function AiAssistantDrawer() {
  const { isArabic, isAiEnabled, isAiFeatureEnabled } = useApp();
  const { isDrawerOpen, openAssistant, closeAssistant } = useAiAssistantStore();

  if (!isAiEnabled || !isAiFeatureEnabled("ai_parts_assistant")) {
    return null;
  }

  return (
    <>
      {/* Floating Launcher Pill */}
      {!isDrawerOpen && (
        <button
          type="button"
          onClick={() => openAssistant({ entrySource: "floating_widget" })}
          className={`fixed bottom-20 z-40 inline-flex items-center gap-2 rounded-full bg-[#111111] px-4 py-3 text-xs font-bold text-white shadow-xl ring-2 ring-[#E31824]/40 transition-transform hover:scale-105 hover:bg-[#E31824] ${
            isArabic ? "left-5" : "right-5"
          }`}
          aria-label={isArabic ? "مساعد قطع الغيار الذكي" : "AI Spare Parts Assistant"}
        >
          <Sparkles className="h-4 w-4" />
          <span className="hidden sm:inline">{isArabic ? "مساعد سبير جيت الذكي" : "AI Parts Assistant"}</span>
        </button>
      )}

      {/* Slide-Over Drawer */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E5EC] bg-[#F8F9FB] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#111111]">
                <Sparkles className="h-4 w-4 text-[#E31824]" />
                <span>{isArabic ? "مساعد قطع الغيار بالذكاء الاصطناعي" : "ecomerceNext AI Assistant"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/ai-assistant"
                  onClick={closeAssistant}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EC] bg-white px-2.5 py-1 font-semibold text-[#3F444E] hover:text-[#111111]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  {isArabic ? "شاشة كاملة" : "Full View"}
                </Link>
                <button
                  type="button"
                  onClick={closeAssistant}
                  className="rounded-lg p-1.5 text-[#3F444E] hover:bg-[#ECEEF2]"
                  aria-label="Close AI Assistant"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 p-3">
              <AiAssistantWorkspace compact entrySource="drawer" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
