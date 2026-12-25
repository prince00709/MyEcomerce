"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Building2,
  CheckCircle2,
  Coins,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Landmark,
  Percent,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

interface PaymentMethodCardData {
  key: string;
  setting_key: string;
  pm_name: string | null;
  abbr?: string;
  title: string;
  badges: string[];
  color: string;
  active: boolean;
  sandbox: boolean;
  supports_sandbox: boolean;
  sandbox_hint?: string;
  credentials: Record<string, string>;
}

interface PaymentsPayload {
  gateways: Record<string, string>;
  ksa_methods: PaymentMethodCardData[];
  other_methods: PaymentMethodCardData[];
  currencies: Array<{ id: number; name: string; symbol: string; code: string; exchange_rate: number; status: number }>;
  taxes: Array<{ id: number; name: string; tax_status: number }>;
  manual_payment_methods: Array<{ id: number; type: string; heading: string; description: string }>;
}

type PaymentTab = "methods" | "other" | "offline" | "currencies" | "vat";
const VALID_TABS: PaymentTab[] = ["methods", "other", "offline", "currencies", "vat"];

function ToggleSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label || "Toggle"}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
        checked ? "bg-emerald-500" : "bg-slate-200"
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-5.5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

const FIELD_META: Record<
  string,
  { label: string; placeholder: string; secret?: boolean; required?: boolean; helper?: string }
> = {
  SSLCOMMERZ_STORE_ID: {
    label: "SSLCommerz Store ID",
    placeholder: "your_store_id",
    required: true,
  },
  SSLCOMMERZ_STORE_PASSWD: {
    label: "SSLCommerz Store Password",
    placeholder: "your_store_password",
    secret: true,
    required: true,
  },
  BKASH_APP_KEY: {
    label: "bKash App Key",
    placeholder: "bKash Merchant App Key",
    required: true,
  },
  BKASH_APP_SECRET: {
    label: "bKash App Secret",
    placeholder: "bKash Merchant App Secret",
    secret: true,
    required: true,
  },
  NAGAD_MERCHANT_ID: {
    label: "Nagad Merchant ID",
    placeholder: "Nagad Merchant ID",
    required: true,
  },
  SAUDI_BANK_NAME: {
    label: "Bank Name (Bangladesh / International)",
    placeholder: "BRAC Bank / Dutch-Bangla Bank — Bangladesh",
    required: true,
  },
  SAUDI_BANK_BENEFICIARY: {
    label: "Beneficiary Name",
    placeholder: "MarketHub Commerce Ltd.",
    required: true,
  },
  SAUDI_BANK_IBAN: {
    label: "Routing / SWIFT / IBAN",
    placeholder: "DBBLBDDH / Routing # 090261728",
    required: true,
  },
  SAUDI_BANK_ACCOUNT_NUMBER: {
    label: "Account Number",
    placeholder: "Bank account number",
  },
  STRIPE_KEY: {
    label: "Stripe Publishable Key",
    placeholder: "pk_test_... or pk_live_...",
  },
  STRIPE_SECRET: {
    label: "Stripe Secret Key",
    placeholder: "sk_test_... or sk_live_...",
    secret: true,
  },
  PAYPAL_CLIENT_ID: {
    label: "PayPal Client ID",
    placeholder: "PayPal REST Client ID",
  },
  PAYPAL_CLIENT_SECRET: {
    label: "PayPal Client Secret",
    placeholder: "PayPal REST Secret",
    secret: true,
  },
};

function MethodIcon({ method }: { method: PaymentMethodCardData }) {
  if (method.key === "myfatoorah") return <CreditCard className="h-5 w-5 text-white" />;
  if (method.key === "tap") return <CheckCircle2 className="h-5 w-5 text-emerald-400" />;
  if (method.key === "bank_transfer") return <Landmark className="h-5 w-5 text-white" />;
  if (method.key === "cash_payment") return <Banknote className="h-5 w-5 text-white" />;
  return <span className="text-xs font-black text-white">{method.abbr || method.key.slice(0, 2).toUpperCase()}</span>;
}

function PaymentMethodCard({
  method,
  onToggle,
  onSaveCredentials,
}: {
  method: PaymentMethodCardData;
  onToggle: (key: string, next: boolean) => Promise<void>;
  onSaveCredentials: (key: string, credentials: Record<string, string>, sandbox?: boolean) => Promise<void>;
}) {
  const [formCreds, setFormCreds] = useState<Record<string, string>>(method.credentials || {});
  const [sandbox, setSandbox] = useState<boolean>(method.sandbox);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [visibleSecrets, setVisibleSecrets] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setFormCreds(method.credentials || {});
    setSandbox(method.sandbox);
  }, [method]);

  const credentialKeys = Object.keys(formCreds);
  const hasForm = credentialKeys.length > 0 || method.supports_sandbox;

  const handleToggle = async (next: boolean) => {
    setToggling(true);
    try {
      await onToggle(method.key, next);
    } finally {
      setToggling(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveCredentials(method.key, formCreds, method.supports_sandbox ? sandbox : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border bg-white shadow-2xs transition ${
        method.active ? "border-[var(--sg-border)]" : "border-[var(--sg-border)]/70 opacity-90"
      }`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--sg-border)] px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-2xs"
            style={{ backgroundColor: method.color }}
          >
            <MethodIcon method={method} />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-black text-[var(--sg-black)]">{method.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {method.badges.map((b) => (
                <span
                  key={b}
                  className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600"
                >
                  {b}
                </span>
              ))}
              {method.active ? (
                <span className="inline-flex rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  Active on Checkout
                </span>
              ) : (
                <span className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                  Hidden
                </span>
              )}
              {method.supports_sandbox && sandbox && (
                <span className="inline-flex rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-700">
                  Sandbox
                </span>
              )}
            </div>
          </div>
        </div>
        <ToggleSwitch checked={method.active} disabled={toggling} onChange={handleToggle} label={`Enable ${method.title}`} />
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        {hasForm ? (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {credentialKeys.map((fieldKey) => {
              const meta = FIELD_META[fieldKey] || { label: fieldKey.replace(/_/g, " "), placeholder: "" };
              const isSecret = Boolean(meta.secret);
              const isShown = Boolean(visibleSecrets[fieldKey]);
              return (
                <div key={fieldKey} className="grid gap-1.5 sm:grid-cols-12 sm:items-center">
                  <label className="text-xs font-bold text-[var(--sg-ink)] sm:col-span-4">{meta.label}</label>
                  <div className="relative sm:col-span-8">
                    <input
                      type={isSecret && !isShown ? "password" : "text"}
                      required={meta.required}
                      value={formCreds[fieldKey] ?? ""}
                      onChange={(e) => setFormCreds((prev) => ({ ...prev, [fieldKey]: e.target.value }))}
                      placeholder={meta.placeholder}
                      className="h-10 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/50 px-3 pe-9 text-xs font-medium text-[var(--sg-black)] outline-none transition focus:border-[var(--sg-black)] focus:bg-white"
                    />
                    {isSecret && (
                      <button
                        type="button"
                        onClick={() => setVisibleSecrets((prev) => ({ ...prev, [fieldKey]: !prev[fieldKey] }))}
                        className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[var(--sg-muted)] hover:text-[var(--sg-black)] cursor-pointer"
                        title={isShown ? "Hide secret" : "Show secret"}
                      >
                        {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {method.supports_sandbox && (
              <div className="grid gap-1.5 pt-1 sm:grid-cols-12 sm:items-start">
                <label className="text-xs font-bold text-[var(--sg-ink)] sm:col-span-4 pt-1">Sandbox Mode</label>
                <div className="sm:col-span-8 space-y-1">
                  <ToggleSwitch checked={sandbox} onChange={setSandbox} label={`${method.title} Sandbox Mode`} />
                  {method.sandbox_hint && (
                    <p className="text-[11px] leading-relaxed text-[var(--sg-muted)]">{method.sandbox_hint}</p>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#009EF7] px-4 text-xs font-extrabold text-white shadow-2xs transition hover:bg-[#0086D1] disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? "Saving..." : "Save"}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-2 text-xs leading-relaxed text-[var(--sg-muted)]">
            <p>
              {method.sandbox_hint ||
                "Toggle the switch above to immediately enable or hide this payment method on the storefront checkout page."}
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sg-surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--sg-ink)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>No API credentials required — controlled directly via toggle</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AdminPaymentsContent() {
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawTab = (searchParams.get("tab") || "methods") as PaymentTab;
  const activeTab: PaymentTab = VALID_TABS.includes(rawTab) ? rawTab : "methods";

  const [taxName, setTaxName] = useState("");
  const [currency, setCurrency] = useState({ name: "", symbol: "", code: "", exchange_rate: "1" });
  const [currencySearch, setCurrencySearch] = useState("");
  const [manual, setManual] = useState({ type: "bank_payment", heading: "", description: "" });

  const { data, isLoading } = useQuery({
    queryKey: ["admin-payments"],
    queryFn: async () => (await apiClient.get<ApiResponse<PaymentsPayload>>("/admin/payments")).data.data,
  });

  const handleTabSelect = (tab: PaymentTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`/admin/payments?${params.toString()}`, { scroll: false });
  };

  const handleToggleMethod = async (key: string, active: boolean) => {
    try {
      await apiClient.post("/admin/payments/toggle", { key, active });
      notify.success(`${key.replace(/_/g, " ")} ${active ? "enabled" : "disabled"}.`);
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const handleSaveCredentials = async (key: string, credentials: Record<string, string>, sandbox?: boolean) => {
    try {
      await apiClient.post("/admin/payments/credentials", { key, credentials, sandbox });
      notify.success("Payment credentials updated successfully.");
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading || !data) return <TableSkeleton rows={6} cols={4} />;

  const activeKsaCount = (data.ksa_methods || []).filter((m) => m.active).length;
  const sandboxCount = [...(data.ksa_methods || []), ...(data.other_methods || [])].filter(
    (m) => m.supports_sandbox && m.sandbox,
  ).length;
  const activeCurrencies = (data.currencies || []).filter((c) => c.status).length;
  const activeTaxes = (data.taxes || []).filter((t) => t.tax_status).length;

  const filteredCurrencies = (data.currencies || []).filter((c) => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
  });

  const tabs: Array<{ key: PaymentTab; label: string; icon: React.ReactNode }> = [
    { key: "methods", label: "Payment Methods", icon: <CreditCard className="h-3.5 w-3.5" /> },
    { key: "other", label: "Other Gateways", icon: <Globe className="h-3.5 w-3.5" /> },
    { key: "offline", label: "Offline Payment System", icon: <Building2 className="h-3.5 w-3.5" /> },
    { key: "currencies", label: "Currencies", icon: <Coins className="h-3.5 w-3.5" /> },
    { key: "vat", label: "VAT & Taxes", icon: <Percent className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Bangladesh & International Payment Methods"
        subtitle="Enable/disable payment methods, configure API credentials, and toggle Sandbox Mode for testing. Inactive payment methods are automatically hidden on the checkout page."
        badge={`${activeKsaCount}/${data.ksa_methods?.length || 5} Active`}
        actions={
          <>
            <button
              type="button"
              onClick={() => qc.invalidateQueries({ queryKey: ["admin-payments"] })}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-extrabold text-[var(--sg-ink)] hover:border-[var(--sg-black)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <Link
              href="/checkout"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-50 px-3.5 text-xs font-extrabold text-sky-700 transition hover:bg-sky-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Preview Checkout Page</span>
            </Link>
          </>
        }
      />

      <StatStrip
        items={[
          { label: "Active Gateways", value: `${activeKsaCount} / ${data.ksa_methods?.length || 5}`, tone: "success" },
          { label: "Gateways in Sandbox", value: sandboxCount, tone: sandboxCount > 0 ? "warning" : "default" },
          { label: "Active Currencies", value: activeCurrencies, hint: `${data.currencies?.length || 0} total` },
          { label: "Active VAT / Taxes", value: activeTaxes, hint: `${data.taxes?.length || 0} configured` },
        ]}
      />

      {/* In-page tab bar superseded by shared AdminModuleTabs */}

      {/* Tab 1: KSA Primary Payment Methods */}
      {activeTab === "methods" && (
        <div className="grid gap-5 lg:grid-cols-2">
          {(data.ksa_methods || []).map((method) => (
            <PaymentMethodCard
              key={method.key}
              method={method}
              onToggle={handleToggleMethod}
              onSaveCredentials={handleSaveCredentials}
            />
          ))}
        </div>
      )}

      {/* Tab 2: Other International Gateways */}
      {activeTab === "other" && (
        <div className="grid gap-5 lg:grid-cols-2">
          {(data.other_methods || []).map((method) => (
            <PaymentMethodCard
              key={method.key}
              method={method}
              onToggle={handleToggleMethod}
              onSaveCredentials={handleSaveCredentials}
            />
          ))}
        </div>
      )}

      {/* Tab 3: Offline / Manual Payment System */}
      {activeTab === "offline" && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-5">
          <div>
            <h2 className="text-sm font-black text-[var(--sg-black)]">Offline / Manual Bank Methods</h2>
            <p className="text-xs text-[var(--sg-muted)]">
              Add additional bank transfer, cheque, or custom offline instructions for B2B & corporate buyers.
            </p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/manual-payments", manual);
                setManual({ type: "bank_payment", heading: "", description: "" });
                notify.success("Manual payment method added.");
                qc.invalidateQueries({ queryKey: ["admin-payments"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="grid gap-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-3">
              <Select value={manual.type} onChange={(e) => setManual({ ...manual, type: e.target.value })}>
                <option value="bank_payment">Bank Transfer</option>
                <option value="custom_payment">Custom Offline</option>
                <option value="check_payment">Cheque</option>
              </Select>
            </div>
            <div className="sm:col-span-4">
              <Input
                required
                value={manual.heading}
                onChange={(e) => setManual({ ...manual, heading: e.target.value })}
                placeholder="Method Heading (e.g. SNB Corporate IBAN)"
              />
            </div>
            <div className="sm:col-span-4">
              <Input
                value={manual.description}
                onChange={(e) => setManual({ ...manual, description: e.target.value })}
                placeholder="Bank account details / transfer instructions"
              />
            </div>
            <div className="sm:col-span-1 flex items-center">
              <Button type="submit" size="sm" className="w-full">
                Add
              </Button>
            </div>
          </form>

          <div className="space-y-2.5">
            {(data.manual_payment_methods || []).map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sg-border)] p-4 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-[var(--sg-black)]">{m.heading}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {m.type.replace(/_/g, " ")}
                    </span>
                  </div>
                  <div className="mt-1 text-[var(--sg-muted)]">{m.description || "No instructions provided."}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.delete(`/admin/manual-payments/${m.id}`);
                    notify.success("Manual payment method deleted.");
                    qc.invalidateQueries({ queryKey: ["admin-payments"] });
                  }}
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            {(data.manual_payment_methods || []).length === 0 && (
              <p className="py-8 text-center text-xs text-[var(--sg-muted)]">No custom manual payment methods yet.</p>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Currencies */}
      {activeTab === "currencies" && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[var(--sg-black)]">Store Currencies ({data.currencies?.length || 0})</h2>
              <p className="text-xs text-[var(--sg-muted)]">Manage BDT (Bangladesh default) and international display currencies (USD, EUR, GBP) & exchange rates.</p>
            </div>
            <div className="relative w-64">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
              <input
                type="text"
                value={currencySearch}
                onChange={(e) => setCurrencySearch(e.target.value)}
                placeholder="Search currency..."
                className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/currencies", { ...currency, exchange_rate: Number(currency.exchange_rate) });
                setCurrency({ name: "", symbol: "", code: "", exchange_rate: "1" });
                notify.success("Currency added.");
                qc.invalidateQueries({ queryKey: ["admin-payments"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="grid gap-2 sm:grid-cols-12"
          >
            <Input
              required
              value={currency.name}
              onChange={(e) => setCurrency({ ...currency, name: e.target.value })}
              placeholder="Currency Name (e.g. UAE Dirham)"
              className="sm:col-span-4"
            />
            <Input
              required
              value={currency.code}
              onChange={(e) => setCurrency({ ...currency, code: e.target.value })}
              placeholder="Code (AED)"
              className="sm:col-span-2"
            />
            <Input
              required
              value={currency.symbol}
              onChange={(e) => setCurrency({ ...currency, symbol: e.target.value })}
              placeholder="Symbol"
              className="sm:col-span-2"
            />
            <Input
              required
              type="number"
              step="0.0001"
              value={currency.exchange_rate}
              onChange={(e) => setCurrency({ ...currency, exchange_rate: e.target.value })}
              placeholder="Rate"
              className="sm:col-span-2"
            />
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" className="w-full">
                Add Currency
              </Button>
            </div>
          </form>

          <div className="divide-y divide-[var(--sg-border)]">
            {filteredCurrencies.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <span className="font-extrabold text-[var(--sg-black)]">
                    {c.code} ({c.symbol})
                  </span>
                  <span className="ms-2 text-[var(--sg-muted)]">{c.name}</span>
                  <span className="ms-3 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                    Rate: {c.exchange_rate}
                  </span>
                </div>
                <ToggleSwitch
                  checked={Boolean(c.status)}
                  label={`Toggle ${c.code}`}
                  onChange={async () => {
                    await apiClient.post(`/admin/currencies/${c.id}/toggle`);
                    notify.success(`${c.code} status updated.`);
                    qc.invalidateQueries({ queryKey: ["admin-payments"] });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: VAT & Taxes */}
      {activeTab === "vat" && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-5">
          <div>
            <h2 className="text-sm font-black text-[var(--sg-black)]">VAT & Tax Rules ({data.taxes?.length || 0})</h2>
            <p className="text-xs text-[var(--sg-muted)]">Configure ZATCA-ready 15% VAT and product tax labels.</p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/taxes", { name: taxName });
                setTaxName("");
                notify.success("Tax added.");
                qc.invalidateQueries({ queryKey: ["admin-payments"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="flex gap-2"
          >
            <Input
              required
              value={taxName}
              onChange={(e) => setTaxName(e.target.value)}
              placeholder="Tax name (e.g. Standard VAT 15%)"
            />
            <Button type="submit" size="sm">
              Add Tax
            </Button>
          </form>
          <div className="space-y-2.5">
            {(data.taxes || []).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-xl border border-[var(--sg-border)] p-4 text-xs"
              >
                <span className="font-extrabold text-[var(--sg-black)]">{t.name}</span>
                <div className="flex items-center gap-3">
                  <ToggleSwitch
                    checked={Boolean(t.tax_status)}
                    label={`Toggle ${t.name}`}
                    onChange={async () => {
                      await apiClient.post(`/admin/taxes/${t.id}/toggle`);
                      notify.success(`${t.name} status updated.`);
                      qc.invalidateQueries({ queryKey: ["admin-payments"] });
                    }}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.delete(`/admin/taxes/${t.id}`);
                      notify.success("Tax deleted.");
                      qc.invalidateQueries({ queryKey: ["admin-payments"] });
                    }}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} cols={4} />}>
      <AdminPaymentsContent />
    </Suspense>
  );
}
