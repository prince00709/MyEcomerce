"use client";

import React, { useEffect, useMemo, useState } from "react";
import { baseCurrencySymbol, baseCurrencyCode } from "@/lib/currency";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Ban,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  Edit3,
  Eye,
  FileCheck2,
  History,
  Layers,
  Loader2,
  LogIn,
  MoreVertical,
  Percent,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  UploadCloud,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  AdminPageHeader,
  AdminQueryError,
  StatStrip,
  ViewModeSwitcher,
  type AdminViewMode,
} from "@/components/admin/AdminViewPrimitives";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

type SellerTab =
  | "all"
  | "applied"
  | "rating-followers"
  | "payouts"
  | "payout-requests"
  | "commission"
  | "seller-commission"
  | "seller-type-commission"
  | "category-commission"
  | "verification-form";

interface AdminSellerRow {
  id: number;
  user_id: number;
  name: string;
  seller_type?: string;
  slug?: string;
  owner_name?: string;
  email?: string;
  phone?: string;
  address?: string | null;
  logo?: string | null;
  registration_approval: boolean;
  verification_status: boolean;
  verification_info?: Array<{ type?: string; label?: string; value?: unknown }> | null;
  rating: number;
  num_of_reviews: number;
  num_of_sale: number;
  followers_count: number;
  custom_followers: number;
  total_followers: number;
  commission_percentage?: number | null;
  admin_to_pay: number;
  admin_to_pay_formatted: string;
  products_count: number;
  banned: boolean;
  is_suspicious?: boolean;
  email_verified?: boolean;
  bank_name?: string | null;
  bank_acc_name?: string | null;
  bank_acc_no?: string | null;
  created_at_formatted?: string;
}

interface PayoutRow {
  id: number;
  seller_id: number;
  seller_name: string;
  shop_name: string;
  amount: number;
  amount_formatted: string;
  payment_method: string;
  txn_code?: string | null;
  payment_details?: string | null;
  created_at_formatted: string;
}

interface WithdrawRequestRow {
  id: number;
  seller_name: string;
  amount: number;
  amount_formatted: string;
  message?: string | null;
  status: number;
  created_at?: string;
}

interface CategoryCommissionRow {
  id: number;
  name: string;
  level: number;
  commision_rate: number;
}

interface VerificationField {
  type: "text" | "textarea" | "select" | "multi_select" | "radio" | "file";
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

const SELLER_TYPE_OPTIONS: Array<{ value: string; label: string; cls: string }> = [
  { value: "oem_distributor", get label() { return tr("OEM Distributor"); }, cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { value: "wholesaler", get label() { return tr("Wholesaler"); }, cls: "bg-violet-50 text-violet-700 border-violet-200" },
  { value: "retail_shop", get label() { return tr("Retail Shop"); }, cls: "bg-slate-100 text-slate-700 border-slate-200" },
  { value: "aftermarket", get label() { return tr("Aftermarket"); }, cls: "bg-sky-50 text-sky-700 border-sky-200" },
  { value: "workshop_supplier", get label() { return tr("Workshop / Fleet"); }, cls: "bg-amber-50 text-amber-800 border-amber-200" },
];

function getSellerTypeMeta(type?: string) {
  return (
    SELLER_TYPE_OPTIONS.find((t) => t.value === type) || {
      value: type || "retail_shop",
      label: tr("Retail Shop"),
      cls: "bg-slate-100 text-slate-700 border-slate-200",
    }
  );
}

const ECOMERCENEXT_KYC_PRESET: VerificationField[] = [
  {
    type: "text",
    get label() { return tr("Legal Company / Store Name"); },
    get placeholder() { return tr("e.g., Al-Riyadh Genuine Auto Parts Est."); },
    required: true,
  },
  {
    type: "text",
    get label() { return tr("Commercial Registration (CR) Number"); },
    get placeholder() { return tr("10-digit Saudi CR Number"); },
    required: true,
  },
  {
    type: "text",
    get label() { return tr("VAT Registration Number (ZATCA)"); },
    get placeholder() { return tr("15-digit VAT Number (if VAT registered)"); },
    required: false,
  },
  {
    type: "select",
    get label() { return tr("Seller Business Type"); },
    required: true,
    options: ["OEM Distributor", "Wholesaler", "Retail Shop", "Aftermarket Specialist", "Workshop / Fleet Supplier"],
  },
  {
    type: "file",
    get label() { return tr("Commercial Registration (CR) Certificate"); },
    get placeholder() { return tr("Upload PDF or clear image of valid CR"); },
    required: true,
  },
  {
    type: "file",
    get label() { return tr("Bank IBAN Certificate"); },
    get placeholder() { return tr("Official bank IBAN letter for payouts"); },
    required: true,
  },
  {
    type: "textarea",
    get label() { return tr("Warehouse / Branch Address & Notes"); },
    get placeholder() { return tr("City, district, and primary spare parts brands stocked"); },
    required: false,
  },
];

const TABS: Array<{ id: SellerTab; label: string; icon: React.ReactNode }> = [
  { id: "all", get label() { return tr("All Seller"); }, icon: <Store className="h-3.5 w-3.5" /> },
  { id: "applied", get label() { return tr("Applied Seller"); }, icon: <FileCheck2 className="h-3.5 w-3.5" /> },
  { id: "rating-followers", get label() { return tr("Rating & Followers"); }, icon: <Star className="h-3.5 w-3.5" /> },
  { id: "payouts", get label() { return tr("Payouts"); }, icon: <Wallet className="h-3.5 w-3.5" /> },
  { id: "payout-requests", get label() { return tr("Payout Requests"); }, icon: <DollarSign className="h-3.5 w-3.5" /> },
  { id: "commission", get label() { return tr("Seller Commission"); }, icon: <Percent className="h-3.5 w-3.5" /> },
  { id: "seller-commission", get label() { return tr("Seller Based"); }, icon: <Users className="h-3.5 w-3.5" /> },
  { id: "seller-type-commission", get label() { return tr("Seller Type Based"); }, icon: <Store className="h-3.5 w-3.5" /> },
  { id: "category-commission", get label() { return tr("Category Based"); }, icon: <Layers className="h-3.5 w-3.5" /> },
  { id: "verification-form", get label() { return tr("Verification Form"); }, icon: <ClipboardList className="h-3.5 w-3.5" /> },
];

const AVATAR_PALETTES = [
  "bg-indigo-600 text-white",
  "bg-emerald-600 text-white",
  "bg-violet-600 text-white",
  "bg-amber-600 text-white",
  "bg-sky-600 text-white",
  "bg-rose-600 text-white",
  "bg-slate-900 text-white",
];

function getInitials(name?: string | null) {
  const clean = (name || "S").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function SellerAvatar({
  src,
  name,
  size = "md",
}: {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src && !failed && !src.includes("placeholder.jpg"));
  const palette = AVATAR_PALETTES[(name.charCodeAt(0) + name.length) % AVATAR_PALETTES.length];
  const sizeCls =
    size === "lg"
      ? "h-12 w-12 rounded-2xl text-sm"
      : size === "sm"
      ? "h-7 w-7 rounded-lg text-[10px]"
      : "h-9 w-9 rounded-xl text-xs";

  if (showImage) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white ${sizeCls}`}
      >
        <img
          src={src!}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center font-extrabold tracking-tight shadow-2xs ${palette} ${sizeCls}`}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}

export default function AdminSellersPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = (searchParams.get("tab") || "all") as SellerTab;
  const activeTab: SellerTab = TABS.some((t) => t.id === rawTab) ? rawTab : "all";

  const [viewMode, setViewMode] = useState<AdminViewMode>("list");
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sellerTypeFilter, setSellerTypeFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openMenu, setOpenMenu] = useState<{ seller: AdminSellerRow; top: number; left: number } | null>(null);
  const [catSearch, setCatSearch] = useState("");

  // Add/Edit Seller drawer
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [editingSeller, setEditingSeller] = useState<AdminSellerRow | null>(null);
  const [sellerForm, setSellerForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    shop_name: "",
    seller_type: "retail_shop",
    address: "",
    commission_percentage: "",
  });

  // Pay Seller modal
  const [payingSeller, setPayingSeller] = useState<AdminSellerRow | null>(null);
  const [payForm, setPayForm] = useState({
    amount: "",
    payment_method: "bank_transfer",
    txn_code: "",
    payment_details: "",
  });

  // Verification info modal
  const [inspectVerification, setInspectVerification] = useState<AdminSellerRow | null>(null);

  // Inline editors
  const [ratingEdits, setRatingEdits] = useState<Record<number, { rating: string; custom_followers: string }>>({});
  const [sellerCommEdits, setSellerCommEdits] = useState<Record<number, string>>({});
  const [catCommEdits, setCatCommEdits] = useState<Record<number, string>>({});

  // Global commission form
  const [commForm, setCommForm] = useState({
    vendor_commission_activation: true,
    seller_commission_type: "fixed_rate" as "fixed_rate" | "seller_based" | "seller_type_based" | "category_based",
    vendor_commission: "20",
    seller_min_withdraw_amount: "0",
  });
  const [typeRatesDraft, setTypeRatesDraft] = useState<Record<string, string>>({});
  const [syncTypeRatesToShops, setSyncTypeRatesToShops] = useState(true);

  // Verification form builder
  const [formFields, setFormFields] = useState<VerificationField[]>([]);

  const setTab = (tab: SellerTab) => {
    router.push(tab === "all" ? "/admin/sellers" : `/admin/sellers?tab=${tab}`, { scroll: false });
  };

  // Queries
  const { data: sellers = [], isLoading, isError, error, refetch } = useQuery<AdminSellerRow[]>({
    queryKey: [
      "admin-sellers",
      activeTab === "applied" ? "applied" : "all",
      search,
      verifiedFilter,
      statusFilter,
      sellerTypeFilter,
    ],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<AdminSellerRow[]>>("/admin/sellers", {
        params: {
          tab: activeTab === "applied" ? "applied" : "all",
          search: search || undefined,
          verified: verifiedFilter || undefined,
          status_filter: statusFilter || undefined,
          seller_type: sellerTypeFilter || undefined,
        },
      });
      return res.data.data || [];
    },
  });

  const { data: payouts = [] } = useQuery<PayoutRow[]>({
    queryKey: ["admin-seller-payouts", search],
    enabled: activeTab === "payouts",
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<PayoutRow[]>>("/admin/sellers/payouts", {
        params: { search: search || undefined },
      });
      return res.data.data || [];
    },
  });

  const { data: withdrawRequests = [] } = useQuery<WithdrawRequestRow[]>({
    queryKey: ["admin-payout-requests"],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<WithdrawRequestRow[]>>("/admin/payout-requests");
      return res.data.data || [];
    },
  });

  const { data: commissionSettings } = useQuery({
    queryKey: ["admin-seller-commission-settings"],
    enabled:
      activeTab === "commission" ||
      activeTab === "seller-commission" ||
      activeTab === "seller-type-commission" ||
      activeTab === "category-commission",
    queryFn: async () => {
      const res = await apiClient.get<
        ApiResponse<{
          vendor_commission_activation: boolean;
          seller_commission_type: "fixed_rate" | "seller_based" | "seller_type_based" | "category_based";
          vendor_commission: number;
          seller_min_withdraw_amount: number;
        }>
      >("/admin/sellers/commission-settings");
      return res.data.data;
    },
  });

  const { data: sellerTypeCommissionsData, isLoading: sellerTypeCommLoading } = useQuery({
    queryKey: ["admin-seller-type-commissions"],
    enabled: activeTab === "seller-type-commission",
    queryFn: async () => {
      const res = await apiClient.get<
        ApiResponse<{
          is_active_mode: boolean;
          default_rate: number;
          items: Array<{
            key: string;
            label: string;
            description: string;
            commission_rate: number;
            sellers_count: number;
          }>;
        }>
      >("/admin/sellers/seller-type-commissions");
      return res.data.data;
    },
  });

  useEffect(() => {
    if (sellerTypeCommissionsData?.items) {
      const next: Record<string, string> = {};
      for (const item of sellerTypeCommissionsData.items) {
        next[item.key] = String(item.commission_rate ?? 0);
      }
      setTypeRatesDraft(next);
    }
  }, [sellerTypeCommissionsData]);

  const saveSellerTypeCommissionsMutation = useMutation({
    mutationFn: async (payload: { rates: Record<string, number>; sync_to_shops: boolean }) => {
      const res = await apiClient.post("/admin/sellers/seller-type-commissions", payload);
      return res.data;
    },
    onSuccess: (res) => {
      notify.success(res.message || tr("Seller type commissions saved"));
      qc.invalidateQueries({ queryKey: ["admin-seller-type-commissions"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
    },
    onError: (e) => notify.error(getApiErrorMessage(e)),
  });

  useEffect(() => {
    if (commissionSettings) {
      setCommForm({
        vendor_commission_activation: Boolean(commissionSettings.vendor_commission_activation),
        seller_commission_type: commissionSettings.seller_commission_type || "fixed_rate",
        vendor_commission: String(commissionSettings.vendor_commission ?? 20),
        seller_min_withdraw_amount: String(commissionSettings.seller_min_withdraw_amount ?? 0),
      });
    }
  }, [commissionSettings]);

  const { data: categoryCommissions = [] } = useQuery<CategoryCommissionRow[]>({
    queryKey: ["admin-category-commissions", catSearch],
    enabled: activeTab === "category-commission",
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<CategoryCommissionRow[]>>(
        "/admin/sellers/category-commissions",
        { params: { search: catSearch || undefined } }
      );
      return res.data.data || [];
    },
  });

  const { data: verificationFormData } = useQuery({
    queryKey: ["admin-seller-verification-form"],
    enabled: activeTab === "verification-form",
    queryFn: async () => {
      const res = await apiClient.get<
        ApiResponse<
          Array<{
            type: VerificationField["type"];
            label: string;
            placeholder?: string;
            required?: boolean;
            options?: string | string[];
          }>
        >
      >("/admin/sellers/verification-form");
      return res.data.data || [];
    },
  });

  useEffect(() => {
    if (verificationFormData) {
      setFormFields(
        verificationFormData.map((f) => {
          let opts: string[] = [];
          if (Array.isArray(f.options)) opts = f.options;
          else if (typeof f.options === "string") {
            try {
              const parsed = JSON.parse(f.options);
              if (Array.isArray(parsed)) opts = parsed;
            } catch {
              opts = [];
            }
          }
          return {
            type: f.type,
            label: f.label || "",
            placeholder: f.placeholder || "",
            required: Boolean(f.required),
            options: opts,
          };
        })
      );
    }
  }, [verificationFormData]);

  // Mutations
  const saveSellerMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...sellerForm,
        commission_percentage:
          sellerForm.commission_percentage !== "" ? Number(sellerForm.commission_percentage) : null,
      };
      if (editingSeller) {
        return apiClient.put(`/admin/sellers/${editingSeller.id}`, payload);
      }
      return apiClient.post("/admin/sellers", payload);
    },
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("Seller saved"));
      setSellerModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const deleteSellerMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/sellers/${id}`),
    onSuccess: () => {
      notify.success(tr("Seller deleted"));
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const impersonateSellerMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/sellers/${id}/impersonate`),
    onSuccess: async (res) => {
      notify.success(res.data?.message || tr("Logged in as seller"));
      await qc.cancelQueries();
      qc.clear();
      window.location.assign(res.data?.data?.redirect || "/seller/dashboard");
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to login as seller"))),
  });

  const bulkActionMutation = useMutation({
    mutationFn: async (action: "verify" | "unverify" | "ban" | "unban" | "suspicious" | "delete") =>
      apiClient.post("/admin/sellers/bulk-action", { action, ids: selectedIds }),
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("Bulk action applied"));
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const paySellerMutation = useMutation({
    mutationFn: async () => {
      if (!payingSeller) return;
      return apiClient.post(`/admin/sellers/${payingSeller.id}/pay`, {
        amount: Number(payForm.amount),
        payment_method: payForm.payment_method,
        txn_code: payForm.txn_code || undefined,
        payment_details: payForm.payment_details || undefined,
      });
    },
    onSuccess: () => {
      notify.success(tr("Payout recorded successfully"));
      setPayingSeller(null);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      qc.invalidateQueries({ queryKey: ["admin-seller-payouts"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const saveCommissionSettingsMutation = useMutation({
    mutationFn: async () =>
      apiClient.post("/admin/sellers/commission-settings", {
        vendor_commission_activation: commForm.vendor_commission_activation,
        seller_commission_type: commForm.seller_commission_type,
        vendor_commission: Number(commForm.vendor_commission || 0),
        seller_min_withdraw_amount: Number(commForm.seller_min_withdraw_amount || 0),
      }),
    onSuccess: () => {
      notify.success(tr("Commission settings saved"));
      qc.invalidateQueries({ queryKey: ["admin-seller-commission-settings"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const saveVerificationFormMutation = useMutation({
    mutationFn: async () => apiClient.post("/admin/sellers/verification-form", { fields: formFields }),
    onSuccess: () => {
      notify.success(tr("Seller verification form saved"));
      qc.invalidateQueries({ queryKey: ["admin-seller-verification-form"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err)),
  });

  const openAddSeller = () => {
    setEditingSeller(null);
    setSellerForm({
      name: "",
      email: "",
      password: "",
      phone: "",
      shop_name: "",
      seller_type: "retail_shop",
      address: "",
      commission_percentage: "",
    });
    setSellerModalOpen(true);
  };

  const openEditSeller = (s: AdminSellerRow) => {
    setEditingSeller(s);
    setSellerForm({
      name: s.owner_name || "",
      email: s.email || "",
      password: "",
      phone: s.phone || "",
      shop_name: s.name || "",
      seller_type: s.seller_type || "retail_shop",
      address: s.address || "",
      commission_percentage: s.commission_percentage !== null && s.commission_percentage !== undefined ? String(s.commission_percentage) : "",
    });
    setSellerModalOpen(true);
  };

  const verifiedCount = useMemo(() => sellers.filter((s) => s.verification_status).length, [sellers]);
  const pendingPayouts = useMemo(() => withdrawRequests.filter((p) => p.status !== 1).length, [withdrawRequests]);
  const totalPayable = useMemo(() => sellers.reduce((acc, s) => acc + Number(s.admin_to_pay || 0), 0), [sellers]);

  if (isLoading && (activeTab === "all" || activeTab === "applied")) {
    return <TableSkeleton rows={6} />;
  }

  if (isError && (activeTab === "all" || activeTab === "applied")) {
    return (
      <AdminQueryError
        title={tr("Could not load sellers")}
        message={getApiErrorMessage(error, tr("The seller list did not load. Retry to fetch the current shops."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-16">
      <AdminPageHeader
        title={tr("Sellers & Commission Management")}
        subtitle={tr("Manage sellers, applications, ratings & followers, payouts, commission structures, and verification forms")}
        badge={tr("{sellers} shops", { sellers: sellers.length })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(activeTab === "all" || activeTab === "applied") && (
              <ViewModeSwitcher
                value={viewMode}
                onChange={setViewMode}
                modes={["list", "card", "kanban", "compact"]}
              />
            )}
            <button
              type="button"
              onClick={openAddSeller}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white shadow-2xs transition hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {tr("Add New Seller")}</button>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Total Shops"), value: sellers.length },
          { label: tr("Verified Sellers"), value: verifiedCount, tone: "success" },
          { label: tr("Pending Payout Requests"), value: pendingPayouts, tone: pendingPayouts > 0 ? "warning" : "default" },
          { label: tr("Due to Sellers"), value: `${baseCurrencySymbol()} ${totalPayable.toFixed(2)}` },
        ]}
      />

      {/* In-page tab bar superseded by shared AdminModuleTabs */}

      <AdminTabPanel tabKey={activeTab} className="space-y-6">
      {/* TAB 1 & 2: ALL SELLER / APPLIED SELLER */}
      {(activeTab === "all" || activeTab === "applied") && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value=""
                disabled={selectedIds.length === 0 || bulkActionMutation.isPending}
                onChange={(e) => {
                  const act = e.target.value as
                    | "verify"
                    | "unverify"
                    | "ban"
                    | "unban"
                    | "suspicious"
                    | "delete"
                    | "";
                  if (!act) return;
                  if (act === "delete" && !confirm(tr("Delete {selectedIds} selected seller(s)?", { selectedIds: selectedIds.length }))) {
                    return;
                  }
                  bulkActionMutation.mutate(act);
                }}
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                <option value="">
                  {tr("Bulk Action")}{selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
                </option>
                <option value="verify">{tr("Verify Selected")}</option>
                <option value="unverify">{tr("Unverify Selected")}</option>
                <option value="suspicious">{tr("Mark as Suspicious")}</option>
                <option value="ban">{tr("Ban Selected")}</option>
                <option value="unban">{tr("Unban Selected")}</option>
                <option value="delete">{tr("Delete Selected")}</option>
              </select>

              <select
                value={verifiedFilter}
                onChange={(e) => setVerifiedFilter(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
              >
                <option value="">{tr("Filter by Verification Status")}</option>
                <option value="1">{tr("Verified")}</option>
                <option value="0">{tr("Unverified")}</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
              >
                <option value="">{tr("Filter by Status")}</option>
                <option value="regular">{tr("Regular")}</option>
                <option value="suspicious">{tr("Suspicious")}</option>
                <option value="banned">{tr("Banned")}</option>
              </select>

              <select
                value={sellerTypeFilter}
                onChange={(e) => setSellerTypeFilter(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
              >
                <option value="">{tr("All Seller Types")}</option>
                {SELLER_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative min-w-[230px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Type name or email or mobile number...")}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-9 pe-3 text-xs focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {sellers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-400">
              {activeTab === "applied" ? tr("No pending seller applications.") : tr("No sellers found.")}
            </div>
          ) : viewMode === "list" ? (
            <div className="overflow-visible rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="w-10 px-3 py-3.5">
                        <input
                          type="checkbox"
                          checked={sellers.length > 0 && selectedIds.length === sellers.length}
                          onChange={(e) =>
                            setSelectedIds(e.target.checked ? sellers.map((s) => s.id) : [])
                          }
                          className="h-3.5 w-3.5 rounded accent-[var(--sg-red)] cursor-pointer"
                        />
                      </th>
                      <th className="px-3 py-3.5">{tr("Name")}</th>
                      <th className="px-3 py-3.5">{tr("Contact")}</th>
                      <th className="px-3 py-3.5">{tr("Status")}</th>
                      <th className="px-3 py-3.5">{tr("Num. of Products")}</th>
                      <th className="px-3 py-3.5">{tr("Due to seller")}</th>
                      <th className="px-3 py-3.5">{tr("Email Verification")}</th>
                      <th className="px-3 py-3.5">{tr("Seller verification")}</th>
                      <th className="px-3 py-3.5">{tr("Verification Approval")}</th>
                      <th className="px-4 py-3.5 text-right">{tr("Options")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellers.map((s) => {
                      const menuOpen = openMenu?.seller.id === s.id;
                      return (
                        <tr
                          key={s.id}
                          className={`hover:bg-slate-50/70 ${
                            s.banned ? "bg-rose-50/30" : s.is_suspicious ? "bg-amber-50/30" : ""
                          }`}
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(s.id)}
                              onChange={(e) =>
                                setSelectedIds((prev) =>
                                  e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)
                                )
                              }
                              className="h-3.5 w-3.5 rounded accent-[var(--sg-red)] cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2.5">
                              <SellerAvatar src={s.logo} name={s.name} size="md" />
                              <div>
                                <Link
                                  href={`/admin/sellers/${s.id}`}
                                  className="font-extrabold text-sky-700 hover:underline"
                                >
                                  {s.name}
                                </Link>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] text-slate-400">{s.owner_name || "—"}</span>
                                  <span
                                    className={`inline-flex rounded-full border px-1.5 py-0 text-[9px] font-bold ${
                                      getSellerTypeMeta(s.seller_type).cls
                                    }`}
                                  >
                                    {getSellerTypeMeta(s.seller_type).label}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            <div className="tabular-nums font-semibold text-slate-800">{s.phone || "—"}</div>
                            <div className="text-[11px] text-slate-500">{s.email || "—"}</div>
                          </td>
                          <td className="px-3 py-3">
                            {s.banned ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                                <Ban className="h-3 w-3" /> {tr("Banned")}</span>
                            ) : s.is_suspicious ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                                <AlertTriangle className="h-3 w-3" /> {tr("Suspicious")}</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                                <CheckCircle2 className="h-3 w-3" /> {tr("Regular")}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 font-bold tabular-nums text-slate-800">
                            {s.products_count}
                          </td>
                          <td className="px-3 py-3 font-extrabold tabular-nums text-slate-900">
                            {s.admin_to_pay_formatted}
                          </td>
                          <td className="px-3 py-3">
                            {s.email_verified ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 ring-1 ring-emerald-200">
                                <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                                {tr("Verified")}</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                                <Clock className="h-3 w-3" />
                                {tr("Unverified")}</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-col items-start gap-1">
                              {s.verification_status ? (
                                <>
                                  <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    {tr("Verified")}</span>
                                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                    <BadgeCheck className="h-2.5 w-2.5 text-emerald-400" />
                                    {tr("Approved By Admin")}</span>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  <Clock className="h-3 w-3" />
                                  {tr("Pending")}</span>
                              )}
                              {s.verification_info && s.verification_info.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setInspectVerification(s)}
                                  className="text-[10px] font-bold text-sky-700 hover:underline cursor-pointer"
                                >
                                  {tr("Show Info")}</button>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={s.verification_status}
                              title={tr("Toggle Verification Approval")}
                              onClick={async () => {
                                try {
                                  await apiClient.post(`/admin/sellers/${s.id}/verify`);
                                  notify.success(tr("Verification approval updated"));
                                  qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                                } catch (err) {
                                  notify.error(getApiErrorMessage(err));
                                }
                              }}
                              className={`relative inline-flex h-5 w-10 items-center rounded-full transition cursor-pointer ${
                                s.verification_status ? "bg-emerald-500" : "bg-slate-300"
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                                  s.verification_status ? "translate-x-5" : "translate-x-0.5"
                                }`}
                              />
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={s.banned || impersonateSellerMutation.isPending}
                                onClick={() => impersonateSellerMutation.mutate(s.id)}
                                title={s.banned ? tr("Unban seller to login as them") : tr("Log in as this Seller")}
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-indigo-50 px-2.5 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-40 cursor-pointer"
                              >
                                <LogIn className="h-3.5 w-3.5" />
                                {tr("Login as")}</button>
                              <Link
                                href={`/admin/sellers/${s.id}`}
                                title={tr("View Seller Profile & Lifecycle")}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Link>
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (menuOpen) {
                                    setOpenMenu(null);
                                    return;
                                  }
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const menuHeight = 310;
                                  const openUp = rect.bottom + menuHeight > window.innerHeight;
                                  setOpenMenu({
                                    seller: s,
                                    top: openUp ? Math.max(12, rect.top - menuHeight) : rect.bottom + 6,
                                    left: Math.max(12, Math.min(window.innerWidth - 208, rect.right - 196)),
                                  });
                                }}
                                title={tr("Seller Options")}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : viewMode === "card" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sellers.map((s) => (
                <div
                  key={s.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-2xs transition hover:shadow-sm ${
                    s.banned ? "border-rose-200 bg-rose-50/20" : "border-slate-200/80"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <SellerAvatar src={s.logo} name={s.name} size="lg" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-extrabold text-slate-900">{s.name}</div>
                          <div className="truncate text-[11px] text-slate-500">{s.owner_name || "—"}</div>
                          <div className="truncate text-[11px] text-slate-400">{s.email || "—"}</div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          s.banned
                            ? "bg-rose-100 text-rose-700"
                            : s.verification_status
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {s.banned ? tr("Banned") : s.verification_status ? tr("Verified") : tr("Pending")}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-[11px]">
                      <div>
                        <div className="text-[10px] text-slate-400">{tr("Products")}</div>
                        <div className="font-extrabold tabular-nums text-slate-900">{s.products_count}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">{tr("Due")}</div>
                        <div className="font-extrabold tabular-nums text-slate-900">
                          {s.admin_to_pay_formatted}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">{tr("Rating")}</div>
                        <div className="inline-flex items-center gap-0.5 font-extrabold tabular-nums text-amber-600">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {s.rating.toFixed(1)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      disabled={s.banned || impersonateSellerMutation.isPending}
                      onClick={() => impersonateSellerMutation.mutate(s.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
                    >
                      <LogIn className="h-3 w-3" />
                      {tr("Login as")}</button>
                    <Link
                      href={`/admin/sellers/${s.id}`}
                      className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-700 hover:bg-sky-100"
                    >
                      {tr("Profile")}</Link>
                    {activeTab === "applied" && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiClient.post(`/admin/sellers/${s.id}/approve-registration`, {
                              approved: true,
                            });
                            notify.success(tr("Seller application approved"));
                            qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                          } catch (err) {
                            notify.error(getApiErrorMessage(err));
                          }
                        }}
                        className="flex-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        {tr("Approve")}</button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPayingSeller(s);
                        setPayForm({
                          amount: String(s.admin_to_pay || ""),
                          payment_method: "bank_transfer",
                          txn_code: "",
                          payment_details: "",
                        });
                      }}
                      className="flex-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                    >
                      {tr("Pay")}</button>
                    <button
                      type="button"
                      onClick={() => openEditSeller(s)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {tr("Edit")}</button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiClient.post(`/admin/sellers/${s.id}/toggle-ban`);
                          notify.success(s.banned ? tr("Seller unbanned") : tr("Seller banned"));
                          qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                        } catch (err) {
                          notify.error(getApiErrorMessage(err));
                        }
                      }}
                      className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 hover:bg-amber-100 cursor-pointer"
                    >
                      {s.banned ? tr("Unban") : tr("Ban")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : viewMode === "kanban" ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {[
                {
                  key: "pending",
                  title: tr("Pending / Unverified"),
                  tone: "border-amber-200 bg-amber-50/40",
                  badge: "bg-amber-500 text-white",
                  items: sellers.filter((s) => !s.banned && (!s.verification_status || !s.registration_approval)),
                },
                {
                  key: "verified",
                  title: tr("Verified Active"),
                  tone: "border-emerald-200 bg-emerald-50/40",
                  badge: "bg-emerald-600 text-white",
                  items: sellers.filter((s) => !s.banned && s.verification_status && s.registration_approval),
                },
                {
                  key: "banned",
                  title: tr("Banned / Suspended"),
                  tone: "border-rose-200 bg-rose-50/40",
                  badge: "bg-rose-600 text-white",
                  items: sellers.filter((s) => s.banned),
                },
              ].map((col) => (
                <div key={col.key} className={`rounded-2xl border p-3.5 space-y-3 ${col.tone}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-slate-900">{col.title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${col.badge}`}>
                      {col.items.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {col.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 p-4 text-center text-[11px] text-slate-400">
                        {tr("No sellers in this stage")}</div>
                    ) : (
                      col.items.map((s) => (
                        <div
                          key={s.id}
                          className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs space-y-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <SellerAvatar src={s.logo} name={s.name} size="md" />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-extrabold text-slate-900">{s.name}</div>
                              <div className="truncate text-[10px] text-slate-500">
                                {s.owner_name || s.email || "—"}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-600">
                            <span>{s.products_count} products</span>
                            <strong className="tabular-nums text-slate-900">{s.admin_to_pay_formatted}</strong>
                          </div>
                          <div className="flex items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={s.banned || impersonateSellerMutation.isPending}
                              onClick={() => impersonateSellerMutation.mutate(s.id)}
                              className="flex-1 rounded-lg bg-indigo-600 py-1 text-[10px] font-extrabold text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
                            >
                              {tr("Login as")}</button>
                            {col.key === "pending" && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiClient.post(`/admin/sellers/${s.id}/approve-registration`, {
                                      approved: true,
                                    });
                                    notify.success(tr("Seller approved"));
                                    qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                                  } catch (err) {
                                    notify.error(getApiErrorMessage(err));
                                  }
                                }}
                                className="flex-1 rounded-lg bg-emerald-600 py-1 text-[10px] font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                {tr("Approve")}</button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditSeller(s)}
                              className="flex-1 rounded-lg border border-slate-200 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              {tr("Edit")}</button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiClient.post(`/admin/sellers/${s.id}/toggle-ban`);
                                  notify.success(s.banned ? tr("Seller unbanned") : tr("Seller banned"));
                                  qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                                } catch (err) {
                                  notify.error(getApiErrorMessage(err));
                                }
                              }}
                              className="rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-100 cursor-pointer"
                            >
                              {s.banned ? tr("Unban") : tr("Ban")}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
              {sellers.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <SellerAvatar src={s.logo} name={s.name} size="sm" />
                    <span className="font-extrabold text-slate-900 truncate">{s.name}</span>
                    <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                      {s.email}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-bold tabular-nums text-slate-600">
                      {s.products_count} items
                    </span>
                    <span className="font-extrabold tabular-nums text-slate-900">
                      {s.admin_to_pay_formatted}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        s.banned
                          ? "bg-rose-100 text-rose-700"
                          : s.verification_status
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {s.banned ? tr("Banned") : s.verification_status ? tr("Verified") : tr("Unverified")}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditSeller(s)}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {tr("Edit")}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SELLER RATING & FOLLOWERS */}
      {activeTab === "rating-followers" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">{tr("Shop")}</th>
                  <th className="px-4 py-3.5">{tr("Rating (0–5)")}</th>
                  <th className="px-4 py-3.5">{tr("Real Followers")}</th>
                  <th className="px-4 py-3.5">{tr("Custom Followers")}</th>
                  <th className="px-4 py-3.5">{tr("Total Displayed")}</th>
                  <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sellers.map((s) => {
                  const edit = ratingEdits[s.id] ?? {
                    rating: String(s.rating ?? 0),
                    custom_followers: String(s.custom_followers ?? 0),
                  };
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-extrabold text-slate-900">{s.name}</td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          <input
                            type="number"
                            min="0"
                            max="5"
                            step="0.1"
                            value={edit.rating}
                            onChange={(e) =>
                              setRatingEdits((prev) => ({
                                ...prev,
                                [s.id]: { ...edit, rating: e.target.value },
                              }))
                            }
                            className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-xs font-bold tabular-nums"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums text-slate-600">{s.followers_count}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          value={edit.custom_followers}
                          onChange={(e) =>
                            setRatingEdits((prev) => ({
                              ...prev,
                              [s.id]: { ...edit, custom_followers: e.target.value },
                            }))
                          }
                          className="h-8 w-28 rounded-lg border border-slate-200 px-2 text-xs font-bold tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3 font-extrabold tabular-nums text-indigo-700">
                        {s.followers_count + Number(edit.custom_followers || 0)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiClient.post(`/admin/sellers/${s.id}/rating-followers`, {
                                rating: Number(edit.rating || 0),
                                custom_followers: Number(edit.custom_followers || 0),
                              });
                              notify.success(tr("Updated {name}", { name: s.name }));
                              qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                            } catch (err) {
                              notify.error(getApiErrorMessage(err));
                            }
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Save className="h-3 w-3" /> {tr("Save")}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PAYOUTS HISTORY */}
      {activeTab === "payouts" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">#</th>
                  <th className="px-4 py-3.5">{tr("Date")}</th>
                  <th className="px-4 py-3.5">{tr("Seller / Shop")}</th>
                  <th className="px-4 py-3.5">{tr("Amount")}</th>
                  <th className="px-4 py-3.5">{tr("Method")}</th>
                  <th className="px-4 py-3.5">{tr("Transaction / Details")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      {tr("No payouts recorded yet.")}</td>
                  </tr>
                ) : (
                  payouts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-slate-400">#{p.id}</td>
                      <td className="px-4 py-3 text-slate-500">{p.created_at_formatted}</td>
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-slate-900">{p.shop_name}</div>
                        <div className="text-[11px] text-slate-500">{p.seller_name}</div>
                      </td>
                      <td className="px-4 py-3 font-extrabold tabular-nums text-emerald-700">
                        {p.amount_formatted}
                      </td>
                      <td className="px-4 py-3 uppercase text-[11px] font-bold text-slate-600">
                        {p.payment_method.replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {p.txn_code && <div className="font-mono text-[11px]">{tr("TXN:")}{" "}{p.txn_code}</div>}
                        <div className="text-[11px] text-slate-500">{p.payment_details || "—"}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PAYOUT REQUESTS */}
      {activeTab === "payout-requests" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">#</th>
                  <th className="px-4 py-3.5">{tr("Seller")}</th>
                  <th className="px-4 py-3.5">{tr("Requested Amount")}</th>
                  <th className="px-4 py-3.5">{tr("Message")}</th>
                  <th className="px-4 py-3.5">{tr("Status")}</th>
                  <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {withdrawRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      {tr("No payout requests found.")}</td>
                  </tr>
                ) : (
                  withdrawRequests.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-slate-400">#{w.id}</td>
                      <td className="px-4 py-3 font-extrabold text-slate-900">{w.seller_name}</td>
                      <td className="px-4 py-3 font-extrabold tabular-nums text-slate-900">
                        {w.amount_formatted}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{w.message || "—"}</td>
                      <td className="px-4 py-3">
                        {w.status === 1 ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            {tr("Paid")}</span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                            {tr("Pending")}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {w.status !== 1 && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiClient.post(`/admin/payout-requests/${w.id}/approve`);
                                notify.success(tr("Payout request approved & paid"));
                                qc.invalidateQueries({ queryKey: ["admin-payout-requests"] });
                                qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                              } catch (err) {
                                notify.error(getApiErrorMessage(err));
                              }
                            }}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            {tr("Approve & Pay")}</button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: GLOBAL SELLER COMMISSION */}
      {activeTab === "commission" && (
        <div className="max-w-2xl rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{tr("Seller Commission Configuration")}</h3>
              <p className="mt-0.5 text-slate-500">
                {tr("Configure global commission activation, mode, default rate, and minimum withdrawal threshold.")}</p>
            </div>
            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={commForm.vendor_commission_activation}
                onChange={(e) =>
                  setCommForm((f) => ({ ...f, vendor_commission_activation: e.target.checked }))
                }
                className="h-4 w-4 rounded accent-[var(--sg-red)]"
              />
              {tr("Activation Enabled")}</label>
          </div>

          <div className="space-y-2">
            <label className="block font-bold text-slate-700">{tr("Commission Calculation Mode")}</label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  { id: "fixed_rate", title: tr("Fixed Rate"), desc: tr("Single default % for all sellers") },
                  { id: "seller_based", title: tr("Seller Based"), desc: tr("Custom % per individual shop") },
                  { id: "seller_type_based", title: tr("Seller Type Based"), desc: tr("Custom % per seller business type") },
                  { id: "category_based", title: tr("Category Based"), desc: tr("Custom % per product category") },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCommForm((f) => ({ ...f, seller_commission_type: opt.id }))}
                  className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                    commForm.seller_commission_type === opt.id
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50/60 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-extrabold">{opt.title}</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      commForm.seller_commission_type === opt.id ? "text-slate-300" : "text-slate-500"
                    }`}
                  >
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-700">{tr("Default Seller Commission (%)")}</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={commForm.vendor_commission}
                onChange={(e) => setCommForm((f) => ({ ...f, vendor_commission: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">{tr("Minimum Withdraw Amount ({currency})", { currency: baseCurrencyCode() })}</label>
              <input
                type="number"
                min="0"
                step="1"
                value={commForm.seller_min_withdraw_amount}
                onChange={(e) =>
                  setCommForm((f) => ({ ...f, seller_min_withdraw_amount: e.target.value }))
                }
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={saveCommissionSettingsMutation.isPending}
            onClick={() => saveCommissionSettingsMutation.mutate()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {saveCommissionSettingsMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {tr("Save Commission Settings")}</button>
        </div>
      )}

      {/* TAB 7: SELLER BASED COMMISSION */}
      {activeTab === "seller-commission" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">{tr("Shop")}</th>
                  <th className="px-4 py-3.5">{tr("Owner")}</th>
                  <th className="px-4 py-3.5">{tr("Commission (%)")}</th>
                  <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sellers.map((s) => {
                  const val =
                    sellerCommEdits[s.id] ??
                    String(s.commission_percentage ?? commissionSettings?.vendor_commission ?? 0);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-extrabold text-slate-900">{s.name}</td>
                      <td className="px-4 py-3 text-slate-600">{s.owner_name || s.email || "—"}</td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={val}
                            onChange={(e) =>
                              setSellerCommEdits((prev) => ({ ...prev, [s.id]: e.target.value }))
                            }
                            className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-xs font-bold tabular-nums"
                          />
                          <span className="font-bold text-slate-400">%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiClient.post(`/admin/sellers/${s.id}/commission`, {
                                commission_percentage: Number(val || 0),
                              });
                              notify.success(tr("Commission updated for {name}", { name: s.name }));
                              qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                            } catch (err) {
                              notify.error(getApiErrorMessage(err));
                            }
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Save className="h-3 w-3" /> {tr("Save")}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7B: SELLER TYPE BASED COMMISSION */}
      {activeTab === "seller-type-commission" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">{tr("Seller Type Based Commission")}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {tr("Set dedicated commission percentages for each seller business type (OEM Distributor, Wholesaler, Retail Shop, Aftermarket, Workshop / Fleet).")}</p>
            </div>
            {sellerTypeCommissionsData?.is_active_mode ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> {tr("Active Commission Mode")}</span>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setCommForm((f) => ({ ...f, seller_commission_type: "seller_type_based" }));
                  try {
                    await apiClient.post("/admin/sellers/commission-settings", {
                      vendor_commission_activation: commForm.vendor_commission_activation,
                      seller_commission_type: "seller_type_based",
                      vendor_commission: Number(commForm.vendor_commission || 0),
                      seller_min_withdraw_amount: Number(commForm.seller_min_withdraw_amount || 0),
                    });
                    notify.success(tr("Switched active mode to Seller Type Based Commission"));
                    qc.invalidateQueries({ queryKey: ["admin-seller-commission-settings"] });
                    qc.invalidateQueries({ queryKey: ["admin-seller-type-commissions"] });
                  } catch (e) {
                    notify.error(getApiErrorMessage(e));
                  }
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                {tr("Activate Seller Type Mode")}</button>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">{tr("Seller Type")}</th>
                    <th className="px-4 py-3.5">{tr("Description")}</th>
                    <th className="px-4 py-3.5">{tr("Sellers")}</th>
                    <th className="px-4 py-3.5">{tr("Commission (%)")}</th>
                    <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sellerTypeCommLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                      </td>
                    </tr>
                  ) : (
                    (sellerTypeCommissionsData?.items || []).map((item) => {
                      const val = typeRatesDraft[item.key] ?? String(item.commission_rate ?? 0);
                      return (
                        <tr key={item.key} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3.5 font-extrabold text-slate-900">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                              <Store className="h-3.5 w-3.5 text-slate-500" />
                              {item.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-500">{item.description}</td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 tabular-nums">
                              {item.sellers_count} {item.sellers_count === 1 ? "seller" : "sellers"}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.5"
                                value={val}
                                onChange={(e) =>
                                  setTypeRatesDraft((prev) => ({ ...prev, [item.key]: e.target.value }))
                                }
                                className="h-8 w-24 rounded-lg border border-slate-200 px-2.5 text-xs font-bold tabular-nums"
                              />
                              <span className="font-bold text-slate-400">%</span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              disabled={saveSellerTypeCommissionsMutation.isPending}
                              onClick={() =>
                                saveSellerTypeCommissionsMutation.mutate({
                                  rates: { [item.key]: Number(val || 0) },
                                  sync_to_shops: syncTypeRatesToShops,
                                })
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                            >
                              <Save className="h-3 w-3" /> {tr("Save")}</button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncTypeRatesToShops}
                  onChange={(e) => setSyncTypeRatesToShops(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                {tr("Also sync saved rates to all existing shops of each seller type")}</label>

              <button
                type="button"
                disabled={saveSellerTypeCommissionsMutation.isPending}
                onClick={() => {
                  const rates: Record<string, number> = {};
                  for (const item of sellerTypeCommissionsData?.items || []) {
                    rates[item.key] = Number(typeRatesDraft[item.key] ?? item.commission_rate ?? 0);
                  }
                  saveSellerTypeCommissionsMutation.mutate({
                    rates,
                    sync_to_shops: syncTypeRatesToShops,
                  });
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {saveSellerTypeCommissionsMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {tr("Save All Seller Type Rates")}</button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: CATEGORY BASED COMMISSION */}
      {activeTab === "category-commission" && (
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={catSearch}
              onChange={(e) => setCatSearch(e.target.value)}
              placeholder={tr("Search categories...")}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white ps-9 pe-3 text-xs focus:border-[var(--sg-red)] focus:outline-none"
            />
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">{tr("Category")}</th>
                    <th className="px-4 py-3.5">{tr("Level")}</th>
                    <th className="px-4 py-3.5">{tr("Commission Rate (%)")}</th>
                    <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categoryCommissions.map((c) => {
                    const val = catCommEdits[c.id] ?? String(c.commision_rate ?? 0);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-bold text-slate-900">{c.name}</td>
                        <td className="px-4 py-3 text-slate-500">{tr("Level")}{" "}{c.level}</td>
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.5"
                              value={val}
                              onChange={(e) =>
                                setCatCommEdits((prev) => ({ ...prev, [c.id]: e.target.value }))
                              }
                              className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-xs font-bold tabular-nums"
                            />
                            <span className="font-bold text-slate-400">%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiClient.post(`/admin/sellers/category-commissions/${c.id}`, {
                                  commision_rate: Number(val || 0),
                                });
                                notify.success(tr("Saved commission for {name}", { name: c.name }));
                                qc.invalidateQueries({ queryKey: ["admin-category-commissions"] });
                              } catch (err) {
                                notify.error(getApiErrorMessage(err));
                              }
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            <Save className="h-3 w-3" /> {tr("Save")}</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: SELLER VERIFICATION FORM BUILDER + LIVE PREVIEW */}
      {activeTab === "verification-form" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          {/* LEFT: FORM BUILDER */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {tr("Seller Verification Form Builder")}</h3>
                <p className="mt-0.5 text-slate-500">
                  {tr("Define the KYC & business fields sellers submit when applying for verification. Mark each field as Required or Optional.")}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormFields(ECOMERCENEXT_KYC_PRESET);
                  notify.info(tr("Loaded Standard Seller KYC preset — click Save to persist"));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-2 text-[11px] font-extrabold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {tr("Load Standard KYC Preset")}</button>
            </div>

            {/* Add Field Palette */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {tr("Add Field Type")}</div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { type: "text", label: tr("Text Input") },
                    { type: "textarea", label: tr("Textarea") },
                    { type: "select", label: tr("Dropdown Select") },
                    { type: "multi_select", label: tr("Multi Select") },
                    { type: "radio", label: tr("Radio Choice") },
                    { type: "file", label: tr("File Upload") },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() =>
                      setFormFields((prev) => [
                        ...prev,
                        {
                          type: item.type,
                          label: "",
                          placeholder: "",
                          required: true,
                          options: ["select", "multi_select", "radio"].includes(item.type)
                            ? ["Option 1", "Option 2"]
                            : undefined,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="h-3 w-3 text-slate-400" />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Configured Fields */}
            <div className="space-y-3">
              {formFields.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-slate-400 space-y-2">
                  <div>{tr("No verification fields configured yet.")}</div>
                  <div className="text-[11px]">
                    {tr("Click a field type above or use")}{" "}<strong>{tr("Load Standard KYC Preset")}</strong>.
                  </div>
                </div>
              ) : (
                formFields.map((field, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-extrabold text-white">
                          {idx + 1}
                        </span>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-700 ring-1 ring-slate-200">
                          {field.type.replace("_", " ")}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormFields((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, required: !item.required } : item
                              )
                            )
                          }
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold cursor-pointer transition ${
                            field.required
                              ? "bg-rose-100 text-rose-700 ring-1 ring-rose-200"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {field.required ? tr("* Required") : tr("Optional")}
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setFormFields((prev) => {
                              const next = [...prev];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title={tr("Move Up")}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === formFields.length - 1}
                          onClick={() =>
                            setFormFields((prev) => {
                              const next = [...prev];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              return next;
                            })
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title={tr("Move Down")}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormFields((prev) => prev.filter((_, i) => i !== idx))}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                          title={tr("Remove Field")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-slate-500">
                          {tr("Field Label *")}</label>
                        <input
                          type="text"
                          placeholder={tr("e.g., Commercial Registration Number")}
                          value={field.label}
                          onChange={(e) =>
                            setFormFields((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, label: e.target.value } : item
                              )
                            )
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-slate-500">
                          {tr("Placeholder / Helper Text")}</label>
                        <input
                          type="text"
                          placeholder={tr("Helpful hint for the seller...")}
                          value={field.placeholder || ""}
                          onChange={(e) =>
                            setFormFields((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, placeholder: e.target.value } : item
                              )
                            )
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                        />
                      </div>
                    </div>

                    {["select", "multi_select", "radio"].includes(field.type) && (
                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-slate-500">
                          {tr("Choices (comma-separated)")}</label>
                        <input
                          type="text"
                          value={(field.options || []).join(", ")}
                          onChange={(e) =>
                            setFormFields((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      options: e.target.value.split(",").map((s) => s.trim()),
                                    }
                                  : item
                              )
                            )
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <div className="text-[11px] text-slate-500">
                <strong className="text-rose-600">
                  {formFields.filter((f) => f.required).length} {tr("Required")}</strong>{" "}
                ·{" "}
                <strong className="text-slate-700">
                  {formFields.filter((f) => !f.required).length} {tr("Optional")}</strong>{" "}
                fields
              </div>
              <button
                type="button"
                disabled={saveVerificationFormMutation.isPending}
                onClick={() => saveVerificationFormMutation.mutate()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {saveVerificationFormMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {tr("Save Verification Form")}</button>
            </div>
          </div>

          {/* RIGHT: LIVE INTERACTIVE PREVIEW FORM */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-indigo-600" />
                  <h4 className="text-sm font-extrabold text-slate-900">{tr("Live Seller Form Preview")}</h4>
                </div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700">
                  {tr("Seller View")}</span>
              </div>

              {formFields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-slate-400">
                  {tr("Add fields on the left to preview the seller verification form here.")}</div>
              ) : (
                <div className="space-y-4">
                  {formFields.map((field, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="font-bold text-slate-800">
                          {field.label || tr("Untitled Field {idx}", { idx: idx + 1 })}
                          {field.required && <span className="ms-1 text-rose-600">*</span>}
                        </label>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                            field.required
                              ? "bg-rose-50 text-rose-600"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {field.required ? tr("Required") : tr("Optional")}
                        </span>
                      </div>

                      {field.type === "text" && (
                        <input
                          type="text"
                          placeholder={field.placeholder || tr("Enter {value}...", { value: field.label || "value" })}
                          className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-xs focus:border-slate-400 focus:bg-white focus:outline-none"
                        />
                      )}

                      {field.type === "textarea" && (
                        <textarea
                          rows={2}
                          placeholder={field.placeholder || tr("Enter {details}...", { details: field.label || "details" })}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-xs focus:border-slate-400 focus:bg-white focus:outline-none"
                        />
                      )}

                      {field.type === "select" && (
                        <select className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-xs">
                          <option value="">{tr("Select")}{" "}{field.label || "option"}...</option>
                          {(field.options || []).filter(Boolean).map((opt, oi) => (
                            <option key={oi} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      )}

                      {field.type === "multi_select" && (
                        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                          {(field.options || []).filter(Boolean).map((opt, oi) => (
                            <label key={oi} className="inline-flex items-center gap-1.5 text-[11px] text-slate-700">
                              <input type="checkbox" className="rounded accent-slate-900" />
                              {opt}
                            </label>
                          ))}
                        </div>
                      )}

                      {field.type === "radio" && (
                        <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                          {(field.options || []).filter(Boolean).map((opt, oi) => (
                            <label key={oi} className="inline-flex items-center gap-1.5 text-[11px] text-slate-700">
                              <input type="radio" name={`preview-radio-${idx}`} className="accent-slate-900" />
                              {opt}
                            </label>
                          ))}
                        </div>
                      )}

                      {field.type === "file" && (
                        <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-3.5 py-3 text-slate-500">
                          <UploadCloud className="h-5 w-5 shrink-0 text-slate-400" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-700">{tr("Click to upload document")}</div>
                            <div className="truncate text-[10px] text-slate-400">
                              {field.placeholder || tr("PDF, JPG, or PNG up to 5MB")}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  <button
                    type="button"
                    disabled
                    className="mt-2 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 font-extrabold text-white opacity-80"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {tr("Submit Verification Application (Preview)")}</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      </AdminTabPanel>
      {/* ADD / EDIT SELLER MODAL */}
      {sellerModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingSeller ? tr("Edit Seller") : tr("Add New Seller")}
              </h3>
              <button
                type="button"
                onClick={() => setSellerModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Owner Name *")}</label>
                <input
                  value={sellerForm.name}
                  onChange={(e) => setSellerForm((f) => ({ ...f, name: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Shop Name *")}</label>
                <input
                  value={sellerForm.shop_name}
                  onChange={(e) => setSellerForm((f) => ({ ...f, shop_name: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Seller Type")}</label>
                <select
                  value={sellerForm.seller_type}
                  onChange={(e) => setSellerForm((f) => ({ ...f, seller_type: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                >
                  {SELLER_TYPE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Email *")}</label>
                <input
                  type="email"
                  value={sellerForm.email}
                  onChange={(e) => setSellerForm((f) => ({ ...f, email: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Phone")}</label>
                <input
                  value={sellerForm.phone}
                  onChange={(e) => setSellerForm((f) => ({ ...f, phone: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  {tr("Password")}{" "}{editingSeller ? tr("(leave blank to keep)") : "*"}
                </label>
                <input
                  type="password"
                  value={sellerForm.password}
                  onChange={(e) => setSellerForm((f) => ({ ...f, password: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Commission (%)")}</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={sellerForm.commission_percentage}
                  onChange={(e) =>
                    setSellerForm((f) => ({ ...f, commission_percentage: e.target.value }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-slate-700">{tr("Shop Address")}</label>
                <input
                  value={sellerForm.address}
                  onChange={(e) => setSellerForm((f) => ({ ...f, address: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSellerModalOpen(false)}
                className="h-9 rounded-xl border border-slate-200 px-4 font-bold text-slate-600 cursor-pointer"
              >
                {tr("Cancel")}</button>
              <button
                type="button"
                disabled={saveSellerMutation.isPending}
                onClick={() => saveSellerMutation.mutate()}
                className="h-9 rounded-xl bg-slate-900 px-4 font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {saveSellerMutation.isPending ? tr("Saving...") : tr("Save Seller")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAY SELLER MODAL */}
      {payingSeller && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                {tr("Pay Seller —")}{" "}{payingSeller.name}
              </h3>
              <button
                type="button"
                onClick={() => setPayingSeller(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              {tr("Due to Seller:")}{" "}<strong className="text-slate-900">{payingSeller.admin_to_pay_formatted}</strong>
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
                <label className="mb-1 block font-bold text-slate-700">{tr("Transaction Reference")}</label>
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
                onClick={() => setPayingSeller(null)}
                className="h-9 rounded-xl border border-slate-200 px-4 font-bold text-slate-600 cursor-pointer"
              >
                {tr("Cancel")}</button>
              <button
                type="button"
                disabled={paySellerMutation.isPending}
                onClick={() => paySellerMutation.mutate()}
                className="h-9 rounded-xl bg-emerald-600 px-4 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {paySellerMutation.isPending ? tr("Recording...") : tr("Record Payout")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FIXED FLOATING OPTIONS MENU (NEVER CLIPPED BY TABLE SCROLL) */}
      {openMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpenMenu(null)}
          />
          <div
            style={{ top: openMenu.top, left: openMenu.left }}
            className="fixed z-50 w-48 rounded-xl border border-slate-200 bg-white py-1.5 text-left text-xs shadow-2xl"
          >
            <Link
              href={`/admin/sellers/${openMenu.seller.id}`}
              onClick={() => setOpenMenu(null)}
              className="flex items-center gap-2 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-3.5 w-3.5 text-slate-400" />
              {tr("Profile")}</Link>
            <button
              type="button"
              disabled={openMenu.seller.banned || impersonateSellerMutation.isPending}
              onClick={() => {
                const id = openMenu.seller.id;
                setOpenMenu(null);
                impersonateSellerMutation.mutate(id);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              {tr("Log in as this Seller")}</button>
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                setPayingSeller(s);
                setPayForm({
                  amount: String(s.admin_to_pay || ""),
                  payment_method: "bank_transfer",
                  txn_code: "",
                  payment_details: "",
                });
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <DollarSign className="h-3.5 w-3.5 text-slate-400" />
              {tr("Go to Payment")}</button>
            <Link
              href={`/admin/sellers/${openMenu.seller.id}`}
              onClick={() => setOpenMenu(null)}
              className="flex items-center gap-2 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5 text-slate-400" />
              {tr("Payment History")}</Link>
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                openEditSeller(s);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-slate-400" />
              {tr("Edit")}</button>
            <button
              type="button"
              onClick={async () => {
                const s = openMenu.seller;
                setOpenMenu(null);
                try {
                  await apiClient.post(`/admin/sellers/${s.id}/toggle-ban`);
                  notify.success(s.banned ? tr("Seller unbanned") : tr("Seller banned"));
                  qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                } catch (err) {
                  notify.error(getApiErrorMessage(err));
                }
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-amber-700 hover:bg-amber-50 cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" />
              {openMenu.seller.banned ? tr("Unban this seller") : tr("Ban this seller")}
            </button>
            <button
              type="button"
              onClick={async () => {
                const s = openMenu.seller;
                setOpenMenu(null);
                try {
                  await apiClient.post(`/admin/sellers/${s.id}/toggle-suspicious`);
                  notify.success(
                    s.is_suspicious
                      ? tr("Seller unmarked as suspicious")
                      : tr("Seller marked as suspicious")
                  );
                  qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                } catch (err) {
                  notify.error(getApiErrorMessage(err));
                }
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-amber-700 hover:bg-amber-50 cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {openMenu.seller.is_suspicious ? tr("Unmark suspicious") : tr("Mark as suspicious")}
            </button>
            <div className="my-1 border-t border-slate-100" />
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                if (confirm(tr("Delete seller \"{name}\"?", { name: s.name }))) {
                  deleteSellerMutation.mutate(s.id);
                }
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tr("Delete")}</button>
          </div>
        </>
      )}

      {/* VERIFICATION INFO MODAL */}
      {inspectVerification && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                {tr("Verification Info —")}{" "}{inspectVerification.name}
              </h3>
              <button
                type="button"
                onClick={() => setInspectVerification(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              {(inspectVerification.verification_info || []).map((item, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{item.label}</div>
                  <div className="mt-1 font-semibold text-slate-800 break-all">
                    {Array.isArray(item.value) ? item.value.join(", ") : String(item.value ?? "—")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
