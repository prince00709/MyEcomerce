"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Database,
  FileBarChart2,
  History,
  LayoutTemplate,
  Loader2,
  Play,
  RefreshCw,
  Sliders,
  Sparkles,
} from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AiReportDocumentView } from "@/components/admin/ai/AiReportDocumentView";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button } from "@/components/ui/primitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError, notifyWarning } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AiGeneratedReportRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

const PIPELINE_STEPS = [
  "Understanding Request",
  "Identifying Entities",
  "Searching Schema Catalog",
  "Mapping Table Relationships",
  "Building Structured Query Plan",
  "Validating Query & Security Rules",
  "Fetching Verified Data",
  "Analyzing KPIs & Summary Cards",
  "Generating Executive Insights",
  "Finalizing Charts & Layout",
  "Saving Report Snapshot",
  "Completed",
];

const QUICK_PROMPTS = [
  {
    get label() { return tr("Sales by Payment Status"); },
    category: "Sales",
    prompt: "Generate a sales and orders summary grouped by payment status and delivery status with total revenue and average order value",
  },
  {
    get label() { return tr("Top 20 Best-Selling Products"); },
    category: "Catalog",
    prompt: "Show the top 20 best-selling products with category, brand, SKU, unit price, stock quantity, and units sold",
  },
  {
    get label() { return tr("Warehouse Inventory Stocks"); },
    category: "Inventory",
    prompt: "Generate a unified inventory stock report across warehouses showing on-hand, reserved, low-stock threshold, and average cost",
  },
  {
    get label() { return tr("Seller Performance Summary"); },
    category: "Sellers",
    prompt: "List active sellers with total orders, gross sales, average order value, and verification status",
  },
  {
    get label() { return tr("B2B RFQ Pipeline"); },
    category: "B2B & RFQ",
    prompt: "Summarize B2B RFQ requests by status and city with total quoted amount in store currency",
  },
  {
    get label() { return tr("AI Assistant Chats & Replies"); },
    category: "AI Operations",
    prompt: "Show AI Assistant conversation chats and assistant replies with customer name, role, message content, provider, and latency",
  },
  {
    get label() { return tr("AI Usage & Cost Breakdown"); },
    category: "AI Operations",
    prompt: "Show AI usage records grouped by feature and provider with total requests, total tokens, and estimated SAR cost",
  },
];

const DATE_PRESETS = [
  { value: "all", get label() { return tr("All Time"); } },
  { value: "today", get label() { return tr("Today"); } },
  { value: "yesterday", get label() { return tr("Yesterday"); } },
  { value: "last_7_days", get label() { return tr("Last 7 Days"); } },
  { value: "this_month", get label() { return tr("This Month"); } },
  { value: "last_month", get label() { return tr("Last Month"); } },
  { value: "last_30_days", get label() { return tr("Last 30 Days"); } },
  { value: "this_year", get label() { return tr("This Year"); } },
  { value: "custom", get label() { return tr("Custom Range"); } },
];

export default function AdminAiReportsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [prompt, setPrompt] = useState("");
  const [promptError, setPromptError] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [datePreset, setDatePreset] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [language, setLanguage] = useState<"en" | "ar" | "bn">(isArabic ? "ar" : "en");

  const [generating, setGenerating] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activeReport, setActiveReport] = useState<AiGeneratedReportRecord | null>(null);
  const [syncingSchema, setSyncingSchema] = useState(false);

  // Recent History + Categories
  const { data: historyPayload, refetch: refetchHistory } = useQuery({
    queryKey: ["admin-ai-reports-recent"],
    queryFn: async () => {
      const res = await apiClient.get<
        ApiResponse<AiGeneratedReportRecord[]> & {
          meta?: { categories?: string[]; feature_enabled?: boolean };
        }
      >("/admin/ai/reports?per_page=8");
      return {
        items: res.data.data || [],
        categories: res.data.meta?.categories || [],
        featureEnabled: res.data.meta?.feature_enabled !== false,
      };
    },
  });

  // Visual 12-step progress ticker while generation request runs
  useEffect(() => {
    if (!generating) return;
    setActiveStepIdx(0);
    const timer = setInterval(() => {
      setActiveStepIdx((prev) => (prev < 10 ? prev + 1 : prev));
    }, 650);
    return () => clearInterval(timer);
  }, [generating]);

  const validateBeforeSubmit = (text: string): string | null => {
    const trimmed = text.trim();
    if (trimmed.length < 3) {
      return tr("Please enter a report question (at least 3 characters).");
    }
    if (trimmed.length > 2000) {
      return tr("Report prompt cannot exceed 2,000 characters.");
    }
    if (datePreset === "custom" && dateFrom && dateTo && dateTo < dateFrom) {
      return tr("End date must be on or after the start date.");
    }
    return null;
  };

  const handleGenerate = async (overridePrompt?: string, overrideCategory?: string) => {
    const finalPrompt = (overridePrompt ?? prompt).trim();
    const finalCat = overrideCategory ?? category;

    const validationErr = validateBeforeSubmit(finalPrompt);
    if (validationErr) {
      setPromptError(validationErr);
      return;
    }

    setPromptError(null);
    if (overridePrompt) setPrompt(overridePrompt);
    if (overrideCategory) setCategory(overrideCategory);

    setGenerating(true);
    try {
      const body: Record<string, unknown> = {
        prompt: finalPrompt,
        language,
        category: finalCat !== "all" ? finalCat : undefined,
        date_preset: datePreset !== "all" ? datePreset : undefined,
      };
      if (datePreset === "custom") {
        if (dateFrom) body.date_from = dateFrom;
        if (dateTo) body.date_to = dateTo;
      }

      const res = await apiClient.post<ApiResponse<{ report: AiGeneratedReportRecord }>>(
        "/admin/ai/reports/generate",
        body
      );
      const created = res.data.data?.report;
      if (created) {
        setActiveReport(created);
        setActiveStepIdx(11);
        if (created.status === "out_of_scope") {
          notifyWarning(tr("Question is outside ecomerceNext reporting scope."));
        } else if (created.status === "completed") {
          notifySuccess(tr("Report generated and saved to history"));
        }
        await queryClient.invalidateQueries({ queryKey: ["admin-ai-reports-recent"] });
        refetchHistory();
      }
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Report generation failed")));
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenHistoryItem = async (uuid: string) => {
    try {
      const res = await apiClient.get<ApiResponse<{ report: AiGeneratedReportRecord }>>(
        `/admin/ai/reports/${uuid}`
      );
      if (res.data.data?.report) {
        setActiveReport(res.data.data.report);
      }
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Could not load saved report")));
    }
  };

  const handleSyncSchema = async () => {
    setSyncingSchema(true);
    try {
      const res = await apiClient.post<ApiResponse<{ synced: number }>>("/admin/ai/reports/schema/sync");
      notifySuccess(tr("Synced {synced} approved database tables", { synced: res.data.data?.synced ?? 22 }));
      refetchHistory();
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Schema sync failed")));
    } finally {
      setSyncingSchema(false);
    }
  };

  const categories = historyPayload?.categories || [];
  const recentReports = historyPayload?.items || [];

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <AdminPageHeader
          title={tr("AI Business Report Generator")}
          subtitle={
            tr("Schema-guided executive reports powered by your centralized AI Providers, Models, Features, Quotas & Cost Tracking — with Print, PDF View, Excel, and Report History.")
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/admin/ai/reports/history">
                <Button size="sm" variant="outline">
                  <History className="me-1.5 h-3.5 w-3.5" /> {tr("History")}</Button>
              </Link>
              <Link href="/admin/ai/reports/templates">
                <Button size="sm" variant="outline">
                  <LayoutTemplate className="me-1.5 h-3.5 w-3.5" /> {tr("Saved Templates")}</Button>
              </Link>
              <Button size="sm" variant="outline" loading={syncingSchema} onClick={handleSyncSchema}>
                <RefreshCw className="me-1.5 h-3.5 w-3.5" /> {tr("Sync Schema")}</Button>
              <Link href="/admin/ai/features">
                <Button size="sm" variant="outline">
                  <Sliders className="me-1.5 h-3.5 w-3.5" /> {tr("Routing & Limits")}</Button>
              </Link>
            </div>
          }
        />

        <AiAdminNavBar />
      </div>

      {/* Feature Disabled Alert */}
      {historyPayload && !historyPayload.featureEnabled && (
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <span>
              <strong>{tr("AI Report Generator")}</strong> {tr("is currently disabled in AI Feature Configuration.")}</span>
          </div>
          <Link href="/admin/ai/features">
            <Button size="sm" variant="primary">{tr("Enable in Features & Routing")}</Button>
          </Link>
        </div>
      )}

      {/* Main Grid: Studio + Recent History Sidebar */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left/Center Prompt Studio & Report Output */}
        <div className="space-y-5 xl:col-span-9">
          {/* Prompt Input Card (Hidden in Print) */}
          <div className="print:hidden rounded-2xl border border-[#E2E5EC] bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0E1015] text-white">
                  <FileBarChart2 className="h-4 w-4 text-[#E31824]" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#111111]">{tr("Ask for Any ecomerceNext Business Report")}</h2>
                  <p className="text-[11px] text-[#666D7A]">
                    {tr("Validated against approved ecomerceNext tables (Sales, Catalog, Inventory, POS, Sellers, B2B RFQs, Finance, AI Usage)")}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[#E2E5EC] bg-[#F8F9FB] p-0.5 text-[11px]">
                {(["en", "ar", "bn"] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLanguage(code)}
                    className={`rounded-md px-2 py-0.5 font-semibold uppercase ${
                      language === code ? "bg-[#0E1015] text-white" : "text-[#666D7A] hover:text-[#111111]"
                    }`}
                  >
                    {code === "ar" ? "عربي" : code === "bn" ? "বাংলা" : "EN"}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGenerate();
              }}
              className="space-y-3"
            >
              <div>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (promptError) setPromptError(null);
                  }}
                  placeholder={tr("e.g. \"Generate a monthly sales revenue report grouped by payment status and delivery status\" or \"Show low-stock spare parts across all warehouses\"...")}
                  className={`w-full rounded-xl border bg-[#F8F9FB] p-3.5 text-xs text-[#111111] outline-none transition-colors focus:bg-white ${
                    promptError ? "border-red-400 focus:border-red-500" : "border-[#CBD1DC] focus:border-[#111111]"
                  }`}
                />
                {promptError && (
                  <p data-testid="report-validation-error" className="mt-1 text-[11px] font-semibold text-red-600">
                    {promptError}
                  </p>
                )}
              </div>

              {/* Optional Filters Row */}
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs text-[#111111]"
                >
                  <option value="all">{tr("All Categories (Auto-Detect)")}</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value)}
                  className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs text-[#111111]"
                >
                  {DATE_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>

                {datePreset === "custom" ? (
                  <>
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
                    />
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
                    />
                  </>
                ) : (
                  <div className="sm:col-span-2 flex items-center justify-end">
                    <Button type="submit" size="sm" loading={generating} className="h-9 w-full sm:w-auto px-5">
                      <Sparkles className="me-1.5 h-3.5 w-3.5" />
                      {generating ? tr("Generating Report...") : tr("Generate AI Report")}
                    </Button>
                  </div>
                )}
              </div>

              {datePreset === "custom" && (
                <div className="flex justify-end">
                  <Button type="submit" size="sm" loading={generating} className="h-9 px-5">
                    <Sparkles className="me-1.5 h-3.5 w-3.5" />
                    {generating ? tr("Generating Report...") : tr("Generate AI Report")}
                  </Button>
                </div>
              )}
            </form>

            {/* Quick-Start Example Prompts */}
            <div className="mt-4 border-t border-[#F0F2F6] pt-3">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#666D7A]">
                {tr("Quick-Start Executive Reports")}</div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    disabled={generating}
                    onClick={() => handleGenerate(qp.prompt, qp.category)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E2E5EC] bg-[#F8F9FB] px-3 py-1 text-[11px] font-medium text-[#181A1F] transition-colors hover:border-[#E31824] hover:bg-white disabled:opacity-50"
                  >
                    <Play className="h-2.5 w-2.5 text-[#E31824]" />
                    {qp.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live 12-Step Generation Progress Tracker */}
          {generating && (
            <div
              data-testid="ai-report-progress-stepper"
              className="print:hidden rounded-2xl border border-[#E2E5EC] bg-white p-5 shadow-xs"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-[#111111]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E31824]" />
                  <span>{tr("Running 12-Step Schema-Guided Report Pipeline...")}</span>
                </div>
                <span className="font-mono text-xs font-bold text-[#E31824]">
                  {Math.round(((activeStepIdx + 1) / 12) * 100)}%
                </span>
              </div>
              <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-[#F0F2F6]">
                <div
                  className="h-full rounded-full bg-[#E31824] transition-all duration-300"
                  style={{ width: `${Math.round(((activeStepIdx + 1) / 12) * 100)}%` }}
                />
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {PIPELINE_STEPS.map((label, idx) => {
                  const done = idx < activeStepIdx;
                  const active = idx === activeStepIdx;
                  return (
                    <div
                      key={label}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                        active
                          ? "border-[#E31824] bg-red-50/70 font-bold text-[#111111]"
                          : done
                          ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                          : "border-[#F0F2F6] bg-[#FAFBFC] text-[#9198A6]"
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : active ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#E31824]" />
                      ) : (
                        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-current text-[9px]">
                          {idx + 1}
                        </span>
                      )}
                      <span className="truncate">{tr(label)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Out-of-Scope / Irrelevant Question Warning Card */}
          {!generating && activeReport && (!activeReport.is_relevant || activeReport.status === "out_of_scope") && (
            <div
              data-testid="ai-report-out-of-scope-warning"
              role="alert"
              className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-5 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-200 text-amber-900">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold text-amber-950">
                      {activeReport.out_of_scope_payload?.warning_title ||
                        tr("Warning: Question Outside ecomerceNext Reporting Scope")}
                    </h3>
                    <Badge variant="warning">{tr("Blocked • Zero DB Queries")}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-amber-900">
                    {activeReport.out_of_scope_payload?.message ||
                      tr("Please ask a business reporting question related to ecomerceNext data.")}
                  </p>
                  {activeReport.out_of_scope_payload?.suggested_prompts &&
                    activeReport.out_of_scope_payload.suggested_prompts.length > 0 && (
                      <div className="pt-2">
                        <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-amber-900">
                          {tr("Try One of These ecomerceNext Reports Instead:")}</div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {activeReport.out_of_scope_payload.suggested_prompts.map((sug, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleGenerate(sug)}
                              className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-start text-xs font-medium text-[#111111] transition-colors hover:border-[#E31824]"
                            >
                              {sug}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              </div>
            </div>
          )}

          {/* Completed Executive Report View */}
          {!generating && activeReport && activeReport.status === "completed" && (
            <AiReportDocumentView
              report={activeReport}
              onFollowUpResult={(refined) => {
                setActiveReport(refined);
                refetchHistory();
              }}
              onBookmarkToggled={() => refetchHistory()}
            />
          )}
        </div>

        {/* Right Sidebar: Recent Report History & Reused AI Links */}
        <aside className="print:hidden space-y-4 xl:col-span-3">
          <div className="rounded-2xl border border-[#E2E5EC] bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                <History className="h-4 w-4 text-[#E31824]" />
                <span>{tr("Recent Report History")}</span>
              </div>
              <Link href="/admin/ai/reports/history" className="text-[11px] font-semibold text-[#E31824] hover:underline">
                {tr("View All")}</Link>
            </div>

            {recentReports.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#666D7A]">
                {tr("Generated reports will automatically appear here.")}</p>
            ) : (
              <div className="space-y-2">
                {recentReports.map((item) => (
                  <button
                    key={item.uuid}
                    type="button"
                    onClick={() => handleOpenHistoryItem(item.uuid)}
                    className={`w-full rounded-xl border p-2.5 text-start transition-colors ${
                      activeReport?.uuid === item.uuid
                        ? "border-[#0E1015] bg-[#0E1015] text-white"
                        : "border-[#E2E5EC] bg-[#F8F9FB] text-[#111111] hover:border-[#111111] hover:bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="line-clamp-2 text-xs font-bold">
                        {item.title || item.original_prompt}
                      </span>
                      {item.is_saved && (
                        <Bookmark className="h-3.5 w-3.5 shrink-0 fill-current text-[#E31824]" />
                      )}
                    </div>
                    <div
                      className={`mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] ${
                        activeReport?.uuid === item.uuid ? "text-slate-300" : "text-[#666D7A]"
                      }`}
                    >
                      <span>{item.category || tr("General")}</span>
                      <span>•</span>
                      <span>{item.status === "out_of_scope" ? tr("Out of Scope") : tr("{row_count} rows", { row_count: item.row_count })}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" />
                        {new Date(item.created_at).toLocaleDateString(intlLocale())}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E2E5EC] bg-white p-4 shadow-xs">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#111111]">
              <Database className="h-4 w-4 text-[#E31824]" />
              <span>{tr("Centralized AI Controls")}</span>
            </div>
            <p className="mb-3 text-[11px] leading-relaxed text-[#666D7A]">
              {tr("Report generation shares your platform's unified AI providers, models, quotas, token logs, and SAR cost analytics.")}</p>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <Link href="/admin/ai/providers" className="rounded-lg border border-[#E2E5EC] px-2.5 py-1.5 font-semibold text-[#111111] hover:border-[#E31824]">
                {tr("Providers")}</Link>
              <Link href="/admin/ai/models" className="rounded-lg border border-[#E2E5EC] px-2.5 py-1.5 font-semibold text-[#111111] hover:border-[#E31824]">
                {tr("Models")}</Link>
              <Link href="/admin/ai/features" className="rounded-lg border border-[#E2E5EC] px-2.5 py-1.5 font-semibold text-[#111111] hover:border-[#E31824]">
                {tr("Feature Limits")}</Link>
              <Link href="/admin/ai/usage" className="rounded-lg border border-[#E2E5EC] px-2.5 py-1.5 font-semibold text-[#111111] hover:border-[#E31824]">
                {tr("Usage Analytics")}</Link>
              <Link href="/admin/ai/logs" className="rounded-lg border border-[#E2E5EC] px-2.5 py-1.5 font-semibold text-[#111111] hover:border-[#E31824]">
                {tr("API Logs")}</Link>
              <Link href="/admin/ai/costs" className="rounded-lg border border-[#E2E5EC] px-2.5 py-1.5 font-semibold text-[#111111] hover:border-[#E31824]">
                {tr("Cost Control")}</Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
