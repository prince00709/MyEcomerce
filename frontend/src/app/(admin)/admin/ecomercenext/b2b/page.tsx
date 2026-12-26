"use client";

import React, { useMemo, useState } from "react";
import { baseCurrencyCode } from "@/lib/currency";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileSpreadsheet,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface B2BAccountRow {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  company_name?: string | null;
  commercial_registration_no?: string | null;
  vat_number?: string | null;
  b2b_status: "pending" | "approved" | "rejected" | string;
  customer_group_id?: number | null;
  customer_group?: string | null;
  orders_count: number;
  balance: number;
  balance_formatted?: string;
  banned: boolean;
  city?: string | null;
  address?: string | null;
  created_at?: string;
}

interface RfqLineItem {
  id?: number;
  part_name: string;
  oem_number?: string | null;
  sku?: string | null;
  quantity: number;
  target_price?: number | null;
}

interface RfqRow {
  id: number;
  reference_code: string;
  company_name: string;
  contact_name: string;
  email?: string | null;
  phone?: string | null;
  vat_number?: string | null;
  city?: string | null;
  notes?: string | null;
  status: "pending" | "reviewed" | "quoted" | "approved" | "rejected" | string;
  admin_response?: string | null;
  quoted_total?: number | null;
  quoted_total_formatted?: string | null;
  items_count: number;
  items: RfqLineItem[];
  created_at?: string;
}

interface CustomerGroupOption {
  id: number;
  name: string;
  discount_percent?: number;
}

const B2B_STATUS_STYLE: Record<string, string> = {
  approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
  pending: "bg-amber-100 text-amber-800",
};

const RFQ_STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  reviewed: "bg-sky-100 text-sky-700",
  quoted: "bg-indigo-100 text-indigo-700",
  approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
};

const EMPTY_ACCOUNT_FORM = {
  name: "",
  email: "",
  password: "",
  phone: "",
  company_name: "",
  commercial_registration_no: "",
  vat_number: "",
  b2b_status: "pending" as "pending" | "approved" | "rejected",
  city: "",
  address: "",
};

const EMPTY_RFQ_FORM = {
  company_name: "",
  contact_name: "",
  phone: "",
  email: "",
  vat_number: "",
  city: "",
  notes: "",
  items: [{ part_name: "", oem_number: "", quantity: "10", target_price: "" }],
};

export default function AdminB2BPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();

  const tabParam = searchParams.get("tab");
  const activeTab: "accounts" | "rfqs" | "all" =
    tabParam === "accounts" ? "accounts" : tabParam === "rfqs" ? "rfqs" : "all";

  // Filters
  const [accountSearch, setAccountSearch] = useState("");
  const [accountStatusFilter, setAccountStatusFilter] = useState("");
  const [rfqSearch, setRfqSearch] = useState("");
  const [rfqStatusFilter, setRfqStatusFilter] = useState("");

  // Drawers
  const [accountDrawerOpen, setAccountDrawerOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<B2BAccountRow | null>(null);
  const [accountForm, setAccountForm] = useState(EMPTY_ACCOUNT_FORM);
  const [viewingAccount, setViewingAccount] = useState<B2BAccountRow | null>(null);

  const [rfqCreateOpen, setRfqCreateOpen] = useState(false);
  const [rfqForm, setRfqForm] = useState(EMPTY_RFQ_FORM);

  const [activeRfq, setActiveRfq] = useState<RfqRow | null>(null);
  const [quoteStatus, setQuoteStatus] = useState("quoted");
  const [quoteTotal, setQuoteTotal] = useState("");
  const [quoteResponse, setQuoteResponse] = useState("");

  const { data: accounts = [], isLoading: accountsLoading } = useQuery({
    queryKey: ["admin-b2b-accounts"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<B2BAccountRow[]>>("/admin/ecomercenext/b2b-accounts")).data
        .data || [],
  });

  const { data: rfqs = [], isLoading: rfqsLoading } = useQuery({
    queryKey: ["admin-rfqs"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<RfqRow[]>>("/admin/ecomercenext/rfqs")).data.data || [],
  });

  const { data: b2bMeta } = useQuery({
    queryKey: ["admin-b2b-overview-groups"],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<{ groups?: CustomerGroupOption[] }>>(
          "/admin/ecomercenext/b2b"
        )
      ).data.data,
    staleTime: 120_000,
  });
  const customerGroups = b2bMeta?.groups || [];

  const setTab = (t: "accounts" | "rfqs" | "all") => {
    const q = t === "all" ? "" : `?tab=${t}`;
    router.push(`/admin/ecomercenext/b2b${q}`);
  };

  // Filtered lists
  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (accountStatusFilter === "banned" && !a.banned) return false;
      if (
        accountStatusFilter &&
        accountStatusFilter !== "banned" &&
        a.b2b_status !== accountStatusFilter
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${a.company_name || ""} ${a.name} ${a.email} ${a.phone || ""} ${a.commercial_registration_no || ""} ${a.vat_number || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, accountSearch, accountStatusFilter]);

  const filteredRfqs = useMemo(() => {
    const q = rfqSearch.trim().toLowerCase();
    return rfqs.filter((r) => {
      if (rfqStatusFilter && r.status !== rfqStatusFilter) return false;
      if (q) {
        const hay =
          `${r.reference_code} ${r.company_name} ${r.contact_name} ${r.phone || ""} ${r.email || ""} ${r.city || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rfqs, rfqSearch, rfqStatusFilter]);

  // KPIs
  const pendingAccounts = accounts.filter((a) => a.b2b_status === "pending").length;
  const approvedAccounts = accounts.filter((a) => a.b2b_status === "approved").length;
  const openRfqs = rfqs.filter((r) => r.status === "pending" || r.status === "reviewed").length;
  const quotedRfqs = rfqs.filter((r) => r.status === "quoted" || r.status === "approved").length;

  // Mutations
  const updateB2BStatusMutation = useMutation({
    mutationFn: async ({
      id,
      b2b_status,
      customer_group_id,
    }: {
      id: number;
      b2b_status: string;
      customer_group_id?: number | null;
    }) =>
      apiClient.post(`/admin/ecomercenext/b2b-accounts/${id}/status`, {
        b2b_status,
        ...(customer_group_id !== undefined ? { customer_group_id } : {}),
      }),
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("B2B account updated"));
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to update B2B status"))),
  });

  const toggleBanMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/customers/${id}/toggle-ban`),
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("Account access updated"));
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
      setViewingAccount(null);
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to update access"))),
  });

  const saveAccountMutation = useMutation({
    mutationFn: async () => {
      if (!accountForm.company_name.trim()) throw new Error(tr("Company Name is required"));
      if (!accountForm.name.trim()) throw new Error(tr("Contact Name is required"));
      if (!accountForm.email.trim()) throw new Error(tr("Email is required"));
      if (!editingAccount && accountForm.password.length < 6) {
        throw new Error(tr("Password must be at least 6 characters"));
      }

      const payload: Record<string, unknown> = {
        account_type: "business",
        name: accountForm.name.trim(),
        email: accountForm.email.trim(),
        phone: accountForm.phone.trim() || null,
        company_name: accountForm.company_name.trim(),
        commercial_registration_no: accountForm.commercial_registration_no.trim() || null,
        vat_number: accountForm.vat_number.trim() || null,
        b2b_status: accountForm.b2b_status,
        city: accountForm.city.trim() || null,
        address: accountForm.address.trim() || null,
      };
      if (accountForm.password.trim()) payload.password = accountForm.password.trim();

      if (editingAccount) {
        return apiClient.put(`/admin/customers/${editingAccount.id}`, payload);
      }
      return apiClient.post("/admin/customers", payload);
    },
    onSuccess: (res) => {
      notify.success(
        res.data?.message || (editingAccount ? tr("B2B account updated") : tr("B2B account created"))
      );
      setAccountDrawerOpen(false);
      setEditingAccount(null);
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to save B2B account"))),
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/customers/${id}`),
    onSuccess: () => {
      notify.success(tr("B2B account deleted"));
      setViewingAccount(null);
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to delete account"))),
  });

  const createRfqMutation = useMutation({
    mutationFn: async () => {
      if (!rfqForm.company_name.trim()) throw new Error(tr("Company Name is required"));
      if (!rfqForm.contact_name.trim()) throw new Error(tr("Contact Name is required"));
      if (!rfqForm.phone.trim()) throw new Error(tr("Phone number is required"));

      const validItems = rfqForm.items
        .filter((it) => it.part_name.trim())
        .map((it) => ({
          part_name: it.part_name.trim(),
          oem_number: it.oem_number.trim() || null,
          quantity: Math.max(1, Number(it.quantity) || 1),
          target_price: it.target_price ? Number(it.target_price) : null,
        }));

      return apiClient.post("/admin/ecomercenext/rfqs", {
        company_name: rfqForm.company_name.trim(),
        contact_name: rfqForm.contact_name.trim(),
        phone: rfqForm.phone.trim(),
        email: rfqForm.email.trim() || null,
        vat_number: rfqForm.vat_number.trim() || null,
        city: rfqForm.city.trim() || null,
        notes: rfqForm.notes.trim() || null,
        items: validItems,
      });
    },
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("RFQ created"));
      setRfqCreateOpen(false);
      setRfqForm(EMPTY_RFQ_FORM);
      qc.invalidateQueries({ queryKey: ["admin-rfqs"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to create RFQ"))),
  });

  const updateRfqMutation = useMutation({
    mutationFn: async () => {
      if (!activeRfq) return;
      return apiClient.put(`/admin/ecomercenext/rfqs/${activeRfq.id}`, {
        status: quoteStatus,
        quoted_total: quoteTotal !== "" ? Number(quoteTotal) : null,
        admin_response: quoteResponse.trim() || null,
      });
    },
    onSuccess: (res) => {
      notify.success(res?.data?.message || tr("RFQ quotation saved"));
      setActiveRfq(null);
      qc.invalidateQueries({ queryKey: ["admin-rfqs"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to update RFQ"))),
  });

  const deleteRfqMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/ecomercenext/rfqs/${id}`),
    onSuccess: (_, id) => {
      notify.success(tr("RFQ deleted"));
      if (activeRfq?.id === id) setActiveRfq(null);
      qc.invalidateQueries({ queryKey: ["admin-rfqs"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to delete RFQ"))),
  });

  const openAddAccount = () => {
    setEditingAccount(null);
    setAccountForm(EMPTY_ACCOUNT_FORM);
    setAccountDrawerOpen(true);
  };

  const openEditAccount = (acc: B2BAccountRow) => {
    setEditingAccount(acc);
    setAccountForm({
      name: acc.name || "",
      email: acc.email || "",
      password: "",
      phone: acc.phone || "",
      company_name: acc.company_name || "",
      commercial_registration_no: acc.commercial_registration_no || "",
      vat_number: acc.vat_number || "",
      b2b_status: (acc.b2b_status as "pending" | "approved" | "rejected") || "pending",
      city: acc.city || "",
      address: acc.address || "",
    });
    setAccountDrawerOpen(true);
  };

  const openRfqDrawer = (rfq: RfqRow) => {
    setActiveRfq(rfq);
    setQuoteStatus(rfq.status === "pending" ? "quoted" : rfq.status);
    setQuoteTotal(rfq.quoted_total !== null && rfq.quoted_total !== undefined ? String(rfq.quoted_total) : "");
    setQuoteResponse(rfq.admin_response || "");
  };

  if (accountsLoading && rfqsLoading) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-5 pb-16">
      <AdminPageHeader
        title={
          activeTab === "accounts"
            ? tr("B2B Wholesale Accounts")
            : activeTab === "rfqs"
            ? tr("Requests for Quotation (RFQs)")
            : tr("B2B Wholesale Accounts & RFQs")
        }
        subtitle={tr("Verify corporate workshop CR numbers, assign B2B pricing tiers, and issue wholesale quotations")}
        badge={tr("{openRfqs} action needed", { openRfqs: pendingAccounts + openRfqs })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== "rfqs" && (
              <button
                type="button"
                onClick={openAddAccount}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-extrabold text-white transition hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add B2B Account")}</button>
            )}
            {activeTab !== "accounts" && (
              <button
                type="button"
                onClick={() => {
                  setRfqForm(EMPTY_RFQ_FORM);
                  setRfqCreateOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-3.5 text-xs font-extrabold text-white transition hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("New RFQ")}</button>
            )}
          </div>
        }
      />

      {/* Synchronized Tab Switcher */}
      {/* In-page tab bar superseded by shared AdminModuleTabs */}

      <StatStrip
        items={[
          { label: tr("Approved B2B Accounts"), value: approvedAccounts, tone: "success" },
          {
            label: tr("Pending CR Approval"),
            value: pendingAccounts,
            tone: pendingAccounts > 0 ? "warning" : "default",
          },
          {
            label: tr("RFQs Awaiting Quote"),
            value: openRfqs,
            tone: openRfqs > 0 ? "danger" : "default",
          },
          { label: tr("Quoted / Approved RFQs"), value: quotedRfqs, tone: "success" },
        ]}
      />

      {/* ================= B2B ACCOUNTS SECTION ================= */}
      {activeTab !== "rfqs" && (
        <section className="space-y-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Building2 className="h-4 w-4 text-indigo-600" />
                {tr("B2B Wholesale Applications (")}{filteredAccounts.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "", label: tr("All") },
                  { id: "pending", label: tr("Pending") },
                  { id: "approved", label: tr("Approved") },
                  { id: "rejected", label: tr("Rejected") },
                  { id: "banned", label: tr("Blocked") },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setAccountStatusFilter(pill.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      accountStatusFilter === pill.id
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder={tr("Search company, contact name, email, phone, CR #, or VAT #...")}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-9 pe-3 text-xs focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {filteredAccounts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
              <Building2 className="mx-auto h-9 w-9 text-slate-300" />
              <h3 className="mt-2.5 text-sm font-extrabold text-slate-900">
                {tr("No B2B accounts found")}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {tr("Add a corporate workshop or adjust your status filter.")}</p>
              <button
                type="button"
                onClick={openAddAccount}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add B2B Account")}</button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">{tr("Company & Contact")}</th>
                      <th className="px-4 py-3.5">{tr("CR & VAT")}</th>
                      <th className="px-4 py-3.5">{tr("Pricing Group")}</th>
                      <th className="px-4 py-3.5">{tr("Status")}</th>
                      <th className="px-4 py-3.5 text-right">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAccounts.map((acc) => (
                      <tr
                        key={acc.id}
                        className={`transition hover:bg-slate-50/70 ${acc.banned ? "bg-rose-50/20" : ""}`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-extrabold text-slate-900">
                            {acc.company_name || tr("Unnamed Company")}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600">{acc.name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                            <span>{acc.email}</span>
                            {acc.phone && <span className="tabular-nums">• {acc.phone}</span>}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-700">
                          <div>{tr("CR:")}{" "}{acc.commercial_registration_no || "—"}</div>
                          <div className="text-[10px] text-slate-400">
                            {tr("VAT:")}{" "}{acc.vat_number || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          {customerGroups.length > 0 ? (
                            <select
                              value={acc.customer_group_id || ""}
                              onChange={(e) =>
                                updateB2BStatusMutation.mutate({
                                  id: acc.id,
                                  b2b_status: acc.b2b_status || "approved",
                                  customer_group_id: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 focus:outline-none"
                            >
                              <option value="">{tr("Default Group")}</option>
                              {customerGroups.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name}
                                  {g.discount_percent ? ` (-${g.discount_percent}%)` : ""}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-400">{acc.customer_group || tr("Standard")}</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                B2B_STATUS_STYLE[acc.b2b_status] || "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {acc.b2b_status}
                            </span>
                            {acc.banned && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                                <Ban className="h-2.5 w-2.5" /> {tr("Blocked")}</span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingAccount(acc)}
                              title={tr("View B2B Details")}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-sky-50 px-2.5 text-[11px] font-bold text-sky-700 hover:bg-sky-100 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {tr("Details")}</button>
                            {acc.b2b_status !== "approved" && (
                              <button
                                type="button"
                                disabled={updateB2BStatusMutation.isPending}
                                onClick={() =>
                                  updateB2BStatusMutation.mutate({
                                    id: acc.id,
                                    b2b_status: "approved",
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {tr("Approve")}</button>
                            )}
                            {acc.b2b_status !== "rejected" && (
                              <button
                                type="button"
                                disabled={updateB2BStatusMutation.isPending}
                                onClick={() =>
                                  updateB2BStatusMutation.mutate({
                                    id: acc.id,
                                    b2b_status: "rejected",
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                {tr("Reject")}</button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditAccount(acc)}
                              title={tr("Edit")}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ================= RFQS SECTION ================= */}
      {activeTab !== "accounts" && (
        <section className="space-y-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <FileSpreadsheet className="h-4 w-4 text-[var(--sg-red)]" />
                {tr("Requests for Quotation (")}{filteredRfqs.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "", label: tr("All") },
                  { id: "pending", label: tr("Pending") },
                  { id: "reviewed", label: tr("Reviewed") },
                  { id: "quoted", label: tr("Quoted") },
                  { id: "approved", label: tr("Approved") },
                  { id: "rejected", label: tr("Rejected") },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setRfqStatusFilter(pill.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      rfqStatusFilter === pill.id
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={rfqSearch}
                onChange={(e) => setRfqSearch(e.target.value)}
                placeholder={tr("Search RFQ code, company, contact name, phone, email, or city...")}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-9 pe-3 text-xs focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {filteredRfqs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
              <FileSpreadsheet className="mx-auto h-9 w-9 text-slate-300" />
              <h3 className="mt-2.5 text-sm font-extrabold text-slate-900">{tr("No RFQs found")}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {tr("Create a wholesale quote request or adjust your status filter.")}</p>
              <button
                type="button"
                onClick={() => {
                  setRfqForm(EMPTY_RFQ_FORM);
                  setRfqCreateOpen(true);
                }}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("New RFQ")}</button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">{tr("RFQ Code")}</th>
                      <th className="px-4 py-3.5">{tr("Company & Contact")}</th>
                      <th className="px-4 py-3.5">{tr("Requested Parts")}</th>
                      <th className="px-4 py-3.5">{tr("Quoted Total")}</th>
                      <th className="px-4 py-3.5">{tr("Status")}</th>
                      <th className="px-4 py-3.5 text-right">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRfqs.map((rfq) => (
                      <tr key={rfq.id} className="transition hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-extrabold text-[var(--sg-red)]">
                            {rfq.reference_code}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {rfq.created_at || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-extrabold text-slate-900">{rfq.company_name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-600">
                            {rfq.contact_name}
                            {rfq.city ? ` • ${rfq.city}` : ""}
                          </div>
                          <div className="mt-0.5 text-[10px] tabular-nums text-slate-400">
                            {rfq.phone || rfq.email || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-700">
                            {rfq.items_count} {rfq.items_count === 1 ? tr("line item") : tr("line items")}
                          </span>
                          {rfq.items[0] && (
                            <div className="mt-1 max-w-[220px] truncate text-[11px] text-slate-500">
                              {rfq.items[0].part_name} (×{rfq.items[0].quantity})
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap font-extrabold tabular-nums text-slate-900">
                          {rfq.quoted_total_formatted || (
                            <span className="font-normal text-slate-400">{tr("Not quoted")}</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              RFQ_STATUS_STYLE[rfq.status] || "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {rfq.status}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openRfqDrawer(rfq)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              <Send className="h-3 w-3" />
                              {tr("View & Quote")}</button>
                            <button
                              type="button"
                              title={tr("Delete RFQ")}
                              onClick={() => {
                                if (confirm(tr("Delete RFQ {reference_code}?", { reference_code: rfq.reference_code }))) {
                                  deleteRfqMutation.mutate(rfq.id);
                                }
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ================= ADD / EDIT B2B ACCOUNT DRAWER ================= */}
      {accountDrawerOpen && (
        <div className="fixed inset-0 z-[70] flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingAccount ? tr("Edit B2B Account") : tr("Add New B2B Account")}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {tr("Corporate workshop / fleet wholesale buyer credentials")}</p>
              </div>
              <button
                type="button"
                onClick={() => setAccountDrawerOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  {tr("Company Name")}{" "}<span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={accountForm.company_name}
                  onChange={(e) =>
                    setAccountForm((f) => ({ ...f, company_name: e.target.value }))
                  }
                  placeholder={tr("e.g. Al-Rajhi Fleet Maintenance LLC")}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {tr("Contact Name")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={accountForm.name}
                    onChange={(e) => setAccountForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder={tr("e.g. Khalid Al-Otaibi")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("Phone")}</label>
                  <input
                    type="text"
                    value={accountForm.phone}
                    onChange={(e) => setAccountForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder={tr("+9665XXXXXXXX")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {tr("Email")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={accountForm.email}
                    onChange={(e) => setAccountForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="procurement@company.sa"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {editingAccount ? tr("New Password (optional)") : tr("Password *")}
                  </label>
                  <input
                    type="password"
                    value={accountForm.password}
                    onChange={(e) => setAccountForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder={tr("Min 6 characters")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("CR Number")}</label>
                  <input
                    type="text"
                    value={accountForm.commercial_registration_no}
                    onChange={(e) =>
                      setAccountForm((f) => ({ ...f, commercial_registration_no: e.target.value }))
                    }
                    placeholder="1010XXXXXX"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 font-mono focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("VAT Number")}</label>
                  <input
                    type="text"
                    value={accountForm.vat_number}
                    onChange={(e) => setAccountForm((f) => ({ ...f, vat_number: e.target.value }))}
                    placeholder="3XXXXXXXXXXXXXX"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 font-mono focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("B2B Status")}</label>
                  <select
                    value={accountForm.b2b_status}
                    onChange={(e) =>
                      setAccountForm((f) => ({
                        ...f,
                        b2b_status: e.target.value as "pending" | "approved" | "rejected",
                      }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  >
                    <option value="pending">{tr("Pending Review")}</option>
                    <option value="approved">{tr("Approved")}</option>
                    <option value="rejected">{tr("Rejected")}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("City")}</label>
                  <input
                    type="text"
                    value={accountForm.city}
                    onChange={(e) => setAccountForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder={tr("Riyadh / Jeddah / Dammam")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
              <button
                type="button"
                onClick={() => setAccountDrawerOpen(false)}
                className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {tr("Cancel")}</button>
              <button
                type="button"
                disabled={saveAccountMutation.isPending}
                onClick={() => saveAccountMutation.mutate()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-5 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {saveAccountMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingAccount ? tr("Save Changes") : tr("Create B2B Account")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= B2B ACCOUNT DETAILS DRAWER ================= */}
      {viewingAccount && (
        <div className="fixed inset-0 z-[60] flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-extrabold text-slate-900">{tr("B2B Account Details")}</h2>
              <button
                type="button"
                onClick={() => setViewingAccount(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <div className="text-base font-extrabold text-slate-900">
                  {viewingAccount.company_name}
                </div>
                <div className="text-slate-600">{viewingAccount.name}</div>
                <div className="flex items-center gap-1.5 text-slate-500">
                  <Mail className="h-3.5 w-3.5" /> {viewingAccount.email}
                </div>
                {viewingAccount.phone && (
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Phone className="h-3.5 w-3.5" /> {viewingAccount.phone}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{tr("CR Number")}</div>
                  <div className="mt-1 font-mono font-extrabold text-slate-900">
                    {viewingAccount.commercial_registration_no || "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{tr("VAT Number")}</div>
                  <div className="mt-1 font-mono font-extrabold text-slate-900">
                    {viewingAccount.vat_number || "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Orders")}</div>
                  <div className="mt-1 text-base font-extrabold text-slate-900">
                    {viewingAccount.orders_count}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingAccount;
                    setViewingAccount(null);
                    openEditAccount(target);
                  }}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" /> {tr("Edit")}</button>
                <button
                  type="button"
                  onClick={() => toggleBanMutation.mutate(viewingAccount.id)}
                  className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl font-bold cursor-pointer ${
                    viewingAccount.banned
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-amber-500 text-white hover:bg-amber-600"
                  }`}
                >
                  {viewingAccount.banned ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" /> {tr("Unblock")}</>
                  ) : (
                    <>
                      <Ban className="h-3.5 w-3.5" /> {tr("Block")}</>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(tr("Delete B2B account \"{company_name}\"?", { company_name: viewingAccount.company_name }))) {
                      deleteAccountMutation.mutate(viewingAccount.id);
                    }
                  }}
                  className="inline-flex h-9 items-center justify-center rounded-xl bg-rose-50 px-3 text-rose-600 hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= NEW RFQ DRAWER ================= */}
      {rfqCreateOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">{tr("Create New RFQ")}</h2>
                <p className="text-[11px] text-slate-500">
                  {tr("Log a B2B wholesale quotation request and its requested spare parts")}</p>
              </div>
              <button
                type="button"
                onClick={() => setRfqCreateOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {tr("Company Name")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={rfqForm.company_name}
                    onChange={(e) => setRfqForm((f) => ({ ...f, company_name: e.target.value }))}
                    placeholder={tr("e.g. Gulf Fleet Services")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {tr("Contact Name")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={rfqForm.contact_name}
                    onChange={(e) => setRfqForm((f) => ({ ...f, contact_name: e.target.value }))}
                    placeholder={tr("e.g. Fahad Al-Mutairi")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {tr("Phone")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={rfqForm.phone}
                    onChange={(e) => setRfqForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder={tr("+9665XXXXXXXX")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("Email")}</label>
                  <input
                    type="email"
                    value={rfqForm.email}
                    onChange={(e) => setRfqForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="buyer@company.sa"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("City")}</label>
                  <input
                    type="text"
                    value={rfqForm.city}
                    onChange={(e) => setRfqForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder={tr("Riyadh")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>

              {/* Requested Parts Builder */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900">{tr("Requested Parts")}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setRfqForm((f) => ({
                        ...f,
                        items: [
                          ...f.items,
                          { part_name: "", oem_number: "", quantity: "10", target_price: "" },
                        ],
                      }))
                    }
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-bold text-white cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> {tr("Add Part")}</button>
                </div>

                {rfqForm.items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      placeholder={tr("Part Name *")}
                      value={it.part_name}
                      onChange={(e) =>
                        setRfqForm((f) => ({
                          ...f,
                          items: f.items.map((r, i) =>
                            i === idx ? { ...r, part_name: e.target.value } : r
                          ),
                        }))
                      }
                      className="col-span-5 h-9 rounded-xl border border-slate-200 bg-white px-2.5 focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder={tr("OEM #")}
                      value={it.oem_number}
                      onChange={(e) =>
                        setRfqForm((f) => ({
                          ...f,
                          items: f.items.map((r, i) =>
                            i === idx ? { ...r, oem_number: e.target.value } : r
                          ),
                        }))
                      }
                      className="col-span-3 h-9 rounded-xl border border-slate-200 bg-white px-2.5 font-mono focus:outline-none"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder={tr("Qty")}
                      value={it.quantity}
                      onChange={(e) =>
                        setRfqForm((f) => ({
                          ...f,
                          items: f.items.map((r, i) =>
                            i === idx ? { ...r, quantity: e.target.value } : r
                          ),
                        }))
                      }
                      className="col-span-2 h-9 rounded-xl border border-slate-200 bg-white px-2 tabular-nums focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder={tr("Target")}
                      value={it.target_price}
                      onChange={(e) =>
                        setRfqForm((f) => ({
                          ...f,
                          items: f.items.map((r, i) =>
                            i === idx ? { ...r, target_price: e.target.value } : r
                          ),
                        }))
                      }
                      className="col-span-2 h-9 rounded-xl border border-slate-200 bg-white px-2 tabular-nums focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Buyer Notes")}</label>
                <textarea
                  rows={3}
                  value={rfqForm.notes}
                  onChange={(e) => setRfqForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder={tr("Delivery urgency, packaging requirements, vehicle VIN...")}
                  className="w-full rounded-xl border border-slate-200 p-3 focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
              <button
                type="button"
                onClick={() => setRfqCreateOpen(false)}
                className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {tr("Cancel")}</button>
              <button
                type="button"
                disabled={createRfqMutation.isPending}
                onClick={() => createRfqMutation.mutate()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {createRfqMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {tr("Create RFQ")}</button>
            </div>
          </div>
        </div>
      )}

      {/* ================= RFQ DETAIL & QUOTE DRAWER ================= */}
      {activeRfq && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-mono text-base font-extrabold text-[var(--sg-red)]">
                    {activeRfq.reference_code}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      RFQ_STATUS_STYLE[activeRfq.status] || "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {activeRfq.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {activeRfq.company_name} — {activeRfq.contact_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveRfq(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
              {/* Contact & Metadata */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Phone")}</div>
                  <div className="mt-0.5 font-semibold tabular-nums text-slate-800">
                    {activeRfq.phone || "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Email")}</div>
                  <div className="mt-0.5 font-semibold text-slate-800">
                    {activeRfq.email || "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">{tr("City")}</div>
                  <div className="mt-0.5 font-semibold text-slate-800">{activeRfq.city || "—"}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Submitted")}</div>
                  <div className="mt-0.5 font-semibold text-slate-800">
                    {activeRfq.created_at || "—"}
                  </div>
                </div>
              </div>

              {activeRfq.notes && (
                <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5 text-slate-700">
                  <div className="text-[10px] font-extrabold uppercase text-amber-700">
                    {tr("Buyer Notes")}</div>
                  <p className="mt-1 leading-relaxed">{activeRfq.notes}</p>
                </div>
              )}

              {/* Requested Parts Table */}
              <div className="space-y-2">
                <h3 className="font-extrabold text-slate-900">
                  {tr("Requested Parts (")}{activeRfq.items.length})
                </h3>
                {activeRfq.items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-slate-400">
                    {tr("No individual line items attached.")}</p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-slate-200/80">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">{tr("Part Name")}</th>
                          <th className="px-3 py-2">{tr("OEM / SKU")}</th>
                          <th className="px-3 py-2 text-center">{tr("Qty")}</th>
                          <th className="px-3 py-2 text-right">{tr("Target")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeRfq.items.map((it, idx) => (
                          <tr key={it.id || idx}>
                            <td className="px-3 py-2 font-semibold text-slate-800">
                              {it.part_name}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                              {it.oem_number || it.sku || "—"}
                            </td>
                            <td className="px-3 py-2 text-center font-bold tabular-nums">
                              {it.quantity}
                            </td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-700">
                              {it.target_price ? tr("{currency} {target_price}", { currency: baseCurrencyCode(), target_price: it.target_price.toFixed(2) }) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Admin Quote Form */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="font-extrabold text-slate-900">{tr("Issue Wholesale Quotation")}</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">{tr("RFQ Status")}</label>
                    <select
                      value={quoteStatus}
                      onChange={(e) => setQuoteStatus(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-semibold focus:border-[var(--sg-red)] focus:outline-none"
                    >
                      <option value="pending">{tr("Pending")}</option>
                      <option value="reviewed">{tr("Reviewed")}</option>
                      <option value="quoted">{tr("Quoted")}</option>
                      <option value="approved">{tr("Approved")}</option>
                      <option value="rejected">{tr("Rejected")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      {tr("Quoted Total ({currency})", { currency: baseCurrencyCode() })}</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={quoteTotal}
                      onChange={(e) => setQuoteTotal(e.target.value)}
                      placeholder="e.g. 4250.00"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-bold tabular-nums focus:border-[var(--sg-red)] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {tr("Admin Response / Delivery Terms")}</label>
                  <textarea
                    rows={3}
                    value={quoteResponse}
                    onChange={(e) => setQuoteResponse(e.target.value)}
                    placeholder={tr("Lead time, warranty terms, payment options, validity period...")}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
              <button
                type="button"
                onClick={() => setActiveRfq(null)}
                className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {tr("Close")}</button>
              <button
                type="button"
                disabled={updateRfqMutation.isPending}
                onClick={() => updateRfqMutation.mutate()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {updateRfqMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {tr("Save & Send Quote")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
