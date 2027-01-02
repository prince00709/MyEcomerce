"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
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
  Database,
  Search,
  CheckCircle2,
  ChevronRight,
  AlertTriangle,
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
import { useApp } from "@/providers/AppProviders";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShadcnBadge } from "@/components/ui/shadcn-badge";
import { Button, Input } from "@/components/ui/primitives";
import { SecretInput as BaseSecretInput } from "@/components/ui/SecretInput";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { ClearCacheOverlay, type ClearCacheResult } from "@/components/admin/ClearCacheOverlay";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

type TabId =
  | "currency"
  | "tax"
  | "smtp"
  | "order-configuration"
  | "file-system"
  | "database-migrations"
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
    get title() { return tr("Currency Configuration"); },
    get subtitle() { return tr("Set the default store currency, price formatting rules, and exchange rates."); },
    guidelines: [
      { get title() { return tr("Default Currency"); }, get body() { return tr("All product base prices and order totals are stored in the default currency before conversion."); } },
      { get title() { return tr("Exchange Rates"); }, get body() { return tr("Keep exchange rates relative to your base currency (1.0) so multi-currency storefront prices stay accurate."); } },
      { get title() { return tr("Symbol & Decimals"); }, get body() { return tr("Choose symbol placement, decimal separator, and decimal precision to match your target market."); } },
      { get title() { return tr("Active Visibility"); }, get body() { return tr("Only active currencies appear in the storefront currency switcher; disabled ones stay preserved for past orders."); } },
    ],
  },
  tax: {
    get title() { return tr("VAT & Tax Configuration"); },
    get subtitle() { return tr("Configure tax rates, VAT rules, and product tax classes for checkout and invoices."); },
    guidelines: [
      { get title() { return tr("Tax Classes"); }, get body() { return tr("Create reusable tax classes (e.g. Standard VAT 15%, Zero-Rated) and assign them per product."); } },
      { get title() { return tr("Active vs Disabled"); }, get body() { return tr("Toggle a tax rule off to pause it without breaking historical invoice records."); } },
      { get title() { return tr("Invoice Accuracy"); }, get body() { return tr("Verify your store VAT number and tax rates before publishing so generated invoices remain compliant."); } },
      { get title() { return tr("Safe Deletion"); }, get body() { return tr("Deleting a tax class removes it from future product selection; double-check before confirming."); } },
    ],
  },
  smtp: {
    get title() { return tr("SMTP Mail Settings"); },
    get subtitle() { return tr("Configure outgoing mail server credentials for order alerts, OTPs, and password resets."); },
    guidelines: [
      { get title() { return tr("Mail Driver & Host"); }, get body() { return tr("Use SMTP or a transactional provider (Mailgun, SES, Postmark) for reliable inbox delivery."); } },
      { get title() { return tr("Port & Encryption"); }, get body() { return tr("Port 587 pairs with TLS and port 465 pairs with SSL; mismatched encryption causes connection timeouts."); } },
      { get title() { return tr("Sender Identity"); }, get body() { return tr("Set a verified From Address matching your domain to avoid SPF/DKIM spam filtering."); } },
      { get title() { return tr("Send a Test Email"); }, get body() { return tr("Always run the Test Email tool after saving credentials to confirm delivery end-to-end."); } },
    ],
  },
  "order-configuration": {
    get title() { return tr("Order Configuration"); },
    get subtitle() { return tr("Control minimum order rules, checkout options, invoice numbering, and fulfillment behavior."); },
    guidelines: [
      { get title() { return tr("Minimum Order Rules"); }, get body() { return tr("Enforce minimum order amounts when needed to protect shipping and fulfillment margins."); } },
      { get title() { return tr("Checkout Flexibility"); }, get body() { return tr("Enable guest checkout or cash-on-delivery carefully based on your fraud and return policies."); } },
      { get title() { return tr("Order & Invoice Prefix"); }, get body() { return tr("Keep prefixes short and alphanumeric so order codes remain easy to search and reference."); } },
      { get title() { return tr("Immediate Effect"); }, get body() { return tr("Saved order rules apply to all newly placed orders without altering existing order records."); } },
    ],
  },
  "file-system": {
    get title() { return tr("File System & Cache Configuration"); },
    get subtitle() { return tr("Manage media storage drivers, cloud buckets, and application cache health."); },
    guidelines: [
      { get title() { return tr("Storage Driver"); }, get body() { return tr("Use Local storage for single-server setups or S3/Cloudflare R2 for scalable CDN-backed media."); } },
      { get title() { return tr("Bucket Credentials"); }, get body() { return tr("Verify region, bucket name, and public URL before switching away from local storage."); } },
      { get title() { return tr("Cache Flushing"); }, get body() { return tr("Use Clear Cache after changing environment-level settings so updated values take effect immediately."); } },
      { get title() { return tr("Backup First"); }, get body() { return tr("Existing uploaded files remain on their previous disk when you switch storage drivers."); } },
    ],
  },
  "database-migrations": {
    get title() { return tr("Database Migrations"); },
    get subtitle() { return tr("Review database migration status and safely run pending updates."); },
    guidelines: [
      { get title() { return tr("Run in order"); }, get body() { return tr("Run pending migrations from the top of the list to preserve dependencies."); } },
      { get title() { return tr("Take a backup"); }, get body() { return tr("Back up your database before applying schema updates."); } },
      { get title() { return tr("Review changes"); }, get body() { return tr("Read each migration name and its code before you run it."); } },
      { get title() { return tr("No rollback or reset"); }, get body() { return tr("This panel only runs pending updates. It does not roll back or reset the database."); } },
    ],
  },
  "social-logins": {
    get title() { return tr("Social Media Logins"); },
    get subtitle() { return tr("Enable OAuth sign-in providers so customers can register and log in with one click."); },
    guidelines: [
      { get title() { return tr("Callback URLs"); }, get body() { return tr("Copy each provider's exact redirect URI into your OAuth app console before enabling login."); } },
      { get title() { return tr("Secret Protection"); }, get body() { return tr("Keep Client Secrets private and rotate them immediately if an admin credential is compromised."); } },
      { get title() { return tr("Provider Toggles"); }, get body() { return tr("Only enable providers whose Client ID and Secret are verified to avoid broken login buttons."); } },
      { get title() { return tr("HTTPS Required"); }, get body() { return tr("Production OAuth providers require HTTPS callback URLs for Google, Facebook, and Apple sign-in."); } },
    ],
  },
  facebook: {
    get title() { return tr("Facebook Integrations"); },
    get subtitle() { return tr("Connect Facebook Pixel, Messenger chat, and social tracking for storefront campaigns."); },
    guidelines: [
      { get title() { return tr("Facebook Pixel"); }, get body() { return tr("Enter your Pixel ID to track PageView, AddToCart, and Purchase events for ad optimization."); } },
      { get title() { return tr("Messenger Chat"); }, get body() { return tr("Whitelist your storefront domain in Meta Business Suite so the chat widget loads cleanly."); } },
      { get title() { return tr("Event Verification"); }, get body() { return tr("Use Meta Pixel Helper in your browser to confirm events fire without duplicates."); } },
      { get title() { return tr("Toggle Anytime"); }, get body() { return tr("Disable Pixel or Chat toggles to pause scripts without losing your saved IDs."); } },
    ],
  },
  google: {
    get title() { return tr("Google Integrations"); },
    get subtitle() { return tr("Configure Google Analytics, reCAPTCHA protection, and Google Maps API keys."); },
    guidelines: [
      { get title() { return tr("Google Analytics"); }, body: "Use a GA4 Measurement ID (G-XXXXXXXXXX) to monitor storefront traffic and conversions." },
      { get title() { return tr("reCAPTCHA Keys"); }, get body() { return tr("Pair Site Key and Secret Key from the same reCAPTCHA version to prevent form lockouts."); } },
      { get title() { return tr("Maps API Restrictions"); }, get body() { return tr("Restrict your Google Maps key by HTTP referrer in Google Cloud to prevent unauthorized usage."); } },
      { get title() { return tr("Test After Saving"); }, get body() { return tr("Check login/checkout forms after enabling reCAPTCHA to ensure tokens validate cleanly."); } },
    ],
  },
  general: {
    get title() { return tr("General Configuration"); },
    get subtitle() { return tr("Manage core storefront identity, contact info, SEO metadata, and maintenance mode."); },
    guidelines: [
      { get title() { return tr("Brand Identity"); }, get body() { return tr("Website Name and Motto appear in browser titles, emails, and storefront headers."); } },
      { get title() { return tr("Contact Information"); }, get body() { return tr("Keep phone, support email, and address up to date for invoices and customer trust."); } },
      { get title() { return tr("SEO Defaults"); }, get body() { return tr("Write a clear Meta Title and Description as the fallback for pages without custom SEO tags."); } },
      { get title() { return tr("Maintenance Mode"); }, get body() { return tr("Enable Maintenance Mode during major upgrades; admin routes remain accessible to staff."); } },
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
  rate_locked?: boolean | number;
  rate_updated_at?: string | null;
}

interface TaxRow {
  id: number;
  name: string;
  tax?: number;
  tax_type?: string;
  tax_status: number;
}

interface MigrationOperation {
  action: "create_table" | "alter_table" | "data";
  table: string;
  columns?: string[];
  indexes_only?: boolean;
  key_column?: string | null;
  key_value?: string | null;
  present?: boolean | null;
}

interface MigrationTableStatus {
  name: string;
  exists: boolean;
  columns: string[];
  missing_columns: string[];
}

interface MigrationRow {
  name: string;
  title: string;
  status: "ran" | "pending" | "skipped";
  batch: number | null;
  source: "application" | "package";
  package: string | null;
  file: string;
  operations: MigrationOperation[];
  tables: string[];
  table_status: MigrationTableStatus[];
  missing_tables: string[];
  missing_columns: Array<{ table: string; column: string }>;
  schema_state: "complete" | "missing" | "partial" | "unknown";
  used_in_code: boolean;
  used_by: string[];
  required: boolean;
  requirement: "required" | "optional" | "already_present" | "review" | "applied" | "skipped";
}

interface MigrationPayload {
  summary: {
    total: number;
    ran: number;
    pending: number;
    skipped: number;
    existing_schema: number;
    needs_run: number;
    required: number;
    optional: number;
    review: number;
  };
  migrations: MigrationRow[];
}

interface SettingsPayload {
  settings: Record<string, string>;
  currencies: CurrencyRow[];
  taxes: TaxRow[];
  tax_usage?: Record<string, number>;
  currency_rate_last_updated?: string;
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
  { id: "currency", get label() { return tr("Currency"); }, icon: Coins },
  { id: "tax", get label() { return tr("Vat & TAX"); }, icon: Percent },
  { id: "smtp", get label() { return tr("SMTP Settings"); }, icon: Mail },
  { id: "order-configuration", get label() { return tr("Order Configuration"); }, icon: ShoppingCart },
  { id: "file-system", get label() { return tr("File System & Cache"); }, icon: HardDrive },
  { id: "database-migrations", get label() { return tr("Database Migrations"); }, icon: Database },
  { id: "social-logins", get label() { return tr("Social media Logins"); }, icon: Share2 },
  { id: "facebook", label: "Facebook", icon: Globe },
  { id: "google", label: "Google", icon: ShieldCheck },
  { id: "general", get label() { return tr("General"); }, icon: Settings },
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
  secretKey,
  copyable = false,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  secretKey?: string;
  copyable?: boolean;
}) {
  return (
    <BaseSecretInput
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      copyable={copyable}
      onReveal={
        secretKey
          ? async () => {
              try {
                const res = await apiClient.post<ApiResponse<{ key: string; value: string }>>(
                  "/admin/settings/reveal-secret",
                  { key: secretKey }
                );
                return res.data?.data?.value ?? null;
              } catch (err) {
                await notifyError(getApiErrorMessage(err));
                return null;
              }
            }
          : undefined
      }
    />
  );
}

function AdminSettingsHubInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { bootstrap } = useApp();
  const baseCurrencyCode = bootstrap?.site?.base_currency_code || "BDT";
  const isAdmin = bootstrap?.user?.user_type === "admin";

  const rawTab = searchParams.get("tab");
  const rawTabParam = rawTab || "currency";
  const mappedTab = (rawTabParam === "system" ? "file-system" : rawTabParam) as TabId;
  const activeTab: TabId = TABS.some((t) => t.id === mappedTab) ? mappedTab : "currency";

  useEffect(() => {
    if (!rawTab) {
      router.replace("/admin/languages");
    }
  }, [rawTab, router]);

  const [draftSettings, setDraftSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [cacheTask, setCacheTask] = useState<Promise<ClearCacheResult> | null>(null);
  const cacheMessageRef = useRef<string | null>(null);
  const [migrationSearch, setMigrationSearch] = useState("");
  const [migrationFilter, setMigrationFilter] = useState<"pending" | "all" | "applied">("pending");
  const [runningMigrations, setRunningMigrations] = useState(false);
  const {
    data: migrationData,
    isLoading: migrationsLoading,
    isError: migrationsError,
    error: migrationError,
    refetch: refetchMigrations,
  } = useQuery({
    queryKey: ["admin-database-migrations"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<MigrationPayload>>("/admin/system/migrations")).data.data,
    enabled: activeTab === "database-migrations" && isAdmin,
    retry: false,
  });

  // Currency form
  const [newCurr, setNewCurr] = useState({ name: "", symbol: "", code: "", exchange_rate: "1" });
  const [editingCurrId, setEditingCurrId] = useState<number | null>(null);
  const [editCurrRate, setEditCurrRate] = useState("");
  const [selectedCurrIds, setSelectedCurrIds] = useState<number[]>([]);
  const [togglingCurrId, setTogglingCurrId] = useState<number | null>(null);
  const [bulkCurrBusy, setBulkCurrBusy] = useState(false);

  // Currency rate preview / history
  const [ratePreview, setRatePreview] = useState<Record<string, any> | null>(null);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateApplying, setRateApplying] = useState(false);
  const [rateHistory, setRateHistory] = useState<Array<Record<string, any>>>([]);
  const [showRateHistory, setShowRateHistory] = useState(false);

  const loadRatePreview = async () => {
    setRateLoading(true);
    try {
      const r = await apiClient.get("/admin/currencies/rates/preview");
      setRatePreview(r.data.data);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setRateLoading(false);
    }
  };
  const applyRates = async () => {
    const ok = await confirmAction({
      title: tr("Apply the new exchange rates?"),
      text: tr("Locked currencies are skipped. Existing orders keep their own currency and rate."),
      confirmButtonText: tr("Apply rates"),
      icon: "question",
    });
    if (!ok) return;
    setRateApplying(true);
    try {
      const r = await apiClient.post("/admin/currencies/rates/apply");
      await notifySuccess(r.data.message || tr("Currency rates updated."));
      setRatePreview(r.data.data);
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setRateApplying(false);
    }
  };
  const loadRateHistory = async () => {
    try {
      const r = await apiClient.get("/admin/currencies/rates/history");
      setRateHistory(r.data.data?.history || []);
      setShowRateHistory(true);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };
  const toggleCurrencyLock = async (currency: CurrencyRow) => {
    const nextLocked = !(currency.rate_locked === true || Number(currency.rate_locked) === 1);
    try {
      await apiClient.post(`/admin/currencies/${currency.id}/lock`, { locked: nextLocked });
      await notifySuccess(nextLocked ? tr("Rate locked for {code}.", { code: currency.code }) : tr("Rate unlocked for {code}.", { code: currency.code }));
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // Tax form
  const [newTaxName, setNewTaxName] = useState("");
  const [newTaxRate, setNewTaxRate] = useState("");
  const [newTaxType, setNewTaxType] = useState("percent");
  const [taxPreviewPrice, setTaxPreviewPrice] = useState("29900");

  // SMTP Test
  const [testEmail, setTestEmail] = useState("");
  const [testingSmtp, setTestingSmtp] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SettingsPayload>>("/admin/settings")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  // Merge server settings synchronously with local unsaved edits so tab switches never flash empty fields or off toggles.
  const settings = useMemo(
    () => ({ ...(data?.settings || {}), ...draftSettings }),
    [data?.settings, draftSettings]
  );

  const setField = (key: string, value: string) => {
    setDraftSettings((prev) => ({ ...prev, [key]: value }));
  };

  const isOn = (key: string) => settings[key] === "1" || settings[key] === "true";

  const taxRate = Math.max(0, Number(settings.vat_percentage || 0));
  const taxInclusive = isOn("tax_included_in_price");
  const taxPreviewNum = Math.max(0, Number(taxPreviewPrice || 0));
  const taxPreviewTax = taxInclusive
    ? taxPreviewNum - taxPreviewNum / (1 + taxRate / 100)
    : (taxPreviewNum * taxRate) / 100;
  const taxPreviewNet = taxInclusive ? taxPreviewNum - taxPreviewTax : taxPreviewNum;
  const taxPreviewTotal = taxInclusive ? taxPreviewNum : taxPreviewNum + taxPreviewTax;

  const saveKeys = async (keys: string[]) => {
    const ok = await confirmAction({
      title: tr("Save these settings?"),
      text: tr("The updated configuration will be applied to your store."),
      confirmButtonText: tr("Save changes"),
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
      await notifySuccess(r.data.message || tr("Settings saved successfully."));
      setDraftSettings((prev) => {
        const next = { ...prev };
        keys.forEach((k) => {
          delete next[k];
        });
        return next;
      });
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    void notifySuccess(tr("Copied to clipboard."));
  };

  const switchTab = (id: TabId) => {
    router.replace(`/admin/settings?tab=${id}`, { scroll: false });
  };

  const appUrl = data?.system?.app_url || "http://localhost:3000";
  const migrationRows = migrationData?.migrations || [];
  const migrationSummary = migrationData?.summary;
  const pendingMigrations = migrationRows.filter((migration) => migration.status === "pending");
  const existingPendingCount = pendingMigrations.filter((migration) => migration.schema_state === "complete").length;
  const changePendingCount = pendingMigrations.length - existingPendingCount;
  const migrationQuery = migrationSearch.trim().toLowerCase();
  const filteredMigrations = migrationRows.filter((migration) => {
    const matchesFilter =
      migrationFilter === "all"
        ? true
        : migrationFilter === "applied"
          ? migration.status === "ran"
          : migration.status === "pending";
    const matchesSearch =
      !migrationQuery ||
      migration.name.toLowerCase().includes(migrationQuery) ||
      migration.title.toLowerCase().includes(migrationQuery) ||
      (migration.package || "").toLowerCase().includes(migrationQuery) ||
      migration.tables.some((table) => table.toLowerCase().includes(migrationQuery));
    return matchesFilter && matchesSearch;
  });
  useEffect(() => {
    if (migrationData && migrationData.summary.pending === 0 && migrationFilter === "pending") {
      setMigrationFilter("all");
    }
  }, [migrationData, migrationFilter]);
  const tabMeta = TAB_META[activeTab];
  const headerBadge =
    activeTab === "currency"
      ? data?.currencies?.length
      : activeTab === "tax"
        ? data?.taxes?.length
        : activeTab === "database-migrations"
          ? migrationSummary?.pending
          : undefined;

  const migrationImpact = (migration: MigrationRow) => {
    const parts: string[] = [];
    const created = migration.operations.filter((op) => op.action === "create_table").map((op) => op.table);
    const altered = migration.operations
      .filter((op) => op.action === "alter_table")
      .map((op) => (op.columns?.length ? `${op.table} (${op.columns.join(", ")})` : op.table));
    const dataTables = Array.from(new Set(migration.operations.filter((op) => op.action === "data").map((op) => op.table)));
    if (created.length) parts.push(tr("Creates tables: {tables}", { tables: created.join(", ") }));
    if (altered.length) parts.push(tr("Alters tables: {tables}", { tables: altered.join(", ") }));
    if (dataTables.length) parts.push(tr("Updates data in: {tables}", { tables: dataTables.join(", ") }));
    return parts.join(" · ") || tr("No table changes detected.");
  };

  const requirementMeta = (migration: MigrationRow): { label: string; style: React.CSSProperties; explanation: string } | null => {
    if (migration.status !== "pending") return null;
    if (migration.requirement === "already_present") {
      return {
        label: tr("Already in database"),
        style: { background: "var(--admin-success-bg)", color: "var(--admin-success)", borderColor: "var(--admin-success-border)" },
        explanation: tr("Tables and columns for this migration already exist. The safe run records it as migrated without running SQL."),
      };
    }
    if (migration.requirement === "optional") {
      return {
        label: tr("Not required yet"),
        style: { color: "var(--admin-muted)", borderColor: "var(--admin-line)" },
        explanation: tr("This migration is not referenced by current project code. Run it only if you need this legacy feature."),
      };
    }
    if (migration.requirement === "review") {
      return {
        label: tr("Review needed"),
        style: { background: "var(--admin-danger-bg)", color: "var(--admin-danger)", borderColor: "var(--admin-danger-border)" },
        explanation: tr("This migration could not be fully verified. Review its file before running the safe run."),
      };
    }
    return {
      label: tr("Required"),
      style: { background: "var(--admin-warning-bg)", color: "var(--admin-warning)", borderColor: "var(--admin-warning-border)" },
      explanation:
        migration.schema_state === "partial"
          ? tr("Some columns are missing on existing tables. The safe run adds only those missing columns.")
          : tr("Required because the current database is missing part of this schema."),
    };
  };

  const runAllPending = async () => {
    if (runningMigrations || pendingMigrations.length === 0) return;
    const ok = await confirmAction({
      title: tr("Run all pending migrations?"),
      text: tr("{change} migrations will change the database and may be irreversible. {existing} existing schemas will only be recorded as migrated without SQL. Confirm that you have a recent backup.", {
        change: changePendingCount,
        existing: existingPendingCount,
      }),
      confirmButtonText: tr("Run all pending"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setRunningMigrations(true);
    try {
      const response = await apiClient.post("/admin/system/migrations/run", {
        migrations: pendingMigrations.map((migration) => migration.name),
        reconcile_existing: true,
      });
      await notifySuccess(response.data.message || tr("Selected migrations completed."));
      await refetchMigrations();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
      await refetchMigrations();
    } finally {
      setRunningMigrations(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <AdminPageHeader
        title={tabMeta.title}
        subtitle={tabMeta.subtitle}
        badge={headerBadge}
        actions={
          <button
            type="button"
            disabled={!!cacheTask}
            onClick={async () => {
              if (cacheTask) return;
              const ok = await confirmAction({
                title: tr("Clear application cache?"),
                text: tr("This flushes cached config, routes, and views so new settings take effect."),
                confirmButtonText: tr("Clear Cache"),
              });
              if (!ok) return;
              cacheMessageRef.current = null;
              const task = (async (): Promise<ClearCacheResult> => {
                const r = await apiClient.post<ApiResponse<{ freed_bytes: number | null }>>("/admin/system/clear-cache");
                const result: ClearCacheResult = {
                  freed_bytes: r.data?.data?.freed_bytes ?? null,
                  message: r.data?.message || tr("Cache cleared."),
                };
                cacheMessageRef.current = result.message || null;
                return result;
              })();
              void task.catch(() => undefined);
              setCacheTask(task);
            }}
            className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tr("Clear Cache")}</button>
        }
      />

      {cacheTask && (
        <ClearCacheOverlay
          task={cacheTask}
          onClose={async (error) => {
            setCacheTask(null);
            if (error) {
              await notifyError(getApiErrorMessage(error));
              return;
            }
            await notifySuccess(cacheMessageRef.current || tr("Cache cleared."));
          }}
        />
      )}

      {isError ? (
        <AdminQueryError
          title={tr("Could not load settings")}
          message={getApiErrorMessage(error, tr("Settings did not load. Retry to fetch the current configuration."))}
          onRetry={() => void refetch()}
        />
      ) : isLoading && !data ? (
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]" />
      ) : (
        <AdminTabPanel tabKey={activeTab} className="space-y-6">
          {/* 1. CURRENCY */}
          {activeTab === "currency" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  { label: tr("Total"), value: String(data?.currencies?.length ?? 0), hint: tr("Configured currencies"), tone: "var(--admin-dark)" },
                  { label: tr("Active"), value: String((data?.currencies || []).filter((c) => c.status).length), hint: tr("Visible on storefront"), tone: "var(--admin-success)" },
                  {
                    label: tr("Default"),
                    value:
                      (data?.currencies || []).find((c) => String(c.id) === String(settings.system_default_currency))?.code ||
                      "BDT",
                    hint: tr("Base store currency"),
                    tone: "var(--admin-warning)",
                  },
                  { label: tr("Decimals"), value: settings.no_of_decimals || "2", hint: tr("Price precision"), tone: "var(--admin-accent-strong)" },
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

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-2 border-violet-200 bg-gradient-to-br from-violet-50/80 via-white to-sky-50/60 shadow-[0_12px_32px_rgba(109,40,217,0.12)]">
                <CardHeader
                  className="border-b border-violet-200/70 p-5"
                  style={{ background: "linear-gradient(135deg, rgba(124, 58, 237, 0.16) 0%, rgba(56, 189, 248, 0.08) 60%, transparent 100%)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 h-8 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-violet-600 to-sky-500" />
                      <div>
                        <CardTitle className="text-base font-black text-slate-950">{tr("Update Latest Rates")}</CardTitle>
                        <CardDescription className="mt-1 text-xs font-medium text-slate-600">
                          {tr("Source")}: <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="font-semibold text-violet-700 underline">ExchangeRate-API (open.er-api.com)</a>
                          {data?.currency_rate_last_updated ? ` · ${tr("Last updated")}: ${data.currency_rate_last_updated}` : ""}
                        </CardDescription>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" className="h-9 rounded-xl bg-violet-600 px-3.5 font-bold text-white shadow-sm hover:bg-violet-700" disabled={rateLoading} onClick={() => void loadRatePreview()}>
                        <RefreshCw className="h-4 w-4" />
                        {rateLoading ? tr("Loading...") : tr("Update latest rates")}</Button>
                      <Button size="sm" variant="outline" className="h-9 rounded-xl border-violet-300 bg-white px-3.5 font-bold text-violet-700" onClick={() => void loadRateHistory()}>{tr("Rate History")}</Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 bg-white/75 p-5 pt-5">
                  <ToggleSwitch
                    checked={isOn("currency_auto_update")}
                    onChange={(v) => setField("currency_auto_update", v ? "1" : "0")}
                    label={tr("Daily automatic rate update")}
                    description={tr("Off by default. When on, the scheduler fetches rates once per day (needs cron).")}
                  />
                  <Button size="sm" variant="outline" disabled={saving} onClick={() => saveKeys(["currency_auto_update"])}>{tr("Save auto update setting")}</Button>
                  {ratePreview && (
                    <div className="space-y-3 rounded-2xl border-2 border-violet-200 bg-violet-50/50 p-4 text-xs shadow-inner">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">{tr("Base currency")}: {String(ratePreview.base || baseCurrencyCode)}</span>
                        <Button size="sm" disabled={rateApplying} onClick={() => void applyRates()}>
                          {rateApplying ? tr("Applying...") : tr("Apply")}</Button>
                      </div>
                      {ratePreview.has_warning && (
                        <p className="rounded-lg bg-amber-50 px-3 py-2 font-semibold text-amber-800">
                          {tr("Warning: one or more rates changed by more than 10%. Check before applying.")}</p>
                      )}
                      <div className="overflow-x-auto rounded-xl border border-violet-200/80 bg-white">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-violet-100/70 text-slate-700"><tr><th className="px-3 py-2">Code</th><th className="px-3 py-2">Old rate</th><th className="px-3 py-2">New rate</th><th className="px-3 py-2">Change %</th><th className="px-3 py-2">Status</th></tr></thead>
                          <tbody>
                            {(ratePreview.items || []).map((it: any) => (
                              <tr key={it.code} className="border-t border-[var(--admin-line)]">
                                <td className="py-1 font-mono font-bold">{it.code}</td>
                                <td>{it.old_rate}</td>
                                <td>{it.new_rate}</td>
                                <td>{it.change_percent === null ? "-" : `${it.change_percent}%`}</td>
                                <td>{it.locked ? tr("Locked") : it.warning ? tr("Large change") : tr("Ready")}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {(ratePreview.skipped || []).length > 0 && (
                        <div>
                          <p className="font-bold">{tr("Skipped currencies")}:</p>
                          <ul className="list-inside list-disc text-[11px]">
                            {(ratePreview.skipped || []).map((s: any) => (<li key={s.code}>{s.code} — {s.reason}</li>))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                  {showRateHistory && (
                    <div className="rounded-xl border border-[var(--admin-line)] p-3 text-xs">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-bold">{tr("Rate history")}</span>
                        <button type="button" className="text-[11px] underline" onClick={() => setShowRateHistory(false)}>{tr("Close")}</button>
                      </div>
                      {rateHistory.length === 0 ? <p>{tr("No rate updates yet.")}</p> : (
                        <div className="max-h-48 overflow-y-auto">
                          <table className="w-full text-left text-[11px]">
                            <thead><tr><th>Date</th><th>Code</th><th>Old</th><th>New</th><th>Change %</th></tr></thead>
                            <tbody>
                              {rateHistory.map((h) => (
                                <tr key={String(h.id)} className="border-t border-[var(--admin-line)]">
                                  <td>{String(h.created_at)}</td><td>{String(h.code)}</td><td>{String(h.old_rate)}</td><td>{String(h.new_rate)}</td><td>{h.change_percent === null ? "-" : `${h.change_percent}%`}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="grid gap-5 lg:grid-cols-12">
                <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-emerald-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-6">
                  <CardHeader
                    className="border-b border-emerald-100/80 pb-3.5"
                    style={{ background: "linear-gradient(135deg, rgba(5, 150, 105, 0.11) 0%, rgba(13, 148, 136, 0.03) 65%, transparent 100%)" }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-emerald-500 to-teal-500" />
                      <CardTitle className="text-sm font-black text-slate-950">
                        {tr("System Default Currency & Formatting")}</CardTitle>
                    </div>
                    <CardDescription className="text-xs text-slate-500">
                      {tr("Configure the primary currency and how prices are displayed across the storefront.")}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Default Currency")}</label>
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
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Symbol Format")}</label>
                        <select
                          value={settings.symbol_format || "1"}
                          onChange={(e) => setField("symbol_format", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="1">{tr("[Symbol][Amount]")}</option>
                          <option value="2">{tr("[Amount][Symbol]")}</option>
                          <option value="3">{tr("[Symbol] [Amount]")}</option>
                          <option value="4">{tr("[Amount] [Symbol]")}</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Decimal Separator")}</label>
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
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("No. of Decimals")}</label>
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
                      {tr("Save Currency Settings")}</Button>
                  </CardContent>
                </Card>

                <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-2 border-sky-200 bg-gradient-to-br from-sky-50/80 via-white to-emerald-50/50 shadow-[0_12px_32px_rgba(2,132,199,0.12)] lg:col-span-6">
                  <CardHeader
                    className="border-b border-sky-200/70 p-5"
                    style={{ background: "linear-gradient(135deg, rgba(2, 132, 199, 0.15) 0%, rgba(16, 185, 129, 0.07) 60%, transparent 100%)" }}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 h-8 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sky-600 to-emerald-500" />
                      <div>
                        <CardTitle className="text-base font-black text-slate-950">{tr("Add New Currency")}</CardTitle>
                        <CardDescription className="mt-1 text-xs font-medium text-slate-600">
                          {tr("Add a supported currency with its exchange rate relative to the system base currency.")}</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="bg-white/75 p-5 pt-5">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const ok = await confirmAction({
                          title: tr("Add {currency}?", { currency: newCurr.name || "currency" }),
                          text: tr("Currency {code} will be added with an exchange rate of {exchange_rate}.", { code: newCurr.code || "", exchange_rate: newCurr.exchange_rate || 1 }),
                          confirmButtonText: tr("Add currency"),
                          icon: "question",
                        });
                        if (!ok) return;
                        try {
                          await apiClient.post("/admin/currencies", {
                            ...newCurr,
                            exchange_rate: Number(newCurr.exchange_rate) || 1,
                          });
                          setNewCurr({ name: "", symbol: "", code: "", exchange_rate: "1" });
                          await notifySuccess(tr("Currency added."));
                          qc.invalidateQueries({ queryKey: ["admin-settings"] });
                        } catch (err) {
                          await notifyError(getApiErrorMessage(err));
                        }
                      }}
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      <Input
                        required
                        placeholder={tr("Currency Name (e.g. UAE Dirham)")}
                        value={newCurr.name}
                        onChange={(e) => setNewCurr((p) => ({ ...p, name: e.target.value }))}
                      />
                      <Input
                        required
                        placeholder={tr("Symbol (e.g. AED)")}
                        value={newCurr.symbol}
                        onChange={(e) => setNewCurr((p) => ({ ...p, symbol: e.target.value }))}
                      />
                      <Input
                        required
                        placeholder={tr("ISO Code (e.g. AED)")}
                        value={newCurr.code}
                        onChange={(e) => setNewCurr((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                      />
                      <Input
                        required
                        type="number"
                        step="0.0001"
                        placeholder={tr("Exchange Rate (1 USD = ?)")}
                        value={newCurr.exchange_rate}
                        onChange={(e) => setNewCurr((p) => ({ ...p, exchange_rate: e.target.value }))}
                      />
                      <div className="sm:col-span-2">
                        <Button type="submit" size="sm">
                          <Plus className="h-4 w-4" />
                          {tr("Add Currency")}</Button>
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
                    <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{tr("All Currencies")}</CardTitle>
                    <CardDescription className="text-xs text-[var(--admin-muted)]">
                      {tr("Toggle individual currencies or select multiple to activate/deactivate in bulk.")}</CardDescription>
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
                            title: tr("Activate {selectedCurrIds} currencies?", { selectedCurrIds: selectedCurrIds.length }),
                            text: tr("Selected currencies will become active on the storefront."),
                            confirmButtonText: tr("Activate"),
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
                            await notifySuccess(tr("Selected currencies activated."));
                            qc.invalidateQueries({ queryKey: ["admin-settings"] });
                          } catch (err) {
                            await notifyError(getApiErrorMessage(err));
                          } finally {
                            setBulkCurrBusy(false);
                          }
                        }}
                        className="inline-flex h-8 items-center rounded-full bg-emerald-600 px-3 text-[11px] font-bold text-white transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
                      >
                        {tr("Activate Selected")}</button>
                      <button
                        type="button"
                        disabled={bulkCurrBusy}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: tr("Deactivate {selectedCurrIds} currencies?", { selectedCurrIds: selectedCurrIds.length }),
                            text: tr("Selected currencies will be hidden from the storefront currency switcher."),
                            confirmButtonText: tr("Deactivate"),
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
                            await notifySuccess(tr("Selected currencies deactivated."));
                            qc.invalidateQueries({ queryKey: ["admin-settings"] });
                          } catch (err) {
                            await notifyError(getApiErrorMessage(err));
                          } finally {
                            setBulkCurrBusy(false);
                          }
                        }}
                        className="inline-flex h-8 items-center rounded-full bg-rose-600 px-3 text-[11px] font-bold text-white transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
                      >
                        {tr("Deactivate Selected")}</button>
                      <button
                        type="button"
                        onClick={() => setSelectedCurrIds([])}
                        className="admin-cancel-btn-neutral inline-flex h-8 items-center rounded-full px-3 text-[11px] font-bold cursor-pointer"
                      >
                        {tr("Clear")}</button>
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
                              aria-label={tr("Select all currencies")}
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
                          <th className="px-5 py-3">{tr("Currency Name")}</th>
                          <th className="px-5 py-3">{tr("Symbol")}</th>
                          <th className="px-5 py-3">{tr("Code")}</th>
                          <th className="px-5 py-3">{tr("Exchange Rate")}</th>
                          <th className="px-5 py-3">{tr("Status")}</th>
                          <th className="px-5 py-3">{tr("Rate Lock")}</th>
                          <th className="px-5 py-3 text-right">{tr("Edit Rate")}</th>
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
                                aria-label={tr("Select {name}", { name: c.name })}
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
                                        title: tr("Update {name} exchange rate?", { name: c.name }),
                                        text: tr("The new rate will be {exchange_rate}.", { exchange_rate: Number(editCurrRate) || c.exchange_rate }),
                                        confirmButtonText: tr("Update rate"),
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
                                        await notifySuccess(tr("Exchange rate updated."));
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
                                    {tr("Cancel")}</button>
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
                                aria-label={tr("Toggle {name} status", { name: c.name })}
                                disabled={togglingCurrId === c.id}
                                onClick={async () => {
                                  const ok = await confirmAction({
                                    title: active ? tr("Deactivate {name}?", { name: c.name }) : tr("Activate {name}?", { name: c.name }),
                                    text: active
                                      ? `${c.name} will be hidden from the storefront.`
                                      : tr("{name} will be available on the storefront.", { name: c.name }),
                                    confirmButtonText: active ? tr("Deactivate") : tr("Activate"),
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
                                        ? tr("{name} activated.", { name: c.name })
                                        : tr("{name} deactivated.", { name: c.name })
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
                            <td className="px-5 py-3">
                              <button
                                type="button"
                                onClick={() => void toggleCurrencyLock(c)}
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                                  c.rate_locked === true || Number(c.rate_locked) === 1
                                    ? "border-amber-200 bg-amber-50 text-amber-700"
                                    : "border-slate-200 bg-slate-100 text-slate-500"
                                }`}
                              >
                                {c.rate_locked === true || Number(c.rate_locked) === 1 ? tr("Locked") : tr("Auto")}
                              </button>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                title={tr("Edit exchange rate")}
                                onClick={() => {
                                  setEditingCurrId(c.id);
                                  setEditCurrRate(String(c.exchange_rate));
                                }}
                                className="admin-action-label admin-action-edit"
                              >
                                {tr("Update Rate")}</button>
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
                    <CardTitle className="text-sm font-black text-slate-950">{tr("Default VAT Configuration")}</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    {tr("Configure store VAT/Tax rates and tax-inclusive pricing behavior.")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("tax_enabled")}
                    onChange={(v) => setField("tax_enabled", v ? "1" : "0")}
                    label={tr("Enable VAT & Tax")}
                    description={tr("Off: no tax is calculated or shown anywhere. Priority: master off > exempt > product tax > default VAT.")}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Price Mode")}</label>
                      <select
                        value={settings.tax_included_in_price === "1" ? "inclusive" : "exclusive"}
                        onChange={(e) => setField("tax_included_in_price", e.target.value === "inclusive" ? "1" : "0")}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                      >
                        <option value="exclusive">{tr("Add tax on top of price")}</option>
                        <option value="inclusive">{tr("Tax included in price")}</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Default VAT Rate (%)")}</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.1"
                        value={settings.vat_percentage ?? "15"}
                        onChange={(e) => setField("vat_percentage", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Tax Label")}</label>
                      <Input
                        placeholder={tr("VAT / Tax")}
                        value={settings.tax_label ?? "VAT"}
                        onChange={(e) => setField("tax_label", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("BIN / Registration Number")}</label>
                      <Input
                        placeholder={tr("Optional BIN shown on invoices")}
                        value={settings.tax_bin ?? ""}
                        onChange={(e) => setField("tax_bin", e.target.value)}
                      />
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={isOn("tax_shipping")}
                    onChange={(v) => setField("tax_shipping", v ? "1" : "0")}
                    label={tr("Apply tax on shipping")}
                    description={tr("When on, the default VAT rate is also added on the shipping fee at checkout.")}
                  />
                  <p className="text-[11px] text-slate-500">
                    {tr("Discount is applied before tax. Flat tax is added per unit. Tax rounding uses 2 decimals.")}</p>
                  <div className="rounded-xl border border-slate-200 p-3 text-xs">
                    <p className="mb-2 font-bold text-slate-800">{tr("Live Preview")}</p>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">{tr("Enter price to preview")}</label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={taxPreviewPrice}
                      onChange={(e) => setTaxPreviewPrice(e.target.value)}
                      className="mb-2 h-9"
                    />
                    {isOn("tax_enabled") ? (
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-slate-50 p-2"><div className="text-[10px] text-slate-500">{tr("Net")}</div><div className="font-bold">{taxPreviewNet.toFixed(2)}</div></div>
                        <div className="rounded-lg bg-slate-50 p-2"><div className="text-[10px] text-slate-500">{settings.tax_label || "VAT"}</div><div className="font-bold">{taxPreviewTax.toFixed(2)}</div></div>
                        <div className="rounded-lg bg-slate-50 p-2"><div className="text-[10px] text-slate-500">{tr("Total")}</div><div className="font-bold">{taxPreviewTotal.toFixed(2)}</div></div>
                      </div>
                    ) : (
                      <p className="text-slate-500">{tr("VAT & Tax is disabled: preview shows no tax.")}</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={() => saveKeys(["tax_enabled", "vat_percentage", "tax_included_in_price", "tax_label", "tax_bin", "tax_shipping"])}
                  >
                    <Save className="h-4 w-4" />
                    {tr("Save VAT Settings")}</Button>
                </CardContent>
              </Card>

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-amber-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-7">
                <CardHeader
                  className="border-b border-amber-100/80 pb-3.5"
                  style={{ background: "linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(234, 88, 12, 0.03) 65%, transparent 100%)" }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-amber-500 to-orange-500" />
                    <CardTitle className="text-sm font-black text-slate-950">{tr("Tax Types & Rules")}</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    {tr("Add or toggle tax classes assignable to products.")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newTaxName.trim()) return;
                      const ok = await confirmAction({
                        title: tr("Add tax \"{newTaxName}\"?", { newTaxName: newTaxName.trim() }),
                        text: tr("This tax class will be available for product configuration."),
                        confirmButtonText: tr("Add tax"),
                        icon: "question",
                      });
                      if (!ok) return;
                      try {
                        await apiClient.post("/admin/taxes", {
                          name: newTaxName.trim(),
                          tax: newTaxRate.trim() ? Number(newTaxRate) : 0,
                          tax_type: newTaxType,
                        });
                        setNewTaxName("");
                        setNewTaxRate("");
                        await notifySuccess(tr("Tax added."));
                        qc.invalidateQueries({ queryKey: ["admin-settings"] });
                      } catch (err) {
                        await notifyError(getApiErrorMessage(err));
                      }
                    }}
                    className="flex gap-2"
                  >
                    <Input
                      required
                      placeholder={tr("Tax Name (e.g. Standard VAT 15%)")}
                      value={newTaxName}
                      onChange={(e) => setNewTaxName(e.target.value)}
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      min="0"
                      step="0.1"
                      placeholder={tr("Rate %")}
                      aria-label={tr("Tax rate percentage")}
                      value={newTaxRate}
                      onChange={(e) => setNewTaxRate(e.target.value)}
                      className="w-24"
                    />
                    <select
                      aria-label={tr("Tax type")}
                      value={newTaxType}
                      onChange={(e) => setNewTaxType(e.target.value)}
                      className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold"
                    >
                      <option value="percent">%</option>
                      <option value="flat">{tr("Flat")}</option>
                    </select>
                    <Button type="submit" size="sm">
                      <Plus className="h-4 w-4" />
                      {tr("Add Tax")}</Button>
                  </form>

                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {(data?.taxes || []).length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-400">{tr("No tax rules configured yet.")}</p>
                    ) : (
                      (data?.taxes || []).map((tax) => (
                        <div key={tax.id} className="flex items-center justify-between px-4 py-3 text-xs">
                          <span className="font-bold text-slate-900">
                            {tax.name}
                            {Number(tax.tax) > 0 && (
                              <span className="ms-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                {tax.tax_type === "flat" ? tax.tax : `${tax.tax}%`}
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await confirmAction({
                                  title: tax.tax_status ? tr("Disable \"{name}\"?", { name: tax.name }) : tr("Enable \"{name}\"?", { name: tax.name }),
                                  text: tax.tax_status
                                    ? tr("This tax class will be disabled for new product configuration.")
                                    : tr("This tax class will be active for new product configuration."),
                                  confirmButtonText: tax.tax_status ? tr("Disable") : tr("Enable"),
                                  icon: tax.tax_status ? "warning" : "question",
                                  danger: Boolean(tax.tax_status),
                                });
                                if (!ok) return;
                                try {
                                  await apiClient.post(`/admin/taxes/${tax.id}/toggle`);
                                  await notifySuccess(tr("Tax status updated."));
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
                              {tax.tax_status ? tr("Active") : tr("Disabled")}
                            </button>
                            <button
                              type="button"
                              title={tr("Delete tax")}
                              aria-label={tr("Delete {name}", { name: tax.name })}
                              onClick={async () => {
                                const ok = await confirmAction({
                                  title: tr("Delete \"{name}\"?", { name: tax.name }),
                                  text: Number(data?.tax_usage?.[tax.id] || 0) > 0
                                    ? tr("Warning: this tax is used by {count} product(s). Delete it from those products first; otherwise deletion is blocked.", { count: Number(data?.tax_usage?.[tax.id] || 0) })
                                    : tr("This tax class will be removed from future product configuration."),
                                  confirmButtonText: tr("Delete"),
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiClient.delete(`/admin/taxes/${tax.id}`);
                                  await notifySuccess(tr("Tax deleted."));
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
                    <CardTitle className="text-sm font-black text-slate-950">{tr("SMTP Mail Configuration")}</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    {tr("Configure outgoing transactional email server credentials for orders, RFQs, and OTPs.")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Mail Driver")}</label>
                      <select
                        value={settings.mail_driver || "smtp"}
                        onChange={(e) => setField("mail_driver", e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                      >
                        <option value="smtp">SMTP</option>
                        <option value="sendmail">{tr("Sendmail")}</option>
                        <option value="mailgun">{tr("Mailgun")}</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Encryption")}</label>
                      <select
                        value={settings.mail_encryption || "tls"}
                        onChange={(e) => setField("mail_encryption", e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                      >
                        <option value="tls">{tr("TLS (Port 587)")}</option>
                        <option value="ssl">{tr("SSL (Port 465)")}</option>
                        <option value="">{tr("None")}</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Mail Host")}</label>
                      <Input
                        placeholder={tr("smtp.mailtrap.io / smtp.gmail.com")}
                        value={settings.mail_host || ""}
                        onChange={(e) => setField("mail_host", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Mail Port")}</label>
                      <Input
                        placeholder="587"
                        value={settings.mail_port || ""}
                        onChange={(e) => setField("mail_port", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Mail Username")}</label>
                      <Input
                        placeholder="noreply@markethub.com"
                        value={settings.mail_username || ""}
                        onChange={(e) => setField("mail_username", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Mail Password")}</label>
                      <SecretInput
                        secretKey="mail_password"
                        placeholder="••••••••••••"
                        value={settings.mail_password || ""}
                        onChange={(v) => setField("mail_password", v)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Mail From Address")}</label>
                      <Input
                        placeholder="noreply@markethub.com"
                        value={settings.mail_from_address || ""}
                        onChange={(e) => setField("mail_from_address", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Mail From Name")}</label>
                      <Input
                        placeholder={tr("MarketHub")}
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
                    {tr("Save SMTP Settings")}</Button>
                </CardContent>
              </Card>

              <Card className="admin-card admin-follow overflow-hidden rounded-2xl border-emerald-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-4">
                <CardHeader
                  className="border-b border-emerald-100/80 pb-3.5"
                  style={{ background: "linear-gradient(135deg, rgba(5, 150, 105, 0.11) 0%, rgba(13, 148, 136, 0.03) 65%, transparent 100%)" }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-emerald-500 to-teal-500" />
                    <CardTitle className="text-sm font-black text-slate-950">{tr("Send Test Email")}</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    {tr("Verify your active mail configuration by sending a test message.")}</CardDescription>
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
                        title: tr("Send test email?"),
                        text: tr("A test email will be sent to {testEmail}.", { testEmail: testEmail.trim() }),
                        confirmButtonText: tr("Send test email"),
                        icon: "question",
                      });
                      if (!ok) return;
                      setTestingSmtp(true);
                      try {
                        const r = await apiClient.post("/admin/settings/test-smtp", { email: testEmail.trim() });
                        await notifySuccess(r.data.message || tr("Test email sent."));
                      } catch (err) {
                        await notifyError(getApiErrorMessage(err));
                      } finally {
                        setTestingSmtp(false);
                      }
                    }}
                    className="admin-accent-btn inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold shadow-sm transition hover:brightness-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {testingSmtp ? tr("Sending...") : tr("Send Test Email")}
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
                  <CardTitle className="text-sm font-black text-slate-950">{tr("Order Configuration")}</CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-500">
                  {tr("Control minimum order thresholds, guest checkout, and order numbering rules.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
                <ToggleSwitch
                  checked={isOn("minimum_order_amount_check")}
                  onChange={(v) => setField("minimum_order_amount_check", v ? "1" : "0")}
                  label={tr("Minimum Order Amount Check")}
                  description={tr("Require customers to meet a minimum cart subtotal before checkout")}
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      {tr("Minimum Order Amount ({currency})", { currency: baseCurrencyCode })}</label>
                    <Input
                      type="number"
                      min="0"
                      value={settings.minimum_order_amount || "0"}
                      onChange={(e) => setField("minimum_order_amount", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Order Code Prefix")}</label>
                    <Input
                      placeholder="SG-"
                      value={settings.order_prefix || "SG-"}
                      onChange={(e) => setField("order_prefix", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      {tr("Auto-Cancel Unpaid (Hours)")}</label>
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
                  label={tr("Guest Checkout Activation")}
                  description={tr("Allow retail shoppers to complete checkout without creating an account")}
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
                  {tr("Save Order Configuration")}</Button>
              </CardContent>
            </Card>
          )}

          {/* 5. DATABASE MIGRATIONS */}
          {activeTab === "database-migrations" && (
            !isAdmin ? (
              <Card className="admin-card border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                <CardContent className="p-6 text-sm text-[var(--admin-muted)]">{tr("Only administrators can manage database migrations.")}</CardContent>
              </Card>
            ) : migrationsError ? (
              <Card className="admin-card border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                <CardContent className="p-6">
                  <div role="alert" className="rounded-xl border p-4 text-sm" style={{ borderColor: "var(--admin-danger-border)", background: "var(--admin-danger-bg)", color: "var(--admin-ink)" }}>
                    <p>{getApiErrorMessage(migrationError, tr("Could not load migration status."))}</p>
                    <Button size="sm" variant="outline" className="mt-3" onClick={() => void refetchMigrations()}>{tr("Retry")}</Button>
                  </div>
                </CardContent>
              </Card>
            ) : migrationsLoading && !migrationData ? (
              <div className="h-64 animate-pulse rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]" />
            ) : (
              <div className="space-y-5">
                <Card className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                  <CardHeader className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/50">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle className="text-base font-bold text-[var(--admin-ink)]">{tr("Database Migration Status")}</CardTitle>
                        <CardDescription className="mt-1 text-xs text-[var(--admin-muted)]">{tr("Review every project migration, its database impact, and pending work.")}</CardDescription>
                      </div>
                      <Button size="sm" variant="outline" disabled={migrationsLoading || runningMigrations} onClick={() => void refetchMigrations()}>
                        <RefreshCw className={`h-4 w-4 ${migrationsLoading ? "animate-spin" : ""}`} />
                        {tr("Refresh status")}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5 p-5">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                      {[
                        { label: tr("Total migrations"), value: migrationSummary?.total ?? 0, tone: "var(--admin-dark)" },
                        { label: tr("Applied"), value: migrationSummary?.ran ?? 0, tone: "var(--admin-success)" },
                        { label: tr("Pending"), value: migrationSummary?.pending ?? 0, tone: "var(--admin-warning)" },
                        { label: tr("Required"), value: migrationSummary?.required ?? 0, tone: "var(--admin-danger)" },
                        { label: tr("Already in database"), value: migrationSummary?.existing_schema ?? 0, tone: "var(--admin-accent-strong)" },
                      ].map((item) => (
                        <div key={item.label} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 px-3 py-3">
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--admin-muted)]">
                            <span className="h-2 w-2 rounded-full" style={{ background: item.tone }} />
                            {item.label}
                          </div>
                          <p className="mt-1.5 text-xl font-bold text-[var(--admin-ink)]">{item.value}</p>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl border p-4 text-xs leading-relaxed" style={{ borderColor: "var(--admin-danger-border)", background: "var(--admin-danger-bg)", color: "var(--admin-ink)" }}>
                      <p className="font-bold">{tr("Back up the database before running migrations.")}</p>
                      <p className="mt-1">{tr("Migrations change database structure or data. Run them in order. Rollback and reset controls are not available here.")}</p>
                    </div>

                    {pendingMigrations.length > 0 ? (
                      <div className="rounded-xl border p-4" style={{ borderColor: "var(--admin-warning-border)", background: "var(--admin-warning-bg)" }}>
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                          <div className="flex items-start gap-3">
                            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "var(--admin-warning)" }} />
                            <div>
                              <p className="text-sm font-bold text-[var(--admin-ink)]">{tr("{count} pending migrations need attention.", { count: pendingMigrations.length })}</p>
                              <p className="mt-1 text-xs leading-relaxed text-[var(--admin-ink)]">
                                {tr("{change} migrations need database changes. {existing} already exist in the database and need only a history update.", {
                                  change: changePendingCount,
                                  existing: existingPendingCount,
                                })}
                              </p>
                              {(migrationSummary?.optional || migrationSummary?.review) ? (
                                <p className="mt-1 text-[11px] text-[var(--admin-ink)]">
                                  {migrationSummary?.optional ? tr("{count} are not referenced by current code.", { count: migrationSummary.optional }) : ""}
                                  {migrationSummary?.optional && migrationSummary?.review ? " " : ""}
                                  {migrationSummary?.review ? tr("{count} need manual review.", { count: migrationSummary.review }) : ""}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          <Button size="sm" disabled={runningMigrations} onClick={() => void runAllPending()} className="shrink-0">
                            {runningMigrations ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
                            {runningMigrations ? tr("Running migrations...") : tr("Run all pending safely")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-xl border p-4 text-sm font-semibold" style={{ background: "var(--admin-success-bg)", borderColor: "var(--admin-success-border)", color: "var(--admin-success)" }}>
                        <CheckCircle2 className="h-5 w-5" />{tr("All migrations are applied.")}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
                  <CardHeader className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/50">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <CardTitle className="text-base font-bold text-[var(--admin-ink)]">{tr("Migration list")}</CardTitle>
                        <CardDescription className="mt-1 text-xs text-[var(--admin-muted)]">
                          {tr("Showing {shown} of {total} migrations. Open any row for full details.", { shown: filteredMigrations.length, total: migrationRows.length })}
                        </CardDescription>
                      </div>
                      <label className="relative block w-full lg:w-80">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                        <Input value={migrationSearch} onChange={(event) => setMigrationSearch(event.target.value)} placeholder={tr("Search migrations, tables or packages")} className="pl-9" />
                      </label>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-wrap gap-2">
                      {([
                        ["pending", tr("Pending"), migrationSummary?.pending ?? 0],
                        ["all", tr("All migrations"), migrationSummary?.total ?? 0],
                        ["applied", tr("Applied"), migrationSummary?.ran ?? 0],
                      ] as const).map(([id, label, count]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setMigrationFilter(id)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold transition"
                          style={migrationFilter === id
                            ? { background: "var(--admin-dark)", color: "var(--admin-dark-ink)", borderColor: "var(--admin-dark)" }
                            : { background: "var(--admin-card)", color: "var(--admin-ink)", borderColor: "var(--admin-line)" }}
                        >
                          {label}<span className="opacity-70">({count})</span>
                        </button>
                      ))}
                    </div>

                    <div className="overflow-hidden rounded-xl border border-[var(--admin-line)]">
                      {filteredMigrations.length === 0 ? (
                        <p className="p-6 text-center text-sm text-[var(--admin-muted)]">
                          {migrationFilter === "pending" && !migrationQuery ? tr("No pending migrations.") : tr("No matching migrations.")}
                        </p>
                      ) : (
                        <div className="max-h-[38rem] overflow-auto">
                          {filteredMigrations.map((migration) => {
                            const requirement = requirementMeta(migration);
                            return (
                              <details key={migration.name} className="group border-b border-[var(--admin-line)] last:border-b-0">
                                <summary className="flex cursor-pointer list-none items-start gap-3 p-3.5 hover:bg-[var(--admin-accent-soft)] [&::-webkit-details-marker]:hidden">
                                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--admin-muted)] transition-transform group-open:rotate-90" />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-bold text-[var(--admin-ink)]">{migration.title}</span>
                                      <ShadcnBadge className="shrink-0" style={migration.status === "ran" ? { background: "var(--admin-success-bg)", color: "var(--admin-success)", borderColor: "var(--admin-success-border)" } : migration.status === "pending" ? { background: "var(--admin-warning-bg)", color: "var(--admin-warning)", borderColor: "var(--admin-warning-border)" } : { color: "var(--admin-muted)", borderColor: "var(--admin-line)" }}>
                                        {migration.status === "ran" ? tr("Applied") : tr(migration.status === "skipped" ? "Skipped" : "Pending")}
                                      </ShadcnBadge>
                                      {requirement && (
                                        <ShadcnBadge className="shrink-0" style={requirement.style}>{requirement.label}</ShadcnBadge>
                                      )}
                                      {migration.source === "package" && (
                                        <ShadcnBadge className="shrink-0" style={{ color: "var(--admin-muted)", borderColor: "var(--admin-line)" }}>
                                          {migration.package ? tr("Package: {package}", { package: migration.package }) : tr("Package")}
                                        </ShadcnBadge>
                                      )}
                                    </div>
                                    <p className="mt-1 break-all font-mono text-[11px] text-[var(--admin-muted)]">{migration.name}</p>
                                    <p className="mt-1 text-[11px] text-[var(--admin-muted)]">{migrationImpact(migration)}</p>
                                  </div>
                                  <div className="hidden shrink-0 text-right sm:block">
                                    {migration.status === "ran" ? (
                                      <span className="text-[11px] text-[var(--admin-muted)]">{tr("Applied · batch {batch}", { batch: migration.batch ?? "-" })}</span>
                                    ) : migration.status === "pending" ? (
                                      <span className="text-[11px] text-[var(--admin-muted)]">{migration.schema_state === "complete" ? tr("Schema present") : tr("Needs changes")}</span>
                                    ) : null}
                                  </div>
                                </summary>
                                <div className="space-y-3 border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4">
                                  <div className="grid gap-4 lg:grid-cols-2">
                                    <div>
                                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[var(--admin-muted)]">{tr("What this migration does")}</p>
                                      {migration.operations.length === 0 ? (
                                        <p className="text-[11px] text-[var(--admin-muted)]">{tr("No table changes detected.")}</p>
                                      ) : (
                                        <div className="space-y-1.5">
                                          {migration.operations.map((op, index) => {
                                            const missing = migration.missing_columns.filter((item) => item.table === op.table).map((item) => item.column);
                                            return (
                                              <div key={`${op.action}-${op.table}-${index}`} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                                <span className="font-semibold text-[var(--admin-ink)]">
                                                  {op.action === "create_table"
                                                    ? tr("Creates table {table}", { table: op.table })
                                                    : op.action === "alter_table"
                                                      ? (op.indexes_only ? tr("Adds indexes or constraints to {table}", { table: op.table }) : tr("Adds columns to {table}", { table: op.table }))
                                                      : tr("Updates data in {table}", { table: op.table })}
                                                </span>
                                                {op.columns && op.columns.length > 0 && <span className="text-[var(--admin-muted)]">: {op.columns.join(", ")}</span>}
                                                {op.action === "data" && op.key_column && op.key_value && <span className="text-[var(--admin-muted)]">({op.key_column}: {op.key_value})</span>}
                                                {op.action === "data" && (
                                                  <span className="inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold" style={op.present === true ? { background: "var(--admin-success-bg)", color: "var(--admin-success)", borderColor: "var(--admin-success-border)" } : op.present === false ? { background: "var(--admin-danger-bg)", color: "var(--admin-danger)", borderColor: "var(--admin-danger-border)" } : { color: "var(--admin-muted)", borderColor: "var(--admin-line)" }}>
                                                    {op.present === true ? tr("Already present") : op.present === false ? tr("Missing") : tr("Manual review")}
                                                  </span>
                                                )}
                                                {missing.length > 0 && <span className="inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold" style={{ background: "var(--admin-danger-bg)", color: "var(--admin-danger)", borderColor: "var(--admin-danger-border)" }}>{tr("Missing columns")}: {missing.join(", ")}</span>}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                    <div>
                                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[var(--admin-muted)]">{tr("Database verification")}</p>
                                      {migration.table_status.length === 0 ? (
                                        <p className="text-[11px] text-[var(--admin-muted)]">{tr("No table schema check is available for this migration.")}</p>
                                      ) : (
                                        <div className="space-y-2">
                                          {migration.table_status.map((status) => (
                                            <div key={status.name} className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] p-2.5">
                                              <div className="flex flex-wrap items-center gap-2">
                                                <span className="break-all font-mono text-[11px] font-bold text-[var(--admin-ink)]">{status.name}</span>
                                                <ShadcnBadge className="shrink-0" style={status.exists ? { background: "var(--admin-success-bg)", color: "var(--admin-success)", borderColor: "var(--admin-success-border)" } : { background: "var(--admin-danger-bg)", color: "var(--admin-danger)", borderColor: "var(--admin-danger-border)" }}>
                                                  {status.exists ? tr("Table exists") : tr("Table missing")}
                                                </ShadcnBadge>
                                              </div>
                                              {status.columns.length > 0 && <p className="mt-1 break-all text-[11px] text-[var(--admin-muted)]">{tr("Columns")}: {status.columns.join(", ")}</p>}
                                              {status.missing_columns.length > 0 && <p className="mt-1 break-all text-[11px] font-semibold" style={{ color: "var(--admin-danger)" }}>{tr("Missing columns")}: {status.missing_columns.join(", ")}</p>}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      <div className="mt-2 text-[11px] text-[var(--admin-muted)]">
                                        <span className="font-semibold" style={{ color: migration.used_in_code ? "var(--admin-success)" : "var(--admin-muted)" }}>
                                          {migration.used_in_code ? tr("Referenced by current project code") : tr("Not referenced by current project code")}
                                        </span>
                                        {migration.used_by.length > 0 && (
                                          <ul className="mt-1 space-y-0.5 break-all font-mono text-[10px]">
                                            {migration.used_by.map((file) => <li key={file}>{file}</li>)}
                                          </ul>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--admin-line)] pt-2 text-[11px] text-[var(--admin-muted)]">
                                    <span>{tr("File")}: <span className="break-all font-mono">{migration.file}</span></span>
                                    {migration.package && <span>{tr("Package")}: {migration.package}</span>}
                                  </div>
                                  {requirement && (
                                    <p className="rounded-lg border px-3 py-2 text-[11px] leading-relaxed" style={{ borderColor: "var(--admin-line)", background: "var(--admin-card)", color: "var(--admin-ink)" }}>
                                      {requirement.explanation}
                                    </p>
                                  )}
                                </div>
                              </details>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )
          )}

          {activeTab === "file-system" && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  { label: tr("PHP Runtime"), value: data?.system?.php_version || "8.2" },
                  { label: tr("Laravel Framework"), value: data?.system?.laravel_version || "11.x" },
                  { label: tr("Active Cache Driver"), value: data?.system?.cache_driver || "file" },
                  { label: tr("Active Filesystem"), value: data?.system?.filesystem_driver || "local" },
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
                        {tr("S3 File System Configuration")}</CardTitle>
                    </div>
                    <CardDescription className="text-xs text-slate-500">
                      {tr("Switch between local public storage and Amazon S3 / S3-compatible object storage.")}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Filesystem Driver")}</label>
                      <select
                        value={settings.FILESYSTEM_DRIVER || "local"}
                        onChange={(e) => setField("FILESYSTEM_DRIVER", e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                      >
                        <option value="local">{tr("Local Storage")}</option>
                        <option value="s3">{tr("Amazon S3 / Compatible")}</option>
                      </select>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("AWS Access Key ID")}</label>
                        <Input
                          value={settings.AWS_ACCESS_KEY_ID || ""}
                          onChange={(e) => setField("AWS_ACCESS_KEY_ID", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("AWS Secret Access Key")}</label>
                        <SecretInput
                          secretKey="AWS_SECRET_ACCESS_KEY"
                          value={settings.AWS_SECRET_ACCESS_KEY || ""}
                          onChange={(v) => setField("AWS_SECRET_ACCESS_KEY", v)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("AWS Default Region")}</label>
                        <Input
                          placeholder="me-central-1"
                          value={settings.AWS_DEFAULT_REGION || ""}
                          onChange={(e) => setField("AWS_DEFAULT_REGION", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("AWS Bucket")}</label>
                        <Input
                          value={settings.AWS_BUCKET || ""}
                          onChange={(e) => setField("AWS_BUCKET", e.target.value)}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("AWS CDN / Public URL")}</label>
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
                      {tr("Save File System Settings")}</Button>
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
                        {tr("Cache & Session Configuration")}</CardTitle>
                    </div>
                    <CardDescription className="text-xs text-slate-500">
                      {tr("Configure file or Redis caching for high-traffic catalog and search lookups.")}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Cache Driver")}</label>
                        <select
                          value={settings.CACHE_DRIVER || "file"}
                          onChange={(e) => setField("CACHE_DRIVER", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="file">{tr("File")}</option>
                          <option value="redis">{tr("Redis")}</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Session Driver")}</label>
                        <select
                          value={settings.SESSION_DRIVER || "file"}
                          onChange={(e) => setField("SESSION_DRIVER", e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
                        >
                          <option value="file">{tr("File")}</option>
                          <option value="redis">{tr("Redis")}</option>
                          <option value="database">{tr("Database")}</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Redis Host")}</label>
                      <Input
                        placeholder="127.0.0.1"
                        value={settings.REDIS_HOST || "127.0.0.1"}
                        onChange={(e) => setField("REDIS_HOST", e.target.value)}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Redis Port")}</label>
                        <Input
                          placeholder="6379"
                          value={settings.REDIS_PORT || "6379"}
                          onChange={(e) => setField("REDIS_PORT", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Redis Password")}</label>
                        <SecretInput
                          secretKey="REDIS_PASSWORD"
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
                      {tr("Save Cache Settings")}</Button>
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
                  title: tr("Google Login"),
                  subtitle: tr("Sign in with Google OAuth 2.0"),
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
                  title: tr("Facebook Login"),
                  subtitle: tr("Meta OAuth social authentication"),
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
                  title: tr("X (Twitter) Login"),
                  subtitle: tr("Sign in with X OAuth 2.0"),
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
                  title: tr("Sign in with Apple"),
                  subtitle: tr("Privacy-first Apple ID authentication"),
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
                        {isOn(provider.toggleKey) ? tr("Enabled") : tr("Disabled")}
                      </ShadcnBadge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
                    <ToggleSwitch
                      checked={isOn(provider.toggleKey)}
                      onChange={(v) => setField(provider.toggleKey, v ? "1" : "0")}
                      label={tr("Enable {name} Sign-In", { name: provider.name })}
                    />
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Client ID")}</label>
                      <Input
                        value={settings[provider.idKey] || ""}
                        onChange={(e) => setField(provider.idKey, e.target.value)}
                        placeholder={tr("Enter {name} Client ID", { name: provider.name })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Client Secret")}</label>
                      <SecretInput
                        secretKey={provider.secretKey}
                        copyable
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
                        {tr("Copy")}</button>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => saveKeys([provider.toggleKey, provider.idKey, provider.secretKey])}
                      style={{ background: provider.btnBg }}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {tr("Save")}{" "}{provider.name} {tr("Credentials")}</button>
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
                  title: tr("Facebook Messenger Chat"),
                  saveLabel: tr("Save Messenger"),
                  desc: tr("Embed live Messenger chat widget on storefront pages."),
                  toggleKey: "facebook_chat",
                  fieldKey: "FACEBOOK_PAGE_ID",
                  fieldLabel: tr("Facebook Page ID"),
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
                  title: tr("Facebook Comments"),
                  saveLabel: tr("Save Comments"),
                  desc: tr("Enable Facebook social comment plugin on product pages."),
                  toggleKey: "facebook_comment",
                  fieldKey: "FACEBOOK_APP_ID",
                  fieldLabel: tr("Facebook App ID"),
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
                  title: tr("Meta / Facebook Pixel"),
                  saveLabel: tr("Save Pixel"),
                  desc: tr("Track conversions, add-to-cart, and ad attribution events."),
                  toggleKey: "facebook_pixel",
                  fieldKey: "FACEBOOK_PIXEL_ID",
                  fieldLabel: tr("Facebook Pixel ID"),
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
                      label={tr("Activation Status")}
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
                      {fb.saveLabel}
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
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{tr("Google Analytics (GA4)")}</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          {tr("Measure storefront traffic, funnel drop-off, and ecommerce events.")}</CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_analytics") ? "success" : "secondary"}>
                      {isOn("google_analytics") ? tr("Active") : tr("Off")}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_analytics")}
                    onChange={(v) => setField("google_analytics", v ? "1" : "0")}
                    label={tr("Enable Google Analytics")}
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Measurement / Tracking ID")}</label>
                    <SecretInput
                      placeholder={tr("G-XXXXXXXXXX")}
                      value={settings.TRACKING_ID || ""}
                      onChange={(v) => setField("TRACKING_ID", v)}
                      copyable
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveKeys(["google_analytics", "TRACKING_ID"])}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#E37400] px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {tr("Save Analytics")}</button>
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
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{tr("Google reCAPTCHA v3")}</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          {tr("Protect registration and login forms against automated bots.")}</CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_recaptcha") ? "success" : "secondary"}>
                      {isOn("google_recaptcha") ? tr("Active") : tr("Off")}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_recaptcha")}
                    onChange={(v) => setField("google_recaptcha", v ? "1" : "0")}
                    label={tr("Enable Google reCAPTCHA")}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Site Key")}</label>
                      <Input
                        value={settings.CAPTCHA_KEY || ""}
                        onChange={(e) => setField("CAPTCHA_KEY", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Secret Key")}</label>
                      <SecretInput
                        secretKey="RECAPTCHA_SECRET_KEY"
                        copyable
                        value={settings.RECAPTCHA_SECRET_KEY || ""}
                        onChange={(v) => setField("RECAPTCHA_SECRET_KEY", v)}
                      />
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[
                      { k: "recaptcha_customer_register", label: tr("Customer Register") },
                      { k: "recaptcha_customer_login", label: tr("Customer Login") },
                      { k: "recaptcha_seller_register", label: tr("Seller Register") },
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
                    {tr("Save reCAPTCHA")}</button>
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
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{tr("Google Maps")}</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          {tr("Enable address autocomplete and delivery pin selection at checkout.")}</CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_map") ? "success" : "secondary"}>
                      {isOn("google_map") ? tr("Active") : tr("Off")}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_map")}
                    onChange={(v) => setField("google_map", v ? "1" : "0")}
                    label={tr("Enable Google Maps")}
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Maps API Key")}</label>
                    <SecretInput
                      secretKey="MAP_API_KEY"
                      copyable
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
                    {tr("Save Google Maps")}</button>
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
                        <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{tr("Google Firebase (FCM Push)")}</CardTitle>
                        <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                          {tr("Send real-time order & RFQ push notifications to web and mobile apps.")}</CardDescription>
                      </div>
                    </div>
                    <ShadcnBadge variant={isOn("google_firebase") ? "success" : "secondary"}>
                      {isOn("google_firebase") ? tr("Active") : tr("Off")}
                    </ShadcnBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <ToggleSwitch
                    checked={isOn("google_firebase")}
                    onChange={(v) => setField("google_firebase", v ? "1" : "0")}
                    label={tr("Enable Firebase Push Notifications")}
                  />
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("FCM Server Key")}</label>
                    <SecretInput
                      secretKey="FCM_SERVER_KEY"
                      copyable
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
                    {tr("Save Firebase")}</button>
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
                  <CardTitle className="text-sm font-black text-slate-950">{tr("General Business Settings")}</CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-500">
                  {tr("Core identity, contact metadata, and storefront maintenance mode.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { key: "website_name", label: tr("Website Name") },
                    { key: "site_motto", label: tr("Site Motto") },
                    { key: "contact_phone", label: tr("Contact Phone") },
                    { key: "contact_email", label: tr("Contact Email") },
                    { key: "contact_address", label: tr("Contact Address") },
                    { key: "meta_title", label: tr("Default Meta Title") },
                    { key: "meta_description", label: tr("Default Meta Description") },
                    { key: "frontend_copyright_text", label: tr("Footer Copyright Text") },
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
                  label={tr("Maintenance Mode")}
                  description={tr("Temporarily pause public storefront access during upgrades")}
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
                  {tr("Save General Settings")}</Button>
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
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Configuration Guidelines")}</h2>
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
        </AdminTabPanel>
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
