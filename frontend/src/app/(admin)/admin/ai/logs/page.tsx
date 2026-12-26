"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, EmptyState, ErrorState, Input, PaginationBar, Select } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse, PaginationMeta } from "@/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface LogEntry {
  id: number;
  request_uuid: string;
  feature_key: string;
  provider_slug: string;
  model_identifier: string;
  routing_strategy: string | null;
  attempt_number: number;
  was_fallback: boolean;
  status: string;
  http_status: number | null;
  error_category: string | null;
  error_message: string | null;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  estimated_cost_sar: number;
  duration_ms: number;
  created_at: string;
  user?: { id: number; name: string; email: string } | null;
}

export default function AdminAiLogsPage() {
  const { isArabic } = useApp();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [fallbackOnly, setFallbackOnly] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-logs", page, status, q, fallbackOnly],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), per_page: "25" });
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      if (fallbackOnly) params.set("fallback_only", "1");
      const res = await apiClient.get<ApiResponse<LogEntry[]>>(`/admin/ai/logs?${params.toString()}`);
      return { items: res.data.data, meta: res.data.meta as PaginationMeta };
    },
  });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("AI API Request Logs")}
        subtitle={
          tr("Audited log of every AI gateway attempt with actual provider/model, fallback hops, tokens, cost, and redacted errors.")
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="me-1.5 h-3.5 w-3.5" />
            {tr("Refresh")}</Button>
        }
      />

      <AiAdminNavBar />

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#E2E5EC] bg-white p-4">
        <div className="w-64">
          <Input
            label={tr("Search model / provider / error")}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={tr("gemini, openai, rate_limit...")}
          />
        </div>
        <div className="w-44">
          <Select
            label={tr("Status")}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{tr("All Statuses")}</option>
            <option value="success">{tr("Success")}</option>
            <option value="failed">{tr("Failed")}</option>
            <option value="timeout">{tr("Timeout")}</option>
            <option value="blocked_quota">{tr("Blocked Quota")}</option>
          </Select>
        </div>
        <label className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#3F444E]">
          <input
            type="checkbox"
            checked={fallbackOnly}
            onChange={(e) => {
              setFallbackOnly(e.target.checked);
              setPage(1);
            }}
          />
          {tr("Fallbacks Only")}</label>
      </div>

      {isLoading ? (
        <TableSkeleton rows={10} cols={7} />
      ) : isError || !data ? (
        <ErrorState title={tr("Failed to load API logs")} onRetry={() => refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState title={tr("No AI API logs yet")} description={tr("Logs will appear here once AI requests are made.")} />
      ) : (
        <div className="rounded-2xl border border-[#E2E5EC] bg-white p-4">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EC] text-[#666D7A]">
                  <th className="py-2.5 text-start">{tr("Time")}</th>
                  <th className="py-2.5 text-start">{tr("Feature")}</th>
                  <th className="py-2.5 text-start">{tr("Provider / Model")}</th>
                  <th className="py-2.5 text-start">{tr("Status")}</th>
                  <th className="py-2.5 text-end">{tr("Tokens (In/Out)")}</th>
                  <th className="py-2.5 text-end">{tr("Est. SAR")}</th>
                  <th className="py-2.5 text-end">{tr("Latency")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F6]">
                {data.items.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 text-[11px] text-[#666D7A] whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString(intlLocale())}
                      {log.user ? <div className="text-[#111111]">{log.user.name}</div> : null}
                    </td>
                    <td className="py-2.5 font-mono text-[11px]">{log.feature_key}</td>
                    <td className="py-2.5">
                      <div className="font-mono font-semibold text-[#111111]">{log.model_identifier}</div>
                      <div className="flex items-center gap-1 text-[10px] text-[#666D7A]">
                        <span>{log.provider_slug}</span>
                        {log.was_fallback && <Badge variant="warning">{tr("Fallback #")}{log.attempt_number}</Badge>}
                      </div>
                    </td>
                    <td className="py-2.5">
                      <Badge variant={log.status === "success" ? "success" : "danger"}>{log.status}</Badge>
                      {log.error_category && (
                        <div className="mt-0.5 text-[10px] text-red-700">
                          {log.error_category}: {log.error_message?.slice(0, 120)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 text-end font-mono">
                      {log.input_tokens} / {log.output_tokens}
                    </td>
                    <td className="py-2.5 text-end font-semibold">SAR {Number(log.estimated_cost_sar).toFixed(4)}</td>
                    <td className="py-2.5 text-end font-mono">{log.duration_ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.meta && (
            <div className="mt-4">
              <PaginationBar meta={data.meta} onPageChange={setPage} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
