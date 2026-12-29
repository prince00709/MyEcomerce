"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  Clock,
  Download,
  Eye,
  FileBarChart2,
  FileSpreadsheet,
  LayoutTemplate,
  Search,
  Trash2,
} from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError } from "@/lib/alert";
import type { ApiResponse } from "@/types";
import type { AiGeneratedReportRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

export default function AdminAiReportHistoryPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-reports-history", search, category, status, savedOnly, page],
    queryFn: async () => {
      const qs = new URLSearchParams({
        per_page: "15",
        page: String(page),
      });
      if (search.trim()) qs.set("q", search.trim());
      if (category !== "all") qs.set("category", category);
      if (status !== "all") qs.set("status", status);
      if (savedOnly) qs.set("saved_only", "1");

      const res = await apiClient.get<
        ApiResponse<AiGeneratedReportRecord[]> & {
          meta?: {
            current_page: number;
            last_page: number;
            total: number;
            categories?: string[];
          };
        }
      >(`/admin/ai/reports?${qs.toString()}`);

      return {
        items: res.data.data || [],
        meta: res.data.meta || { current_page: 1, last_page: 1, total: 0, categories: [] },
      };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (uuid: string) => apiClient.delete(`/admin/ai/reports/${uuid}`),
    onSuccess: () => {
      notifySuccess(tr("Report removed from history"));
      queryClient.invalidateQueries({ queryKey: ["admin-ai-reports-history"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Delete failed"))),
  });

  const bookmarkMutation = useMutation({
    mutationFn: async (uuid: string) => apiClient.patch(`/admin/ai/reports/${uuid}/bookmark`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-ai-reports-history"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Bookmark failed"))),
  });

  const downloadBlob = async (uuid: string, type: "pdf" | "excel") => {
    try {
      const urlPath =
        type === "pdf"
          ? `/admin/ai/reports/${uuid}/export/pdf?disposition=attachment`
          : `/admin/ai/reports/${uuid}/export/excel`;
      const res = await apiClient.get(urlPath, { responseType: "blob" });
      const blob = new Blob([res.data], {
        type:
          type === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `ecomercenext-report-${uuid.slice(0, 8)}.${type === "pdf" ? "pdf" : "xlsx"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Failed to export {type}", { type: type.toUpperCase() })));
    }
  };

  const items = data?.items || [];
  const meta = data?.meta;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("AI Report History Archive")}
        subtitle={tr("Browse, view, print, download PDF/Excel, bookmark, or refine any previously generated ecomerceNext AI report.")}
        actions={
          <div className="flex gap-2">
            <Link href="/admin/ai/reports">
              <Button size="sm" variant="primary">
                <FileBarChart2 className="me-1.5 h-3.5 w-3.5" /> {tr("New Report")}</Button>
            </Link>
            <Link href="/admin/ai/reports/templates">
              <Button size="sm" variant="outline">
                <LayoutTemplate className="me-1.5 h-3.5 w-3.5" /> {tr("Saved Templates")}</Button>
            </Link>
          </div>
        }
      />

      <AiAdminNavBar />

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#E2E5EC] bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9198A6]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Search report title, prompt, or UUID...")}
            className="h-9 w-full rounded-lg border border-[#CBD1DC] bg-[#F8F9FB] pe-3 ps-8 text-xs text-[#111111] outline-none focus:border-[#111111] focus:bg-white"
          />
        </div>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
        >
          <option value="all">{tr("All Categories")}</option>
          {(meta?.categories || []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
        >
          <option value="all">{tr("All Statuses")}</option>
          <option value="completed">{tr("Completed")}</option>
          <option value="out_of_scope">{tr("Out of Scope")}</option>
          <option value="failed">{tr("Failed")}</option>
        </select>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E5EC] bg-[#F8F9FB] px-3 py-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={savedOnly}
            onChange={(e) => {
              setSavedOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#E31824]"
          />
          <span>{tr("Bookmarked Only")}</span>
        </label>
      </div>

      {/* History Table */}
      {isLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : isError ? (
        <ErrorState title={tr("Failed to load report history")} onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD1DC] bg-white p-10 text-center text-xs text-[#666D7A]">
          {tr("No AI reports found matching your filters.")}</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EC] bg-[#F8F9FB] text-[#666D7A]">
                  <th className="px-4 py-3 text-start">{tr("Report & Prompt")}</th>
                  <th className="px-3 py-3 text-start">{tr("Category / Period")}</th>
                  <th className="px-3 py-3 text-start">{tr("Status / Mode")}</th>
                  <th className="px-3 py-3 text-start">{tr("Rows / Speed")}</th>
                  <th className="px-3 py-3 text-start">{tr("Generated")}</th>
                  <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F6]">
                {items.map((rep) => (
                  <tr key={rep.uuid} className="hover:bg-[#FAFBFC]">
                    <td className="max-w-sm px-4 py-3">
                      <Link
                        href={`/admin/ai/reports/${rep.uuid}`}
                        className="font-bold text-[#111111] hover:text-[#E31824]"
                      >
                        {rep.title || tr("Untitled Report")}
                      </Link>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-[#666D7A]">
                        {rep.original_prompt}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant="default">{rep.category || tr("General")}</Badge>
                      <div className="mt-1 text-[11px] text-[#666D7A]">{rep.date_range_label || tr("All Time")}</div>
                    </td>
                    <td className="px-3 py-3">
                      <Badge
                        variant={
                          rep.status === "completed"
                            ? "success"
                            : rep.status === "out_of_scope"
                            ? "warning"
                            : "danger"
                        }
                      >
                        {rep.status.replace("_", " ")}
                      </Badge>
                      <div className="mt-1 font-mono text-[10px] text-[#666D7A]">
                        {rep.provider_slug || "—"}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-[11px]">
                      <div className="font-bold text-[#111111]">{rep.row_count.toLocaleString(intlLocale())} rows</div>
                      <div className="inline-flex items-center gap-1 text-[#666D7A]">
                        <Clock className="h-3 w-3" /> {rep.execution_duration_ms}ms
                      </div>
                    </td>
                    <td className="px-3 py-3 text-[11px] text-[#666D7A]">
                      {new Date(rep.created_at).toLocaleString(intlLocale())}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link href={`/admin/ai/reports/${rep.uuid}`}>
                          <Button size="sm" variant="outline" title={tr("Open professional report view")}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        {rep.status === "completed" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              title={tr("Download PDF")}
                              onClick={() => downloadBlob(rep.uuid, "pdf")}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              title={tr("Download Excel")}
                              onClick={() => downloadBlob(rep.uuid, "excel")}
                            >
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          title={tr("Toggle Bookmark")}
                          onClick={() => bookmarkMutation.mutate(rep.uuid)}
                        >
                          {rep.is_saved ? (
                            <BookmarkCheck className="h-3.5 w-3.5 text-[#E31824]" />
                          ) : (
                            <Bookmark className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          title={tr("Delete Report")}
                          onClick={() => deleteMutation.mutate(rep.uuid)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.last_page > 1 && (
            <div className="flex items-center justify-between border-t border-[#E2E5EC] px-4 py-3 text-xs">
              <span className="text-[#666D7A]">
                {tr("Page")}{" "}{meta.current_page} of {meta.last_page} ({meta.total} {tr("total reports)")}</span>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {tr("Previous")}</Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= meta.last_page}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {tr("Next")}</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
