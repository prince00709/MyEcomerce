"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  LifeBuoy,
  Package,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { tr } from "@/lib/i18n";

export interface CustomerLifecycleStage {
  code: string;
  label: string;
  tone: "emerald" | "amber" | "rose" | "sky" | "violet" | "slate" | string;
}

export interface CustomerLifecycleStep {
  key: string;
  label: string;
  completed: boolean;
  date?: string | null;
}

export interface CustomerTimelineEvent {
  id: string;
  type: string;
  tone: string;
  title: string;
  description: string;
  timestamp: number;
  date_formatted: string;
  order_encrypted_id?: string | null;
}

export interface CustomerLifecycleData {
  stage: CustomerLifecycleStage;
  steps: CustomerLifecycleStep[];
  metrics: {
    account_age_days: number;
    first_order_date?: string | null;
    last_order_date?: string | null;
    days_since_last_order?: number | null;
    avg_order_value: number;
    avg_order_value_formatted: string;
    delivered_orders_count: number;
    cancelled_orders_count: number;
    fulfillment_rate: number;
    cancellation_rate: number;
    refund_requests_count: number;
    rfqs_count: number;
    tickets_count: number;
    reviews_count: number;
  };
  timeline: CustomerTimelineEvent[];
}

export interface CustomerFraudSignal {
  code: string;
  severity: "high" | "medium" | "low";
  points: number;
  title: string;
  reason: string;
  evidence: string;
}

export interface CustomerFraudData {
  detected: boolean;
  score: number;
  risk_level: "high" | "medium" | "low";
  summary?: string;
  checked_rules_count?: number;
  flags_count?: number;
  top_reason?: string | null;
  signals?: CustomerFraudSignal[];
}

export function getStageBadgeClasses(tone?: string) {
  switch (tone) {
    case "emerald":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "violet":
      return "bg-violet-50 text-violet-700 border-violet-200";
    case "sky":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "amber":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "rose":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function getTimelineIcon(type: string) {
  switch (type) {
    case "account_created":
      return <UserPlus className="h-3.5 w-3.5" />;
    case "verified":
      return <CheckCircle2 className="h-3.5 w-3.5" />;
    case "b2b":
      return <Building2 className="h-3.5 w-3.5" />;
    case "order_delivered":
      return <Package className="h-3.5 w-3.5" />;
    case "order_cancelled":
      return <Ban className="h-3.5 w-3.5" />;
    case "order_placed":
      return <ShoppingBag className="h-3.5 w-3.5" />;
    case "refund":
      return <RotateCcw className="h-3.5 w-3.5" />;
    case "rfq":
      return <FileText className="h-3.5 w-3.5" />;
    case "ticket":
      return <LifeBuoy className="h-3.5 w-3.5" />;
    case "blocked":
      return <ShieldAlert className="h-3.5 w-3.5" />;
    default:
      return <Activity className="h-3.5 w-3.5" />;
  }
}

function getTimelineDotClasses(tone: string) {
  switch (tone) {
    case "emerald":
      return "bg-emerald-100 text-emerald-700 ring-emerald-200";
    case "rose":
      return "bg-rose-100 text-rose-700 ring-rose-200";
    case "amber":
      return "bg-amber-100 text-amber-700 ring-amber-200";
    case "indigo":
    case "violet":
      return "bg-violet-100 text-violet-700 ring-violet-200";
    case "sky":
      return "bg-sky-100 text-sky-700 ring-sky-200";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-200";
  }
}

export function CustomerLifecycleAndFraudPanel({
  lifecycle,
  fraud,
  isBanned,
  onBlockAccount,
  blocking,
}: {
  lifecycle?: CustomerLifecycleData;
  fraud?: CustomerFraudData;
  isBanned?: boolean;
  onBlockAccount?: () => void;
  blocking?: boolean;
}) {
  if (!lifecycle && !fraud) return null;

  const isHighRisk = fraud?.risk_level === "high";
  const isMediumRisk = fraud?.risk_level === "medium";
  const signals = fraud?.signals || [];

  return (
    <div className="space-y-5">
      {/* 1. FRAUD DETECTION & RISK INTELLIGENCE */}
      {fraud && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            isHighRisk
              ? "border-rose-300 bg-rose-50/70"
              : isMediumRisk
              ? "border-amber-300 bg-amber-50/70"
              : "border-emerald-200 bg-emerald-50/50"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  isHighRisk
                    ? "bg-rose-600 text-white"
                    : isMediumRisk
                    ? "bg-amber-500 text-white"
                    : "bg-emerald-600 text-white"
                }`}
              >
                {fraud.detected ? (
                  <ShieldAlert className="h-4.5 w-4.5" />
                ) : (
                  <ShieldCheck className="h-4.5 w-4.5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4
                    className={`text-xs font-extrabold ${
                      isHighRisk
                        ? "text-rose-900"
                        : isMediumRisk
                        ? "text-amber-900"
                        : "text-emerald-900"
                    }`}
                  >
                    {isHighRisk
                      ? tr("Fraud Detected — High Risk Account")
                      : isMediumRisk
                      ? tr("Fraud Watchlist — Medium Risk Signals")
                      : tr("Fraud Check Passed — Low Risk")}
                  </h4>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      isHighRisk
                        ? "bg-rose-600 text-white"
                        : isMediumRisk
                        ? "bg-amber-500 text-white"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    {tr("Risk Score:")}{" "}{fraud.score}/100
                  </span>
                </div>
                <p
                  className={`mt-0.5 text-[11px] ${
                    isHighRisk
                      ? "text-rose-800"
                      : isMediumRisk
                      ? "text-amber-800"
                      : "text-emerald-800"
                  }`}
                >
                  {fraud.summary}
                </p>
              </div>
            </div>
          </div>

          {/* Score Bar */}
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/80">
            <div
              className={`h-full rounded-full transition-all ${
                isHighRisk
                  ? "bg-rose-600"
                  : isMediumRisk
                  ? "bg-amber-500"
                  : "bg-emerald-500"
              }`}
              style={{ width: `${Math.max(4, Math.min(100, fraud.score))}%` }}
            />
          </div>

          {/* Detailed Fraud Reasons & Evidence */}
          {signals.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                {tr("Why This Customer Was Flagged (")}{signals.length}{" "}
                {signals.length === 1 ? tr("Reason") : tr("Reasons")})
              </div>
              {signals.map((sig) => (
                <div
                  key={sig.code}
                  className="rounded-xl border border-white/80 bg-white/90 p-3 shadow-2xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          sig.severity === "high" ? "text-rose-600" : "text-amber-600"
                        }`}
                      />
                      <span>{sig.title}</span>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        sig.severity === "high"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {sig.severity} · +{sig.points} pts
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600">{sig.reason}</p>
                  <div className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                    {tr("Evidence:")}{" "}{sig.evidence}
                  </div>
                </div>
              ))}
            </div>
          )}

          {fraud.detected && onBlockAccount && !isBanned && (
            <button
              type="button"
              disabled={blocking}
              onClick={onBlockAccount}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-[11px] font-extrabold text-white transition hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" />
              {tr("Block Suspected Fraud Account")}</button>
          )}
        </div>
      )}

      {/* 2. CUSTOMER LIFECYCLE JOURNEY & TIMELINE */}
      {lifecycle && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <h4 className="font-extrabold text-slate-900">{tr("Customer Lifecycle")}</h4>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${getStageBadgeClasses(
                lifecycle.stage.tone
              )}`}
            >
              <Activity className="h-3 w-3" />
              {lifecycle.stage.label}
            </span>
          </div>

          {/* Journey Progress Steps */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {lifecycle.steps.map((step, idx) => (
              <div
                key={step.key}
                className={`rounded-xl border p-2 text-center transition ${
                  step.completed
                    ? "border-emerald-200 bg-emerald-50/60"
                    : "border-slate-200/70 bg-slate-50/50 opacity-65"
                }`}
              >
                <div className="flex items-center justify-center">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold ${
                      step.completed
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {step.completed ? "✓" : idx + 1}
                  </span>
                </div>
                <div className="mt-1.5 text-[10px] font-extrabold leading-tight text-slate-800">
                  {step.label}
                </div>
                <div className="mt-0.5 text-[9px] text-slate-500">
                  {step.date || (step.completed ? tr("Done") : tr("Pending"))}
                </div>
              </div>
            ))}
          </div>

          {/* Lifecycle Health Metrics */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-400">{tr("Account Age")}</div>
              <div className="mt-0.5 text-xs font-extrabold tabular-nums text-slate-900">
                {lifecycle.metrics.account_age_days}{" "}
                {lifecycle.metrics.account_age_days === 1 ? "day" : "days"}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-400">{tr("Avg Order Value")}</div>
              <div className="mt-0.5 text-xs font-extrabold tabular-nums text-slate-900">
                {lifecycle.metrics.avg_order_value_formatted}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-400">{tr("Fulfillment Rate")}</div>
              <div className="mt-0.5 text-xs font-extrabold tabular-nums text-emerald-700">
                {lifecycle.metrics.fulfillment_rate}%
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-400">{tr("Cancellation Rate")}</div>
              <div
                className={`mt-0.5 text-xs font-extrabold tabular-nums ${
                  lifecycle.metrics.cancellation_rate >= 40
                    ? "text-rose-600"
                    : "text-slate-900"
                }`}
              >
                {lifecycle.metrics.cancellation_rate}%
              </div>
            </div>
          </div>

          {/* Secondary Activity Counts */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-600">
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              {tr("Delivered:")}{" "}{lifecycle.metrics.delivered_orders_count}
            </span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              {tr("Cancelled:")}{" "}{lifecycle.metrics.cancelled_orders_count}
            </span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              {tr("Refunds:")}{" "}{lifecycle.metrics.refund_requests_count}
            </span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              {tr("RFQs:")}{" "}{lifecycle.metrics.rfqs_count}
            </span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              {tr("Tickets:")}{" "}{lifecycle.metrics.tickets_count}
            </span>
            {lifecycle.metrics.last_order_date && (
              <span className="rounded-lg bg-indigo-50 px-2 py-1 text-indigo-700">
                {tr("Last Order:")}{" "}{lifecycle.metrics.last_order_date}
              </span>
            )}
          </div>

          {/* Chronological Lifecycle Timeline */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <h5 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {tr("Lifecycle Activity Timeline (")}{lifecycle.timeline.length})
              </h5>
            </div>

            {lifecycle.timeline.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-400">
                {tr("No lifecycle events recorded yet.")}</div>
            ) : (
              <div className="relative space-y-3 ps-5 before:absolute before:bottom-2 before:start-[11px] before:top-2 before:w-px before:bg-slate-200">
                {lifecycle.timeline.map((ev) => (
                  <div key={ev.id} className="relative flex items-start gap-3">
                    <span
                      className={`absolute -start-5 mt-0.5 flex h-6 w-6 items-center justify-center rounded-full ring-2 ring-white ${getTimelineDotClasses(
                        ev.tone
                      )}`}
                    >
                      {getTimelineIcon(ev.type)}
                    </span>
                    <div className="min-w-0 flex-1 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-extrabold text-slate-900">{ev.title}</span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {ev.date_formatted}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-600">{ev.description}</p>
                        {ev.order_encrypted_id && (
                          <Link
                            href={`/admin/orders/${encodeURIComponent(ev.order_encrypted_id)}`}
                            className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-violet-700 hover:underline"
                          >
                            {tr("View Order")}<ExternalLink className="h-2.5 w-2.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
