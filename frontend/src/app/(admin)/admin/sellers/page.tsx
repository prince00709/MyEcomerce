"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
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
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Layers,
  Loader2,
  LogIn,
  MoreVertical,
  Percent,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  UploadCloud,
  Wallet,
} from "lucide-react";
import {
  AdminPageHeader,
  AdminQueryError,
  AdminSegmentedFilter,
  StatStrip,
  ViewModeSwitcher,
  type AdminViewMode,
} from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { baseCurrencyCode, baseCurrencySymbol } from "@/lib/currency";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import { TableSkeleton } from "@/components/skeletons";
import { tr } from "@/lib/i18n";
import type { ApiResponse } from "@/types";

type PrimaryTab = "directory" | "payouts" | "commission" | "verification-form";
type DirectorySubView = "all" | "applied" | "rating-followers";
type PayoutSubView = "requests" | "history";
type CommissionSubView = "global" | "seller" | "seller-type" | "category";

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
  {
    value: "retail_shop",
    get label() {
      return tr("Retail Store");
    },
    cls: "bg-[var(--admin-raised)] text-[var(--admin-ink)] border-[var(--admin-line)]",
  },
  {
    value: "wholesaler",
    get label() {
      return tr("Wholesale Supplier");
    },
    cls: "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25",
  },
  {
    value: "oem_distributor",
    get label() {
      return tr("Authorized Distributor");
    },
    cls: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
  },
  {
    value: "aftermarket",
    get label() {
      return tr("Specialty Merchant");
    },
    cls: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  },
  {
    value: "workshop_supplier",
    get label() {
      return tr("B2B / Enterprise Vendor");
    },
    cls: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
];

function getSellerTypeMeta(type?: string) {
  return (
    SELLER_TYPE_OPTIONS.find((t) => t.value === type) || {
      value: type || "retail_shop",
      label: tr("Retail Store"),
      cls: "bg-[var(--admin-raised)] text-[var(--admin-ink)] border-[var(--admin-line)]",
    }
  );
}

const STANDARD_KYC_PRESET: VerificationField[] = [
  {
    type: "text",
    get label() {
      return tr("Legal Business / Store Name");
    },
    get placeholder() {
      return tr("e.g., Horizon Modern Retail Ltd.");
    },
    required: true,
  },
  {
    type: "text",
    get label() {
      return tr("Trade License / Registration Number");
    },
    get placeholder() {
      return tr("Official business registration or trade license ID");
    },
    required: true,
  },
  {
    type: "text",
    get label() {
      return tr("Tax / VAT / BIN Registration Number");
    },
    get placeholder() {
      return tr("Enter registered tax ID (if applicable)");
    },
    required: false,
  },
  {
    type: "select",
    get label() {
      return tr("Seller Business Type");
    },
    required: true,
    options: [
      "Retail Store",
      "Wholesale Supplier",
      "Authorized Distributor",
      "Specialty Merchant",
      "B2B / Enterprise Vendor",
    ],
  },
  {
    type: "file",
    get label() {
      return tr("Trade License / Business Registration Document");
    },
    get placeholder() {
      return tr("Upload PDF or clear scan of valid license");
    },
    required: true,
  },
  {
    type: "file",
    get label() {
      return tr("Bank Account Verification Letter");
    },
    get placeholder() {
      return tr("Official bank account proof for settlements");
    },
    required: true,
  },
  {
    type: "textarea",
    get label() {
      return tr("Warehouse / Business Address & Product Categories");
    },
    get placeholder() {
      return tr("Primary fulfillment city, warehouse address, and core catalog categories");
    },
    required: false,
  },
];

const AVATAR_PALETTES = [
  "bg-indigo-600 text-white",
  "bg-emerald-600 text-white",
  "bg-violet-600 text-white",
  "bg-amber-600 text-white",
  "bg-sky-600 text-white",
  "bg-rose-600 text-white",
  "bg-teal-600 text-white",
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
        className={`flex shrink-0 items-center justify-center overflow-hidden border border-[var(--admin-line)] bg-[var(--admin-card)] ${sizeCls}`}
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

function resolveTabState(rawTab: string): {
  primary: PrimaryTab;
  dirView?: DirectorySubView;
  payoutView?: PayoutSubView;
  commView?: CommissionSubView;
} {
  switch (rawTab) {
    case "applied":
      return { primary: "directory", dirView: "applied" };
    case "rating-followers":
      return { primary: "directory", dirView: "rating-followers" };
    case "payout-requests":
      return { primary: "payouts", payoutView: "requests" };
    case "payouts":
      return { primary: "payouts", payoutView: "requests" };
    case "commission":
      return { primary: "commission", commView: "global" };
    case "seller-commission":
      return { primary: "commission", commView: "seller" };
    case "seller-type-commission":
      return { primary: "commission", commView: "seller-type" };
    case "category-commission":
      return { primary: "commission", commView: "category" };
    case "verification-form":
      return { primary: "verification-form" };
    default:
      return { primary: "directory", dirView: "all" };
  }
}

export default function AdminSellersPage() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") || "all";
  const resolved = useMemo(() => resolveTabState(rawTab), [rawTab]);
  const primaryTab = resolved.primary;

  // Sub-views inside the 4 primary tabs
  const [dirView, setDirView] = useState<DirectorySubView>(resolved.dirView || "all");
  const [payoutView, setPayoutView] = useState<PayoutSubView>(resolved.payoutView || "requests");
  const [commView, setCommView] = useState<CommissionSubView>(resolved.commView || "global");

  useEffect(() => {
    if (resolved.dirView) setDirView(resolved.dirView);
    if (resolved.payoutView) setPayoutView(resolved.payoutView);
    if (resolved.commView) setCommView(resolved.commView);
  }, [resolved]);

  // Directory filters & view
  const [viewMode, setViewMode] = useState<AdminViewMode>("list");
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sellerTypeFilter, setSellerTypeFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openMenu, setOpenMenu] = useState<{
    seller: AdminSellerRow;
    top: number;
    left: number;
  } | null>(null);

  // Payouts & Commission filters
  const [payoutSearch, setPayoutSearch] = useState("");
  const [requestStatusFilter, setRequestStatusFilter] = useState<"all" | "pending" | "paid">("all");
  const [sellerCommSearch, setSellerCommSearch] = useState("");
  const [catSearch, setCatSearch] = useState("");

  // Add/Edit Seller modal
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [editingSeller, setEditingSeller] = useState<AdminSellerRow | null>(null);
  const [showSellerPwd, setShowSellerPwd] = useState(false);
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
  const [ratingEdits, setRatingEdits] = useState<
    Record<number, { rating: string; custom_followers: string }>
  >({});
  const [sellerCommEdits, setSellerCommEdits] = useState<Record<number, string>>({});
  const [catCommEdits, setCatCommEdits] = useState<Record<number, string>>({});

  // Global commission form
  const [commForm, setCommForm] = useState({
    vendor_commission_activation: true,
    seller_commission_type: "fixed_rate" as
      | "fixed_rate"
      | "seller_based"
      | "seller_type_based"
      | "category_based",
    vendor_commission: "20",
    seller_min_withdraw_amount: "0",
  });
  const [typeRatesDraft, setTypeRatesDraft] = useState<Record<string, string>>({});
  const [syncTypeRatesToShops, setSyncTypeRatesToShops] = useState(true);

  // Verification form builder
  const [formFields, setFormFields] = useState<VerificationField[]>([]);

  // Queries
  const sellerQueryTab = primaryTab === "directory" && dirView === "applied" ? "applied" : "all";

  const {
    data: sellers = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<AdminSellerRow[]>({
    queryKey: [
      "admin-sellers",
      sellerQueryTab,
      search,
      verifiedFilter,
      statusFilter,
      sellerTypeFilter,
    ],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<AdminSellerRow[]>>("/admin/sellers", {
        params: {
          tab: sellerQueryTab,
          search: search || undefined,
          verified: verifiedFilter || undefined,
          status_filter: statusFilter || undefined,
          seller_type: sellerTypeFilter || undefined,
        },
      });
      return res.data.data || [];
    },
  });

  const { data: appliedSellers = [] } = useQuery<AdminSellerRow[]>({
    queryKey: ["admin-sellers-applied-count"],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<AdminSellerRow[]>>("/admin/sellers", {
        params: { tab: "applied" },
      });
      return res.data.data || [];
    },
  });

  const { data: payouts = [], isLoading: payoutsLoading } = useQuery<PayoutRow[]>({
    queryKey: ["admin-seller-payouts", payoutSearch],
    enabled: primaryTab === "payouts",
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<PayoutRow[]>>("/admin/sellers/payouts", {
        params: { search: payoutSearch || undefined },
      });
      return res.data.data || [];
    },
  });

  const { data: withdrawRequests = [], isLoading: requestsLoading } = useQuery<
    WithdrawRequestRow[]
  >({
    queryKey: ["admin-payout-requests"],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<WithdrawRequestRow[]>>("/admin/payout-requests");
      return res.data.data || [];
    },
  });

  const { data: commissionSettings } = useQuery({
    queryKey: ["admin-seller-commission-settings"],
    enabled: primaryTab === "commission",
    queryFn: async () => {
      const res = await apiClient.get<
        ApiResponse<{
          vendor_commission_activation: boolean;
          seller_commission_type:
            | "fixed_rate"
            | "seller_based"
            | "seller_type_based"
            | "category_based";
          vendor_commission: number;
          seller_min_withdraw_amount: number;
        }>
      >("/admin/sellers/commission-settings");
      return res.data.data;
    },
  });

  const { data: sellerTypeCommissionsData, isLoading: sellerTypeCommLoading } = useQuery({
    queryKey: ["admin-seller-type-commissions"],
    enabled: primaryTab === "commission" && commView === "seller-type",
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
    enabled: primaryTab === "commission" && commView === "category",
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
    enabled: primaryTab === "verification-form",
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
      if (!sellerForm.name.trim()) throw new Error(tr("Owner name is required"));
      if (!sellerForm.shop_name.trim()) throw new Error(tr("Shop name is required"));
      if (!sellerForm.email.trim()) throw new Error(tr("Email address is required"));
      if (!editingSeller && sellerForm.password.length < 6) {
        throw new Error(tr("Password must be at least 6 characters"));
      }
      const payload = {
        ...sellerForm,
        commission_percentage:
          sellerForm.commission_percentage !== ""
            ? Number(sellerForm.commission_percentage)
            : null,
      };
      if (editingSeller) {
        return apiClient.put(`/admin/sellers/${editingSeller.id}`, payload);
      }
      return apiClient.post("/admin/sellers", payload);
    },
    onSuccess: async (res) => {
      setSellerModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers-applied-count"] });
      await notifySuccess(res.data?.message || tr("Seller saved successfully"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const deleteSellerMutation = useMutation({
    mutationFn: async (id: number) => apiClient.delete(`/admin/sellers/${id}`),
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers-applied-count"] });
      await notifySuccess(tr("Seller deleted"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const impersonateSellerMutation = useMutation({
    mutationFn: async (id: number) => apiClient.post(`/admin/sellers/${id}/impersonate`),
    onSuccess: async (res) => {
      await notifySuccess(res.data?.message || tr("Switching to seller portal..."));
      await qc.cancelQueries();
      qc.clear();
      window.location.assign(res.data?.data?.redirect || "/seller/dashboard");
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to login as seller"))),
  });

  const bulkActionMutation = useMutation({
    mutationFn: async (
      action: "verify" | "unverify" | "ban" | "unban" | "suspicious" | "delete"
    ) => apiClient.post("/admin/sellers/bulk-action", { action, ids: selectedIds }),
    onSuccess: async (res) => {
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers-applied-count"] });
      await notifySuccess(res.data?.message || tr("Bulk action applied"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const paySellerMutation = useMutation({
    mutationFn: async () => {
      if (!payingSeller) return;
      const amt = Number(payForm.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        throw new Error(tr("Please enter a valid payout amount greater than 0"));
      }
      return apiClient.post(`/admin/sellers/${payingSeller.id}/pay`, {
        amount: amt,
        payment_method: payForm.payment_method,
        txn_code: payForm.txn_code || undefined,
        payment_details: payForm.payment_details || undefined,
      });
    },
    onSuccess: async () => {
      setPayingSeller(null);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      qc.invalidateQueries({ queryKey: ["admin-seller-payouts"] });
      await notifySuccess(tr("Payout recorded successfully"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const saveCommissionSettingsMutation = useMutation({
    mutationFn: async () =>
      apiClient.post("/admin/sellers/commission-settings", {
        vendor_commission_activation: commForm.vendor_commission_activation,
        seller_commission_type: commForm.seller_commission_type,
        vendor_commission: Number(commForm.vendor_commission || 0),
        seller_min_withdraw_amount: Number(commForm.seller_min_withdraw_amount || 0),
      }),
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ["admin-seller-commission-settings"] });
      qc.invalidateQueries({ queryKey: ["admin-seller-type-commissions"] });
      await notifySuccess(tr("Commission settings saved"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const saveSellerTypeCommissionsMutation = useMutation({
    mutationFn: async (payload: { rates: Record<string, number>; sync_to_shops: boolean }) => {
      const res = await apiClient.post("/admin/sellers/seller-type-commissions", payload);
      return res.data;
    },
    onSuccess: async (res) => {
      qc.invalidateQueries({ queryKey: ["admin-seller-type-commissions"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      await notifySuccess(res.message || tr("Seller type commissions saved"));
    },
    onError: (e) => void notifyError(getApiErrorMessage(e)),
  });

  const saveVerificationFormMutation = useMutation({
    mutationFn: async () =>
      apiClient.post("/admin/sellers/verification-form", { fields: formFields }),
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ["admin-seller-verification-form"] });
      await notifySuccess(tr("Seller verification form saved"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  // Confirmed action wrappers (100% SweetAlert2)
  const handleImpersonateSeller = async (s: AdminSellerRow) => {
    const ok = await confirmAction({
      title: tr("Sign in as {name}?", { name: s.name }),
      text: tr(
        "You will enter the Seller Portal as this shop owner with a Return to Admin banner at the top."
      ),
      confirmButtonText: tr("Login as Seller"),
      icon: "question",
    });
    if (!ok) return;
    impersonateSellerMutation.mutate(s.id);
  };

  const handleToggleVerify = async (s: AdminSellerRow) => {
    const ok = await confirmAction({
      title: s.verification_status
        ? tr("Remove verification from {name}?", { name: s.name })
        : tr("Approve verification for {name}?", { name: s.name }),
      text: s.verification_status
        ? tr("This shop will lose its verified badge until re-approved.")
        : tr("This marks the seller as Admin-Verified across the storefront."),
      confirmButtonText: s.verification_status ? tr("Unverify") : tr("Verify Seller"),
      icon: "question",
      danger: s.verification_status,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/sellers/${s.id}/verify`);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers-applied-count"] });
      if (inspectVerification?.id === s.id) {
        setInspectVerification((prev) =>
          prev ? { ...prev, verification_status: !prev.verification_status } : null
        );
      }
      await notifySuccess(tr("Verification approval updated"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleApproveRegistration = async (s: AdminSellerRow) => {
    const ok = await confirmAction({
      title: tr("Approve seller application for {name}?", { name: s.name }),
      text: tr("This activates the shop and allows the seller to list products."),
      confirmButtonText: tr("Approve Shop"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/sellers/${s.id}/approve-registration`, { approved: true });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers-applied-count"] });
      await notifySuccess(tr("Seller application approved"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleToggleBan = async (s: AdminSellerRow) => {
    const ok = await confirmAction({
      title: s.banned
        ? tr("Unban seller {name}?", { name: s.name })
        : tr("Ban seller {name}?", { name: s.name }),
      text: s.banned
        ? tr("This restores seller portal login and storefront operations.")
        : tr("Banned sellers cannot access their portal or receive new orders."),
      confirmButtonText: s.banned ? tr("Unban") : tr("Yes, Ban"),
      icon: "warning",
      danger: !s.banned,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/sellers/${s.id}/toggle-ban`);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      await notifySuccess(s.banned ? tr("Seller unbanned") : tr("Seller banned"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleToggleSuspicious = async (s: AdminSellerRow) => {
    const ok = await confirmAction({
      title: s.is_suspicious
        ? tr("Clear suspicious flag on {name}?", { name: s.name })
        : tr("Flag {name} as suspicious?", { name: s.name }),
      text: s.is_suspicious
        ? tr("The seller will return to Regular status.")
        : tr("This highlights the shop for closer order and payout review."),
      confirmButtonText: s.is_suspicious ? tr("Clear Flag") : tr("Mark Suspicious"),
      icon: "warning",
      danger: !s.is_suspicious,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/sellers/${s.id}/toggle-suspicious`);
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      await notifySuccess(
        s.is_suspicious ? tr("Seller unmarked as suspicious") : tr("Seller marked as suspicious")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDeleteSeller = async (s: AdminSellerRow) => {
    const ok = await confirmAction({
      title: tr("Delete seller {name}?", { name: s.name }),
      text: tr("This permanently deletes the seller profile and shop record."),
      confirmButtonText: tr("Delete Permanently"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    deleteSellerMutation.mutate(s.id);
  };

  const handleBulkAction = async (
    act: "verify" | "unverify" | "ban" | "unban" | "suspicious" | "delete"
  ) => {
    const labelMap: Record<typeof act, string> = {
      verify: tr("Verify"),
      unverify: tr("Unverify"),
      suspicious: tr("Mark as Suspicious"),
      ban: tr("Ban"),
      unban: tr("Unban"),
      delete: tr("Delete"),
    };
    const isDanger = act === "delete" || act === "ban" || act === "unverify";
    const ok = await confirmAction({
      title: tr("{action} {count} selected seller(s)?", {
        action: labelMap[act],
        count: selectedIds.length,
      }),
      text:
        act === "delete"
          ? tr("Selected seller records will be permanently removed.")
          : tr("This bulk action will immediately update all selected shops."),
      confirmButtonText: labelMap[act],
      icon: isDanger ? "warning" : "question",
      danger: isDanger,
    });
    if (!ok) return;
    bulkActionMutation.mutate(act);
  };

  const handleSaveSellerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: editingSeller ? tr("Update seller details?") : tr("Create new seller shop?"),
      text: `${sellerForm.shop_name || sellerForm.name} (${sellerForm.email})`,
      confirmButtonText: editingSeller ? tr("Save Changes") : tr("Create Seller"),
      icon: "question",
    });
    if (!ok) return;
    saveSellerMutation.mutate();
  };

  const handleRecordPayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingSeller) return;
    const ok = await confirmAction({
      title: tr("Record payout for {name}?", { name: payingSeller.name }),
      text: `${baseCurrencySymbol()} ${payForm.amount || "0"} via ${payForm.payment_method.replace(/_/g, " ")}`,
      confirmButtonText: tr("Confirm Payout"),
      icon: "question",
    });
    if (!ok) return;
    paySellerMutation.mutate();
  };

  const handleApproveWithdrawRequest = async (w: WithdrawRequestRow) => {
    const ok = await confirmAction({
      title: tr("Approve & pay withdrawal #{id}?", { id: w.id }),
      text: `${w.seller_name} — ${w.amount_formatted}`,
      confirmButtonText: tr("Approve & Pay"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/payout-requests/${w.id}/approve`);
      qc.invalidateQueries({ queryKey: ["admin-payout-requests"] });
      qc.invalidateQueries({ queryKey: ["admin-seller-payouts"] });
      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
      await notifySuccess(tr("Payout request approved & paid"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const openAddSeller = () => {
    setEditingSeller(null);
    setShowSellerPwd(false);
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
    setShowSellerPwd(false);
    setSellerForm({
      name: s.owner_name || "",
      email: s.email || "",
      password: "",
      phone: s.phone || "",
      shop_name: s.name || "",
      seller_type: s.seller_type || "retail_shop",
      address: s.address || "",
      commission_percentage:
        s.commission_percentage !== null && s.commission_percentage !== undefined
          ? String(s.commission_percentage)
          : "",
    });
    setSellerModalOpen(true);
  };

  const openPayModal = (s: AdminSellerRow) => {
    setPayingSeller(s);
    setPayForm({
      amount: String(s.admin_to_pay || ""),
      payment_method: "bank_transfer",
      txn_code: "",
      payment_details: "",
    });
  };

  // Exports & Print
  const handleExportSellersCsv = () => {
    const target =
      selectedIds.length > 0 ? sellers.filter((s) => selectedIds.includes(s.id)) : sellers;
    if (target.length === 0) {
      void notifyError(tr("No sellers available to export."));
      return;
    }
    downloadCsv(
      `sellers-directory-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        tr("ID"),
        tr("Shop Name"),
        tr("Owner"),
        tr("Seller Type"),
        tr("Email"),
        tr("Phone"),
        tr("Products"),
        tr("Due to Seller"),
        tr("Rating"),
        tr("Followers"),
        tr("Verified"),
        tr("Status"),
      ],
      target.map((s) => [
        s.id,
        s.name,
        s.owner_name || "",
        getSellerTypeMeta(s.seller_type).label,
        s.email || "",
        s.phone || "",
        s.products_count,
        s.admin_to_pay_formatted,
        s.rating.toFixed(1),
        s.total_followers,
        s.verification_status ? "Verified" : "Pending",
        s.banned ? "Banned" : s.is_suspicious ? "Suspicious" : "Regular",
      ])
    );
    void notifySuccess(tr("Exported {count} seller record(s) to CSV", { count: target.length }));
  };

  const handlePrintSellers = () => {
    const target =
      selectedIds.length > 0 ? sellers.filter((s) => selectedIds.includes(s.id)) : sellers;
    if (target.length === 0) {
      void notifyError(tr("No sellers available to print."));
      return;
    }
    printTableReport({
      title:
        dirView === "applied"
          ? tr("Pending Seller Applications Report")
          : tr("Marketplace Sellers Directory Report"),
      subtitle: tr("Shop accounts, verification status, product volume, and settlement balances"),
      landscape: true,
      kpis: [
        { label: tr("Shops Listed"), value: target.length },
        {
          label: tr("Verified"),
          value: target.filter((s) => s.verification_status).length,
        },
        {
          label: tr("Total Products"),
          value: target.reduce((acc, s) => acc + (s.products_count || 0), 0),
        },
        {
          label: tr("Due to Sellers"),
          value: `${baseCurrencySymbol()} ${target
            .reduce((acc, s) => acc + Number(s.admin_to_pay || 0), 0)
            .toFixed(2)}`,
        },
      ],
      headers: [
        tr("Shop"),
        tr("Owner"),
        tr("Type"),
        tr("Contact"),
        tr("Products"),
        tr("Due"),
        tr("Verification"),
        tr("Status"),
      ],
      rows: target.map((s) => [
        s.name,
        s.owner_name || "—",
        getSellerTypeMeta(s.seller_type).label,
        [s.phone, s.email].filter(Boolean).join(" · ") || "—",
        s.products_count,
        s.admin_to_pay_formatted,
        s.verification_status ? tr("Verified") : tr("Pending"),
        s.banned ? tr("Banned") : s.is_suspicious ? tr("Suspicious") : tr("Regular"),
      ]),
    });
  };

  const handleExportPayoutsCsv = () => {
    if (payoutView === "requests") {
      if (filteredWithdrawRequests.length === 0) {
        void notifyError(tr("No payout requests to export."));
        return;
      }
      downloadCsv(
        `seller-payout-requests-${new Date().toISOString().slice(0, 10)}.csv`,
        [tr("ID"), tr("Seller"), tr("Requested Amount"), tr("Message"), tr("Status"), tr("Date")],
        filteredWithdrawRequests.map((w) => [
          w.id,
          w.seller_name,
          w.amount_formatted,
          w.message || "",
          w.status === 1 ? "Paid" : "Pending",
          w.created_at || "",
        ])
      );
      void notifySuccess(
        tr("Exported {count} payout request(s) to CSV", { count: filteredWithdrawRequests.length })
      );
    } else {
      if (payouts.length === 0) {
        void notifyError(tr("No payout history records to export."));
        return;
      }
      downloadCsv(
        `seller-payout-history-${new Date().toISOString().slice(0, 10)}.csv`,
        [tr("ID"), tr("Date"), tr("Shop"), tr("Seller"), tr("Amount"), tr("Method"), tr("TXN")],
        payouts.map((p) => [
          p.id,
          p.created_at_formatted,
          p.shop_name,
          p.seller_name,
          p.amount_formatted,
          p.payment_method.replace(/_/g, " "),
          p.txn_code || "",
        ])
      );
      void notifySuccess(tr("Exported {count} payout record(s) to CSV", { count: payouts.length }));
    }
  };

  // Derived metrics & filtered views
  const verifiedCount = useMemo(
    () => sellers.filter((s) => s.verification_status).length,
    [sellers]
  );
  const pendingPayoutsCount = useMemo(
    () => withdrawRequests.filter((p) => p.status !== 1).length,
    [withdrawRequests]
  );
  const totalPayable = useMemo(
    () => sellers.reduce((acc, s) => acc + Number(s.admin_to_pay || 0), 0),
    [sellers]
  );
  const hasDirFilters = Boolean(search || verifiedFilter || statusFilter || sellerTypeFilter);

  const filteredWithdrawRequests = useMemo(() => {
    const q = payoutSearch.trim().toLowerCase();
    return withdrawRequests.filter((w) => {
      if (requestStatusFilter === "pending" && w.status === 1) return false;
      if (requestStatusFilter === "paid" && w.status !== 1) return false;
      if (q) {
        const hay = `${w.id} ${w.seller_name} ${w.message || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [withdrawRequests, requestStatusFilter, payoutSearch]);

  const filteredSellerCommRows = useMemo(() => {
    const q = sellerCommSearch.trim().toLowerCase();
    if (!q) return sellers;
    return sellers.filter((s) =>
      `${s.name} ${s.owner_name || ""} ${s.email || ""}`.toLowerCase().includes(q)
    );
  }, [sellers, sellerCommSearch]);

  const commissionModeLabel = useMemo(() => {
    switch (commissionSettings?.seller_commission_type) {
      case "seller_based":
        return tr("Seller Based");
      case "seller_type_based":
        return tr("Seller Type Based");
      case "category_based":
        return tr("Category Based");
      default:
        return tr("Fixed Rate");
    }
  }, [commissionSettings?.seller_commission_type]);

  if (isLoading && primaryTab === "directory") {
    return <TableSkeleton rows={6} />;
  }

  if (isError && primaryTab === "directory") {
    return (
      <AdminQueryError
        title={tr("Could not load sellers")}
        message={getApiErrorMessage(
          error,
          tr("The seller list did not load. Retry to fetch the current shops.")
        )}
        onRetry={() => void refetch()}
      />
    );
  }

  const headerMeta: Record<PrimaryTab, { title: string; subtitle: string; badge: string }> = {
    directory: {
      title: tr("Sellers Directory"),
      subtitle: tr(
        "Manage merchant shops, review pending applications, tune ratings & followers, and handle verification approvals"
      ),
      badge: tr("{sellers} shops", { sellers: sellers.length }),
    },
    payouts: {
      title: tr("Seller Payouts & Requests"),
      subtitle: tr(
        "Approve incoming seller withdrawal requests and audit completed marketplace settlements"
      ),
      badge:
        pendingPayoutsCount > 0
          ? tr("{count} pending", { count: pendingPayoutsCount })
          : tr("{count} settlements", { count: payouts.length }),
    },
    commission: {
      title: tr("Marketplace Commissions"),
      subtitle: tr(
        "Configure global vendor commission policy or set granular rates by seller, business type, or product category"
      ),
      badge: commissionModeLabel,
    },
    "verification-form": {
      title: tr("Seller Verification Form (KYC)"),
      subtitle: tr(
        "Customize the onboarding fields and compliance documents merchants submit during shop verification"
      ),
      badge: tr("{count} fields", { count: formFields.length }),
    },
  };

  const activeHeader = headerMeta[primaryTab];

  return (
    <div className="space-y-5 pb-16">
      <AdminPageHeader
        title={activeHeader.title}
        subtitle={activeHeader.subtitle}
        badge={activeHeader.badge}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {primaryTab === "directory" && dirView !== "rating-followers" && (
              <ViewModeSwitcher
                value={viewMode}
                onChange={setViewMode}
                modes={["list", "card", "kanban", "compact"]}
              />
            )}
            {primaryTab === "directory" && (
              <>
                <button
                  type="button"
                  onClick={handlePrintSellers}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.97]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{tr("Print")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportSellersCsv}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.97]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{tr("Export CSV")}</span>
                </button>
              </>
            )}
            {primaryTab === "payouts" && (
              <button
                type="button"
                onClick={handleExportPayoutsCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.97]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{tr("Export CSV")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddSeller}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-2xs transition cursor-pointer active:scale-[0.97]"
            >
              <Plus className="h-4 w-4" />
              {tr("Add New Seller")}
            </button>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Total Shops"), value: sellers.length },
          { label: tr("Verified Sellers"), value: verifiedCount, tone: "success" },
          {
            label: tr("Pending Payout Requests"),
            value: pendingPayoutsCount,
            tone: pendingPayoutsCount > 0 ? "warning" : "default",
          },
          {
            label: tr("Due to Sellers"),
            value: `${baseCurrencySymbol()} ${totalPayable.toFixed(2)}`,
          },
        ]}
      />

      <AdminTabPanel tabKey={primaryTab} className="space-y-5">
        {/* ================================================================ */}
        {/* TAB 1: SELLERS DIRECTORY (All · Pending Applications · Ratings)  */}
        {/* ================================================================ */}
        {primaryTab === "directory" && (
          <div className="space-y-4">
            {/* Sub-view Bar + Filters */}
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <AdminSegmentedFilter
                  value={dirView}
                  onChange={(id) => {
                    setDirView(id as DirectorySubView);
                    setSelectedIds([]);
                  }}
                  options={[
                    { id: "all", label: tr("All Sellers"), count: sellers.length },
                    {
                      id: "applied",
                      label: tr("Pending Applications"),
                      count: appliedSellers.length,
                    },
                    { id: "rating-followers", label: tr("Ratings & Followers") },
                  ]}
                />

                <div className="relative min-w-[230px] flex-1 max-w-sm">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={tr("Search shop name, owner, email, or phone...")}
                    className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-9 pe-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
              </div>

              {dirView !== "rating-followers" && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--admin-line)] pt-3">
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
                      void handleBulkAction(act);
                    }}
                    className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] disabled:opacity-50"
                  >
                    <option value="">
                      {tr("Bulk Action")}
                      {selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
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
                    className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
                  >
                    <option value="">{tr("All Verification")}</option>
                    <option value="1">{tr("Verified")}</option>
                    <option value="0">{tr("Unverified")}</option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
                  >
                    <option value="">{tr("All Statuses")}</option>
                    <option value="regular">{tr("Regular")}</option>
                    <option value="suspicious">{tr("Suspicious")}</option>
                    <option value="banned">{tr("Banned")}</option>
                  </select>

                  <select
                    value={sellerTypeFilter}
                    onChange={(e) => setSellerTypeFilter(e.target.value)}
                    className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
                  >
                    <option value="">{tr("All Seller Types")}</option>
                    {SELLER_TYPE_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>

                  {hasDirFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setVerifiedFilter("");
                        setStatusFilter("");
                        setSellerTypeFilter("");
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-muted)] transition hover:text-[var(--admin-ink)] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {tr("Reset")}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* SUB-VIEW 1C: RATINGS & FOLLOWERS */}
            {dirView === "rating-followers" ? (
              <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                      <tr>
                        <th className="px-4 py-3.5">{tr("Shop")}</th>
                        <th className="px-4 py-3.5">{tr("Rating (0–5)")}</th>
                        <th className="px-4 py-3.5">{tr("Real Followers")}</th>
                        <th className="px-4 py-3.5">{tr("Custom Followers")}</th>
                        <th className="px-4 py-3.5">{tr("Total Displayed")}</th>
                        <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--admin-line)]">
                      {sellers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-12 text-center text-[var(--admin-muted)]"
                          >
                            {tr("No sellers match your search.")}
                          </td>
                        </tr>
                      ) : (
                        sellers.map((s) => {
                          const edit = ratingEdits[s.id] ?? {
                            rating: String(s.rating ?? 0),
                            custom_followers: String(s.custom_followers ?? 0),
                          };
                          return (
                            <tr
                              key={s.id}
                              className="transition hover:bg-[var(--admin-raised)]/50"
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  <SellerAvatar src={s.logo} name={s.name} size="sm" />
                                  <div>
                                    <div className="font-extrabold text-[var(--admin-ink)]">
                                      {s.name}
                                    </div>
                                    <div className="text-[10px] text-[var(--admin-muted)]">
                                      {s.owner_name || s.email || "—"}
                                    </div>
                                  </div>
                                </div>
                              </td>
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
                                    className="h-8 w-20 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2 text-xs font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                                  />
                                </div>
                              </td>
                              <td className="px-4 py-3 font-bold tabular-nums text-[var(--admin-muted)]">
                                {s.followers_count}
                              </td>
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
                                  className="h-8 w-28 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2 text-xs font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                                />
                              </td>
                              <td className="px-4 py-3 font-extrabold tabular-nums text-[var(--admin-accent-strong)]">
                                {s.followers_count + Number(edit.custom_followers || 0)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await confirmAction({
                                      title: tr("Update rating & followers for {name}?", {
                                        name: s.name,
                                      }),
                                      text: tr("Rating: {rating} · Custom Followers: {followers}", {
                                        rating: edit.rating,
                                        followers: edit.custom_followers,
                                      }),
                                      confirmButtonText: tr("Save"),
                                      icon: "question",
                                    });
                                    if (!ok) return;
                                    try {
                                      await apiClient.post(
                                        `/admin/sellers/${s.id}/rating-followers`,
                                        {
                                          rating: Number(edit.rating || 0),
                                          custom_followers: Number(edit.custom_followers || 0),
                                        }
                                      );
                                      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                                      await notifySuccess(tr("Updated {name}", { name: s.name }));
                                    } catch (err) {
                                      await notifyError(getApiErrorMessage(err));
                                    }
                                  }}
                                  className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[11px] font-bold cursor-pointer active:scale-[0.97]"
                                >
                                  <Save className="h-3 w-3" /> {tr("Save")}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : sellers.length === 0 ? (
              <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] p-12 text-center text-xs text-[var(--admin-muted)]">
                {dirView === "applied"
                  ? tr("No pending seller applications.")
                  : tr("No sellers found matching your filters.")}
              </div>
            ) : viewMode === "list" ? (
              /* LIST / TABLE VIEW */
              <div className="admin-card overflow-visible rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                      <tr>
                        <th className="w-10 px-3 py-3.5">
                          <input
                            type="checkbox"
                            checked={sellers.length > 0 && selectedIds.length === sellers.length}
                            onChange={(e) =>
                              setSelectedIds(e.target.checked ? sellers.map((s) => s.id) : [])
                            }
                            className="h-3.5 w-3.5 rounded accent-[var(--admin-accent-strong)] cursor-pointer"
                          />
                        </th>
                        <th className="px-3 py-3.5">{tr("Shop & Type")}</th>
                        <th className="px-3 py-3.5">{tr("Contact")}</th>
                        <th className="px-3 py-3.5">{tr("Status")}</th>
                        <th className="px-3 py-3.5">{tr("Products")}</th>
                        <th className="px-3 py-3.5">{tr("Due to Seller")}</th>
                        <th className="px-3 py-3.5">{tr("Email")}</th>
                        <th className="px-3 py-3.5">{tr("Verification")}</th>
                        <th className="px-3 py-3.5">{tr("Approved")}</th>
                        <th className="px-4 py-3.5 text-right">{tr("Actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--admin-line)]">
                      {sellers.map((s) => {
                        const menuOpen = openMenu?.seller.id === s.id;
                        return (
                          <tr
                            key={s.id}
                            className={`transition hover:bg-[var(--admin-raised)]/55 ${
                              s.banned
                                ? "bg-rose-500/5"
                                : s.is_suspicious
                                ? "bg-amber-500/5"
                                : ""
                            }`}
                          >
                            <td className="px-3 py-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(s.id)}
                                onChange={(e) =>
                                  setSelectedIds((prev) =>
                                    e.target.checked
                                      ? [...prev, s.id]
                                      : prev.filter((x) => x !== s.id)
                                  )
                                }
                                className="h-3.5 w-3.5 rounded accent-[var(--admin-accent-strong)] cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2.5">
                                <SellerAvatar src={s.logo} name={s.name} size="md" />
                                <div className="min-w-0">
                                  <Link
                                    href={`/admin/sellers/${s.id}`}
                                    className="font-extrabold text-[var(--admin-ink)] hover:text-[var(--admin-accent-strong)] hover:underline"
                                  >
                                    {s.name}
                                  </Link>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] text-[var(--admin-muted)]">
                                      {s.owner_name || "—"}
                                    </span>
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
                            <td className="px-3 py-3">
                              <div className="tabular-nums font-semibold text-[var(--admin-ink)]">
                                {s.phone || "—"}
                              </div>
                              <div className="text-[11px] text-[var(--admin-muted)]">
                                {s.email || "—"}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              {s.banned ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600 dark:text-rose-400 border border-rose-500/25">
                                  <Ban className="h-3 w-3" /> {tr("Banned")}
                                </span>
                              ) : s.is_suspicious ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300 border border-amber-500/25">
                                  <AlertTriangle className="h-3 w-3" /> {tr("Suspicious")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                                  <CheckCircle2 className="h-3 w-3" /> {tr("Regular")}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 font-bold tabular-nums text-[var(--admin-ink)]">
                              {s.products_count}
                            </td>
                            <td className="px-3 py-3 font-extrabold tabular-nums text-[var(--admin-ink)]">
                              {s.admin_to_pay_formatted}
                            </td>
                            <td className="px-3 py-3">
                              {s.email_verified ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                                  <BadgeCheck className="h-3 w-3" />
                                  {tr("Verified")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-raised)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                                  <Clock className="h-3 w-3" />
                                  {tr("Pending")}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex flex-col items-start gap-1">
                                {s.verification_status ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                                    <ShieldCheck className="h-3 w-3" />
                                    {tr("Verified")}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300 border border-amber-500/25">
                                    <Clock className="h-3 w-3" />
                                    {tr("Pending")}
                                  </span>
                                )}
                                {s.verification_info && s.verification_info.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setInspectVerification(s)}
                                    className="text-[10px] font-bold text-[var(--admin-accent-strong)] hover:underline cursor-pointer"
                                  >
                                    {tr("Inspect KYC")}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={s.verification_status}
                                title={tr("Toggle Verification Approval")}
                                onClick={() => void handleToggleVerify(s)}
                                className={`relative inline-flex h-5 w-10 items-center rounded-full transition cursor-pointer ${
                                  s.verification_status
                                    ? "bg-emerald-500"
                                    : "bg-[var(--admin-line)]"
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
                                {dirView === "applied" && !s.registration_approval && (
                                  <button
                                    type="button"
                                    onClick={() => void handleApproveRegistration(s)}
                                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white transition hover:bg-emerald-700 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {tr("Approve")}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={s.banned || impersonateSellerMutation.isPending}
                                  onClick={() => void handleImpersonateSeller(s)}
                                  title={
                                    s.banned
                                      ? tr("Unban seller to login as them")
                                      : tr("Log in as this Seller")
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 text-[11px] font-bold text-[var(--admin-accent-strong)] transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
                                >
                                  <LogIn className="h-3.5 w-3.5" />
                                  {tr("Login as")}
                                </button>
                                <Link
                                  href={`/admin/sellers/${s.id}`}
                                  title={tr("View Seller Profile & Lifecycle")}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)]"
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
                                    const menuHeight = 320;
                                    const openUp = rect.bottom + menuHeight > window.innerHeight;
                                    setOpenMenu({
                                      seller: s,
                                      top: openUp
                                        ? Math.max(12, rect.top - menuHeight)
                                        : rect.bottom + 6,
                                      left: Math.max(
                                        12,
                                        Math.min(window.innerWidth - 216, rect.right - 204)
                                      ),
                                    });
                                  }}
                                  title={tr("Seller Options")}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-muted)] transition hover:text-[var(--admin-ink)] cursor-pointer"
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
              /* CARD GRID VIEW */
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sellers.map((s) => (
                  <div
                    key={s.id}
                    className={`admin-card flex flex-col justify-between rounded-2xl border p-4 transition ${
                      s.banned
                        ? "border-rose-500/35 bg-rose-500/5"
                        : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <SellerAvatar src={s.logo} name={s.name} size="lg" />
                          <div className="min-w-0">
                            <Link
                              href={`/admin/sellers/${s.id}`}
                              className="block truncate text-sm font-extrabold text-[var(--admin-ink)] hover:underline"
                            >
                              {s.name}
                            </Link>
                            <div className="truncate text-[11px] text-[var(--admin-muted)]">
                              {s.owner_name || "—"}
                            </div>
                            <div className="truncate text-[11px] text-[var(--admin-muted)] opacity-80">
                              {s.email || "—"}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                            s.banned
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25"
                              : s.verification_status
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25"
                          }`}
                        >
                          {s.banned
                            ? tr("Banned")
                            : s.verification_status
                            ? tr("Verified")
                            : tr("Pending")}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-2.5 text-center text-[11px]">
                        <div>
                          <div className="text-[10px] text-[var(--admin-muted)]">
                            {tr("Products")}
                          </div>
                          <div className="font-extrabold tabular-nums text-[var(--admin-ink)]">
                            {s.products_count}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[var(--admin-muted)]">{tr("Due")}</div>
                          <div className="font-extrabold tabular-nums text-[var(--admin-ink)]">
                            {s.admin_to_pay_formatted}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[var(--admin-muted)]">
                            {tr("Rating")}
                          </div>
                          <div className="inline-flex items-center gap-0.5 font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {s.rating.toFixed(1)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--admin-line)] pt-3">
                      <button
                        type="button"
                        disabled={s.banned || impersonateSellerMutation.isPending}
                        onClick={() => void handleImpersonateSeller(s)}
                        className="admin-accent-btn inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <LogIn className="h-3 w-3" />
                        {tr("Login as")}
                      </button>
                      <Link
                        href={`/admin/sellers/${s.id}`}
                        className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                      >
                        {tr("Profile")}
                      </Link>
                      {dirView === "applied" && (
                        <button
                          type="button"
                          onClick={() => void handleApproveRegistration(s)}
                          className="flex-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          {tr("Approve")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openPayModal(s)}
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        {tr("Pay")}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSeller(s)}
                        className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer"
                      >
                        {tr("Edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleBan(s)}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/12 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                      >
                        {s.banned ? tr("Unban") : tr("Ban")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : viewMode === "kanban" ? (
              /* KANBAN VIEW */
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {[
                  {
                    key: "pending",
                    title: tr("Pending / Unverified"),
                    tone: "border-amber-500/30 bg-amber-500/6",
                    badge: "bg-amber-500 text-white",
                    items: sellers.filter(
                      (s) => !s.banned && (!s.verification_status || !s.registration_approval)
                    ),
                  },
                  {
                    key: "verified",
                    title: tr("Verified Active"),
                    tone: "border-emerald-500/30 bg-emerald-500/6",
                    badge: "bg-emerald-600 text-white",
                    items: sellers.filter(
                      (s) => !s.banned && s.verification_status && s.registration_approval
                    ),
                  },
                  {
                    key: "banned",
                    title: tr("Banned / Suspended"),
                    tone: "border-rose-500/30 bg-rose-500/6",
                    badge: "bg-rose-600 text-white",
                    items: sellers.filter((s) => s.banned),
                  },
                ].map((col) => (
                  <div
                    key={col.key}
                    className={`rounded-2xl border p-3.5 space-y-3 ${col.tone}`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold text-[var(--admin-ink)]">
                        {col.title}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${col.badge}`}
                      >
                        {col.items.length}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {col.items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)]/70 p-4 text-center text-[11px] text-[var(--admin-muted)]">
                          {tr("No sellers in this stage")}
                        </div>
                      ) : (
                        col.items.map((s) => (
                          <div
                            key={s.id}
                            className="admin-card rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3 space-y-2.5"
                          >
                            <div className="flex items-center gap-2.5">
                              <SellerAvatar src={s.logo} name={s.name} size="md" />
                              <div className="min-w-0">
                                <Link
                                  href={`/admin/sellers/${s.id}`}
                                  className="block truncate text-xs font-extrabold text-[var(--admin-ink)] hover:underline"
                                >
                                  {s.name}
                                </Link>
                                <div className="truncate text-[10px] text-[var(--admin-muted)]">
                                  {s.owner_name || s.email || "—"}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
                              <span>
                                {s.products_count} {tr("products")}
                              </span>
                              <strong className="tabular-nums text-[var(--admin-ink)]">
                                {s.admin_to_pay_formatted}
                              </strong>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={s.banned || impersonateSellerMutation.isPending}
                                onClick={() => void handleImpersonateSeller(s)}
                                className="admin-accent-btn flex-1 rounded-lg py-1 text-[10px] font-extrabold disabled:opacity-40 cursor-pointer"
                              >
                                {tr("Login as")}
                              </button>
                              {col.key === "pending" && (
                                <button
                                  type="button"
                                  onClick={() => void handleApproveRegistration(s)}
                                  className="flex-1 rounded-lg bg-emerald-600 py-1 text-[10px] font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                                >
                                  {tr("Approve")}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditSeller(s)}
                                className="flex-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] py-1 text-[10px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer"
                              >
                                {tr("Edit")}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleBan(s)}
                                className="rounded-lg border border-amber-500/30 bg-amber-500/12 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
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
              /* COMPACT VIEW */
              <div className="admin-card divide-y divide-[var(--admin-line)] overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                {sellers.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs transition hover:bg-[var(--admin-raised)]/55"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SellerAvatar src={s.logo} name={s.name} size="sm" />
                      <Link
                        href={`/admin/sellers/${s.id}`}
                        className="font-extrabold text-[var(--admin-ink)] truncate hover:underline"
                      >
                        {s.name}
                      </Link>
                      <span className="text-[11px] text-[var(--admin-muted)] truncate hidden sm:inline">
                        {s.email}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-bold tabular-nums text-[var(--admin-muted)]">
                        {s.products_count} {tr("items")}
                      </span>
                      <span className="font-extrabold tabular-nums text-[var(--admin-ink)]">
                        {s.admin_to_pay_formatted}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                          s.banned
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25"
                            : s.verification_status
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25"
                        }`}
                      >
                        {s.banned
                          ? tr("Banned")
                          : s.verification_status
                          ? tr("Verified")
                          : tr("Unverified")}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditSeller(s)}
                        className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1 text-[10px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer"
                      >
                        {tr("Edit")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: PAYOUTS & REQUESTS (Requests · Payout History)            */}
        {/* ================================================================ */}
        {primaryTab === "payouts" && (
          <div className="space-y-4">
            <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
              <AdminSegmentedFilter
                value={payoutView}
                onChange={(id) => setPayoutView(id as PayoutSubView)}
                options={[
                  {
                    id: "requests",
                    label: tr("Payout Requests"),
                    count: pendingPayoutsCount || withdrawRequests.length,
                  },
                  {
                    id: "history",
                    label: tr("Payout History"),
                    count: payouts.length,
                  },
                ]}
              />

              <div className="flex flex-wrap items-center gap-2">
                {payoutView === "requests" && (
                  <select
                    value={requestStatusFilter}
                    onChange={(e) =>
                      setRequestStatusFilter(e.target.value as "all" | "pending" | "paid")
                    }
                    className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
                  >
                    <option value="all">{tr("All Statuses")}</option>
                    <option value="pending">{tr("Pending Only")}</option>
                    <option value="paid">{tr("Paid Only")}</option>
                  </select>
                )}
                <div className="relative min-w-[220px]">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                  <input
                    type="text"
                    value={payoutSearch}
                    onChange={(e) => setPayoutSearch(e.target.value)}
                    placeholder={tr("Search seller or reference...")}
                    className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-9 pe-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {payoutView === "requests" ? (
              <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                      <tr>
                        <th className="px-4 py-3.5">#</th>
                        <th className="px-4 py-3.5">{tr("Seller")}</th>
                        <th className="px-4 py-3.5">{tr("Requested Amount")}</th>
                        <th className="px-4 py-3.5">{tr("Message")}</th>
                        <th className="px-4 py-3.5">{tr("Status")}</th>
                        <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--admin-line)]">
                      {requestsLoading ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center">
                            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--admin-muted)]" />
                          </td>
                        </tr>
                      ) : filteredWithdrawRequests.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-12 text-center text-[var(--admin-muted)]"
                          >
                            {tr("No payout requests found.")}
                          </td>
                        </tr>
                      ) : (
                        filteredWithdrawRequests.map((w) => (
                          <tr
                            key={w.id}
                            className="transition hover:bg-[var(--admin-raised)]/50"
                          >
                            <td className="px-4 py-3 font-mono text-[var(--admin-muted)]">
                              #{w.id}
                            </td>
                            <td className="px-4 py-3 font-extrabold text-[var(--admin-ink)]">
                              {w.seller_name}
                            </td>
                            <td className="px-4 py-3 font-extrabold tabular-nums text-[var(--admin-ink)]">
                              {w.amount_formatted}
                            </td>
                            <td className="px-4 py-3 text-[var(--admin-muted)]">
                              {w.message || "—"}
                            </td>
                            <td className="px-4 py-3">
                              {w.status === 1 ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3" /> {tr("Paid")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                                  <Clock className="h-3 w-3" /> {tr("Pending")}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {w.status !== 1 && (
                                <button
                                  type="button"
                                  onClick={() => void handleApproveWithdrawRequest(w)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white transition hover:bg-emerald-700 cursor-pointer active:scale-[0.97]"
                                >
                                  <Wallet className="h-3.5 w-3.5" />
                                  {tr("Approve & Pay")}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                      <tr>
                        <th className="px-4 py-3.5">#</th>
                        <th className="px-4 py-3.5">{tr("Date")}</th>
                        <th className="px-4 py-3.5">{tr("Seller / Shop")}</th>
                        <th className="px-4 py-3.5">{tr("Amount")}</th>
                        <th className="px-4 py-3.5">{tr("Method")}</th>
                        <th className="px-4 py-3.5">{tr("Transaction / Details")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--admin-line)]">
                      {payoutsLoading ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center">
                            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--admin-muted)]" />
                          </td>
                        </tr>
                      ) : payouts.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-12 text-center text-[var(--admin-muted)]"
                          >
                            {tr("No payouts recorded yet.")}
                          </td>
                        </tr>
                      ) : (
                        payouts.map((p) => (
                          <tr
                            key={p.id}
                            className="transition hover:bg-[var(--admin-raised)]/50"
                          >
                            <td className="px-4 py-3 font-mono text-[var(--admin-muted)]">
                              #{p.id}
                            </td>
                            <td className="px-4 py-3 text-[var(--admin-muted)]">
                              {p.created_at_formatted}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-extrabold text-[var(--admin-ink)]">
                                {p.shop_name}
                              </div>
                              <div className="text-[11px] text-[var(--admin-muted)]">
                                {p.seller_name}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {p.amount_formatted}
                            </td>
                            <td className="px-4 py-3 uppercase text-[11px] font-bold text-[var(--admin-muted)]">
                              {p.payment_method.replace(/_/g, " ")}
                            </td>
                            <td className="px-4 py-3 text-[var(--admin-muted)]">
                              {p.txn_code && (
                                <div className="font-mono text-[11px] text-[var(--admin-ink)]">
                                  {tr("TXN:")} {p.txn_code}
                                </div>
                              )}
                              <div className="text-[11px]">{p.payment_details || "—"}</div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: COMMISSIONS (Global · By Seller · By Type · By Category)  */}
        {/* ================================================================ */}
        {primaryTab === "commission" && (
          <div className="space-y-4">
            <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
              <AdminSegmentedFilter
                value={commView}
                onChange={(id) => setCommView(id as CommissionSubView)}
                options={[
                  { id: "global", label: tr("Global Settings") },
                  { id: "seller", label: tr("By Seller"), count: sellers.length },
                  { id: "seller-type", label: tr("By Seller Type") },
                  { id: "category", label: tr("By Category") },
                ]}
              />

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-3 py-1 text-[11px] font-extrabold text-[var(--admin-accent-strong)]">
                <Percent className="h-3.5 w-3.5" />
                {tr("Active Mode:")} {commissionModeLabel}
              </span>
            </div>

            {/* 3A: GLOBAL SETTINGS */}
            {commView === "global" && (
              <div className="admin-card max-w-3xl rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] pb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--admin-ink)]">
                      {tr("Global Commission Policy")}
                    </h3>
                    <p className="mt-0.5 text-[var(--admin-muted)]">
                      {tr(
                        "Control marketplace commission activation, calculation strategy, default rate, and minimum withdrawal threshold."
                      )}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 py-2 font-bold text-[var(--admin-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={commForm.vendor_commission_activation}
                      onChange={(e) =>
                        setCommForm((f) => ({
                          ...f,
                          vendor_commission_activation: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded accent-[var(--admin-accent-strong)]"
                    />
                    {tr("Commission Enabled")}
                  </label>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-[var(--admin-ink)]">
                    {tr("Commission Calculation Mode")}
                  </label>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {(
                      [
                        {
                          id: "fixed_rate",
                          title: tr("Fixed Rate"),
                          desc: tr("Single default % for all shops"),
                        },
                        {
                          id: "seller_based",
                          title: tr("By Seller"),
                          desc: tr("Custom % per individual shop"),
                        },
                        {
                          id: "seller_type_based",
                          title: tr("By Seller Type"),
                          desc: tr("Custom % per business type"),
                        },
                        {
                          id: "category_based",
                          title: tr("By Category"),
                          desc: tr("Custom % per product category"),
                        },
                      ] as const
                    ).map((opt) => {
                      const active = commForm.seller_commission_type === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setCommForm((f) => ({ ...f, seller_commission_type: opt.id }))
                          }
                          className={`rounded-xl border p-3.5 text-left transition cursor-pointer active:scale-[0.98] ${
                            active
                              ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                              : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                          }`}
                        >
                          <div className="font-extrabold">{opt.title}</div>
                          <div
                            className={`mt-1 text-[11px] ${
                              active ? "opacity-85" : "text-[var(--admin-muted)]"
                            }`}
                          >
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block font-bold text-[var(--admin-ink)]">
                      {tr("Default Seller Commission (%)")}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={commForm.vendor_commission}
                      onChange={(e) =>
                        setCommForm((f) => ({ ...f, vendor_commission: e.target.value }))
                      }
                      className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-sm font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block font-bold text-[var(--admin-ink)]">
                      {tr("Minimum Withdraw Amount ({currency})", {
                        currency: baseCurrencyCode(),
                      })}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={commForm.seller_min_withdraw_amount}
                      onChange={(e) =>
                        setCommForm((f) => ({
                          ...f,
                          seller_min_withdraw_amount: e.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-sm font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-[var(--admin-line)] pt-4">
                  <button
                    type="button"
                    disabled={saveCommissionSettingsMutation.isPending}
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: tr("Save global commission settings?"),
                        text: tr("Mode: {mode} · Default Rate: {rate}%", {
                          mode: commForm.seller_commission_type.replace(/_/g, " "),
                          rate: commForm.vendor_commission,
                        }),
                        confirmButtonText: tr("Save Settings"),
                        icon: "question",
                      });
                      if (!ok) return;
                      saveCommissionSettingsMutation.mutate();
                    }}
                    className="admin-accent-btn inline-flex h-10 items-center gap-2 rounded-xl px-5 font-extrabold disabled:opacity-50 cursor-pointer active:scale-[0.97]"
                  >
                    {saveCommissionSettingsMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {tr("Save Commission Settings")}
                  </button>
                </div>
              </div>
            )}

            {/* 3B: BY SELLER */}
            {commView === "seller" && (
              <div className="space-y-3">
                <div className="relative max-w-md">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                  <input
                    type="text"
                    value={sellerCommSearch}
                    onChange={(e) => setSellerCommSearch(e.target.value)}
                    placeholder={tr("Filter shops by name or owner...")}
                    className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
                <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                        <tr>
                          <th className="px-4 py-3.5">{tr("Shop")}</th>
                          <th className="px-4 py-3.5">{tr("Owner")}</th>
                          <th className="px-4 py-3.5">{tr("Type")}</th>
                          <th className="px-4 py-3.5">{tr("Commission (%)")}</th>
                          <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--admin-line)]">
                        {filteredSellerCommRows.map((s) => {
                          const val =
                            sellerCommEdits[s.id] ??
                            String(
                              s.commission_percentage ?? commissionSettings?.vendor_commission ?? 0
                            );
                          return (
                            <tr
                              key={s.id}
                              className="transition hover:bg-[var(--admin-raised)]/50"
                            >
                              <td className="px-4 py-3 font-extrabold text-[var(--admin-ink)]">
                                <div className="flex items-center gap-2.5">
                                  <SellerAvatar src={s.logo} name={s.name} size="sm" />
                                  <span>{s.name}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-[var(--admin-muted)]">
                                {s.owner_name || s.email || "—"}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                    getSellerTypeMeta(s.seller_type).cls
                                  }`}
                                >
                                  {getSellerTypeMeta(s.seller_type).label}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.5"
                                    value={val}
                                    onChange={(e) =>
                                      setSellerCommEdits((prev) => ({
                                        ...prev,
                                        [s.id]: e.target.value,
                                      }))
                                    }
                                    className="h-8 w-24 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2 text-xs font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                                  />
                                  <span className="font-bold text-[var(--admin-muted)]">%</span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await confirmAction({
                                      title: tr("Update commission for {name}?", { name: s.name }),
                                      text: `${val}%`,
                                      confirmButtonText: tr("Save Rate"),
                                      icon: "question",
                                    });
                                    if (!ok) return;
                                    try {
                                      await apiClient.post(`/admin/sellers/${s.id}/commission`, {
                                        commission_percentage: Number(val || 0),
                                      });
                                      qc.invalidateQueries({ queryKey: ["admin-sellers"] });
                                      await notifySuccess(
                                        tr("Commission updated for {name}", { name: s.name })
                                      );
                                    } catch (err) {
                                      await notifyError(getApiErrorMessage(err));
                                    }
                                  }}
                                  className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[11px] font-bold cursor-pointer active:scale-[0.97]"
                                >
                                  <Save className="h-3 w-3" /> {tr("Save")}
                                </button>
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

            {/* 3C: BY SELLER TYPE */}
            {commView === "seller-type" && (
              <div className="space-y-4">
                <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
                  <div>
                    <h2 className="text-sm font-extrabold text-[var(--admin-ink)]">
                      {tr("Seller Type Commission Tiers")}
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
                      {tr(
                        "Assign tailored commission percentages for each business tier (Retail Store, Wholesale Supplier, Authorized Distributor, Specialty Merchant, B2B Vendor)."
                      )}
                    </p>
                  </div>
                  {sellerTypeCommissionsData?.is_active_mode ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {tr("Active Commission Mode")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: tr("Activate Seller Type Based Commission?"),
                          text: tr(
                            "Marketplace orders will calculate seller commission from each shop's business tier."
                          ),
                          confirmButtonText: tr("Activate Mode"),
                          icon: "question",
                        });
                        if (!ok) return;
                        setCommForm((f) => ({
                          ...f,
                          seller_commission_type: "seller_type_based",
                        }));
                        try {
                          await apiClient.post("/admin/sellers/commission-settings", {
                            vendor_commission_activation: commForm.vendor_commission_activation,
                            seller_commission_type: "seller_type_based",
                            vendor_commission: Number(commForm.vendor_commission || 0),
                            seller_min_withdraw_amount: Number(
                              commForm.seller_min_withdraw_amount || 0
                            ),
                          });
                          qc.invalidateQueries({ queryKey: ["admin-seller-commission-settings"] });
                          qc.invalidateQueries({ queryKey: ["admin-seller-type-commissions"] });
                          await notifySuccess(
                            tr("Switched active mode to Seller Type Based Commission")
                          );
                        } catch (e) {
                          await notifyError(getApiErrorMessage(e));
                        }
                      }}
                      className="admin-accent-btn inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold cursor-pointer"
                    >
                      {tr("Activate Seller Type Mode")}
                    </button>
                  )}
                </div>

                <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                        <tr>
                          <th className="px-4 py-3.5">{tr("Seller Type")}</th>
                          <th className="px-4 py-3.5">{tr("Description")}</th>
                          <th className="px-4 py-3.5">{tr("Sellers")}</th>
                          <th className="px-4 py-3.5">{tr("Commission (%)")}</th>
                          <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--admin-line)]">
                        {sellerTypeCommLoading ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-10 text-center">
                              <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--admin-muted)]" />
                            </td>
                          </tr>
                        ) : (
                          (sellerTypeCommissionsData?.items || []).map((item) => {
                            const val =
                              typeRatesDraft[item.key] ?? String(item.commission_rate ?? 0);
                            const meta = getSellerTypeMeta(item.key);
                            return (
                              <tr
                                key={item.key}
                                className="transition hover:bg-[var(--admin-raised)]/50"
                              >
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${meta.cls}`}
                                  >
                                    <Store className="h-3.5 w-3.5" />
                                    {meta.label}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-[var(--admin-muted)]">
                                  {item.description}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className="inline-flex items-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--admin-ink)] tabular-nums">
                                    {item.sellers_count}{" "}
                                    {item.sellers_count === 1 ? tr("seller") : tr("sellers")}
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
                                        setTypeRatesDraft((prev) => ({
                                          ...prev,
                                          [item.key]: e.target.value,
                                        }))
                                      }
                                      className="h-8 w-24 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-xs font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                                    />
                                    <span className="font-bold text-[var(--admin-muted)]">%</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  <button
                                    type="button"
                                    disabled={saveSellerTypeCommissionsMutation.isPending}
                                    onClick={async () => {
                                      const ok = await confirmAction({
                                        title: tr("Save {label} commission rate?", {
                                          label: meta.label,
                                        }),
                                        text: `${val}%`,
                                        confirmButtonText: tr("Save"),
                                        icon: "question",
                                      });
                                      if (!ok) return;
                                      saveSellerTypeCommissionsMutation.mutate({
                                        rates: { [item.key]: Number(val || 0) },
                                        sync_to_shops: syncTypeRatesToShops,
                                      });
                                    }}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-[11px] font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] disabled:opacity-50 cursor-pointer"
                                  >
                                    <Save className="h-3 w-3" /> {tr("Save")}
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--admin-ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncTypeRatesToShops}
                        onChange={(e) => setSyncTypeRatesToShops(e.target.checked)}
                        className="h-4 w-4 rounded accent-[var(--admin-accent-strong)]"
                      />
                      {tr("Also sync saved rates to all existing shops of each seller type")}
                    </label>

                    <button
                      type="button"
                      disabled={saveSellerTypeCommissionsMutation.isPending}
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: tr("Save all seller type commission rates?"),
                          text: syncTypeRatesToShops
                            ? tr("All existing shops in each type will also sync to these rates.")
                            : tr("Only tier defaults will be updated."),
                          confirmButtonText: tr("Save All Rates"),
                          icon: "question",
                        });
                        if (!ok) return;
                        const rates: Record<string, number> = {};
                        for (const item of sellerTypeCommissionsData?.items || []) {
                          rates[item.key] = Number(
                            typeRatesDraft[item.key] ?? item.commission_rate ?? 0
                          );
                        }
                        saveSellerTypeCommissionsMutation.mutate({
                          rates,
                          sync_to_shops: syncTypeRatesToShops,
                        });
                      }}
                      className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                    >
                      {saveSellerTypeCommissionsMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      {tr("Save All Seller Type Rates")}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 3D: BY CATEGORY */}
            {commView === "category" && (
              <div className="space-y-3">
                <div className="relative max-w-md">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                  <input
                    type="text"
                    value={catSearch}
                    onChange={(e) => setCatSearch(e.target.value)}
                    placeholder={tr("Search categories...")}
                    className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
                <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                        <tr>
                          <th className="px-4 py-3.5">{tr("Category")}</th>
                          <th className="px-4 py-3.5">{tr("Level")}</th>
                          <th className="px-4 py-3.5">{tr("Commission Rate (%)")}</th>
                          <th className="px-4 py-3.5 text-right">{tr("Action")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--admin-line)]">
                        {categoryCommissions.map((c) => {
                          const val = catCommEdits[c.id] ?? String(c.commision_rate ?? 0);
                          return (
                            <tr
                              key={c.id}
                              className="transition hover:bg-[var(--admin-raised)]/50"
                            >
                              <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">
                                <div className="inline-flex items-center gap-2">
                                  <Layers className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
                                  {c.name}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-[var(--admin-muted)]">
                                {tr("Level")} {c.level}
                              </td>
                              <td className="px-4 py-3">
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.5"
                                    value={val}
                                    onChange={(e) =>
                                      setCatCommEdits((prev) => ({
                                        ...prev,
                                        [c.id]: e.target.value,
                                      }))
                                    }
                                    className="h-8 w-24 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2 text-xs font-bold tabular-nums text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                                  />
                                  <span className="font-bold text-[var(--admin-muted)]">%</span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await confirmAction({
                                      title: tr("Update commission for {name}?", { name: c.name }),
                                      text: `${val}%`,
                                      confirmButtonText: tr("Save"),
                                      icon: "question",
                                    });
                                    if (!ok) return;
                                    try {
                                      await apiClient.post(
                                        `/admin/sellers/category-commissions/${c.id}`,
                                        { commision_rate: Number(val || 0) }
                                      );
                                      qc.invalidateQueries({
                                        queryKey: ["admin-category-commissions"],
                                      });
                                      await notifySuccess(
                                        tr("Saved commission for {name}", { name: c.name })
                                      );
                                    } catch (err) {
                                      await notifyError(getApiErrorMessage(err));
                                    }
                                  }}
                                  className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[11px] font-bold cursor-pointer active:scale-[0.97]"
                                >
                                  <Save className="h-3 w-3" /> {tr("Save")}
                                </button>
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
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: SELLER VERIFICATION FORM BUILDER + LIVE PREVIEW           */}
        {/* ================================================================ */}
        {primaryTab === "verification-form" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
            {/* LEFT: FORM BUILDER */}
            <div className="admin-card lg:col-span-7 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--admin-line)] pb-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--admin-ink)]">
                    {tr("Seller Verification Form Builder")}
                  </h3>
                  <p className="mt-0.5 text-[var(--admin-muted)]">
                    {tr(
                      "Define the KYC & business fields sellers submit when applying for verification. Mark each field as Required or Optional."
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: tr("Load Standard E-Commerce KYC Preset?"),
                      text: tr(
                        "This replaces the current unsaved field list with 7 modern e-commerce merchant verification fields. Click Save afterward to publish."
                      ),
                      confirmButtonText: tr("Load Preset"),
                      icon: "question",
                    });
                    if (!ok) return;
                    setFormFields(STANDARD_KYC_PRESET);
                    await notifySuccess(
                      tr("Standard KYC preset loaded — click Save Verification Form to publish")
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-3 py-2 text-[11px] font-extrabold text-[var(--admin-accent-strong)] transition hover:opacity-90 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {tr("Load Standard KYC Preset")}
                </button>
              </div>

              {/* Add Field Palette */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                  {tr("Add Field Type")}
                </div>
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
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                    >
                      <Plus className="h-3 w-3 text-[var(--admin-muted)]" />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Configured Fields */}
              <div className="space-y-3">
                {formFields.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-8 text-center text-[var(--admin-muted)] space-y-2">
                    <div>{tr("No verification fields configured yet.")}</div>
                    <div className="text-[11px]">
                      {tr("Click a field type above or use")}{" "}
                      <strong className="text-[var(--admin-ink)]">
                        {tr("Load Standard KYC Preset")}
                      </strong>
                      .
                    </div>
                  </div>
                ) : (
                  formFields.map((field, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--admin-accent)] text-[10px] font-extrabold text-[var(--admin-accent-ink)]">
                            {idx + 1}
                          </span>
                          <span className="rounded-md border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[var(--admin-ink)]">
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
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold cursor-pointer transition ${
                              field.required
                                ? "border-rose-500/30 bg-rose-500/12 text-rose-600 dark:text-rose-400"
                                : "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-muted)]"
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
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)] disabled:opacity-30 cursor-pointer"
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
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)] disabled:opacity-30 cursor-pointer"
                            title={tr("Move Down")}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFormFields((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                            title={tr("Remove Field")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-[var(--admin-muted)]">
                            {tr("Field Label *")}
                          </label>
                          <input
                            type="text"
                            placeholder={tr("e.g., Trade License Number")}
                            value={field.label}
                            onChange={(e) =>
                              setFormFields((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, label: e.target.value } : item
                                )
                              )
                            }
                            className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-[var(--admin-muted)]">
                            {tr("Placeholder / Helper Text")}
                          </label>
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
                            className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                          />
                        </div>
                      </div>

                      {["select", "multi_select", "radio"].includes(field.type) && (
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-[var(--admin-muted)]">
                            {tr("Choices (comma-separated)")}
                          </label>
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
                            className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-4">
                <div className="text-[11px] text-[var(--admin-muted)]">
                  <strong className="text-rose-600 dark:text-rose-400">
                    {formFields.filter((f) => f.required).length} {tr("Required")}
                  </strong>{" "}
                  ·{" "}
                  <strong className="text-[var(--admin-ink)]">
                    {formFields.filter((f) => !f.required).length} {tr("Optional")}
                  </strong>{" "}
                  {tr("fields")}
                </div>
                <button
                  type="button"
                  disabled={saveVerificationFormMutation.isPending}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: tr("Save seller verification form?"),
                      text: tr("{count} KYC field(s) will be published to the Seller Portal.", {
                        count: formFields.length,
                      }),
                      confirmButtonText: tr("Save Form"),
                      icon: "question",
                    });
                    if (!ok) return;
                    saveVerificationFormMutation.mutate();
                  }}
                  className="admin-accent-btn inline-flex h-10 items-center gap-2 rounded-xl px-5 font-extrabold disabled:opacity-50 cursor-pointer active:scale-[0.97]"
                >
                  {saveVerificationFormMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {tr("Save Verification Form")}
                </button>
              </div>
            </div>

            {/* RIGHT: LIVE INTERACTIVE PREVIEW FORM */}
            <div className="lg:col-span-5">
              <div className="admin-card sticky top-20 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--admin-line)] pb-3">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                    <h4 className="text-sm font-extrabold text-[var(--admin-ink)]">
                      {tr("Live Seller Form Preview")}
                    </h4>
                  </div>
                  <span className="admin-accent-badge rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                    {tr("Seller View")}
                  </span>
                </div>

                {formFields.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--admin-line)] p-8 text-center text-[var(--admin-muted)]">
                    {tr("Add fields on the left to preview the seller verification form here.")}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {formFields.map((field, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="font-bold text-[var(--admin-ink)]">
                            {field.label || tr("Untitled Field {idx}", { idx: idx + 1 })}
                            {field.required && <span className="ms-1 text-rose-500">*</span>}
                          </label>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                              field.required
                                ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                                : "bg-[var(--admin-raised)] text-[var(--admin-muted)]"
                            }`}
                          >
                            {field.required ? tr("Required") : tr("Optional")}
                          </span>
                        </div>

                        {field.type === "text" && (
                          <input
                            type="text"
                            placeholder={
                              field.placeholder ||
                              tr("Enter {value}...", { value: field.label || "value" })
                            }
                            className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                          />
                        )}

                        {field.type === "textarea" && (
                          <textarea
                            rows={2}
                            placeholder={
                              field.placeholder ||
                              tr("Enter {details}...", { details: field.label || "details" })
                            }
                            className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-2.5 text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                          />
                        )}

                        {field.type === "select" && (
                          <select className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)]">
                            <option value="">
                              {tr("Select")} {field.label || "option"}...
                            </option>
                            {(field.options || []).filter(Boolean).map((opt, oi) => (
                              <option key={oi} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}

                        {field.type === "multi_select" && (
                          <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-2.5">
                            {(field.options || []).filter(Boolean).map((opt, oi) => (
                              <label
                                key={oi}
                                className="inline-flex items-center gap-1.5 text-[11px] text-[var(--admin-ink)]"
                              >
                                <input
                                  type="checkbox"
                                  className="rounded accent-[var(--admin-accent-strong)]"
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        )}

                        {field.type === "radio" && (
                          <div className="flex flex-wrap gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-2.5">
                            {(field.options || []).filter(Boolean).map((opt, oi) => (
                              <label
                                key={oi}
                                className="inline-flex items-center gap-1.5 text-[11px] text-[var(--admin-ink)]"
                              >
                                <input
                                  type="radio"
                                  name={`preview-radio-${idx}`}
                                  className="accent-[var(--admin-accent-strong)]"
                                />
                                {opt}
                              </label>
                            ))}
                          </div>
                        )}

                        {field.type === "file" && (
                          <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-3 text-[var(--admin-muted)]">
                            <UploadCloud className="h-5 w-5 shrink-0 text-[var(--admin-accent-strong)]" />
                            <div className="min-w-0">
                              <div className="font-bold text-[var(--admin-ink)]">
                                {tr("Click to upload document")}
                              </div>
                              <div className="truncate text-[10px]">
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
                      className="admin-accent-btn mt-2 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl font-extrabold opacity-80"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {tr("Submit Verification Application (Preview)")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </AdminTabPanel>

      {/* ================================================================ */}
      {/* MODAL 1: ADD / EDIT SELLER (AdminWorkspaceModal — Liquid Stretch)*/}
      {/* ================================================================ */}
      <AdminWorkspaceModal
        open={sellerModalOpen}
        onClose={() => setSellerModalOpen(false)}
        title={editingSeller ? tr("Edit Seller Account") : tr("Add New Seller")}
        subtitle={
          editingSeller
            ? tr("Update merchant shop credentials, business tier, and commission override.")
            : tr("Create a new marketplace seller shop and owner login account.")
        }
        badge={editingSeller ? `#${editingSeller.id}` : tr("New Shop")}
        maxWidth="max-w-xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSellerModalOpen(false)}
              className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 text-xs font-bold text-[var(--admin-ink)] transition hover:bg-[var(--admin-bg)] cursor-pointer"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="admin-seller-editor-form"
              disabled={saveSellerMutation.isPending}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
            >
              {saveSellerMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saveSellerMutation.isPending
                ? tr("Saving...")
                : editingSeller
                ? tr("Save Changes")
                : tr("Create Seller")}
            </button>
          </div>
        }
      >
        <form
          id="admin-seller-editor-form"
          onSubmit={handleSaveSellerSubmit}
          className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Owner Name *")}
            </label>
            <input
              required
              value={sellerForm.name}
              onChange={(e) => setSellerForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={tr("Full name of store owner")}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Shop Name *")}
            </label>
            <input
              required
              value={sellerForm.shop_name}
              onChange={(e) => setSellerForm((f) => ({ ...f, shop_name: e.target.value }))}
              placeholder={tr("Public storefront brand name")}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Seller Business Type")}
            </label>
            <select
              value={sellerForm.seller_type}
              onChange={(e) => setSellerForm((f) => ({ ...f, seller_type: e.target.value }))}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)]"
            >
              {SELLER_TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Email Address *")}
            </label>
            <input
              required
              type="email"
              value={sellerForm.email}
              onChange={(e) => setSellerForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="merchant@store.com"
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Phone Number")}
            </label>
            <input
              value={sellerForm.phone}
              onChange={(e) => setSellerForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="+880 1XXX-XXXXXX"
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Password")} {editingSeller ? tr("(optional)") : "*"}
            </label>
            <div className="relative">
              <input
                type={showSellerPwd ? "text" : "password"}
                required={!editingSeller}
                value={sellerForm.password}
                onChange={(e) => setSellerForm((f) => ({ ...f, password: e.target.value }))}
                placeholder={editingSeller ? tr("Leave blank to keep") : tr("Min. 6 characters")}
                className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-3 pe-9 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSellerPwd((v) => !v)}
                aria-label={showSellerPwd ? tr("Hide password") : tr("Show password")}
                className="absolute end-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--admin-muted)] transition hover:text-[var(--admin-ink)] cursor-pointer"
              >
                {showSellerPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Commission Override (%)")}
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={sellerForm.commission_percentage}
              onChange={(e) =>
                setSellerForm((f) => ({ ...f, commission_percentage: e.target.value }))
              }
              placeholder={tr("Leave blank for global/tier rate")}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-[var(--admin-ink)]">
              {tr("Shop / Warehouse Address")}
            </label>
            <input
              value={sellerForm.address}
              onChange={(e) => setSellerForm((f) => ({ ...f, address: e.target.value }))}
              placeholder={tr("Street, district, city")}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            />
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* ================================================================ */}
      {/* MODAL 2: PAY SELLER (AdminWorkspaceModal — Liquid Stretch)       */}
      {/* ================================================================ */}
      <AdminWorkspaceModal
        open={Boolean(payingSeller)}
        onClose={() => setPayingSeller(null)}
        title={payingSeller ? tr("Pay Seller — {name}", { name: payingSeller.name }) : tr("Pay Seller")}
        subtitle={tr("Record an outgoing settlement disbursement and reduce payable balance.")}
        badge={payingSeller?.admin_to_pay_formatted}
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayingSeller(null)}
              className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="admin-pay-seller-form"
              disabled={paySellerMutation.isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {paySellerMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {paySellerMutation.isPending ? tr("Recording...") : tr("Record Payout")}
            </button>
          </div>
        }
      >
        {payingSeller && (
          <form id="admin-pay-seller-form" onSubmit={handleRecordPayoutSubmit} className="space-y-3.5 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
              <span className="text-[var(--admin-muted)] font-semibold">{tr("Due to Seller")}</span>
              <strong className="text-base font-black tabular-nums text-[var(--admin-ink)]">
                {payingSeller.admin_to_pay_formatted}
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
                {tr("Transaction Reference")}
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
                placeholder={tr("Optional payout memo...")}
                className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
              />
            </div>
          </form>
        )}
      </AdminWorkspaceModal>

      {/* ================================================================ */}
      {/* MODAL 3: VERIFICATION KYC INFO (AdminWorkspaceModal)             */}
      {/* ================================================================ */}
      <AdminWorkspaceModal
        open={Boolean(inspectVerification)}
        onClose={() => setInspectVerification(null)}
        title={
          inspectVerification
            ? tr("KYC Verification — {name}", { name: inspectVerification.name })
            : tr("Verification Info")
        }
        subtitle={tr("Submitted merchant verification fields and uploaded compliance files.")}
        badge={inspectVerification?.verification_status ? tr("Verified") : tr("Pending Review")}
        maxWidth="max-w-lg"
        footer={
          inspectVerification ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleToggleVerify(inspectVerification)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold cursor-pointer ${
                  inspectVerification.verification_status
                    ? "border border-rose-500/30 bg-rose-500/12 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {inspectVerification.verification_status
                  ? tr("Revoke Verification")
                  : tr("Approve Verification")}
              </button>
              <button
                type="button"
                onClick={() => setInspectVerification(null)}
                className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
              >
                {tr("Close")}
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="space-y-2.5 text-xs">
          {(inspectVerification?.verification_info || []).map((item, idx) => {
            const rawVal = Array.isArray(item.value)
              ? item.value.join(", ")
              : String(item.value ?? "—");
            const isUrl = /^https?:\/\//i.test(rawVal) || rawVal.startsWith("/uploads/");
            return (
              <div
                key={idx}
                className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  {item.label || tr("Field {idx}", { idx: idx + 1 })}
                </div>
                <div className="mt-1 font-semibold text-[var(--admin-ink)] break-all">
                  {isUrl ? (
                    <a
                      href={rawVal}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--admin-accent-strong)] hover:underline"
                    >
                      {tr("Open Uploaded Document")} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    rawVal
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </AdminWorkspaceModal>

      {/* FLOATING ROW OPTIONS MENU */}
      {openMenu && typeof document !== "undefined" && createPortal(
        <>
          <div className="fixed inset-0 z-[90]" onClick={() => setOpenMenu(null)} />
          <div
            style={{ top: openMenu.top, left: openMenu.left }}
            className="fixed z-[91] w-52 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] py-1.5 text-left text-xs shadow-2xl"
          >
            <Link
              href={`/admin/sellers/${openMenu.seller.id}`}
              onClick={() => setOpenMenu(null)}
              className="flex items-center gap-2 px-3.5 py-2 font-semibold text-[var(--admin-ink)] transition hover:bg-[var(--admin-raised)]"
            >
              <Eye className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
              {tr("View 360° Profile")}
            </Link>
            <button
              type="button"
              disabled={openMenu.seller.banned || impersonateSellerMutation.isPending}
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                void handleImpersonateSeller(s);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-[var(--admin-accent-strong)] transition hover:bg-[var(--admin-accent-soft)] disabled:opacity-40 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              {tr("Log in as this Seller")}
            </button>
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                openPayModal(s);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-[var(--admin-ink)] transition hover:bg-[var(--admin-raised)] cursor-pointer"
            >
              <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
              {tr("Record Payout")}
            </button>
            <Link
              href={`/admin/sellers/${openMenu.seller.id}`}
              onClick={() => setOpenMenu(null)}
              className="flex items-center gap-2 px-3.5 py-2 font-semibold text-[var(--admin-ink)] transition hover:bg-[var(--admin-raised)]"
            >
              <History className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
              {tr("Payment History")}
            </Link>
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                openEditSeller(s);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-[var(--admin-ink)] transition hover:bg-[var(--admin-raised)] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
              {tr("Edit Seller")}
            </button>
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                void handleToggleBan(s);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-amber-600 dark:text-amber-400 transition hover:bg-amber-500/10 cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" />
              {openMenu.seller.banned ? tr("Unban this seller") : tr("Ban this seller")}
            </button>
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                void handleToggleSuspicious(s);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-amber-600 dark:text-amber-400 transition hover:bg-amber-500/10 cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {openMenu.seller.is_suspicious ? tr("Unmark suspicious") : tr("Mark as suspicious")}
            </button>
            <div className="my-1 border-t border-[var(--admin-line)]" />
            <button
              type="button"
              onClick={() => {
                const s = openMenu.seller;
                setOpenMenu(null);
                void handleDeleteSeller(s);
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 font-semibold text-rose-600 dark:text-rose-400 transition hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tr("Delete Seller")}
            </button>
          </div>
        </>,
        (document.querySelector(".admin-portal") as HTMLElement | null) || document.body
      )}
    </div>
  );
}
