"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  Wifi,
  XCircle,
} from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState, Input, Select } from "@/components/ui/primitives";
import { SecretInput } from "@/components/ui/SecretInput";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError, confirmAction } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AiProviderRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";

interface ProvidersResponse {
  providers: AiProviderRecord[];
  supported_drivers: Array<{
    driver: string;
    label: string;
    default_base_url: string;
    default_auth_type: string;
  }>;
}

const emptyForm = {
  driver: "google_ai_studio",
  display_name: "",
  api_key: "",
  api_base_url: "https://generativelanguage.googleapis.com/v1beta",
  auth_type: "x_goog_api_key",
  classification: "custom",
  priority: "10",
  default_temperature: "0.3",
  max_output_tokens: "2048",
  timeout_seconds: "30",
  daily_request_limit: "",
  monthly_request_limit: "",
  monthly_spending_limit_usd: "",
  default_model_identifier: "",
  is_active: true,
  is_default: false,
};

export default function AdminAiProvidersPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<AiProviderRecord | null>(null);
  const [form, setForm] = useState(emptyForm);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-providers"],
    queryFn: async () => (await apiClient.get<ApiResponse<ProvidersResponse>>("/admin/ai/providers")).data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        driver: form.driver,
        display_name: form.display_name,
        api_base_url: form.api_base_url || null,
        auth_type: form.auth_type,
        classification: form.classification,
        priority: Number(form.priority || 100),
        default_temperature: Number(form.default_temperature || 0.3),
        max_output_tokens: Number(form.max_output_tokens || 2048),
        timeout_seconds: Number(form.timeout_seconds || 30),
        daily_request_limit: form.daily_request_limit ? Number(form.daily_request_limit) : null,
        monthly_request_limit: form.monthly_request_limit ? Number(form.monthly_request_limit) : null,
        monthly_spending_limit_usd: form.monthly_spending_limit_usd ? Number(form.monthly_spending_limit_usd) : null,
        is_active: form.is_active,
        is_default: form.is_default,
      };
      if (form.api_key.trim()) {
        payload.api_key = form.api_key.trim();
      }
      if (!editing && form.default_model_identifier.trim()) {
        payload.default_model_identifier = form.default_model_identifier.trim();
      }

      if (editing) {
        return (await apiClient.put(`/admin/ai/providers/${editing.id}`, payload)).data;
      }
      return (await apiClient.post("/admin/ai/providers", payload)).data;
    },
    onSuccess: async (res) => {
      notifySuccess(res.message || tr("Provider saved"));
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-providers"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Failed to save provider"))),
  });

  const testMutation = useMutation({
    mutationFn: async (id: number) => (await apiClient.post(`/admin/ai/providers/${id}/test`)).data,
    onSuccess: async (res) => {
      const ok = res.data?.test_result?.ok;
      const msg = res.data?.test_result?.message || res.message;
      if (ok) notifySuccess(msg);
      else notifyError(msg);
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-providers"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Connection test failed"))),
  });

  const discoverMutation = useMutation({
    mutationFn: async (id: number) => (await apiClient.post(`/admin/ai/providers/${id}/discover-models`, { activate_new: true })).data,
    onSuccess: async (res) => {
      notifySuccess(res.message || tr("Models discovered"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-providers"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-models"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Model discovery failed"))),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) =>
      (await apiClient.put(`/admin/ai/providers/${id}`, { is_active })).data,
    onSuccess: async () => {
      notifySuccess(tr("Provider status updated"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-providers"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Update failed"))),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => (await apiClient.delete(`/admin/ai/providers/${id}`)).data,
    onSuccess: async () => {
      notifySuccess(tr("Provider removed"));
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-providers"] });
    },
    onError: (err) => notifyError(getApiErrorMessage(err, tr("Delete failed"))),
  });

  const startCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const startEdit = (p: AiProviderRecord) => {
    setEditing(p);
    setForm({
      driver: p.driver,
      display_name: p.display_name,
      api_key: "",
      api_base_url: p.api_base_url || "",
      auth_type: p.auth_type || "bearer",
      classification: p.classification || "paid",
      priority: String(p.priority),
      default_temperature: String(p.default_temperature),
      max_output_tokens: String(p.max_output_tokens),
      timeout_seconds: String(p.timeout_seconds),
      daily_request_limit: p.daily_request_limit ? String(p.daily_request_limit) : "",
      monthly_request_limit: p.monthly_request_limit ? String(p.monthly_request_limit) : "",
      monthly_spending_limit_usd: p.monthly_spending_limit_usd ? String(p.monthly_spending_limit_usd) : "",
      default_model_identifier: "",
      is_active: p.is_active,
      is_default: p.is_default,
    });
    setShowForm(true);
  };

  const providersList = Array.isArray(data?.providers) ? data.providers : [];
  const supportedDrivers = Array.isArray(data?.supported_drivers) ? data.supported_drivers : [];

  const onDriverChange = (driver: string) => {
    const meta = supportedDrivers.find((d) => d.driver === driver);
    setForm((prev) => ({
      ...prev,
      driver,
      api_base_url: meta?.default_base_url ?? prev.api_base_url,
      auth_type: meta?.default_auth_type ?? prev.auth_type,
      display_name: prev.display_name || meta?.label || "",
    }));
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("AI Provider Settings")}
        subtitle={
          tr("Configure OpenAI, Google Gemini / AI Studio, DeepSeek, Anthropic Claude, and Custom HTTPS endpoints with encrypted keys.")
        }
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RefreshCw className="me-1.5 h-3.5 w-3.5" />
              {tr("Refresh")}
            </Button>
            <Button size="sm" onClick={startCreate}>
              <Plus className="me-1.5 h-3.5 w-3.5" />
              {tr("Add Provider")}
            </Button>
          </div>
        }
      />

      <AiAdminNavBar />

      {showForm && (
        <div className="rounded-2xl border border-[#CBD1DC] bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-bold text-[#111111]">
            {editing ? tr("Edit Provider: {display_name}", { display_name: editing.display_name }) : tr("Add New AI Provider")}
          </h3>
          <div className="grid gap-4 md:grid-cols-3">
            <Select
              label={tr("Provider Driver")}
              value={form.driver}
              onChange={(e) => onDriverChange(e.target.value)}
            >
              {(data?.supported_drivers || []).map((d) => (
                <option key={d.driver} value={d.driver}>
                  {d.label}
                </option>
              ))}
            </Select>
            <Input
              label={tr("Display Name")}
              value={form.display_name}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
              placeholder={tr("e.g. Google AI Studio (Production)")}
            />
            <SecretInput
              label={editing ? tr("New API Key (leave blank to keep existing)") : tr("API Key (Encrypted at Rest)")}
              value={form.api_key}
              onChange={(v) => setForm({ ...form, api_key: v })}
              placeholder={editing?.masked_api_key || tr("Enter API key")}
            />
            <Input
              label={tr("HTTPS API Base URL (SSRF-Validated)")}
              value={form.api_base_url}
              onChange={(e) => setForm({ ...form, api_base_url: e.target.value })}
              placeholder="https://api.openai.com/v1"
            />
            <Select
              label={tr("Authentication Header Mode")}
              value={form.auth_type}
              onChange={(e) => setForm({ ...form, auth_type: e.target.value })}
            >
              <option value="bearer">{tr("Authorization: Bearer")}</option>
              <option value="x_goog_api_key">{tr("x-goog-api-key (Google Gemini / AI Studio)")}</option>
              <option value="query_key">{tr("Query Parameter (?key=)")}</option>
              <option value="x_api_key">{tr("x-api-key (Anthropic)")}</option>
            </Select>
            <Select
              label={tr("Tier Classification")}
              value={form.classification}
              onChange={(e) => setForm({ ...form, classification: e.target.value })}
            >
              <option value="free">{tr("Free")}</option>
              <option value="paid">{tr("Paid")}</option>
              <option value="custom">{tr("Custom")}</option>
            </Select>
            <Input
              label={tr("Priority (Lower = Higher Priority)")}
              type="number"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            />
            <Input
              label={tr("Default Temperature (0 - 2)")}
              type="number"
              step="0.1"
              value={form.default_temperature}
              onChange={(e) => setForm({ ...form, default_temperature: e.target.value })}
            />
            <Input
              label={tr("Max Output Tokens")}
              type="number"
              value={form.max_output_tokens}
              onChange={(e) => setForm({ ...form, max_output_tokens: e.target.value })}
            />
            <Input
              label={tr("Timeout (Seconds)")}
              type="number"
              value={form.timeout_seconds}
              onChange={(e) => setForm({ ...form, timeout_seconds: e.target.value })}
            />
            <Input
              label={tr("Daily Request Limit (Optional)")}
              type="number"
              value={form.daily_request_limit}
              onChange={(e) => setForm({ ...form, daily_request_limit: e.target.value })}
            />
            <Input
              label={tr("Monthly Request Limit (Optional)")}
              type="number"
              value={form.monthly_request_limit}
              onChange={(e) => setForm({ ...form, monthly_request_limit: e.target.value })}
            />
            <Input
              label={tr("Monthly Spending Limit USD (Optional)")}
              type="number"
              step="0.01"
              value={form.monthly_spending_limit_usd}
              onChange={(e) => setForm({ ...form, monthly_spending_limit_usd: e.target.value })}
            />
            {!editing && (
              <Input
                label={tr("Initial Model Identifier (Optional)")}
                value={form.default_model_identifier}
                onChange={(e) => setForm({ ...form, default_model_identifier: e.target.value })}
                placeholder={tr("e.g. gemini-2.5-flash")}
              />
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-6 text-xs">
            <label className="flex items-center gap-2 font-medium text-[#181A1F]">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              {tr("Active Provider")}</label>
            <label className="flex items-center gap-2 font-medium text-[#181A1F]">
              <input
                type="checkbox"
                checked={form.is_default}
                onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
              />
              {tr("Default Provider")}</label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowForm(false)}>
              {tr("Cancel")}</Button>
            <Button size="sm" loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {editing ? tr("Save Changes") : tr("Create Provider")}
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : isError || !data ? (
        <ErrorState title={tr("Failed to load providers")} onRetry={() => refetch()} />
      ) : providersList.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD1DC] bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#111111]">
            <Server className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-sm font-bold text-[#111111]">
            {tr("No AI providers configured yet")}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#666D7A]">
            {tr("Add an AI provider (Google Gemini, OpenAI, Anthropic Claude, DeepSeek, or a custom HTTPS endpoint) with an encrypted API key to enable AI shopping, visual search, and executive reporting.")}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button size="sm" onClick={startCreate}>
              <Plus className="me-1.5 h-3.5 w-3.5" />
              {tr("Add First Provider")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {providersList.map((p) => (
            <div key={p.id} className="rounded-2xl border border-[#E2E5EC] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#111111] text-white">
                    <Server className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-[#111111]">{p.display_name}</h3>
                      {p.is_default && <Badge variant="info">{tr("Default")}</Badge>}
                      <Badge variant={p.is_active ? "success" : "default"}>{p.is_active ? tr("Active") : tr("Inactive")}</Badge>
                      <Badge variant="default" className="uppercase">{p.classification}</Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#666D7A]">
                      {p.driver} {tr("• Priority")}{" "}{p.priority} • {p.api_base_url || tr("Default endpoint")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => startEdit(p)}>
                    {tr("Edit")}</Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      if (await confirmAction({ title: tr("Delete provider?"), text: p.display_name, confirmButtonText: tr("Delete"), icon: "warning", danger: true })) {
                        deleteMutation.mutate(p.id);
                      }
                      }}
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#F5F6F8] p-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-[10px] text-[#666D7A]">{tr("API Credential")}</div>
                  <div className="mt-0.5 flex items-center gap-1 font-mono font-semibold text-[#111111]">
                    <KeyRound className="h-3 w-3 text-[#666D7A]" />
                    {p.has_api_key ? p.masked_api_key : tr("Not Set")}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#666D7A]">{tr("Connection")}</div>
                  <div className="mt-0.5 flex items-center gap-1 font-semibold">
                    {p.connection_status === "connected" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : p.connection_status === "failed" ? (
                      <XCircle className="h-3.5 w-3.5 text-red-600" />
                    ) : null}
                    <span className="capitalize">{p.connection_status}</span>
                    {p.last_test_latency_ms ? <span className="text-[10px] text-[#666D7A]">({p.last_test_latency_ms}{tr("ms)")}</span> : null}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#666D7A]">{tr("Timeout / Tokens")}</div>
                  <div className="mt-0.5 font-semibold">
                    {p.timeout_seconds}s / {p.max_output_tokens}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#666D7A]">{tr("Models")}</div>
                  <div className="mt-0.5 font-semibold">{p.models?.length || 0} registered</div>
                </div>
              </div>

              {p.last_test_error && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-[11px] text-red-700">{p.last_test_error}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  loading={testMutation.isPending && testMutation.variables === p.id}
                  onClick={() => testMutation.mutate(p.id)}
                >
                  <Wifi className="me-1.5 h-3.5 w-3.5" />
                  {tr("Test Connection")}</Button>
                <Button
                  variant="outline"
                  size="sm"
                  loading={discoverMutation.isPending && discoverMutation.variables === p.id}
                  onClick={() => discoverMutation.mutate(p.id)}
                >
                  <Search className="me-1.5 h-3.5 w-3.5" />
                  {tr("Discover Models")}</Button>
                <Button
                  variant={p.is_active ? "ghost" : "primary"}
                  size="sm"
                  onClick={() => toggleMutation.mutate({ id: p.id, is_active: !p.is_active })}
                >
                  {p.is_active ? tr("Deactivate") : tr("Activate")}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
