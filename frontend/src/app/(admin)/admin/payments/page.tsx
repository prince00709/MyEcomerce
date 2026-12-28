"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { pushShallowAdminHref } from "@/lib/admin-tab-navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Landmark,
  Pencil,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShadcnBadge } from "@/components/ui/shadcn-badge";
import { SubTabs, type SubTabItem } from "@/components/ui/SubTabs";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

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
  manual_payment_methods: Array<{ id: number; type: string; heading: string; description: string }>;
}

type PaymentTab = "methods" | "offline";
const VALID_TABS: PaymentTab[] = ["methods", "offline"];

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
      aria-label={label || tr("Toggle")}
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
    get label() { return tr("SSLCommerz Store ID"); },
    placeholder: "your_store_id",
    required: true,
  },
  SSLCOMMERZ_STORE_PASSWD: {
    get label() { return tr("SSLCommerz Store Password"); },
    placeholder: "your_store_password",
    secret: true,
    required: true,
  },
  BKASH_APP_KEY: {
    get label() { return tr("bKash App Key"); },
    get placeholder() { return tr("bKash Merchant App Key"); },
    required: true,
  },
  BKASH_APP_SECRET: {
    get label() { return tr("bKash App Secret"); },
    get placeholder() { return tr("bKash Merchant App Secret"); },
    secret: true,
    required: true,
  },
  BKASH_USERNAME: {
    get label() { return tr("bKash Username"); },
    get placeholder() { return tr("bKash tokenized checkout username"); },
    required: true,
  },
  BKASH_PASSWORD: {
    get label() { return tr("bKash Password"); },
    get placeholder() { return tr("bKash tokenized checkout password"); },
    secret: true,
    required: true,
  },
  NAGAD_MERCHANT_ID: {
    get label() { return tr("Nagad Merchant ID"); },
    get placeholder() { return tr("Nagad Merchant ID"); },
    required: true,
  },
  NAGAD_MERCHANT_NUMBER: {
    get label() { return tr("Nagad Merchant Number"); },
    get placeholder() { return tr("Nagad merchant wallet number"); },
  },
  NAGAD_PG_PUBLIC_KEY: {
    get label() { return tr("Nagad PG Public Key"); },
    get placeholder() { return tr("Nagad payment gateway public key"); },
    secret: true,
    required: true,
  },
  NAGAD_MERCHANT_PRIVATE_KEY: {
    get label() { return tr("Nagad Merchant Private Key"); },
    get placeholder() { return tr("Merchant RSA private key"); },
    secret: true,
    required: true,
  },
  SAUDI_BANK_NAME: {
    get label() { return tr("Bank Name (Bangladesh / International)"); },
    get placeholder() { return tr("BRAC Bank / Dutch-Bangla Bank — Bangladesh"); },
    required: true,
  },
  SAUDI_BANK_BENEFICIARY: {
    get label() { return tr("Beneficiary Name"); },
    get placeholder() { return tr("MarketHub Commerce Ltd."); },
    required: true,
  },
  SAUDI_BANK_IBAN: {
    get label() { return tr("Routing / SWIFT / IBAN"); },
    get placeholder() { return tr("DBBLBDDH / Routing # 090261728"); },
    required: true,
  },
  SAUDI_BANK_ACCOUNT_NUMBER: {
    get label() { return tr("Account Number"); },
    get placeholder() { return tr("Bank account number"); },
  },
  STRIPE_KEY: {
    get label() { return tr("Stripe Publishable Key"); },
    get placeholder() { return tr("pk_test_... or pk_live_..."); },
  },
  STRIPE_SECRET: {
    get label() { return tr("Stripe Secret Key"); },
    get placeholder() { return tr("sk_test_... or sk_live_..."); },
    secret: true,
  },
  PAYPAL_CLIENT_ID: {
    get label() { return tr("PayPal Client ID"); },
    get placeholder() { return tr("PayPal REST Client ID"); },
  },
  PAYPAL_CLIENT_SECRET: {
    get label() { return tr("PayPal Client Secret"); },
    get placeholder() { return tr("PayPal REST Secret"); },
    secret: true,
  },
};

function MethodIcon({ method }: { method: PaymentMethodCardData }) {
  if (method.key === "sslcommerz" || method.key === "stripe") return <CreditCard className="h-5 w-5 text-white" />;
  if (method.key === "bkash" || method.key === "nagad") return <CheckCircle2 className="h-5 w-5 text-white" />;
  if (method.key === "paypal") return <Globe className="h-5 w-5 text-white" />;
  if (method.key === "bank_transfer") return <Landmark className="h-5 w-5 text-white" />;
  if (method.key === "cash_payment") return <Banknote className="h-5 w-5 text-white" />;
  if (method.key === "offline_payment") return <Building2 className="h-5 w-5 text-white" />;
  return <span className="text-xs font-black text-white">{method.abbr || method.key.slice(0, 2).toUpperCase()}</span>;
}

const GATEWAY_LOGOS: Record<string, string> = {
  sslcommerz: "/payment-logos/sslcommerz.svg",
  bkash: "/payment-logos/bkash.svg",
  nagad: "/payment-logos/nagad.svg",
  bank_transfer: "/payment-logos/bank-transfer.svg",
  cash_payment: "/payment-logos/cod.svg",
  stripe: "/payment-logos/stripe.svg",
  paypal: "/payment-logos/paypal.svg",
};

const GATEWAY_STYLE: Record<
  string,
  { headerBg: string; badgeBg: string; btnBg: string; saveLabel: string }
> = {
  sslcommerz: {
    headerBg: "rgba(15, 76, 129, 0.09)",
    badgeBg: "linear-gradient(135deg, #0F4C81, #1E88E5)",
    btnBg: "linear-gradient(90deg, #0F4C81, #1E88E5)",
    get saveLabel() { return tr("Save SSLCommerz"); },
  },
  bkash: {
    headerBg: "rgba(226, 19, 110, 0.08)",
    badgeBg: "linear-gradient(135deg, #E2136E, #FF5CA1)",
    btnBg: "linear-gradient(90deg, #E2136E, #FF5CA1)",
    get saveLabel() { return tr("Save bKash"); },
  },
  nagad: {
    headerBg: "rgba(247, 148, 29, 0.10)",
    badgeBg: "linear-gradient(135deg, #F7941D, #E2136E)",
    btnBg: "linear-gradient(90deg, #F7941D, #E2136E)",
    get saveLabel() { return tr("Save Nagad"); },
  },
  bank_transfer: {
    headerBg: "rgba(29, 78, 216, 0.08)",
    badgeBg: "linear-gradient(135deg, #1D4ED8, #3B82F6)",
    btnBg: "linear-gradient(90deg, #1D4ED8, #3B82F6)",
    get saveLabel() { return tr("Save Bank Transfer"); },
  },
  cash_payment: {
    headerBg: "rgba(22, 163, 74, 0.08)",
    badgeBg: "linear-gradient(135deg, #16A34A, #4ADE80)",
    btnBg: "linear-gradient(90deg, #16A34A, #4ADE80)",
    get saveLabel() { return tr("Save COD"); },
  },
  stripe: {
    headerBg: "rgba(99, 91, 255, 0.09)",
    badgeBg: "linear-gradient(135deg, #635BFF, #8B7CFF)",
    btnBg: "linear-gradient(90deg, #635BFF, #8B7CFF)",
    get saveLabel() { return tr("Save Stripe"); },
  },
  paypal: {
    headerBg: "rgba(0, 48, 135, 0.08)",
    badgeBg: "linear-gradient(135deg, #003087, #009CDE)",
    btnBg: "linear-gradient(90deg, #003087, #009CDE)",
    get saveLabel() { return tr("Save PayPal"); },
  },
  offline_payment: {
    headerBg: "rgba(51, 65, 85, 0.08)",
    badgeBg: "linear-gradient(135deg, #334155, #64748B)",
    btnBg: "linear-gradient(90deg, #334155, #64748B)",
    get saveLabel() { return tr("Save Offline"); },
  },
};

function PaymentMethodCard({
  method,
  onToggle,
  onSaveCredentials,
}: {
  method: PaymentMethodCardData;
  onToggle: (key: string, next: boolean, title?: string) => Promise<void>;
  onSaveCredentials: (
    key: string,
    credentials: Record<string, string>,
    sandbox?: boolean,
    title?: string,
  ) => Promise<void>;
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

  const theme =
    GATEWAY_STYLE[method.key] || {
      headerBg: "rgba(100, 116, 139, 0.08)",
      badgeBg: method.color || "#475569",
      btnBg: method.color || "#475569",
      saveLabel: tr("Save Settings"),
    };

  const credentialKeys = Object.keys(formCreds);
  const hasForm = credentialKeys.length > 0 || method.supports_sandbox;

  const handleToggle = async (next: boolean) => {
    const ok = await confirmAction({
      title: next ? tr("Enable {title}?", { title: method.title }) : tr("Disable {title}?", { title: method.title }),
      text: next
        ? tr("This payment method will be shown on the checkout page.")
        : tr("This payment method will be hidden from the checkout page."),
      confirmButtonText: next ? tr("Enable") : tr("Disable"),
      icon: next ? "question" : "warning",
      danger: !next,
    });
    if (!ok) return;
    setToggling(true);
    try {
      await onToggle(method.key, next, method.title);
    } finally {
      setToggling(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Save {title} settings?", { title: method.title }),
      text: method.supports_sandbox
        ? tr("Credentials will be updated. Sandbox Mode will be {OFF}.", { OFF: sandbox ? "ON" : "OFF" })
        : tr("The payment credentials will be updated."),
      confirmButtonText: tr("Save changes"),
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      await onSaveCredentials(
        method.key,
        formCreds,
        method.supports_sandbox ? sandbox : undefined,
        method.title,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
      <CardHeader
        className="border-b border-black/5 pb-3.5"
        style={{ background: `linear-gradient(135deg, ${theme.headerBg} 0%, transparent 100%)` }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {GATEWAY_LOGOS[method.key] ? (
              <span className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-black/5 bg-white px-2.5 shadow-sm">
                <img
                  src={GATEWAY_LOGOS[method.key]}
                  alt={tr("{title} logo", { title: method.title })}
                  className="h-6 w-auto max-w-[104px] object-contain"
                />
              </span>
            ) : (
              <span
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm"
                style={{ background: theme.badgeBg }}
              >
                <MethodIcon method={method} />
              </span>
            )}
            <div className="min-w-0">
              <CardTitle className="text-sm font-black text-[var(--admin-ink)]">{method.title}</CardTitle>
              <CardDescription className="text-[11px] text-[var(--admin-muted)]">
                {method.badges.join(" · ")}
              </CardDescription>
            </div>
          </div>
          <ShadcnBadge variant={method.active ? "success" : "secondary"}>
            {method.active ? tr("Enabled") : tr("Disabled")}
          </ShadcnBadge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-3">
          <div>
            <p className="text-xs font-bold text-[var(--admin-ink)]">{tr("Activation Status")}</p>
            <p className="text-[11px] text-[var(--admin-muted)]">
              {method.active ? tr("Visible on checkout") : tr("Hidden on checkout")}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={method.active}
            aria-label={method.active ? tr("Disable {title}", { title: method.title }) : tr("Enable {title}", { title: method.title })}
            disabled={toggling}
            onClick={() => void handleToggle(!method.active)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
              method.active ? "bg-emerald-600" : "bg-slate-300"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                method.active ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {hasForm ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            {credentialKeys.map((fieldKey) => {
              const meta = FIELD_META[fieldKey] || { label: fieldKey.replace(/_/g, " "), placeholder: "" };
              const isSecret = Boolean(meta.secret);
              const isShown = Boolean(visibleSecrets[fieldKey]);
              return (
                <div key={fieldKey}>
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{meta.label}</label>
                  <div className="relative">
                    <input
                      type={isSecret && !isShown ? "password" : "text"}
                      required={Boolean(meta.required) && !isSecret}
                      value={formCreds[fieldKey] ?? ""}
                      onChange={(e) => setFormCreds((prev) => ({ ...prev, [fieldKey]: e.target.value }))}
                      placeholder={
                        isSecret && (method.credentials?.[fieldKey] === "********")
                          ? tr("Saved — leave masked to keep existing secret")
                          : meta.placeholder
                      }
                      className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3 pe-9 text-xs font-medium text-[var(--admin-ink)] outline-none transition focus:border-[var(--admin-accent-strong)] focus:bg-[var(--admin-card)]"
                    />
                    {isSecret && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setVisibleSecrets((prev) => ({ ...prev, [fieldKey]: !prev[fieldKey] }))}
                        className="absolute end-1.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)] cursor-pointer"
                        title={isShown ? tr("Hide secret") : tr("Show secret")}
                      >
                        {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {method.supports_sandbox && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-3">
                  <div>
                    <p className="text-xs font-bold text-[var(--admin-ink)]">{tr("Sandbox Mode")}</p>
                    {method.sandbox_hint && (
                      <p className="text-[11px] text-[var(--admin-muted)]">{method.sandbox_hint}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={sandbox}
                    aria-label={tr("{title} Sandbox Mode", { title: method.title })}
                    onClick={() => setSandbox((s) => !s)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      sandbox ? "bg-amber-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        sandbox ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              style={{ background: theme.btnBg }}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? tr("Saving...") : theme.saveLabel}
            </button>
          </form>
        ) : (
          <>
            <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-3 text-[11px] leading-relaxed text-[var(--admin-muted)]">
              {method.sandbox_hint ||
                tr("Toggle the switch above to immediately enable or hide this payment method on the storefront checkout page.")}
            </div>
            <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--admin-bg)] px-2.5 py-2 text-[11px] font-bold text-[var(--admin-ink)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>{tr("No API credentials required")}</span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function AdminPaymentsContent() {
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawTab = (searchParams.get("tab") || "methods") as PaymentTab;
  const activeTab: PaymentTab = VALID_TABS.includes(rawTab) ? rawTab : "methods";

  const [manual, setManual] = useState({ type: "bank_payment", heading: "", description: "" });
  const [editingManualId, setEditingManualId] = useState<number | null>(null);
  const [methodsGroup, setMethodsGroup] = useState<"local" | "international">("local");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-payments"],
    queryFn: async () => (await apiClient.get<ApiResponse<PaymentsPayload>>("/admin/payments")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const handleTabSelect = (tab: PaymentTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    const nextHref = `/admin/payments?${params.toString()}`;
    if (!pushShallowAdminHref(nextHref)) {
      router.replace(nextHref, { scroll: false });
    }
  };

  const handleToggleMethod = async (key: string, active: boolean, title?: string) => {
    const name = title || key.replace(/_/g, " ");
    try {
      await apiClient.post("/admin/payments/toggle", { key, active });
      await notifySuccess(
        active ? tr("Payment method enabled") : tr("Payment method disabled"),
        active ? tr("{name} is now visible on checkout.", { name: name }) : `${name} is hidden from checkout.`,
      );
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleSaveCredentials = async (
    key: string,
    credentials: Record<string, string>,
    sandbox?: boolean,
    title?: string,
  ) => {
    const name = title || key.replace(/_/g, " ");
    try {
      await apiClient.post("/admin/payments/credentials", { key, credentials, sandbox });
      await notifySuccess(tr("Credentials saved"), tr("{name} settings were updated successfully.", { name: name }));
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const resetManualForm = () => {
    setManual({ type: "bank_payment", heading: "", description: "" });
    setEditingManualId(null);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = editingManualId !== null;
    const ok = await confirmAction({
      title: isEdit ? tr("Update manual payment method?") : tr("Add manual payment method?"),
      text: isEdit
        ? tr("\"{heading}\" will be updated with the new details.", { heading: manual.heading })
        : tr("\"{heading}\" will be added to the offline payment list.", { heading: manual.heading }),
      confirmButtonText: isEdit ? tr("Update method") : tr("Add method"),
      icon: "question",
    });
    if (!ok) return;
    try {
      if (isEdit) {
        await apiClient.put(`/admin/manual-payments/${editingManualId}`, manual);
        await notifySuccess(tr("Manual payment method updated"), tr("{heading} was updated successfully.", { heading: manual.heading }));
      } else {
        await apiClient.post("/admin/manual-payments", manual);
        await notifySuccess(tr("Manual payment method added"), tr("{heading} is now in the offline payment list.", { heading: manual.heading }));
      }
      resetManualForm();
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading || !data) return <TableSkeleton rows={6} cols={4} />;

  const internationalMethods = (data.other_methods || []).filter(
    (m) => m.key !== "offline_payment" && m.key !== "wallet_system"
  );
  const onlineGateways = [...(data.ksa_methods || []), ...internationalMethods];
  const activeGatewayCount = onlineGateways.filter((m) => m.active).length;
  const totalGatewayCount = onlineGateways.length;
  const sandboxCount = [...(data.ksa_methods || []), ...(data.other_methods || [])].filter(
    (m) => m.supports_sandbox && m.sandbox,
  ).length;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tr("Bangladesh & International Payment Methods")}
        subtitle={tr("Enable/disable payment methods, configure API credentials, and toggle Sandbox Mode for testing. Inactive payment methods are automatically hidden on the checkout page.")}
        badge={`${activeGatewayCount}/${totalGatewayCount} Active`}
        actions={
          <>
            <button
              type="button"
              onClick={() => qc.invalidateQueries({ queryKey: ["admin-payments"] })}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-extrabold text-[var(--sg-ink)] hover:border-[var(--sg-black)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{tr("Refresh")}</span>
            </button>
            <Link
              href="/checkout"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-50 px-3.5 text-xs font-extrabold text-sky-700 transition hover:bg-sky-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{tr("Preview Checkout Page")}</span>
            </Link>
          </>
        }
      />

      <StatStrip
        items={[
          { label: tr("Active Gateways"), value: `${activeGatewayCount} / ${totalGatewayCount}`, tone: "success" },
          { label: tr("Gateways in Sandbox"), value: sandboxCount, tone: sandboxCount > 0 ? "warning" : "default" },
        ]}
      />

      {/* In-page tab bar superseded by shared AdminModuleTabs */}

      <AdminTabPanel tabKey={activeTab} className="space-y-6">
      {/* Tab 1: All online gateways with Local / International sub-tabs */}
      {activeTab === "methods" && (() => {
        const international = internationalMethods;
        const groupTabs: SubTabItem[] = [
          { id: "local", label: tr("Local Gateways"), badge: (data.ksa_methods || []).length },
          { id: "international", label: tr("International / General"), badge: international.length },
        ];
        const shown = methodsGroup === "local" ? data.ksa_methods || [] : international;
        return (
          <div className="space-y-4">
            <SubTabs
              items={groupTabs}
              activeId={methodsGroup}
              onChange={(id) => setMethodsGroup(id === "international" ? "international" : "local")}
              ariaLabel={tr("Payment gateway groups")}
            />
            <AdminTabPanel tabKey={methodsGroup} className="grid gap-5 lg:grid-cols-3">
              {shown.map((method) => (
                <PaymentMethodCard
                  key={method.key}
                  method={method}
                  onToggle={handleToggleMethod}
                  onSaveCredentials={handleSaveCredentials}
                />
              ))}
            </AdminTabPanel>
          </div>
        );
      })()}

      {/* Tab 2: Offline Payments (manual methods) */}
      {activeTab === "offline" && (() => {
        const offlineGateway = (data.other_methods || []).find((m) => m.key === "offline_payment");
        const offlineEnabled = Boolean(offlineGateway?.active);
        return (
          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-[var(--sg-black)]">{tr("Offline / Manual Payment Methods")}</h2>
                <p className="text-xs text-[var(--sg-muted)]">
                  {tr("Bank accounts, bKash/Nagad manual payments, cheques, and custom offline instructions. Shown on checkout when offline payment is enabled.")}</p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--sg-border)] px-3 py-2">
                <span className="text-xs font-bold text-[var(--sg-ink)]">{tr("Offline Payment")}</span>
                <ToggleSwitch
                  checked={offlineEnabled}
                  label={tr("Enable offline payment")}
                  onChange={async (next) => {
                    const ok = await confirmAction({
                      title: next ? tr("Enable offline payment?") : tr("Disable offline payment?"),
                      text: next
                        ? tr("Manual payment methods will be shown on checkout.")
                        : tr("Manual payment methods will stay saved but hidden from checkout."),
                      confirmButtonText: next ? tr("Enable") : tr("Disable"),
                      icon: next ? "question" : "warning",
                      danger: !next,
                    });
                    if (ok) await handleToggleMethod("offline_payment", next, "Offline payment");
                  }}
                />
              </div>
            </div>
            {!offlineEnabled && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
                {tr("Offline payment is disabled. Manual methods below stay saved but are hidden from checkout.")}</p>
            )}
            <form onSubmit={handleManualSubmit} className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <Select value={manual.type} onChange={(e) => setManual({ ...manual, type: e.target.value })}>
                  <option value="bank_payment">{tr("Bank Account / Transfer")}</option>
                  <option value="custom_payment">{tr("bKash / Nagad / Custom")}</option>
                  <option value="check_payment">{tr("Cheque")}</option>
                </Select>
              </div>
              <div className="sm:col-span-4">
                <Input
                  required
                  value={manual.heading}
                  onChange={(e) => setManual({ ...manual, heading: e.target.value })}
                  placeholder={tr("Method Heading (e.g. BRAC Bank — B2B)")}
                />
              </div>
              <div className="sm:col-span-4">
                <Input
                  value={manual.description}
                  onChange={(e) => setManual({ ...manual, description: e.target.value })}
                  placeholder={tr("Account number / transfer instructions")}
                />
              </div>
              <div className="flex items-center gap-2 sm:col-span-1">
                <Button type="submit" size="sm" className="w-full">
                  {editingManualId !== null ? tr("Save") : tr("Add")}
                </Button>
              </div>
              {editingManualId !== null && (
                <div className="sm:col-span-12">
                  <button
                    type="button"
                    onClick={resetManualForm}
                    className="text-xs font-semibold text-[var(--sg-muted)] hover:text-[var(--sg-black)] cursor-pointer"
                  >
                    {tr("Cancel edit")}</button>
                </div>
              )}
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
                    <div className="mt-1 text-[var(--sg-muted)]">{m.description || tr("No instructions provided.")}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title={tr("Edit method")}
                      aria-label={tr("Edit {heading}", { heading: m.heading })}
                      onClick={() => {
                        setEditingManualId(m.id);
                        setManual({ type: m.type, heading: m.heading, description: m.description || "" });
                      }}
                      className="rounded-lg p-1.5 text-[var(--sg-ink)] hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title={tr("Delete method")}
                      aria-label={tr("Delete {heading}", { heading: m.heading })}
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: tr("Delete manual payment method?"),
                          text: tr("\"{heading}\" will be removed from the offline payment list. This cannot be undone.", { heading: m.heading }),
                          confirmButtonText: tr("Delete method"),
                          icon: "warning",
                          danger: true,
                        });
                        if (!ok) return;
                        try {
                          await apiClient.delete(`/admin/manual-payments/${m.id}`);
                          if (editingManualId === m.id) resetManualForm();
                          await notifySuccess(tr("Manual payment method deleted"), tr("{heading} was removed.", { heading: m.heading }));
                          qc.invalidateQueries({ queryKey: ["admin-payments"] });
                        } catch (err) {
                          await notifyError(getApiErrorMessage(err));
                        }
                      }}
                      className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {(data.manual_payment_methods || []).length === 0 && (
                <p className="py-8 text-center text-xs text-[var(--sg-muted)]">{tr("No custom manual payment methods yet.")}</p>
              )}
            </div>
          </div>
        );
      })()}
      </AdminTabPanel>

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
