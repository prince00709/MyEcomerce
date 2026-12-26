"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Clock } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AiReportDocumentView } from "@/components/admin/ai/AiReportDocumentView";
import { Badge, Button, ErrorState } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient } from "@/lib/api-client";
import type { ApiResponse } from "@/types";
import type { AiGeneratedReportRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";

export default function AdminAiReportDetailPage() {
  const params = useParams();
  const router = useRouter();
  const uuid = String(params?.uuid || "");
  const [showSteps, setShowSteps] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-report-detail", uuid],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ report: AiGeneratedReportRecord }>>(`/admin/ai/reports/${uuid}`))
        .data.data.report,
    enabled: Boolean(uuid),
  });

  return (
    <div className="space-y-5">
      <div className="print:hidden space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link href="/admin/ai/reports/history">
              <Button size="sm" variant="outline">
                <ArrowLeft className="me-1.5 h-3.5 w-3.5" /> {tr("Back to History")}</Button>
            </Link>
            <Link href="/admin/ai/reports">
              <Button size="sm" variant="outline">{tr("New AI Report")}</Button>
            </Link>
          </div>
          {data?.parent_report && (
            <Link
              href={`/admin/ai/reports/${data.parent_report.uuid}`}
              className="text-xs font-semibold text-[#E31824] hover:underline"
            >
              {tr("Refined from:")}{" "}{data.parent_report.title}
            </Link>
          )}
        </div>
        <AiAdminNavBar />
      </div>

      {isLoading ? (
        <TableSkeleton rows={8} cols={4} />
      ) : isError || !data ? (
        <ErrorState title={tr("Failed to load AI report snapshot")} onRetry={() => refetch()} />
      ) : !data.is_relevant || data.status === "out_of_scope" ? (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700" />
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                {data.out_of_scope_payload?.warning_title || tr("Out-of-Scope Prompt")}
              </h2>
              <p className="mt-1 text-xs text-amber-900">{data.out_of_scope_payload?.message}</p>
              <p className="mt-2 text-xs text-[#3F444E]">
                <strong>{tr("Prompt:")}</strong> {data.original_prompt}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          <AiReportDocumentView
            report={data}
            standalone
            onFollowUpResult={(refined) => router.push(`/admin/ai/reports/${refined.uuid}`)}
          />

          {/* Collapsible 12-Step Execution Audit Trail (Hidden in Print) */}
          {data.steps && data.steps.length > 0 && (
            <div className="print:hidden rounded-2xl border border-[#E2E5EC] bg-white p-4">
              <button
                type="button"
                onClick={() => setShowSteps((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-bold text-[#111111]"
              >
                <span>{tr("12-Step Pipeline Audit Trail (")}{data.steps.length} {tr("steps)")}</span>
                {showSteps ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showSteps && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {data.steps.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-[#E2E5EC] bg-[#F8F9FB] p-2.5 text-[11px]"
                    >
                      <div className="flex items-start gap-2">
                        <CheckCircle2
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            step.status === "completed"
                              ? "text-emerald-600"
                              : step.status === "failed"
                              ? "text-red-600"
                              : "text-slate-400"
                          }`}
                        />
                        <div>
                          <div className="font-bold text-[#111111]">
                            {step.step_index}. {step.step_name}
                          </div>
                          {step.message && <div className="text-[#666D7A]">{step.message}</div>}
                        </div>
                      </div>
                      <Badge variant="default">
                        <Clock className="me-0.5 inline h-2.5 w-2.5" />
                        {step.duration_ms}ms
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
