"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileBarChart2, History, Play, Plus, Trash2 } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState, Input, Textarea } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError } from "@/lib/alert";
import type { ApiResponse } from "@/types";
import type { AiGeneratedReportRecord, AiReportTemplateRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";

export default function AdminAiReportTemplatesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Sales");
  const [prompt, setPrompt] = useState("");
  const [runningId, setRunningId] = useState<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-report-templates"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{ templates: AiReportTemplateRecord[]; categories: string[] }>
        >("/admin/ai/reports/templates")
      ).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      apiClient.post("/admin/ai/reports/templates", {
        name: name.trim(),
        description: description.trim() || null,
        category,
        prompt: prompt.trim(),
        is_public: true,
      }),
    onSuccess: () => {
      notifySuccess(tr("Report template created"));
      setName("");
      setDescription("");
      setPrompt("");
      setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ["admin-ai-report-templates"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Could not create template"))),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/ai/reports/templates/${id}`),
    onSuccess: () => {
      notifySuccess(tr("Template deleted"));
      queryClient.invalidateQueries({ queryKey: ["admin-ai-report-templates"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Delete failed"))),
  });

  const handleRunTemplate = async (id: number) => {
    setRunningId(id);
    try {
      const res = await apiClient.post<ApiResponse<{ report: AiGeneratedReportRecord }>>(
        `/admin/ai/reports/templates/${id}/run`,
        {}
      );
      const report = res.data.data?.report;
      if (report?.uuid) {
        notifySuccess(tr("Template report generated"));
        router.push(`/admin/ai/reports/${report.uuid}`);
      }
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Failed to run template")));
    } finally {
      setRunningId(null);
    }
  };

  const templates = data?.templates || [];
  const categories = data?.categories || ["Sales", "Catalog", "Inventory", "POS", "Sellers", "B2B & RFQ", "Finance", "AI Operations"];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Saved AI Report Templates")}
        subtitle={tr("Reusable one-click ecomerceNext report prompts for recurring weekly and monthly executive reviews.")}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={() => setShowCreate((v) => !v)}>
              <Plus className="me-1.5 h-3.5 w-3.5" /> {tr("New Template")}</Button>
            <Link href="/admin/ai/reports">
              <Button size="sm" variant="outline">
                <FileBarChart2 className="me-1.5 h-3.5 w-3.5" /> {tr("Generator")}</Button>
            </Link>
            <Link href="/admin/ai/reports/history">
              <Button size="sm" variant="outline">
                <History className="me-1.5 h-3.5 w-3.5" /> {tr("History")}</Button>
            </Link>
          </div>
        }
      />

      <AiAdminNavBar />

      {showCreate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4 rounded-2xl border border-[#E2E5EC] bg-white p-5 shadow-xs"
        >
          <h3 className="text-sm font-bold text-[#111111]">{tr("Create Reusable Report Template")}</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              label={tr("Template Name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr("e.g. Weekly Sales & Payment Breakdown")}
              required
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#181A1F]">{tr("Category")}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#CBD1DC] bg-white px-3 text-xs"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Input
            label={tr("Description (optional)")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={tr("Brief note for admins explaining when to run this report")}
          />
          <Textarea
            label={tr("Report Prompt")}
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={tr("Natural-language report prompt...")}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setShowCreate(false)}>
              {tr("Cancel")}</Button>
            <Button type="submit" size="sm" loading={createMutation.isPending}>
              {tr("Save Template")}</Button>
          </div>
        </form>
      )}

      {isLoading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : isError ? (
        <ErrorState title={tr("Failed to load templates")} onRetry={() => refetch()} />
      ) : templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD1DC] bg-white p-10 text-center text-xs text-[#666D7A]">
          No saved templates yet. Create one above or click &ldquo;Save Template&rdquo; on any generated report.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E5EC] bg-white p-4 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="default">{tpl.category}</Badge>
                  <span className="text-[11px] font-semibold text-[#666D7A]">
                    {tr("Used")}{" "}{tpl.usage_count}×
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-[#111111]">{tpl.name}</h3>
                {tpl.description && (
                  <p className="mt-1 text-xs text-[#666D7A]">{tpl.description}</p>
                )}
                <div className="mt-3 rounded-xl bg-[#F8F9FB] p-2.5 text-[11px] text-[#3F444E]">
                  {tpl.prompt}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0F2F6] pt-3">
                <Button
                  size="sm"
                  variant="primary"
                  loading={runningId === tpl.id}
                  onClick={() => handleRunTemplate(tpl.id)}
                >
                  <Play className="me-1 h-3.5 w-3.5" /> {tr("Run Report")}</Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => deleteMutation.mutate(tpl.id)}
                  title={tr("Delete template")}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
