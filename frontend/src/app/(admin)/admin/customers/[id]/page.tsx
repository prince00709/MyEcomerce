"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Award,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  Heart,
  LifeBuoy,
  LogIn,
  Mail,
  MapPin,
  Package,
  Phone,
  Printer,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import {
  CustomerLifecycleAndFraudPanel,
  type CustomerFraudData,
  type CustomerLifecycleData,
} from "@/components/admin/CustomerLifecycleAndFraudPanel";
import { AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import {
  downloadCsv,
  downloadJson,
  printCustomerProfileDocument,
  printTableReport,
} from "@/lib/export-print";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { localizeDigits, tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

interface CustomerFullProfile {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  account_type: string;
  company_name?: string | null;
  commercial_registration_no?: string | null;
  vat_number?: string | null;
  b2b_status?: string | null;
  customer_group?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  orders_count: number;
  paid_orders_count: number;
  pending_orders_count: number;
  delivered_orders_count?: number;
  cancelled_orders_count?: number;
  avg_order_value_formatted?: string;
  total_spent: number;
  total_spent_formatted: string;
  wishlist_count?: number;
  club_points_balance?: number;
  club_points_history?: Array<{ id: number; points: number; order_id?: number | null; convert_status: number; created_at: string }>;
  reviews?: Array<{ id: number; product_name: string; rating: number; comment: string; status: number; created_at: string }>;
  tickets?: Array<{ id: number; code: string; subject: string; status: string; replies_count: number; created_at: string }>;
  rfqs?: Array<{ id: number; reference_code: string; company_name: string; status: string; quoted_total_formatted?: string | null; created_at: string }>;
  banned: boolean;
  verified: boolean;
  created_at_formatted?: string;
  addresses: Array<{ id: number; address: string; city?: string | number | null; postal_code?: string | null; phone?: string | null; set_default: boolean }>;
  recent_orders: Array<{ id: number; code: string; date: string; items_count: number; grand_total_formatted: string; delivery_status: string; payment_status: string; payment_type?: string }>;
  lifecycle?: CustomerLifecycleData;
  fraud?: CustomerFraudData;
}

export default function AdminCustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<"orders" | "addresses" | "activity" | "loyalty" | "b2b">("orders");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderDeliveryFilter, setOrderDeliveryFilter] = useState("all");
  const [orderPaymentFilter, setOrderPaymentFilter] = useState("all");

  const { data: customer, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-customer-detail", params.id],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<CustomerFullProfile>>(`/admin/customers/${params.id}`)).data.data,
  });

  const filteredOrders = useMemo(() => {
    const list = customer?.recent_orders || [];
    const q = orderSearch.trim().toLowerCase();
    return list.filter((o) => {
      if (orderDeliveryFilter !== "all" && o.delivery_status !== orderDeliveryFilter) return false;
      if (orderPaymentFilter === "paid" && o.payment_status !== "paid") return false;
      if (orderPaymentFilter === "unpaid" && o.payment_status === "paid") return false;
      if (q && !o.code.toLowerCase().includes(q) && !o.delivery_status.toLowerCase().includes(q) && !o.date.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [customer?.recent_orders, orderSearch, orderDeliveryFilter, orderPaymentFilter]);

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError || !customer) {
    return (
      <AdminQueryError
        title={tr("Customer profile unavailable")}
        message={getApiErrorMessage(error, tr("Could not load this customer profile."))}
        onRetry={() => void refetch()}
      />
    );
  }

  const initials = customer.name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "C";

  const handleImpersonate = async () => {
    const ok = await confirmAction({
      title: tr("Login as {name}?", { name: customer.name }),
      text: tr("You will enter the Customer Portal as this customer with a Return to Admin Portal banner."),
      confirmButtonText: tr("Impersonate Customer"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const res = await apiClient.post(`/admin/customers/${customer.id}/impersonate`);
      await notifySuccess(res.data?.message || tr("Logged in as customer"));
      await qc.cancelQueries();
      qc.clear();
      window.location.assign(res.data?.data?.redirect || "/customer/dashboard");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleToggleBan = async () => {
    const ok = await confirmAction({
      title: customer.banned ? tr("Unblock {name}?", { name: customer.name }) : tr("Block {name}?", { name: customer.name }),
      confirmButtonText: customer.banned ? tr("Unblock") : tr("Yes, Block"),
      icon: "warning",
      danger: !customer.banned,
    });
    if (!ok) return;
    try {
      const res = await apiClient.post(`/admin/customers/${customer.id}/toggle-ban`);
      qc.invalidateQueries({ queryKey: ["admin-customer-detail", params.id] });
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      await notifySuccess(res.data?.message || tr("Status updated"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: tr("Delete customer {name}?", { name: customer.name }),
      text: tr("This action permanently removes the customer account."),
      confirmButtonText: tr("Delete Permanently"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/customers/${customer.id}`);
      await notifySuccess(tr("Customer deleted"));
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      router.replace("/admin/customers");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handlePrintProfile = () => {
    printCustomerProfileDocument({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      account_type: customer.account_type,
      banned: customer.banned,
      verified: customer.verified,
      joined: customer.created_at_formatted,
      company_name: customer.company_name,
      commercial_registration_no: customer.commercial_registration_no,
      vat_number: customer.vat_number,
      b2b_status: customer.b2b_status,
      customer_group: customer.customer_group,
      address: customer.address,
      city: customer.city,
      country: customer.country,
      total_spent_formatted: customer.total_spent_formatted,
      avg_order_value_formatted: customer.avg_order_value_formatted,
      orders_count: customer.orders_count,
      paid_orders_count: customer.paid_orders_count,
      pending_orders_count: customer.pending_orders_count,
      delivered_orders_count: customer.delivered_orders_count,
      club_points_balance: customer.club_points_balance,
      wishlist_count: customer.wishlist_count,
      lifecycle_stage: customer.lifecycle?.stage?.label,
      fraud_risk: customer.fraud?.risk_level,
      fraud_score: customer.fraud?.score,
      addresses: customer.addresses,
      orders: customer.recent_orders,
      reviews: customer.reviews,
      tickets: customer.tickets,
      rfqs: customer.rfqs,
    });
  };

  const handleDownloadProfile = () => {
    downloadJson(`customer-profile-${customer.id}-${new Date().toISOString().slice(0, 10)}.json`, customer);
    void notifySuccess(tr("Customer profile downloaded"));
  };

  const handleExportOrdersCsv = () => {
    if (filteredOrders.length === 0) return;
    downloadCsv(
      `customer-${customer.id}-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Order Code"), tr("Date"), tr("Items"), tr("Total"), tr("Payment"), tr("Delivery")],
      filteredOrders.map((o) => [
        `#${o.code}`,
        o.date,
        o.items_count,
        o.grand_total_formatted,
        formatStatusLabel(o.payment_status),
        formatStatusLabel(o.delivery_status),
      ])
    );
    void notifySuccess(tr("Customer orders CSV downloaded"));
  };

  const handlePrintOrders = () => {
    if (filteredOrders.length === 0) return;
    printTableReport({
      title: `${tr("Orders")} — ${customer.name}`,
      subtitle: customer.email,
      kpis: [
        { label: tr("Orders Shown"), value: filteredOrders.length },
        { label: tr("Lifetime Spend"), value: customer.total_spent_formatted },
        { label: tr("Avg Order"), value: customer.avg_order_value_formatted || "—" },
        { label: tr("Paid Orders"), value: customer.paid_orders_count },
      ],
      headers: [tr("Order"), tr("Date"), tr("Items"), tr("Total"), tr("Payment"), tr("Delivery")],
      rows: filteredOrders.map((o) => [
        `#${o.code}`,
        o.date,
        o.items_count,
        o.grand_total_formatted,
        formatStatusLabel(o.payment_status),
        formatStatusLabel(o.delivery_status),
      ]),
    });
  };

  return (
    <div className="space-y-5 pb-14">
      {/* Executive Dark Hero Header */}
      <section className="admin-card-dark relative overflow-hidden rounded-[26px] border border-white/10 bg-[#14161D] p-6 text-white shadow-xl">
        <div
          className="pointer-events-none absolute -end-20 -top-20 h-60 w-60 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: "var(--admin-accent)" }}
        />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-3">
            <Link
              href="/admin/customers"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-white/85 hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to Customers")}
            </Link>
            <div className="flex flex-wrap items-center gap-4">
              <span
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-black shadow-md"
                style={{ backgroundColor: "var(--admin-accent)", color: "var(--admin-accent-ink)" }}
              >
                {initials}
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-black tracking-tight">{customer.name}</h1>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${customer.banned ? "bg-rose-500/25 text-rose-200" : "bg-emerald-500/25 text-emerald-200"}`}>
                    {customer.banned ? tr("Blocked") : tr("Active")}
                  </span>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white/90">
                    {customer.account_type === "business" ? tr("B2B Account") : tr("Retail")}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/70">
                  <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {customer.email}</span>
                  {customer.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {customer.phone}</span>}
                  {customer.created_at_formatted && <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {tr("Joined")} {customer.created_at_formatted}</span>}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintProfile}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 text-xs font-bold text-white hover:bg-white/20"
            >
              <Printer className="h-3.5 w-3.5" /> {tr("Print Profile")}
            </button>
            <button
              type="button"
              onClick={handleDownloadProfile}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 text-xs font-bold text-white hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" /> {tr("Download Profile")}
            </button>
            <button
              type="button"
              onClick={() => void handleImpersonate()}
              className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-extrabold shadow-md"
            >
              <LogIn className="h-3.5 w-3.5" /> {tr("Login as Customer")}
            </button>
            <button
              type="button"
              onClick={() => void handleToggleBan()}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-4 text-xs font-bold text-amber-200 hover:bg-amber-500/35"
            >
              <Ban className="h-3.5 w-3.5" /> {customer.banned ? tr("Unblock") : tr("Block")}
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/20 px-4 text-xs font-bold text-rose-200 hover:bg-rose-500/35"
            >
              <Trash2 className="h-3.5 w-3.5" /> {tr("Delete")}
            </button>
          </div>
        </div>
      </section>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--admin-muted)]"><CreditCard className="h-3.5 w-3.5" /> {tr("Lifetime Spend")}</p>
          <p className="mt-2 text-2xl font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customer.total_spent_formatted)}</p>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">{tr("Avg Order")}: {customer.avg_order_value_formatted || "—"}</p>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--admin-muted)]"><Package className="h-3.5 w-3.5" /> {tr("Orders")}</p>
          <p className="mt-2 text-2xl font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customer.orders_count)}</p>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">{customer.delivered_orders_count ?? 0} {tr("delivered")} · {customer.pending_orders_count} {tr("pending")}</p>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--admin-muted)]"><Award className="h-3.5 w-3.5" /> {tr("Club Points")}</p>
          <p className="mt-2 text-2xl font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customer.club_points_balance ?? 0)} pts</p>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">{customer.club_points_history?.length || 0} {tr("point entries")}</p>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--admin-muted)]"><Heart className="h-3.5 w-3.5" /> {tr("Engagement")}</p>
          <p className="mt-2 text-2xl font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customer.wishlist_count ?? 0)} {tr("saved")}</p>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">{customer.reviews?.length || 0} {tr("reviews")} · {customer.tickets?.length || 0} {tr("tickets")}</p>
        </div>
      </div>

      {/* Lifecycle & Fraud Risk Intelligence */}
      {customer.lifecycle && customer.fraud && (
        <CustomerLifecycleAndFraudPanel lifecycle={customer.lifecycle} fraud={customer.fraud} />
      )}

      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "orders" as const, label: `${tr("Orders")} (${customer.recent_orders.length})`, icon: Package },
            { id: "addresses" as const, label: `${tr("Addresses")} (${customer.addresses.length})`, icon: MapPin },
            { id: "activity" as const, label: `${tr("Reviews & Tickets")} (${(customer.reviews?.length || 0) + (customer.tickets?.length || 0)})`, icon: LifeBuoy },
            { id: "loyalty" as const, label: `${tr("Club Points")} (${customer.club_points_history?.length || 0})`, icon: Award },
            { id: "b2b" as const, label: `${tr("B2B & RFQs")} (${customer.rfqs?.length || 0})`, icon: Building2 },
          ]
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              activeTab === id
                ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                : "border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Panels */}
      {activeTab === "orders" && (
        <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[var(--admin-ink)]">
              {tr("Order History")} ({filteredOrders.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder={tr("Search order code...")}
                  className="h-8 w-44 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none"
                />
              </div>
              <select
                value={orderDeliveryFilter}
                onChange={(e) => setOrderDeliveryFilter(e.target.value)}
                className="h-8 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none"
              >
                <option value="all">{tr("All Delivery")}</option>
                <option value="pending">{tr("Pending")}</option>
                <option value="confirmed">{tr("Confirmed")}</option>
                <option value="on_the_way">{tr("On The Way")}</option>
                <option value="delivered">{tr("Delivered")}</option>
                <option value="cancelled">{tr("Cancelled")}</option>
              </select>
              <select
                value={orderPaymentFilter}
                onChange={(e) => setOrderPaymentFilter(e.target.value)}
                className="h-8 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none"
              >
                <option value="all">{tr("All Payments")}</option>
                <option value="paid">{tr("Paid")}</option>
                <option value="unpaid">{tr("Unpaid")}</option>
              </select>
              {(orderSearch || orderDeliveryFilter !== "all" || orderPaymentFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderSearch("");
                    setOrderDeliveryFilter("all");
                    setOrderPaymentFilter("all");
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" /> {tr("Reset")}
                </button>
              )}
              <button
                type="button"
                disabled={filteredOrders.length === 0}
                onClick={handleExportOrdersCsv}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer disabled:opacity-40"
              >
                <Download className="h-3 w-3" /> {tr("CSV")}
              </button>
              <button
                type="button"
                disabled={filteredOrders.length === 0}
                onClick={handlePrintOrders}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer disabled:opacity-40"
              >
                <Printer className="h-3 w-3" /> {tr("Print")}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--admin-line)] text-[10px] font-black uppercase text-[var(--admin-muted)]">
                  <th className="px-5 py-3 text-start">{tr("Order")}</th>
                  <th className="px-5 py-3 text-start">{tr("Date")}</th>
                  <th className="px-5 py-3 text-start">{tr("Items")}</th>
                  <th className="px-5 py-3 text-start">{tr("Total")}</th>
                  <th className="px-5 py-3 text-start">{tr("Payment")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {filteredOrders.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-xs text-[var(--admin-muted)]">{tr("No orders found.")}</td></tr>
                ) : (
                  filteredOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-[var(--admin-bg)]/50">
                      <td className="px-5 py-3 font-mono font-bold text-[var(--admin-ink)]">#{o.code}</td>
                      <td className="px-5 py-3 text-[var(--admin-muted)]">{o.date}</td>
                      <td className="px-5 py-3 font-bold text-[var(--admin-ink)]">{o.items_count}</td>
                      <td className="px-5 py-3 font-bold text-[var(--admin-ink)] tabular-nums">{o.grand_total_formatted}</td>
                      <td className="px-5 py-3">{formatStatusLabel(o.payment_status)}</td>
                      <td className="px-5 py-3">{formatStatusLabel(o.delivery_status)}</td>
                      <td className="px-5 py-3 text-end">
                        <Link href={`/admin/orders/${o.id}`} className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] px-2.5 py-1 text-[11px] font-bold hover:border-[var(--admin-accent-border)]">
                          <Eye className="h-3 w-3" /> {tr("View")}
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "addresses" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {customer.addresses.length === 0 ? (
            <div className="admin-card col-span-full rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-8 text-center text-xs text-[var(--admin-muted)]">
              {tr("No saved shipping addresses.")}
            </div>
          ) : (
            customer.addresses.map((addr) => (
              <div key={addr.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--admin-ink)]"><MapPin className="h-3.5 w-3.5 text-[var(--admin-accent-strong)]" /> {tr("Shipping Address")}</span>
                  {addr.set_default && (
                    <span className="rounded-full bg-[var(--admin-accent)] px-2 py-0.5 text-[10px] font-black text-[var(--admin-accent-ink)]">{tr("Default")}</span>
                  )}
                </div>
                <p className="font-semibold text-[var(--admin-ink)]">{addr.address}</p>
                <p className="text-[var(--admin-muted)]">{[addr.city, addr.postal_code].filter(Boolean).join(" · ")}</p>
                {addr.phone && <p className="font-mono text-[var(--admin-muted)]">{addr.phone}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "activity" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--admin-ink)]"><Star className="h-4 w-4 text-amber-500" /> {tr("Product Reviews")}</h3>
            {!customer.reviews?.length ? (
              <p className="text-xs text-[var(--admin-muted)]">{tr("No product reviews submitted.")}</p>
            ) : (
              customer.reviews.map((r) => (
                <div key={r.id} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-[var(--admin-ink)]">
                    <span>{r.product_name}</span>
                    <span className="text-amber-500">{"★".repeat(r.rating)}</span>
                  </div>
                  <p className="text-[var(--admin-muted)]">{r.comment}</p>
                  <p className="text-[10px] text-[var(--admin-muted)]">{r.created_at}</p>
                </div>
              ))
            )}
          </div>

          <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--admin-ink)]"><LifeBuoy className="h-4 w-4 text-[var(--admin-accent-strong)]" /> {tr("Support Tickets")}</h3>
            {!customer.tickets?.length ? (
              <p className="text-xs text-[var(--admin-muted)]">{tr("No support tickets opened.")}</p>
            ) : (
              customer.tickets.map((t) => (
                <Link key={t.id} href="/admin/support?tab=tickets" className="block rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 text-xs transition hover:border-[var(--admin-accent-border)]">
                  <div className="flex justify-between font-bold text-[var(--admin-ink)]">
                    <span>#{t.code} — {t.subject}</span>
                    <span className="rounded-full bg-[var(--admin-accent-soft)] px-2 py-0.5 text-[10px] uppercase text-[var(--admin-accent-strong)]">{t.status}</span>
                  </div>
                  <p className="mt-1 text-[10px] text-[var(--admin-muted)]">{t.replies_count} {tr("replies")} · {t.created_at}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === "loyalty" && (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Club Points Ledger")}</h3>
            <span className="rounded-full bg-[var(--admin-accent)] px-3 py-1 text-xs font-black text-[var(--admin-accent-ink)]">
              {localizeDigits(customer.club_points_balance ?? 0)} pts {tr("Available")}
            </span>
          </div>
          {!customer.club_points_history?.length ? (
            <p className="py-6 text-center text-xs text-[var(--admin-muted)]">{tr("No club point transactions yet.")}</p>
          ) : (
            <div className="divide-y divide-[var(--admin-line)]">
              {customer.club_points_history.map((cp) => (
                <div key={cp.id} className="flex items-center justify-between py-3 text-xs">
                  <div>
                    <p className="font-bold text-[var(--admin-ink)]">+{cp.points} {tr("points")}</p>
                    <p className="text-[11px] text-[var(--admin-muted)]">{cp.created_at}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${cp.convert_status ? "bg-slate-500/15 text-[var(--admin-muted)]" : "bg-emerald-500/15 text-emerald-600"}`}>
                    {cp.convert_status ? tr("Redeemed") : tr("Available")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "b2b" && (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5">
              <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Company")}</p>
              <p className="mt-1 font-bold text-[var(--admin-ink)]">{customer.company_name || "—"}</p>
            </div>
            <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5">
              <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("B2B Status")}</p>
              <p className="mt-1 font-bold text-[var(--admin-ink)]">{customer.b2b_status ? formatStatusLabel(customer.b2b_status) : tr("Retail")}</p>
            </div>
            <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5">
              <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Customer Group")}</p>
              <p className="mt-1 font-bold text-[var(--admin-ink)]">{customer.customer_group || tr("Standard")}</p>
            </div>
          </div>

          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--admin-ink)]"><FileSpreadsheet className="h-4 w-4" /> {tr("RFQ Quote Requests")}</h3>
          {!customer.rfqs?.length ? (
            <p className="text-[var(--admin-muted)]">{tr("No quote requests submitted.")}</p>
          ) : (
            customer.rfqs.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] p-3.5">
                <div>
                  <p className="font-mono font-bold text-[var(--admin-ink)]">{r.reference_code}</p>
                  <p className="text-[11px] text-[var(--admin-muted)]">{r.company_name} · {r.created_at}</p>
                </div>
                <div className="flex items-center gap-2">
                  {r.quoted_total_formatted && <span className="font-bold text-[var(--admin-ink)]">{r.quoted_total_formatted}</span>}
                  <span className="rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-accent-strong)]">{r.status}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
