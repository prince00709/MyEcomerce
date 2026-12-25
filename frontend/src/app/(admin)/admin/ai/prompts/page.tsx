"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Lock, Play, RotateCcw, Save } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState, Input, Select, Textarea } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AiPromptTemplateRecord } from "@/types/ai";

export default function AdminAiPromptsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editor, setEditor] = useState({
    system_prompt: "",
    assistant_instructions: "",
    automotive_instructions: "",
    language_instructions: "",
    response_style: "",
    recommendation_instructions: "",
    compatibility_instructions: "",
    garage_instructions: "",
    change_notes: "",
  });
  const [testInput, setTestInput] = useState("My 2021 Toyota Camry brakes are squeaking in Riyadh");
  const [testLang, setTestLang] = useState("en");
  const [testOutput, setTestOutput] = useState<{
    reply: string;
    provider_slug: string;
    model_identifier: string;
    duration_ms: number;
  } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-prompts"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{ templates: AiPromptTemplateRecord[]; immutable_safety_directive: string }>
        >("/admin/ai/prompts")
      ).data.data,
  });

  const templates = Array.isArray(data?.templates) ? data.templates : [];
  const activeTemplate =
    templates.find((t) => t.id === selectedId) || templates[0] || null;

  useEffect(() => {
    if (!activeTemplate) return;
    setSelectedId(activeTemplate.id);
    const v = activeTemplate.active_version || activeTemplate.versions?.[0];
    if (v) {
      setEditor({
        system_prompt: v.system_prompt || "",
        assistant_instructions: v.assistant_instructions || "",
        automotive_instructions: v.automotive_instructions || "",
        language_instructions: v.language_instructions || "",
        response_style: v.response_style || "",
        recommendation_instructions: v.recommendation_instructions || "",
        compatibility_instructions: v.compatibility_instructions || "",
        garage_instructions: v.garage_instructions || "",
        change_notes: "",
      });
    }
  }, [activeTemplate?.id]);

  const saveDraftMutation = useMutation({
    mutationFn: async (publishImmediately: boolean) =>
      (
        await apiClient.post(`/admin/ai/prompts/${activeTemplate?.id}/versions`, {
          ...editor,
          publish_immediately: publishImmediately,
        })
      ).data,
    onSuccess: async (res) => {
      notify.success(res.message || "Prompt saved");
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-prompts"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to save prompt")),
  });

  const publishMutation = useMutation({
    mutationFn: async ({ templateId, versionId }: { templateId: number; versionId: number }) =>
      (await apiClient.post(`/admin/ai/prompts/${templateId}/versions/${versionId}/publish`)).data,
    onSuccess: async (res) => {
      notify.success(res.message);
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-prompts"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Publish failed")),
  });

  const rollbackMutation = useMutation({
    mutationFn: async ({ templateId, versionId }: { templateId: number; versionId: number }) =>
      (await apiClient.post(`/admin/ai/prompts/${templateId}/versions/${versionId}/rollback`)).data,
    onSuccess: async (res) => {
      notify.success(res.message);
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-prompts"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Rollback failed")),
  });

  const testMutation = useMutation({
    mutationFn: async (versionId: number) =>
      (
        await apiClient.post(`/admin/ai/prompts/${activeTemplate?.id}/versions/${versionId}/test`, {
          sample_message: testInput,
          language: testLang,
        })
      ).data,
    onSuccess: (res) => {
      setTestOutput(res.data);
      notify.success("Prompt test executed");
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Prompt test failed")),
  });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={isArabic ? "إدارة التوجيهات (Prompt Management)" : "AI Prompt Management"}
        subtitle={
          isArabic
            ? "تحرير توجيهات النظام مع دعم الإصدارات والمسودات والنشر والتراجع والاختبار قبل النشر."
            : "Versioned system prompts, drafts, publishing, rollback, and live pre-publish sandbox testing."
        }
      />

      <AiAdminNavBar />

      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : isError || !data ? (
        <ErrorState title="Failed to load prompt templates" onRetry={() => refetch()} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Template Selector + Version History */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-[#E2E5EC] bg-white p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#666D7A]">Prompt Templates</h3>
              <div className="space-y-2">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedId(tpl.id)}
                    className={`w-full rounded-xl border p-3 text-start transition-colors ${
                      activeTemplate?.id === tpl.id
                        ? "border-[#111111] bg-[#111111] text-white"
                        : "border-[#E2E5EC] bg-white text-[#111111] hover:bg-[#F5F6F8]"
                    }`}
                  >
                    <div className="text-xs font-bold">{tpl.name}</div>
                    <div className={`mt-0.5 text-[11px] ${activeTemplate?.id === tpl.id ? "text-slate-300" : "text-[#666D7A]"}`}>
                      {tpl.feature_key} • {(tpl.versions || []).length} version(s)
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {activeTemplate && (
              <div className="rounded-2xl border border-[#E2E5EC] bg-white p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#666D7A]">Version History</h3>
                <div className="space-y-2">
                  {(activeTemplate.versions || []).map((ver) => (
                    <div key={ver.id} className="rounded-xl border border-[#E2E5EC] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">v{ver.version_number}</span>
                        <Badge
                          variant={
                            ver.status === "published" ? "success" : ver.status === "draft" ? "warning" : "default"
                          }
                        >
                          {ver.status}
                        </Badge>
                      </div>
                      {ver.change_notes && <p className="mt-1 text-[11px] text-[#666D7A]">{ver.change_notes}</p>}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {ver.status === "draft" && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => publishMutation.mutate({ templateId: activeTemplate.id, versionId: ver.id })}
                          >
                            <CheckCircle2 className="me-1 h-3 w-3" /> Publish
                          </Button>
                        )}
                        {ver.status === "archived" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => rollbackMutation.mutate({ templateId: activeTemplate.id, versionId: ver.id })}
                          >
                            <RotateCcw className="me-1 h-3 w-3" /> Rollback
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setEditor({
                              system_prompt: ver.system_prompt || "",
                              assistant_instructions: ver.assistant_instructions || "",
                              automotive_instructions: ver.automotive_instructions || "",
                              language_instructions: ver.language_instructions || "",
                              response_style: ver.response_style || "",
                              recommendation_instructions: ver.recommendation_instructions || "",
                              compatibility_instructions: ver.compatibility_instructions || "",
                              garage_instructions: ver.garage_instructions || "",
                              change_notes: `Based on v${ver.version_number}`,
                            })
                          }
                        >
                          Load into Editor
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Prompt Editor + Immutable Safety Lock + Sandbox */}
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#111111]">{activeTemplate?.name}</h3>
                  <p className="text-xs text-[#666D7A]">{activeTemplate?.description}</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" loading={saveDraftMutation.isPending} onClick={() => saveDraftMutation.mutate(false)}>
                    <Save className="me-1.5 h-3.5 w-3.5" /> Save Draft
                  </Button>
                  <Button size="sm" loading={saveDraftMutation.isPending} onClick={() => saveDraftMutation.mutate(true)}>
                    <CheckCircle2 className="me-1.5 h-3.5 w-3.5" /> Save & Publish
                  </Button>
                </div>
              </div>

              <div className="space-y-3">
                <Textarea
                  label="System Prompt"
                  rows={4}
                  value={editor.system_prompt}
                  onChange={(e) => setEditor({ ...editor, system_prompt: e.target.value })}
                />
                <div className="grid gap-3 md:grid-cols-2">
                  <Textarea
                    label="Assistant Instructions"
                    rows={3}
                    value={editor.assistant_instructions}
                    onChange={(e) => setEditor({ ...editor, assistant_instructions: e.target.value })}
                  />
                  <Textarea
                    label="Automotive Knowledge Instructions"
                    rows={3}
                    value={editor.automotive_instructions}
                    onChange={(e) => setEditor({ ...editor, automotive_instructions: e.target.value })}
                  />
                  <Textarea
                    label="Language Preferences"
                    rows={2}
                    value={editor.language_instructions}
                    onChange={(e) => setEditor({ ...editor, language_instructions: e.target.value })}
                  />
                  <Textarea
                    label="Response Style"
                    rows={2}
                    value={editor.response_style}
                    onChange={(e) => setEditor({ ...editor, response_style: e.target.value })}
                  />
                  <Textarea
                    label="Product Recommendation Rules"
                    rows={2}
                    value={editor.recommendation_instructions}
                    onChange={(e) => setEditor({ ...editor, recommendation_instructions: e.target.value })}
                  />
                  <Textarea
                    label="Compatibility & Garage Rules"
                    rows={2}
                    value={editor.compatibility_instructions}
                    onChange={(e) => setEditor({ ...editor, compatibility_instructions: e.target.value })}
                  />
                </div>
                <Input
                  label="Version Change Notes"
                  value={editor.change_notes}
                  onChange={(e) => setEditor({ ...editor, change_notes: e.target.value })}
                  placeholder="Describe what changed in this prompt version..."
                />
              </div>
            </div>

            {/* Locked Mandatory Safety Directive */}
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold text-red-900">
                <Lock className="h-4 w-4" />
                Protected Mandatory Safety & Anti-Hallucination Policy (Read-Only, Always Enforced)
              </div>
              <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-red-900/90">
                {data.immutable_safety_directive}
              </pre>
            </div>

            {/* Sandbox Testing */}
            {activeTemplate?.active_version && (
              <div className="rounded-2xl border border-[#E2E5EC] bg-white p-5">
                <h3 className="mb-3 text-sm font-bold text-[#111111]">Pre-Publish Prompt Test Sandbox</h3>
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="md:col-span-3">
                    <Input
                      label="Sample Customer Prompt"
                      value={testInput}
                      onChange={(e) => setTestInput(e.target.value)}
                    />
                  </div>
                  <Select label="Language" value={testLang} onChange={(e) => setTestLang(e.target.value)}>
                    <option value="en">English</option>
                    <option value="ar">Arabic (العربية)</option>
                    <option value="bn">Bangla (বাংলা)</option>
                  </Select>
                </div>
                <div className="mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    loading={testMutation.isPending}
                    onClick={() => testMutation.mutate(activeTemplate.versions[0].id)}
                  >
                    <Play className="me-1.5 h-3.5 w-3.5" />
                    Test Latest Version (v{activeTemplate.versions[0].version_number})
                  </Button>
                </div>
                {testOutput && (
                  <div className="mt-4 rounded-xl border border-[#E2E5EC] bg-[#F5F6F8] p-4 text-xs">
                    <div className="mb-2 flex flex-wrap gap-2 text-[11px] text-[#666D7A]">
                      <Badge variant="info">{testOutput.provider_slug}</Badge>
                      <Badge variant="default">{testOutput.model_identifier}</Badge>
                      <span>{testOutput.duration_ms} ms</span>
                    </div>
                    <div className="whitespace-pre-wrap text-[#111111]">{testOutput.reply}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
