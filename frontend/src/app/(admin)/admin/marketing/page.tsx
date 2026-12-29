"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Clock,
  Coins,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Gift,
  Image as ImageIcon,
  Mail,
  Monitor,
  Pencil,
  Plus,
  Search,
  Settings2,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  Upload,
  UserPlus,
  Wand2,
  X,
} from "lucide-react";
import { baseCurrencySymbol } from "@/lib/currency";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { AnimatedFlipTimer } from "@/components/ui/AnimatedFlipTimer";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

type MarketingTab = "flash-deals" | "coupons" | "subscribers" | "affiliate" | "club-points";
type CouponScope = "cart_base" | "product_base" | "welcome_base";

interface FlashDealProductRow {
  product_id: number;
  name: string;
  price_formatted?: string;
  image?: string | null;
  discount: number;
  discount_type: "percent" | "amount";
  has_zero_discount?: boolean;
}

interface FlashDealItem {
  id: number;
  title: string;
  slug: string;
  start_date: number;
  end_date: number;
  start_date_iso: string;
  end_date_iso: string;
  status: boolean;
  featured: boolean;
  background_color: string;
  text_color: string;
  banner: string | null;
  banner_raw: string;
  state: "active" | "scheduled" | "expired";
  zero_discount_count?: number;
  has_zero_discount_warning?: boolean;
  products: FlashDealProductRow[];
}

interface CatalogProductLite {
  id: number;
  name: string;
  price_formatted: string;
  image?: string | null;
}

interface CouponItem {
  id: number;
  code: string;
  type: CouponScope;
  discount: number;
  discount_type: "percent" | "amount";
  min_buy: number;
  max_discount: number;
  product_ids?: number[];
  usage_limit?: number;
  per_user_limit?: number;
  note?: string;
  voucher_color?: string;
  banner?: string;
  start_date_iso: string;
  end_date_iso: string;
  status: boolean;
  is_expired: boolean;
  usage_count: number;
}

interface SubscriberItem {
  id: number;
  email: string;
  created_at: string;
}

interface AffiliatePayload {
  config: {
    affiliate_signup_enabled: boolean;
    affiliate_auto_approve: boolean;
    affiliate_commission_rate: number;
    affiliate_min_withdraw: number;
    affiliate_cookie_days: number;
  };
  affiliates: Array<{
    id: number;
    user_name: string;
    user_email: string;
    balance: number;
    status: number;
    created_at?: string;
  }>;
}

interface ClubPointsPayload {
  config: {
    club_point_enabled: boolean;
    club_point_per_currency: number;
    club_point_convert_rate: number;
    club_point_min_convert: number;
  };
  points: Array<{
    id: number;
    user_name: string;
    user_email?: string;
    points: number;
    convert_status: number;
    created_at?: string;
  }>;
}

function todayIso(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

const VOUCHER_SWATCHES = ["#4F46E5", "#E11D48", "#059669", "#D97706", "#0284C7", "#17171C"];

const FLASH_BANNER_PRESETS = [
  { label: "Tech Drop", url: "/uploads/marketing/flash-tech-drop.jpg" },
  { label: "Lifestyle Drop", url: "/uploads/marketing/flash-lifestyle-drop.jpg" },
];

const COUPON_BANNER_PRESETS = [
  { label: "New User Gift", url: "/uploads/marketing/coupon-new-user-welcome.jpg" },
  { label: "Mega Voucher", url: "/uploads/marketing/coupon-mega-voucher.jpg" },
];

function couponScopeLabel(type: CouponScope, productCount = 0): string {
  if (type === "welcome_base") return tr("New User (First Order)");
  if (type === "product_base") return tr("Product-Wise ({n} items)", { n: productCount });
  return tr("Total Order (Cart-Wide)");
}

function couponScopeShort(type: CouponScope): string {
  if (type === "welcome_base") return tr("New User");
  if (type === "product_base") return tr("Product-Wise");
  return tr("Total Order");
}

function ProductThumb({ src, alt, size = "md" }: { src?: string | null; alt: string; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-xl";
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={`${cls} shrink-0 border border-[var(--admin-line)] bg-[var(--admin-bg)] object-cover`}
        loading="lazy"
      />
    );
  }
  return (
    <div className={`${cls} flex shrink-0 items-center justify-center border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]`}>
      <ImageIcon className="h-4 w-4" />
    </div>
  );
}

const themeFieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

const themeBtnOutlineCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-2 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] active:scale-[0.98] cursor-pointer";

const themeBtnDangerCls =
  "inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-danger)] transition hover:opacity-90 active:scale-[0.98] cursor-pointer";

function AdminMarketingHubInner() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const urlTab = (searchParams.get("tab") || "flash-deals") as MarketingTab;
  const validTabs: MarketingTab[] = ["flash-deals", "coupons", "subscribers", "affiliate", "club-points"];
  const activeTab: MarketingTab = validTabs.includes(urlTab) ? urlTab : "flash-deals";

  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  useEffect(() => {
    if (activeTab === "subscribers" && viewMode === "kanban") {
      setViewMode("table");
    }
  }, [activeTab, viewMode]);

  // Queries
  const { data: flashData, isLoading: loadingFlash } = useQuery({
    queryKey: ["admin-flash-deals"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{
        deals: FlashDealItem[];
        catalog_products: CatalogProductLite[];
        zero_discount_warning_deals_count?: number;
        zero_discount_warning_items_count?: number;
      }>>("/admin/flash-deals")).data.data,
  });

  const { data: coupons = [], isLoading: loadingCoupons } = useQuery({
    queryKey: ["admin-coupons"],
    queryFn: async () => (await apiClient.get<ApiResponse<CouponItem[]>>("/admin/coupons")).data.data || [],
  });

  const { data: subscribers = [], isLoading: loadingSubs } = useQuery({
    queryKey: ["admin-subscribers"],
    queryFn: async () => (await apiClient.get<ApiResponse<SubscriberItem[]>>("/admin/subscribers")).data.data || [],
  });

  const { data: affiliateData, isLoading: loadingAffiliate } = useQuery({
    queryKey: ["admin-marketing-affiliate"],
    queryFn: async () => (await apiClient.get<ApiResponse<AffiliatePayload>>("/admin/marketing/affiliate")).data.data,
    enabled: activeTab === "affiliate",
  });

  const { data: clubPointsData, isLoading: loadingClubPoints } = useQuery({
    queryKey: ["admin-marketing-club-points"],
    queryFn: async () => (await apiClient.get<ApiResponse<ClubPointsPayload>>("/admin/marketing/club-points")).data.data,
    enabled: activeTab === "club-points",
  });

  const { data: hpSettingsRes } = useQuery({
    queryKey: ["admin-website-homepage-settings"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ settings: Record<string, unknown> }>>("/admin/website/homepage-settings")).data.data,
    enabled: activeTab === "flash-deals",
  });

  // --- Modals ---
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [hpSyncModalOpen, setHpSyncModalOpen] = useState(false);
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [affConfigModalOpen, setAffConfigModalOpen] = useState(false);
  const [cpConfigModalOpen, setCpConfigModalOpen] = useState(false);
  const [bonusModalOpen, setBonusModalOpen] = useState(false);

  // Homepage Flash Deal Quick-Sync state
  const [hpFlashSync, setHpFlashSync] = useState({
    show_flash_deals: true,
    todays_deal_bg_color: "#111827",
    todays_deal_text_color: "light",
    todays_deal_large_banner: "/uploads/marketing/flash-tech-drop.jpg",
  });
  useEffect(() => {
    const s = hpSettingsRes?.settings;
    if (s) {
      setHpFlashSync({
        show_flash_deals: s.show_flash_deals !== false,
        todays_deal_bg_color: String(s.todays_deal_bg_color || "#111827"),
        todays_deal_text_color: s.todays_deal_text_color === "dark" ? "dark" : "light",
        todays_deal_large_banner: String(s.todays_deal_large_banner || ""),
      });
    }
  }, [hpSettingsRes?.settings]);

  // Flash Deal Form & Filters
  const [editingDealId, setEditingDealId] = useState<number | null>(null);
  const [dealPreviewDevice, setDealPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [dealSearch, setDealSearch] = useState("");
  const [dealStatusFilter, setDealStatusFilter] = useState<"all" | "active" | "scheduled" | "expired">("all");
  const [bulkDiscountVal, setBulkDiscountVal] = useState("20");
  const [bulkDiscountType, setBulkDiscountType] = useState<"percent" | "amount">("percent");
  const [dealForm, setDealForm] = useState({
    title: "",
    start_date: todayIso(0),
    end_date: todayIso(14),
    background_color: "#111827",
    text_color: "white",
    banner: "/uploads/marketing/flash-tech-drop.jpg",
    featured: true,
    status: true,
    products: [] as FlashDealProductRow[],
  });
  const [dealProdSearch, setDealProdSearch] = useState("");
  const [savingDeal, setSavingDeal] = useState(false);

  // Coupon Form & Filters
  const [editingCouponId, setEditingCouponId] = useState<number | null>(null);
  const [couponSearch, setCouponSearch] = useState("");
  const [couponFilter, setCouponFilter] = useState<"all" | "active" | "paused" | "expired">("all");
  const [couponScopeFilter, setCouponScopeFilter] = useState<"all" | CouponScope>("all");
  const [couponProdSearch, setCouponProdSearch] = useState("");
  const [couponForm, setCouponForm] = useState({
    code: "",
    type: "cart_base" as CouponScope,
    discount: "15",
    discount_type: "percent" as "percent" | "amount",
    min_buy: "0",
    max_discount: "0",
    usage_limit: "0",
    per_user_limit: "1",
    note: "",
    voucher_color: "#4F46E5",
    banner: "",
    product_ids: [] as number[],
    start_date: todayIso(0),
    end_date: todayIso(60),
    status: true,
  });
  const [savingCoupon, setSavingCoupon] = useState(false);

  // Subscribers State
  const [subSearch, setSubSearch] = useState("");
  const [editingSubId, setEditingSubId] = useState<number | null>(null);
  const [subEmailInput, setSubEmailInput] = useState("");
  const [savingSub, setSavingSub] = useState(false);
  const [bulkEmailsText, setBulkEmailsText] = useState("");
  const [selectedSubIds, setSelectedSubIds] = useState<number[]>([]);
  const [selectedDealIds, setSelectedDealIds] = useState<number[]>([]);
  const [selectedCouponIds, setSelectedCouponIds] = useState<number[]>([]);
  const [selectedAffIds, setSelectedAffIds] = useState<number[]>([]);
  const [selectedCpIds, setSelectedCpIds] = useState<number[]>([]);

  const runBulkAction = async (
    entity: "flash_deals" | "coupons" | "affiliates" | "club_points",
    action: "activate" | "deactivate" | "delete",
    ids: number[],
    label: string,
    queryKeys: string[],
    clearSelection: () => void
  ) => {
    if (ids.length === 0) return;
    const isDelete = action === "delete";
    const ok = await confirmAction({
      title: tr("{label} {n} selected item(s)?", { label, n: ids.length }),
      confirmButtonText: label,
      icon: isDelete ? "warning" : "question",
      danger: isDelete,
    });
    if (!ok) return;
    try {
      await apiClient.post("/admin/marketing/bulk-action", { entity, action, ids });
      clearSelection();
      await notifySuccess(tr("Bulk action applied to {n} item(s)", { n: ids.length }));
      for (const k of queryKeys) qc.invalidateQueries({ queryKey: [k] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // Affiliate State
  const [affSearch, setAffSearch] = useState("");
  const [affFilter, setAffFilter] = useState<"all" | "approved" | "pending">("all");
  const [simOrderAmount, setSimOrderAmount] = useState("5000");
  const [affConfig, setAffConfig] = useState({
    affiliate_signup_enabled: true,
    affiliate_auto_approve: false,
    affiliate_commission_rate: "5",
    affiliate_min_withdraw: "500",
    affiliate_cookie_days: "30",
  });
  useEffect(() => {
    if (affiliateData?.config) {
      setAffConfig({
        affiliate_signup_enabled: Boolean(affiliateData.config.affiliate_signup_enabled),
        affiliate_auto_approve: Boolean(affiliateData.config.affiliate_auto_approve),
        affiliate_commission_rate: String(affiliateData.config.affiliate_commission_rate ?? 5),
        affiliate_min_withdraw: String(affiliateData.config.affiliate_min_withdraw ?? 500),
        affiliate_cookie_days: String(affiliateData.config.affiliate_cookie_days ?? 30),
      });
    }
  }, [affiliateData?.config]);

  // Club Points State (Direct Checkout Discount Redemption — Zero Wallet)
  const [cpSearch, setCpSearch] = useState("");
  const [cpFilter, setCpFilter] = useState<"all" | "available" | "redeemed">("all");
  const [simSpend, setSimSpend] = useState("1000");
  const [bonusEmail, setBonusEmail] = useState("");
  const [bonusPoints, setBonusPoints] = useState("100");
  const [cpConfig, setCpConfig] = useState({
    club_point_enabled: true,
    club_point_per_currency: "1",
    club_point_convert_rate: "10",
    club_point_min_convert: "100",
  });
  useEffect(() => {
    if (clubPointsData?.config) {
      setCpConfig({
        club_point_enabled: Boolean(clubPointsData.config.club_point_enabled),
        club_point_per_currency: String(clubPointsData.config.club_point_per_currency ?? 1),
        club_point_convert_rate: String(clubPointsData.config.club_point_convert_rate ?? 10),
        club_point_min_convert: String(clubPointsData.config.club_point_min_convert ?? 100),
      });
    }
  }, [clubPointsData?.config]);

  const deals = flashData?.deals || [];
  const catalogProducts = flashData?.catalog_products || [];
  const catalogMap = useMemo(() => {
    const m = new Map<number, CatalogProductLite>();
    for (const p of catalogProducts) m.set(p.id, p);
    return m;
  }, [catalogProducts]);

  const filteredDeals = useMemo(() => {
    const q = dealSearch.trim().toLowerCase();
    return deals.filter((d) => {
      if (q && !d.title.toLowerCase().includes(q)) return false;
      if (dealStatusFilter !== "all" && d.state !== dealStatusFilter) return false;
      return true;
    });
  }, [deals, dealSearch, dealStatusFilter]);

  const filteredCoupons = useMemo(() => {
    const q = couponSearch.trim().toLowerCase();
    return coupons.filter((c) => {
      if (q && !c.code.toLowerCase().includes(q) && !(c.note || "").toLowerCase().includes(q)) return false;
      if (couponScopeFilter !== "all" && c.type !== couponScopeFilter) return false;
      if (couponFilter === "active") return c.status && !c.is_expired;
      if (couponFilter === "paused") return !c.status && !c.is_expired;
      if (couponFilter === "expired") return c.is_expired;
      return true;
    });
  }, [coupons, couponSearch, couponFilter, couponScopeFilter]);

  const filteredCatalog = useMemo(() => {
    const q = dealProdSearch.trim().toLowerCase();
    return catalogProducts.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 40);
  }, [catalogProducts, dealProdSearch]);

  const filteredCouponCatalog = useMemo(() => {
    const q = couponProdSearch.trim().toLowerCase();
    return catalogProducts.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 40);
  }, [catalogProducts, couponProdSearch]);

  const selectedCouponProducts = useMemo(() => {
    return couponForm.product_ids
      .map((id) => catalogMap.get(id))
      .filter((p): p is CatalogProductLite => Boolean(p));
  }, [couponForm.product_ids, catalogMap]);

  const parsedBulkEmails = useMemo(() => {
    return Array.from(
      new Set(
        bulkEmailsText
          .split(/[\s,;]+/)
          .map((s) => s.trim().toLowerCase())
          .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
      )
    );
  }, [bulkEmailsText]);

  const filteredSubs = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return subscribers.filter((s) => !q || s.email.toLowerCase().includes(q));
  }, [subscribers, subSearch]);

  const filteredAffiliates = useMemo(() => {
    const q = affSearch.trim().toLowerCase();
    return (affiliateData?.affiliates || []).filter((a) => {
      if (q && !a.user_name.toLowerCase().includes(q) && !a.user_email.toLowerCase().includes(q)) return false;
      if (affFilter === "approved") return Boolean(a.status);
      if (affFilter === "pending") return !a.status;
      return true;
    });
  }, [affiliateData?.affiliates, affSearch, affFilter]);

  const filteredClubPoints = useMemo(() => {
    const q = cpSearch.trim().toLowerCase();
    return (clubPointsData?.points || []).filter((pt) => {
      if (q && !pt.user_name.toLowerCase().includes(q) && !(pt.user_email || "").toLowerCase().includes(q)) return false;
      if (cpFilter === "redeemed") return Boolean(pt.convert_status);
      if (cpFilter === "available") return !pt.convert_status;
      return true;
    });
  }, [clubPointsData?.points, cpSearch, cpFilter]);

  // --- Flash Deal Handlers ---
  const openCreateDealModal = () => {
    setEditingDealId(null);
    setDealProdSearch("");
    setDealForm({
      title: "",
      start_date: todayIso(0),
      end_date: todayIso(14),
      background_color: "#111827",
      text_color: "white",
      banner: "/uploads/marketing/flash-tech-drop.jpg",
      featured: true,
      status: true,
      products: [],
    });
    setDealModalOpen(true);
  };

  const openEditDealModal = (d: FlashDealItem) => {
    setEditingDealId(d.id);
    setDealProdSearch("");
    setDealForm({
      title: d.title,
      start_date: d.start_date_iso,
      end_date: d.end_date_iso,
      background_color: d.background_color,
      text_color: d.text_color,
      banner: d.banner_raw || d.banner || "",
      featured: d.featured,
      status: d.status,
      products: d.products.map((p) => ({
        ...p,
        image: p.image || catalogMap.get(p.product_id)?.image || null,
      })),
    });
    setDealModalOpen(true);
  };

  const applyBulkDiscount = async () => {
    if (dealForm.products.length === 0) return;
    const v = Math.max(0, Number(bulkDiscountVal) || 0);
    const ok = await confirmAction({
      title: tr("Apply {val}{unit} discount to all {n} selected products?", {
        val: v,
        unit: bulkDiscountType === "percent" ? "%" : ` ${baseCurrencySymbol()}`,
        n: dealForm.products.length,
      }),
      confirmButtonText: tr("Apply to All"),
      icon: "question",
    });
    if (!ok) return;
    setDealForm((f) => ({
      ...f,
      products: f.products.map((p) => ({ ...p, discount: v, discount_type: bulkDiscountType })),
    }));
    await notifySuccess(tr("Bulk discount applied"));
  };

  const clearSelectedDealProducts = async () => {
    if (dealForm.products.length === 0) return;
    const ok = await confirmAction({
      title: tr("Clear all {n} selected products?", { n: dealForm.products.length }),
      confirmButtonText: tr("Clear All"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setDealForm((f) => ({ ...f, products: [] }));
  };

  const handleSaveHomepageFlashSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Update Homepage Flash Deal Section Settings?"),
      text: tr("Syncs directly with Homepage Settings → Promo & Level Banners."),
      confirmButtonText: tr("Save & Sync"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const merged = { ...(hpSettingsRes?.settings || {}), ...hpFlashSync };
      await apiClient.put("/admin/website/homepage-settings", { settings: merged });
      setHpSyncModalOpen(false);
      await notifySuccess(tr("Homepage Flash Deal settings synced"));
      qc.invalidateQueries({ queryKey: ["admin-website-homepage-settings"] });
      qc.invalidateQueries({ queryKey: ["bootstrap"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: editingDealId ? tr("Update Flash Deal?") : tr("Create Flash Deal?"),
      text: tr("{title} with {n} product(s) will sync live to the storefront.", {
        title: dealForm.title,
        n: dealForm.products.length,
      }),
      confirmButtonText: editingDealId ? tr("Save Changes") : tr("Publish Deal"),
      icon: "question",
    });
    if (!ok) return;

    setSavingDeal(true);
    try {
      const payload = {
        ...dealForm,
        products: dealForm.products.map((p) => ({
          product_id: p.product_id,
          discount: Number(p.discount) || 0,
          discount_type: p.discount_type,
        })),
      };
      if (editingDealId) {
        await apiClient.put(`/admin/flash-deals/${editingDealId}`, payload);
        await notifySuccess(tr("Flash Deal updated"));
      } else {
        await apiClient.post("/admin/flash-deals", payload);
        await notifySuccess(tr("Flash Deal created"));
      }
      setDealModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-flash-deals"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingDeal(false);
    }
  };

  const handleDealAction = async (d: FlashDealItem, action: "toggle" | "featured" | "duplicate" | "delete") => {
    const ok = await confirmAction({
      title:
        action === "delete"
          ? tr('Delete Flash Deal "{title}"?', { title: d.title })
          : action === "duplicate"
          ? tr('Duplicate "{title}"?', { title: d.title })
          : tr('Update "{title}"?', { title: d.title }),
      confirmButtonText: tr("Confirm"),
      icon: action === "delete" ? "warning" : "question",
      danger: action === "delete",
    });
    if (!ok) return;
    try {
      if (action === "delete") await apiClient.delete(`/admin/flash-deals/${d.id}`);
      else await apiClient.post(`/admin/flash-deals/${d.id}/${action}`);
      await notifySuccess(tr("Flash Deal updated"));
      qc.invalidateQueries({ queryKey: ["admin-flash-deals"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Coupon Handlers ---
  const openCreateCouponModal = () => {
    setEditingCouponId(null);
    setCouponProdSearch("");
    setCouponForm({
      code: "",
      type: "cart_base",
      discount: "15",
      discount_type: "percent",
      min_buy: "0",
      max_discount: "0",
      usage_limit: "0",
      per_user_limit: "1",
      note: "",
      voucher_color: "#4F46E5",
      banner: "/uploads/marketing/coupon-mega-voucher.jpg",
      product_ids: [],
      start_date: todayIso(0),
      end_date: todayIso(60),
      status: true,
    });
    setCouponModalOpen(true);
  };

  const openEditCouponModal = (c: CouponItem) => {
    setEditingCouponId(c.id);
    setCouponProdSearch("");
    setCouponForm({
      code: c.code,
      type: c.type,
      discount: String(c.discount),
      discount_type: c.discount_type,
      min_buy: String(c.min_buy || 0),
      max_discount: String(c.max_discount || 0),
      usage_limit: String(c.usage_limit || 0),
      per_user_limit: String(c.per_user_limit ?? 1),
      note: c.note || "",
      voucher_color: c.voucher_color || "#4F46E5",
      banner: c.banner || "",
      product_ids: c.product_ids || [],
      start_date: c.start_date_iso,
      end_date: c.end_date_iso,
      status: c.status,
    });
    setCouponModalOpen(true);
  };

  const clearSelectedCouponProducts = async () => {
    if (couponForm.product_ids.length === 0) return;
    const ok = await confirmAction({
      title: tr("Clear all {n} selected products?", { n: couponForm.product_ids.length }),
      confirmButtonText: tr("Clear All"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setCouponForm((f) => ({ ...f, product_ids: [] }));
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: editingCouponId
        ? tr("Update coupon {code}?", { code: couponForm.code.toUpperCase() })
        : tr("Create coupon {code}?", { code: couponForm.code.toUpperCase() }),
      text: couponScopeLabel(couponForm.type, couponForm.product_ids.length),
      confirmButtonText: editingCouponId ? tr("Save Changes") : tr("Create Coupon"),
      icon: "question",
    });
    if (!ok) return;

    setSavingCoupon(true);
    try {
      const payload = {
        ...couponForm,
        code: couponForm.code.trim().toUpperCase(),
        discount: Number(couponForm.discount) || 0,
        min_buy: Number(couponForm.min_buy) || 0,
        max_discount: Number(couponForm.max_discount) || 0,
        usage_limit: Number(couponForm.usage_limit) || 0,
        per_user_limit: Number(couponForm.per_user_limit) || 0,
      };
      if (editingCouponId) {
        await apiClient.put(`/admin/coupons/${editingCouponId}`, payload);
        await notifySuccess(tr("Coupon updated"));
      } else {
        await apiClient.post("/admin/coupons", payload);
        await notifySuccess(tr("Coupon created"));
      }
      setCouponModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-coupons"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleCouponAction = async (c: CouponItem, action: "toggle" | "duplicate" | "delete") => {
    const ok = await confirmAction({
      title:
        action === "delete"
          ? tr("Delete coupon {code}?", { code: c.code })
          : action === "duplicate"
          ? tr("Duplicate coupon {code}?", { code: c.code })
          : tr("Toggle coupon {code}?", { code: c.code }),
      confirmButtonText: tr("Confirm"),
      icon: action === "delete" ? "warning" : "question",
      danger: action === "delete",
    });
    if (!ok) return;
    try {
      if (action === "delete") await apiClient.delete(`/admin/coupons/${c.id}`);
      else await apiClient.post(`/admin/coupons/${c.id}/${action}`);
      await notifySuccess(tr("Coupon updated"));
      qc.invalidateQueries({ queryKey: ["admin-coupons"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Subscriber Handlers ---
  const openCreateSubModal = () => {
    setEditingSubId(null);
    setSubEmailInput("");
    setSubModalOpen(true);
  };

  const openEditSubModal = (s: SubscriberItem) => {
    setEditingSubId(s.id);
    setSubEmailInput(s.email);
    setSubModalOpen(true);
  };

  const handleSaveSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subEmailInput.trim()) return;
    const ok = await confirmAction({
      title: editingSubId ? tr("Update subscriber email?") : tr("Add subscriber?"),
      text: subEmailInput.trim(),
      confirmButtonText: editingSubId ? tr("Save Changes") : tr("Add Subscriber"),
      icon: "question",
    });
    if (!ok) return;
    setSavingSub(true);
    try {
      if (editingSubId) {
        await apiClient.put(`/admin/subscribers/${editingSubId}`, { email: subEmailInput.trim() });
        await notifySuccess(tr("Subscriber updated"));
      } else {
        await apiClient.post("/admin/subscribers", { email: subEmailInput.trim() });
        await notifySuccess(tr("Subscriber added"));
      }
      setSubModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-subscribers"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteSubscriber = async (s: SubscriberItem) => {
    const ok = await confirmAction({
      title: tr("Remove {email}?", { email: s.email }),
      confirmButtonText: tr("Remove"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/subscribers/${s.id}`);
      setSelectedSubIds((ids) => ids.filter((id) => id !== s.id));
      await notifySuccess(tr("Subscriber removed"));
      qc.invalidateQueries({ queryKey: ["admin-subscribers"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleBulkImportSubs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkEmailsText.trim()) return;
    const ok = await confirmAction({
      title: tr("Import {n} valid email(s)?", { n: parsedBulkEmails.length }),
      text: tr("Invalid or duplicate emails will be skipped automatically."),
      confirmButtonText: tr("Import Now"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const r = await apiClient.post("/admin/subscribers/bulk-import", { emails: bulkEmailsText });
      setBulkEmailsText("");
      setBulkImportOpen(false);
      await notifySuccess(r.data.message || tr("Subscribers imported"));
      qc.invalidateQueries({ queryKey: ["admin-subscribers"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleBulkDeleteSubs = async () => {
    if (selectedSubIds.length === 0) return;
    const ok = await confirmAction({
      title: tr("Delete {n} selected subscriber(s)?", { n: selectedSubIds.length }),
      confirmButtonText: tr("Yes, Delete"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.post("/admin/subscribers/bulk-delete", { ids: selectedSubIds });
      setSelectedSubIds([]);
      await notifySuccess(tr("Subscribers removed"));
      qc.invalidateQueries({ queryKey: ["admin-subscribers"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleCopyAllSubs = async () => {
    if (filteredSubs.length === 0) return;
    const ok = await confirmAction({
      title: tr("Copy {n} email(s) to clipboard?", { n: filteredSubs.length }),
      confirmButtonText: tr("Copy All"),
      icon: "question",
    });
    if (!ok) return;
    await navigator.clipboard.writeText(filteredSubs.map((s) => s.email).join(", "));
    await notifySuccess(tr("Copied {n} emails", { n: filteredSubs.length }));
  };

  const handleExportSubsCsv = async () => {
    if (subscribers.length === 0) return;
    const ok = await confirmAction({
      title: tr("Export {n} subscribers as CSV?", { n: subscribers.length }),
      confirmButtonText: tr("Download CSV"),
      icon: "question",
    });
    if (!ok) return;
    const csv = "id,email,subscribed_at\n" + subscribers.map((s) => `${s.id},"${s.email}","${s.created_at}"`).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `subscribers-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    await notifySuccess(tr("CSV exported"));
  };

  // --- Affiliate Handlers ---
  const handleSaveAffiliateConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({ title: tr("Save Affiliate Program settings?"), confirmButtonText: tr("Save Settings"), icon: "question" });
    if (!ok) return;
    try {
      await apiClient.put("/admin/marketing/affiliate/config", {
        affiliate_signup_enabled: affConfig.affiliate_signup_enabled,
        affiliate_auto_approve: affConfig.affiliate_auto_approve,
        affiliate_commission_rate: Number(affConfig.affiliate_commission_rate) || 0,
        affiliate_min_withdraw: Number(affConfig.affiliate_min_withdraw) || 0,
        affiliate_cookie_days: Number(affConfig.affiliate_cookie_days) || 30,
      });
      setAffConfigModalOpen(false);
      await notifySuccess(tr("Affiliate settings saved"));
      qc.invalidateQueries({ queryKey: ["admin-marketing-affiliate"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleToggleAffiliate = async (a: AffiliatePayload["affiliates"][number]) => {
    const ok = await confirmAction({
      title: a.status ? tr("Pause {name}?", { name: a.user_name }) : tr("Approve {name}?", { name: a.user_name }),
      confirmButtonText: tr("Confirm"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/marketing/affiliate/${a.id}/toggle`);
      await notifySuccess(tr("Affiliate partner updated"));
      qc.invalidateQueries({ queryKey: ["admin-marketing-affiliate"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Club Points Handlers (Checkout Discount Redemption) ---
  const handleSaveClubPointsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({ title: tr("Save Club Points discount rules?"), confirmButtonText: tr("Save Settings"), icon: "question" });
    if (!ok) return;
    try {
      await apiClient.put("/admin/marketing/club-points/config", {
        club_point_enabled: cpConfig.club_point_enabled,
        club_point_per_currency: Number(cpConfig.club_point_per_currency) || 0,
        club_point_convert_rate: Number(cpConfig.club_point_convert_rate) || 10,
        club_point_min_convert: Number(cpConfig.club_point_min_convert) || 100,
      });
      setCpConfigModalOpen(false);
      await notifySuccess(tr("Club Points rules saved"));
      qc.invalidateQueries({ queryKey: ["admin-marketing-club-points"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleAwardBonusPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bonusEmail.trim()) return;
    const ok = await confirmAction({
      title: tr("Award {pts} bonus points?", { pts: bonusPoints }),
      text: bonusEmail.trim(),
      confirmButtonText: tr("Award Points"),
      icon: "question",
    });
    if (!ok) return;
    try {
      const r = await apiClient.post("/admin/marketing/club-points/award", {
        email: bonusEmail.trim(),
        points: Number(bonusPoints) || 0,
      });
      setBonusEmail("");
      setBonusPoints("100");
      setBonusModalOpen(false);
      await notifySuccess(r.data.message || tr("Bonus points awarded"));
      qc.invalidateQueries({ queryKey: ["admin-marketing-club-points"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleRedeemClubPoint = async (pt: ClubPointsPayload["points"][number]) => {
    const ok = await confirmAction({
      title: pt.convert_status
        ? tr("Mark {pts} pts as Available again?", { pts: pt.points })
        : tr("Mark {pts} pts as Redeemed at checkout?", { pts: pt.points }),
      text: pt.user_name,
      confirmButtonText: tr("Confirm"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/marketing/club-points/${pt.id}/redeem`);
      await notifySuccess(tr("Reward status updated"));
      qc.invalidateQueries({ queryKey: ["admin-marketing-club-points"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const cpRate = Math.max(1, Number(cpConfig.club_point_convert_rate) || 10);

  const headerMeta: Record<MarketingTab, { title: string; subtitle: string; badge: string }> = {
    "flash-deals": {
      title: tr("Flash Deals & Campaign Studio"),
      subtitle: tr("Launch timed markdowns, attach catalog products with thumbnails, preview live, and sync homepage banners."),
      badge: `${deals.filter((d) => d.status && d.state !== "expired").length} ${tr("Active")}`,
    },
    coupons: {
      title: tr("Coupons & Promotional Vouchers"),
      subtitle: tr("Create Total Order, Product-Wise, or New User (First Order) discount codes with live ticket previews."),
      badge: `${coupons.filter((c) => c.status && !c.is_expired).length} ${tr("Active")}`,
    },
    subscribers: {
      title: tr("Newsletter Subscribers"),
      subtitle: tr("Add, edit, bulk-import, filter, and export your storefront email audience."),
      badge: `${subscribers.length} ${tr("Total")}`,
    },
    affiliate: {
      title: tr("Affiliate Partner Program"),
      subtitle: tr("Configure referral commissions, cookie attribution, payout rules, and approve partners."),
      badge: `${affiliateData?.affiliates?.length || 0} ${tr("Partners")}`,
    },
    "club-points": {
      title: tr("Club Points & Checkout Rewards"),
      subtitle: tr("Configure earn-per-spend and direct checkout discount redemption rules — no wallet required."),
      badge: `${clubPointsData?.points?.length || 0} ${tr("Entries")}`,
    },
  };

  const currentMeta = headerMeta[activeTab];

  return (
    <div className="space-y-5">
      {/* Native Theme-Synced Admin Header (Zero duplicate inner tab bar) */}
      <AdminPageHeader
        title={currentMeta.title}
        subtitle={currentMeta.subtitle}
        badge={currentMeta.badge}
        actions={
          <>
            {activeTab === "flash-deals" && (
              <>
                <Link href="/flash-deals" target="_blank" className={themeBtnOutlineCls}>
                  {tr("Live Storefront")} <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <button type="button" onClick={() => setHpSyncModalOpen(true)} className={themeBtnOutlineCls}>
                  <Settings2 className="h-3.5 w-3.5" /> {tr("Homepage Sync")}
                </button>
                <button
                  type="button"
                  onClick={openCreateDealModal}
                  className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> {tr("New Flash Deal")}
                </button>
              </>
            )}

            {activeTab === "coupons" && (
              <button
                type="button"
                onClick={openCreateCouponModal}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <Plus className="h-4 w-4" /> {tr("New Coupon")}
              </button>
            )}

            {activeTab === "subscribers" && (
              <>
                <button type="button" onClick={() => setBulkImportOpen(true)} className={themeBtnOutlineCls}>
                  <Upload className="h-3.5 w-3.5" /> {tr("Bulk Import")}
                </button>
                <button
                  type="button"
                  onClick={openCreateSubModal}
                  className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> {tr("Add Subscriber")}
                </button>
              </>
            )}

            {activeTab === "affiliate" && (
              <button
                type="button"
                onClick={() => setAffConfigModalOpen(true)}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <Sliders className="h-4 w-4" /> {tr("Program Rules & Simulator")}
              </button>
            )}

            {activeTab === "club-points" && (
              <>
                <button type="button" onClick={() => setCpConfigModalOpen(true)} className={themeBtnOutlineCls}>
                  <Sliders className="h-3.5 w-3.5" /> {tr("Discount Rules & Simulator")}
                </button>
                <button
                  type="button"
                  onClick={() => setBonusModalOpen(true)}
                  className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
                >
                  <Gift className="h-4 w-4" /> {tr("Award Bonus Points")}
                </button>
              </>
            )}
          </>
        }
      />

      {/* ======================== TAB 1: FLASH DEALS ======================== */}
      {activeTab === "flash-deals" && (
        <div className="space-y-4">
          {deals.some((d) => d.has_zero_discount_warning) && (
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-black text-amber-950">
                    {tr("Active flash deal warning: {items} product entry(s) across {deals} campaign(s) have 0 discount", {
                      items:
                        flashData?.zero_discount_warning_items_count ??
                        deals.reduce((sum, d) => sum + (d.has_zero_discount_warning ? d.zero_discount_count ?? 0 : 0), 0),
                      deals:
                        flashData?.zero_discount_warning_deals_count ??
                        deals.filter((d) => d.has_zero_discount_warning).length,
                    })}
                  </p>
                  <p className="text-[11px] text-amber-800">
                    {tr(
                      "Entries with 0 discount do not apply a flash deal price and will not override product or category discounts. Edit the affected campaigns to set a discount greater than 0 or remove those products."
                    )}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {deals
                  .filter((d) => d.has_zero_discount_warning)
                  .map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => openEditDealModal(d)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      {d.title} ({d.zero_discount_count})
                    </button>
                  ))}
              </div>
            </div>
          )}

          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={dealSearch}
                  onChange={(e) => setDealSearch(e.target.value)}
                  placeholder={tr("Search flash deals...")}
                  className={`ps-9 ${themeFieldCls}`}
                />
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
                {(["all", "active", "scheduled", "expired"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDealStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                      dealStatusFilter === st
                        ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                        : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    {tr(st)}
                  </button>
                ))}
              </div>
              {selectedDealIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 py-1">
                  <span className="text-[11px] font-black text-[var(--admin-ink)]">
                    {selectedDealIds.length} {tr("selected")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("flash_deals", "activate", selectedDealIds, tr("Activate"), ["admin-flash-deals", "homepage"], () => setSelectedDealIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-success)] border border-[var(--admin-success-border)] cursor-pointer"
                  >
                    {tr("Activate")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("flash_deals", "deactivate", selectedDealIds, tr("Pause"), ["admin-flash-deals", "homepage"], () => setSelectedDealIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-warning)] border border-[var(--admin-warning-border)] cursor-pointer"
                  >
                    {tr("Pause")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("flash_deals", "delete", selectedDealIds, tr("Delete"), ["admin-flash-deals", "homepage"], () => setSelectedDealIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-danger-bg)] px-2 py-1 text-[10px] font-bold text-[var(--admin-danger)] border border-[var(--admin-danger-border)] cursor-pointer"
                  >
                    {tr("Delete")}
                  </button>
                </div>
              )}
            </div>
            <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban />
          </div>

          {loadingFlash ? (
            <TableSkeleton rows={5} cols={6} />
          ) : viewMode === "table" ? (
            <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select all flash deals")}
                        checked={filteredDeals.length > 0 && selectedDealIds.length === filteredDeals.length}
                        onChange={(e) => setSelectedDealIds(e.target.checked ? filteredDeals.map((d) => d.id) : [])}
                      />
                    </th>
                    <th className="px-4 py-3 text-start">{tr("Campaign")}</th>
                    <th className="px-4 py-3 text-start">{tr("Deal Products")}</th>
                    <th className="px-4 py-3 text-start">{tr("Live Countdown")}</th>
                    <th className="px-4 py-3 text-start">{tr("State")}</th>
                    <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {filteredDeals.map((d) => (
                    <tr key={d.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedDealIds.includes(d.id)}
                          onChange={(e) =>
                            setSelectedDealIds((ids) => (e.target.checked ? [...ids, d.id] : ids.filter((id) => id !== d.id)))
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--admin-line)]"
                            style={{ backgroundColor: d.background_color }}
                          >
                            {d.banner ? (
                              <img src={d.banner} alt={d.title} className="h-full w-full object-cover" />
                            ) : (
                              <Flame className="h-4 w-4 text-amber-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[var(--admin-ink)]">{d.title}</p>
                            <p className="truncate text-[10px] text-[var(--admin-muted)]">/flash-deal/{d.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex -space-x-2">
                            {d.products.slice(0, 4).map((p) => {
                              const img = p.image || catalogMap.get(p.product_id)?.image;
                              return img ? (
                                <img
                                  key={p.product_id}
                                  src={img}
                                  alt={p.name}
                                  title={p.name}
                                  className="h-7 w-7 rounded-full border-2 border-[var(--admin-card)] bg-[var(--admin-bg)] object-cover"
                                />
                              ) : (
                                <span
                                  key={p.product_id}
                                  title={p.name}
                                  className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--admin-card)] bg-[var(--admin-bg)] text-[9px] font-bold text-[var(--admin-muted)]"
                                >
                                  {p.name.slice(0, 1)}
                                </span>
                              );
                            })}
                          </div>
                          <span className="text-[11px] font-bold text-[var(--admin-muted)]">
                            {d.products.length} {tr("items")}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--admin-muted)]">
                        {d.state === "active" && d.end_date ? (
                          <AnimatedFlipTimer endTimestamp={d.end_date} mode="countdown" variant="admin-pill" />
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {d.start_date_iso} → {d.end_date_iso}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={d.state === "active" && d.status ? "success" : d.state === "scheduled" ? "info" : "default"}>
                            {d.status ? tr(d.state) : tr("Paused")}
                          </Badge>
                          {d.featured && <Badge tone="warning">{tr("Featured")}</Badge>}
                          {d.has_zero_discount_warning && (
                            <span
                              title={tr("{n} product(s) in this active campaign have 0 discount and will not apply", {
                                n: d.zero_discount_count ?? 0,
                              })}
                              className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                            >
                              <AlertTriangle className="h-2.5 w-2.5 text-amber-600" />
                              {d.zero_discount_count} {tr("at 0%")}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/flash-deal/${d.slug}`}
                            target="_blank"
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                            title={tr("View Live")}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditDealModal(d)}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                            title={tr("Edit")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDealAction(d, "featured")}
                            className={`rounded-lg border p-1.5 cursor-pointer ${
                              d.featured
                                ? "border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] text-[var(--admin-warning)]"
                                : "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-muted)]"
                            }`}
                            title={tr("Toggle Featured")}
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDealAction(d, "duplicate")}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
                            title={tr("Duplicate")}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDealAction(d, "toggle")}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 py-1 text-[10px] font-bold text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                          >
                            {d.status ? tr("Pause") : tr("Enable")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDealAction(d, "delete")}
                            className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                            title={tr("Delete")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredDeals.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[var(--admin-muted)]">
                        {tr("No flash deals match your filters.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredDeals.map((d) => (
                <div key={d.id} className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                  <div
                    className="relative h-40 overflow-hidden p-4"
                    style={{ backgroundColor: d.background_color, color: d.text_color === "dark" ? "#0f172a" : "#ffffff" }}
                  >
                    {d.banner && <img src={d.banner} alt={d.title} className="absolute inset-0 h-full w-full object-cover opacity-50" />}
                    <div className="relative flex h-full flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={d.state === "active" && d.status ? "success" : d.state === "scheduled" ? "info" : "default"}>
                            {d.status ? tr(d.state) : tr("Paused")}
                          </Badge>
                          {d.has_zero_discount_warning && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50/95 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              <AlertTriangle className="h-2.5 w-2.5 text-amber-600" />
                              {d.zero_discount_count} {tr("at 0%")}
                            </span>
                          )}
                        </div>
                        {d.featured && <Badge tone="warning">{tr("Featured")}</Badge>}
                      </div>
                      <div>
                        <h3 className="line-clamp-1 text-base font-black">{d.title}</h3>
                        <p className="text-[11px] opacity-85">
                          {d.start_date_iso} → {d.end_date_iso}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex -space-x-2">
                        {d.products.slice(0, 5).map((p) => {
                          const img = p.image || catalogMap.get(p.product_id)?.image;
                          return img ? (
                            <img key={p.product_id} src={img} alt={p.name} className="h-8 w-8 rounded-full border-2 border-[var(--admin-card)] object-cover" />
                          ) : (
                            <span key={p.product_id} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--admin-card)] bg-[var(--admin-bg)] text-[10px] font-bold">
                              {p.name.slice(0, 1)}
                            </span>
                          );
                        })}
                      </div>
                      <span className="text-xs font-bold text-[var(--admin-muted)]">
                        {d.products.length} {tr("Products")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                      <Link href={`/flash-deal/${d.slug}`} target="_blank" className={themeBtnOutlineCls}>
                        {tr("Preview")}
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditDealModal(d)}
                        className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer"
                      >
                        {tr("Edit")}
                      </button>
                      <button type="button" onClick={() => handleDealAction(d, "duplicate")} className={themeBtnOutlineCls} title={tr("Duplicate")}>
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDealAction(d, "delete")} className={themeBtnDangerCls} title={tr("Delete")}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {(["active", "scheduled", "expired"] as const).map((col) => {
                const items = filteredDeals.filter((d) => d.state === col);
                return (
                  <div key={col} className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
                    <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs font-black uppercase tracking-wider text-[var(--admin-ink)]">
                      <span>{tr(col)}</span>
                      <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px]">{items.length}</span>
                    </div>
                    <div className="space-y-2.5">
                      {items.map((d) => (
                        <div key={d.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-black text-[var(--admin-ink)]">{d.title}</p>
                            {d.featured && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" />}
                          </div>
                          <p className="mt-1 text-[10px] text-[var(--admin-muted)]">
                            {d.start_date_iso} → {d.end_date_iso} · {d.products.length} {tr("items")}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between">
                            <div className="flex -space-x-1.5">
                              {d.products.slice(0, 4).map((p) => {
                                const img = p.image || catalogMap.get(p.product_id)?.image;
                                return img ? (
                                  <img key={p.product_id} src={img} alt={p.name} className="h-6 w-6 rounded-full border border-[var(--admin-card)] object-cover" />
                                ) : null;
                              })}
                            </div>
                            <div className="flex items-center gap-1">
                              <button type="button" onClick={() => openEditDealModal(d)} className="admin-accent-btn rounded-lg px-2.5 py-1 text-[10px] font-black cursor-pointer">
                                {tr("Edit")}
                              </button>
                              <button type="button" onClick={() => handleDealAction(d, "delete")} className={themeBtnDangerCls}>
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                      {items.length === 0 && <p className="py-6 text-center text-[11px] text-[var(--admin-muted)]">{tr("No campaigns")}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 2: COUPONS ======================== */}
      {activeTab === "coupons" && (
        <div className="space-y-4">
          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={couponSearch}
                  onChange={(e) => setCouponSearch(e.target.value)}
                  placeholder={tr("Search coupon code or note...")}
                  className={`ps-9 ${themeFieldCls}`}
                />
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
                {(["all", "active", "paused", "expired"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCouponFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                      couponFilter === st
                        ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                        : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    {tr(st)}
                  </button>
                ))}
              </div>
              <Select
                value={couponScopeFilter}
                onChange={(e) => setCouponScopeFilter(e.target.value as "all" | CouponScope)}
                className={`h-9 w-44 text-xs ${themeFieldCls}`}
              >
                <option value="all">{tr("All Scopes")}</option>
                <option value="cart_base">{tr("Total Order")}</option>
                <option value="product_base">{tr("Product-Wise")}</option>
                <option value="welcome_base">{tr("New User (First Order)")}</option>
              </Select>
              {selectedCouponIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 py-1">
                  <span className="text-[11px] font-black text-[var(--admin-ink)]">
                    {selectedCouponIds.length} {tr("selected")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("coupons", "activate", selectedCouponIds, tr("Activate"), ["admin-coupons", "homepage"], () => setSelectedCouponIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-success)] border border-[var(--admin-success-border)] cursor-pointer"
                  >
                    {tr("Activate")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("coupons", "deactivate", selectedCouponIds, tr("Pause"), ["admin-coupons", "homepage"], () => setSelectedCouponIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-warning)] border border-[var(--admin-warning-border)] cursor-pointer"
                  >
                    {tr("Pause")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("coupons", "delete", selectedCouponIds, tr("Delete"), ["admin-coupons", "homepage"], () => setSelectedCouponIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-danger-bg)] px-2 py-1 text-[10px] font-bold text-[var(--admin-danger)] border border-[var(--admin-danger-border)] cursor-pointer"
                  >
                    {tr("Delete")}
                  </button>
                </div>
              )}
            </div>
            <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban />
          </div>

          {loadingCoupons ? (
            <TableSkeleton rows={5} cols={7} />
          ) : viewMode === "table" ? (
            <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select all coupons")}
                        checked={filteredCoupons.length > 0 && selectedCouponIds.length === filteredCoupons.length}
                        onChange={(e) => setSelectedCouponIds(e.target.checked ? filteredCoupons.map((c) => c.id) : [])}
                      />
                    </th>
                    <th className="px-4 py-3 text-start">{tr("Voucher Code")}</th>
                    <th className="px-4 py-3 text-start">{tr("Scope & Discount")}</th>
                    <th className="px-4 py-3 text-start">{tr("Rules & Usage")}</th>
                    <th className="px-4 py-3 text-start">{tr("Validity")}</th>
                    <th className="px-4 py-3 text-start">{tr("Status")}</th>
                    <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {filteredCoupons.map((c) => (
                    <tr key={c.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedCouponIds.includes(c.id)}
                          onChange={(e) =>
                            setSelectedCouponIds((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id)))
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {c.banner ? (
                            <img src={c.banner} alt={c.code} className="h-10 w-14 shrink-0 rounded-lg border border-[var(--admin-line)] object-cover" />
                          ) : (
                            <span className="h-9 w-2 rounded-full" style={{ backgroundColor: c.voucher_color || "#4F46E5" }} />
                          )}
                          <div>
                            <p className="font-mono text-sm font-black tracking-wider text-[var(--admin-ink)]">{c.code}</p>
                            {c.note && <p className="text-[10px] text-[var(--admin-muted)]">{c.note}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-black text-[var(--admin-ink)]">
                          {c.discount_type === "percent" ? `${c.discount}% OFF` : `${baseCurrencySymbol()}${c.discount} OFF`}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <Badge tone={c.type === "welcome_base" ? "info" : c.type === "product_base" ? "warning" : "default"}>
                            {couponScopeLabel(c.type, c.product_ids?.length || 0)}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--admin-muted)]">
                        <div>
                          {tr("Min")}: {baseCurrencySymbol()}{c.min_buy || 0}
                          {c.max_discount ? ` · ${tr("Cap")}: ${baseCurrencySymbol()}${c.max_discount}` : ""}
                        </div>
                        <div className="text-[10px]">
                          {tr("Used")}: {c.usage_count}
                          {c.usage_limit ? ` / ${c.usage_limit}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--admin-muted)]">
                        {c.start_date_iso} → {c.end_date_iso}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={c.is_expired ? "default" : c.status ? "success" : "warning"}>
                          {c.is_expired ? tr("Expired") : c.status ? tr("Active") : tr("Paused")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditCouponModal(c)}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                            title={tr("Edit")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCouponAction(c, "duplicate")}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
                            title={tr("Duplicate")}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCouponAction(c, "toggle")}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 py-1 text-[10px] font-bold text-[var(--admin-ink)] cursor-pointer"
                          >
                            {c.status ? tr("Pause") : tr("Enable")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCouponAction(c, "delete")}
                            className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                            title={tr("Delete")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCoupons.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-[var(--admin-muted)]">
                        {tr("No coupons found.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredCoupons.map((c) => (
                <div key={c.id} className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                  <div className="relative overflow-hidden p-4 text-white" style={{ backgroundColor: c.voucher_color || "#4F46E5" }}>
                    {c.banner && <img src={c.banner} alt={c.code} className="absolute inset-0 h-full w-full object-cover opacity-35" />}
                    <div className="relative flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-xs">
                        {c.type === "welcome_base" && <UserPlus className="h-3 w-3" />}
                        {couponScopeShort(c.type)}
                      </span>
                      <Badge tone={c.is_expired ? "default" : c.status ? "success" : "warning"}>
                        {c.is_expired ? tr("Expired") : c.status ? tr("Active") : tr("Paused")}
                      </Badge>
                    </div>
                    <div className="relative mt-3 flex items-baseline justify-between">
                      <span className="font-mono text-lg font-black tracking-widest">{c.code}</span>
                      <span className="text-xl font-black">
                        {c.discount_type === "percent" ? `${c.discount}%` : `${baseCurrencySymbol()}${c.discount}`}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2 p-4 text-xs text-[var(--admin-muted)]">
                    <div className="flex justify-between">
                      <span>{tr("Validity")}</span>
                      <span className="font-semibold text-[var(--admin-ink)]">{c.start_date_iso} → {c.end_date_iso}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>{tr("Redemptions")}</span>
                      <span className="font-semibold text-[var(--admin-ink)]">{c.usage_count}{c.usage_limit ? ` / ${c.usage_limit}` : ""}</span>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                      <button type="button" onClick={() => openEditCouponModal(c)} className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer">
                        {tr("Edit")}
                      </button>
                      <button type="button" onClick={() => handleCouponAction(c, "duplicate")} className={themeBtnOutlineCls}>
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => handleCouponAction(c, "delete")} className={themeBtnDangerCls}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {(["active", "paused", "expired"] as const).map((col) => {
                const items = filteredCoupons.filter((c) =>
                  col === "active" ? c.status && !c.is_expired : col === "paused" ? !c.status && !c.is_expired : c.is_expired
                );
                return (
                  <div key={col} className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
                    <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs font-black uppercase tracking-wider text-[var(--admin-ink)]">
                      <span>{tr(col)}</span>
                      <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px]">{items.length}</span>
                    </div>
                    <div className="space-y-2.5">
                      {items.map((c) => (
                        <div key={c.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-black text-[var(--admin-ink)]">{c.code}</span>
                            <span className="rounded-lg px-2 py-0.5 text-[10px] font-black text-white" style={{ backgroundColor: c.voucher_color || "#4F46E5" }}>
                              {c.discount_type === "percent" ? `${c.discount}%` : `${baseCurrencySymbol()}${c.discount}`}
                            </span>
                          </div>
                          <p className="mt-1 text-[10px] text-[var(--admin-muted)]">
                            {couponScopeShort(c.type)} · {c.end_date_iso} · {c.usage_count} {tr("used")}
                          </p>
                          <div className="mt-2.5 flex justify-end gap-1">
                            <button type="button" onClick={() => openEditCouponModal(c)} className="admin-accent-btn rounded-lg px-2.5 py-1 text-[10px] font-black cursor-pointer">
                              {tr("Edit")}
                            </button>
                            <button type="button" onClick={() => handleCouponAction(c, "delete")} className={themeBtnDangerCls}>
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {items.length === 0 && <p className="py-6 text-center text-[11px] text-[var(--admin-muted)]">{tr("No vouchers")}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 3: SUBSCRIBERS ======================== */}
      {activeTab === "subscribers" && (
        <div className="space-y-4">
          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder={tr("Search subscriber email...")}
                  className={`ps-9 ${themeFieldCls}`}
                />
              </div>
              {selectedSubIds.length > 0 && (
                <button type="button" onClick={handleBulkDeleteSubs} className={themeBtnDangerCls}>
                  <Trash2 className="h-3.5 w-3.5" /> {tr("Delete Selected")} ({selectedSubIds.length})
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleCopyAllSubs} className={themeBtnOutlineCls}>
                <Copy className="h-3.5 w-3.5" /> {tr("Copy All")}
              </button>
              <button type="button" onClick={handleExportSubsCsv} className={themeBtnOutlineCls}>
                <Download className="h-3.5 w-3.5" /> {tr("Export CSV")}
              </button>
              <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
            </div>
          </div>

          {loadingSubs ? (
            <TableSkeleton rows={5} cols={4} />
          ) : viewMode === "table" ? (
            <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={filteredSubs.length > 0 && selectedSubIds.length === filteredSubs.length}
                        onChange={(e) => setSelectedSubIds(e.target.checked ? filteredSubs.map((s) => s.id) : [])}
                      />
                    </th>
                    <th className="px-4 py-3 text-start">{tr("Email Address")}</th>
                    <th className="px-4 py-3 text-start">{tr("Subscribed On")}</th>
                    <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {filteredSubs.map((s) => (
                    <tr key={s.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedSubIds.includes(s.id)}
                          onChange={(e) =>
                            setSelectedSubIds((ids) => (e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id)))
                          }
                        />
                      </td>
                      <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">{s.email}</td>
                      <td className="px-4 py-3 text-[var(--admin-muted)]">{s.created_at}</td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditSubModal(s)}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                            title={tr("Edit")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubscriber(s)}
                            className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                            title={tr("Remove")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredSubs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-12 text-center text-[var(--admin-muted)]">
                        {tr("No subscribers yet.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredSubs.map((s) => (
                <div key={s.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="admin-accent-badge inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black">
                        {s.email.slice(0, 1).toUpperCase()}
                      </span>
                      <input
                        type="checkbox"
                        checked={selectedSubIds.includes(s.id)}
                        onChange={(e) =>
                          setSelectedSubIds((ids) => (e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id)))
                        }
                      />
                    </div>
                    <p className="mt-2.5 truncate text-xs font-bold text-[var(--admin-ink)]">{s.email}</p>
                    <p className="mt-0.5 text-[10px] text-[var(--admin-muted)]">{s.created_at}</p>
                  </div>
                  <div className="mt-3 flex justify-end gap-1.5 border-t border-[var(--admin-line)] pt-2.5">
                    <button type="button" onClick={() => openEditSubModal(s)} className={themeBtnOutlineCls}>
                      {tr("Edit")}
                    </button>
                    <button type="button" onClick={() => handleDeleteSubscriber(s)} className={themeBtnDangerCls}>
                      {tr("Remove")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 4: AFFILIATE SYSTEM ======================== */}
      {activeTab === "affiliate" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Commission Rate")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-ink)]">{affConfig.affiliate_commission_rate}%</p>
            </div>
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Cookie Window")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-ink)]">{affConfig.affiliate_cookie_days}d</p>
            </div>
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Min Payout")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-ink)]">{baseCurrencySymbol()}{affConfig.affiliate_min_withdraw}</p>
            </div>
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Active Partners")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-success)]">
                {(affiliateData?.affiliates || []).filter((a) => a.status).length} / {affiliateData?.affiliates?.length || 0}
              </p>
            </div>
          </div>

          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={affSearch}
                  onChange={(e) => setAffSearch(e.target.value)}
                  placeholder={tr("Search partner name or email...")}
                  className={`ps-9 ${themeFieldCls}`}
                />
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
                {(["all", "approved", "pending"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAffFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                      affFilter === st
                        ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                        : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    {tr(st)}
                  </button>
                ))}
              </div>
              {selectedAffIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 py-1">
                  <span className="text-[11px] font-black text-[var(--admin-ink)]">
                    {selectedAffIds.length} {tr("selected")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("affiliates", "activate", selectedAffIds, tr("Approve"), ["admin-marketing-affiliate"], () => setSelectedAffIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-success)] border border-[var(--admin-success-border)] cursor-pointer"
                  >
                    {tr("Approve")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("affiliates", "deactivate", selectedAffIds, tr("Pause"), ["admin-marketing-affiliate"], () => setSelectedAffIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-warning)] border border-[var(--admin-warning-border)] cursor-pointer"
                  >
                    {tr("Pause")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("affiliates", "delete", selectedAffIds, tr("Delete"), ["admin-marketing-affiliate"], () => setSelectedAffIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-danger-bg)] px-2 py-1 text-[10px] font-bold text-[var(--admin-danger)] border border-[var(--admin-danger-border)] cursor-pointer"
                  >
                    {tr("Delete")}
                  </button>
                </div>
              )}
            </div>
            <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban />
          </div>

          {loadingAffiliate ? (
            <TableSkeleton rows={4} cols={5} />
          ) : viewMode === "table" ? (
            <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select all affiliates")}
                        checked={filteredAffiliates.length > 0 && selectedAffIds.length === filteredAffiliates.length}
                        onChange={(e) => setSelectedAffIds(e.target.checked ? filteredAffiliates.map((a) => a.id) : [])}
                      />
                    </th>
                    <th className="px-4 py-3 text-start">{tr("Partner")}</th>
                    <th className="px-4 py-3 text-start">{tr("Earned Balance")}</th>
                    <th className="px-4 py-3 text-start">{tr("Status")}</th>
                    <th className="px-4 py-3 text-end">{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {filteredAffiliates.map((a) => (
                    <tr key={a.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedAffIds.includes(a.id)}
                          onChange={(e) =>
                            setSelectedAffIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((id) => id !== a.id)))
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[var(--admin-ink)]">{a.user_name}</p>
                        <p className="text-[10px] text-[var(--admin-muted)]">{a.user_email}</p>
                      </td>
                      <td className="px-4 py-3 font-black text-[var(--admin-ink)]">
                        {baseCurrencySymbol()}{Number(a.balance || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={a.status ? "success" : "warning"}>{a.status ? tr("Approved") : tr("Pending")}</Badge>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button type="button" onClick={() => handleToggleAffiliate(a)} className={themeBtnOutlineCls}>
                          {a.status ? tr("Pause") : tr("Approve")}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredAffiliates.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-12 text-center text-[var(--admin-muted)]">
                        {tr("No affiliate partners match your filter.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAffiliates.map((a) => (
                <div key={a.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-black text-[var(--admin-ink)]">{a.user_name}</p>
                      <p className="text-[11px] text-[var(--admin-muted)]">{a.user_email}</p>
                    </div>
                    <Badge tone={a.status ? "success" : "warning"}>{a.status ? tr("Approved") : tr("Pending")}</Badge>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--admin-line)] pt-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Balance")}</p>
                      <p className="text-base font-black text-[var(--admin-ink)]">{baseCurrencySymbol()}{Number(a.balance || 0).toFixed(2)}</p>
                    </div>
                    <button type="button" onClick={() => handleToggleAffiliate(a)} className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer">
                      {a.status ? tr("Pause") : tr("Approve")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {([
                { key: "approved", label: tr("Approved Partners"), items: filteredAffiliates.filter((a) => a.status) },
                { key: "pending", label: tr("Pending Review"), items: filteredAffiliates.filter((a) => !a.status) },
              ] as const).map((col) => (
                <div key={col.key} className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-4">
                  <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-2 text-xs font-black text-[var(--admin-ink)]">
                    <span>{col.label}</span>
                    <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px]">{col.items.length}</span>
                  </div>
                  <div className="space-y-2.5">
                    {col.items.map((a) => (
                      <div key={a.id} className="admin-card flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                        <div>
                          <p className="text-xs font-bold text-[var(--admin-ink)]">{a.user_name}</p>
                          <p className="text-[10px] text-[var(--admin-muted)]">{a.user_email} · {baseCurrencySymbol()}{Number(a.balance || 0).toFixed(2)}</p>
                        </div>
                        <button type="button" onClick={() => handleToggleAffiliate(a)} className="admin-accent-btn rounded-lg px-2.5 py-1 text-[10px] font-black cursor-pointer">
                          {a.status ? tr("Pause") : tr("Approve")}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 5: CLUB POINTS (CHECKOUT DISCOUNT REWARDS) ======================== */}
      {activeTab === "club-points" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Earn Rate")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-ink)]">
                {cpConfig.club_point_per_currency} {tr("pts")} / {baseCurrencySymbol()}1
              </p>
            </div>
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Checkout Discount Rate")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-success)]">
                {cpRate} {tr("pts")} = {baseCurrencySymbol()}1 {tr("OFF")}
              </p>
            </div>
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Min Points to Redeem")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-ink)]">{cpConfig.club_point_min_convert} {tr("pts")}</p>
            </div>
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Program Status")}</p>
              <p className="mt-1 text-xl font-black text-[var(--admin-ink)]">
                {cpConfig.club_point_enabled ? tr("Active") : tr("Paused")}
              </p>
            </div>
          </div>

          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={cpSearch}
                  onChange={(e) => setCpSearch(e.target.value)}
                  placeholder={tr("Search customer name or email...")}
                  className={`ps-9 ${themeFieldCls}`}
                />
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
                {(["all", "available", "redeemed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCpFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                      cpFilter === st
                        ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                        : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    {tr(st)}
                  </button>
                ))}
              </div>
              {selectedCpIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 py-1">
                  <span className="text-[11px] font-black text-[var(--admin-ink)]">
                    {selectedCpIds.length} {tr("selected")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("club_points", "activate", selectedCpIds, tr("Mark Redeemed"), ["admin-marketing-club-points"], () => setSelectedCpIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-success)] border border-[var(--admin-success-border)] cursor-pointer"
                  >
                    {tr("Mark Redeemed")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("club_points", "deactivate", selectedCpIds, tr("Mark Available"), ["admin-marketing-club-points"], () => setSelectedCpIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-warning)] border border-[var(--admin-warning-border)] cursor-pointer"
                  >
                    {tr("Mark Available")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runBulkAction("club_points", "delete", selectedCpIds, tr("Delete"), ["admin-marketing-club-points"], () => setSelectedCpIds([]))
                    }
                    className="rounded-lg bg-[var(--admin-danger-bg)] px-2 py-1 text-[10px] font-bold text-[var(--admin-danger)] border border-[var(--admin-danger-border)] cursor-pointer"
                  >
                    {tr("Delete")}
                  </button>
                </div>
              )}
            </div>
            <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban />
          </div>

          {loadingClubPoints ? (
            <TableSkeleton rows={4} cols={6} />
          ) : viewMode === "table" ? (
            <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select all club points")}
                        checked={filteredClubPoints.length > 0 && selectedCpIds.length === filteredClubPoints.length}
                        onChange={(e) => setSelectedCpIds(e.target.checked ? filteredClubPoints.map((pt) => pt.id) : [])}
                      />
                    </th>
                    <th className="px-4 py-3 text-start">{tr("Customer")}</th>
                    <th className="px-4 py-3 text-start">{tr("Points")}</th>
                    <th className="px-4 py-3 text-start">{tr("Checkout Discount Value")}</th>
                    <th className="px-4 py-3 text-start">{tr("Status")}</th>
                    <th className="px-4 py-3 text-end">{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {filteredClubPoints.map((pt) => {
                    const discountValue = (Number(pt.points || 0) / cpRate).toFixed(2);
                    return (
                      <tr key={pt.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedCpIds.includes(pt.id)}
                            onChange={(e) =>
                              setSelectedCpIds((ids) => (e.target.checked ? [...ids, pt.id] : ids.filter((id) => id !== pt.id)))
                            }
                          />
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[var(--admin-ink)]">{pt.user_name}</p>
                          {pt.user_email && <p className="text-[10px] text-[var(--admin-muted)]">{pt.user_email}</p>}
                        </td>
                        <td className="px-4 py-3 font-black text-[var(--admin-warning)]">
                          <span className="inline-flex items-center gap-1">
                            <Coins className="h-3.5 w-3.5" /> {pt.points} {tr("pts")}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-[var(--admin-success)]">
                          {baseCurrencySymbol()}{discountValue} {tr("OFF at checkout")}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={pt.convert_status ? "default" : "success"}>
                            {pt.convert_status ? tr("Redeemed") : tr("Available")}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-end">
                          <button type="button" onClick={() => handleRedeemClubPoint(pt)} className={themeBtnOutlineCls}>
                            {pt.convert_status ? tr("Mark Available") : tr("Mark Redeemed")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredClubPoints.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[var(--admin-muted)]">
                        {tr("No club point entries yet.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredClubPoints.map((pt) => {
                const discountValue = (Number(pt.points || 0) / cpRate).toFixed(2);
                return (
                  <div key={pt.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-black text-[var(--admin-ink)]">{pt.user_name}</p>
                        <p className="text-[11px] text-[var(--admin-muted)]">{pt.user_email || pt.created_at}</p>
                      </div>
                      <Badge tone={pt.convert_status ? "default" : "success"}>
                        {pt.convert_status ? tr("Redeemed") : tr("Available")}
                      </Badge>
                    </div>
                    <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5">
                      <span className="text-sm font-black text-[var(--admin-warning)]">{pt.points} {tr("pts")}</span>
                      <span className="text-xs font-bold text-[var(--admin-success)]">= {baseCurrencySymbol()}{discountValue} {tr("Discount")}</span>
                    </div>
                    <div className="mt-3 flex justify-end">
                      <button type="button" onClick={() => handleRedeemClubPoint(pt)} className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer">
                        {pt.convert_status ? tr("Mark Available") : tr("Mark Redeemed")}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {([
                { key: "available", label: tr("Available for Checkout Discount"), items: filteredClubPoints.filter((p) => !p.convert_status) },
                { key: "redeemed", label: tr("Redeemed Rewards"), items: filteredClubPoints.filter((p) => p.convert_status) },
              ] as const).map((col) => (
                <div key={col.key} className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-4">
                  <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-2 text-xs font-black text-[var(--admin-ink)]">
                    <span>{col.label}</span>
                    <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px]">{col.items.length}</span>
                  </div>
                  <div className="space-y-2.5">
                    {col.items.map((pt) => (
                      <div key={pt.id} className="admin-card flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                        <div>
                          <p className="text-xs font-bold text-[var(--admin-ink)]">{pt.user_name}</p>
                          <p className="text-[10px] text-[var(--admin-muted)]">
                            {pt.points} {tr("pts")} · {baseCurrencySymbol()}{(Number(pt.points || 0) / cpRate).toFixed(2)} {tr("OFF")}
                          </p>
                        </div>
                        <button type="button" onClick={() => handleRedeemClubPoint(pt)} className="admin-accent-btn rounded-lg px-2.5 py-1 text-[10px] font-black cursor-pointer">
                          {pt.convert_status ? tr("Re-open") : tr("Redeem")}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== MODAL: FLASH DEAL CREATE / EDIT (SPLIT STUDIO) ======================== */}
      <AdminWorkspaceModal
        open={dealModalOpen}
        onClose={() => setDealModalOpen(false)}
        title={editingDealId ? tr("Edit Flash Deal Campaign") : tr("Create Flash Deal Campaign")}
        subtitle={tr("Select catalog products with thumbnails, configure discounts, and preview live side-by-side.")}
        badge={editingDealId ? tr("Editing") : tr("New Campaign")}
        previewTitle={tr("Live Storefront Preview")}
        preview={
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[var(--admin-muted)]">{tr("Viewport")}</span>
              <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5">
                <button
                  type="button"
                  onClick={() => setDealPreviewDevice("desktop")}
                  className={`rounded-lg px-2 py-1 cursor-pointer ${
                    dealPreviewDevice === "desktop" ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]" : "text-[var(--admin-muted)]"
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDealPreviewDevice("mobile")}
                  className={`rounded-lg px-2 py-1 cursor-pointer ${
                    dealPreviewDevice === "mobile" ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]" : "text-[var(--admin-muted)]"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Storefront Banner Preview */}
            <div
              className={`relative mx-auto overflow-hidden rounded-2xl p-5 shadow-md transition-all ${
                dealPreviewDevice === "mobile" ? "max-w-[290px]" : "w-full"
              }`}
              style={{
                backgroundColor: dealForm.background_color,
                color: dealForm.text_color === "dark" ? "#0f172a" : "#ffffff",
              }}
            >
              {dealForm.banner && (
                <img src={dealForm.banner} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
              )}
              <div className="relative space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-black uppercase text-white backdrop-blur-xs">
                    <Flame className="h-3 w-3 text-amber-400" /> {tr("Flash Sale")}
                  </span>
                  {dealForm.featured && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black uppercase text-slate-950">
                      {tr("Featured")}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-black leading-tight">
                  {dealForm.title || tr("Weekend Tech & Lifestyle Flash Drop")}
                </h3>
                <p className="text-[11px] opacity-85">
                  {dealForm.start_date} → {dealForm.end_date} · {dealForm.products.length} {tr("Products")}
                </p>
                <span className="inline-block rounded-xl bg-white px-3.5 py-1.5 text-[11px] font-black text-slate-950 shadow-xs">
                  {tr("Shop Flash Deal")} →
                </span>
              </div>
            </div>

            {/* Live Selected Deal Products Preview Grid */}
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-ink)]">
                  {tr("Selected Products Preview")}
                </span>
                <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px] font-black">
                  {dealForm.products.length}
                </span>
              </div>
              {dealForm.products.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--admin-muted)]">
                  {tr("Select products on the left to preview deal cards here.")}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {dealForm.products.slice(0, 6).map((p) => (
                    <div key={p.product_id} className="overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-2">
                      <div className="relative mb-1.5 aspect-4/3 overflow-hidden rounded-lg bg-[var(--admin-card)]">
                        {p.image || catalogMap.get(p.product_id)?.image ? (
                          <img
                            src={(p.image || catalogMap.get(p.product_id)?.image) ?? ""}
                            alt={p.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[var(--admin-muted)]">
                            <ImageIcon className="h-4 w-4" />
                          </div>
                        )}
                        <span className="absolute start-1.5 top-1.5 rounded-md bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                          -{p.discount_type === "percent" ? `${p.discount}%` : `${baseCurrencySymbol()}${p.discount}`}
                        </span>
                      </div>
                      <p className="truncate text-[10px] font-bold text-[var(--admin-ink)]">{p.name}</p>
                      {p.price_formatted && <p className="text-[10px] text-[var(--admin-muted)]">{p.price_formatted}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setDealModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="flash-deal-form"
              disabled={savingDeal}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {savingDeal ? tr("Saving...") : editingDealId ? tr("Save Changes") : tr("Publish Flash Deal")}
            </button>
          </>
        }
      >
        <form id="flash-deal-form" onSubmit={handleSaveDeal} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Campaign Title")}</label>
              <Input
                required
                value={dealForm.title}
                onChange={(e) => setDealForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={tr("e.g. Weekend Mega Flash Drop")}
                className={themeFieldCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Start Date")}</label>
                <Input type="date" value={dealForm.start_date} onChange={(e) => setDealForm((f) => ({ ...f, start_date: e.target.value }))} className={themeFieldCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("End Date")}</label>
                <Input type="date" value={dealForm.end_date} onChange={(e) => setDealForm((f) => ({ ...f, end_date: e.target.value }))} className={themeFieldCls} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Banner Image")}</label>
              <div className="flex items-center gap-2">
                <Input
                  value={dealForm.banner}
                  onChange={(e) => setDealForm((f) => ({ ...f, banner: e.target.value }))}
                  placeholder="/uploads/marketing/..."
                  className={`text-xs ${themeFieldCls}`}
                />
                <ImagePickButton label={tr("Pick")} onSelect={(file) => setDealForm((f) => ({ ...f, banner: file.url }))} />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {FLASH_BANNER_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setDealForm((f) => ({ ...f, banner: preset.url }))}
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      dealForm.banner === preset.url
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                    }`}
                  >
                    <Sparkles className="me-1 inline h-2.5 w-2.5" />
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Background")}</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={dealForm.background_color}
                    onChange={(e) => setDealForm((f) => ({ ...f, background_color: e.target.value }))}
                    className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-[var(--admin-line)]"
                  />
                  <Input
                    value={dealForm.background_color}
                    onChange={(e) => setDealForm((f) => ({ ...f, background_color: e.target.value }))}
                    className={`text-xs ${themeFieldCls}`}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Text Contrast")}</label>
                <Select
                  value={dealForm.text_color}
                  onChange={(e) => setDealForm((f) => ({ ...f, text_color: e.target.value }))}
                  className={themeFieldCls}
                >
                  <option value="white">{tr("Light Text")}</option>
                  <option value="dark">{tr("Dark Text")}</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-ink)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={dealForm.featured} onChange={(e) => setDealForm((f) => ({ ...f, featured: e.target.checked }))} />
              {tr("Feature on Homepage")}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={dealForm.status} onChange={(e) => setDealForm((f) => ({ ...f, status: e.target.checked }))} />
              {tr("Active / Published")}
            </label>
          </div>

          {/* Product Picker + Dedicated Selected List */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {/* Catalog Picker */}
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
              <p className="mb-2 text-xs font-black text-[var(--admin-ink)]">{tr("1. Add Catalog Products")}</p>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={dealProdSearch}
                  onChange={(e) => setDealProdSearch(e.target.value)}
                  placeholder={tr("Search products...")}
                  className={`ps-8 text-xs ${themeFieldCls}`}
                />
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pe-1">
                {filteredCatalog.map((p) => {
                  const already = dealForm.products.some((row) => row.product_id === p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={already}
                      onClick={() =>
                        setDealForm((f) => ({
                          ...f,
                          products: [
                            ...f.products,
                            {
                              product_id: p.id,
                              name: p.name,
                              price_formatted: p.price_formatted,
                              image: p.image || null,
                              discount: Number(bulkDiscountVal) || 15,
                              discount_type: bulkDiscountType,
                            },
                          ],
                        }))
                      }
                      className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-start transition ${
                        already
                          ? "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] opacity-80"
                          : "border-[var(--admin-line)] bg-[var(--admin-card)] hover:border-[var(--admin-accent-border)] cursor-pointer"
                      }`}
                    >
                      <ProductThumb src={p.image} alt={p.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[var(--admin-ink)]">{p.name}</p>
                        <p className="text-[10px] text-[var(--admin-muted)]">{p.price_formatted}</p>
                      </div>
                      {already ? <Check className="h-4 w-4 text-[var(--admin-success)]" /> : <Plus className="h-4 w-4 text-[var(--admin-muted)]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dedicated Selected Deal Products List */}
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-xs font-black text-[var(--admin-ink)]">
                  {tr("2. Selected Products")} ({dealForm.products.length})
                </p>
                {dealForm.products.length > 0 && (
                  <button type="button" onClick={clearSelectedDealProducts} className="text-[10px] font-bold text-[var(--admin-danger)] hover:underline cursor-pointer">
                    {tr("Clear All")}
                  </button>
                )}
              </div>

              {dealForm.products.length > 0 && (
                <div className="mb-2 flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1.5">
                  <Input
                    type="number"
                    value={bulkDiscountVal}
                    onChange={(e) => setBulkDiscountVal(e.target.value)}
                    className={`h-7 w-16 px-2 text-xs ${themeFieldCls}`}
                  />
                  <Select
                    value={bulkDiscountType}
                    onChange={(e) => setBulkDiscountType(e.target.value as "percent" | "amount")}
                    className={`h-7 px-1.5 text-xs ${themeFieldCls}`}
                  >
                    <option value="percent">%</option>
                    <option value="amount">{baseCurrencySymbol()}</option>
                  </Select>
                  <button
                    type="button"
                    onClick={applyBulkDiscount}
                    className="admin-accent-btn ms-auto rounded-lg px-2.5 py-1 text-[10px] font-black cursor-pointer"
                  >
                    {tr("Apply All")}
                  </button>
                </div>
              )}

              <div className="max-h-56 space-y-1.5 overflow-y-auto pe-1">
                {dealForm.products.map((row, idx) => {
                  const isZeroDiscount = Number(row.discount) <= 0;
                  return (
                  <div
                    key={row.product_id}
                    className={`flex items-center gap-2 rounded-xl border p-2 ${
                      isZeroDiscount
                        ? "border-amber-300 bg-amber-50/60"
                        : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                    }`}
                  >
                    <ProductThumb src={row.image || catalogMap.get(row.product_id)?.image} alt={row.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[11px] font-bold text-[var(--admin-ink)]">{row.name}</p>
                        {isZeroDiscount && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {tr("0 discount")}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1">
                        <Input
                          type="number"
                          value={row.discount}
                          onChange={(e) =>
                            setDealForm((f) => ({
                              ...f,
                              products: f.products.map((p, i) => (i === idx ? { ...p, discount: Number(e.target.value) || 0 } : p)),
                            }))
                          }
                          className={`h-6 w-14 px-1.5 text-[11px] ${themeFieldCls}`}
                        />
                        <Select
                          value={row.discount_type}
                          onChange={(e) =>
                            setDealForm((f) => ({
                              ...f,
                              products: f.products.map((p, i) =>
                                i === idx ? { ...p, discount_type: e.target.value as "percent" | "amount" } : p
                              ),
                            }))
                          }
                          className={`h-6 px-1 text-[11px] ${themeFieldCls}`}
                        >
                          <option value="percent">%</option>
                          <option value="amount">{baseCurrencySymbol()}</option>
                        </Select>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDealForm((f) => ({ ...f, products: f.products.filter((_, i) => i !== idx) }))}
                      className="rounded-lg p-1 text-[var(--admin-danger)] hover:bg-[var(--admin-danger-bg)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  );
                })}
                {dealForm.products.length === 0 && (
                  <p className="py-8 text-center text-[11px] text-[var(--admin-muted)]">
                    {tr("No products selected yet.")}
                  </p>
                )}
              </div>
            </div>
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: HOMEPAGE FLASH DEAL SYNC ======================== */}
      <AdminWorkspaceModal
        open={hpSyncModalOpen}
        onClose={() => setHpSyncModalOpen(false)}
        title={tr("Homepage Flash Deal Section Settings")}
        subtitle={tr("Synced live with Website Setup → Homepage Settings.")}
        previewTitle={tr("Homepage Band Preview")}
        preview={
          <div
            className="relative overflow-hidden rounded-2xl p-5 shadow-md"
            style={{
              backgroundColor: hpFlashSync.todays_deal_bg_color,
              color: hpFlashSync.todays_deal_text_color === "dark" ? "#0f172a" : "#ffffff",
            }}
          >
            {hpFlashSync.todays_deal_large_banner && (
              <img src={hpFlashSync.todays_deal_large_banner} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
            )}
            <div className="relative space-y-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                <Flame className="h-3 w-3 text-amber-400" /> {hpFlashSync.show_flash_deals ? tr("Visible on Home") : tr("Hidden")}
              </span>
              <h4 className="text-base font-black">{tr("Today's Flash Deals")}</h4>
              <p className="text-[11px] opacity-80">{tr("Active featured flash campaigns appear in this band automatically.")}</p>
            </div>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setHpSyncModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button type="submit" form="hp-sync-form" className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer">
              {tr("Save & Sync Homepage")}
            </button>
          </>
        }
      >
        <form id="hp-sync-form" onSubmit={handleSaveHomepageFlashSync} className="space-y-4">
          <label className="flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-4 py-3 text-xs font-bold text-[var(--admin-ink)] cursor-pointer">
            <span>{tr("Show Flash Deals Band on Storefront Homepage")}</span>
            <input
              type="checkbox"
              checked={hpFlashSync.show_flash_deals}
              onChange={(e) => setHpFlashSync((s) => ({ ...s, show_flash_deals: e.target.checked }))}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Section Background")}</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={hpFlashSync.todays_deal_bg_color}
                  onChange={(e) => setHpFlashSync((s) => ({ ...s, todays_deal_bg_color: e.target.value }))}
                  className="h-9 w-12 rounded-lg border border-[var(--admin-line)]"
                />
                <Input
                  value={hpFlashSync.todays_deal_bg_color}
                  onChange={(e) => setHpFlashSync((s) => ({ ...s, todays_deal_bg_color: e.target.value }))}
                  className={themeFieldCls}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Text Contrast")}</label>
              <Select
                value={hpFlashSync.todays_deal_text_color}
                onChange={(e) => setHpFlashSync((s) => ({ ...s, todays_deal_text_color: e.target.value }))}
                className={themeFieldCls}
              >
                <option value="light">{tr("Light Text")}</option>
                <option value="dark">{tr("Dark Text")}</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Homepage Flash Deal Banner")}</label>
            <div className="flex items-center gap-2">
              <Input
                value={hpFlashSync.todays_deal_large_banner}
                onChange={(e) => setHpFlashSync((s) => ({ ...s, todays_deal_large_banner: e.target.value }))}
                placeholder="/uploads/marketing/..."
                className={`text-xs ${themeFieldCls}`}
              />
              <ImagePickButton
                label={tr("Pick")}
                onSelect={(file) => setHpFlashSync((s) => ({ ...s, todays_deal_large_banner: file.url }))}
              />
            </div>
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: COUPON CREATE / EDIT (SPLIT STUDIO) ======================== */}
      <AdminWorkspaceModal
        open={couponModalOpen}
        onClose={() => setCouponModalOpen(false)}
        title={editingCouponId ? tr("Edit Promotional Coupon") : tr("Create Promotional Coupon")}
        subtitle={tr("Total Order, Product-Wise, or New User (First Order) voucher with live storefront preview.")}
        badge={couponScopeShort(couponForm.type)}
        previewTitle={tr("Live Voucher Ticket Preview")}
        preview={
          <div className="space-y-4">
            {/* Perforated Storefront Voucher Preview */}
            <div
              className="relative overflow-hidden rounded-2xl p-5 text-white shadow-md"
              style={{ backgroundColor: couponForm.voucher_color }}
            >
              {couponForm.banner && (
                <img src={couponForm.banner} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
              )}
              <div className="relative space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-black uppercase backdrop-blur-xs">
                    {couponForm.type === "welcome_base" ? <UserPlus className="h-3 w-3" /> : <Ticket className="h-3 w-3" />}
                    {couponScopeShort(couponForm.type)}
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                    {couponForm.status ? tr("Active") : tr("Paused")}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-y border-dashed border-white/35 py-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider opacity-80">{tr("Promo Code")}</p>
                    <p className="font-mono text-2xl font-black tracking-widest">{couponForm.code || "WELCOME20"}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-2xl font-black">
                      {couponForm.discount_type === "percent"
                        ? `${couponForm.discount || 0}%`
                        : `${baseCurrencySymbol()}${couponForm.discount || 0}`}
                    </p>
                    <p className="text-[10px] font-bold uppercase opacity-80">{tr("Instant Off")}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-90">
                  <span>{tr("Min Spend")}: {baseCurrencySymbol()}{couponForm.min_buy || 0}</span>
                  <span>{tr("Valid until")} {couponForm.end_date}</span>
                </div>
              </div>
            </div>

            {/* Eligibility Summary Card */}
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 text-xs space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">{tr("Eligibility Summary")}</p>
              <div className="flex justify-between">
                <span className="text-[var(--admin-muted)]">{tr("Audience / Scope")}</span>
                <span className="font-bold text-[var(--admin-ink)]">
                  {couponScopeLabel(couponForm.type, couponForm.product_ids.length)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--admin-muted)]">{tr("Max Discount Cap")}</span>
                <span className="font-bold text-[var(--admin-ink)]">
                  {Number(couponForm.max_discount) > 0 ? `${baseCurrencySymbol()}${couponForm.max_discount}` : tr("Unlimited")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--admin-muted)]">{tr("Per-User Limit")}</span>
                <span className="font-bold text-[var(--admin-ink)]">
                  {couponForm.type === "welcome_base" ? tr("1 (First Order Only)") : Number(couponForm.per_user_limit) || tr("Unlimited")}
                </span>
              </div>
            </div>

            {/* Product-Wise Selected Preview */}
            {couponForm.type === "product_base" && (
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-ink)]">
                    {tr("Eligible Products")}
                  </span>
                  <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px] font-black">
                    {selectedCouponProducts.length}
                  </span>
                </div>
                {selectedCouponProducts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--admin-muted)]">
                    {tr("Pick products on the left to attach them to this coupon.")}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedCouponProducts.slice(0, 5).map((p) => (
                      <div key={p.id} className="flex items-center gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1.5">
                        <ProductThumb src={p.image} alt={p.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-bold text-[var(--admin-ink)]">{p.name}</p>
                          <p className="text-[10px] text-[var(--admin-muted)]">{p.price_formatted}</p>
                        </div>
                      </div>
                    ))}
                    {selectedCouponProducts.length > 5 && (
                      <p className="text-center text-[10px] font-bold text-[var(--admin-muted)]">
                        +{selectedCouponProducts.length - 5} {tr("more products")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setCouponModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="coupon-form"
              disabled={savingCoupon}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {savingCoupon ? tr("Saving...") : editingCouponId ? tr("Save Changes") : tr("Create Coupon")}
            </button>
          </>
        }
      >
        <form id="coupon-form" onSubmit={handleSaveCoupon} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Coupon Code")}</label>
              <div className="flex gap-2">
                <Input
                  required
                  value={couponForm.code}
                  onChange={(e) => setCouponForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  placeholder="WELCOME20"
                  className={`font-mono uppercase ${themeFieldCls}`}
                />
                <button
                  type="button"
                  onClick={() =>
                    setCouponForm((f) => ({ ...f, code: "SAVE" + Math.random().toString(36).slice(2, 6).toUpperCase() }))
                  }
                  className={themeBtnOutlineCls}
                  title={tr("Generate Code")}
                >
                  <Wand2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Coupon Scope")}</label>
              <Select
                value={couponForm.type}
                onChange={(e) => {
                  const nextScope = e.target.value as CouponScope;
                  setCouponForm((f) => ({
                    ...f,
                    type: nextScope,
                    per_user_limit: nextScope === "welcome_base" ? "1" : f.per_user_limit,
                    banner:
                      nextScope === "welcome_base" && !f.banner
                        ? "/uploads/marketing/coupon-new-user-welcome.jpg"
                        : f.banner,
                  }));
                }}
                className={themeFieldCls}
              >
                <option value="cart_base">{tr("Total Order (Cart-Wide)")}</option>
                <option value="product_base">{tr("Product-Wise (Selected Products)")}</option>
                <option value="welcome_base">{tr("New User (First Order Only)")}</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Discount")}</label>
              <Input type="number" value={couponForm.discount} onChange={(e) => setCouponForm((f) => ({ ...f, discount: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Type")}</label>
              <Select
                value={couponForm.discount_type}
                onChange={(e) => setCouponForm((f) => ({ ...f, discount_type: e.target.value as "percent" | "amount" }))}
                className={themeFieldCls}
              >
                <option value="percent">{tr("Percent (%)")}</option>
                <option value="amount">{tr("Flat")} ({baseCurrencySymbol()})</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Min Order")}</label>
              <Input type="number" value={couponForm.min_buy} onChange={(e) => setCouponForm((f) => ({ ...f, min_buy: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Max Cap")}</label>
              <Input type="number" value={couponForm.max_discount} onChange={(e) => setCouponForm((f) => ({ ...f, max_discount: e.target.value }))} className={themeFieldCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Start Date")}</label>
              <Input type="date" value={couponForm.start_date} onChange={(e) => setCouponForm((f) => ({ ...f, start_date: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("End Date")}</label>
              <Input type="date" value={couponForm.end_date} onChange={(e) => setCouponForm((f) => ({ ...f, end_date: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Total Limit")}</label>
              <Input type="number" value={couponForm.usage_limit} onChange={(e) => setCouponForm((f) => ({ ...f, usage_limit: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Per-User Limit")}</label>
              <Input type="number" value={couponForm.per_user_limit} onChange={(e) => setCouponForm((f) => ({ ...f, per_user_limit: e.target.value }))} className={themeFieldCls} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Voucher Artwork Banner")}</label>
              <div className="flex items-center gap-2">
                <Input
                  value={couponForm.banner}
                  onChange={(e) => setCouponForm((f) => ({ ...f, banner: e.target.value }))}
                  placeholder="/uploads/marketing/..."
                  className={`text-xs ${themeFieldCls}`}
                />
                <ImagePickButton label={tr("Pick")} onSelect={(file) => setCouponForm((f) => ({ ...f, banner: file.url }))} />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {COUPON_BANNER_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setCouponForm((f) => ({ ...f, banner: preset.url }))}
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      couponForm.banner === preset.url
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                    }`}
                  >
                    <Sparkles className="me-1 inline h-2.5 w-2.5" />
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Voucher Color")}</label>
                <div className="flex items-center gap-2">
                  {VOUCHER_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCouponForm((f) => ({ ...f, voucher_color: hex }))}
                      className={`h-7 w-7 rounded-full border-2 transition cursor-pointer ${
                        couponForm.voucher_color === hex ? "scale-110 border-[var(--admin-ink)]" : "border-white/70"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Internal Note")}</label>
                <Input
                  value={couponForm.note}
                  onChange={(e) => setCouponForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder={tr("Optional campaign label")}
                  className={themeFieldCls}
                />
              </div>
            </div>
          </div>

          {/* Product-Wise Two-Panel Selector: Catalog Picker + Dedicated Selected Products List */}
          {couponForm.type === "product_base" && (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                <p className="mb-2 text-xs font-black text-[var(--admin-ink)]">{tr("1. Pick Products")}</p>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                  <Input
                    value={couponProdSearch}
                    onChange={(e) => setCouponProdSearch(e.target.value)}
                    placeholder={tr("Search products...")}
                    className={`ps-8 text-xs ${themeFieldCls}`}
                  />
                </div>
                <div className="max-h-52 space-y-1.5 overflow-y-auto pe-1">
                  {filteredCouponCatalog.map((p) => {
                    const selected = couponForm.product_ids.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setCouponForm((f) => ({
                            ...f,
                            product_ids: selected
                              ? f.product_ids.filter((id) => id !== p.id)
                              : [...f.product_ids, p.id],
                          }))
                        }
                        className={`flex w-full items-center gap-2 rounded-xl border p-2 text-start transition cursor-pointer ${
                          selected
                            ? "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)]"
                            : "border-[var(--admin-line)] bg-[var(--admin-card)] hover:border-[var(--admin-accent-border)]"
                        }`}
                      >
                        <ProductThumb src={p.image} alt={p.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[var(--admin-ink)]">{p.name}</p>
                          <p className="text-[10px] text-[var(--admin-muted)]">{p.price_formatted}</p>
                        </div>
                        {selected ? <Check className="h-4 w-4 text-[var(--admin-success)]" /> : <Plus className="h-4 w-4 text-[var(--admin-muted)]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dedicated Selected Products List */}
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-black text-[var(--admin-ink)]">
                    {tr("2. Selected Products")} ({selectedCouponProducts.length})
                  </p>
                  {selectedCouponProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={clearSelectedCouponProducts}
                      className="text-[10px] font-bold text-[var(--admin-danger)] hover:underline cursor-pointer"
                    >
                      {tr("Clear All")}
                    </button>
                  )}
                </div>
                <div className="max-h-52 space-y-1.5 overflow-y-auto pe-1">
                  {selectedCouponProducts.map((p) => (
                    <div key={p.id} className="flex items-center gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2">
                      <ProductThumb src={p.image} alt={p.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-bold text-[var(--admin-ink)]">{p.name}</p>
                        <p className="text-[10px] text-[var(--admin-muted)]">{p.price_formatted}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCouponForm((f) => ({
                            ...f,
                            product_ids: f.product_ids.filter((id) => id !== p.id),
                          }))
                        }
                        className="rounded-lg p-1 text-[var(--admin-danger)] hover:bg-[var(--admin-danger-bg)] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {selectedCouponProducts.length === 0 && (
                    <p className="py-10 text-center text-[11px] text-[var(--admin-muted)]">
                      {tr("No products selected yet.")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: SUBSCRIBER ADD / EDIT ======================== */}
      <AdminWorkspaceModal
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        title={editingSubId ? tr("Edit Subscriber") : tr("Add Newsletter Subscriber")}
        subtitle={tr("Updates your live marketing audience immediately.")}
        maxWidth="max-w-2xl"
        previewTitle={tr("Audience Card Preview")}
        preview={
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
            <div className="flex items-center gap-3">
              <div className="admin-accent-badge flex h-10 w-10 items-center justify-center rounded-xl text-sm font-black">
                {(subEmailInput.trim().slice(0, 1) || "@").toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-[var(--admin-ink)]">
                  {subEmailInput.trim() || "customer@example.com"}
                </p>
                <p className="text-[10px] text-[var(--admin-muted)]">{tr("Subscribed to Storefront Newsletter")}</p>
              </div>
            </div>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setSubModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="sub-form"
              disabled={savingSub}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
            >
              {savingSub ? tr("Saving...") : editingSubId ? tr("Save Changes") : tr("Add Subscriber")}
            </button>
          </>
        }
      >
        <form id="sub-form" onSubmit={handleSaveSubscriber} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Email Address")}</label>
            <Input
              type="email"
              required
              value={subEmailInput}
              onChange={(e) => setSubEmailInput(e.target.value)}
              placeholder="customer@example.com"
              className={themeFieldCls}
            />
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: BULK IMPORT SUBSCRIBERS ======================== */}
      <AdminWorkspaceModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        title={tr("Bulk Import Subscribers")}
        subtitle={tr("Paste emails separated by commas, spaces, or new lines.")}
        maxWidth="max-w-3xl"
        previewTitle={tr("Parsed Email Preview")}
        preview={
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--admin-muted)]">{tr("Valid Unique Emails")}</span>
              <span className="admin-accent-badge rounded-full px-2.5 py-0.5 text-xs font-black">{parsedBulkEmails.length}</span>
            </div>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {parsedBulkEmails.slice(0, 12).map((em) => (
                <div key={em} className="flex items-center gap-1.5 rounded-lg bg-[var(--admin-bg)] px-2.5 py-1 text-[11px] text-[var(--admin-ink)]">
                  <Mail className="h-3 w-3 text-[var(--admin-muted)]" /> {em}
                </div>
              ))}
              {parsedBulkEmails.length === 0 && (
                <p className="py-4 text-center text-xs text-[var(--admin-muted)]">{tr("Paste emails on the left to preview.")}</p>
              )}
            </div>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setBulkImportOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button type="submit" form="bulk-import-form" className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer">
              {tr("Import")} ({parsedBulkEmails.length})
            </button>
          </>
        }
      >
        <form id="bulk-import-form" onSubmit={handleBulkImportSubs} className="space-y-3">
          <textarea
            rows={7}
            value={bulkEmailsText}
            onChange={(e) => setBulkEmailsText(e.target.value)}
            placeholder={"alice@example.com\nbob@example.com, carol@example.com"}
            className={`w-full rounded-2xl border p-3 text-xs outline-none ${themeFieldCls}`}
          />
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: AFFILIATE RULES & SIMULATOR ======================== */}
      <AdminWorkspaceModal
        open={affConfigModalOpen}
        onClose={() => setAffConfigModalOpen(false)}
        title={tr("Affiliate Program Rules & Simulator")}
        maxWidth="max-w-3xl"
        previewTitle={tr("Live Commission Simulator")}
        preview={
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Sample Referred Order")}</label>
              <Input type="number" value={simOrderAmount} onChange={(e) => setSimOrderAmount(e.target.value)} className={themeFieldCls} />
            </div>
            <div className="rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Partner Earns")}</p>
              <p className="mt-1 text-2xl font-black text-[var(--admin-ink)]">
                {baseCurrencySymbol()}
                {(((Number(simOrderAmount) || 0) * (Number(affConfig.affiliate_commission_rate) || 0)) / 100).toFixed(2)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--admin-muted)]">
                {affConfig.affiliate_commission_rate}% · {affConfig.affiliate_cookie_days}d {tr("attribution window")}
              </p>
            </div>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setAffConfigModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button type="submit" form="aff-config-form" className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer">
              {tr("Save Affiliate Rules")}
            </button>
          </>
        }
      >
        <form id="aff-config-form" onSubmit={handleSaveAffiliateConfig} className="space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-ink)] cursor-pointer">
              <span>{tr("Allow Partner Signups")}</span>
              <input
                type="checkbox"
                checked={affConfig.affiliate_signup_enabled}
                onChange={(e) => setAffConfig((c) => ({ ...c, affiliate_signup_enabled: e.target.checked }))}
              />
            </label>
            <label className="flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-ink)] cursor-pointer">
              <span>{tr("Auto-Approve Partners")}</span>
              <input
                type="checkbox"
                checked={affConfig.affiliate_auto_approve}
                onChange={(e) => setAffConfig((c) => ({ ...c, affiliate_auto_approve: e.target.checked }))}
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Commission (%)")}</label>
              <Input type="number" value={affConfig.affiliate_commission_rate} onChange={(e) => setAffConfig((c) => ({ ...c, affiliate_commission_rate: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Min Payout")}</label>
              <Input type="number" value={affConfig.affiliate_min_withdraw} onChange={(e) => setAffConfig((c) => ({ ...c, affiliate_min_withdraw: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Cookie Days")}</label>
              <Input type="number" value={affConfig.affiliate_cookie_days} onChange={(e) => setAffConfig((c) => ({ ...c, affiliate_cookie_days: e.target.value }))} className={themeFieldCls} />
            </div>
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: CLUB POINTS RULES & DISCOUNT SIMULATOR ======================== */}
      <AdminWorkspaceModal
        open={cpConfigModalOpen}
        onClose={() => setCpConfigModalOpen(false)}
        title={tr("Club Points & Checkout Discount Rules")}
        subtitle={tr("Customers redeem points directly as a checkout discount — no wallet required.")}
        maxWidth="max-w-3xl"
        previewTitle={tr("Checkout Discount Simulator")}
        preview={
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--admin-muted)]">{tr("Sample Customer Spend")}</label>
              <Input type="number" value={simSpend} onChange={(e) => setSimSpend(e.target.value)} className={themeFieldCls} />
            </div>
            <div className="rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-3.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Reward Breakdown")}</p>
              <p className="text-lg font-black text-[var(--admin-ink)]">
                +{Math.round((Number(simSpend) || 0) * (Number(cpConfig.club_point_per_currency) || 0))} {tr("Club Points")}
              </p>
              <p className="text-xs font-bold text-[var(--admin-success)]">
                = {baseCurrencySymbol()}
                {(
                  ((Number(simSpend) || 0) * (Number(cpConfig.club_point_per_currency) || 0)) /
                  Math.max(1, Number(cpConfig.club_point_convert_rate) || 10)
                ).toFixed(2)}{" "}
                {tr("OFF at next checkout")}
              </p>
            </div>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setCpConfigModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button type="submit" form="cp-config-form" className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer">
              {tr("Save Discount Rules")}
            </button>
          </>
        }
      >
        <form id="cp-config-form" onSubmit={handleSaveClubPointsConfig} className="space-y-4">
          <label className="flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-4 py-3 text-xs font-bold text-[var(--admin-ink)] cursor-pointer">
            <span>{tr("Enable Club Points Loyalty Program")}</span>
            <input
              type="checkbox"
              checked={cpConfig.club_point_enabled}
              onChange={(e) => setCpConfig((c) => ({ ...c, club_point_enabled: e.target.checked }))}
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Points per {sym}1", { sym: baseCurrencySymbol() })}</label>
              <Input type="number" value={cpConfig.club_point_per_currency} onChange={(e) => setCpConfig((c) => ({ ...c, club_point_per_currency: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Pts per {sym}1 OFF", { sym: baseCurrencySymbol() })}</label>
              <Input type="number" value={cpConfig.club_point_convert_rate} onChange={(e) => setCpConfig((c) => ({ ...c, club_point_convert_rate: e.target.value }))} className={themeFieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Min Redeem Pts")}</label>
              <Input type="number" value={cpConfig.club_point_min_convert} onChange={(e) => setCpConfig((c) => ({ ...c, club_point_min_convert: e.target.value }))} className={themeFieldCls} />
            </div>
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: AWARD BONUS POINTS ======================== */}
      <AdminWorkspaceModal
        open={bonusModalOpen}
        onClose={() => setBonusModalOpen(false)}
        title={tr("Award Bonus Loyalty Points")}
        subtitle={tr("Credit points directly for immediate checkout discount redemption.")}
        maxWidth="max-w-2xl"
        previewTitle={tr("Reward Summary")}
        preview={
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-2">
            <p className="text-xs font-bold text-[var(--admin-muted)]">{bonusEmail || "customer@example.com"}</p>
            <p className="text-2xl font-black text-[var(--admin-warning)]">+{bonusPoints || 0} {tr("pts")}</p>
            <p className="text-xs font-bold text-[var(--admin-success)]">
              {tr("Worth")} {baseCurrencySymbol()}{(Math.max(0, Number(bonusPoints) || 0) / cpRate).toFixed(2)} {tr("OFF at checkout")}
            </p>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setBonusModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button type="submit" form="bonus-points-form" className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer">
              {tr("Award Points")}
            </button>
          </>
        }
      >
        <form id="bonus-points-form" onSubmit={handleAwardBonusPoints} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Customer Email")}</label>
            <Input
              type="email"
              required
              value={bonusEmail}
              onChange={(e) => setBonusEmail(e.target.value)}
              placeholder="customer@example.com"
              className={themeFieldCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Bonus Points")}</label>
            <Input
              type="number"
              required
              min={1}
              value={bonusPoints}
              onChange={(e) => setBonusPoints(e.target.value)}
              className={themeFieldCls}
            />
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}

export default function AdminMarketingPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} cols={5} />}>
      <AdminMarketingHubInner />
    </Suspense>
  );
}
