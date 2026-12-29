"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { baseCurrencyCode, baseCurrencySymbol } from "@/lib/currency";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Percent,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  Video,
  X,
  Zap,
} from "lucide-react";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { CategoryTreePicker } from "@/components/forms/product-editor/CategoryTreePicker";
import { FrequentlyBoughtSelector } from "@/components/forms/product-editor/FrequentlyBoughtSelector";
import { MediaUploaderField } from "@/components/forms/product-editor/MediaUploaderField";
import { TagInput } from "@/components/forms/product-editor/TagInput";
import type {
  FqBoughtProduct,
  ProductMetaResponse,
  UploadedFileItem,
} from "@/components/forms/product-editor/types";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface WholesaleTier {
  min_qty: string;
  max_qty: string;
  price: string;
}

interface WholesaleFormState {
  name: string;
  brand_id: string;
  unit: string;
  min_qty: string;
  tags: string[];
  category_id: number | null;
  category_ids: number[];
  photos: UploadedFileItem[];
  thumbnail: UploadedFileItem[];
  video_provider: string;
  video_link: string;
  unit_price: string;
  earn_point: string;
  current_stock: string;
  sku: string;
  wholesale_prices: WholesaleTier[];
  description: string;
  pdf: UploadedFileItem[];
  meta_title: string;
  meta_description: string;
  meta_img: UploadedFileItem[];
  has_warranty: boolean;
  warranty_id: string;
  warranty_note_id: string;
  frequently_bought_selection_type: "product" | "category";
  fq_bought_products: FqBoughtProduct[];
  fq_bought_product_category_id: string;
  shipping_type: "free" | "flat_rate";
  flat_shipping_cost: string;
  is_quantity_multiplied: boolean;
  low_stock_quantity: string;
  stock_visibility_state: "quantity" | "text" | "hide";
  cash_on_delivery: boolean;
  featured: boolean;
  todays_deal: boolean;
  flash_deal_id: string;
  flash_discount: string;
  flash_discount_type: string;
  est_shipping_days: string;
  taxes: Record<number, { tax: string; tax_type: "amount" | "percent" }>;
}

const DRAFT_KEY = "ecomercenext_admin_wholesale_create_draft_v1";

const INITIAL_STATE: WholesaleFormState = {
  name: "",
  brand_id: "",
  unit: "Pc",
  min_qty: "1",
  tags: [],
  category_id: null,
  category_ids: [],
  photos: [],
  thumbnail: [],
  video_provider: "youtube",
  video_link: "",
  unit_price: "",
  earn_point: "0",
  current_stock: "",
  sku: "",
  wholesale_prices: [{ min_qty: "", max_qty: "", price: "" }],
  description: "",
  pdf: [],
  meta_title: "",
  meta_description: "",
  meta_img: [],
  has_warranty: false,
  warranty_id: "",
  warranty_note_id: "",
  frequently_bought_selection_type: "product",
  fq_bought_products: [],
  fq_bought_product_category_id: "",
  shipping_type: "free",
  flat_shipping_cost: "0",
  is_quantity_multiplied: false,
  low_stock_quantity: "5",
  stock_visibility_state: "quantity",
  cash_on_delivery: true,
  featured: false,
  todays_deal: false,
  flash_deal_id: "",
  flash_discount: "0",
  flash_discount_type: "amount",
  est_shipping_days: "",
  taxes: {},
};

const QUICK_NAV = [
  { id: "sec-info", get label() { return tr("Product Info"); } },
  { id: "sec-media", get label() { return tr("Images & Video"); } },
  { id: "sec-pricing", get label() { return tr("Price & Tiers"); } },
  { id: "sec-desc", get label() { return tr("Description & PDF"); } },
  { id: "sec-seo", get label() { return tr("SEO Meta"); } },
  { id: "sec-warranty", get label() { return tr("Warranty & Upsell"); } },
];

function SectionCard({
  id,
  icon,
  title,
  subtitle,
  badge,
  accent = "bg-slate-100 text-slate-700",
  error,
  children,
}: {
  id?: string;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  accent?: string;
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-20 rounded-2xl border bg-white p-5 shadow-2xs transition ${
        error ? "border-rose-300 ring-2 ring-rose-100" : "border-slate-200/80"
      }`}
    >
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start gap-2.5">
          <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${accent}`}>
            {icon}
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>}
          </div>
        </div>
        {badge}
      </div>
      {children}
    </section>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 text-xs transition hover:bg-slate-50 cursor-pointer">
      <div>
        <span className="font-semibold text-slate-800">{label}</span>
        {hint && <p className="text-[10px] text-slate-400">{hint}</p>}
      </div>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span className="h-5 w-9 rounded-full bg-slate-200 transition peer-checked:bg-emerald-500 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-2xs after:transition peer-checked:after:translate-x-4" />
      </span>
    </label>
  );
}

export default function AdminWholesaleProductCreatePage() {
  const router = useRouter();
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const [form, setForm] = useState<WholesaleFormState>(INITIAL_STATE);
  const [hydratedDraft, setHydratedDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingAction, setPendingAction] = useState<"draft" | "publish" | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const stockRef = useRef<HTMLInputElement>(null);

  const { data: meta, isLoading: metaLoading } = useQuery({
    queryKey: ["admin-product-meta"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<ProductMetaResponse>>("/admin/products/meta")).data.data,
    staleTime: 120_000,
  });

  // Restore draft once
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setForm((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydratedDraft(true);
    }
  }, []);

  // Auto-save draft
  useEffect(() => {
    if (!hydratedDraft) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
        setDraftSavedAt(
          new Date().toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" })
        );
      } catch {
        // ignore
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [form, hydratedDraft]);

  const clearFieldError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const clearTempdata = async () => {
    const ok = await confirmAction({
      title: tr("Clear temporary draft data?"),
      text: tr("All unsaved wholesale form entries will be reset to their default values."),
      confirmButtonText: tr("Clear Tempdata"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    localStorage.removeItem(DRAFT_KEY);
    setForm(INITIAL_STATE);
    setErrors({});
    setDraftSavedAt(null);
    void notifySuccess(tr("Temporary draft data cleared"));
  };

  // Compute tier validation & stats
  const unitPriceNum = Number(form.unit_price) || 0;
  const validTiers = useMemo(
    () =>
      form.wholesale_prices.filter(
        (r) => Number(r.min_qty) > 0 && Number(r.price) > 0
      ),
    [form.wholesale_prices]
  );

  const tierIssues = useMemo(() => {
    const map: Record<number, string> = {};
    form.wholesale_prices.forEach((tier, idx) => {
      const min = Number(tier.min_qty);
      const max = Number(tier.max_qty);
      const price = Number(tier.price);
      if (!tier.min_qty && !tier.max_qty && !tier.price) return;
      if (min <= 0) {
        map[idx] = "Min QTY must be at least 1";
      } else if (tier.max_qty && max < min) {
        map[idx] = "Max QTY must be ≥ Min QTY";
      } else if (price <= 0) {
        map[idx] = "Enter a valid price per piece";
      }
    });
    return map;
  }, [form.wholesale_prices]);

  // Live readiness checklist
  const checklist = useMemo(
    () => ({
      name: form.name.trim().length > 0,
      category: Boolean(form.category_id),
      price: form.unit_price !== "" && Number(form.unit_price) >= 0,
      stock: form.current_stock !== "" && Number(form.current_stock) >= 0,
    }),
    [form.name, form.category_id, form.unit_price, form.current_stock]
  );
  const readyCount = Object.values(checklist).filter(Boolean).length;

  const validateBeforeSave = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = tr("Product Name is required");
    if (!form.category_id) nextErrors.category_id = tr("Select a Main Category");
    if (form.unit_price === "" || Number(form.unit_price) < 0)
      nextErrors.unit_price = tr("Enter a valid Unit Price (0 or higher)");
    if (form.current_stock === "" || Number(form.current_stock) < 0)
      nextErrors.current_stock = tr("Enter available Stock Quantity");
    if (Object.keys(tierIssues).length > 0)
      nextErrors.wholesale_prices = tr("Fix highlighted wholesale price tier errors before saving");

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const firstKey = Object.keys(nextErrors)[0];
      void notifyError(nextErrors[firstKey], tr("Please fix the highlighted fields"));
      if (firstKey === "name") {
        nameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        nameRef.current?.focus();
      } else if (firstKey === "category_id") {
        document.getElementById("sec-category")?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (firstKey === "unit_price") {
        priceRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        priceRef.current?.focus();
      } else if (firstKey === "current_stock") {
        stockRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        stockRef.current?.focus();
      } else if (firstKey === "wholesale_prices") {
        document.getElementById("sec-pricing")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return false;
    }
    return true;
  };

  const saveMutation = useMutation({
    mutationFn: async (publish: boolean) => {
      const taxRows = (meta?.taxes || []).map((t) => ({
        tax_id: t.id,
        tax: Number(form.taxes[t.id]?.tax || 0),
        tax_type: form.taxes[t.id]?.tax_type || "amount",
      }));

      const payload = {
        wholesale_product: true,
        name: form.name.trim(),
        brand_id: form.brand_id ? Number(form.brand_id) : null,
        unit: form.unit.trim() || "Pc",
        min_qty: Math.max(1, Number(form.min_qty) || 1),
        tags: form.tags,
        category_id: form.category_id,
        category_ids: form.category_ids.length ? form.category_ids : [form.category_id],
        photos: form.photos.map((f) => f.id).join(","),
        thumbnail_img: form.thumbnail[0]?.id ? String(form.thumbnail[0].id) : "",
        video_provider: form.video_provider,
        video_link: form.video_link.trim() ? [form.video_link.trim()] : [],
        unit_price: Number(form.unit_price) || 0,
        earn_point: Number(form.earn_point) || 0,
        current_stock: Math.max(0, Number(form.current_stock) || 0),
        sku: form.sku.trim() || null,
        wholesale_prices: validTiers.map((r) => ({
          min_qty: Number(r.min_qty),
          max_qty: Number(r.max_qty) || Number(r.min_qty),
          price: Number(r.price),
        })),
        description: form.description,
        pdf: form.pdf[0]?.id ? String(form.pdf[0].id) : "",
        meta_title: form.meta_title.trim() || form.name.trim(),
        meta_description: form.meta_description.trim(),
        meta_img: form.meta_img[0]?.id ? String(form.meta_img[0].id) : "",
        has_warranty: form.has_warranty,
        warranty_id: form.has_warranty && form.warranty_id ? Number(form.warranty_id) : null,
        warranty_note_id:
          form.has_warranty && form.warranty_note_id ? Number(form.warranty_note_id) : null,
        frequently_bought_selection_type: form.frequently_bought_selection_type,
        fq_bought_product_ids: form.fq_bought_products.map((p) => p.id),
        fq_bought_product_category_id: form.fq_bought_product_category_id
          ? Number(form.fq_bought_product_category_id)
          : null,
        shipping_type: form.shipping_type,
        flat_shipping_cost:
          form.shipping_type === "flat_rate" ? Number(form.flat_shipping_cost) || 0 : 0,
        is_quantity_multiplied: form.is_quantity_multiplied,
        low_stock_quantity: Math.max(0, Number(form.low_stock_quantity) || 1),
        stock_visibility_state: form.stock_visibility_state,
        cash_on_delivery: form.cash_on_delivery,
        featured: form.featured,
        todays_deal: form.todays_deal,
        flash_deal_id: form.flash_deal_id ? Number(form.flash_deal_id) : null,
        flash_discount: Number(form.flash_discount) || 0,
        flash_discount_type: form.flash_discount_type || "amount",
        est_shipping_days: form.est_shipping_days ? Number(form.est_shipping_days) : null,
        taxes: taxRows,
        published: publish,
      };

      return apiClient.post("/admin/products", payload);
    },
    onSuccess: (_, publish) => {
      localStorage.removeItem(DRAFT_KEY);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-wholesale-products"] });
      router.push("/admin/wholesale-products/all");
      void notifySuccess(
        publish
          ? tr("Wholesale product saved & published")
          : tr("Wholesale product saved as draft")
      );
    },
    onError: (err) =>
      void notifyError(getApiErrorMessage(err, tr("Failed to save wholesale product")), tr("Save failed")),
    onSettled: () => setPendingAction(null),
  });

  const handleSave = async (publish: boolean) => {
    if (!validateBeforeSave()) return;
    const ok = await confirmAction({
      title: publish
        ? tr("Save and publish wholesale product?")
        : tr("Save wholesale product as draft?"),
      text: form.name.trim(),
      confirmButtonText: publish ? tr("Save & Publish") : tr("Save & Unpublish"),
      icon: "question",
    });
    if (!ok) return;
    setPendingAction(publish ? "publish" : "draft");
    saveMutation.mutate(publish);
  };

  const addTier = () => {
    setForm((f) => {
      const last = f.wholesale_prices[f.wholesale_prices.length - 1];
      const nextMin =
        last && Number(last.max_qty) > 0 ? String(Number(last.max_qty) + 1) : "";
      return {
        ...f,
        wholesale_prices: [...f.wholesale_prices, { min_qty: nextMin, max_qty: "", price: "" }],
      };
    });
  };

  const applyPresetTiers = async () => {
    const ok = await confirmAction({
      title: tr("Auto-fill 3 wholesale price tiers?"),
      text: tr("This will replace the current tier rows with 10+, 50+ and 200+ quantity tiers at -5%, -10% and -15%."),
      confirmButtonText: tr("Auto-fill Tiers"),
      icon: "question",
    });
    if (!ok) return;
    const base = unitPriceNum > 0 ? unitPriceNum : 100;
    if (unitPriceNum <= 0) {
      setForm((f) => ({
        ...f,
        unit_price: String(base),
        wholesale_prices: [
          { min_qty: "10", max_qty: "49", price: (base * 0.95).toFixed(2) },
          { min_qty: "50", max_qty: "199", price: (base * 0.9).toFixed(2) },
          { min_qty: "200", max_qty: "1000", price: (base * 0.85).toFixed(2) },
        ],
      }));
      clearFieldError("unit_price");
    } else {
      setForm((f) => ({
        ...f,
        wholesale_prices: [
          { min_qty: "10", max_qty: "49", price: (base * 0.95).toFixed(2) },
          { min_qty: "50", max_qty: "199", price: (base * 0.9).toFixed(2) },
          { min_qty: "200", max_qty: "1000", price: (base * 0.85).toFixed(2) },
        ],
      }));
    }
    clearFieldError("wholesale_prices");
    void notifySuccess(tr("Applied 3 standard B2B quantity tiers (-5%, -10%, -15%)"));
  };

  const updateTier = (idx: number, patch: Partial<WholesaleTier>) => {
    clearFieldError("wholesale_prices");
    setForm((f) => ({
      ...f,
      wholesale_prices: f.wholesale_prices.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    }));
  };

  const removeTier = (idx: number) => {
    clearFieldError("wholesale_prices");
    setForm((f) => ({
      ...f,
      wholesale_prices:
        f.wholesale_prices.length > 1
          ? f.wholesale_prices.filter((_, i) => i !== idx)
          : [{ min_qty: "", max_qty: "", price: "" }],
    }));
  };

  const generateSku = () => {
    const prefix = (form.name.trim().replace(/[^a-zA-Z0-9]/g, "").slice(0, 3) || "WHL").toUpperCase();
    const rand = Math.floor(100000 + Math.random() * 900000);
    setForm((f) => ({ ...f, sku: `${prefix}-${rand}` }));
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (metaLoading) {
    return (
      <div className="space-y-4">
        <div className="h-20 animate-pulse rounded-2xl bg-white" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-[520px] animate-pulse rounded-2xl bg-white lg:col-span-8" />
          <div className="h-[520px] animate-pulse rounded-2xl bg-white lg:col-span-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-28">
      {/* Page Header + Section Jump Nav */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/wholesale-products/all"
              title={tr("Back to Wholesale Products")}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-slate-900">
                  {tr("Add New Wholesale Product")}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700">
                  {tr("B2B Wholesale")}</span>
              </div>
              <p className="text-[11px] text-slate-500">
                {tr("Configure tiered wholesale pricing, stock rules, shipping, and storefront visibility")}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void clearTempdata()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {tr("Clear Tempdata")}</button>

            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => void handleSave(false)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-extrabold text-white shadow-2xs transition hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {pendingAction === "draft" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {tr("Save & Unpublish")}</button>
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => void handleSave(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {pendingAction === "publish" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {tr("Save & Publish")}</button>
          </div>
        </div>

        {/* Quick Section Nav + Live Readiness Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="rounded-lg bg-slate-100/80 px-2.5 py-1 text-[11px] font-bold text-slate-600 transition hover:bg-slate-900 hover:text-white cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                readyCount === 4
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {readyCount === 4 ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {readyCount}/4 Required Ready
            </span>
            {validTiers.length > 0 && (
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-bold text-indigo-700">
                {validTiers.length} {validTiers.length === 1 ? tr("Tier") : tr("Tiers")}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (8 cols) */}
        <div className="space-y-5 lg:col-span-8">
          {/* 1. Product Information */}
          <SectionCard
            id="sec-info"
            icon={<Package className="h-4 w-4" />}
            accent="bg-rose-50 text-[var(--sg-red)]"
            title={tr("Product Information")}
            subtitle={tr("Core catalog identity, brand, packaging unit, and search tags")}
            error={Boolean(errors.name)}
          >
            <div className="grid grid-cols-1 gap-4 text-xs">
              <div>
                <label className="mb-1.5 block font-bold text-slate-700">
                  {tr("Product Name")}{" "}<span className="text-rose-500">*</span>
                </label>
                <input
                  ref={nameRef}
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => {
                    clearFieldError("name");
                    setForm((f) => ({ ...f, name: e.target.value }));
                  }}
                  placeholder={tr("e.g. Toyota Hilux Genuine Front Brake Pads (Carton of 10)")}
                  className={`h-10 w-full rounded-xl border px-3.5 text-xs font-medium text-slate-900 transition focus:outline-none ${
                    errors.name
                      ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                      : "border-slate-200 focus:border-[var(--sg-red)] focus:ring-2 focus:ring-rose-100"
                  }`}
                />
                {errors.name && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                    <AlertCircle className="h-3 w-3" /> {errors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block font-bold text-slate-700">{tr("Brand")}</label>
                  <select
                    value={form.brand_id}
                    onChange={(e) => setForm((f) => ({ ...f, brand_id: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none focus:ring-2 focus:ring-rose-100"
                  >
                    <option value="">{tr("Select Brand")}</option>
                    {(meta?.brands || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block font-bold text-slate-700">
                    {tr("Unit")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder={tr("Unit (e.g. KG, Pc, Box)")}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-900 focus:border-[var(--sg-red)] focus:outline-none focus:ring-2 focus:ring-rose-100"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {["Pc", "Set", "Box", "Carton", "KG"].map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, unit: u }))}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                          form.unit === u
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-bold text-slate-700">
                    {tr("Minimum Purchase Qty")}{" "}<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.min_qty}
                    onChange={(e) => setForm((f) => ({ ...f, min_qty: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-bold tabular-nums text-slate-900 focus:border-[var(--sg-red)] focus:outline-none focus:ring-2 focus:ring-rose-100"
                  />
                  <p className="mt-1 text-[10px] text-slate-400">
                    {tr("Smallest order quantity allowed at checkout")}</p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-700">
                  <Tag className="h-3.5 w-3.5 text-slate-400" />
                  {tr("Search Tags")}</label>
                <TagInput
                  tags={form.tags}
                  onChange={(tags) => setForm((f) => ({ ...f, tags }))}
                  placeholder={tr("Type a keyword and press Enter (e.g. OEM, brake pads, hilux)")}
                />
              </div>
            </div>
          </SectionCard>

          {/* 2. Product Images + Videos */}
          <SectionCard
            id="sec-media"
            icon={<ImageIcon className="h-4 w-4" />}
            accent="bg-sky-50 text-sky-600"
            title={tr("Product Images & Video")}
            subtitle={tr("High-resolution gallery photos, card thumbnail, and optional product demo video")}
          >
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-bold text-slate-700">
                    {tr("Gallery Images")}{" "}<span className="font-normal text-slate-400">(600×600)</span>
                  </label>
                  <MediaUploaderField
                    acceptType="image"
                    multiple
                    files={form.photos}
                    helperText={tr("Visible on product details gallery.")}
                    onChange={(photos) => setForm((f) => ({ ...f, photos }))}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-bold text-slate-700">
                    {tr("Thumbnail Image")}{" "}<span className="font-normal text-slate-400">(300×300)</span>
                  </label>
                  <MediaUploaderField
                    acceptType="image"
                    files={form.thumbnail}
                    helperText={tr("Primary card image across catalog & search.")}
                    onChange={(thumbnail) => setForm((f) => ({ ...f, thumbnail }))}
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2.5 flex items-center gap-1.5 font-extrabold text-slate-800">
                  <Video className="h-3.5 w-3.5 text-slate-400" />
                  {tr("Product Video")}</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">{tr("Video Provider")}</label>
                    <select
                      value={form.video_provider}
                      onChange={(e) => setForm((f) => ({ ...f, video_provider: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                    >
                      <option value="youtube">YouTube</option>
                      <option value="dailymotion">{tr("Dailymotion")}</option>
                      <option value="vimeo">{tr("Vimeo")}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-bold text-slate-700">{tr("Video Link")}</label>
                    <input
                      type="url"
                      value={form.video_link}
                      onChange={(e) => setForm((f) => ({ ...f, video_link: e.target.value }))}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* 3. Product Price + Stock + Wholesale Tiers */}
          <SectionCard
            id="sec-pricing"
            icon={<Layers className="h-4 w-4" />}
            accent="bg-emerald-50 text-emerald-700"
            title={tr("Product Price, Stock & Wholesale Tiers")}
            subtitle={tr("Set base retail/unit price, warehouse stock, SKU, and B2B volume discount breaks")}
            error={Boolean(errors.unit_price || errors.current_stock || errors.wholesale_prices)}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div>
                <label className="mb-1.5 block font-bold text-slate-700">
                  {tr("Unit Price")}{" "}<span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center">
                  <span className="inline-flex h-10 items-center rounded-s-xl border border-e-0 border-slate-200 bg-slate-50 px-3 text-[11px] font-extrabold text-slate-500">
                    {baseCurrencySymbol()}
                  </span>
                  <input
                    ref={priceRef}
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="0.00"
                    value={form.unit_price}
                    onChange={(e) => {
                      clearFieldError("unit_price");
                      setForm((f) => ({ ...f, unit_price: e.target.value }));
                    }}
                    className={`h-10 w-full rounded-e-xl border px-3 text-xs font-bold tabular-nums text-slate-900 focus:outline-none ${
                      errors.unit_price
                        ? "border-rose-400 bg-rose-50/40"
                        : "border-slate-200 focus:border-[var(--sg-red)] focus:ring-2 focus:ring-rose-100"
                    }`}
                  />
                </div>
                {errors.unit_price && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">{errors.unit_price}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-slate-700">
                  {tr("Available Quantity")}{" "}<span className="text-rose-500">*</span>
                </label>
                <input
                  ref={stockRef}
                  type="number"
                  min={0}
                  placeholder="e.g. 500"
                  value={form.current_stock}
                  onChange={(e) => {
                    clearFieldError("current_stock");
                    setForm((f) => ({ ...f, current_stock: e.target.value }));
                  }}
                  className={`h-10 w-full rounded-xl border px-3 text-xs font-bold tabular-nums text-slate-900 focus:outline-none ${
                    errors.current_stock
                      ? "border-rose-400 bg-rose-50/40"
                      : "border-slate-200 focus:border-[var(--sg-red)] focus:ring-2 focus:ring-rose-100"
                  }`}
                />
                {errors.current_stock && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    {errors.current_stock}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-slate-700">SKU</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                    placeholder={tr("e.g. WHL-402918")}
                    className="h-10 flex-1 rounded-xl border border-slate-200 px-3 font-mono text-xs text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={generateSku}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    {tr("Generate")}</button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-slate-700">{tr("Set Point (Club Points)")}</label>
                <input
                  type="number"
                  min={0}
                  value={form.earn_point}
                  onChange={(e) => setForm((f) => ({ ...f, earn_point: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium tabular-nums text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>
            </div>

            {/* Tiered Wholesale Prices Builder */}
            <div className="mt-5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 text-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-slate-900">{tr("Wholesale Price Tiers")}</div>
                  <div className="text-[11px] text-slate-500">
                    {tr("Offer lower per-piece pricing as B2B buyers order larger quantities")}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void applyPresetTiers()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-100 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    {tr("Auto-fill 3 Tiers")}</button>
                  <button
                    type="button"
                    onClick={addTier}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white transition hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tr("Add Tier")}</button>
                </div>
              </div>

              {/* Column Headers */}
              <div className="mb-1.5 hidden grid-cols-12 gap-2 px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 sm:grid">
                <span className="col-span-3">{tr("Min Qty")}</span>
                <span className="col-span-3">{tr("Max Qty")}</span>
                <span className="col-span-3">{tr("Price / Piece ({currency})", { currency: baseCurrencyCode() })}</span>
                <span className="col-span-2 text-center">{tr("Savings")}</span>
                <span className="col-span-1 text-right"> </span>
              </div>

              <div className="space-y-2">
                {form.wholesale_prices.map((tier, idx) => {
                  const tierPrice = Number(tier.price);
                  const savingsPct =
                    unitPriceNum > 0 && tierPrice > 0
                      ? Math.round(((unitPriceNum - tierPrice) / unitPriceNum) * 100)
                      : null;
                  const issue = tierIssues[idx];

                  return (
                    <div key={idx} className="space-y-1">
                      <div className="grid grid-cols-12 items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          placeholder={tr("Min QTY")}
                          value={tier.min_qty}
                          onChange={(e) => updateTier(idx, { min_qty: e.target.value })}
                          className={`col-span-4 sm:col-span-3 h-9 rounded-xl border bg-white px-3 text-xs font-semibold tabular-nums focus:outline-none ${
                            issue
                              ? "border-rose-300 focus:border-rose-500"
                              : "border-slate-200 focus:border-[var(--sg-red)]"
                          }`}
                        />
                        <input
                          type="number"
                          min={1}
                          placeholder={tr("Max QTY")}
                          value={tier.max_qty}
                          onChange={(e) => updateTier(idx, { max_qty: e.target.value })}
                          className={`col-span-4 sm:col-span-3 h-9 rounded-xl border bg-white px-3 text-xs font-semibold tabular-nums focus:outline-none ${
                            issue
                              ? "border-rose-300 focus:border-rose-500"
                              : "border-slate-200 focus:border-[var(--sg-red)]"
                          }`}
                        />
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          placeholder={tr("Price / pc")}
                          value={tier.price}
                          onChange={(e) => updateTier(idx, { price: e.target.value })}
                          className={`col-span-3 sm:col-span-3 h-9 rounded-xl border bg-white px-3 text-xs font-bold tabular-nums focus:outline-none ${
                            issue
                              ? "border-rose-300 focus:border-rose-500"
                              : "border-slate-200 focus:border-[var(--sg-red)]"
                          }`}
                        />
                        <div className="hidden sm:flex col-span-2 items-center justify-center">
                          {savingsPct !== null ? (
                            savingsPct > 0 ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                -{savingsPct}%
                              </span>
                            ) : savingsPct === 0 ? (
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                0%
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-700">
                                +{Math.abs(savingsPct)}%
                              </span>
                            )
                          ) : (
                            <span className="text-[10px] text-slate-300">—</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeTier(idx)}
                          title={tr("Remove tier")}
                          className="col-span-1 flex h-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 transition hover:bg-rose-100 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {issue && (
                        <p className="px-1 text-[11px] font-semibold text-rose-600">{issue}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </SectionCard>

          {/* 4. Product Description & PDF Specification */}
          <SectionCard
            id="sec-desc"
            icon={<FileText className="h-4 w-4" />}
            accent="bg-amber-50 text-amber-700"
            title={tr("Description & PDF Specification")}
            subtitle={tr("Detailed part specs, carton packaging details, and downloadable datasheet")}
          >
            <div className="space-y-4 text-xs">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-bold text-slate-700">{tr("Product Description")}</label>
                  <span className="text-[10px] font-medium text-slate-400">
                    {form.description.length} characters
                  </span>
                </div>
                <textarea
                  rows={5}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder={tr("Write detailed wholesale product specifications, OEM part numbers, carton dimensions, and vehicle compatibility...")}
                  className="w-full rounded-xl border border-slate-200 p-3.5 text-xs leading-relaxed text-slate-900 focus:border-[var(--sg-red)] focus:outline-none focus:ring-2 focus:ring-rose-100"
                />
              </div>

              <div className="border-t border-slate-100 pt-4">
                <label className="mb-1.5 block font-bold text-slate-700">{tr("PDF Specification")}</label>
                <MediaUploaderField
                  acceptType="document"
                  files={form.pdf}
                  helperText={tr("Attach technical datasheet, OEM fitment chart, or wholesale catalog PDF")}
                  onChange={(pdf) => setForm((f) => ({ ...f, pdf }))}
                />
              </div>
            </div>
          </SectionCard>

          {/* 5. SEO Meta Tags + Live Search Preview */}
          <SectionCard
            id="sec-seo"
            icon={<Search className="h-4 w-4" />}
            accent="bg-violet-50 text-violet-700"
            title={tr("SEO Meta Tags")}
            subtitle={tr("Control how this wholesale product appears on Google and social links")}
          >
            <div className="space-y-4 text-xs">
              {/* Live Google SERP Preview */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {tr("Search Result Preview")}</div>
                <div className="mt-1 truncate text-sm font-bold text-blue-700">
                  {form.meta_title.trim() || form.name.trim() || tr("Your Wholesale Product Title")}
                </div>
                <div className="text-[11px] text-emerald-700">
                  {tr("ecomercenext.com/product/")}{(form.name.trim() || "wholesale-product")
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/(^-|-$)/g, "")}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">
                  {form.meta_description.trim() ||
                    form.description.trim() ||
                    tr("Add a concise meta description to improve B2B search click-through rate.")}
                </p>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-bold text-slate-700">{tr("Meta Title")}</label>
                  <span
                    className={`text-[10px] font-bold ${
                      form.meta_title.length > 60 ? "text-amber-600" : "text-slate-400"
                    }`}
                  >
                    {form.meta_title.length}/60
                  </span>
                </div>
                <input
                  type="text"
                  value={form.meta_title}
                  onChange={(e) => setForm((f) => ({ ...f, meta_title: e.target.value }))}
                  placeholder={tr("Defaults to Product Name if left blank")}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-bold text-slate-700">{tr("Meta Description")}</label>
                  <span
                    className={`text-[10px] font-bold ${
                      form.meta_description.length > 160 ? "text-amber-600" : "text-slate-400"
                    }`}
                  >
                    {form.meta_description.length}/160
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={form.meta_description}
                  onChange={(e) => setForm((f) => ({ ...f, meta_description: e.target.value }))}
                  placeholder={tr("Short summary for search engines (recommended 120–160 chars)")}
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-slate-700">{tr("Meta Image")}</label>
                <MediaUploaderField
                  acceptType="image"
                  files={form.meta_img}
                  onChange={(meta_img) => setForm((f) => ({ ...f, meta_img }))}
                />
              </div>
            </div>
          </SectionCard>

          {/* 6. Warranty & Frequently Bought */}
          <div id="sec-warranty" className="scroll-mt-32 space-y-5">
            <SectionCard
              icon={<ShieldCheck className="h-4 w-4" />}
              accent="bg-teal-50 text-teal-700"
              title={tr("Warranty")}
              subtitle={tr("Optionally attach manufacturer warranty coverage & policy note")}
            >
              <div className="space-y-3 text-xs">
                <ToggleRow
                  label={tr("Include Warranty")}
                  hint={tr("Enable to select warranty duration and note")}
                  checked={form.has_warranty}
                  onChange={(has_warranty) => setForm((f) => ({ ...f, has_warranty }))}
                />
                {form.has_warranty && (
                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">{tr("Warranty Period")}</label>
                      <select
                        value={form.warranty_id}
                        onChange={(e) => setForm((f) => ({ ...f, warranty_id: e.target.value }))}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                      >
                        <option value="">{tr("Select Warranty")}</option>
                        {(meta?.warranties || []).map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.text}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">{tr("Warranty Note")}</label>
                      <select
                        value={form.warranty_note_id}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, warranty_note_id: e.target.value }))
                        }
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
                      >
                        <option value="">{tr("Select Note (Optional)")}</option>
                        {(meta?.notes?.warranty || []).map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.description}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </SectionCard>

            <SectionCard
              icon={<ShoppingBag className="h-4 w-4" />}
              accent="bg-pink-50 text-pink-700"
              title={tr("Frequently Bought Together")}
              subtitle={tr("Cross-sell complementary spare parts or an entire category on the product page")}
            >
              <FrequentlyBoughtSelector
                scope="admin"
                selectionType={form.frequently_bought_selection_type}
                selectedProducts={form.fq_bought_products}
                selectedCategoryId={form.fq_bought_product_category_id}
                categories={meta?.categories || []}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
              />
            </SectionCard>
          </div>
        </div>

        {/* RIGHT COLUMN (4 cols) */}
        <div className="space-y-5 lg:col-span-4">
          {/* Product Category (CategoryTreePicker renders its own card & header) */}
          <div id="sec-category" className="scroll-mt-20">
            <CategoryTreePicker
              categories={meta?.categories || []}
              selectedIds={form.category_ids}
              mainCategoryId={form.category_id}
              error={errors.category_id}
              onChange={(category_ids, category_id) => {
                clearFieldError("category_id");
                setForm((f) => ({ ...f, category_ids, category_id }));
              }}
            />
          </div>

          {/* Shipping Configuration */}
          <SectionCard
            icon={<Truck className="h-4 w-4" />}
            accent="bg-sky-50 text-sky-700"
            title={tr("Shipping Configuration")}
            subtitle={tr("Choose Free or Flat Rate shipping")}
          >
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, shipping_type: "free" }))}
                  className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                    form.shipping_type === "free"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tr("Free Shipping")}</button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, shipping_type: "flat_rate" }))}
                  className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                    form.shipping_type === "flat_rate"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tr("Flat Rate")}</button>
              </div>

              {form.shipping_type === "flat_rate" && (
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("Shipping Cost")}</label>
                  <div className="flex items-center">
                    <span className="inline-flex h-9 items-center rounded-s-xl border border-e-0 border-slate-200 bg-slate-50 px-2.5 text-[11px] font-extrabold text-slate-500">
                      {baseCurrencySymbol()}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={form.flat_shipping_cost}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, flat_shipping_cost: e.target.value }))
                      }
                      placeholder="0.00"
                      className="h-9 w-full rounded-e-xl border border-slate-200 px-3 text-xs font-bold tabular-nums focus:border-[var(--sg-red)] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <ToggleRow
                label={tr("Multiply Shipping by Qty")}
                hint={tr("Charges shipping per unit ordered")}
                checked={form.is_quantity_multiplied}
                onChange={(is_quantity_multiplied) =>
                  setForm((f) => ({ ...f, is_quantity_multiplied }))
                }
              />
            </div>
          </SectionCard>

          {/* Stock Visibility & Low Stock Warning */}
          <SectionCard
            icon={<Eye className="h-4 w-4" />}
            accent="bg-slate-100 text-slate-700"
            title={tr("Stock Display & Alerts")}
            subtitle={tr("Control storefront stock display and low-stock threshold")}
          >
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="mb-1.5 block font-bold text-slate-700">
                  {tr("Stock Visibility State")}</label>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                  {(
                    [
                      { id: "quantity", label: tr("Quantity") },
                      { id: "text", label: tr("Text Only") },
                      { id: "hide", label: tr("Hide") },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, stock_visibility_state: opt.id }))}
                      className={`rounded-lg py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        form.stock_visibility_state === opt.id
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 font-bold text-slate-700">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  {tr("Low Stock Warning Qty")}</label>
                <input
                  type="number"
                  min={0}
                  value={form.low_stock_quantity}
                  onChange={(e) => setForm((f) => ({ ...f, low_stock_quantity: e.target.value }))}
                  className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs font-semibold tabular-nums focus:border-[var(--sg-red)] focus:outline-none"
                />
              </div>
            </div>
          </SectionCard>

          {/* Visibility & Payment */}
          <SectionCard
            icon={<CheckCircle2 className="h-4 w-4" />}
            accent="bg-emerald-50 text-emerald-700"
            title={tr("Visibility & Payment")}
            subtitle={tr("Storefront badges and Cash on Delivery")}
          >
            <div className="space-y-0.5">
              <ToggleRow
                label={tr("Cash on Delivery")}
                hint={tr("Allow COD payment for this item")}
                checked={form.cash_on_delivery}
                onChange={(cash_on_delivery) => setForm((f) => ({ ...f, cash_on_delivery }))}
              />
              <ToggleRow
                label={tr("Featured Product")}
                hint={tr("Highlight in Featured section")}
                checked={form.featured}
                onChange={(featured) => setForm((f) => ({ ...f, featured }))}
              />
              <ToggleRow
                label={tr("Today's Deal")}
                hint={tr("Promote on Today's Deals banner")}
                checked={form.todays_deal}
                onChange={(todays_deal) => setForm((f) => ({ ...f, todays_deal }))}
              />
            </div>
          </SectionCard>

          {/* Flash Deal */}
          <SectionCard
            icon={<Zap className="h-4 w-4" />}
            accent="bg-amber-50 text-amber-600"
            title={tr("Flash Deal")}
            subtitle={tr("Optionally enroll in an active campaign")}
          >
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700">{tr("Add To Flash")}</label>
                <select
                  value={form.flash_deal_id}
                  onChange={(e) => setForm((f) => ({ ...f, flash_deal_id: e.target.value }))}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs focus:border-[var(--sg-red)] focus:outline-none"
                >
                  <option value="">{tr("Choose Flash Title")}</option>
                  {(meta?.flash_deals || []).map((fd) => (
                    <option key={fd.id} value={fd.id}>
                      {fd.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("Discount")}</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={form.flash_discount}
                    onChange={(e) => setForm((f) => ({ ...f, flash_discount: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs tabular-nums focus:border-[var(--sg-red)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">{tr("Discount Type")}</label>
                  <select
                    value={form.flash_discount_type}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, flash_discount_type: e.target.value }))
                    }
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs focus:border-[var(--sg-red)] focus:outline-none"
                  >
                    <option value="amount">{tr("Flat")}</option>
                    <option value="percent">{tr("Percent")}</option>
                  </select>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Estimate Shipping Time */}
          <SectionCard
            icon={<Clock className="h-4 w-4" />}
            accent="bg-slate-100 text-slate-700"
            title={tr("Estimate Shipping Time")}
            subtitle={tr("Expected dispatch / delivery window")}
          >
            <div className="flex items-center text-xs">
              <input
                type="number"
                min={0}
                value={form.est_shipping_days}
                onChange={(e) => setForm((f) => ({ ...f, est_shipping_days: e.target.value }))}
                placeholder="e.g. 2"
                className="h-9 flex-1 rounded-s-xl border border-slate-200 px-3 text-xs font-semibold tabular-nums focus:border-[var(--sg-red)] focus:outline-none"
              />
              <span className="inline-flex h-9 items-center rounded-e-xl border border-s-0 border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-slate-500">
                {tr("Days")}</span>
            </div>
          </SectionCard>

          {/* Vat & TAX */}
          {(meta?.taxes?.length ?? 0) > 0 && (
            <SectionCard
              icon={<Percent className="h-4 w-4" />}
              accent="bg-rose-50 text-rose-600"
              title={tr("VAT & Tax")}
              subtitle={tr("Applied automatically at checkout")}
            >
              <div className="space-y-3 text-xs">
                {(meta?.taxes || []).map((t) => (
                  <div key={t.id}>
                    <label className="mb-1 block font-bold text-slate-700">{t.name}</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={form.taxes[t.id]?.tax ?? "0"}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            taxes: {
                              ...f.taxes,
                              [t.id]: {
                                tax: e.target.value,
                                tax_type: f.taxes[t.id]?.tax_type || "amount",
                              },
                            },
                          }))
                        }
                        className="h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold tabular-nums focus:border-[var(--sg-red)] focus:outline-none"
                      />
                      <select
                        value={form.taxes[t.id]?.tax_type || "amount"}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            taxes: {
                              ...f.taxes,
                              [t.id]: {
                                tax: f.taxes[t.id]?.tax ?? "0",
                                tax_type: e.target.value as "amount" | "percent",
                              },
                            },
                          }))
                        }
                        className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs focus:border-[var(--sg-red)] focus:outline-none"
                      >
                        <option value="amount">{tr("Flat")}</option>
                        <option value="percent">{tr("Percent (%)")}</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      </div>

      {/* Sticky Bottom Summary & Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur lg:ps-72">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-3 text-xs sm:justify-between">
          <div className="hidden flex-wrap items-center gap-3 text-slate-600 sm:flex">
            <span className="max-w-xs truncate font-bold text-slate-900">
              {form.name.trim() || tr("Untitled Wholesale Product")}
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-[11px] font-medium text-slate-500">
              {draftSavedAt ? tr("Draft auto-saved at {draftSavedAt}", { draftSavedAt: draftSavedAt }) : tr("Draft ready")}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold sm:hidden ${
                readyCount === 4
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {readyCount}/4
            </span>
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => void handleSave(false)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 text-xs font-extrabold text-white transition hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {pendingAction === "draft" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {tr("Save & Unpublish")}</button>
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => void handleSave(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {pendingAction === "publish" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {tr("Save & Publish")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
