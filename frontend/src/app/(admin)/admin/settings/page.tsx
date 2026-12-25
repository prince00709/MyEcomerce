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
  Info,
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
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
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

const TAB_META: Record<
  TabId,
  {
    title: string;
    subtitle: string;
    guidelines: { title: string; body: string }[];
  }
> = {
  currency: {
    title: "Currency Configuration",
    subtitle: "Set the default store currency, price formatting rules, and exchange rates.",
    guidelines: [
      { title: "Default Currency", body: "All product base prices and order totals are stored in the default currency before conversion." },
      { title: "Exchange Rates", body: "Keep exchange rates relative to your base currency (1.0) so multi-currency storefront prices stay accurate." },
      { title: "Symbol & Decimals", body: "Choose symbol placement, decimal separator, and decimal precision to match your target market." },
      { title: "Active Visibility", body: "Only active currencies appear in the storefront currency switcher; disabled ones stay preserved for past orders." },
    ],
  },
  tax: {
    title: "VAT & Tax Configuration",
    subtitle: "Configure tax rates, VAT rules, and product tax classes for checkout and invoices.",
    guidelines: [
      { title: "Tax Classes", body: "Create reusable tax classes (e.g. Standard VAT 15%, Zero-Rated) and assign them per product." },
      { title: "Active vs Disabled", body: "Toggle a tax rule off to pause it without breaking historical invoice records." },
      { title: "Invoice Accuracy", body: "Verify your store VAT number and tax rates before publishing so generated invoices remain compliant." },
      { title: "Safe Deletion", body: "Deleting a tax class removes it from future product selection; double-check before confirming." },
    ],
  },
  smtp: {
    title: "SMTP Mail Settings",
    subtitle: "Configure outgoing mail server credentials for order alerts, OTPs, and password resets.",
    guidelines: [
      { title: "Mail Driver & Host", body: "Use SMTP or a transactional provider (Mailgun, SES, Postmark) for reliable inbox delivery." },
      { title: "Port & Encryption", body: "Port 587 pairs with TLS and port 465 pairs with SSL; mismatched encryption causes connection timeouts." },
      { title: "Sender Identity", body: "Set a verified From Address matching your domain to avoid SPF/DKIM spam filtering." },
      { title: "Send a Test Email", body: "Always run the Test Email tool after saving credentials to confirm delivery end-to-end." },
    ],
  },
  "order-configuration": {
    title: "Order Configuration",
    subtitle: "Control minimum order rules, checkout options, invoice numbering, and fulfillment behavior.",
    guidelines: [
      { title: "Minimum Order Rules", body: "Enforce minimum order amounts when needed to protect shipping and fulfillment margins." },
      { title: "Checkout Flexibility", body: "Enable guest checkout or cash-on-delivery carefully based on your fraud and return policies." },
      { title: "Order & Invoice Prefix", body: "Keep prefixes short and alphanumeric so order codes remain easy to search and reference." },
      { title: "Immediate Effect", body: "Saved order rules apply to all newly placed orders without altering existing order records." },
    ],
  },
  "file-system": {
    title: "File System & Cache Configuration",
    subtitle: "Manage media storage drivers, cloud buckets, and application cache health.",
    guidelines: [
      { title: "Storage Driver", body: "Use Local storage for single-server setups or S3/Cloudflare R2 for scalable CDN-backed media." },
      { title: "Bucket Credentials", body: "Verify region, bucket name, and public URL before switching away from local storage." },
      { title: "Cache Flushing", body: "Use Clear Cache after changing environment-level settings so updated values take effect immediately." },
      { title: "Backup First", body: "Existing uploaded files remain on their previous disk when you switch storage drivers." },
    ],
  },
  "social-logins": {
    title: "Social Media Logins",
    subtitle: "Enable OAuth sign-in providers so customers can register and log in with one click.",
    guidelines: [
      { title: "Callback URLs", body: "Copy each provider's exact redirect URI into your OAuth app console before enabling login." },
      { title: "Secret Protection", body: "Keep Client Secrets private and rotate them immediately if an admin credential is compromised." },
      { title: "Provider Toggles", body: "Only enable providers whose Client ID and Secret are verified to avoid broken login buttons." },
      { title: "HTTPS Required", body: "Production OAuth providers require HTTPS callback URLs for Google, Facebook, and Apple sign-in." },
    ],
  },
  facebook: {
    title: "Facebook Integrations",
    subtitle: "Connect Facebook Pixel, Messenger chat, and social tracking for storefront campaigns.",
    guidelines: [
      { title: "Facebook Pixel", body: "Enter your Pixel ID to track PageView, AddToCart, and Purchase events for ad optimization." },
      { title: "Messenger Chat", body: "Whitelist your storefront domain in Meta Business Suite so the chat widget loads cleanly." },
      { title: "Event Verification", body: "Use Meta Pixel Helper in your browser to confirm events fire without duplicates." },
      { title: "Toggle Anytime", body: "Disable Pixel or Chat toggles to pause scripts without losing your saved IDs." },
    ],
  },
  google: {
    title: "Google Integrations",
    subtitle: "Configure Google Analytics, reCAPTCHA protection, and Google Maps API keys.",
    guidelines: [
      { title: "Google Analytics", body: "Use a GA4 Measurement ID (G-XXXXXXXXXX) to monitor storefront traffic and conversions." },
      { title: "reCAPTCHA Keys", body: "Pair Site Key and Secret Key from the same reCAPTCHA version to prevent form lockouts." },
      { title: "Maps API Restrictions", body: "Restrict your Google Maps key by HTTP referrer in Google Cloud to prevent unauthorized usage." },
      { title: "Test After Saving", body: "Check login/checkout forms after enabling reCAPTCHA to ensure tokens validate cleanly." },
    ],
  },
  general: {
    title: "General Configuration",
    subtitle: "Manage core storefront identity, contact info, SEO metadata, and maintenance mode.",
    guidelines: [
      { title: "Brand Identity", body: "Website Name and Motto appear in browser titles, emails, and storefront headers." },
      { title: "Contact Information", body: "Keep phone, support email, and address up to date for invoices and customer trust." },
      { title: "SEO Defaults", body: "Write a clear Meta Title and Description as the fallback for pages without custom SEO tags." },
      { title: "Maintenance Mode", body: "Enable Maintenance Mode during major upgrades; admin routes remain accessible to staff." },
    ],
  },
};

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
  const [selectedCurrIds, setSelectedCurrIds] = useState<number[]>([]);
  const [togglingCurrId, setTogglingCurrId] = useState<number | null>(null);
  const [bulkCurrBusy, setBulkCurrBusy] = useState(false);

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
    const ok = await confirmAction({
      title: "Save these settings?",
      text: "The updated configuration will be applied to your store.",
      confirmButtonText: "Save changes",
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      keys.forEach((k) => {
        payload[k] = settings[k] ?? "";
      });
      const r = await apiClient.put("/admin/settings", { settings: payload });
      await notifySuccess(r.data.message || "Settings saved successfully.");
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    void notifySuccess("Copied to clipboard.");
  };

  const switchTab = (id: TabId) => {
    router.replace(`/admin/settings?tab=${id}`, { scroll: false });
  };

  const appUrl = data?.system?.app_url || "http://localhost:3000";
  const tabMeta = TAB_META[activeTab];
  const headerBadge =
    activeTab === "currency"
      ? data?.currencies?.length
      : activeTab === "tax"
        ? data?.taxes?.length
        : undefined;

  return (
    <div className="space-y-6 pb-12">
      <AdminPageHeader
        title={tabMeta.title}
        subtitle={tabMeta.subtitle}
        badge={headerBadge}
        actions={
          <button
            type="button"
            onClick={async () => {
              const ok = await confirmAction({
                title: "Clear application cache?",
                text: "This flushes cached config, routes, and views so new settings take effect.",
                confirmButtonText: "Clear Cache",
              });
              if (!ok) return;
              try {
                const r = await apiClient.post("/admin/system/clear-cache");
                await notifySuccess(r.data.message || "Cache cleared.");
              } catch (err) {
                await notifyError(getApiErrorMessage(err));
              }
            }}
            className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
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
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  { label: "Total", value: String(data?.currencies?.length ?? 0), hint: "Configured currencies", tone: "var(--admin-dark)" },
                  { label: "Active", value: String((data?.currencies || []).filter((c) => c.status).length), hint: "Visible on storefront", tone: "var(--admin-success)" },
                  {
                    label: "Default",
                    value:
                      (data?.currencies || []).find((c) => String(c.id) === String(settings.system_default_currency))?.code ||
                      "BDT",
                    hint: "Base store currency",
                    tone: "var(--admin-warning)",
                  },
                  { label: "Decimals", value: settings.no_of_decimals || "2", hint: "Price precision", tone: "var(--admin-accent-strong)" },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 shadow-[var(--admin-shadow)]"
                  >
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
                      <span className="h-2 w-2 rounded-full" style={{ background: card.tone }} />
                      {card.label}
                    </div>
                    <div className="mt-2 truncate text-2xl font-bold text-[var(--admin-ink)]">{card.value}</div>
                    <div className="mt-0.5 text-xs text-[var(--admin-muted)]">{card.hint}</div>
                  </div>
                ))}
              </div>
              <div className="grid gap-5 lg:grid-cols-12">
                <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-emerald-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-6">
                  <CardHeader
                    className="border-b border-emerald-100/80 pb-3.5"
                    style={{ background: "linear-gradient(135deg, rgba(5, 150, 105, 0.11) 0%, rgba(13, 148, 136, 0.03) 65%, transparent 100%)" }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-emerald-500 to-teal-500" />
                      <CardTitle className="text-sm font-black text-slate-950">
                        System Default Currency & Formatting
                      </CardTitle>
                    </div>
                    <CardDescription className="text-xs text-slate-500">
                      Configure the primary currency and how prices are displayed across the storefront.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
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
                  <CardContent className="pt-5">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const ok = await confirmAction({
                          title: `Add ${newCurr.name || "currency"}?`,
                          text: `Currency ${newCurr.code || ""} will be added with an exchange rate of ${newCurr.exchange_rate || 1}.`,
                          confirmButtonText: "Add currency",
                          icon: "question",
                        });
                        if (!ok) return;
                        try {
                          await apiClient.post("/admin/currencies", {
                            ...newCurr,
                            exchange_rate: Number(newCurr.exchange_rate) || 1,
                          });
                          setNewCurr({ name: "", symbol: "", code: "", exchange_rate: "1" });
                          await notifySuccess("Currency added.");
                          qc.invalidateQueries({ queryKey: ["admin-settings"] });
                        } catch (err) {
                          await notifyError(getApiErrorMessage(err));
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

              <Card className="admin-card admin-table-card admin-follow border-cyan-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] overflow-hidden">
                <CardHeader
                  className="flex flex-col gap-3 border-b border-cyan-100/80 pb-3.5 sm:flex-row sm:items-center sm:justify-between"
                  style={{ background: "linear-gradient(135deg, rgba(2, 132, 199, 0.09) 0%, rgba(5, 150, 105, 0.03) 65%, transparent 100%)" }}
                >
                  <div>
                    <CardTitle className="text-sm font-black text-[var(--admin-ink)]">All Currencies</CardTitle>
                    <CardDescription className="text-xs text-[var(--admin-muted)]">
                      Toggle individual currencies or select multiple to activate/deactivate in bulk.
                    </CardDescription>
                  </div>
                  {selectedCurrIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-accent-strong)]">
                        {selectedCurrIds.length} selected
                      </span>
                      <button
                        type="button"
                        disabled={bulkCurrBusy}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: `Activate ${selectedCurrIds.length} currencies?`,
                            text: "Selected currencies will become active on the storefront.",
                            confirmButtonText: "Activate",
                          });
                          if (!ok) return;
                          setBulkCurrBusy(true);
                          try {
                            await apiClient.post("/admin/currencies/bulk-status", {
                              ids: selectedCurrIds,
                              status: true,
                            });
                            qc.setQueryData<SettingsPayload | undefined>(["admin-settings"], (prev) =>
                              prev
                                ? {
                                    ...prev,
                                    currencies: prev.currencies.map((item) =>
                                      selectedCurrIds.includes(item.id) ? { ...item, status: 1 } : item
                                    ),
                                  }
                                : prev
                            );
                            setSelectedCurrIds([]);
                            await notifySuccess("Selected currencies activated.");
                            qc.invalidateQueries({ queryKey: ["admin-settings"] });
                          } catch (err) {
                            await notifyError(getApiErrorMessage(err));
                          } finally {
                            setBulkCurrBusy(false);
                          }
                        }}
                        className="inline-flex h-8 items-center rounded-full bg-emerald-600 px-3 text-[11px] font-bold text-white transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
                      >
                        Activate Selected
                      </button>
                      <button
                        type="button"
                        disabled={bulkCurrBusy}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: `Deactivate ${selectedCurrIds.length} currencies?`,
                            text: "Selected currencies will be hidden from the storefront currency switcher.",
                            confirmButtonText: "Deactivate",
                            danger: true,
                          });
                          if (!ok) return;
                          setBulkCurrBusy(true);
                          try {
                            await apiClient.post("/admin/currencies/bulk-status", {
                              ids: selectedCurrIds,
                              status: false,
                            });
                            qc.setQueryData<SettingsPayload | undefined>(["admin-settings"], (prev) =>
                              prev
                                ? {
                                    ...prev,
                                    currencies: prev.currencies.map((item) =>
                                      selectedCurrIds.includes(item.id) ? { ...item, status: 0 } : item
                                    ),
                                  }
                                : prev
                            );
                            setSelectedCurrIds([]);
                            await notifySuccess("Selected currencies deactivated.");
                            qc.invalidateQueries({ queryKey: ["admin-settings"] });
                          } catch (err) {
                            await notifyError(getApiErrorMessage(err));
                          } finally {
                            setBulkCurrBusy(false);
                          }
                        }}
                        className="inline-flex h-8 items-center rounded-full bg-rose-600 px-3 text-[11px] font-bold text-white transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
                      >
                        Deactivate Selected
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCurrIds([])}
                        className="admin-cancel-btn-neutral inline-flex h-8 items-center rounded-full px-3 text-[11px] font-bold cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-y border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[11px] font-extrabold uppercase text-[var(--admin-muted)]">
                        <tr>
                          <th className="w-10 px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label="Select all currencies"
                              checked={
                                (data?.currencies || []).length > 0 &&
                                selectedCurrIds.length === (data?.currencies || []).length
                              }
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedCurrIds((data?.currencies || []).map((item) => item.id));
                                } else {
                                  setSelectedCurrIds([]);
                                }
                              }}
                              className="h-4 w-4 cursor-pointer accent-[var(--admin-accent-strong)]"
                            />
                          </th>
                          <th className="px-5 py-3">Currency Name</th>
                          <th className="px-5 py-3">Symbol</th>
                          <th className="px-5 py-3">Code</th>
                          <th className="px-5 py-3">Exchange Rate</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Edit Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--admin-line)]">
                        {(data?.currencies || []).map((c) => {
                          const checked = selectedCurrIds.includes(c.id);
                          const active = Number(c.status) === 1;
                          return (
                          <tr key={c.id} className="hover:bg-[var(--admin-accent-soft)]">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                aria-label={`Select ${c.name}`}
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedCurrIds((prev) =>
                                    e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                                  );
                                }}
                                className="h-4 w-4 cursor-pointer accent-[var(--admin-accent-strong)]"
                              />
                            </td>
                            <td className="px-5 py-3 font-bold text-[var(--admin-ink)]">{c.name}</td>
                            <td className="px-5 py-3 font-mono font-bold text-[var(--admin-ink)]">{c.symbol}</td>
                            <td className="px-5 py-3 font-mono font-bold uppercase text-[var(--admin-muted)]">{c.code}</td>
                            <td className="px-5 py-3 tabular-nums font-bold text-[var(--admin-ink)]">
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
                                      const ok = await confirmAction({
                                        title: `Update ${c.name} exchange rate?`,
                                        text: `The new rate will be ${Number(editCurrRate) || c.exchange_rate}.`,
                                        confirmButtonText: "Update rate",
                                        icon: "question",
                                      });
                                      if (!ok) return;
                                      try {
                                        await apiClient.put(`/admin/currencies/${c.id}`, {
                                          name: c.name,
                                          symbol: c.symbol,
                                          code: c.code,
                                          exchange_rate: Number(editCurrRate) || c.exchange_rate,
                                        });
                                        setEditingCurrId(null);
                                        await notifySuccess("Exchange rate updated.");
                                        qc.invalidateQueries({ queryKey: ["admin-settings"] });
                                      } catch (err) {
                                        await notifyError(getApiErrorMessage(err));
                                      }
                                    }}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </Button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCurrId(null)}
                                    className="admin-cancel-btn inline-flex h-8 items-center rounded-lg px-2.5 text-[11px] font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                c.exchange_rate
                              )}
                            </td>
                            <td className="px-5 py-3">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={active}
                                aria-label={`Toggle ${c.name} status`}
                                disabled={togglingCurrId === c.id}
                                onClick={async () => {
                                  const ok = await confirmAction({
                                    title: active ? `Deactivate ${c.name}?` : `Activate ${c.name}?`,
                                    text: active
                                      ? `${c.name} will be hidden from the storefront.`
                                      : `${c.name} will be available on the storefront.`,
                                    confirmButtonText: active ? "Deactivate" : "Activate",
                                    icon: active ? "warning" : "question",
                                    danger: active,
                                  });
                                  if (!ok) return;
                                  setTogglingCurrId(c.id);
                                  try {
                                    const res = await apiClient.post(`/admin/currencies/${c.id}/toggle`);
                                    const nextStatus = res.data?.data?.status ?? (active ? 0 : 1);
                                    qc.setQueryData<SettingsPayload | undefined>(["admin-settings"], (prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            currencies: prev.currencies.map((item) =>
                                              item.id === c.id ? { ...item, status: Number(nextStatus) } : item
                                            ),
                                          }
                                        : prev
                                    );
                                    await notifySuccess(
                                      Number(nextStatus) === 1
                                        ? `${c.name} activated.`
                                        : `${c.name} deactivated.`
                                    );
                                    qc.invalidateQueries({ queryKey: ["admin-settings"] });
                                  } catch (err) {
                                    await notifyError(getApiErrorMessage(err));
                                  } finally {
                                    setTogglingCurrId(null);
                                  }
                                }}
                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                                  active ? "bg-[var(--admin-success)]" : "bg-[var(--admin-line)]"
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                                    active ? "translate-x-[18px] rtl:-translate-x-[18px]" : "translate-x-[3px] rtl:-translate-x-[3px]"
                                  }`}
                                />
                              </button>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                title="Edit exchange rate"
                                onClick={() => {
                                  setEditingCurrId(c.id);
                                  setEditCurrRate(String(c.exchange_rate));
                                }}
                                className="admin-action-label admin-action-edit"
                              >
                                Update Rate
                              </button>
                            </td>
                          </tr>
                          );
                        })}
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
              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-indigo-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-5">
                <CardHeader
                  className="border-b border-indigo-100/80 pb-3.5"
                  style={{ background: "linear-gradient(135deg, rgba(79, 70, 229, 0.11) 0%, rgba(37, 99, 235, 0.03) 65%, transparent 100%)" }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-indigo-600 to-blue-500" />
                    <CardTitle className="text-sm font-black text-slate-950">Default VAT Configuration</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Configure KSA 15% VAT rate and tax-inclusive pricing behavior.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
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

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-amber-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-7">
                <CardHeader
                  className="border-b border-amber-100/80 pb-3.5"
                  style={{ background: "linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(234, 88, 12, 0.03) 65%, transparent 100%)" }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-amber-500 to-orange-500" />
                    <CardTitle className="text-sm font-black text-slate-950">Tax Types & Rules</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Add or toggle tax classes assignable to products.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newTaxName.trim()) return;
                      const ok = await confirmAction({
                        title: `Add tax "${newTaxName.trim()}"?`,
                        text: "This tax class will be available for product configuration.",
                        confirmButtonText: "Add tax",
                        icon: "question",
                      });
                      if (!ok) return;
                      try {
                        await apiClient.post("/admin/taxes", { name: newTaxName.trim() });
                        setNewTaxName("");
                        await notifySuccess("Tax added.");
                        qc.invalidateQueries({ queryKey: ["admin-settings"] });
                      } catch (err) {
                        await notifyError(getApiErrorMessage(err));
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
                                const ok = await confirmAction({
                                  title: tax.tax_status ? `Disable "${tax.name}"?` : `Enable "${tax.name}"?`,
                                  text: tax.tax_status
                                    ? "This tax class will be disabled for new product configuration."
                                    : "This tax class will be active for new product configuration.",
                                  confirmButtonText: tax.tax_status ? "Disable" : "Enable",
                                  icon: tax.tax_status ? "warning" : "question",
                                  danger: Boolean(tax.tax_status),
                                });
                                if (!ok) return;
                                try {
                                  await apiClient.post(`/admin/taxes/${tax.id}/toggle`);
                                  await notifySuccess("Tax status updated.");
                                  qc.invalidateQueries({ queryKey: ["admin-settings"] });
                                } catch (err) {
                                  await notifyError(getApiErrorMessage(err));
                                }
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
                              title="Delete tax"
                              aria-label={`Delete ${tax.name}`}
                              onClick={async () => {
                                const ok = await confirmAction({
                                  title: `Delete "${tax.name}"?`,
                                  text: "This tax class will be removed from future product configuration.",
                                  confirmButtonText: "Delete",
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiClient.delete(`/admin/taxes/${tax.id}`);
                                  await notifySuccess("Tax deleted.");
                                  qc.invalidateQueries({ queryKey: ["admin-settings"] });
                                } catch (err) {
                                  await notifyError(getApiErrorMessage(err));
                                }
                              }}
                              className="admin-action admin-action-delete"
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
              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-sky-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-8">
                <CardHeader
                  className="border-b border-sky-100/80 pb-3.5"
                  style={{ background: "linear-gradient(135deg, rgba(2, 132, 199, 0.11) 0%, rgba(79, 70, 229, 0.03) 65%, transparent 100%)" }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sky-500 to-indigo-600" />
                    <CardTitle className="text-sm font-black text-slate-950">SMTP Mail Configuration</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Configure outgoing transactional email server credentials for orders, RFQs, and OTPs.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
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
                        placeholder="noreply@markethub.com"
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
                        placeholder="noreply@markethub.com"
                        value={settings.mail_from_address || ""}
                        onChange={(e) => setField("mail_from_address", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Mail From Name</label>
                      <Input
                        placeholder="MarketHub"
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

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-emerald-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-4">
                <CardHeader
                  className="border-b border-emerald-100/80 pb-3.5"
                  style={{ background: "linear-gradient(135deg, rgba(5, 150, 105, 0.11) 0%, rgba(13, 148, 136, 0.03) 65%, transparent 100%)" }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-emerald-500 to-teal-500" />
                    <CardTitle className="text-sm font-black text-slate-950">Send Test Email</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Verify your active mail configuration by sending a test message.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <Input
                    type="email"
                    placeholder="admin@markethub.com"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                  />
                  <button
                    type="button"
                    disabled={testingSmtp || !testEmail.trim()}
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "Send test email?",
                        text: `A test email will be sent to ${testEmail.trim()}.`,
                        confirmButtonText: "Send test email",
                        icon: "question",
                      });
                      if (!ok) return;
                      setTestingSmtp(true);
                      try {
                        const r = await apiClient.post("/admin/settings/test-smtp", { email: testEmail.trim() });
                        await notifySuccess(r.data.message || "Test email sent.");
                      } catch (err) {
                        await notifyError(getApiErrorMessage(err));
                      } finally {
                        setTestingSmtp(false);
                      }
                    }}
                    className="admin-accent-btn inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold shadow-sm transition hover:brightness-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {testingSmtp ? "Sending..." : "Send Test Email"}
                  </button>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 4. ORDER CONFIGURATION */}
          {activeTab === "order-configuration" && (
            <Card className="admin-card admin-follow max-w-3xl overflow-hidden rounded-2xl border-orange-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
              <CardHeader
                className="border-b border-orange-100/80 pb-3.5"
                style={{ background: "linear-gradient(135deg, rgba(234, 88, 12, 0.11) 0%, rgba(245, 158, 11, 0.03) 65%, transparent 100%)" }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-orange-500 to-amber-500" />
                  <CardTitle className="text-sm font-black text-slate-950">Order Configuration</CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-500">
                  Control minimum order thresholds, guest checkout, and order numbering rules.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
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
                <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-cyan-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-7">
                  <CardHeader
                    className="border-b border-cyan-100/80 pb-3.5"
                    style={{ background: "linear-gradient(135deg, rgba(8, 145, 178, 0.11) 0%, rgba(2, 132, 199, 0.03) 65%, transparent 100%)" }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-cyan-500 to-sky-600" />
                      <CardTitle className="text-sm font-black text-slate-950">
                        S3 File System Configuration
                      </CardTitle>
                    </div>
                    <CardDescription className="text-xs text-slate-500">
                      Switch between local public storage and Amazon S3 / S3-compatible object storage.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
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
                          placeholder="https://cdn.markethub.com"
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

                <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-rose-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-5">
                  <CardHeader
                    className="border-b border-rose-100/80 pb-3.5"
                    style={{ background: "linear-gradient(135deg, rgba(225, 29, 72, 0.11) 0%, rgba(220, 38, 38, 0.03) 65%, transparent 100%)" }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-rose-500 to-red-600" />
                      <CardTitle className="text-sm font-black text-slate-950">
                        Cache & Session Configuration
                      </CardTitle>
                    </div>
                    <CardDescription className="text-xs text-slate-500">
                      Configure file or Redis caching for high-traffic catalog and search lookups.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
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
                  id: "google",
                  name: "Google",
                  title: "Google Login",
                  subtitle: "Sign in with Google OAuth 2.0",
                  toggleKey: "google_login",
                  idKey: "GOOGLE_CLIENT_ID",
                  secretKey: "GOOGLE_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/google/callback`,
                  topBar: "linear-gradient(90deg, #4285F4 0%, #EA4335 35%, #FBBC05 70%, #34A853 100%)",
                  headerBg: "rgba(66, 133, 244, 0.07)",
                  badgeBg: "#FFFFFF",
                  badgeBorder: "1px solid rgba(66, 133, 244, 0.25)",
                  btnBg: "#4285F4",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
                      <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-1 2.3-2 3v2.5h3.3c1.9-1.8 3-4.4 3-7.3z" />
                      <path fill="#34A853" d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.6C4.5 19.7 8 22 12 22z" />
                      <path fill="#FBBC05" d="M6.2 13.7c-.2-.6-.3-1.1-.3-1.7s.1-1.2.3-1.7V7.7H2.8C2.1 9 1.8 10.5 1.8 12s.4 3 1 4.3l3.4-2.6z" />
                      <path fill="#EA4335" d="M12 5.9c1.5 0 2.9.5 3.9 1.5l2.9-2.9C17.1 2.9 14.8 2 12 2 8 2 4.5 4.3 2.8 7.7l3.4 2.6C7 7.7 9.3 5.9 12 5.9z" />
                    </svg>
                  ),
                },
                {
                  id: "facebook",
                  name: "Facebook",
                  title: "Facebook Login",
                  subtitle: "Meta OAuth social authentication",
                  toggleKey: "facebook_login",
                  idKey: "FACEBOOK_CLIENT_ID",
                  secretKey: "FACEBOOK_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/facebook/callback`,
                  topBar: "linear-gradient(90deg, #1877F2 0%, #0C5DC7 100%)",
                  headerBg: "rgba(24, 119, 242, 0.08)",
                  badgeBg: "#1877F2",
                  badgeBorder: "none",
                  btnBg: "#1877F2",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white" aria-hidden>
                      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                    </svg>
                  ),
                },
                {
                  id: "twitter",
                  name: "X",
                  title: "X (Twitter) Login",
                  subtitle: "Sign in with X OAuth 2.0",
                  toggleKey: "twitter_login",
                  idKey: "TWITTER_CLIENT_ID",
                  secretKey: "TWITTER_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/twitter/callback`,
                  topBar: "linear-gradient(90deg, #0F1419 0%, #334155 100%)",
                  headerBg: "rgba(15, 20, 25, 0.06)",
                  badgeBg: "#0F1419",
                  badgeBorder: "none",
                  btnBg: "#0F1419",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white" aria-hidden>
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  ),
                },
                {
                  id: "apple",
                  name: "Apple",
                  title: "Sign in with Apple",
                  subtitle: "Privacy-first Apple ID authentication",
                  toggleKey: "apple_login",
                  idKey: "SIGN_IN_WITH_APPLE_CLIENT_ID",
                  secretKey: "SIGN_IN_WITH_APPLE_CLIENT_SECRET",
                  callback: `${appUrl}/social-login/apple/callback`,
                  topBar: "linear-gradient(90deg, #111111 0%, #52525B 55%, #111111 100%)",
                  headerBg: "linear-gradient(135deg, rgba(17,17,17,0.06), rgba(148,163,184,0.12))",
                  badgeBg: "#111111",
                  badgeBorder: "none",
                  btnBg: "#111111",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white" aria-hidden>
                      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                    </svg>
                  ),
                },
              ].map((provider) => (
                <Card
                  key={provider.id}
                  className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]"
                >
                  <CardHeader className="border-b border-black/5 pb-3.5" style={{ background: `linear-gradient(135deg, ${provider.headerBg} 0%, transparent 100%)` }}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm"
                          style={{ background: provider.badgeBg, border: provider.badgeBorder }}
                        >
                          {provider.icon}
                        </span>
                        <div>
                          <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{provider.title}</CardTitle>
                          <CardDescription className="text-[11px] text-[var(--admin-muted)]">{provider.subtitle}</CardDescription>
                        </div>
                      </div>
                      <ShadcnBadge variant={isOn(provider.toggleKey) ? "success" : "secondary"}>
                        {isOn(provider.toggleKey) ? "Enabled" : "Disabled"}
                      </ShadcnBadge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
                    <ToggleSwitch
                      checked={isOn(provider.toggleKey)}
                      onChange={(v) => setField(provider.toggleKey, v ? "1" : "0")}
                      label={`Enable ${provider.name} Sign-In`}
                    />
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">Client ID</label>
                      <Input
                        value={settings[provider.idKey] || ""}
                        onChange={(e) => setField(provider.idKey, e.target.value)}
                        placeholder={`Enter ${provider.name} Client ID`}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">Client Secret</label>
                      <SecretInput
                        value={settings[provider.secretKey] || ""}
                        onChange={(v) => setField(provider.secretKey, v)}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-3 py-2 text-[11px]">
                      <span className="truncate font-mono text-[var(--admin-muted)]">{provider.callback}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(provider.callback)}
                        className="admin-action-label admin-action-copy shrink-0"
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => saveKeys([provider.toggleKey, provider.idKey, provider.secretKey])}
                      style={{ background: provider.btnBg }}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save {provider.name} Credentials
                    </button>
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
                  id: "messenger",
                  title: "Facebook Messenger Chat",
                  desc: "Embed live Messenger chat widget on storefront pages.",
                  toggleKey: "facebook_chat",
                  fieldKey: "FACEBOOK_PAGE_ID",
                  fieldLabel: "Facebook Page ID",
                  placeholder: "102938475610293",
                  topBar: "linear-gradient(90deg, #00B2FF 0%, #006AFF 50%, #A033FF 100%)",
                  headerBg: "rgba(0, 106, 255, 0.08)",
                  badgeBg: "linear-gradient(135deg, #00B2FF, #006AFF, #A033FF)",
                  btnBg: "linear-gradient(90deg, #006AFF, #A033FF)",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white" aria-hidden>
                      <path d="M12 2C6.477 2 2 6.145 2 11.259c0 2.913 1.454 5.512 3.726 7.21V22l3.405-1.869c.909.252 1.871.388 2.869.388 5.523 0 10-4.145 10-9.259C22 6.145 17.523 2 12 2zm1.003 12.463-2.547-2.716-4.969 2.716 5.466-5.802 2.61 2.716 4.906-2.716-5.466 5.802z" />
                    </svg>
                  ),
                },
                {
                  id: "comments",
                  title: "Facebook Comments",
                  desc: "Enable Facebook social comment plugin on product pages.",
                  toggleKey: "facebook_comment",
                  fieldKey: "FACEBOOK_APP_ID",
                  fieldLabel: "Facebook App ID",
                  placeholder: "987654321098765",
                  topBar: "linear-gradient(90deg, #1877F2 0%, #3B82F6 100%)",
                  headerBg: "rgba(24, 119, 242, 0.08)",
                  badgeBg: "#1877F2",
                  btnBg: "#1877F2",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white" aria-hidden>
                      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                    </svg>
                  ),
                },
                {
                  id: "pixel",
                  title: "Meta / Facebook Pixel",
                  desc: "Track conversions, add-to-cart, and ad attribution events.",
                  toggleKey: "facebook_pixel",
                  fieldKey: "FACEBOOK_PIXEL_ID",
                  fieldLabel: "Facebook Pixel ID",
                  placeholder: "123456789012345",
                  topBar: "linear-gradient(90deg, #0668E1 0%, #4F46E5 100%)",
                  headerBg: "rgba(6, 104, 225, 0.08)",
                  badgeBg: "#0668E1",
                  btnBg: "#0668E1",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M3 17l6-6 4 4 8-8" />
                      <path d="M17 7h4v4" />
                    </svg>
                  ),
                },
              ].map((fb) => (
                <Card
                  key={fb.id}
                  className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]"
                >
                  <CardHeader className="border-b border-black/5 pb-3.5" style={{ background: `linear-gradient(135deg, ${fb.headerBg} 0%, transparent 100%)` }}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm"
                          style={{ background: fb.badgeBg }}
                        >
                          {fb.icon}
                        </span>
                        <div>
                          <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{fb.title}</CardTitle>
                          <CardDescription className="text-[11px] text-[var(--admin-muted)]">{fb.desc}</CardDescription>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
                    <ToggleSwitch
                      checked={isOn(fb.toggleKey)}
                      onChange={(v) => setField(fb.toggleKey, v ? "1" : "0")}
                      label="Activation Status"
                    />
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{fb.fieldLabel}</label>
                      <Input
                        placeholder={fb.placeholder}
                        value={settings[fb.fieldKey] || ""}
                        onChange={(e) => setField(fb.fieldKey, e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => saveKeys([fb.toggleKey, fb.fieldKey])}
                      style={{ background: fb.btnBg }}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save {fb.title.split(" ")[1] || "Settings"}
                    </button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* 8. GOOGLE INTEGRATIONS */}
          {activeTab === "google" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                <CardHeader className="border-b border-amber-100/80 pb-3.5" style={{ background: "linear-gradient(135deg, rgba(249, 171, 0, 0.12) 0%, transparent 100%)" }}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E37400] shadow-sm">
                        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white" aria-hidden>
                          <rect x="4" y="13" width="3.5" height="7" rx="1.5" />
                          <rect x="10.25" y="8" width="3.5" height="12" rx="1.5" />
                          <rect x="16.5" y="4" width="3.5" height="16" rx="1.5" />
                        </svg>
                      </span>
                      <div>
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">Google Analytics (GA4)</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          Measure storefront traffic, funnel drop-off, and ecommerce events.
                        </CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_analytics") ? "success" : "secondary"}>
                      {isOn("google_analytics") ? "Active" : "Off"}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_analytics")}
                    onChange={(v) => setField("google_analytics", v ? "1" : "0")}
                    label="Enable Google Analytics"
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">Measurement / Tracking ID</label>
                    <Input
                      placeholder="G-XXXXXXXXXX"
                      value={settings.TRACKING_ID || ""}
                      onChange={(e) => setField("TRACKING_ID", e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveKeys(["google_analytics", "TRACKING_ID"])}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#E37400] px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Analytics
                  </button>
                </CardContent>
              </Card>

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                <CardHeader className="border-b border-blue-100/80 pb-3.5" style={{ background: "linear-gradient(135deg, rgba(66, 133, 244, 0.11) 0%, transparent 100%)" }}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4285F4] shadow-sm">
                        <ShieldCheck className="h-5 w-5 text-white" />
                      </span>
                      <div>
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">Google reCAPTCHA v3</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          Protect registration and login forms against automated bots.
                        </CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_recaptcha") ? "success" : "secondary"}>
                      {isOn("google_recaptcha") ? "Active" : "Off"}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_recaptcha")}
                    onChange={(v) => setField("google_recaptcha", v ? "1" : "0")}
                    label="Enable Google reCAPTCHA"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">Site Key</label>
                      <Input
                        value={settings.CAPTCHA_KEY || ""}
                        onChange={(e) => setField("CAPTCHA_KEY", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">Secret Key</label>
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
                        className="flex items-center gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-3 py-2 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={isOn(item.k)}
                          onChange={(e) => setField(item.k, e.target.checked ? "1" : "0")}
                          className="h-3.5 w-3.5 accent-[#4285F4]"
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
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
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#4285F4] px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save reCAPTCHA
                  </button>
                </CardContent>
              </Card>

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                <CardHeader className="border-b border-emerald-100/80 pb-3.5" style={{ background: "linear-gradient(135deg, rgba(52, 168, 83, 0.11) 0%, transparent 100%)" }}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#34A853] shadow-sm">
                        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white" aria-hidden>
                          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
                        </svg>
                      </span>
                      <div>
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">Google Maps</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          Enable address autocomplete and delivery pin selection at checkout.
                        </CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_map") ? "success" : "secondary"}>
                      {isOn("google_map") ? "Active" : "Off"}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_map")}
                    onChange={(v) => setField("google_map", v ? "1" : "0")}
                    label="Enable Google Maps"
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">Maps API Key</label>
                    <SecretInput
                      value={settings.MAP_API_KEY || ""}
                      onChange={(v) => setField("MAP_API_KEY", v)}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveKeys(["google_map", "MAP_API_KEY"])}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#34A853] px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Google Maps
                  </button>
                </CardContent>
              </Card>

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                <CardHeader className="border-b border-orange-100/80 pb-3.5" style={{ background: "linear-gradient(135deg, rgba(255, 202, 40, 0.14) 0%, transparent 100%)" }}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F57C00] shadow-sm">
                        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white" aria-hidden>
                          <path d="M5.5 18.5 8 4l3.5 6.5L15 7l3.5 11.5L12 22l-6.5-3.5z" />
                        </svg>
                      </span>
                      <div>
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">Google Firebase (FCM Push)</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          Send real-time order &amp; RFQ push notifications to web and mobile apps.
                        </CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_firebase") ? "success" : "secondary"}>
                      {isOn("google_firebase") ? "Active" : "Off"}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_firebase")}
                    onChange={(v) => setField("google_firebase", v ? "1" : "0")}
                    label="Enable Firebase Push Notifications"
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">FCM Server Key</label>
                    <SecretInput
                      value={settings.FCM_SERVER_KEY || ""}
                      onChange={(v) => setField("FCM_SERVER_KEY", v)}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveKeys(["google_firebase", "FCM_SERVER_KEY"])}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#F57C00] px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Firebase
                  </button>
                </CardContent>
              </Card>
            </div>
          )}

          {/* 9. GENERAL CONFIGURATION */}
          {activeTab === "general" && (
            <Card className="admin-card admin-follow max-w-3xl overflow-hidden rounded-2xl border-violet-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
              <CardHeader
                className="border-b border-violet-100/80 pb-3.5"
                style={{ background: "linear-gradient(135deg, rgba(124, 58, 237, 0.11) 0%, rgba(79, 70, 229, 0.03) 65%, transparent 100%)" }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-violet-600 to-indigo-500" />
                  <CardTitle className="text-sm font-black text-slate-950">General Business Settings</CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-500">
                  Core identity, contact metadata, and storefront maintenance mode.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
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

          {/* Shared per-tab Configuration Guidelines (same design as Languages) */}
          <section className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-[var(--admin-shadow)]">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
                <Info className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">Configuration Guidelines</h2>
                <p className="text-xs text-[var(--admin-muted)]">{tabMeta.subtitle}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {tabMeta.guidelines.map((g) => (
                <div key={g.title} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
                  <div className="text-xs font-bold text-[var(--admin-ink)]">{g.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">{g.body}</p>
                </div>
              ))}
            </div>
          </section>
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
