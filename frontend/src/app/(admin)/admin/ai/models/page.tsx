"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Braces,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Table2,
  Trash2,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { Button, ErrorState, Input, Select } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError, confirmAction } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AiModelRecord, AiProviderRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";
import { localizePair } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

const CAP_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }
> = {
  chat: { get label() { return tr("Chat"); }, icon: MessageSquare, cls: "bg-slate-100 text-slate-700 border-slate-200" },
  vision: { get label() { return tr("Vision"); }, icon: Eye, cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  streaming: { get label() { return tr("Streaming"); }, icon: Zap, cls: "bg-amber-50 text-amber-800 border-amber-200" },
  json_mode: { get label() { return tr("JSON Mode"); }, icon: Braces, cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  audio: { get label() { return tr("Audio"); }, icon: Mic, cls: "bg-violet-50 text-violet-700 border-violet-200" },
  tools: { get label() { return tr("Tools"); }, icon: Wrench, cls: "bg-blue-50 text-blue-700 border-blue-200" },
};

const ALL_CAPS = Object.keys(CAP_META);

function AnimatedToggle({
  checked,
  loading = false,
  onChange,
  isArabic = false,
  ariaLabel,
}: {
  checked: boolean;
  loading?: boolean;
  onChange: () => void;
  isArabic?: boolean;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={loading}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer disabled:opacity-60 ${
        checked ? "bg-emerald-500" : "bg-slate-200 hover:bg-slate-300"
      }`}
    >
      <span
        className={`pointer-events-none absolute ${
          isArabic ? "end-1.5" : "start-1.5"
        } ${checked ? "opacity-100 text-white" : "opacity-0"}`}
      >
        <Check className="h-2.5 w-2.5 stroke-[3]" />
      </span>
      <motion.span
        layout
        animate={{ x: checked ? (isArabic ? -20 : 20) : 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 32, mass: 0.7 }}
        className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm"
      >
        {loading ? (
          <Loader2 className="h-3 w-3 animate-spin text-slate-500" />
        ) : (
          <span className={`h-1.5 w-1.5 rounded-full ${checked ? "bg-emerald-500" : "bg-slate-400"}`} />
        )}
      </motion.span>
    </button>
  );
}

export default function AdminAiModelsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [providerFilter, setProviderFilter] = useState("");
  const [tierFilter, setTierFilter] = useState<"" | "free" | "paid" | "custom">("");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [showAdd, setShowAdd] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [form, setForm] = useState({
    ai_provider_id: "",
    model_identifier: "",
    display_name: "",
    classification: "custom",
    capabilities: ["chat", "streaming"],
    max_output_tokens: "4096",
    default_temperature: "0.3",
    priority: "50",
    is_default: false,
    input_cost_per_1m_usd: "0",
    output_cost_per_1m_usd: "0",
  });

  const { data: providersResponse } = useQuery({
    queryKey: ["admin-ai-providers"],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<{ providers: AiProviderRecord[]; supported_drivers?: unknown[] }>>(
          "/admin/ai/providers"
        )
      ).data.data,
  });
  const providersData = Array.isArray(providersResponse?.providers) ? providersResponse.providers : [];

  const { data: models = [], isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["admin-ai-models", providerFilter],
    queryFn: async () => {
      const qs = providerFilter ? `?ai_provider_id=${providerFilter}` : "";
      return (await apiClient.get<ApiResponse<AiModelRecord[]>>(`/admin/ai/models${qs}`)).data.data;
    },
  });

  const stats = useMemo(() => {
    const active = models.filter((m) => m.is_active).length;
    const vision = models.filter((m) => (m.capabilities || []).includes("vision")).length;
    const def = models.find((m) => m.is_default);
    return {
      total: models.length,
      active,
      vision,
      defaultName: def?.display_name || def?.model_identifier || "None",
    };
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return models.filter((m) => {
      if (tierFilter && m.classification !== tierFilter) return false;
      if (!q) return true;
      return (
        m.model_identifier.toLowerCase().includes(q) ||
        (m.display_name || "").toLowerCase().includes(q) ||
        (m.provider?.display_name || "").toLowerCase().includes(q)
      );
    });
  }, [models, tierFilter, search]);

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!form.ai_provider_id || !form.model_identifier.trim()) {
        throw new Error(tr("Please select a provider and enter a model identifier."));
      }
      return (
        await apiClient.post("/admin/ai/models", {
          ai_provider_id: Number(form.ai_provider_id),
          model_identifier: form.model_identifier.trim(),
          display_name: form.display_name.trim() || form.model_identifier.trim(),
          classification: form.classification,
          capabilities: form.capabilities,
          max_output_tokens: Number(form.max_output_tokens || 2048),
          default_temperature: Number(form.default_temperature || 0.3),
          priority: Number(form.priority || 50),
          is_default: form.is_default,
          input_cost_per_1m_usd: Number(form.input_cost_per_1m_usd || 0),
          output_cost_per_1m_usd: Number(form.output_cost_per_1m_usd || 0),
        })
      ).data;
    },
    onSuccess: async () => {
      notifySuccess(tr("AI model registered"));
      setShowAdd(false);
      setForm({
        ai_provider_id: "",
        model_identifier: "",
        display_name: "",
        classification: "custom",
        capabilities: ["chat", "streaming"],
        max_output_tokens: "4096",
        default_temperature: "0.3",
        priority: "50",
        is_default: false,
        input_cost_per_1m_usd: "0",
        output_cost_per_1m_usd: "0",
      });
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-models"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Failed to add model"))),
  });

  const patchMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: Record<string, unknown> }) => {
      setBusyId(id);
      return (await apiClient.put(`/admin/ai/models/${id}`, body)).data;
    },
    onSuccess: async () => {
      notifySuccess(tr("Model updated"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-models"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Failed to update model"))),
    onSettled: () => setBusyId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      return (await apiClient.delete(`/admin/ai/models/${id}`)).data;
    },
    onSuccess: async () => {
      notifySuccess(tr("Model deleted"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-models"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Delete failed"))),
    onSettled: () => setBusyId(null),
  });

  const toggleCap = (cap: string) => {
    setForm((prev) => ({
      ...prev,
      capabilities: prev.capabilities.includes(cap)
        ? prev.capabilities.filter((c) => c !== cap)
        : [...prev.capabilities, cap],
    }));
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Executive Header Card */}
      <div className="rounded-2xl border border-[var(--sg-border)] bg-gradient-to-br from-white via-white to-slate-50/80 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--sg-red)]/10 text-[var(--sg-red)] ring-1 ring-[var(--sg-red)]/15">
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--sg-black)]">
                {tr("AI Model Management")}
              </h1>
              <p className="mt-1 max-w-2xl text-xs sm:text-sm text-[var(--sg-muted)]">
                {tr("Manage discovered and manually registered LLM models, vision/tool capabilities, pricing tiers, and default routing.")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              <span>{tr("Refresh")}</span>
            </Button>
            <Button size="sm" onClick={() => setShowAdd((v) => !v)}>
              {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showAdd ? (tr("Close")) : tr("Register Model")}</span>
            </Button>
          </div>
        </div>

        {/* Live KPI Strip */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                {tr("Total Models")}
              </p>
              <p className="text-base font-black text-[var(--sg-black)] tabular-nums">{stats.total}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3.5 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-emerald-800/80">
                {tr("Active Models")}
              </p>
              <p className="text-base font-black text-emerald-900 tabular-nums">
                {stats.active} <span className="text-xs font-semibold text-emerald-700/70">/ {stats.total}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-3.5 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <Eye className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-indigo-800/80">
                {tr("Vision Capable")}
              </p>
              <p className="text-base font-black text-indigo-900 tabular-nums">{stats.vision}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-amber-200/70 bg-amber-50/50 px-3.5 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Star className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-800/80">
                {tr("Default Model")}
              </p>
              <p className="truncate text-sm font-black text-amber-950">{stats.defaultName}</p>
            </div>
          </div>
        </div>
      </div>

      <AiAdminNavBar />

      {/* Animated Manual Model Registration Drawer */}
      <AnimatePresence initial={false}>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white shadow-xs"
          >
            <div className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-[var(--sg-red)]">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--sg-black)]">
                      {tr("Manual AI Model Registration")}
                    </h3>
                    <p className="text-[11px] text-[var(--sg-muted)]">
                      {tr("Enter the exact provider API model ID, token limits, pricing, and supported capabilities.")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <Select
                  label={tr("Provider *")}
                  value={form.ai_provider_id}
                  onChange={(e) => setForm({ ...form, ai_provider_id: e.target.value })}
                >
                  <option value="">{tr("Select Provider...")}</option>
                  {providersData.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name} ({p.driver})
                    </option>
                  ))}
                </Select>
                <Input
                  label={tr("Model Identifier (Exact API ID) *")}
                  value={form.model_identifier}
                  onChange={(e) => setForm({ ...form, model_identifier: e.target.value })}
                  placeholder={tr("e.g. gemini-2.5-flash")}
                />
                <Input
                  label={tr("Display Name")}
                  value={form.display_name}
                  onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                  placeholder={tr("e.g. Gemini 2.5 Flash")}
                />
                <Select
                  label={tr("Tier / Classification")}
                  value={form.classification}
                  onChange={(e) => setForm({ ...form, classification: e.target.value })}
                >
                  <option value="free">{tr("Free")}</option>
                  <option value="paid">{tr("Paid")}</option>
                  <option value="custom">{tr("Custom")}</option>
                </Select>
                <Input
                  label={tr("Max Output Tokens")}
                  type="number"
                  value={form.max_output_tokens}
                  onChange={(e) => setForm({ ...form, max_output_tokens: e.target.value })}
                />
                <Input
                  label={tr("Priority (Higher = Preferred)")}
                  type="number"
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                />
                <Input
                  label={tr("Input Cost / 1M Tokens (USD)")}
                  type="number"
                  step="0.0001"
                  value={form.input_cost_per_1m_usd}
                  onChange={(e) => setForm({ ...form, input_cost_per_1m_usd: e.target.value })}
                />
                <Input
                  label={tr("Output Cost / 1M Tokens (USD)")}
                  type="number"
                  step="0.0001"
                  value={form.output_cost_per_1m_usd}
                  onChange={(e) => setForm({ ...form, output_cost_per_1m_usd: e.target.value })}
                />
                <div className="flex items-end pb-1">
                  <div className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="text-xs font-bold text-slate-700">{tr("Set as Default Model")}</span>
                    <AnimatedToggle
                      checked={form.is_default}
                      isArabic={isArabic}
                      ariaLabel={tr("Set as Default Model")}
                      onChange={() => setForm((p) => ({ ...p, is_default: !p.is_default }))}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-2 text-xs font-extrabold text-slate-700">{tr("Supported Capabilities")}</div>
                <div className="flex flex-wrap gap-2">
                  {ALL_CAPS.map((cap) => {
                    const meta = CAP_META[cap];
                    const Icon = meta.icon;
                    const active = form.capabilities.includes(cap);
                    return (
                      <button
                        key={cap}
                        type="button"
                        onClick={() => toggleCap(cap)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          active
                            ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
                <Button variant="outline" size="sm" onClick={() => setShowAdd(false)}>
                  {tr("Cancel")}</Button>
                <Button size="sm" loading={createMutation.isPending} onClick={() => createMutation.mutate()}>
                  {tr("Save Model")}</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter & View Switcher Bar */}
      <section className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search models or providers...")}
                className="ps-9 pe-8"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="w-48">
              <Select value={providerFilter} onChange={(e) => setProviderFilter(e.target.value)}>
                <option value="">{tr("All Providers")}</option>
                {providersData.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center gap-1">
              {(["", "free", "paid", "custom"] as const).map((tier) => (
                <button
                  key={tier || "all"}
                  type="button"
                  onClick={() => setTierFilter(tier)}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold capitalize transition cursor-pointer ${
                    tierFilter === tier
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tier || tr("All Tiers")}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-500 tabular-nums">
              {filteredModels.length} {tr("model(s)")}
            </span>
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
              {(
                [
                  { id: "table", en: "Table", ar: "جدول", icon: Table2 },
                  { id: "cards", en: "Cards", ar: "بطاقات", icon: LayoutGrid },
                ] as const
              ).map((v) => {
                const VIcon = v.icon;
                const active = viewMode === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewMode(v.id)}
                    className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      active ? "text-[var(--sg-black)]" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="ai-models-view-pill"
                        transition={{ type: "spring", stiffness: 500, damping: 35 }}
                        className="absolute inset-0 rounded-lg bg-white shadow-xs ring-1 ring-slate-200/80"
                      />
                    )}
                    <VIcon className={`relative z-10 h-3.5 w-3.5 ${active ? "text-[var(--sg-red)]" : ""}`} />
                    <span className="relative z-10">{localizePair(v.en, v.ar, (v as unknown as Record<string, unknown> | null | undefined)?.["bd"])}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="mt-4">
            <TableSkeleton rows={6} cols={7} />
          </div>
        ) : isError ? (
          <div className="mt-4">
            <ErrorState title={tr("Failed to load models")} onRetry={() => refetch()} />
          </div>
        ) : filteredModels.length === 0 ? (
          <div className="py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
              <Cpu className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-bold text-slate-900">
              {(models || []).length === 0
                ? tr("No AI models registered yet")
                : tr("No AI models match your filters")}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              {(models || []).length === 0
                ? tr("Add an AI provider first, then register or auto-discover chat and vision models for your store.")
                : tr("Try clearing the search or registering a new model above.")}
            </p>
            {(models || []).length === 0 && (
              <div className="mt-4 flex justify-center gap-2">
                <Button size="sm" onClick={() => setShowAdd(true)}>
                  <Plus className="me-1.5 h-3.5 w-3.5" />
                  {tr("Register Model")}
                </Button>
              </div>
            )}
          </div>
        ) : viewMode === "table" ? (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-start text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3 text-start">{tr("Provider")}</th>
                  <th className="px-3 py-3 text-start">{tr("Model")}</th>
                  <th className="px-3 py-3 text-start">{tr("Tier")}</th>
                  <th className="px-3 py-3 text-start">{tr("Capabilities")}</th>
                  <th className="px-3 py-3 text-end">{tr("Tokens / Cost")}</th>
                  <th className="px-3 py-3 text-center">{tr("Active")}</th>
                  <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredModels.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3.5 font-extrabold text-slate-900">
                      {m.provider?.display_name || m.ai_provider_id}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-900">{m.model_identifier}</span>
                        {m.is_default && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                            <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-600" /> {tr("Default")}</span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {m.display_name} · <span className="capitalize">{m.source}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <select
                        value={m.classification}
                        onChange={(e) => patchMutation.mutate({ id: m.id, body: { classification: e.target.value } })}
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold capitalize cursor-pointer"
                      >
                        <option value="free">{tr("Free")}</option>
                        <option value="paid">{tr("Paid")}</option>
                        <option value="custom">{tr("Custom")}</option>
                      </select>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {(m.capabilities || []).map((c) => {
                          const meta = CAP_META[c];
                          const CIcon = meta?.icon;
                          return (
                            <span
                              key={c}
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                meta?.cls || "bg-slate-100 text-slate-700 border-slate-200"
                              }`}
                            >
                              {CIcon && <CIcon className="h-2.5 w-2.5" />}
                              {meta?.label || c}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-end font-mono tabular-nums">
                      <div className="font-bold text-slate-800">{m.max_output_tokens.toLocaleString(intlLocale())}</div>
                      <div className="text-[10px] text-slate-500">
                        {Number(m.active_pricing?.input_cost_per_1m_usd || 0) === 0 &&
                        Number(m.active_pricing?.output_cost_per_1m_usd || 0) === 0
                          ? tr("Free")
                          : `$${m.active_pricing?.input_cost_per_1m_usd ?? 0}/$${m.active_pricing?.output_cost_per_1m_usd ?? 0}`}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <div className="inline-flex justify-center">
                        <AnimatedToggle
                          checked={m.is_active}
                          loading={busyId === m.id}
                          isArabic={isArabic}
                          ariaLabel={`Toggle ${m.display_name || m.model_identifier}`}
                          onChange={() => patchMutation.mutate({ id: m.id, body: { is_active: !m.is_active } })}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        {!m.is_default && (
                          <button
                            type="button"
                            onClick={() =>
                              patchMutation.mutate({ id: m.id, body: { is_default: true, is_active: true } })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                          >
                            <Star className="h-3 w-3" /> {tr("Default")}</button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (await confirmAction({ title: tr("Delete AI model?"), text: m.model_identifier, confirmButtonText: tr("Delete"), icon: "warning", danger: true })) {
                              deleteMutation.mutate(m.id);
                            }
                            }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                          title={tr("Delete Model")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* CARDS VIEW */
          <div className="mt-4 grid gap-3.5 md:grid-cols-2">
            {filteredModels.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  m.is_default
                    ? "border-amber-300 bg-amber-50/20 shadow-2xs"
                    : m.is_active
                    ? "border-slate-200 bg-white hover:border-slate-300"
                    : "border-slate-200/80 bg-slate-50/60"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                          {m.provider?.display_name || tr("Provider #{ai_provider_id}", { ai_provider_id: m.ai_provider_id })}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                          {m.classification}
                        </span>
                        {m.is_default && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                            <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-600" /> {tr("Default")}</span>
                        )}
                      </div>
                      <h3 className="mt-2 truncate font-mono text-sm font-black text-slate-900">
                        {m.model_identifier}
                      </h3>
                      <p className="text-xs text-slate-500">{m.display_name}</p>
                    </div>

                    <AnimatedToggle
                      checked={m.is_active}
                      loading={busyId === m.id}
                      isArabic={isArabic}
                      ariaLabel={`Toggle ${m.display_name || m.model_identifier}`}
                      onChange={() => patchMutation.mutate({ id: m.id, body: { is_active: !m.is_active } })}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(m.capabilities || []).map((c) => {
                      const meta = CAP_META[c];
                      const CIcon = meta?.icon;
                      return (
                        <span
                          key={c}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            meta?.cls || "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {CIcon && <CIcon className="h-2.5 w-2.5" />}
                          {meta?.label || c}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="font-mono text-[11px] font-bold text-slate-600">
                    {m.max_output_tokens.toLocaleString(intlLocale())} {tr("max tokens")}</span>
                  <div className="flex items-center gap-1.5">
                    {!m.is_default && (
                      <button
                        type="button"
                        onClick={() => patchMutation.mutate({ id: m.id, body: { is_default: true, is_active: true } })}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        <Star className="h-3 w-3" /> {tr("Set Default")}</button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        if (await confirmAction({ title: tr("Delete AI model?"), text: m.model_identifier, confirmButtonText: tr("Delete"), icon: "warning", danger: true })) {
                          deleteMutation.mutate(m.id);
                        }
                        }}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
