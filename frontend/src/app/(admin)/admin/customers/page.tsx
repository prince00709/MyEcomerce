"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Ban,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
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
} from "@/components/admin/AdminViewPrimitives";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { localizeDigits, tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";
import {
  downloadCsv,
  printCustomerProfileDocument,
  printTableReport,
} from "@/lib/export-print";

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
  banned: boolean;
  verified: boolean;
  created_at_formatted?: string;
  lifecycle_stage?: CustomerLifecycleStage;
  lifecycle?: CustomerLifecycleData;
  fraud?: CustomerFraudData;
  recent_orders?: Array<{
    id: number;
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
  delivered_orders_count?: number;
  avg_order_value_formatted?: string;
  wishlist_count?: number;
  club_points_balance?: number;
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
    code: string;
    date: string;
    items_count: number;
    grand_total_formatted: string;
    delivery_status: string;
    payment_status: string;
  }>;
}

interface PaginatedCustomers {
  data: AdminCustomerRow[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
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
  address: "",
  city: "",
  country: "Bangladesh",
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
  const qc = useQueryClient();

  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "banned" | "fraud">("");
  const [verifiedFilter, setVerifiedFilter] = useState<"" | "verified" | "unverified">("");
  const [segmentFilter, setSegmentFilter] = useState<"" | "has_orders" | "zero_orders" | "vip">("");
  const [minSpend, setMinSpend] = useState("");
  const [sortBy, setSortBy] = useState<"default" | "spend_desc" | "spend_asc" | "orders_desc" | "name_asc">("default");
  const [printingId, setPrintingId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomerRow | null>(null);
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM);
  const [showPwd, setShowPwd] = useState(false);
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
      (await apiClient.get<ApiResponse<CustomerDetailPayload>>(`/admin/customers/${detailCustomerId}`)).data.data,
  });

  const customers = data?.data || [];
  const pagination = data?.meta || { current_page: 1, last_page: 1, per_page: 20, total: 0 };

  const filteredCustomers = useMemo(() => {
    const minVal = minSpend.trim() !== "" ? Number(minSpend) : null;
    const list = customers.filter((c) => {
      if (verifiedFilter === "verified" && !c.verified) return false;
      if (verifiedFilter === "unverified" && c.verified) return false;
      if (segmentFilter === "has_orders" && (c.orders_count || 0) <= 0) return false;
      if (segmentFilter === "zero_orders" && (c.orders_count || 0) > 0) return false;
      if (segmentFilter === "vip" && (c.total_spent || 0) < 5000 && (c.orders_count || 0) < 3) return false;
      if (minVal !== null && Number.isFinite(minVal) && (c.total_spent || 0) < minVal) return false;
      return true;
    });
    if (sortBy === "spend_desc") return [...list].sort((a, b) => (b.total_spent || 0) - (a.total_spent || 0));
    if (sortBy === "spend_asc") return [...list].sort((a, b) => (a.total_spent || 0) - (b.total_spent || 0));
    if (sortBy === "orders_desc") return [...list].sort((a, b) => (b.orders_count || 0) - (a.orders_count || 0));
    if (sortBy === "name_asc") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [customers, verifiedFilter, segmentFilter, minSpend, sortBy]);

  const hasActiveFilters = Boolean(
    search.trim() || typeFilter || statusFilter || verifiedFilter || segmentFilter || minSpend.trim() || sortBy !== "default"
  );

  const resetAllFilters = () => {
    setSearch("");
    setTypeFilter("");
    setStatusFilter("");
    setVerifiedFilter("");
    setSegmentFilter("");
    setMinSpend("");
    setSortBy("default");
    setPage(1);
  };

  const selectableIds = useMemo(
    () => filteredCustomers.filter((c) => !c.is_guest && c.account_type !== "guest").map((c) => c.id),
    [filteredCustomers]
  );

  const stats = useMemo(() => {
    const b2b = filteredCustomers.filter((c) => c.account_type === "business").length;
    const banned = filteredCustomers.filter((c) => c.banned).length;
    const totalOrders = filteredCustomers.reduce((acc, c) => acc + (c.orders_count || 0), 0);
    return { total: pagination.total, b2b, banned, totalOrders };
  }, [filteredCustomers, pagination.total]);

  const handleExportCsv = () => {
    const target =
      selectedIds.length > 0
        ? filteredCustomers.filter((c) => selectedIds.includes(c.id))
        : filteredCustomers;
    if (target.length === 0) {
      void notifyError(tr("No customers available to export."));
      return;
    }
    downloadCsv(
      `customers-directory-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        tr("ID"),
        tr("Name"),
        tr("Email"),
        tr("Phone"),
        tr("Account Type"),
        tr("Company"),
        tr("City"),
        tr("Country"),
        tr("Orders"),
        tr("Lifetime Spend"),
        tr("Verified"),
        tr("Status"),
        tr("Joined"),
      ],
      target.map((c) => [
        c.id,
        c.name,
        c.email,
        c.phone || "",
        c.is_guest ? "Guest" : c.account_type === "business" ? "B2B" : "Retail",
        c.company_name || "",
        c.city || "",
        c.country || "",
        c.orders_count,
        c.total_spent_formatted,
        c.verified ? "Yes" : "No",
        c.banned ? "Blocked" : "Active",
        c.created_at_formatted || "",
      ])
    );
    void notifySuccess(
      tr("Exported {count} customer record(s) to CSV", { count: target.length })
    );
  };

  const handlePrintList = () => {
    const target =
      selectedIds.length > 0
        ? filteredCustomers.filter((c) => selectedIds.includes(c.id))
        : filteredCustomers;
    if (target.length === 0) {
      void notifyError(tr("No customers available to print."));
      return;
    }
    const filtersMeta: Array<{ label: string; value: string }> = [
      { label: tr("Records Printed"), value: String(target.length) },
    ];
    if (statusFilter) filtersMeta.push({ label: tr("Status"), value: formatStatusLabel(statusFilter) });
    if (typeFilter) filtersMeta.push({ label: tr("Type"), value: formatStatusLabel(typeFilter) });
    if (segmentFilter) filtersMeta.push({ label: tr("Segment"), value: formatStatusLabel(segmentFilter) });
    if (search.trim()) filtersMeta.push({ label: tr("Search"), value: search.trim() });

    printTableReport({
      title: tr("Customers & B2B Directory Report"),
      subtitle: tr("Customer accounts, spend summary, and verification status"),
      meta: filtersMeta,
      landscape: true,
      kpis: [
        { label: tr("Directory Total"), value: pagination.total },
        { label: tr("Shown in Report"), value: target.length },
        { label: tr("B2B Accounts"), value: target.filter((c) => c.account_type === "business").length },
        { label: tr("Total Orders"), value: target.reduce((acc, c) => acc + (c.orders_count || 0), 0) },
      ],
      headers: [
        tr("Customer"),
        tr("Contact"),
        tr("Type"),
        tr("Company"),
        tr("Orders"),
        tr("Lifetime Spend"),
        tr("Status"),
      ],
      rows: target.map((c) => [
        c.name,
        [c.email, c.phone].filter(Boolean).join(" · "),
        c.is_guest ? tr("Guest") : c.account_type === "business" ? tr("B2B") : tr("Retail"),
        c.company_name || "—",
        c.orders_count,
        c.total_spent_formatted,
        c.banned ? tr("Blocked") : tr("Active"),
      ]),
    });
  };

  const handlePrintCustomerProfile = async (c: AdminCustomerRow | CustomerDetailPayload) => {
    const isGuest = Boolean(c.is_guest || c.account_type === "guest");
    if (isGuest) {
      printCustomerProfileDocument({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        account_type: "guest",
        banned: c.banned,
        verified: c.verified,
        joined: c.created_at_formatted,
        address: c.address,
        city: c.city,
        country: c.country,
        total_spent_formatted: c.total_spent_formatted,
        orders_count: c.orders_count,
        orders: c.recent_orders,
      });
      return;
    }

    // Use loaded detail if already full payload, otherwise fetch complete 360° profile on demand
    let full: CustomerDetailPayload | null =
      "addresses" in c && Array.isArray(c.addresses) ? c : customerDetail?.id === c.id ? customerDetail : null;

    if (!full) {
      setPrintingId(c.id);
      try {
        full = await qc.fetchQuery({
          queryKey: ["admin-customer-detail", c.id],
          queryFn: async () =>
            (await apiClient.get<ApiResponse<CustomerDetailPayload>>(`/admin/customers/${c.id}`)).data.data,
          staleTime: 30_000,
        });
      } catch {
        // Fallback to list row data if full fetch fails
        full = null;
      } finally {
        setPrintingId(null);
      }
    }

    const src = full || c;
    printCustomerProfileDocument({
      id: src.id,
      name: src.name,
      email: src.email,
      phone: src.phone,
      account_type: src.account_type,
      banned: src.banned,
      verified: src.verified,
      joined: src.created_at_formatted,
      company_name: src.company_name,
      commercial_registration_no: src.commercial_registration_no,
      vat_number: src.vat_number,
      b2b_status: src.b2b_status,
      customer_group: src.customer_group,
      address: src.address,
      city: src.city,
      country: src.country,
      total_spent_formatted: src.total_spent_formatted,
      avg_order_value_formatted: full?.avg_order_value_formatted,
      orders_count: src.orders_count,
      paid_orders_count: full?.paid_orders_count,
      pending_orders_count: full?.pending_orders_count,
      delivered_orders_count: full?.delivered_orders_count,
      club_points_balance: full?.club_points_balance,
      wishlist_count: full?.wishlist_count,
      lifecycle_stage: src.lifecycle?.stage?.label || src.lifecycle_stage?.label,
      fraud_risk: src.fraud?.risk_level,
      fraud_score: src.fraud?.score,
      addresses: full?.addresses,
      orders: full?.recent_orders || src.recent_orders,
    });
  };

  const openAddModal = () => {
    setEditingCustomer(null);
    setForm(EMPTY_FORM);
    setShowPwd(false);
    setFormOpen(true);
  };

  const openEditModal = (c: AdminCustomerRow) => {
    setEditingCustomer(c);
    setShowPwd(false);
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
      address: c.address || "",
      city: c.city || "",
      country: c.country || "Bangladesh",
    });
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error(tr("Customer name is required"));
      if (!form.email.trim()) throw new Error(tr("Email address is required"));
      if (!editingCustomer && form.password.length < 6) {
        throw new Error(tr("Password must be at least 6 characters"));
      }
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        account_type: form.account_type,
        company_name: form.account_type === "business" ? form.company_name.trim() || null : null,
        commercial_registration_no: form.account_type === "business" ? form.commercial_registration_no.trim() || null : null,
        vat_number: form.account_type === "business" ? form.vat_number.trim() || null : null,
        b2b_status: form.account_type === "business" ? form.b2b_status : null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        country: form.country.trim() || null,
      };
      if (form.password.trim()) payload.password = form.password.trim();
      return editingCustomer
        ? apiClient.put(`/admin/customers/${editingCustomer.id}`, payload)
        : apiClient.post("/admin/customers", payload);
    },
    onSuccess: async (res) => {
      setFormOpen(false);
      setEditingCustomer(null);
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      if (detailCustomerId) qc.invalidateQueries({ queryKey: ["admin-customer-detail", detailCustomerId] });
      await notifySuccess(res.data?.message || (editingCustomer ? tr("Customer updated successfully") : tr("Customer created successfully")));
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to save customer")));
    },
  });

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: editingCustomer ? tr("Update customer profile?") : tr("Create new customer account?"),
      text: `${form.name} (${form.email})`,
      confirmButtonText: editingCustomer ? tr("Save Changes") : tr("Create Customer"),
      icon: "question",
    });
    if (!ok) return;
    saveMutation.mutate();
  };

  const handleToggleBan = async (c: AdminCustomerRow) => {
    const ok = await confirmAction({
      title: c.banned ? tr("Unblock customer {name}?", { name: c.name }) : tr("Block customer {name}?", { name: c.name }),
      text: c.banned
        ? tr("This customer will regain access to sign in and place orders.")
        : tr("Blocked customers cannot sign in or place orders until unblocked."),
      confirmButtonText: c.banned ? tr("Unblock") : tr("Yes, Block"),
      icon: "warning",
      danger: !c.banned,
    });
    if (!ok) return;
    try {
      const res = await apiClient.post(`/admin/customers/${c.id}/toggle-ban`);
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      if (detailCustomerId === c.id) qc.invalidateQueries({ queryKey: ["admin-customer-detail", c.id] });
      await notifySuccess(res.data?.message || tr("Customer status updated"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err, tr("Failed to update customer status")));
    }
  };

  const handleDelete = async (c: AdminCustomerRow) => {
    const ok = await confirmAction({
      title: tr("Delete customer {name}?", { name: c.name }),
      text: tr("This permanently removes the customer account. Order records remain archived."),
      confirmButtonText: tr("Delete Permanently"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/customers/${c.id}`);
      if (detailCustomerId === c.id) setDetailCustomerId(null);
      setSelectedIds((prev) => prev.filter((id) => id !== c.id));
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      await notifySuccess(tr("Customer deleted"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err, tr("Failed to delete customer")));
    }
  };

  const handleImpersonate = async (c: AdminCustomerRow) => {
    const ok = await confirmAction({
      title: tr("Sign in as {name}?", { name: c.name }),
      text: tr("You will enter the Customer Portal as this customer with a Return to Admin Portal banner at the top."),
      confirmButtonText: tr("Login as Customer"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const res = await apiClient.post(`/admin/customers/${c.id}/impersonate`);
      await notifySuccess(res.data?.message || tr("Logged in as customer"));
      await qc.cancelQueries();
      qc.clear();
      window.location.assign(res.data?.data?.redirect || "/customer/dashboard");
    } catch (err) {
      await notifyError(getApiErrorMessage(err, tr("Failed to login as customer")));
    }
  };

  const handleBulkAction = async (action: "ban" | "delete") => {
    if (selectedIds.length === 0) return;
    const ok = await confirmAction({
      title:
        action === "delete"
          ? tr("Delete {count} selected customer(s)?", { count: selectedIds.length })
          : tr("Toggle block status on {count} customer(s)?", { count: selectedIds.length }),
      confirmButtonText: action === "delete" ? tr("Delete Selected") : tr("Confirm"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      for (const id of selectedIds) {
        if (action === "delete") await apiClient.delete(`/admin/customers/${id}`);
        else await apiClient.post(`/admin/customers/${id}/toggle-ban`);
      }
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      await notifySuccess(tr("Bulk action applied to {count} customer(s)", { count: selectedIds.length }));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const openDetails = (c: AdminCustomerRow) => {
    if (c.is_guest || c.account_type === "guest") {
      setDetailCustomerId(null);
      setGuestDetail(c);
    } else {
      setGuestDetail(null);
      setDetailCustomerId(c.id);
    }
  };

  if (isLoading) return <TableSkeleton rows={6} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load customers")}
        message={getApiErrorMessage(error, tr("The customer list did not load. Retry to fetch current accounts."))}
        onRetry={() => void refetch()}
      />
    );
  }

  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.includes(id));

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Customers & B2B Directory")}
        subtitle={tr("Inspect 360° customer profiles, manage retail & B2B accounts, and launch impersonation sessions.")}
        badge={`${pagination.total} ${tr("accounts")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
            <button
              type="button"
              onClick={handlePrintList}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] active:scale-[0.98]"
            >
              <Printer className="h-3.5 w-3.5" />
              {selectedIds.length > 0 ? tr("Print ({n})", { n: selectedIds.length }) : tr("Print")}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] active:scale-[0.98]"
            >
              <Download className="h-3.5 w-3.5" />
              {selectedIds.length > 0 ? tr("CSV ({n})", { n: selectedIds.length }) : tr("Export CSV")}
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-xs"
            >
              <Plus className="h-4 w-4" />
              {tr("Add Customer")}
            </button>
          </div>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Customers"), value: stats.total },
          { label: tr("B2B Accounts (Page)"), value: stats.b2b, tone: "warning" },
          { label: tr("Orders (Page)"), value: stats.totalOrders, tone: "success" },
          { label: tr("Blocked (Page)"), value: stats.banned, tone: stats.banned > 0 ? "danger" : "default" },
        ]}
      />

      {/* Filter & Bulk Action Toolbar */}
      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "", label: tr("All Customers") },
                { id: "active", label: tr("Active") },
                { id: "banned", label: tr("Blocked") },
                { id: "fraud", label: tr("Fraud Alerts") },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setStatusFilter(pill.id);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === pill.id
                    ? "bg-[var(--admin-dark)] text-white"
                    : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-full border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-3 py-1">
              <span className="text-xs font-bold text-[var(--admin-ink)]">
                {selectedIds.length} {tr("selected")}
              </span>
              <button
                type="button"
                onClick={() => void handleBulkAction("ban")}
                className="cursor-pointer rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white"
              >
                {tr("Toggle Block")}
              </button>
              <button
                type="button"
                onClick={() => void handleBulkAction("delete")}
                className="cursor-pointer rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white"
              >
                {tr("Delete")}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={tr("Search by name, email, phone, or company...")}
              className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-10 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="">{tr("All Account Types")}</option>
            <option value="retail">{tr("Retail")}</option>
            <option value="business">{tr("B2B / Business")}</option>
            <option value="guest">{tr("Guest Checkout")}</option>
          </select>

          <select
            value={verifiedFilter}
            onChange={(e) => setVerifiedFilter(e.target.value as "" | "verified" | "unverified")}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="">{tr("All Verification")}</option>
            <option value="verified">{tr("Verified Email")}</option>
            <option value="unverified">{tr("Unverified")}</option>
          </select>

          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value as "" | "has_orders" | "zero_orders" | "vip")}
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="">{tr("All Segments")}</option>
            <option value="has_orders">{tr("Has Orders")}</option>
            <option value="zero_orders">{tr("No Orders Yet")}</option>
            <option value="vip">{tr("VIP / High Activity")}</option>
          </select>

          <input
            type="number"
            min={0}
            value={minSpend}
            onChange={(e) => setMinSpend(e.target.value)}
            placeholder={tr("Min spend...")}
            className="h-10 w-32 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs tabular-nums text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
          />

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as "default" | "spend_desc" | "spend_asc" | "orders_desc" | "name_asc"
              )
            }
            className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
          >
            <option value="default">{tr("Sort: Default")}</option>
            <option value="spend_desc">{tr("Spend: High → Low")}</option>
            <option value="spend_asc">{tr("Spend: Low → High")}</option>
            <option value="orders_desc">{tr("Orders: Most First")}</option>
            <option value="name_asc">{tr("Name: A → Z")}</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-muted)] transition hover:text-[var(--admin-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
            </button>
          )}

          {isFetching && <Loader2 className="h-4 w-4 animate-spin text-[var(--admin-muted)]" />}
        </div>
      </div>

      {/* Table or Card View */}
      {viewMode === "table" ? (
        <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <th className="w-10 px-4 py-3.5">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(e) => setSelectedIds(e.target.checked ? selectableIds : [])}
                      aria-label={tr("Select all customers")}
                      className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                    />
                  </th>
                  <th className="px-4 py-3.5 text-start">{tr("Customer")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Type & Lifecycle")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Orders")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Lifetime Spend")}</th>
                  <th className="px-4 py-3.5 text-start">{tr("Status")}</th>
                  <th className="px-4 py-3.5 text-end">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-xs text-[var(--admin-muted)]">
                      {tr("No customers found matching your filters.")}
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => {
                    const isGuest = Boolean(c.is_guest || c.account_type === "guest");
                    const checked = selectedIds.includes(c.id);
                    return (
                      <tr key={`${isGuest ? "g" : "u"}-${c.id}`} className="transition hover:bg-[var(--admin-bg)]/50">
                        <td className="px-4 py-3.5">
                          {!isGuest && (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedIds((prev) =>
                                  e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                                )
                              }
                              className="h-4 w-4 rounded accent-[var(--admin-accent)]"
                            />
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black"
                              style={{ backgroundColor: "var(--admin-dark)", color: "var(--admin-accent)" }}
                            >
                              {getInitials(c.name)}
                            </span>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openDetails(c)}
                                className="block max-w-[200px] truncate text-start font-bold text-[var(--admin-ink)] hover:underline cursor-pointer"
                              >
                                {c.name}
                              </button>
                              <p className="max-w-[210px] truncate text-[11px] text-[var(--admin-muted)]">
                                {c.email}
                                {c.phone ? ` · ${c.phone}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-ink)]">
                              {isGuest ? tr("Guest") : c.account_type === "business" ? tr("B2B") : tr("Retail")}
                            </span>
                            {c.lifecycle_stage && (
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getStageBadgeClasses(c.lifecycle_stage.tone)}`}>
                                {c.lifecycle_stage.label || formatStatusLabel(c.lifecycle_stage.code)}
                              </span>
                            )}
                          </div>
                          {c.company_name && (
                            <p className="mt-0.5 text-[10px] text-[var(--admin-muted)]">{c.company_name}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-bold text-[var(--admin-ink)] tabular-nums">
                          {localizeDigits(c.orders_count)}
                        </td>
                        <td className="px-4 py-3.5 font-extrabold text-[var(--admin-ink)] tabular-nums">
                          {localizeDigits(c.total_spent_formatted)}
                        </td>
                        <td className="px-4 py-3.5">
                          {c.banned ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-600">
                              <Ban className="h-3 w-3" /> {tr("Blocked")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                              <CheckCircle2 className="h-3 w-3" /> {tr("Active")}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetails(c)}
                              title={tr("Quick Details Modal")}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                            >
                              <Eye className="h-3.5 w-3.5" /> {tr("Inspect")}
                            </button>
                            <button
                              type="button"
                              disabled={printingId === c.id}
                              onClick={() => void handlePrintCustomerProfile(c)}
                              title={tr("Print Customer Profile")}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] disabled:opacity-50"
                            >
                              {printingId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Printer className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {!isGuest && (
                              <>
                                <Link
                                  href={`/admin/customers/${c.id}`}
                                  title={tr("Open Full 360° Page")}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => void handleImpersonate(c)}
                                  title={tr("Login as Customer")}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)] hover:bg-[var(--admin-accent)] hover:text-[var(--admin-accent-ink)]"
                                >
                                  <LogIn className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(c)}
                                  title={tr("Edit")}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleBan(c)}
                                  title={c.banned ? tr("Unblock") : tr("Block")}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 hover:bg-amber-500 hover:text-white"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(c)}
                                  title={tr("Delete")}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredCustomers.map((c) => {
            const isGuest = Boolean(c.is_guest || c.account_type === "guest");
            return (
              <div key={`${isGuest ? "g" : "u"}-${c.id}`} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-black" style={{ backgroundColor: "var(--admin-dark)", color: "var(--admin-accent)" }}>
                      {getInitials(c.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--admin-ink)]">{c.name}</p>
                      <p className="truncate text-xs text-[var(--admin-muted)]">{c.email}</p>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${c.banned ? "bg-rose-500/15 text-rose-600" : "bg-emerald-500/15 text-emerald-600"}`}>
                    {c.banned ? tr("Blocked") : tr("Active")}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Orders")}</p>
                    <p className="mt-0.5 text-base font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(c.orders_count)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Total Spend")}</p>
                    <p className="mt-0.5 text-base font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(c.total_spent_formatted)}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button type="button" onClick={() => openDetails(c)} className="admin-accent-btn inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl text-xs font-extrabold">
                    <Eye className="h-3.5 w-3.5" /> {tr("Details")}
                  </button>
                  <button
                    type="button"
                    disabled={printingId === c.id}
                    onClick={() => void handlePrintCustomerProfile(c)}
                    title={tr("Print Customer Profile")}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] disabled:opacity-50"
                  >
                    {printingId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                  </button>
                  {!isGuest && (
                    <>
                      <Link href={`/admin/customers/${c.id}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-xs font-bold text-[var(--admin-ink)]">
                        <ExternalLink className="h-3.5 w-3.5" /> {tr("Full Page")}
                      </Link>
                      <button type="button" onClick={() => void handleImpersonate(c)} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]" title={tr("Impersonate")}>
                        <LogIn className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {pagination.last_page > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 text-xs">
          <span className="text-[var(--admin-muted)]">
            {tr("Page {page} of {pages}", { page: pagination.current_page, pages: pagination.last_page })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="cursor-pointer rounded-xl border border-[var(--admin-line)] px-3 py-1.5 font-bold disabled:opacity-40"
            >
              {tr("Previous")}
            </button>
            <button
              type="button"
              disabled={page >= pagination.last_page}
              onClick={() => setPage((p) => p + 1)}
              className="cursor-pointer rounded-xl border border-[var(--admin-line)] px-3 py-1.5 font-bold disabled:opacity-40"
            >
              {tr("Next")}
            </button>
          </div>
        </div>
      )}

      {/* ======================== DETAILED CUSTOMER MODAL (WITH FULL PAGE LINK!) ======================== */}
      <AdminWorkspaceModal
        open={detailCustomerId !== null || guestDetail !== null}
        onClose={() => {
          setDetailCustomerId(null);
          setGuestDetail(null);
        }}
        title={customerDetail?.name || guestDetail?.name || tr("Customer Details")}
        subtitle={customerDetail?.email || guestDetail?.email || ""}
        badge={customerDetail?.account_type === "business" ? tr("B2B Account") : guestDetail ? tr("Guest") : tr("Retail Customer")}
        maxWidth="max-w-4xl"
        footer={
          customerDetail ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleImpersonate(customerDetail)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                >
                  <LogIn className="h-3.5 w-3.5" /> {tr("Login as Customer")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = customerDetail;
                    setDetailCustomerId(null);
                    openEditModal(target);
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
                >
                  <Edit3 className="h-3.5 w-3.5" /> {tr("Edit")}
                </button>
                <button
                  type="button"
                  onClick={() => void handlePrintCustomerProfile(customerDetail)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                >
                  <Printer className="h-3.5 w-3.5" /> {tr("Print Profile")}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleBan(customerDetail)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 text-xs font-bold text-amber-600"
                >
                  <Ban className="h-3.5 w-3.5" /> {customerDetail.banned ? tr("Unblock") : tr("Block")}
                </button>
              </div>
              <Link
                href={`/admin/customers/${customerDetail.id}`}
                onClick={() => setDetailCustomerId(null)}
                className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-xs"
              >
                <span>{tr("Open Full Customer Profile")}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null
        }
      >
        {detailLoading ? (
          <div className="py-12 text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[var(--admin-muted)]" />
          </div>
        ) : customerDetail ? (
          <div className="space-y-5">
            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5">
                <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Lifetime Spend")}</p>
                <p className="mt-1 text-lg font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customerDetail.total_spent_formatted)}</p>
                <p className="text-[10px] text-[var(--admin-muted)]">{tr("Avg")} {customerDetail.avg_order_value_formatted || "—"}</p>
              </div>
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5">
                <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Total Orders")}</p>
                <p className="mt-1 text-lg font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customerDetail.orders_count)}</p>
                <p className="text-[10px] text-[var(--admin-muted)]">{customerDetail.paid_orders_count} {tr("paid")} · {customerDetail.pending_orders_count} {tr("pending")}</p>
              </div>
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--admin-muted)]"><Award className="h-3 w-3" /> {tr("Club Points")}</p>
                <p className="mt-1 text-lg font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customerDetail.club_points_balance ?? 0)} pts</p>
                <p className="text-[10px] text-[var(--admin-muted)]">{tr("Available balance")}</p>
              </div>
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--admin-muted)]"><Heart className="h-3 w-3" /> {tr("Wishlist")}</p>
                <p className="mt-1 text-lg font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(customerDetail.wishlist_count ?? 0)}</p>
                <p className="text-[10px] text-[var(--admin-muted)]">{customerDetail.addresses.length} {tr("saved addresses")}</p>
              </div>
            </div>

            {/* Contact & Identity Info */}
            <div className="grid gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/35 p-4 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2 text-[var(--admin-ink)]"><Mail className="h-3.5 w-3.5 text-[var(--admin-muted)]" /> {customerDetail.email}</div>
              <div className="flex items-center gap-2 text-[var(--admin-ink)]"><Phone className="h-3.5 w-3.5 text-[var(--admin-muted)]" /> {customerDetail.phone || "—"}</div>
              <div className="flex items-center gap-2 text-[var(--admin-ink)]"><MapPin className="h-3.5 w-3.5 text-[var(--admin-muted)]" /> {[customerDetail.address, customerDetail.city, customerDetail.country].filter(Boolean).join(", ") || "—"}</div>
              <div className="flex items-center gap-2 text-[var(--admin-ink)]"><Building2 className="h-3.5 w-3.5 text-[var(--admin-muted)]" /> {customerDetail.company_name || tr("Retail Shopper")}</div>
            </div>

            {/* Lifecycle & Fraud Panel */}
            {customerDetail.lifecycle && customerDetail.fraud && (
              <CustomerLifecycleAndFraudPanel lifecycle={customerDetail.lifecycle} fraud={customerDetail.fraud} />
            )}

            {/* Recent Orders Snapshot */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                  <Package className="h-3.5 w-3.5" /> {tr("Recent Orders")} ({customerDetail.recent_orders.length})
                </h3>
                <Link href={`/admin/customers/${customerDetail.id}`} className="text-xs font-bold text-[var(--admin-accent-strong)] hover:underline">
                  {tr("View full history →")}
                </Link>
              </div>
              {customerDetail.recent_orders.length === 0 ? (
                <p className="rounded-xl border border-[var(--admin-line)] p-4 text-center text-xs text-[var(--admin-muted)]">{tr("No orders placed yet.")}</p>
              ) : (
                <div className="divide-y divide-[var(--admin-line)] overflow-hidden rounded-xl border border-[var(--admin-line)]">
                  {customerDetail.recent_orders.slice(0, 5).map((o) => (
                    <Link
                      key={o.id}
                      href={`/admin/orders/${o.id}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition hover:bg-[var(--admin-bg)]"
                    >
                      <div>
                        <span className="font-mono font-bold text-[var(--admin-ink)]">#{o.code}</span>
                        <span className="ms-2 text-[11px] text-[var(--admin-muted)]">{o.date} · {o.items_count} {tr("items")}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--admin-ink)] tabular-nums">{o.grand_total_formatted}</span>
                        <span className="rounded-full bg-[var(--admin-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-accent-strong)]">
                          {formatStatusLabel(o.delivery_status)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : guestDetail ? (
          <div className="space-y-4 text-xs">
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-700">
              {tr("Guest checkout shopper. Convert them to a registered account to enable loyalty points and full portal access.")}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--admin-line)] p-3"><strong>{tr("Orders")}:</strong> {guestDetail.orders_count}</div>
              <div className="rounded-xl border border-[var(--admin-line)] p-3"><strong>{tr("Total Spend")}:</strong> {guestDetail.total_spent_formatted}</div>
            </div>
          </div>
        ) : null}
      </AdminWorkspaceModal>

      {/* ======================== ADD / EDIT CUSTOMER MODAL ======================== */}
      <AdminWorkspaceModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCustomer ? tr("Edit Customer Account") : tr("Add New Customer")}
        subtitle={tr("Manage contact credentials, retail/B2B tier, and shipping location.")}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveSubmit} className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Full Name")} *</label>
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
                className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Email Address")} *</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                required
                className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                {editingCustomer ? tr("New Password (optional)") : `${tr("Password")} *`}
              </label>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  required={!editingCustomer}
                  minLength={6}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-3 pe-10 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute end-2 top-1/2 z-20 -translate-y-1/2 rounded-lg p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Phone Number")}</label>
              <input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Account Type")}</label>
              <select
                value={form.account_type}
                onChange={(e) => setForm((f) => ({ ...f, account_type: e.target.value as "retail" | "business" }))}
                className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none"
              >
                <option value="retail">{tr("Retail Customer")}</option>
                <option value="business">{tr("B2B / Wholesale Buyer")}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("City & Country")}</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder={tr("City")}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none"
                />
                <input
                  value={form.country}
                  onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                  placeholder={tr("Country")}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none"
                />
              </div>
            </div>
          </div>

          {form.account_type === "business" && (
            <div className="grid gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Company Name")}</label>
                <input
                  value={form.company_name}
                  onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
                  className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("B2B Approval Status")}</label>
                <select
                  value={form.b2b_status}
                  onChange={(e) => setForm((f) => ({ ...f, b2b_status: e.target.value as "pending" | "approved" | "rejected" }))}
                  className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] outline-none"
                >
                  <option value="approved">{tr("Approved")}</option>
                  <option value="pending">{tr("Pending")}</option>
                  <option value="rejected">{tr("Rejected")}</option>
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-10 cursor-pointer rounded-xl border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold disabled:opacity-60"
            >
              {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingCustomer ? tr("Save Changes") : tr("Create Customer")}
            </button>
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
