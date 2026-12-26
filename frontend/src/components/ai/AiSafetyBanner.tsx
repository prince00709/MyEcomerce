"use client";

import React from "react";
import { AlertOctagon, AlertTriangle, ShieldAlert } from "lucide-react";
import type { AiSafetyPayload } from "@/types/ai";
import { tr } from "@/lib/i18n";

export function AiSafetyBanner({ safety }: { safety: AiSafetyPayload }) {
  if (!safety?.triggered) return null;

  const isCritical = safety.severity === "critical" || safety.stop_driving;
  const isHigh = safety.severity === "high";

  return (
    <div
      role="alert"
      className={`rounded-xl border-2 p-3.5 text-xs ${
        isCritical
          ? "border-red-500 bg-red-50 text-red-950"
          : isHigh
          ? "border-amber-500 bg-amber-50 text-amber-950"
          : "border-amber-300 bg-amber-50/70 text-amber-900"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
            isCritical ? "bg-red-600 text-white" : "bg-amber-600 text-white"
          }`}
        >
          {isCritical ? (
            <AlertOctagon className="h-4 w-4" />
          ) : isHigh ? (
            <ShieldAlert className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">{safety.title || tr("Automotive Safety Notice")}</span>
            {safety.stop_driving && (
              <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                {tr("Stop Driving Safely")}</span>
            )}
          </div>
          {safety.warning_message && <p className="mt-1 leading-relaxed">{safety.warning_message}</p>}
          {safety.action_items && safety.action_items.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 ps-4 text-[11px] font-medium">
              {safety.action_items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
