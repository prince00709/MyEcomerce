"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { baseCurrencyCode } from "@/lib/currency";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import {
  downloadCsv,
  isWithinDateRange,
  printCustomerProfileDocument,
  printTableReport,
} from "@/lib/export-print";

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
  approved: "bg-emerald-500/15 text-emerald-600 border border-emerald-500/25",
  rejected: "bg-rose-500/15 text-rose-600 border border-rose-500/25",
  pending: "bg-amber-500/15 text-amber-600 border border-amber-500/25",
};

const RFQ_STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-600 border border-amber-500/25",
  reviewed: "bg-sky-500/15 text-sky-600 border border-sky-500/25",
  quoted: "bg-indigo-500/15 text-indigo-600 border border-indigo-500/25",
  approved: "bg-emerald-500/15 text-emerald-600 border border-emerald-500/25",
  rejected: "bg-rose-500/15 text-rose-600 border border-rose-500/25",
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

const fieldCls =
  "h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-accent-border)] focus:outline-none";

const outlineBtnCls =
  "inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-1.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.98]";

export default function AdminB2BPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();

  const tabParam = searchParams.get("tab");
  const activeTab: "accounts" | "rfqs" | "all" =
    tabParam === "accounts" ? "accounts" : tabParam === "rfqs" ? "rfqs" : "all";

  // Filters
  const [accountSearch, setAccountSearch] = useState("");
  const [accountStatusFilter, setAccountStatusFilter] = useState("");
  const [accountGroupFilter, setAccountGroupFilter] = useState("");
  const [accountSort, setAccountSort] = useState<"default" | "orders_desc" | "name_asc">("default");

  const [rfqSearch, setRfqSearch] = useState("");
  const [rfqStatusFilter, setRfqStatusFilter] = useState("");
  const [rfqQuotedFilter, setRfqQuotedFilter] = useState<"" | "quoted" | "unquoted">("");
  const [rfqDateFrom, setRfqDateFrom] = useState("");
  const [rfqDateTo, setRfqDateTo] = useState("");
  const [rfqSort, setRfqSort] = useState<"default" | "quote_desc" | "items_desc">("default");

  // Modals
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<B2BAccountRow | null>(null);
  const [accountForm, setAccountForm] = useState(EMPTY_ACCOUNT_FORM);
  const [showAccPwd, setShowAccPwd] = useState(false);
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

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    const list = accounts.filter((a) => {
      if (accountStatusFilter === "banned" && !a.banned) return false;
      if (
        accountStatusFilter &&
        accountStatusFilter !== "banned" &&
        a.b2b_status !== accountStatusFilter
      ) {
        return false;
      }
      if (accountGroupFilter === "unassigned" && a.customer_group_id) return false;
      if (
        accountGroupFilter &&
        accountGroupFilter !== "unassigned" &&
        String(a.customer_group_id || "") !== accountGroupFilter
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${a.company_name || ""} ${a.name} ${a.email} ${a.phone || ""} ${a.city || ""} ${a.commercial_registration_no || ""} ${a.vat_number || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (accountSort === "orders_desc") return [...list].sort((a, b) => (b.orders_count || 0) - (a.orders_count || 0));
    if (accountSort === "name_asc") return [...list].sort((a, b) => (a.company_name || a.name).localeCompare(b.company_name || b.name));
    return list;
  }, [accounts, accountSearch, accountStatusFilter, accountGroupFilter, accountSort]);

  const filteredRfqs = useMemo(() => {
    const q = rfqSearch.trim().toLowerCase();
    const list = rfqs.filter((r) => {
      if (rfqStatusFilter && r.status !== rfqStatusFilter) return false;
      const hasQuote = r.quoted_total !== null && r.quoted_total !== undefined && Number(r.quoted_total) > 0;
      if (rfqQuotedFilter === "quoted" && !hasQuote) return false;
      if (rfqQuotedFilter === "unquoted" && hasQuote) return false;
      if (!isWithinDateRange(r.created_at, rfqDateFrom, rfqDateTo)) return false;
      if (q) {
        const hay =
          `${r.reference_code} ${r.company_name} ${r.contact_name} ${r.phone || ""} ${r.email || ""} ${r.city || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (rfqSort === "quote_desc") return [...list].sort((a, b) => Number(b.quoted_total || 0) - Number(a.quoted_total || 0));
    if (rfqSort === "items_desc") return [...list].sort((a, b) => (b.items_count || 0) - (a.items_count || 0));
    return list;
  }, [rfqs, rfqSearch, rfqStatusFilter, rfqQuotedFilter, rfqDateFrom, rfqDateTo, rfqSort]);

  const hasAccountFilters = Boolean(
    accountSearch.trim() || accountStatusFilter || accountGroupFilter || accountSort !== "default"
  );
  const hasRfqFilters = Boolean(
    rfqSearch.trim() || rfqStatusFilter || rfqQuotedFilter || rfqDateFrom || rfqDateTo || rfqSort !== "default"
  );

  const handleExportAccountsCsv = () => {
    if (filteredAccounts.length === 0) {
      void notifyError(tr("No B2B accounts to export."));
      return;
    }
    downloadCsv(
      `b2b-accounts-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        tr("Company"),
        tr("Contact"),
        tr("Email"),
        tr("Phone"),
        tr("City"),
        tr("Trade Reg #"),
        tr("Tax / VAT ID"),
        tr("Pricing Group"),
        tr("Orders"),
        tr("Status"),
        tr("Access"),
      ],
      filteredAccounts.map((a) => [
        a.company_name || "",
        a.name,
        a.email,
        a.phone || "",
        a.city || "",
        a.commercial_registration_no || "",
        a.vat_number || "",
        a.customer_group || "Standard",
        a.orders_count,
        a.b2b_status,
        a.banned ? "Blocked" : "Active",
      ])
    );
    void notifySuccess(tr("B2B accounts CSV downloaded"));
  };

  const handlePrintAccounts = () => {
    if (filteredAccounts.length === 0) {
      void notifyError(tr("No B2B accounts to print."));
      return;
    }
    printTableReport({
      title: tr("B2B Wholesale Accounts Directory"),
      subtitle: tr("Verified corporate buyers, registration details, and pricing groups"),
      landscape: true,
      kpis: [
        { label: tr("Accounts Shown"), value: filteredAccounts.length },
        { label: tr("Approved"), value: filteredAccounts.filter((a) => a.b2b_status === "approved").length },
        { label: tr("Pending"), value: filteredAccounts.filter((a) => a.b2b_status === "pending").length },
        { label: tr("Total Orders"), value: filteredAccounts.reduce((acc, a) => acc + (a.orders_count || 0), 0) },
      ],
      headers: [
        tr("Company"),
        tr("Contact"),
        tr("Reg / Tax ID"),
        tr("Pricing Group"),
        tr("Orders"),
        tr("Status"),
      ],
      rows: filteredAccounts.map((a) => [
        a.company_name || a.name,
        [a.name, a.email, a.phone].filter(Boolean).join(" · "),
        [a.commercial_registration_no, a.vat_number].filter(Boolean).join(" / ") || "—",
        a.customer_group || tr("Standard"),
        a.orders_count,
        a.banned ? `${a.b2b_status} (Blocked)` : a.b2b_status,
      ]),
    });
  };

  const handlePrintB2BProfile = (acc: B2BAccountRow) => {
    printCustomerProfileDocument({
      id: acc.id,
      name: acc.name,
      email: acc.email,
      phone: acc.phone,
      account_type: "business",
      banned: acc.banned,
      joined: acc.created_at,
      company_name: acc.company_name,
      commercial_registration_no: acc.commercial_registration_no,
      vat_number: acc.vat_number,
      b2b_status: acc.b2b_status,
      customer_group: acc.customer_group,
      address: acc.address,
      city: acc.city,
      orders_count: acc.orders_count,
      total_spent_formatted: acc.balance_formatted || "—",
    });
  };

  const handleExportRfqsCsv = () => {
    if (filteredRfqs.length === 0) {
      void notifyError(tr("No RFQs to export."));
      return;
    }
    downloadCsv(
      `wholesale-rfqs-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        tr("Reference"),
        tr("Company"),
        tr("Contact"),
        tr("Phone"),
        tr("Email"),
        tr("City"),
        tr("Line Items"),
        tr("Quoted Total"),
        tr("Status"),
        tr("Created"),
      ],
      filteredRfqs.map((r) => [
        r.reference_code,
        r.company_name,
        r.contact_name,
        r.phone || "",
        r.email || "",
        r.city || "",
        r.items_count,
        r.quoted_total_formatted || "Not quoted",
        r.status,
        r.created_at || "",
      ])
    );
    void notifySuccess(tr("RFQs CSV downloaded"));
  };

  const handlePrintRfqs = () => {
    if (filteredRfqs.length === 0) {
      void notifyError(tr("No RFQs to print."));
      return;
    }
    printTableReport({
      title: tr("Wholesale RFQs Report"),
      subtitle: tr("Bulk quotation requests, line item counts, and quoted totals"),
      landscape: true,
      kpis: [
        { label: tr("RFQs Shown"), value: filteredRfqs.length },
        { label: tr("Awaiting Quote"), value: filteredRfqs.filter((r) => r.status === "pending" || r.status === "reviewed").length },
        { label: tr("Quoted / Approved"), value: filteredRfqs.filter((r) => r.status === "quoted" || r.status === "approved").length },
        { label: tr("Total Line Items"), value: filteredRfqs.reduce((acc, r) => acc + (r.items_count || 0), 0) },
      ],
      headers: [
        tr("Code"),
        tr("Company & Contact"),
        tr("Items"),
        tr("Quoted Total"),
        tr("Status"),
        tr("Date"),
      ],
      rows: filteredRfqs.map((r) => [
        r.reference_code,
        `${r.company_name} (${r.contact_name})`,
        r.items_count,
        r.quoted_total_formatted || tr("Not quoted"),
        r.status,
        r.created_at || "—",
      ]),
    });
  };

  const handlePrintSingleRfq = (rfq: RfqRow) => {
    printTableReport({
      title: `${tr("Wholesale Quotation")} — ${rfq.reference_code}`,
      subtitle: `${rfq.company_name} · ${rfq.contact_name}`,
      meta: [
        { label: tr("Status"), value: rfq.status.toUpperCase() },
        { label: tr("Submitted"), value: rfq.created_at || "—" },
        { label: tr("Contact"), value: [rfq.phone, rfq.email, rfq.city].filter(Boolean).join(" · ") || "—" },
      ],
      kpis: [
        { label: tr("Reference"), value: rfq.reference_code },
        { label: tr("Line Items"), value: rfq.items_count },
        { label: tr("Quoted Total"), value: rfq.quoted_total_formatted || tr("Pending") },
        { label: tr("Status"), value: rfq.status.toUpperCase() },
      ],
      headers: [tr("Product Name"), tr("SKU / Model"), tr("Qty"), tr("Target Price")],
      rows:
        rfq.items.length > 0
          ? rfq.items.map((it) => [
              it.part_name,
              it.oem_number || it.sku || "—",
              it.quantity,
              it.target_price ? `${baseCurrencyCode()} ${Number(it.target_price).toFixed(2)}` : "—",
            ])
          : [[rfq.notes || tr("General wholesale inquiry"), "—", rfq.items_count || 1, "—"]],
    });
  };

  const pendingAccounts = accounts.filter((a) => a.b2b_status === "pending").length;
  const approvedAccounts = accounts.filter((a) => a.b2b_status === "approved").length;
  const openRfqs = rfqs.filter((r) => r.status === "pending" || r.status === "reviewed").length;
  const quotedRfqs = rfqs.filter((r) => r.status === "quoted" || r.status === "approved").length;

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
    onSuccess: async (res) => {
      await notifySuccess(res.data?.message || tr("B2B account updated"));
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to update B2B status")));
    },
  });

  const toggleBanMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/customers/${id}/toggle-ban`),
    onSuccess: async (res) => {
      await notifySuccess(res.data?.message || tr("Account access updated"));
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
      setViewingAccount(null);
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to update access")));
    },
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
    onSuccess: async (res) => {
      await notifySuccess(
        res.data?.message || (editingAccount ? tr("B2B account updated") : tr("B2B account created"))
      );
      setAccountModalOpen(false);
      setEditingAccount(null);
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to save B2B account")));
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/customers/${id}`),
    onSuccess: async () => {
      await notifySuccess(tr("B2B account deleted"));
      setViewingAccount(null);
      qc.invalidateQueries({ queryKey: ["admin-b2b-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin-customers"] });
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to delete account")));
    },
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
    onSuccess: async (res) => {
      await notifySuccess(res.data?.message || tr("RFQ created"));
      setRfqCreateOpen(false);
      setRfqForm(EMPTY_RFQ_FORM);
      qc.invalidateQueries({ queryKey: ["admin-rfqs"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to create RFQ")));
    },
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
    onSuccess: async (res) => {
      await notifySuccess(res?.data?.message || tr("RFQ quotation saved"));
      setActiveRfq(null);
      qc.invalidateQueries({ queryKey: ["admin-rfqs"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to update RFQ")));
    },
  });

  const deleteRfqMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/ecomercenext/rfqs/${id}`),
    onSuccess: async (_, id) => {
      await notifySuccess(tr("RFQ deleted"));
      if (activeRfq?.id === id) setActiveRfq(null);
      qc.invalidateQueries({ queryKey: ["admin-rfqs"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err, tr("Failed to delete RFQ")));
    },
  });

  // Confirmed SweetAlert2 action wrappers
  const handleStatusChange = async (acc: B2BAccountRow, nextStatus: "approved" | "rejected") => {
    const ok = await confirmAction({
      title:
        nextStatus === "approved"
          ? tr("Approve B2B account?")
          : tr("Reject B2B application?"),
      text: `${acc.company_name || acc.name} (${acc.email})`,
      confirmButtonText: nextStatus === "approved" ? tr("Approve Account") : tr("Reject Application"),
      icon: nextStatus === "approved" ? "question" : "warning",
      danger: nextStatus === "rejected",
    });
    if (!ok) return;
    updateB2BStatusMutation.mutate({ id: acc.id, b2b_status: nextStatus });
  };

  const handleGroupChange = async (acc: B2BAccountRow, groupId: number | null) => {
    const groupName = customerGroups.find((g) => g.id === groupId)?.name || tr("Default Group");
    const ok = await confirmAction({
      title: tr("Assign pricing group?"),
      text: tr("Move {company} to {group}", {
        company: acc.company_name || acc.name,
        group: groupName,
      }),
      confirmButtonText: tr("Assign Group"),
      icon: "question",
    });
    if (!ok) return;
    updateB2BStatusMutation.mutate({
      id: acc.id,
      b2b_status: acc.b2b_status || "approved",
      customer_group_id: groupId,
    });
  };

  const handleToggleBan = async (acc: B2BAccountRow) => {
    const ok = await confirmAction({
      title: acc.banned ? tr("Unblock B2B account?") : tr("Block B2B account?"),
      text: acc.company_name || acc.name,
      confirmButtonText: acc.banned ? tr("Unblock") : tr("Block Account"),
      icon: "warning",
      danger: !acc.banned,
    });
    if (!ok) return;
    toggleBanMutation.mutate(acc.id);
  };

  const handleDeleteAccount = async (acc: B2BAccountRow) => {
    const ok = await confirmAction({
      title: tr("Delete B2B account?"),
      text: tr("This permanently removes {company} ({email}).", {
        company: acc.company_name || acc.name,
        email: acc.email,
      }),
      confirmButtonText: tr("Delete Permanently"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    deleteAccountMutation.mutate(acc.id);
  };

  const handleSaveAccount = async () => {
    const ok = await confirmAction({
      title: editingAccount ? tr("Save changes to B2B account?") : tr("Create new B2B account?"),
      text: accountForm.company_name || accountForm.name,
      confirmButtonText: editingAccount ? tr("Save Changes") : tr("Create Account"),
      icon: "question",
    });
    if (!ok) return;
    saveAccountMutation.mutate();
  };

  const handleCreateRfq = async () => {
    const ok = await confirmAction({
      title: tr("Create wholesale RFQ?"),
      text: `${rfqForm.company_name} — ${rfqForm.contact_name}`,
      confirmButtonText: tr("Create RFQ"),
      icon: "question",
    });
    if (!ok) return;
    createRfqMutation.mutate();
  };

  const handleUpdateRfq = async () => {
    if (!activeRfq) return;
    const ok = await confirmAction({
      title: tr("Save & send quotation for {code}?", { code: activeRfq.reference_code }),
      text: quoteTotal
        ? `${tr("Status")}: ${quoteStatus.toUpperCase()} · ${baseCurrencyCode()} ${quoteTotal}`
        : `${tr("Status")}: ${quoteStatus.toUpperCase()}`,
      confirmButtonText: tr("Save & Send Quote"),
      icon: "question",
    });
    if (!ok) return;
    updateRfqMutation.mutate();
  };

  const handleDeleteRfq = async (rfq: RfqRow) => {
    const ok = await confirmAction({
      title: tr("Delete RFQ {reference_code}?", { reference_code: rfq.reference_code }),
      text: rfq.company_name,
      confirmButtonText: tr("Delete RFQ"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    deleteRfqMutation.mutate(rfq.id);
  };

  const openAddAccount = () => {
    setEditingAccount(null);
    setAccountForm(EMPTY_ACCOUNT_FORM);
    setShowAccPwd(false);
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: B2BAccountRow) => {
    setEditingAccount(acc);
    setShowAccPwd(false);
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
    setAccountModalOpen(true);
  };

  const openRfqModal = (rfq: RfqRow) => {
    setActiveRfq(rfq);
    setQuoteStatus(rfq.status === "pending" ? "quoted" : rfq.status);
    setQuoteTotal(
      rfq.quoted_total !== null && rfq.quoted_total !== undefined ? String(rfq.quoted_total) : ""
    );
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
        subtitle={tr(
          "Verify business registration numbers, assign tiered wholesale pricing groups, and issue custom bulk quotations."
        )}
        badge={tr("{openRfqs} action needed", { openRfqs: pendingAccounts + openRfqs })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== "rfqs" && (
              <button
                type="button"
                onClick={openAddAccount}
                className={outlineBtnCls}
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add B2B Account")}
              </button>
            )}
            {activeTab !== "accounts" && (
              <button
                type="button"
                onClick={() => {
                  setRfqForm(EMPTY_RFQ_FORM);
                  setRfqCreateOpen(true);
                }}
                className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black cursor-pointer active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("New RFQ")}
              </button>
            )}
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Approved B2B Accounts"), value: approvedAccounts, tone: "success" },
          {
            label: tr("Pending Verification"),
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
          <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-black text-[var(--admin-ink)]">
                <Building2 className="h-4 w-4 text-[var(--admin-accent-ink)]" />
                {tr("B2B Wholesale Applications")} ({filteredAccounts.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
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
                          ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                          : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={handlePrintAccounts} className={outlineBtnCls}>
                  <Printer className="h-3.5 w-3.5" /> {tr("Print")}
                </button>
                <button type="button" onClick={handleExportAccountsCsv} className={outlineBtnCls}>
                  <Download className="h-3.5 w-3.5" /> {tr("CSV")}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  type="text"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  placeholder={tr("Search company, contact name, email, phone, city, registration #, or tax ID...")}
                  className={`${fieldCls} ps-9`}
                />
              </div>
              {customerGroups.length > 0 && (
                <select
                  value={accountGroupFilter}
                  onChange={(e) => setAccountGroupFilter(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:outline-none"
                >
                  <option value="">{tr("All Pricing Groups")}</option>
                  <option value="unassigned">{tr("Default / Unassigned")}</option>
                  {customerGroups.map((g) => (
                    <option key={g.id} value={String(g.id)}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={accountSort}
                onChange={(e) => setAccountSort(e.target.value as "default" | "orders_desc" | "name_asc")}
                className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:outline-none"
              >
                <option value="default">{tr("Sort: Default")}</option>
                <option value="orders_desc">{tr("Orders: Most First")}</option>
                <option value="name_asc">{tr("Company: A → Z")}</option>
              </select>
              {hasAccountFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setAccountSearch("");
                    setAccountStatusFilter("");
                    setAccountGroupFilter("");
                    setAccountSort("default");
                  }}
                  className={outlineBtnCls}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
                </button>
              )}
            </div>
          </div>

          {filteredAccounts.length === 0 ? (
            <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] py-12 text-center">
              <Building2 className="mx-auto h-9 w-9 text-[var(--admin-muted)] opacity-50" />
              <h3 className="mt-2.5 text-sm font-black text-[var(--admin-ink)]">
                {tr("No B2B accounts found")}
              </h3>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">
                {tr("Add a corporate buyer or adjust your status filter.")}
              </p>
              <button
                type="button"
                onClick={openAddAccount}
                className="admin-accent-btn mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add B2B Account")}
              </button>
            </div>
          ) : (
            <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                    <tr>
                      <th className="px-4 py-3.5 text-start">{tr("Company & Contact")}</th>
                      <th className="px-4 py-3.5 text-start">{tr("Trade Reg & Tax ID")}</th>
                      <th className="px-4 py-3.5 text-start">{tr("Pricing Group")}</th>
                      <th className="px-4 py-3.5 text-start">{tr("Status")}</th>
                      <th className="px-4 py-3.5 text-end">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--admin-line)]">
                    {filteredAccounts.map((acc) => (
                      <tr
                        key={acc.id}
                        className={`transition hover:bg-[var(--admin-accent-soft)]/30 ${
                          acc.banned ? "bg-rose-500/5" : ""
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-black text-[var(--admin-ink)]">
                            {acc.company_name || tr("Unnamed Company")}
                          </div>
                          <div className="mt-0.5 text-[11px] font-semibold text-[var(--admin-muted)]">
                            {acc.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[var(--admin-muted)]">
                            <span>{acc.email}</span>
                            {acc.phone && <span className="tabular-nums">• {acc.phone}</span>}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 font-mono text-[11px] text-[var(--admin-ink)]">
                          <div>{tr("REG:")} {acc.commercial_registration_no || "—"}</div>
                          <div className="text-[10px] text-[var(--admin-muted)]">
                            {tr("TAX:")} {acc.vat_number || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          {customerGroups.length > 0 ? (
                            <select
                              value={acc.customer_group_id || ""}
                              onChange={(e) =>
                                handleGroupChange(acc, e.target.value ? Number(e.target.value) : null)
                              }
                              className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 text-[11px] font-bold text-[var(--admin-ink)] focus:outline-none"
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
                            <span className="text-[var(--admin-muted)]">
                              {acc.customer_group || tr("Standard")}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                B2B_STATUS_STYLE[acc.b2b_status] ||
                                "border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-muted)]"
                              }`}
                            >
                              {acc.b2b_status}
                            </span>
                            {acc.banned && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-black text-rose-600">
                                <Ban className="h-2.5 w-2.5" /> {tr("Blocked")}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-end">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingAccount(acc)}
                              title={tr("View B2B Details")}
                              className={outlineBtnCls}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {tr("Details")}
                            </button>
                            {acc.b2b_status !== "approved" && (
                              <button
                                type="button"
                                disabled={updateB2BStatusMutation.isPending}
                                onClick={() => handleStatusChange(acc, "approved")}
                                className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer active:scale-[0.98]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {tr("Approve")}
                              </button>
                            )}
                            {acc.b2b_status !== "rejected" && (
                              <button
                                type="button"
                                disabled={updateB2BStatusMutation.isPending}
                                onClick={() => handleStatusChange(acc, "rejected")}
                                className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2.5 text-[11px] font-bold text-[var(--admin-danger)] cursor-pointer active:scale-[0.98]"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                {tr("Reject")}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditAccount(acc)}
                              title={tr("Edit")}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer"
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
          <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-black text-[var(--admin-ink)]">
                <FileSpreadsheet className="h-4 w-4 text-[var(--admin-accent-ink)]" />
                {tr("Requests for Quotation")} ({filteredRfqs.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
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
                          ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                          : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={handlePrintRfqs} className={outlineBtnCls}>
                  <Printer className="h-3.5 w-3.5" /> {tr("Print")}
                </button>
                <button type="button" onClick={handleExportRfqsCsv} className={outlineBtnCls}>
                  <Download className="h-3.5 w-3.5" /> {tr("CSV")}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  type="text"
                  value={rfqSearch}
                  onChange={(e) => setRfqSearch(e.target.value)}
                  placeholder={tr("Search RFQ code, company, contact name, phone, email, or city...")}
                  className={`${fieldCls} ps-9`}
                />
              </div>
              <select
                value={rfqQuotedFilter}
                onChange={(e) => setRfqQuotedFilter(e.target.value as "" | "quoted" | "unquoted")}
                className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:outline-none"
              >
                <option value="">{tr("All Quote States")}</option>
                <option value="quoted">{tr("Has Price Quote")}</option>
                <option value="unquoted">{tr("Awaiting Price")}</option>
              </select>
              <div className="flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1">
                <Calendar className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
                <input
                  type="date"
                  value={rfqDateFrom}
                  onChange={(e) => setRfqDateFrom(e.target.value)}
                  aria-label={tr("RFQ From Date")}
                  className="bg-transparent text-xs text-[var(--admin-ink)] outline-none"
                />
                <span className="text-[var(--admin-muted)]">–</span>
                <input
                  type="date"
                  value={rfqDateTo}
                  onChange={(e) => setRfqDateTo(e.target.value)}
                  aria-label={tr("RFQ To Date")}
                  className="bg-transparent text-xs text-[var(--admin-ink)] outline-none"
                />
              </div>
              <select
                value={rfqSort}
                onChange={(e) => setRfqSort(e.target.value as "default" | "quote_desc" | "items_desc")}
                className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:outline-none"
              >
                <option value="default">{tr("Sort: Latest")}</option>
                <option value="quote_desc">{tr("Highest Quote")}</option>
                <option value="items_desc">{tr("Most Line Items")}</option>
              </select>
              {hasRfqFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setRfqSearch("");
                    setRfqStatusFilter("");
                    setRfqQuotedFilter("");
                    setRfqDateFrom("");
                    setRfqDateTo("");
                    setRfqSort("default");
                  }}
                  className={outlineBtnCls}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
                </button>
              )}
            </div>
          </div>

          {filteredRfqs.length === 0 ? (
            <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] py-12 text-center">
              <FileSpreadsheet className="mx-auto h-9 w-9 text-[var(--admin-muted)] opacity-50" />
              <h3 className="mt-2.5 text-sm font-black text-[var(--admin-ink)]">
                {tr("No RFQs found")}
              </h3>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">
                {tr("Create a wholesale quote request or adjust your status filter.")}
              </p>
              <button
                type="button"
                onClick={() => {
                  setRfqForm(EMPTY_RFQ_FORM);
                  setRfqCreateOpen(true);
                }}
                className="admin-accent-btn mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("New RFQ")}
              </button>
            </div>
          ) : (
            <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                    <tr>
                      <th className="px-4 py-3.5 text-start">{tr("RFQ Code")}</th>
                      <th className="px-4 py-3.5 text-start">{tr("Company & Contact")}</th>
                      <th className="px-4 py-3.5 text-start">{tr("Requested Products")}</th>
                      <th className="px-4 py-3.5 text-start">{tr("Quoted Total")}</th>
                      <th className="px-4 py-3.5 text-start">{tr("Status")}</th>
                      <th className="px-4 py-3.5 text-end">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--admin-line)]">
                    {filteredRfqs.map((rfq) => (
                      <tr key={rfq.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-mono font-black text-[var(--admin-ink)]">
                            {rfq.reference_code}
                          </div>
                          <div className="mt-0.5 text-[10px] text-[var(--admin-muted)]">
                            {rfq.created_at || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-black text-[var(--admin-ink)]">{rfq.company_name}</div>
                          <div className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                            {rfq.contact_name}
                            {rfq.city ? ` • ${rfq.city}` : ""}
                          </div>
                          <div className="mt-0.5 text-[10px] tabular-nums text-[var(--admin-muted)]">
                            {rfq.phone || rfq.email || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-0.5 text-[10px] font-black text-[var(--admin-ink)]">
                            {rfq.items_count}{" "}
                            {rfq.items_count === 1 ? tr("line item") : tr("line items")}
                          </span>
                          {rfq.items[0] && (
                            <div className="mt-1 max-w-[220px] truncate text-[11px] text-[var(--admin-muted)]">
                              {rfq.items[0].part_name} (×{rfq.items[0].quantity})
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap font-black tabular-nums text-[var(--admin-ink)]">
                          {rfq.quoted_total_formatted || (
                            <span className="font-normal text-[var(--admin-muted)]">
                              {tr("Not quoted")}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                              RFQ_STATUS_STYLE[rfq.status] ||
                              "border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-muted)]"
                            }`}
                          >
                            {rfq.status}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap text-end">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openRfqModal(rfq)}
                              className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-xl px-3 text-[11px] font-black cursor-pointer active:scale-[0.98]"
                            >
                              <Send className="h-3 w-3" />
                              {tr("View & Quote")}
                            </button>
                            <button
                              type="button"
                              title={tr("Print Quote Sheet")}
                              onClick={() => handlePrintSingleRfq(rfq)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer active:scale-[0.98]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={tr("Delete RFQ")}
                              onClick={() => handleDeleteRfq(rfq)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] text-[var(--admin-danger)] cursor-pointer active:scale-[0.98]"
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

      {/* ================= ADD / EDIT B2B ACCOUNT MODAL ================= */}
      <AdminWorkspaceModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title={editingAccount ? tr("Edit B2B Account") : tr("Add New B2B Account")}
        subtitle={tr("Corporate wholesale buyer credentials, tax info, and approval tier")}
        maxWidth="max-w-2xl"
        footer={
          <>
            <button type="button" onClick={() => setAccountModalOpen(false)} className={outlineBtnCls}>
              {tr("Cancel")}
            </button>
            <button
              type="button"
              disabled={saveAccountMutation.isPending}
              onClick={handleSaveAccount}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              {saveAccountMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingAccount ? tr("Save Changes") : tr("Create B2B Account")}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Company Name")} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={accountForm.company_name}
              onChange={(e) => setAccountForm((f) => ({ ...f, company_name: e.target.value }))}
              placeholder={tr("e.g. Apex Retail & Distribution Ltd.")}
              className={fieldCls}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {tr("Contact Name")} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={accountForm.name}
                onChange={(e) => setAccountForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={tr("e.g. Tariq Rahman")}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">{tr("Phone")}</label>
              <input
                type="text"
                dir="ltr"
                value={accountForm.phone}
                onChange={(e) => setAccountForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+880 17XX-XXXXXX"
                className={fieldCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {tr("Email")} <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                value={accountForm.email}
                onChange={(e) => setAccountForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="procurement@company.com"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {editingAccount ? tr("New Password (optional)") : tr("Password *")}
              </label>
              <div className="relative">
                <input
                  type={showAccPwd ? "text" : "password"}
                  value={accountForm.password}
                  onChange={(e) => setAccountForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder={tr("Min 6 characters")}
                  className={`${fieldCls} pe-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowAccPwd((v) => !v)}
                  aria-label={showAccPwd ? tr("Hide password") : tr("Show password")}
                  className="absolute end-2.5 top-1/2 z-20 -translate-y-1/2 rounded-lg p-1 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
                >
                  {showAccPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {tr("Trade / Commercial Reg #")}
              </label>
              <input
                type="text"
                value={accountForm.commercial_registration_no}
                onChange={(e) =>
                  setAccountForm((f) => ({ ...f, commercial_registration_no: e.target.value }))
                }
                placeholder="TRAD-101045"
                className={`${fieldCls} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {tr("VAT / Tax ID")}
              </label>
              <input
                type="text"
                value={accountForm.vat_number}
                onChange={(e) => setAccountForm((f) => ({ ...f, vat_number: e.target.value }))}
                placeholder="BIN-000123456"
                className={`${fieldCls} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">{tr("B2B Status")}</label>
              <select
                value={accountForm.b2b_status}
                onChange={(e) =>
                  setAccountForm((f) => ({
                    ...f,
                    b2b_status: e.target.value as "pending" | "approved" | "rejected",
                  }))
                }
                className={fieldCls}
              >
                <option value="pending">{tr("Pending Review")}</option>
                <option value="approved">{tr("Approved")}</option>
                <option value="rejected">{tr("Rejected")}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">{tr("City")}</label>
              <input
                type="text"
                value={accountForm.city}
                onChange={(e) => setAccountForm((f) => ({ ...f, city: e.target.value }))}
                placeholder={tr("Dhaka / Chattogram / Sylhet")}
                className={fieldCls}
              />
            </div>
          </div>
        </div>
      </AdminWorkspaceModal>

      {/* ================= B2B ACCOUNT DETAILS MODAL ================= */}
      <AdminWorkspaceModal
        open={Boolean(viewingAccount)}
        onClose={() => setViewingAccount(null)}
        title={viewingAccount?.company_name || tr("B2B Account Details")}
        subtitle={viewingAccount ? `${viewingAccount.name} · ${viewingAccount.email}` : ""}
        maxWidth="max-w-xl"
        footer={
          viewingAccount ? (
            <>
              <Link
                href={`/admin/customers/${viewingAccount.id}`}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
              >
                {tr("Open Full Customer Profile")} <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => handlePrintB2BProfile(viewingAccount)}
                className={outlineBtnCls}
              >
                <Printer className="h-3.5 w-3.5" /> {tr("Print Profile")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingAccount;
                  setViewingAccount(null);
                  openEditAccount(target);
                }}
                className={outlineBtnCls}
              >
                <Edit3 className="h-3.5 w-3.5" /> {tr("Edit")}
              </button>
              <button
                type="button"
                onClick={() => handleToggleBan(viewingAccount)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-bold cursor-pointer ${
                  viewingAccount.banned
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-amber-500 text-white hover:bg-amber-600"
                }`}
              >
                {viewingAccount.banned ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" /> {tr("Unblock")}
                  </>
                ) : (
                  <>
                    <Ban className="h-3.5 w-3.5" /> {tr("Block")}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAccount(viewingAccount)}
                className="inline-flex h-8 items-center justify-center rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-3 text-[var(--admin-danger)] cursor-pointer"
                title={tr("Delete Account")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          ) : null
        }
      >
        {viewingAccount && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-black text-[var(--admin-ink)]">
                  {viewingAccount.company_name || viewingAccount.name}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                    B2B_STATUS_STYLE[viewingAccount.b2b_status] || ""
                  }`}
                >
                  {viewingAccount.b2b_status}
                </span>
              </div>
              <div className="text-[var(--admin-muted)]">{viewingAccount.name}</div>
              <div className="flex items-center gap-1.5 text-[var(--admin-muted)]">
                <Mail className="h-3.5 w-3.5" /> {viewingAccount.email}
              </div>
              {viewingAccount.phone && (
                <div className="flex items-center gap-1.5 text-[var(--admin-muted)]">
                  <Phone className="h-3.5 w-3.5" /> {viewingAccount.phone}
                </div>
              )}
              {viewingAccount.city && (
                <div className="flex items-center gap-1.5 text-[var(--admin-muted)]">
                  <MapPin className="h-3.5 w-3.5" /> {viewingAccount.city}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3">
                <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                  {tr("Trade Reg #")}
                </div>
                <div className="mt-1 font-mono font-black text-[var(--admin-ink)]">
                  {viewingAccount.commercial_registration_no || "—"}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3">
                <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                  {tr("Tax / VAT ID")}
                </div>
                <div className="mt-1 font-mono font-black text-[var(--admin-ink)]">
                  {viewingAccount.vat_number || "—"}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3">
                <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                  {tr("Orders")}
                </div>
                <div className="mt-1 text-base font-black text-[var(--admin-ink)]">
                  {viewingAccount.orders_count}
                </div>
              </div>
            </div>
          </div>
        )}
      </AdminWorkspaceModal>

      {/* ================= NEW RFQ MODAL ================= */}
      <AdminWorkspaceModal
        open={rfqCreateOpen}
        onClose={() => setRfqCreateOpen(false)}
        title={tr("Create New Wholesale RFQ")}
        subtitle={tr("Log a bulk quotation request and requested catalog items")}
        maxWidth="max-w-2xl"
        footer={
          <>
            <button type="button" onClick={() => setRfqCreateOpen(false)} className={outlineBtnCls}>
              {tr("Cancel")}
            </button>
            <button
              type="button"
              disabled={createRfqMutation.isPending}
              onClick={handleCreateRfq}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              {createRfqMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {tr("Create RFQ")}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {tr("Company Name")} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={rfqForm.company_name}
                onChange={(e) => setRfqForm((f) => ({ ...f, company_name: e.target.value }))}
                placeholder={tr("e.g. Metro Commerce Traders")}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {tr("Contact Name")} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={rfqForm.contact_name}
                onChange={(e) => setRfqForm((f) => ({ ...f, contact_name: e.target.value }))}
                placeholder={tr("e.g. Nadia Karim")}
                className={fieldCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                {tr("Phone")} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                dir="ltr"
                value={rfqForm.phone}
                onChange={(e) => setRfqForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+880 17XX-XXXXXX"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">{tr("Email")}</label>
              <input
                type="email"
                value={rfqForm.email}
                onChange={(e) => setRfqForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="buyer@company.com"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-[var(--admin-ink)]">{tr("City")}</label>
              <input
                type="text"
                value={rfqForm.city}
                onChange={(e) => setRfqForm((f) => ({ ...f, city: e.target.value }))}
                placeholder={tr("Dhaka")}
                className={fieldCls}
              />
            </div>
          </div>

          {/* Requested Products Builder */}
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-[var(--admin-ink)]">{tr("Requested Products")}</span>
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
                className="admin-accent-btn inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-black cursor-pointer"
              >
                <Plus className="h-3 w-3" /> {tr("Add Item")}
              </button>
            </div>

            {rfqForm.items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  placeholder={tr("Product Name *")}
                  value={it.part_name}
                  onChange={(e) =>
                    setRfqForm((f) => ({
                      ...f,
                      items: f.items.map((r, i) =>
                        i === idx ? { ...r, part_name: e.target.value } : r
                      ),
                    }))
                  }
                  className="col-span-5 h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 text-[var(--admin-ink)] focus:outline-none"
                />
                <input
                  type="text"
                  placeholder={tr("SKU / Model")}
                  value={it.oem_number}
                  onChange={(e) =>
                    setRfqForm((f) => ({
                      ...f,
                      items: f.items.map((r, i) =>
                        i === idx ? { ...r, oem_number: e.target.value } : r
                      ),
                    }))
                  }
                  className="col-span-3 h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 font-mono text-[var(--admin-ink)] focus:outline-none"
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
                  className="col-span-2 h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 tabular-nums text-[var(--admin-ink)] focus:outline-none"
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
                  className="col-span-2 h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 tabular-nums text-[var(--admin-ink)] focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">{tr("Buyer Notes")}</label>
            <textarea
              rows={3}
              value={rfqForm.notes}
              onChange={(e) => setRfqForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder={tr("Delivery timeline, packaging instructions, custom branding notes...")}
              className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] p-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-accent-border)] focus:outline-none"
            />
          </div>
        </div>
      </AdminWorkspaceModal>

      {/* ================= RFQ DETAIL & QUOTE MODAL ================= */}
      <AdminWorkspaceModal
        open={Boolean(activeRfq)}
        onClose={() => setActiveRfq(null)}
        title={activeRfq ? `${activeRfq.reference_code} — ${activeRfq.company_name}` : tr("RFQ Details")}
        subtitle={activeRfq ? `${activeRfq.contact_name} · ${activeRfq.status.toUpperCase()}` : ""}
        maxWidth="max-w-2xl"
        footer={
          activeRfq ? (
            <>
              <button type="button" onClick={() => setActiveRfq(null)} className={outlineBtnCls}>
                {tr("Close")}
              </button>
              <button
                type="button"
                onClick={() => handlePrintSingleRfq(activeRfq)}
                className={outlineBtnCls}
              >
                <Printer className="h-3.5 w-3.5" /> {tr("Print Quote")}
              </button>
              <button
                type="button"
                disabled={updateRfqMutation.isPending}
                onClick={handleUpdateRfq}
                className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {updateRfqMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {tr("Save & Send Quote")}
              </button>
            </>
          ) : null
        }
      >
        {activeRfq && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-4">
              <div>
                <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Phone")}</div>
                <div className="mt-0.5 font-bold tabular-nums text-[var(--admin-ink)]">
                  {activeRfq.phone || "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Email")}</div>
                <div className="mt-0.5 font-bold text-[var(--admin-ink)]">
                  {activeRfq.email || "—"}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("City")}</div>
                <div className="mt-0.5 font-bold text-[var(--admin-ink)]">{activeRfq.city || "—"}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                  {tr("Submitted")}
                </div>
                <div className="mt-0.5 font-bold text-[var(--admin-ink)]">
                  {activeRfq.created_at || "—"}
                </div>
              </div>
            </div>

            {activeRfq.notes && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-[var(--admin-ink)]">
                <div className="text-[10px] font-black uppercase text-amber-600">{tr("Buyer Notes")}</div>
                <p className="mt-1 leading-relaxed">{activeRfq.notes}</p>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="font-black text-[var(--admin-ink)]">
                {tr("Requested Products")} ({activeRfq.items.length})
              </h3>
              {activeRfq.items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--admin-line)] p-4 text-center text-[var(--admin-muted)]">
                  {tr("No individual line items attached.")}
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[var(--admin-line)]">
                  <table className="w-full text-start text-xs">
                    <thead className="bg-[var(--admin-bg)] text-[10px] font-black uppercase text-[var(--admin-muted)]">
                      <tr>
                        <th className="px-3 py-2 text-start">{tr("Product Name")}</th>
                        <th className="px-3 py-2 text-start">{tr("SKU / Model")}</th>
                        <th className="px-3 py-2 text-center">{tr("Qty")}</th>
                        <th className="px-3 py-2 text-end">{tr("Target")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--admin-line)]">
                      {activeRfq.items.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="px-3 py-2 font-bold text-[var(--admin-ink)]">
                            {it.part_name}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[var(--admin-muted)]">
                            {it.oem_number || it.sku || "—"}
                          </td>
                          <td className="px-3 py-2 text-center font-black tabular-nums text-[var(--admin-ink)]">
                            {it.quantity}
                          </td>
                          <td className="px-3 py-2 text-end font-bold tabular-nums text-[var(--admin-ink)]">
                            {it.target_price
                              ? `${baseCurrencyCode()} ${Number(it.target_price).toFixed(2)}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-4 space-y-3">
              <div className="font-black text-[var(--admin-ink)]">
                {tr("Issue Wholesale Quotation")}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                    {tr("RFQ Status")}
                  </label>
                  <select
                    value={quoteStatus}
                    onChange={(e) => setQuoteStatus(e.target.value)}
                    className={fieldCls}
                  >
                    <option value="pending">{tr("Pending")}</option>
                    <option value="reviewed">{tr("Reviewed")}</option>
                    <option value="quoted">{tr("Quoted")}</option>
                    <option value="approved">{tr("Approved")}</option>
                    <option value="rejected">{tr("Rejected")}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                    {tr("Quoted Total ({currency})", { currency: baseCurrencyCode() })}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={quoteTotal}
                    onChange={(e) => setQuoteTotal(e.target.value)}
                    placeholder="e.g. 4250.00"
                    className={`${fieldCls} font-black tabular-nums`}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-bold text-[var(--admin-ink)]">
                  {tr("Admin Response / Delivery Terms")}
                </label>
                <textarea
                  rows={3}
                  value={quoteResponse}
                  onChange={(e) => setQuoteResponse(e.target.value)}
                  placeholder={tr("Lead time, warranty terms, payment options, validity period...")}
                  className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] p-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-accent-border)] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </AdminWorkspaceModal>
    </div>
  );
}
