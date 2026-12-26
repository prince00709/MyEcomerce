"use client";

import React, { useState } from "react";
import { baseCurrencyCode } from "@/lib/currency";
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
  LogIn,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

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
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "violet":
      return "bg-violet-50 text-violet-700 border-violet-200";
    case "sky":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "amber":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "rose":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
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
      const res = await apiClient.get<ApiResponse<SellerDetailPayload>>(`/admin/sellers/${sellerId}`);
      return res.data.data;
    },
  });

  const impersonateMutation = useMutation({
    mutationFn: async () => apiClient.post(`/admin/sellers/${sellerId}/impersonate`),
    onSuccess: async (res) => {
      notify.success(res.data?.message || tr("Logged in as seller"));
      await qc.cancelQueries();
      qc.clear();
      window.location.assign(res.data?.data?.redirect || "/seller/dashboard");
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to login as seller"))),
  });

  const toggleBanMutation = useMutation({
    mutationFn: async () => apiClient.post(`/admin/sellers/${sellerId}/toggle-ban`),
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("Status updated"));
      qc.invalidateQueries({ queryKey: ["admin-seller-detail", sellerId] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const toggleSuspiciousMutation = useMutation({
    mutationFn: async () => apiClient.post(`/admin/sellers/${sellerId}/toggle-suspicious`),
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("Updated suspicious status"));
      qc.invalidateQueries({ queryKey: ["admin-seller-detail", sellerId] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const payMutation = useMutation({
    mutationFn: async () =>
      apiClient.post(`/admin/sellers/${sellerId}/pay`, {
        amount: Number(payForm.amount),
        payment_method: payForm.payment_method,
        txn_code: payForm.txn_code || undefined,
        payment_details: payForm.payment_details || undefined,
      }),
    onSuccess: () => {
      notify.success(tr("Payout recorded successfully"));
      setPayOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-seller-detail", sellerId] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError || !seller) {
    return (
      <div className="rounded-2xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-6 py-12 text-center">
        <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Could not load this seller")}</h2>
        <p className="mt-1 text-sm text-[var(--admin-muted)]">{tr("The seller record did not load. Retry, or return to the seller list.")}</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => void refetch()} className="admin-accent-btn inline-flex h-9 items-center rounded-full px-4 text-xs font-bold">
            {tr("Retry")}</button>
          <Link href="/admin/sellers" className="inline-flex h-9 items-center rounded-full border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]">
            {tr("Back to sellers")}</Link>
        </div>
      </div>
    );
  }

  const initials = (seller.name || "S")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-6 pb-16 text-xs">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/sellers"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-bold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {tr("Back to Sellers")}</Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seller.banned || impersonateMutation.isPending}
            onClick={() => impersonateMutation.mutate()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 font-extrabold text-white shadow-2xs transition hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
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
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <DollarSign className="h-3.5 w-3.5" />
            {tr("Go to Payment")}</button>
          <button
            type="button"
            disabled={toggleSuspiciousMutation.isPending}
            onClick={() => toggleSuspiciousMutation.mutate()}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 font-extrabold cursor-pointer ${
              seller.is_suspicious
                ? "bg-amber-600 text-white hover:bg-amber-700"
                : "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {seller.is_suspicious ? tr("Unmark Suspicious") : tr("Mark as Suspicious")}
          </button>
          <button
            type="button"
            disabled={toggleBanMutation.isPending}
            onClick={() => toggleBanMutation.mutate()}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 font-extrabold cursor-pointer ${
              seller.banned
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "bg-rose-600 text-white hover:bg-rose-700"
            }`}
          >
            {seller.banned ? <ShieldCheck className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
            {seller.banned ? tr("Unban Seller") : tr("Ban this Seller")}
          </button>
        </div>
      </div>

      {/* Suspicious / Banned Alert Banner */}
      {(seller.banned || seller.is_suspicious) && (
        <div
          className={`flex items-center gap-3 rounded-2xl border p-4 ${
            seller.banned
              ? "border-rose-300 bg-rose-50 text-rose-900"
              : "border-amber-300 bg-amber-50 text-amber-900"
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
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {seller.logo && !imgFailed && !seller.logo.includes("placeholder.jpg") ? (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <img
                  src={seller.logo}
                  alt={seller.name}
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-lg font-extrabold text-white">
                {initials}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-slate-900">{seller.name}</h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    seller.banned
                      ? "bg-rose-100 text-rose-700"
                      : seller.is_suspicious
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {seller.banned ? tr("Banned") : seller.is_suspicious ? tr("Suspicious") : tr("Regular")}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    seller.verification_status
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {seller.verification_status ? tr("Verified By Admin") : tr("Unverified")}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    seller.email_verified
                      ? "bg-sky-100 text-sky-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tr("Email:")}{" "}{seller.email_verified ? tr("Verified") : tr("Unverified")}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Store className="h-3.5 w-3.5" /> {tr("Owner:")}{" "}<strong className="text-slate-700">{seller.owner_name || "—"}</strong>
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
                  <Calendar className="h-3.5 w-3.5" /> {tr("Joined")}{" "}{seller.created_at_formatted}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-2.5">
            <div className="text-center">
              <div className="inline-flex items-center gap-1 text-sm font-black text-amber-600">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {seller.rating.toFixed(1)}
              </div>
              <div className="text-[10px] text-slate-400">{seller.num_of_reviews} reviews</div>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="text-center">
              <div className="inline-flex items-center gap-1 text-sm font-black text-slate-900 tabular-nums">
                <Users className="h-4 w-4 text-indigo-500" />
                {seller.total_followers}
              </div>
              <div className="text-[10px] text-slate-400">{tr("Followers")}</div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Products")}</div>
          <div className="mt-1 text-xl font-black tabular-nums text-slate-900">
            {seller.products_count}
          </div>
          <div className="text-[10px] text-slate-400">{seller.published_products_count} published</div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Total Orders")}</div>
          <div className="mt-1 text-xl font-black tabular-nums text-slate-900">
            {seller.orders_count}
          </div>
          <div className="text-[10px] text-emerald-600">{seller.delivered_orders_count} delivered</div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Total Sales")}</div>
          <div className="mt-1 text-lg font-black tabular-nums text-slate-900">
            {seller.total_sales_formatted}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Due to Seller")}</div>
          <div className="mt-1 text-lg font-black tabular-nums text-amber-700">
            {seller.admin_to_pay_formatted}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Total Paid Out")}</div>
          <div className="mt-1 text-lg font-black tabular-nums text-emerald-700">
            {seller.total_paid_out_formatted}
          </div>
        </div>
      </div>

      {/* SELLER LIFECYCLE SECTION */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-extrabold text-slate-900">{tr("Seller Lifecycle & Performance")}</h2>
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
                  ? "border-emerald-200 bg-emerald-50/60"
                  : "border-slate-200 bg-slate-50/60 opacity-65"
              }`}
            >
              <div className="flex justify-center">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    step.completed ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {step.completed ? "✓" : idx + 1}
                </span>
              </div>
              <div className="mt-1.5 font-extrabold text-slate-900">{step.label}</div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                {step.date || (step.completed ? tr("Completed") : tr("Pending"))}
              </div>
            </div>
          ))}
        </div>

        {/* Lifecycle Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-[10px] font-bold text-slate-400">{tr("Account Age")}</div>
            <div className="mt-0.5 font-extrabold text-slate-900">
              {seller.lifecycle.metrics.account_age_days} days
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-[10px] font-bold text-slate-400">{tr("Fulfillment Rate")}</div>
            <div className="mt-0.5 font-extrabold text-emerald-700">
              {seller.lifecycle.metrics.fulfillment_rate}%
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-[10px] font-bold text-slate-400">{tr("Cancellation Rate")}</div>
            <div className="mt-0.5 font-extrabold text-slate-900">
              {seller.lifecycle.metrics.cancellation_rate}%
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-[10px] font-bold text-slate-400">{tr("Payouts Sent")}</div>
            <div className="mt-0.5 font-extrabold text-slate-900">
              {seller.lifecycle.metrics.payouts_count}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-[10px] font-bold text-slate-400">{tr("Commission Rate")}</div>
            <div className="mt-0.5 font-extrabold text-indigo-700">
              {seller.commission_percentage !== null && seller.commission_percentage !== undefined
                ? `${seller.commission_percentage}%`
                : tr("Global Default")}
            </div>
          </div>
        </div>

        {/* Chronological Timeline */}
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            {tr("Seller Lifecycle Timeline (")}{seller.lifecycle.timeline.length})
          </h3>
          <div className="relative space-y-3 ps-5 before:absolute before:bottom-2 before:start-[11px] before:top-2 before:w-px before:bg-slate-200">
            {seller.lifecycle.timeline.map((ev) => (
              <div key={ev.id} className="relative flex items-start gap-3">
                <span className="absolute -start-5 mt-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white ring-2 ring-white">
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
                <div className="flex-1 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-900">{ev.title}</span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {ev.date_formatted}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-600">{ev.description}</span>
                    {ev.order_encrypted_id && (
                      <Link
                        href={`/admin/orders/${encodeURIComponent(ev.order_encrypted_id)}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-violet-700 hover:underline"
                      >
                        {tr("View Order")}{" "}<ExternalLink className="h-2.5 w-2.5" />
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
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">
            {tr("Recent Products (")}{seller.recent_products.length})
          </h3>
          {seller.recent_products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-400">
              {tr("No products listed yet.")}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {seller.recent_products.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-slate-900">{p.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {tr("Stock:")}{" "}{p.current_stock} · {p.created_at_formatted}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold tabular-nums text-slate-900">
                      {p.unit_price_formatted}
                    </div>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                        p.published ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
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

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">
            {tr("Payment & Payout History (")}{seller.payments.length})
          </h3>
          {seller.payments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-400">
              {tr("No payouts recorded for this seller yet.")}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {seller.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-extrabold text-emerald-700">{p.amount_formatted}</div>
                    <div className="text-[10px] text-slate-500">
                      {p.payment_method.replace(/_/g, " ").toUpperCase()}
                      {p.txn_code ? tr(" · TXN {txn_code}", { txn_code: p.txn_code }) : ""}
                    </div>
                  </div>
                  <div className="text-right text-[10px] text-slate-400">{p.created_at_formatted}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pay Modal */}
      {payOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">{tr("Pay Seller —")}{" "}{seller.name}</h3>
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Amount ({currency}) *", { currency: baseCurrencyCode() })}</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Payment Method")}</label>
                <select
                  value={payForm.payment_method}
                  onChange={(e) => setPayForm((f) => ({ ...f, payment_method: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                >
                  <option value="bank_transfer">{tr("Bank Transfer")}</option>
                  <option value="cash">{tr("Cash")}</option>
                  <option value="stc_pay">{tr("STC Pay")}</option>
                  <option value="cheque">{tr("Cheque")}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Transaction Code")}</label>
                <input
                  value={payForm.txn_code}
                  onChange={(e) => setPayForm((f) => ({ ...f, txn_code: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Notes")}</label>
                <input
                  value={payForm.payment_details}
                  onChange={(e) => setPayForm((f) => ({ ...f, payment_details: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="h-9 rounded-xl border border-slate-200 px-4 font-bold text-slate-600 cursor-pointer"
              >
                {tr("Cancel")}</button>
              <button
                type="button"
                disabled={payMutation.isPending}
                onClick={() => payMutation.mutate()}
                className="h-9 rounded-xl bg-emerald-600 px-4 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {payMutation.isPending ? tr("Recording...") : tr("Record Payout")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
