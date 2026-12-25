"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  DollarSign,
  Power,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import {
  AdminChartCard,
  AdminPageHeader,
  AdminSegmentedFilter,
  AdminStatusPill,
  AdminTableCard,
  StatStrip,
  useAdminThemeColors,
} from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

interface DashboardPayload {
  master_enabled: boolean;
  kpis: {
    today_requests: number;
    today_tokens: number;
    today_cost_usd: number;
    today_cost_sar: number;
    month_requests: number;
    month_failed: number;
    month_fallbacks: number;
    month_tokens: number;
    month_cost_usd: number;
    month_cost_sar: number;
    avg_latency_ms: number;
    active_providers_count: number;
    total_providers_count: number;
    active_models_count: number;
    enabled_features_count: number;
    total_conversations: number;
    safety_events_30d: number;
    monthly_budget_usd: number;
    budget_utilization_pct: number;
    budget_warning_triggered: boolean;
  };
  providers_health: Array<{
    id: number;
    slug: string;
    driver: string;
    display_name: string;
    is_active: boolean;
    is_default: boolean;
    priority: number;
    has_api_key: boolean;
    connection_status: string;
    last_tested_at: string | null;
    last_test_latency_ms: number | null;
    models_count: number;
  }>;
  daily_trend: Array<{
    date: string;
    requests: number;
    failed: number;
    tokens: number;
    cost_usd: number;
    cost_sar: number;
  }>;
  by_feature: Array<{
    feature_key: string;
    requests: number;
    failed: number;
    tokens: number;
    cost_sar: number;
  }>;
}

export default function AdminAiDashboardPage() {
  const { isArabic, refreshBootstrap } = useApp();
  const queryClient = useQueryClient();
  const themeColors = useAdminThemeColors();
  const [days, setDays] = useState(30);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-dashboard", days],
    queryFn: async () => (await apiClient.get<ApiResponse<DashboardPayload>>(`/admin/ai/dashboard?days=${days}`)).data.data,
  });

  const masterToggle = useMutation({
    mutationFn: async (enabled: boolean) =>
      (await apiClient.patch<ApiResponse<{ master_enabled: boolean }>>("/admin/ai/master-toggle", { enabled })).data,
    onSuccess: async (res) => {
      notify.success(res.message);
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-dashboard"] });
      await refreshBootstrap();
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to toggle AI system")),
  });

  const k = data?.kpis;
  const enabled = Boolean(data?.master_enabled);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={isArabic ? "إدارة الذكاء الاصطناعي — لوحة التحكم" : "AI Management — Dashboard"}
        subtitle={
          isArabic
            ? "التحكم المركزي في مزودي الذكاء الاصطناعي، النماذج، التوجيه التلقائي، السلامة، والتكاليف."
            : "Centralized control for multi-provider AI routing, models, safety guardrails, usage, and SAR/USD costs."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminSegmentedFilter
              value={String(days)}
              onChange={(val) => setDays(Number(val))}
              options={[
                { id: "7", label: "7d" },
                { id: "30", label: "30d" },
                { id: "90", label: "90d" },
              ]}
            />
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RefreshCw className="me-1.5 h-3.5 w-3.5" />
              {isArabic ? "تحديث" : "Refresh"}
            </Button>
            <Button
              variant={enabled ? "danger" : "primary"}
              size="sm"
              loading={masterToggle.isPending}
              onClick={() => masterToggle.mutate(!enabled)}
            >
              <Power className="me-1.5 h-3.5 w-3.5" />
              {enabled
                ? isArabic
                  ? "تعطيل النظام بالكامل"
                  : "Disable AI System"
                : isArabic
                ? "تفعيل نظام الذكاء"
                : "Enable AI System"}
            </Button>
          </div>
        }
      />

      <AiAdminNavBar />

      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : isError || !data || !k ? (
        <ErrorState
          title={isArabic ? "تعذر تحميل لوحة الذكاء الاصطناعي" : "Unable to load AI Dashboard"}
          onRetry={() => refetch()}
        />
      ) : (
        <>
          {/* Master Status Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
              enabled ? "border-emerald-200 bg-emerald-50/70" : "border-amber-200 bg-amber-50/80"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  enabled ? "bg-emerald-600 text-white" : "bg-amber-600 text-white"
                }`}
              >
                <Bot className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#111111]">
                    {isArabic ? "المفتاح الرئيسي لنظام الذكاء الاصطناعي" : "Global AI Master Switch"}
                  </h2>
                  <Badge variant={enabled ? "success" : "warning"}>
                    {enabled ? (isArabic ? "مفعّل" : "ACTIVE") : isArabic ? "معطّل" : "DISABLED"}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-[#3F444E]">
                  {enabled
                    ? isArabic
                      ? "المساعد الذكي وميزات الذكاء الاصطناعي متاحة وفقاً لإعدادات كل ميزة."
                      : "Public AI Assistant and enabled sub-features are active across ecomerceNext."
                    : isArabic
                    ? "تم إيقاف كافة الميزات العامة للذكاء الاصطناعي. البحث والمقارنة والطلبات تعمل بشكل طبيعي."
                    : "All public AI functionality is suspended. Standard search, comparison, checkout, and garages remain fully operational."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link href="/ai-assistant" target="_blank">
                <Button variant="outline" size="sm">
                  <Sparkles className="me-1.5 h-3.5 w-3.5" />
                  {isArabic ? "فتح مساعد العملاء" : "Open Customer Assistant"}
                </Button>
              </Link>
            </div>
          </div>

          {k.budget_warning_triggered && (
            <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>
                {isArabic
                  ? `تنبيه الميزانية: تم استهلاك ${k.budget_utilization_pct}% من الميزانية الشهرية ($${k.month_cost_usd} / $${k.monthly_budget_usd}).`
                  : `Budget Warning: Monthly AI spend reached ${k.budget_utilization_pct}% ($${k.month_cost_usd.toFixed(4)} / $${k.monthly_budget_usd}).`}
              </span>
            </div>
          )}

          <StatStrip
            items={[
              {
                label: isArabic ? "طلبات اليوم" : "Today's Requests",
                value: k.today_requests.toLocaleString(),
                hint: `${k.today_tokens.toLocaleString()} tokens`,
              },
              {
                label: isArabic ? "طلبات الشهر" : "Monthly Requests",
                value: k.month_requests.toLocaleString(),
                hint: `${k.month_failed} failed • ${k.month_fallbacks} fallback`,
              },
              {
                label: isArabic ? "التكلفة الشهرية التقديرية" : "Est. Monthly Cost",
                value: `SAR ${k.month_cost_sar.toFixed(2)}`,
                hint: `$${k.month_cost_usd.toFixed(4)} USD (${k.budget_utilization_pct}%)`,
              },
              {
                label: isArabic ? "المزودون والنماذج" : "Active Providers & Models",
                value: `${k.active_providers_count} / ${k.total_providers_count}`,
                hint: `${k.active_models_count} models • ${k.enabled_features_count} features`,
              },
              {
                label: isArabic ? "متوسط الاستجابة" : "Avg Latency",
                value: `${k.avg_latency_ms} ms`,
                hint: `${k.total_conversations} conversations`,
              },
              {
                label: isArabic ? "تنبيهات السلامة (30 يوم)" : "Safety Alerts (30d)",
                value: k.safety_events_30d.toLocaleString(),
                hint: isArabic ? "حماية فورية مستقلة" : "Model-independent guard",
              },
            ]}
          />

          {/* Charts */}
          <div className="grid gap-5 lg:grid-cols-2">
            <AdminChartCard
              title={isArabic ? "اتجاه الطلبات اليومية" : "Daily AI Requests & Failures"}
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.daily_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke={themeColors.line} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: themeColors.muted }} />
                    <YAxis tick={{ fontSize: 11, fill: themeColors.muted }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="requests"
                      stroke={themeColors.accent}
                      fill={themeColors.accent}
                      fillOpacity={0.22}
                      strokeWidth={2}
                      name="Requests"
                    />
                    <Area
                      type="monotone"
                      dataKey="failed"
                      stroke="#DC2626"
                      fill="#DC2626"
                      fillOpacity={0.15}
                      name="Failed"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </AdminChartCard>

            <AdminChartCard
              title={isArabic ? "الاستخدام حسب الميزة" : "Requests by AI Feature"}
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.by_feature}>
                    <CartesianGrid strokeDasharray="3 3" stroke={themeColors.line} />
                    <XAxis dataKey="feature_key" tick={{ fontSize: 10, fill: themeColors.muted }} />
                    <YAxis tick={{ fontSize: 11, fill: themeColors.muted }} />
                    <Tooltip />
                    <Bar dataKey="requests" fill={themeColors.accent} radius={[6, 6, 0, 0]} name="Requests" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AdminChartCard>
          </div>

          {/* Provider Health Table */}
          <AdminTableCard
            toolbar={
              <>
                <h3 className="text-sm font-bold text-[var(--admin-ink)]">
                  {isArabic ? "حالة اتصال مزودي الذكاء الاصطناعي" : "Configured AI Providers Health"}
                </h3>
                <Link href="/admin/ai/providers">
                  <Button variant="outline" size="sm">
                    {isArabic ? "إدارة المزودين" : "Manage Providers"}
                  </Button>
                </Link>
              </>
            }
          >
            <div className="overflow-x-auto px-5 pb-4">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="text-[var(--admin-muted)]">
                    <th className="py-2.5 text-start font-semibold">{isArabic ? "المزود" : "Provider"}</th>
                    <th className="py-2.5 text-start font-semibold">{isArabic ? "النوع" : "Driver"}</th>
                    <th className="py-2.5 text-start font-semibold">{isArabic ? "المفتاح" : "API Key"}</th>
                    <th className="py-2.5 text-start font-semibold">{isArabic ? "الحالة" : "Status"}</th>
                    <th className="py-2.5 text-start font-semibold">{isArabic ? "الاتصال" : "Connection"}</th>
                    <th className="py-2.5 text-start font-semibold">{isArabic ? "الأولوية" : "Priority"}</th>
                    <th className="py-2.5 text-start font-semibold">{isArabic ? "النماذج" : "Models"}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.providers_health.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 font-semibold text-[var(--admin-ink)]">
                        {p.display_name}{" "}
                        {p.is_default && <AdminStatusPill tone="info">Default</AdminStatusPill>}
                      </td>
                      <td className="py-3 font-mono text-[11px] text-[var(--admin-muted)]">{p.driver}</td>
                      <td className="py-3">
                        <AdminStatusPill tone={p.has_api_key ? "success" : "warning"}>
                          {p.has_api_key ? "Encrypted Key Set" : "Missing Key"}
                        </AdminStatusPill>
                      </td>
                      <td className="py-3">
                        <AdminStatusPill tone={p.is_active ? "success" : "neutral"}>
                          {p.is_active ? "Active" : "Inactive"}
                        </AdminStatusPill>
                      </td>
                      <td className="py-3">
                        <span className="inline-flex items-center gap-1">
                          {p.connection_status === "connected" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ) : p.connection_status === "failed" ? (
                            <XCircle className="h-3.5 w-3.5 text-red-600" />
                          ) : (
                            <Activity className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
                          )}
                          <span className="capitalize">{p.connection_status}</span>
                          {p.last_test_latency_ms ? (
                            <span className="text-[var(--admin-muted)]">({p.last_test_latency_ms}ms)</span>
                          ) : null}
                        </span>
                      </td>
                      <td className="py-3 font-mono">{p.priority}</td>
                      <td className="py-3 font-semibold">{p.models_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminTableCard>
        </>
      )}
    </div>
  );
}
