"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Landmark,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Package,
  Phone,
  Printer,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { baseCurrencyCode, baseCurrencySymbol } from "@/lib/currency";
import { printCustomerProfileDocument } from "@/lib/export-print";
import { TableSkeleton } from "@/components/skeletons";
import { tr } from "@/lib/i18n";
import type { ApiResponse } from "@/types";

interface SellerDetailPayload {
  id: number;
  user_id: number;
  name: string;
  slug?: string;
  owner_name?: string;
  email?: string;
  phone?: string;
  address?: string | null;
  logo?: string | null;
  registration_approval: boolean;
  verification_status: boolean;
  email_verified: boolean;
  banned: boolean;
  is_suspicious: boolean;
  rating: number;
  num_of_reviews: number;
  followers_count: number;
  custom_followers: number;
  total_followers: number;
  commission_percentage?: number | null;
  admin_to_pay: number;
  admin_to_pay_formatted: string;
  total_sales: number;
  total_sales_formatted: string;
  total_paid_out: number;
  total_paid_out_formatted: string;
  products_count: number;
  published_products_count: number;
  orders_count: number;
  delivered_orders_count: number;
  cancelled_orders_count: number;
  bank_name?: string | null;
  bank_acc_name?: string | null;
  bank_acc_no?: string | null;
  bank_routing_no?: string | null;
  created_at_formatted?: string;
  lifecycle: {
    stage: { code: string; label: string; tone: string };
    steps: Array<{ key: string; label: string; completed: boolean; date?: string | null }>;
    metrics: {
      account_age_days: number;
      fulfillment_rate: number;
      cancellation_rate: number;
      payouts_count: number;
      withdrawals_count: number;
    };
    timeline: Array<{
      id: string;
      type: string;
      tone: string;
      title: string;
      description: string;
      date_formatted: string;
      order_encrypted_id?: string | null;
    }>;
  };
  recent_products: Array<{
    id: number;
    name: string;
    unit_price_formatted: string;
    published: boolean;
    current_stock: number;
    created_at_formatted?: string;
  }>;
  recent_orders: Array<{
    id: number;
    encrypted_id: string;
    code: string;
    date: string;
    items_count: number;
    grand_total_formatted: string;
    delivery_status: string;
    payment_status: string;
  }>;
  payments: Array<{
    id: number;
    amount_formatted: string;
    payment_method: string;
    txn_code?: string | null;
    payment_details?: string | null;
    created_at_formatted?: string;
  }>;
}

function getStageClasses(tone: string) {
  switch (tone) {
    case "emerald":
      return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25";
    case "violet":
      return "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25";
    case "sky":
      return "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25";
    case "amber":
      return "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25";
    case "rose":
      return "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25";
    default:
      return "bg-[var(--admin-raised)] text-[var(--admin-ink)] border-[var(--admin-line)]";
  }
}

export default function AdminSellerViewPage() {
  const params = useParams<{ id: string }>();
  const sellerId = Number(params?.id);
  const qc = useQueryClient();

  const [imgFailed, setImgFailed] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: "",
    payment_method: "bank_transfer",
    txn_code: "",
    payment_details: "",
  });

  const { data: seller, isLoading, isError, refetch } = useQuery<SellerDetailPayload>({
    queryKey: ["admin-seller-detail", sellerId],
    enabled: Number.isFinite(sellerId) && sellerId > 0,
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<SellerDetailPayload>>(
        `/admin/sellers/${sellerId}`
      );
      return res.data.data;
    },
  });

  const impersonateMutation = useMutation({
    mutationFn: async () => apiClient.post(`/admin/sellers/${sellerId}/impersonate`),
    onSuccess: async (res) => {
      await notifySuccess(res.data?.message || tr("Switching to seller portal..."));
      await qc.cancelQueries();
      qc.clear();
      window.location.assign(res.data?.data?.redirect || "/seller/dashboard");
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to login as seller"))),
  });

  const toggleBanMutation = useMutation({
    mutationFn: async () => apiClient.post(`/admin/sellers/${sellerId}/toggle-ban`),
    onSuccess: async (res) => {
      qc.invalidateQueries({ queryKey: ["admin-seller-detail", sellerId] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      await notifySuccess(res.data?.message || tr("Seller status updated"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const toggleSuspiciousMutation = useMutation({
    mutationFn: async () => apiClient.post(`/admin/sellers/${sellerId}/toggle-suspicious`),
    onSuccess: async (res) => {
      qc.invalidateQueries({ queryKey: ["admin-seller-detail", sellerId] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      await notifySuccess(res.data?.message || tr("Updated suspicious status"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      const amt = Number(payForm.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        throw new Error(tr("Please enter a valid payout amount greater than 0"));
      }
      return apiClient.post(`/admin/sellers/${sellerId}/pay`, {
        amount: amt,
        payment_method: payForm.payment_method,
        txn_code: payForm.txn_code || undefined,
        payment_details: payForm.payment_details || undefined,
      });
    },
    onSuccess: async () => {
      setPayOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-seller-detail", sellerId] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      await notifySuccess(tr("Payout recorded successfully"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError || !seller) {
    return (
      <div className="rounded-2xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-6 py-12 text-center">
        <h2 className="text-base font-bold text-[var(--admin-ink)]">
          {tr("Could not load this seller")}
        </h2>
        <p className="mt-1 text-sm text-[var(--admin-muted)]">
          {tr("The seller record did not load. Retry, or return to the seller list.")}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            className="admin-accent-btn inline-flex h-9 items-center rounded-full px-4 text-xs font-bold cursor-pointer"
          >
            {tr("Retry")}
          </button>
          <Link
            href="/admin/sellers"
            className="inline-flex h-9 items-center rounded-full border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]"
          >
            {tr("Back to Sellers")}
          </Link>
        </div>
      </div>
    );
  }

  const handleImpersonate = async () => {
    const ok = await confirmAction({
      title: tr("Sign in as {name}?", { name: seller.name }),
      text: tr(
        "You will enter the Seller Portal as this merchant with a Return to Admin banner at the top."
      ),
      confirmButtonText: tr("Login as Seller"),
      icon: "question",
    });
    if (!ok) return;
    impersonateMutation.mutate();
  };

  const handleToggleBan = async () => {
    const ok = await confirmAction({
      title: seller.banned
        ? tr("Unban seller {name}?", { name: seller.name })
        : tr("Ban seller {name}?", { name: seller.name }),
      text: seller.banned
        ? tr("This restores seller login and storefront operations.")
        : tr("Seller login and storefront operations will be disabled until unbanned."),
      confirmButtonText: seller.banned ? tr("Unban Seller") : tr("Yes, Ban Seller"),
      icon: "warning",
      danger: !seller.banned,
    });
    if (!ok) return;
    toggleBanMutation.mutate();
  };

  const handleToggleSuspicious = async () => {
    const ok = await confirmAction({
      title: seller.is_suspicious
        ? tr("Clear suspicious flag on {name}?", { name: seller.name })
        : tr("Flag {name} as suspicious?", { name: seller.name }),
      text: seller.is_suspicious
        ? tr("The seller will return to Regular status.")
        : tr("This highlights the shop for closer order and payout review."),
      confirmButtonText: seller.is_suspicious ? tr("Clear Flag") : tr("Mark Suspicious"),
      icon: "warning",
      danger: !seller.is_suspicious,
    });
    if (!ok) return;
    toggleSuspiciousMutation.mutate();
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Record payout for {name}?", { name: seller.name }),
      text: `${baseCurrencySymbol()} ${payForm.amount || "0"} via ${payForm.payment_method.replace(/_/g, " ")}`,
      confirmButtonText: tr("Confirm Payout"),
      icon: "question",
    });
    if (!ok) return;
    payMutation.mutate();
  };

  const handlePrintSellerProfile = () => {
    printCustomerProfileDocument({
      id: seller.id,
      name: seller.name,
      email: seller.email || "—",
      phone: seller.phone,
      account_type: "business",
      status_label: seller.banned
        ? "Banned"
        : seller.is_suspicious
        ? "Suspicious"
        : seller.verification_status
        ? "Verified Seller"
        : "Pending Verification",
      banned: seller.banned,
      verified: seller.email_verified,
      joined: seller.created_at_formatted,
      company_name: seller.owner_name ? `${seller.name} (Owner: ${seller.owner_name})` : seller.name,
      customer_group:
        seller.commission_percentage !== null && seller.commission_percentage !== undefined
          ? `Commission ${seller.commission_percentage}%`
          : "Global Default Commission",
      address: seller.address,
      total_spent_formatted: seller.total_sales_formatted,
      avg_order_value_formatted: `Due: ${seller.admin_to_pay_formatted} · Paid Out: ${seller.total_paid_out_formatted}`,
      orders_count: seller.orders_count,
      delivered_orders_count: seller.delivered_orders_count,
      pending_orders_count: Math.max(
        0,
        seller.orders_count - seller.delivered_orders_count - seller.cancelled_orders_count
      ),
      wishlist_count: seller.total_followers,
      lifecycle_stage: seller.lifecycle.stage.label,
      orders: seller.recent_orders.map((o) => ({
        code: o.code,
        date: o.date,
        items_count: o.items_count,
        grand_total_formatted: o.grand_total_formatted,
        payment_status: o.payment_status,
        delivery_status: o.delivery_status,
      })),
    });
  };

  const initials = (seller.name || "S")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-6 pb-16 text-xs">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/sellers"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {tr("Back to Sellers")}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintSellerProfile}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.97]"
          >
            <Printer className="h-3.5 w-3.5" />
            {tr("Print Profile")}
          </button>
          <button
            type="button"
            disabled={seller.banned || impersonateMutation.isPending}
            onClick={() => void handleImpersonate()}
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 font-extrabold shadow-2xs transition disabled:opacity-40 cursor-pointer active:scale-[0.97]"
          >
            <LogIn className="h-3.5 w-3.5" />
            {impersonateMutation.isPending ? tr("Logging in...") : tr("Log in as this Seller")}
          </button>
          <button
            type="button"
            onClick={() => {
              setPayForm({
                amount: String(seller.admin_to_pay || ""),
                payment_method: "bank_transfer",
                txn_code: "",
                payment_details: "",
              });
              setPayOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 font-extrabold text-white transition hover:bg-emerald-700 cursor-pointer active:scale-[0.97]"
          >
            <DollarSign className="h-3.5 w-3.5" />
            {tr("Record Payout")}
          </button>
          <button
            type="button"
            disabled={toggleSuspiciousMutation.isPending}
            onClick={() => void handleToggleSuspicious()}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 font-extrabold transition cursor-pointer active:scale-[0.97] ${
              seller.is_suspicious
                ? "bg-amber-600 text-white hover:bg-amber-700"
                : "border border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {seller.is_suspicious ? tr("Unmark Suspicious") : tr("Mark Suspicious")}
          </button>
          <button
            type="button"
            disabled={toggleBanMutation.isPending}
            onClick={() => void handleToggleBan()}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 font-extrabold text-white transition cursor-pointer active:scale-[0.97] ${
              seller.banned
                ? "bg-emerald-600 hover:bg-emerald-700"
                : "bg-rose-600 hover:bg-rose-700"
            }`}
          >
            {seller.banned ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Ban className="h-3.5 w-3.5" />
            )}
            {seller.banned ? tr("Unban Seller") : tr("Ban Seller")}
          </button>
        </div>
      </div>

      {/* Suspicious / Banned Alert Banner */}
      {(seller.banned || seller.is_suspicious) && (
        <div
          className={`flex items-center gap-3 rounded-2xl border p-4 ${
            seller.banned
              ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
          }`}
        >
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <div>
            <div className="font-extrabold">
              {seller.banned
                ? tr("This seller account is currently BANNED")
                : tr("This seller is flagged as SUSPICIOUS")}
            </div>
            <div className="text-[11px] opacity-85">
              {seller.banned
                ? tr("Seller login and storefront operations are disabled until unbanned.")
                : tr("Monitor orders, payouts, and product listings closely.")}
            </div>
          </div>
        </div>
      )}

      {/* Hero Profile Card */}
      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {seller.logo && !imgFailed && !seller.logo.includes("placeholder.jpg") ? (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                <img
                  src={seller.logo}
                  alt={seller.name}
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--admin-accent)] text-lg font-extrabold text-[var(--admin-accent-ink)]">
                {initials}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-[var(--admin-ink)]">{seller.name}</h1>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                    seller.banned
                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25"
                      : seller.is_suspicious
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                  }`}
                >
                  {seller.banned
                    ? tr("Banned")
                    : seller.is_suspicious
                    ? tr("Suspicious")
                    : tr("Regular")}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                    seller.verification_status
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25"
                  }`}
                >
                  {seller.verification_status ? tr("Verified By Admin") : tr("Unverified")}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                    seller.email_verified
                      ? "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25"
                      : "bg-[var(--admin-raised)] text-[var(--admin-muted)] border-[var(--admin-line)]"
                  }`}
                >
                  {tr("Email:")} {seller.email_verified ? tr("Verified") : tr("Unverified")}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--admin-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Store className="h-3.5 w-3.5" /> {tr("Owner:")}{" "}
                  <strong className="text-[var(--admin-ink)]">{seller.owner_name || "—"}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" /> {seller.email || "—"}
                </span>
                {seller.phone && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Phone className="h-3.5 w-3.5" /> {seller.phone}
                  </span>
                )}
                {seller.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {seller.address}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {tr("Joined")}{" "}
                  {seller.created_at_formatted}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-4 py-2.5">
            <div className="text-center">
              <div className="inline-flex items-center gap-1 text-sm font-black text-amber-600 dark:text-amber-400">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {seller.rating.toFixed(1)}
              </div>
              <div className="text-[10px] text-[var(--admin-muted)]">
                {seller.num_of_reviews} {tr("reviews")}
              </div>
            </div>
            <div className="h-8 w-px bg-[var(--admin-line)]" />
            <div className="text-center">
              <div className="inline-flex items-center gap-1 text-sm font-black text-[var(--admin-ink)] tabular-nums">
                <Users className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                {seller.total_followers}
              </div>
              <div className="text-[10px] text-[var(--admin-muted)]">{tr("Followers")}</div>
            </div>
          </div>
        </div>

        {(seller.bank_name || seller.bank_acc_no) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-4 py-2.5 text-[11px] text-[var(--admin-muted)]">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--admin-ink)]">
              <Landmark className="h-3.5 w-3.5 text-[var(--admin-accent-strong)]" />
              {tr("Settlement Bank:")}
            </span>
            <span>{seller.bank_name || "—"}</span>
            {seller.bank_acc_name && (
              <span>
                {tr("Account Holder:")}{" "}
                <strong className="text-[var(--admin-ink)]">{seller.bank_acc_name}</strong>
              </span>
            )}
            {seller.bank_acc_no && (
              <span className="font-mono text-[var(--admin-ink)]">{seller.bank_acc_no}</span>
            )}
            {seller.bank_routing_no && (
              <span>
                {tr("Routing:")} <strong className="font-mono">{seller.bank_routing_no}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
            {tr("Products")}
          </div>
          <div className="mt-1 text-xl font-black tabular-nums text-[var(--admin-ink)]">
            {seller.products_count}
          </div>
          <div className="text-[10px] text-[var(--admin-muted)]">
            {seller.published_products_count} {tr("published")}
          </div>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
            {tr("Total Orders")}
          </div>
          <div className="mt-1 text-xl font-black tabular-nums text-[var(--admin-ink)]">
            {seller.orders_count}
          </div>
          <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
            {seller.delivered_orders_count} {tr("delivered")}
          </div>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
            {tr("Total Sales")}
          </div>
          <div className="mt-1 text-lg font-black tabular-nums text-[var(--admin-ink)]">
            {seller.total_sales_formatted}
          </div>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
            {tr("Due to Seller")}
          </div>
          <div className="mt-1 text-lg font-black tabular-nums text-amber-600 dark:text-amber-400">
            {seller.admin_to_pay_formatted}
          </div>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
            {tr("Total Paid Out")}
          </div>
          <div className="mt-1 text-lg font-black tabular-nums text-emerald-600 dark:text-emerald-400">
            {seller.total_paid_out_formatted}
          </div>
        </div>
      </div>

      {/* SELLER LIFECYCLE SECTION */}
      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--admin-accent-strong)]" />
            <h2 className="text-sm font-extrabold text-[var(--admin-ink)]">
              {tr("Seller Lifecycle & Performance")}
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-[11px] font-extrabold ${getStageClasses(
              seller.lifecycle.stage.tone
            )}`}
          >
            <Activity className="h-3.5 w-3.5" />
            {seller.lifecycle.stage.label}
          </span>
        </div>

        {/* 5-Step Journey */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {seller.lifecycle.steps.map((step, idx) => (
            <div
              key={step.key}
              className={`rounded-xl border p-3 text-center ${
                step.completed
                  ? "border-emerald-500/30 bg-emerald-500/8"
                  : "border-[var(--admin-line)] bg-[var(--admin-bg)] opacity-70"
              }`}
            >
              <div className="flex justify-center">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    step.completed
                      ? "bg-emerald-600 text-white"
                      : "bg-[var(--admin-raised)] text-[var(--admin-muted)]"
                  }`}
                >
                  {step.completed ? "✓" : idx + 1}
                </span>
              </div>
              <div className="mt-1.5 font-extrabold text-[var(--admin-ink)]">{step.label}</div>
              <div className="mt-0.5 text-[10px] text-[var(--admin-muted)]">
                {step.date || (step.completed ? tr("Completed") : tr("Pending"))}
              </div>
            </div>
          ))}
        </div>

        {/* Lifecycle Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
            <div className="text-[10px] font-bold text-[var(--admin-muted)]">
              {tr("Account Age")}
            </div>
            <div className="mt-0.5 font-extrabold text-[var(--admin-ink)]">
              {seller.lifecycle.metrics.account_age_days} {tr("days")}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
            <div className="text-[10px] font-bold text-[var(--admin-muted)]">
              {tr("Fulfillment Rate")}
            </div>
            <div className="mt-0.5 font-extrabold text-emerald-600 dark:text-emerald-400">
              {seller.lifecycle.metrics.fulfillment_rate}%
            </div>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
            <div className="text-[10px] font-bold text-[var(--admin-muted)]">
              {tr("Cancellation Rate")}
            </div>
            <div className="mt-0.5 font-extrabold text-[var(--admin-ink)]">
              {seller.lifecycle.metrics.cancellation_rate}%
            </div>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
            <div className="text-[10px] font-bold text-[var(--admin-muted)]">
              {tr("Payouts Sent")}
            </div>
            <div className="mt-0.5 font-extrabold text-[var(--admin-ink)]">
              {seller.lifecycle.metrics.payouts_count}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
            <div className="text-[10px] font-bold text-[var(--admin-muted)]">
              {tr("Commission Rate")}
            </div>
            <div className="mt-0.5 font-extrabold text-[var(--admin-accent-strong)]">
              {seller.commission_percentage !== null && seller.commission_percentage !== undefined
                ? `${seller.commission_percentage}%`
                : tr("Global Default")}
            </div>
          </div>
        </div>

        {/* Chronological Timeline */}
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
            <Clock className="h-3.5 w-3.5" />
            {tr("Seller Lifecycle Timeline")} ({seller.lifecycle.timeline.length})
          </h3>
          <div className="relative space-y-3 ps-9 before:absolute before:bottom-3 before:start-[11px] before:top-3 before:w-px before:bg-[var(--admin-line)]">
            {seller.lifecycle.timeline.map((ev) => (
              <div key={ev.id} className="relative flex items-start gap-3">
                <span className="absolute -start-9 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] ring-2 ring-[var(--admin-card)]">
                  {ev.type === "product" ? (
                    <Package className="h-3 w-3" />
                  ) : ev.type === "payout" || ev.type === "withdrawal" ? (
                    <Wallet className="h-3 w-3" />
                  ) : ev.type.startsWith("order") ? (
                    <ShoppingBag className="h-3 w-3" />
                  ) : ev.type === "verified" ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <Building2 className="h-3 w-3" />
                  )}
                </span>
                <div className="flex-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[var(--admin-ink)]">{ev.title}</span>
                    <span className="text-[10px] font-semibold text-[var(--admin-muted)]">
                      {ev.date_formatted}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[var(--admin-muted)]">{ev.description}</span>
                    {ev.order_encrypted_id && (
                      <Link
                        href={`/admin/orders/${encodeURIComponent(ev.order_encrypted_id)}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[var(--admin-accent-strong)] hover:underline"
                      >
                        {tr("View Order")} <ExternalLink className="h-2.5 w-2.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom 2-Column: Recent Products + Payment History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--admin-ink)]">
            {tr("Recent Products")} ({seller.recent_products.length})
          </h3>
          {seller.recent_products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--admin-line)] p-6 text-center text-[var(--admin-muted)]">
              {tr("No products listed yet.")}
            </div>
          ) : (
            <div className="divide-y divide-[var(--admin-line)]">
              {seller.recent_products.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[var(--admin-ink)]">{p.name}</div>
                    <div className="text-[10px] text-[var(--admin-muted)]">
                      {tr("Stock:")} {p.current_stock} · {p.created_at_formatted}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold tabular-nums text-[var(--admin-ink)]">
                      {p.unit_price_formatted}
                    </div>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                        p.published
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "bg-[var(--admin-raised)] text-[var(--admin-muted)]"
                      }`}
                    >
                      {p.published ? tr("Published") : tr("Draft")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--admin-ink)]">
            {tr("Payment & Payout History")} ({seller.payments.length})
          </h3>
          {seller.payments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--admin-line)] p-6 text-center text-[var(--admin-muted)]">
              {tr("No payouts recorded for this seller yet.")}
            </div>
          ) : (
            <div className="divide-y divide-[var(--admin-line)]">
              {seller.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      {p.amount_formatted}
                    </div>
                    <div className="text-[10px] text-[var(--admin-muted)]">
                      {p.payment_method.replace(/_/g, " ").toUpperCase()}
                      {p.txn_code ? tr(" · TXN {txn_code}", { txn_code: p.txn_code }) : ""}
                    </div>
                  </div>
                  <div className="text-right text-[10px] text-[var(--admin-muted)]">
                    {p.created_at_formatted}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pay Modal (AdminWorkspaceModal with liquid stretch) */}
      <AdminWorkspaceModal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={tr("Pay Seller — {name}", { name: seller.name })}
        subtitle={tr("Record an outgoing settlement disbursement for this merchant.")}
        badge={seller.admin_to_pay_formatted}
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayOpen(false)}
              className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="seller-detail-pay-form"
              disabled={payMutation.isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {payMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {payMutation.isPending ? tr("Recording...") : tr("Record Payout")}
            </button>
          </div>
        }
      >
        <form id="seller-detail-pay-form" onSubmit={handlePaySubmit} className="space-y-3.5 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
            <span className="font-semibold text-[var(--admin-muted)]">{tr("Due to Seller")}</span>
            <strong className="text-base font-black tabular-nums text-[var(--admin-ink)]">
              {seller.admin_to_pay_formatted}
            </strong>
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Amount ({currency}) *", { currency: baseCurrencyCode() })}
            </label>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={payForm.amount}
              onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Payment Method")}
            </label>
            <select
              value={payForm.payment_method}
              onChange={(e) => setPayForm((f) => ({ ...f, payment_method: e.target.value }))}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)]"
            >
              <option value="bank_transfer">{tr("Bank Transfer")}</option>
              <option value="mobile_banking">{tr("Mobile Banking / Digital Wallet")}</option>
              <option value="cash">{tr("Cash")}</option>
              <option value="cheque">{tr("Cheque")}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Transaction Code")}
            </label>
            <input
              value={payForm.txn_code}
              onChange={(e) => setPayForm((f) => ({ ...f, txn_code: e.target.value }))}
              placeholder={tr("Bank transfer ref or receipt ID")}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">{tr("Notes")}</label>
            <input
              value={payForm.payment_details}
              onChange={(e) => setPayForm((f) => ({ ...f, payment_details: e.target.value }))}
              placeholder={tr("Optional settlement memo...")}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
