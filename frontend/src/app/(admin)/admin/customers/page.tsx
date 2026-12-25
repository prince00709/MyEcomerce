"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  User,
  Wallet,
  X,
} from "lucide-react";
import {
  CustomerLifecycleAndFraudPanel,
  getStageBadgeClasses,
  type CustomerFraudData,
  type CustomerLifecycleData,
  type CustomerLifecycleStage,
} from "@/components/admin/CustomerLifecycleAndFraudPanel";
import {
  AdminPageHeader,
  AdminQueryError,
  StatStrip,
  ViewModeSwitcher,
  type AdminViewMode,
} from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

interface AdminCustomerRow {
  id: number;
  is_guest?: boolean;
  name: string;
  email: string;
  phone?: string | null;
  account_type: "retail" | "business" | "guest" | string;
  company_name?: string | null;
  commercial_registration_no?: string | null;
  vat_number?: string | null;
  b2b_status?: string | null;
  customer_group_id?: number | null;
  customer_group?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  orders_count: number;
  total_spent: number;
  total_spent_formatted: string;
  balance: number;
  balance_formatted: string;
  banned: boolean;
  verified: boolean;
  created_at_formatted?: string;
  lifecycle_stage?: CustomerLifecycleStage;
  lifecycle?: CustomerLifecycleData;
  fraud?: CustomerFraudData;
  recent_orders?: Array<{
    id: number;
    encrypted_id: string;
    code: string;
    date: string;
    items_count: number;
    grand_total_formatted: string;
    delivery_status: string;
    payment_status: string;
  }>;
}

interface CustomerDetailPayload extends AdminCustomerRow {
  paid_orders_count: number;
  pending_orders_count: number;
  addresses: Array<{
    id: number;
    address: string;
    city?: string | number | null;
    postal_code?: string | null;
    phone?: string | null;
    set_default: boolean;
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
  lifecycle?: CustomerLifecycleData;
  fraud?: CustomerFraudData;
}

interface PaginatedCustomers {
  data: AdminCustomerRow[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

interface CustomerFormState {
  name: string;
  email: string;
  password: string;
  phone: string;
  account_type: "retail" | "business";
  company_name: string;
  commercial_registration_no: string;
  vat_number: string;
  b2b_status: "pending" | "approved" | "rejected";
  balance: string;
  address: string;
  city: string;
  country: string;
}

const EMPTY_FORM: CustomerFormState = {
  name: "",
  email: "",
  password: "",
  phone: "",
  account_type: "retail",
  company_name: "",
  commercial_registration_no: "",
  vat_number: "",
  b2b_status: "approved",
  balance: "0",
  address: "",
  city: "",
  country: "Saudi Arabia",
};

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "C"
  );
}

export default function AdminCustomersPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const [viewMode, setViewMode] = useState<AdminViewMode>("list");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "banned" | "fraud">("");
  const [page, setPage] = useState(1);

  // Drawers state
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomerRow | null>(null);
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM);
  const [detailCustomerId, setDetailCustomerId] = useState<number | null>(null);
  const [guestDetail, setGuestDetail] = useState<AdminCustomerRow | null>(null);

  const queryParams = useMemo(() => {
    const p: Record<string, string | number> = { page, per_page: 20 };
    if (search.trim()) p.search = search.trim();
    if (typeFilter) p.account_type = typeFilter;
    if (statusFilter) p.status = statusFilter;
    return p;
  }, [page, search, typeFilter, statusFilter]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["admin-customers", queryParams],
    queryFn: async () =>
      (await apiClient.get<PaginatedCustomers>("/admin/customers", { params: queryParams })).data,
    placeholderData: (prev) => prev,
  });

  const { data: customerDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["admin-customer-detail", detailCustomerId],
    enabled: detailCustomerId !== null,
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<CustomerDetailPayload>>(
          `/admin/customers/${detailCustomerId}`
        )
      ).data.data,
  });

  const customers = data?.data || [];
  const pagination = data?.meta || { current_page: 1, last_page: 1, per_page: 20, total: 0 };

  const stats = useMemo(() => {
    const b2b = customers.filter((c) => c.account_type === "business").length;
    const banned = customers.filter((c) => c.banned).length;
    const totalOrders = customers.reduce((acc, c) => acc + (c.orders_count || 0), 0);
    return { total: pagination.total, b2b, banned, totalOrders };
  }, [customers, pagination.total]);

  const openAddDrawer = () => {
    setEditingCustomer(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditDrawer = (c: AdminCustomerRow) => {
    setEditingCustomer(c);
    setForm({
      name: c.name || "",
      email: c.email || "",
      password: "",
      phone: c.phone || "",
      account_type: c.account_type === "business" ? "business" : "retail",
      company_name: c.company_name || "",
      commercial_registration_no: c.commercial_registration_no || "",
      vat_number: c.vat_number || "",
      b2b_status: (c.b2b_status as "pending" | "approved" | "rejected") || "approved",
      balance: String(c.balance ?? 0),
      address: c.address || "",
      city: c.city || "",
      country: c.country || "Saudi Arabia",
    });
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Customer name is required");
      if (!form.email.trim()) throw new Error("Email address is required");
      if (!editingCustomer && form.password.length < 6) {
        throw new Error("Password must be at least 6 characters");
      }

      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        account_type: form.account_type,
        company_name: form.account_type === "business" ? form.company_name.trim() || null : null,
        commercial_registration_no:
          form.account_type === "business"
            ? form.commercial_registration_no.trim() || null
            : null,
        vat_number: form.account_type === "business" ? form.vat_number.trim() || null : null,
        b2b_status: form.account_type === "business" ? form.b2b_status : null,
        balance: Number(form.balance) || 0,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        country: form.country.trim() || null,
      };
      if (form.password.trim()) {
        payload.password = form.password.trim();
      }

      if (editingCustomer) {
        return apiClient.put(`/admin/customers/${editingCustomer.id}`, payload);
      }
      return apiClient.post("/admin/customers", payload);
    },
    onSuccess: (res) => {
      notify.success(
        res.data?.message || (editingCustomer ? "Customer updated" : "Customer added")
      );
      setFormOpen(false);
      setEditingCustomer(null);
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      if (detailCustomerId) {
        qc.invalidateQueries({ queryKey: ["admin-customer-detail", detailCustomerId] });
      }
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to save customer")),
  });

  const toggleBanMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/customers/${id}/toggle-ban`),
    onSuccess: (res) => {
      notify.success(res.data?.message || "Customer status updated");
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      if (detailCustomerId) {
        qc.invalidateQueries({ queryKey: ["admin-customer-detail", detailCustomerId] });
      }
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to update customer status")),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/customers/${id}`),
    onSuccess: (_, id) => {
      notify.success("Customer deleted");
      if (detailCustomerId === id) setDetailCustomerId(null);
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to delete customer")),
  });

  const impersonateMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/customers/${id}/impersonate`),
    onSuccess: async (res) => {
      notify.success(res.data?.message || "Logged in as customer");
      await qc.cancelQueries();
      qc.clear();
      window.location.assign(res.data?.data?.redirect || "/customer/dashboard");
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to login as customer")),
  });

  const openDetails = (c: AdminCustomerRow) => {
    if (c.is_guest || c.account_type === "guest") {
      setDetailCustomerId(null);
      setGuestDetail(c);
    } else {
      setGuestDetail(null);
      setDetailCustomerId(c.id);
    }
  };

  const convertGuestToRegistered = (g: AdminCustomerRow) => {
    setGuestDetail(null);
    setEditingCustomer(null);
    setForm({
      ...EMPTY_FORM,
      name: g.name || "",
      email: g.email && !g.email.endsWith("@checkout.local") ? g.email : "",
      phone: g.phone || "",
      address: g.address || "",
      city: g.city || "",
      country: g.country || "Saudi Arabia",
    });
    setFormOpen(true);
  };

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError) {
    return (
      <AdminQueryError
        title="Could not load customers"
        message={getApiErrorMessage(error, "The customer list did not load. Retry to fetch the current accounts.")}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-16">
      <AdminPageHeader
        title={isArabic ? "العملاء وحسابات الأعمال B2B" : "Customers & B2B Directory"}
        subtitle={
          isArabic
            ? "إدارة حسابات التجزئة والشركات والورش وأرصدة المحفظة وحظر الحسابات"
            : "Add, edit, inspect, and manage retail shoppers and B2B workshop accounts"
        }
        badge={`${pagination.total} ${isArabic ? "عميل" : "accounts"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ViewModeSwitcher value={viewMode} onChange={setViewMode} modes={["list", "card"]} />
            <button
              type="button"
              onClick={openAddDrawer}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white shadow-2xs transition hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {isArabic ? "إضافة عميل" : "Add Customer"}
            </button>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: "Total Customers", value: stats.total },
          { label: "B2B / Business (Page)", value: stats.b2b, tone: "warning" },
          { label: "Orders (Page)", value: stats.totalOrders, tone: "success" },
          {
            label: "Blocked Accounts (Page)",
            value: stats.banned,
            tone: stats.banned > 0 ? "danger" : "default",
          },
        ]}
      />

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "", label: "All Customers" },
                { id: "active", label: "Active" },
                { id: "banned", label: "Blocked" },
                { id: "fraud", label: "Fraud Alerts" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setStatusFilter(pill.id);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  statusFilter === pill.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, email, phone, company, or CR number..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-9 pe-3 text-xs focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
          >
            <option value="">All Account Types</option>
            <option value="retail">Retail</option>
            <option value="business">B2B / Business</option>
            <option value="guest">Guest (Checkout)</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {customers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <User className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-sm font-extrabold text-slate-900">No customers found</h3>
          <p className="mt-1 text-xs text-slate-500">
            Try adjusting your search or add a new customer account.
          </p>
          <button
            type="button"
            onClick={openAddDrawer}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Customer
          </button>
        </div>
      ) : viewMode === "list" ? (
        <div
          className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs transition ${
            isFetching ? "opacity-75" : ""
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Account Type</th>
                  <th className="px-4 py-3.5">Orders &amp; Spend</th>
                  <th className="px-4 py-3.5">Wallet Balance</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    className={`transition hover:bg-slate-50/80 ${c.banned ? "bg-rose-50/20" : ""}`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                            c.banned
                              ? "bg-rose-100 text-rose-700"
                              : c.account_type === "business"
                              ? "bg-indigo-100 text-indigo-700"
                              : "bg-slate-900 text-white"
                          }`}
                        >
                          {getInitials(c.name)}
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openDetails(c)}
                            className="font-extrabold text-slate-900 hover:text-[var(--sg-red)] cursor-pointer text-left"
                          >
                            {c.name}
                          </button>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            Joined {c.created_at_formatted || "—"}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Mail className="h-3 w-3 text-slate-400" />
                        <span className="truncate max-w-[190px]">{c.email}</span>
                      </div>
                      {c.phone && (
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums text-slate-500">
                          <Phone className="h-3 w-3 text-slate-400" />
                          <span>{c.phone}</span>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      {c.is_guest || c.account_type === "guest" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                          <User className="h-3 w-3" />
                          Guest
                        </span>
                      ) : c.account_type === "business" ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700">
                            <Building2 className="h-3 w-3" />
                            B2B Business
                          </span>
                          {c.company_name && (
                            <div className="mt-1 font-semibold text-slate-700">
                              {c.company_name}
                            </div>
                          )}
                          {c.commercial_registration_no && (
                            <div className="font-mono text-[10px] text-slate-400">
                              CR: {c.commercial_registration_no}
                            </div>
                          )}
                        </div>
                      ) : c.account_type === "retail" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                          <User className="h-3 w-3" />
                          Retail
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-bold capitalize text-violet-700">
                          <User className="h-3 w-3" />
                          {c.account_type || "Other"}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-extrabold tabular-nums text-slate-900">
                        {c.orders_count} {c.orders_count === 1 ? "order" : "orders"}
                      </div>
                      <div className="text-[11px] tabular-nums text-slate-500">
                        {c.total_spent_formatted}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-extrabold tabular-nums text-slate-900">
                      {c.balance_formatted}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        {c.banned ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                            <Ban className="h-3 w-3" />
                            Blocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Active
                          </span>
                        )}
                        {c.lifecycle_stage && (
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-bold ${getStageBadgeClasses(
                              c.lifecycle_stage.tone
                            )}`}
                          >
                            {c.lifecycle_stage.label}
                          </span>
                        )}
                        {c.fraud?.detected && (
                          <button
                            type="button"
                            onClick={() => openDetails(c)}
                            title={c.fraud.top_reason || "Fraud signal detected — click to inspect"}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold cursor-pointer ${
                              c.fraud.risk_level === "high"
                                ? "bg-rose-600 text-white"
                                : "bg-amber-500 text-white"
                            }`}
                          >
                            <ShieldAlert className="h-2.5 w-2.5" />
                            {c.fraud.risk_level === "high" ? "Fraud Risk" : "Watchlist"} (
                            {c.fraud.score})
                          </button>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title="View Customer Details"
                          onClick={() => openDetails(c)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-sky-50 px-2.5 text-[11px] font-bold text-sky-700 transition hover:bg-sky-100 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </button>
                        {!c.is_guest && c.account_type !== "guest" ? (
                          <>
                            <button
                              type="button"
                              title={
                                c.banned
                                  ? "Unblock customer to login as them"
                                  : "Login as this customer"
                              }
                              disabled={c.banned || impersonateMutation.isPending}
                              onClick={() => impersonateMutation.mutate(c.id)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-50 px-2.5 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-40 cursor-pointer"
                            >
                              <LogIn className="h-3.5 w-3.5" />
                              Login as
                            </button>
                            <button
                              type="button"
                              title="Edit Customer"
                              onClick={() => openEditDrawer(c)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={c.banned ? "Unblock Customer" : "Block Customer"}
                              disabled={toggleBanMutation.isPending}
                              onClick={() => toggleBanMutation.mutate(c.id)}
                              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition cursor-pointer ${
                                c.banned
                                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  : "bg-amber-50 text-amber-700 hover:bg-amber-100"
                              }`}
                            >
                              {c.banned ? (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Unblock
                                </>
                              ) : (
                                <>
                                  <Ban className="h-3.5 w-3.5" />
                                  Block
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              title="Delete Customer"
                              onClick={() => {
                                if (confirm(`Delete customer "${c.name}"?`)) {
                                  deleteMutation.mutate(c.id);
                                }
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 transition hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => convertGuestToRegistered(c)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            Register
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {customers.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-4 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${
                      c.banned
                        ? "bg-rose-100 text-rose-700"
                        : c.account_type === "business"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-900 text-white"
                    }`}
                  >
                    {getInitials(c.name)}
                  </div>
                  <div>
                    <div className="font-extrabold text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-500">{c.email}</div>
                    {c.phone && <div className="text-[11px] text-slate-400">{c.phone}</div>}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    c.banned ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {c.banned ? "Blocked" : "Active"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                <div>
                  <div className="text-[10px] text-slate-400">Orders</div>
                  <div className="font-extrabold text-slate-900">{c.orders_count}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Spent</div>
                  <div className="font-extrabold text-slate-900">{c.total_spent_formatted}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Wallet</div>
                  <div className="font-extrabold text-slate-900">{c.balance_formatted}</div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => openDetails(c)}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-sky-50 font-bold text-sky-700 hover:bg-sky-100 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Details
                </button>
                {!c.is_guest && c.account_type !== "guest" ? (
                  <>
                    <button
                      type="button"
                      disabled={c.banned || impersonateMutation.isPending}
                      onClick={() => impersonateMutation.mutate(c.id)}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-indigo-50 px-2.5 font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditDrawer(c)}
                      className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 px-2.5 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Edit
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => convertGuestToRegistered(c)}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Register
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.last_page > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs">
          <span className="text-slate-500">
            Page <strong>{pagination.current_page}</strong> of{" "}
            <strong>{pagination.last_page}</strong> ({pagination.total} customers)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.current_page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={pagination.current_page >= pagination.last_page}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* ADD / EDIT CUSTOMER SLIDE-OVER DRAWER */}
      {formOpen && (
        <div className="fixed inset-0 z-[70] flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingCustomer ? "Edit Customer" : "Add New Customer"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {editingCustomer
                    ? "Update contact info, B2B credentials, or wallet balance"
                    : "Create a new retail or B2B wholesale customer account"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: "retail", label: "Retail Customer" },
                    { id: "business", label: "B2B / Business" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, account_type: t.id }))}
                    className={`rounded-lg py-2 font-bold transition cursor-pointer ${
                      form.account_type === t.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Abdullah Al-Harbi"
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Email <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="name@company.sa"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+9665XXXXXXXX"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  {editingCustomer ? "New Password (leave blank to keep)" : "Password *" }
                </label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder={editingCustomer ? "••••••••" : "Minimum 6 characters"}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>

              {form.account_type === "business" && (
                <div className="space-y-3 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
                  <div className="font-extrabold text-indigo-900">B2B Company Credentials</div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Company Name</label>
                    <input
                      type="text"
                      value={form.company_name}
                      onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
                      placeholder="e.g. Al-Noor Auto Workshop LLC"
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">CR Number</label>
                      <input
                        type="text"
                        value={form.commercial_registration_no}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, commercial_registration_no: e.target.value }))
                        }
                        placeholder="1010XXXXXX"
                        className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">VAT Number</label>
                      <input
                        type="text"
                        value={form.vat_number}
                        onChange={(e) => setForm((f) => ({ ...f, vat_number: e.target.value }))}
                        placeholder="3XXXXXXXXXXXXXX"
                        className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">B2B Approval Status</label>
                    <select
                      value={form.b2b_status}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          b2b_status: e.target.value as "pending" | "approved" | "rejected",
                        }))
                      }
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="approved">Approved</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Wallet Balance (SAR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={form.balance}
                    onChange={(e) => setForm((f) => ({ ...f, balance: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 font-bold tabular-nums focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">City</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Riyadh / Jeddah / Dammam"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Street, district, building..."
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-5 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingCustomer ? "Save Changes" : "Create Customer"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOMER DETAILS SLIDE-OVER DRAWER */}
      {detailCustomerId !== null && (
        <div className="fixed inset-0 z-[60] flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-extrabold text-slate-900">Customer Details</h2>
              <button
                type="button"
                onClick={() => setDetailCustomerId(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {detailLoading || !customerDetail ? (
                <div className="space-y-3">
                  <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
                  <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
                </div>
              ) : (
                <>
                  {/* Profile Hero */}
                  <div className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold ${
                          customerDetail.banned
                            ? "bg-rose-100 text-rose-700"
                            : "bg-slate-900 text-white"
                        }`}
                      >
                        {getInitials(customerDetail.name)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-900">
                            {customerDetail.name}
                          </h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              customerDetail.banned
                                ? "bg-rose-100 text-rose-700"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {customerDetail.banned ? "Blocked" : "Active"}
                          </span>
                        </div>
                        <div className="mt-1 space-y-0.5 text-slate-500">
                          <div className="flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5" /> {customerDetail.email}
                          </div>
                          {customerDetail.phone && (
                            <div className="flex items-center gap-1.5 tabular-nums">
                              <Phone className="h-3.5 w-3.5" /> {customerDetail.phone}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Calendar className="h-3.5 w-3.5" /> Joined{" "}
                            {customerDetail.created_at_formatted}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={customerDetail.banned || impersonateMutation.isPending}
                      onClick={() => impersonateMutation.mutate(customerDetail.id)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 font-bold text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      Login as Customer
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditDrawer(customerDetail)}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={toggleBanMutation.isPending}
                      onClick={() => toggleBanMutation.mutate(customerDetail.id)}
                      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-3.5 font-bold cursor-pointer ${
                        customerDetail.banned
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "bg-amber-500 text-white hover:bg-amber-600"
                      }`}
                    >
                      {customerDetail.banned ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Unblock
                        </>
                      ) : (
                        <>
                          <Ban className="h-3.5 w-3.5" />
                          Block
                        </>
                      )}
                    </button>
                  </div>

                  {/* KPI Grid */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200/80 p-3">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400">
                        <ShoppingBag className="h-3 w-3" /> Orders
                      </div>
                      <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">
                        {customerDetail.orders_count}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 p-3">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400">
                        <Package className="h-3 w-3" /> Total Spent
                      </div>
                      <div className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                        {customerDetail.total_spent_formatted}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 p-3">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400">
                        <Wallet className="h-3 w-3" /> Wallet
                      </div>
                      <div className="mt-1 text-base font-extrabold tabular-nums text-emerald-700">
                        {customerDetail.balance_formatted}
                      </div>
                    </div>
                  </div>

                  {/* Fraud Detection & Customer Lifecycle */}
                  <CustomerLifecycleAndFraudPanel
                    lifecycle={customerDetail.lifecycle}
                    fraud={customerDetail.fraud}
                    isBanned={customerDetail.banned}
                    blocking={toggleBanMutation.isPending}
                    onBlockAccount={() => toggleBanMutation.mutate(customerDetail.id)}
                  />

                  {/* B2B Info */}
                  {customerDetail.account_type === "business" && (
                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-extrabold text-indigo-900">
                        <Building2 className="h-4 w-4" /> B2B Business Information
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-slate-700">
                        <div>
                          <span className="text-slate-400">Company: </span>
                          <strong>{customerDetail.company_name || "—"}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">CR #: </span>
                          <strong className="font-mono">
                            {customerDetail.commercial_registration_no || "—"}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">VAT #: </span>
                          <strong className="font-mono">
                            {customerDetail.vat_number || "—"}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Status: </span>
                          <strong className="capitalize">
                            {customerDetail.b2b_status || "approved"}
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Addresses */}
                  {customerDetail.addresses.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="flex items-center gap-1.5 font-extrabold text-slate-900">
                        <MapPin className="h-4 w-4 text-slate-400" />
                        Saved Addresses ({customerDetail.addresses.length})
                      </h4>
                      <div className="space-y-2">
                        {customerDetail.addresses.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border border-slate-200/80 p-3 text-slate-600"
                          >
                            <div className="font-semibold text-slate-800">{a.address}</div>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {[a.city, a.postal_code, a.phone].filter(Boolean).join(" • ")}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recent Orders */}
                  <div className="space-y-2">
                    <h4 className="font-extrabold text-slate-900">
                      Recent Orders ({customerDetail.recent_orders.length})
                    </h4>
                    {customerDetail.recent_orders.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-400">
                        This customer has not placed any orders yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                        {customerDetail.recent_orders.map((o) => (
                          <div
                            key={o.id}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                          >
                            <div>
                              <Link
                                href={`/admin/orders/${encodeURIComponent(o.encrypted_id)}`}
                                className="inline-flex items-center gap-1 font-mono font-extrabold text-violet-700 hover:underline"
                              >
                                #{o.code}
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                              <div className="text-[10px] text-slate-400">
                                {o.date} · {o.items_count} items
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-extrabold tabular-nums text-slate-900">
                                {o.grand_total_formatted}
                              </div>
                              <div className="mt-0.5 flex items-center justify-end gap-1">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold capitalize text-slate-600">
                                  {o.delivery_status.replace(/_/g, " ")}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    o.payment_status === "paid"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : "bg-rose-100 text-rose-700"
                                  }`}
                                >
                                  {o.payment_status === "paid" ? "Paid" : "Un-Paid"}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* GUEST CUSTOMER DETAILS SLIDE-OVER DRAWER */}
      {guestDetail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900">Guest Customer Details</h2>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                  Guest Checkout
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGuestDetail(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
              <div className="rounded-2xl border border-amber-200/70 bg-amber-50/40 p-4 space-y-1.5">
                <div className="text-base font-extrabold text-slate-900">{guestDetail.name}</div>
                {guestDetail.email && !guestDetail.email.endsWith("@checkout.local") && (
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <Mail className="h-3.5 w-3.5" /> {guestDetail.email}
                  </div>
                )}
                {guestDetail.phone && (
                  <div className="flex items-center gap-1.5 tabular-nums text-slate-600">
                    <Phone className="h-3.5 w-3.5" /> {guestDetail.phone}
                  </div>
                )}
                {(guestDetail.address || guestDetail.city) && (
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <MapPin className="h-3.5 w-3.5" />
                    {[guestDetail.address, guestDetail.city, guestDetail.country]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => convertGuestToRegistered(guestDetail)}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 font-extrabold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Convert to Registered Customer Account
              </button>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Guest Orders</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">
                    {guestDetail.orders_count}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Total Spent</div>
                  <div className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                    {guestDetail.total_spent_formatted}
                  </div>
                </div>
              </div>

              <CustomerLifecycleAndFraudPanel
                lifecycle={guestDetail.lifecycle}
                fraud={guestDetail.fraud}
              />

              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-900">
                  Guest Orders ({guestDetail.recent_orders?.length || 0})
                </h4>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                  {(guestDetail.recent_orders || []).map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      <div>
                        <Link
                          href={`/admin/orders/${encodeURIComponent(o.encrypted_id)}`}
                          className="inline-flex items-center gap-1 font-mono font-extrabold text-violet-700 hover:underline"
                        >
                          #{o.code}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                        <div className="text-[10px] text-slate-400">
                          {o.date} · {o.items_count} items
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-extrabold tabular-nums text-slate-900">
                          {o.grand_total_formatted}
                        </div>
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            o.payment_status === "paid"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {o.payment_status === "paid" ? "Paid" : "Un-Paid"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
