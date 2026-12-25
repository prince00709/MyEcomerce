"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Coins,
  Copy,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  Mail,
  Percent,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShadcnBadge } from "@/components/ui/shadcn-badge";
import { Button, Input } from "@/components/ui/primitives";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";

type TabId =
  | "currency"
  | "tax"
  | "smtp"
  | "order-configuration"
  | "file-system"
  | "social-logins"
  | "facebook"
  | "google"
  | "general";

interface CurrencyRow {
  id: number;
  name: string;
  symbol: string;
  code: string;
  exchange_rate: number;
  status: number;
}

interface TaxRow {
  id: number;
  name: string;
  tax_status: number;
}

interface SettingsPayload {
  settings: Record<string, string>;
  currencies: CurrencyRow[];
  taxes: TaxRow[];
  system?: {
    php_version?: string;
    laravel_version?: string;
    cache_driver?: string;
    filesystem_driver?: string;
    mail_mailer?: string;
    app_url?: string;
  };
}

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "currency", label: "Currency", icon: Coins },
  { id: "tax", label: "Vat & TAX", icon: Percent },
  { id: "smtp", label: "SMTP Settings", icon: Mail },
  { id: "order-configuration", label: "Order Configuration", icon: ShoppingCart },
  { id: "file-system", label: "File System & Cache", icon: HardDrive },
  { id: "social-logins", label: "Social media Logins", icon: Share2 },
  { id: "facebook", label: "Facebook", icon: Globe },
  { id: "google", label: "Google", icon: ShieldCheck },
  { id: "general", label: "General", icon: Settings },
];

function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
      <div>
        <p className="text-xs font-bold text-slate-900">{label}</p>
        {description && <p className="text-[11px] text-slate-500">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
          checked ? "bg-emerald-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

function SecretInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
        aria-label={visible ? "Hide secret" : "Show secret"}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function AdminSettingsHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();

  const rawTab = searchParams.get("tab");
  const rawTabParam = rawTab || "currency";
  const mappedTab = (rawTabParam === "system" ? "file-system" : rawTabParam) as TabId;
  const activeTab: TabId = TABS.some((t) => t.id === mappedTab) ? mappedTab : "currency";

  useEffect(() => {
    if (!rawTab) {
      router.replace("/admin/languages");
    }
  }, [rawTab, router]);

  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Currency form
  const [newCurr, setNewCurr] = useState({ name: "", symbol: "", code: "", exchange_rate: "1" });
  const [editingCurrId, setEditingCurrId] = useState<number | null>(null);
  const [editCurrRate, setEditCurrRate] = useState("");

  // Tax form
  const [newTaxName, setNewTaxName] = useState("");

  // SMTP Test
  const [testEmail, setTestEmail] = useState("");
  const [testingSmtp, setTestingSmtp] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SettingsPayload>>("/admin/settings")).data.data,
  });

  useEffect(() => {
    if (data?.settings) {
      setSettings(data.settings);
    }
  }, [data]);

  const setField = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const isOn = (key: string) => settings[key] === "1" || settings[key] === "true";

  const saveKeys = async (keys: string[]) => {
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      keys.forEach((k) => {
        payload[k] = settings[k] ?? "";
      });
      const r = await apiClient.put("/admin/settings", { settings: payload });
      notify.success(r.data.message || "Settings saved successfully.");
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    notify.success("Copied to clipboard.");
  };

  const switchTab = (id: TabId) => {
    router.replace(`/admin/settings?tab=${id}`, { scroll: false });
  };

  const appUrl = data?.system?.app_url || "http://localhost:3000";

  return (
    <div className="space-y-6 pb-12">
      <AdminPageHeader
        title="Setup & Configurations"
        subtitle="Manage currencies, VAT & tax, SMTP mail, order rules, storage/cache, and third-party logins."
        actions={
          <button
            type="button"
            onClick={async () => {
              try {
                const r = await apiClient.post("/admin/system/clear-cache");
                notify.success(r.data.message);
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--admin-line)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
          >
            <RefreshCw className="h-4 w-4" />
            Clear Cache
          </button>
        }
      />

      {/* In-page tab bar superseded by shared AdminModuleTabs */}

      {isError ? (
        <AdminQueryError
          title="Could not load settings"
          message={getApiErrorMessage(error, "Settings did not load. Retry to fetch the current configuration.")}
          onRetry={() => void refetch()}
        />
      ) : isLoading && !data ? (
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]" />
      ) : (
        <>
          {/* 1. CURRENCY */}
          {activeTab === "currency" && (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-12">
                <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-6">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-black text-slate-950">
                      System Default Currency & Formatting
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Configure the primary currency and how prices are displayed across the storefront.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Default Currency</label>
                      <select
                        value={settings.system_default_currency || ""}
                        onChange={(e) => setField("system_default_currency", e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900"
                      >
                        {(data?.currencies || []).map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.name} ({c.code} — {c.symbol})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Symbol Format</label>
                        <select
                          value={settings.symbol_format || "1"}
                          onChange={(e) => setField("symbol_format", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="1">[Symbol][Amount]</option>
                          <option value="2">[Amount][Symbol]</option>
                          <option value="3">[Symbol] [Amount]</option>
                          <option value="4">[Amount] [Symbol]</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Decimal Separator</label>
                        <select
                          value={settings.decimal_separator || "1"}
                          onChange={(e) => setField("decimal_separator", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="1">1,234,567.89</option>
                          <option value="2">1.234.567,89</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">No. of Decimals</label>
                        <select
                          value={settings.no_of_decimals || "2"}
                          onChange={(e) => setField("no_of_decimals", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="0">0 (123)</option>
                          <option value="1">1 (123.4)</option>
                          <option value="2">2 (123.45)</option>
                          <option value="3">3 (123.456)</option>
                        </select>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={saving}
                      onClick={() =>
                        saveKeys([
                          "system_default_currency",
                          "symbol_format",
                          "decimal_separator",
                          "no_of_decimals",
                        ])
                      }
                    >
                      <Save className="h-4 w-4" />
                      Save Currency Settings
                    </Button>
                  </CardContent>
                </Card>

                <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-6">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-black text-slate-950">Add New Currency</CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Add a supported currency with its exchange rate relative to the system base currency.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await apiClient.post("/admin/currencies", {
                            ...newCurr,
                            exchange_rate: Number(newCurr.exchange_rate) || 1,
                          });
                          setNewCurr({ name: "", symbol: "", code: "", exchange_rate: "1" });
                          notify.success("Currency added.");
                          qc.invalidateQueries({ queryKey: ["admin-settings"] });
                        } catch (err) {
                          notify.error(getApiErrorMessage(err));
                        }
                      }}
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      <Input
                        required
                        placeholder="Currency Name (e.g. UAE Dirham)"
                        value={newCurr.name}
                        onChange={(e) => setNewCurr((p) => ({ ...p, name: e.target.value }))}
                      />
                      <Input
                        required
                        placeholder="Symbol (e.g. AED)"
                        value={newCurr.symbol}
                        onChange={(e) => setNewCurr((p) => ({ ...p, symbol: e.target.value }))}
                      />
                      <Input
                        required
                        placeholder="ISO Code (e.g. AED)"
                        value={newCurr.code}
                        onChange={(e) => setNewCurr((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                      />
                      <Input
                        required
                        type="number"
                        step="0.0001"
                        placeholder="Exchange Rate (1 USD = ?)"
                        value={newCurr.exchange_rate}
                        onChange={(e) => setNewCurr((p) => ({ ...p, exchange_rate: e.target.value }))}
                      />
                      <div className="sm:col-span-2">
                        <Button type="submit" size="sm">
                          <Plus className="h-4 w-4" />
                          Add Currency
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>

              <Card className="border-slate-200 bg-white shadow-2xs overflow-hidden">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">All Currencies</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-y border-slate-200 bg-slate-50/80 text-[11px] font-extrabold uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Currency Name</th>
                          <th className="px-5 py-3">Symbol</th>
                          <th className="px-5 py-3">Code</th>
                          <th className="px-5 py-3">Exchange Rate</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Edit Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(data?.currencies || []).map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3 font-bold text-slate-950">{c.name}</td>
                            <td className="px-5 py-3 font-mono font-bold text-slate-700">{c.symbol}</td>
                            <td className="px-5 py-3 font-mono font-bold uppercase text-slate-600">{c.code}</td>
                            <td className="px-5 py-3 tabular-nums font-bold text-slate-900">
                              {editingCurrId === c.id ? (
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    step="0.0001"
                                    value={editCurrRate}
                                    onChange={(e) => setEditCurrRate(e.target.value)}
                                    className="h-8 w-28"
                                  />
                                  <Button
                                    size="sm"
                                    onClick={async () => {
                                      try {
                                        await apiClient.put(`/admin/currencies/${c.id}`, {
                                          name: c.name,
                                          symbol: c.symbol,
                                          code: c.code,
                                          exchange_rate: Number(editCurrRate) || c.exchange_rate,
                                        });
                                        setEditingCurrId(null);
                                        notify.success("Exchange rate updated.");
                                        qc.invalidateQueries({ queryKey: ["admin-settings"] });
                                      } catch (err) {
                                        notify.error(getApiErrorMessage(err));
                                      }
                                    }}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              ) : (
                                c.exchange_rate
                              )}
                            </td>
                            <td className="px-5 py-3">
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiClient.post(`/admin/currencies/${c.id}/toggle`);
                                  notify.success("Currency status updated.");
                                  qc.invalidateQueries({ queryKey: ["admin-settings"] });
                                }}
                                className={`rounded-full border px-3 py-0.5 text-[11px] font-bold cursor-pointer ${
                                  c.status
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-slate-200 bg-slate-100 text-slate-500"
                                }`}
                              >
                                {c.status ? "Active" : "Disabled"}
                              </button>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCurrId(c.id);
                                  setEditCurrRate(String(c.exchange_rate));
                                }}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-slate-900 cursor-pointer"
                              >
                                Update Rate
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 2. VAT & TAX */}
          {activeTab === "tax" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-5">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">Default VAT Configuration</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Configure KSA 15% VAT rate and tax-inclusive pricing behavior.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Default VAT Percentage (%)</label>
                    <Input
                      type="number"
                      step="0.1"
                      value={settings.vat_percentage || "15"}
                      onChange={(e) => setField("vat_percentage", e.target.value)}
                    />
                  </div>
                  <ToggleSwitch
                    checked={isOn("tax_included_in_price")}
                    onChange={(v) => setField("tax_included_in_price", v ? "1" : "0")}
                    label="Prices Include VAT"
                    description="Display product prices inclusive of VAT on storefront cards"
                  />
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() => saveKeys(["vat_percentage", "tax_included_in_price"])}
                  >
                    <Save className="h-4 w-4" />
                    Save VAT Settings
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-7">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">Tax Types & Rules</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Add or toggle tax classes assignable to products.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newTaxName.trim()) return;
                      try {
                        await apiClient.post("/admin/taxes", { name: newTaxName.trim() });
                        setNewTaxName("");
                        notify.success("Tax added.");
                        qc.invalidateQueries({ queryKey: ["admin-settings"] });
                      } catch (err) {
                        notify.error(getApiErrorMessage(err));
                      }
                    }}
                    className="flex gap-2"
                  >
                    <Input
                      required
                      placeholder="Tax Name (e.g. KSA VAT 15%)"
                      value={newTaxName}
                      onChange={(e) => setNewTaxName(e.target.value)}
                      className="flex-1"
                    />
                    <Button type="submit" size="sm">
                      <Plus className="h-4 w-4" />
                      Add Tax
                    </Button>
                  </form>

                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {(data?.taxes || []).length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-400">No tax rules configured yet.</p>
                    ) : (
                      (data?.taxes || []).map((tax) => (
                        <div key={tax.id} className="flex items-center justify-between px-4 py-3 text-xs">
                          <span className="font-bold text-slate-900">{tax.name}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiClient.post(`/admin/taxes/${tax.id}/toggle`);
                                notify.success("Tax status updated.");
                                qc.invalidateQueries({ queryKey: ["admin-settings"] });
                              }}
                              className={`rounded-full border px-3 py-0.5 text-[11px] font-bold cursor-pointer ${
                                tax.tax_status
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 bg-slate-100 text-slate-500"
                              }`}
                            >
                              {tax.tax_status ? "Active" : "Disabled"}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Delete tax "${tax.name}"?`)) return;
                                await apiClient.delete(`/admin/taxes/${tax.id}`);
                                notify.success("Tax deleted.");
                                qc.invalidateQueries({ queryKey: ["admin-settings"] });
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 3. SMTP SETTINGS */}
          {activeTab === "smtp" && (
            <div className="grid gap-5 lg:grid-cols-12">
              <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-8">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">SMTP Mail Configuration</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Configure outgoing transactional email server credentials for orders, RFQs, and OTPs.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail Driver</label>
                      <select
                        value={settings.mail_driver || "smtp"}
                        onChange={(e) => setField("mail_driver", e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                      >
                        <option value="smtp">SMTP</option>
                        <option value="sendmail">Sendmail</option>
                        <option value="mailgun">Mailgun</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Encryption</label>
                      <select
                        value={settings.mail_encryption || "tls"}
                        onChange={(e) => setField("mail_encryption", e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                      >
                        <option value="tls">TLS (Port 587)</option>
                        <option value="ssl">SSL (Port 465)</option>
                        <option value="">None</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail Host</label>
                      <Input
                        placeholder="smtp.mailtrap.io / smtp.gmail.com"
                        value={settings.mail_host || ""}
                        onChange={(e) => setField("mail_host", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail Port</label>
                      <Input
                        placeholder="587"
                        value={settings.mail_port || ""}
                        onChange={(e) => setField("mail_port", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail Username</label>
                      <Input
                        placeholder="noreply@sparegate.sa"
                        value={settings.mail_username || ""}
                        onChange={(e) => setField("mail_username", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail Password</label>
                      <SecretInput
                        placeholder="••••••••••••"
                        value={settings.mail_password || ""}
                        onChange={(v) => setField("mail_password", v)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail From Address</label>
                      <Input
                        placeholder="noreply@sparegate.sa"
                        value={settings.mail_from_address || ""}
                        onChange={(e) => setField("mail_from_address", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail From Name</label>
                      <Input
                        placeholder="SpareGate Auto Parts"
                        value={settings.mail_from_name || ""}
                        onChange={(e) => setField("mail_from_name", e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      saveKeys([
                        "mail_driver",
                        "mail_host",
                        "mail_port",
                        "mail_username",
                        "mail_password",
                        "mail_encryption",
                        "mail_from_address",
                        "mail_from_name",
                      ])
                    }
                  >
                    <Save className="h-4 w-4" />
                    Save SMTP Settings
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-4">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">Send Test Email</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Verify your active mail configuration by sending a test message.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Input
                    type="email"
                    placeholder="admin@sparegate.sa"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={testingSmtp || !testEmail.trim()}
                    onClick={async () => {
                      setTestingSmtp(true);
                      try {
                        const r = await apiClient.post("/admin/settings/test-smtp", { email: testEmail.trim() });
                        notify.success(r.data.message);
                      } catch (err) {
                        notify.error(getApiErrorMessage(err));
                      } finally {
                        setTestingSmtp(false);
                      }
                    }}
                    className="w-full"
                  >
                    <Send className="h-4 w-4" />
                    {testingSmtp ? "Sending..." : "Send Test Email"}
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 4. ORDER CONFIGURATION */}
          {activeTab === "order-configuration" && (
            <Card className="max-w-3xl border-slate-200 bg-white shadow-2xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-black text-slate-950">Order Configuration</CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Control minimum order thresholds, guest checkout, and order numbering rules.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ToggleSwitch
                  checked={isOn("minimum_order_amount_check")}
                  onChange={(v) => setField("minimum_order_amount_check", v ? "1" : "0")}
                  label="Minimum Order Amount Check"
                  description="Require customers to meet a minimum cart subtotal before checkout"
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Minimum Order Amount (SAR)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={settings.minimum_order_amount || "0"}
                      onChange={(e) => setField("minimum_order_amount", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Order Code Prefix</label>
                    <Input
                      placeholder="SG-"
                      value={settings.order_prefix || "SG-"}
                      onChange={(e) => setField("order_prefix", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Auto-Cancel Unpaid (Hours)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="48"
                      value={settings.auto_cancel_unpaid_hours || "48"}
                      onChange={(e) => setField("auto_cancel_unpaid_hours", e.target.value)}
                    />
                  </div>
                </div>
                <ToggleSwitch
                  checked={isOn("guest_checkout_activation")}
                  onChange={(v) => setField("guest_checkout_activation", v ? "1" : "0")}
                  label="Guest Checkout Activation"
                  description="Allow retail shoppers to complete checkout without creating an account"
                />
                <Button
                  size="sm"
                  disabled={saving}
                  onClick={() =>
                    saveKeys([
                      "minimum_order_amount_check",
                      "minimum_order_amount",
                      "order_prefix",
                      "auto_cancel_unpaid_hours",
                      "guest_checkout_activation",
                    ])
                  }
                >
                  <Save className="h-4 w-4" />
                  Save Order Configuration
                </Button>
              </CardContent>
            </Card>
          )}

          {/* 5. FILE SYSTEM & CACHE CONFIGURATION */}
          {activeTab === "file-system" && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  { label: "PHP Runtime", value: data?.system?.php_version || "8.2" },
                  { label: "Laravel Framework", value: data?.system?.laravel_version || "11.x" },
                  { label: "Active Cache Driver", value: data?.system?.cache_driver || "file" },
                  { label: "Active Filesystem", value: data?.system?.filesystem_driver || "local" },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase text-slate-400">{item.label}</p>
                    <p className="mt-1 font-mono text-sm font-black text-slate-950">{item.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-7">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-black text-slate-950">
                      S3 File System Configuration
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Switch between local public storage and Amazon S3 / S3-compatible object storage.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Filesystem Driver</label>
                      <select
                        value={settings.FILESYSTEM_DRIVER || "local"}
                        onChange={(e) => setField("FILESYSTEM_DRIVER", e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                      >
                        <option value="local">Local Storage</option>
                        <option value="s3">Amazon S3 / Compatible</option>
                      </select>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">AWS Access Key ID</label>
                        <Input
                          value={settings.AWS_ACCESS_KEY_ID || ""}
                          onChange={(e) => setField("AWS_ACCESS_KEY_ID", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">AWS Secret Access Key</label>
                        <SecretInput
                          value={settings.AWS_SECRET_ACCESS_KEY || ""}
                          onChange={(v) => setField("AWS_SECRET_ACCESS_KEY", v)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">AWS Default Region</label>
                        <Input
                          placeholder="me-central-1"
                          value={settings.AWS_DEFAULT_REGION || ""}
                          onChange={(e) => setField("AWS_DEFAULT_REGION", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">AWS Bucket</label>
                        <Input
                          value={settings.AWS_BUCKET || ""}
                          onChange={(e) => setField("AWS_BUCKET", e.target.value)}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-bold text-slate-700">AWS CDN / Public URL</label>
                        <Input
                          placeholder="https://cdn.sparegate.sa"
                          value={settings.AWS_URL || ""}
                          onChange={(e) => setField("AWS_URL", e.target.value)}
                        />
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={saving}
                      onClick={() =>
                        saveKeys([
                          "FILESYSTEM_DRIVER",
                          "AWS_ACCESS_KEY_ID",
                          "AWS_SECRET_ACCESS_KEY",
                          "AWS_DEFAULT_REGION",
                          "AWS_BUCKET",
                          "AWS_URL",
                        ])
                      }
                    >
                      <Save className="h-4 w-4" />
                      Save File System Settings
                    </Button>
                  </CardContent>
                </Card>

                <Card className="border-slate-200 bg-white shadow-2xs lg:col-span-5">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-black text-slate-950">
                      Cache & Session Configuration
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Configure file or Redis caching for high-traffic catalog & fitment lookups.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Cache Driver</label>
                        <select
                          value={settings.CACHE_DRIVER || "file"}
                          onChange={(e) => setField("CACHE_DRIVER", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="file">File</option>
                          <option value="redis">Redis</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Session Driver</label>
                        <select
                          value={settings.SESSION_DRIVER || "file"}
                          onChange={(e) => setField("SESSION_DRIVER", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="file">File</option>
                          <option value="redis">Redis</option>
                          <option value="database">Database</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Redis Host</label>
                      <Input
                        placeholder="127.0.0.1"
                        value={settings.REDIS_HOST || "127.0.0.1"}
                        onChange={(e) => setField("REDIS_HOST", e.target.value)}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Redis Port</label>
                        <Input
                          placeholder="6379"
                          value={settings.REDIS_PORT || "6379"}
                          onChange={(e) => setField("REDIS_PORT", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">Redis Password</label>
                        <SecretInput
                          value={settings.REDIS_PASSWORD || ""}
                          onChange={(v) => setField("REDIS_PASSWORD", v)}
                        />
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={saving}
                      onClick={() =>
                        saveKeys([
                          "CACHE_DRIVER",
                          "SESSION_DRIVER",
                          "REDIS_HOST",
                          "REDIS_PORT",
                          "REDIS_PASSWORD",
                        ])
                      }
                    >
                      <Save className="h-4 w-4" />
                      Save Cache Settings
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* 6. SOCIAL MEDIA LOGINS */}
          {activeTab === "social-logins" && (
            <div className="grid gap-5 lg:grid-cols-2">
              {[
                {
                  title: "Google Login Credential",
                  toggleKey: "google_login",
                  idKey: "GOOGLE_CLIENT_ID",
                  secretKey: "GOOGLE_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/google/callback`,
                },
                {
                  title: "Facebook Login Credential",
                  toggleKey: "facebook_login",
                  idKey: "FACEBOOK_CLIENT_ID",
                  secretKey: "FACEBOOK_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/facebook/callback`,
                },
                {
                  title: "Twitter / X Login Credential",
                  toggleKey: "twitter_login",
                  idKey: "TWITTER_CLIENT_ID",
                  secretKey: "TWITTER_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/twitter/callback`,
                },
                {
                  title: "Apple Login Credential",
                  toggleKey: "apple_login",
                  idKey: "SIGN_IN_WITH_APPLE_CLIENT_ID",
                  secretKey: "SIGN_IN_WITH_APPLE_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/apple/callback`,
                },
              ].map((provider) => (
                <Card key={provider.title} className="border-slate-200 bg-white shadow-2xs">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-black text-slate-950">{provider.title}</CardTitle>
                      <ShadcnBadge variant={isOn(provider.toggleKey) ? "success" : "secondary"}>
                        {isOn(provider.toggleKey) ? "Enabled" : "Disabled"}
                      </ShadcnBadge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ToggleSwitch
                      checked={isOn(provider.toggleKey)}
                      onChange={(v) => setField(provider.toggleKey, v ? "1" : "0")}
                      label={`Enable ${provider.title.split(" ")[0]} Sign-In`}
                    />
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Client ID</label>
                      <Input
                        value={settings[provider.idKey] || ""}
                        onChange={(e) => setField(provider.idKey, e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Client Secret</label>
                      <SecretInput
                        value={settings[provider.secretKey] || ""}
                        onChange={(v) => setField(provider.secretKey, v)}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
                      <span className="truncate font-mono text-slate-600">{provider.callback}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(provider.callback)}
                        className="inline-flex shrink-0 items-center gap-1 font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                    </div>
                    <Button
                      size="sm"
                      disabled={saving}
                      onClick={() => saveKeys([provider.toggleKey, provider.idKey, provider.secretKey])}
                    >
                      <Save className="h-4 w-4" />
                      Save {provider.title.split(" ")[0]}
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* 7. FACEBOOK INTEGRATIONS */}
          {activeTab === "facebook" && (
            <div className="grid gap-5 lg:grid-cols-3">
              {[
                {
                  title: "Facebook Messenger Chat",
                  desc: "Embed live Messenger chat widget on storefront pages.",
                  toggleKey: "facebook_chat",
                  fieldKey: "FACEBOOK_PAGE_ID",
                  fieldLabel: "Facebook Page ID",
                  placeholder: "102938475610293",
                },
                {
                  title: "Facebook Comments",
                  desc: "Enable Facebook social comment plugin on product pages.",
                  toggleKey: "facebook_comment",
                  fieldKey: "FACEBOOK_APP_ID",
                  fieldLabel: "Facebook App ID",
                  placeholder: "987654321098765",
                },
                {
                  title: "Facebook Pixel",
                  desc: "Track conversions, add-to-cart, and ad attribution events.",
                  toggleKey: "facebook_pixel",
                  fieldKey: "FACEBOOK_PIXEL_ID",
                  fieldLabel: "Facebook Pixel ID",
                  placeholder: "123456789012345",
                },
              ].map((fb) => (
                <Card key={fb.title} className="border-slate-200 bg-white shadow-2xs">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-black text-slate-950">{fb.title}</CardTitle>
                    <CardDescription className="text-xs text-slate-500">{fb.desc}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ToggleSwitch
                      checked={isOn(fb.toggleKey)}
                      onChange={(v) => setField(fb.toggleKey, v ? "1" : "0")}
                      label="Activation Status"
                    />
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{fb.fieldLabel}</label>
                      <Input
                        placeholder={fb.placeholder}
                        value={settings[fb.fieldKey] || ""}
                        onChange={(e) => setField(fb.fieldKey, e.target.value)}
                      />
                    </div>
                    <Button
                      size="sm"
                      disabled={saving}
                      onClick={() => saveKeys([fb.toggleKey, fb.fieldKey])}
                    >
                      <Save className="h-4 w-4" />
                      Save
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* 8. GOOGLE INTEGRATIONS */}
          {activeTab === "google" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="border-slate-200 bg-white shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">Google Analytics (GA4)</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Measure storefront traffic, funnel drop-off, and ecommerce events.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ToggleSwitch
                    checked={isOn("google_analytics")}
                    onChange={(v) => setField("google_analytics", v ? "1" : "0")}
                    label="Enable Google Analytics"
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Measurement / Tracking ID</label>
                    <Input
                      placeholder="G-XXXXXXXXXX"
                      value={settings.TRACKING_ID || ""}
                      onChange={(e) => setField("TRACKING_ID", e.target.value)}
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() => saveKeys(["google_analytics", "TRACKING_ID"])}
                  >
                    <Save className="h-4 w-4" />
                    Save Analytics
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">Google reCAPTCHA v3</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Protect registration and login forms against automated bots.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ToggleSwitch
                    checked={isOn("google_recaptcha")}
                    onChange={(v) => setField("google_recaptcha", v ? "1" : "0")}
                    label="Enable Google reCAPTCHA"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Site Key</label>
                      <Input
                        value={settings.CAPTCHA_KEY || ""}
                        onChange={(e) => setField("CAPTCHA_KEY", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Secret Key</label>
                      <SecretInput
                        value={settings.RECAPTCHA_SECRET_KEY || ""}
                        onChange={(v) => setField("RECAPTCHA_SECRET_KEY", v)}
                      />
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[
                      { k: "recaptcha_customer_register", label: "Customer Register" },
                      { k: "recaptcha_customer_login", label: "Customer Login" },
                      { k: "recaptcha_seller_register", label: "Seller Register" },
                    ].map((item) => (
                      <label
                        key={item.k}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={isOn(item.k)}
                          onChange={(e) => setField(item.k, e.target.checked ? "1" : "0")}
                          className="h-3.5 w-3.5 accent-[#E31824]"
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      saveKeys([
                        "google_recaptcha",
                        "CAPTCHA_KEY",
                        "RECAPTCHA_SECRET_KEY",
                        "recaptcha_customer_register",
                        "recaptcha_customer_login",
                        "recaptcha_seller_register",
                      ])
                    }
                  >
                    <Save className="h-4 w-4" />
                    Save reCAPTCHA
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">Google Map</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Enable address autocomplete and delivery pin selection at checkout.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ToggleSwitch
                    checked={isOn("google_map")}
                    onChange={(v) => setField("google_map", v ? "1" : "0")}
                    label="Enable Google Maps"
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Maps API Key</label>
                    <SecretInput
                      value={settings.MAP_API_KEY || ""}
                      onChange={(v) => setField("MAP_API_KEY", v)}
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() => saveKeys(["google_map", "MAP_API_KEY"])}
                  >
                    <Save className="h-4 w-4" />
                    Save Google Map
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-950">Google Firebase (Push)</CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Send real-time order & RFQ push notifications to web and mobile apps.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ToggleSwitch
                    checked={isOn("google_firebase")}
                    onChange={(v) => setField("google_firebase", v ? "1" : "0")}
                    label="Enable Firebase Push Notifications"
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">FCM Server Key</label>
                    <SecretInput
                      value={settings.FCM_SERVER_KEY || ""}
                      onChange={(v) => setField("FCM_SERVER_KEY", v)}
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() => saveKeys(["google_firebase", "FCM_SERVER_KEY"])}
                  >
                    <Save className="h-4 w-4" />
                    Save Firebase
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 9. GENERAL CONFIGURATION */}
          {activeTab === "general" && (
            <Card className="max-w-3xl border-slate-200 bg-white shadow-2xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-black text-slate-950">General Business Settings</CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Core identity, contact metadata, and storefront maintenance mode.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { key: "website_name", label: "Website Name" },
                    { key: "site_motto", label: "Site Motto" },
                    { key: "contact_phone", label: "Contact Phone" },
                    { key: "contact_email", label: "Contact Email" },
                    { key: "contact_address", label: "Contact Address" },
                    { key: "meta_title", label: "Default Meta Title" },
                    { key: "meta_description", label: "Default Meta Description" },
                    { key: "frontend_copyright_text", label: "Footer Copyright Text" },
                  ].map((f) => (
                    <div key={f.key}>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{f.label}</label>
                      <Input
                        value={settings[f.key] || ""}
                        onChange={(e) => setField(f.key, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
                <ToggleSwitch
                  checked={isOn("maintenance_mode")}
                  onChange={(v) => setField("maintenance_mode", v ? "1" : "0")}
                  label="Maintenance Mode"
                  description="Temporarily pause public storefront access during upgrades"
                />
                <Button
                  size="sm"
                  disabled={saving}
                  onClick={() =>
                    saveKeys([
                      "website_name",
                      "site_motto",
                      "contact_phone",
                      "contact_email",
                      "contact_address",
                      "meta_title",
                      "meta_description",
                      "frontend_copyright_text",
                      "maintenance_mode",
                    ])
                  }
                >
                  <Save className="h-4 w-4" />
                  Save General Settings
                </Button>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />}>
      <AdminSettingsHubInner />
    </Suspense>
  );
}
