"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleDollarSign,
  FileText,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { FormSkeleton } from "@/components/skeletons";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { CategoryTreePicker } from "./product-editor/CategoryTreePicker";
import { TagInput } from "./product-editor/TagInput";
import { MediaUploaderField } from "./product-editor/MediaUploaderField";
import { VariantMatrix } from "./product-editor/VariantMatrix";
import { FrequentlyBoughtSelector } from "./product-editor/FrequentlyBoughtSelector";
import { PresetNoteModal } from "./product-editor/PresetNoteModal";
import type {
  EditorTabId,
  FitmentRow,
  FqBoughtProduct,
  ProductFormState,
  ProductMetaResponse,
  TaxInputRow,
  UploadedFileItem,
  VariantRow,
} from "./product-editor/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface ProductEditorFormProps {
  mode: "create" | "edit";
  scope: "seller" | "admin";
  productId?: string;
}

const TEMPDATA_KEY = "ecomercenext_admin_product_create_tempdata_v1";
const UNIT_PRESETS = ["Pc", "Set", "Pair", "Box", "KG", "Liter"];

const TABS: Array<{
  id: EditorTabId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "general", get label() { return tr("General"); }, get description() { return tr("Title, category, status & tax"); }, icon: FileText },
  { id: "files_and_media", get label() { return tr("Files & Media"); }, get description() { return tr("Gallery, videos & PDF"); }, icon: ImageIcon },
  { id: "price_and_stocks", get label() { return tr("Price & Stock"); }, get description() { return tr("Pricing, discounts & variants"); }, icon: CircleDollarSign },
  { id: "seo", label: "SEO", get description() { return tr("Meta tags & search preview"); }, icon: Search },
  { id: "shipping", get label() { return tr("Shipping"); }, get description() { return tr("COD, flat rate & ETA"); }, icon: Truck },
  { id: "warranty", get label() { return tr("Warranty"); }, get description() { return tr("Warranty policy & notes"); }, icon: ShieldCheck },
  { id: "frequently_bought", get label() { return tr("Frequently Bought"); }, get description() { return tr("Cross-sell bundles"); }, icon: Sparkles },
];

function createInitialFormState(): ProductFormState {
  return {
    name: "",
    brand_id: "",
    unit: "Pc",
    weight: "0",
    min_qty: "1",
    tags: [],
    barcode: "",
    category_ids: [],
    category_id: null,
    description: "",
    refundable: true,
    refund_note_id: null,
    refund_note_text: "",
    featured: false,
    todays_deal: false,
    flash_deal_id: "",
    flash_discount: "0",
    flash_discount_type: "",
    taxes: [],
    tax_exempt: false,

    photos_files: [],
    thumbnail_files: [],
    short_video_files: [],
    short_video_thumbnail_files: [],
    video_link: [""],
    pdf_files: [],

    colors_active: false,
    colors: [],
    choice_attributes: [],
    choice_options: {},
    unit_price: "",
    purchase_price: "",
    discount_start_date: "",
    discount_end_date: "",
    discount: "0",
    discount_type: "amount",
    earn_point: "0",
    current_stock: "10",
    stock_tracking: true,
    sku: "",
    wholesale_product: false,
    wholesale_prices: [],
    external_link: "",
    external_link_btn: "",
    variants: [],
    low_stock_quantity: "1",
    stock_visibility_state: "quantity",

    meta_title: "",
    meta_description: "",
    meta_img_files: [],

    cash_on_delivery: true,
    shipping_type: "free",
    shipping_cost: "0",
    is_quantity_multiplied: false,
    est_shipping_days: "",

    oem_number: "",
    part_number: "",
    part_condition: "new",
    part_type: "oem",
    warranty_text: "",
    fitments: [
      {
        key: "fit-init-0",
        vehicle_make_id: "",
        vehicle_model_id: "",
        vehicle_year_id: "",
        vehicle_engine_id: "",
      },
    ],

    has_warranty: false,
    warranty_id: "",
    warranty_note_id: null,
    warranty_note_text: "",

    frequently_bought_selection_type: "product",
    fq_bought_products: [],
    fq_bought_product_category_id: "",
  };
}

function ToggleSwitch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className={`relative inline-flex items-center ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <div className="h-5 w-10 rounded-full bg-slate-200 transition peer-checked:bg-emerald-500 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-xs after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs sm:p-6">
      <div className="mb-5 border-b border-dashed border-slate-200 pb-3">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

export function ProductEditorForm({ mode, scope, productId }: ProductEditorFormProps) {
  const router = useRouter();
  const basePath = scope === "admin" ? "/admin/products" : "/seller/products";
  const [activeTab, setActiveTab] = useState<EditorTabId>("general");
  const [savingAction, setSavingAction] = useState<"publish" | "unpublish" | null>(null);
  const [validationErrors, setValidationErrors] = useState<
    Array<{ tab: EditorTabId; field: string; message: string }>
  >([]);
  const [noteModalType, setNoteModalType] = useState<"refund" | "warranty" | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(mode === "edit");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [form, setForm] = useState<ProductFormState>(() => createInitialFormState());

  const { data: meta, isLoading: loadingMeta } = useQuery({
    queryKey: [scope, "product-editor-meta"],
    queryFn: async () => {
      const endpoint = scope === "admin" ? "/admin/products/meta" : "/seller/products/meta";
      return (await apiClient.get<ApiResponse<ProductMetaResponse>>(endpoint)).data.data;
    },
  });

  const { data: existing, isLoading: loadingProduct } = useQuery({
    queryKey: [scope, "product-edit", productId],
    enabled: mode === "edit" && Boolean(productId),
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Record<string, unknown>>>(`${basePath}/${productId}`)).data.data,
  });

  // Restore draft from localStorage in create mode
  useEffect(() => {
    if (mode !== "create") return;
    try {
      const raw = localStorage.getItem(TEMPDATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProductFormState>;
        setForm((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    } finally {
      setDraftHydrated(true);
    }
  }, [mode]);

  // Auto-save draft in create mode
  useEffect(() => {
    if (mode !== "create" || !draftHydrated) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(TEMPDATA_KEY, JSON.stringify(form));
        setLastSavedAt(
          new Date().toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" })
        );
      } catch {
        // ignore
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [form, mode, draftHydrated]);

  // Sync active taxes from meta
  useEffect(() => {
    if (!meta?.taxes?.length) return;
    setForm((prev) => {
      if (prev.taxes.length > 0) return prev;
      return {
        ...prev,
        taxes: meta.taxes.map((t) => ({ tax_id: t.id, tax: "0", tax_type: "amount" as const })),
      };
    });
  }, [meta?.taxes]);

  // Hydrate edit mode
  useEffect(() => {
    if (mode !== "edit" || !existing) return;

    const existingTaxes =
      (existing.taxes as Array<{ tax_id: number; tax: number; tax_type: "amount" | "percent" }>) || [];
    const mergedTaxes: TaxInputRow[] = (meta?.taxes || []).map((t) => {
      const found = existingTaxes.find((et) => et.tax_id === t.id);
      return {
        tax_id: t.id,
        tax: found ? String(found.tax) : "0",
        tax_type: found?.tax_type === "percent" ? "percent" : "amount",
      };
    });

    const rawChoiceOpts =
      (existing.choice_options as Array<{ attribute_id: number | string; values: string[] }>) || [];
    const choiceOptionsMap: Record<number, string[]> = {};
    for (const item of rawChoiceOpts) {
      const aid = Number(item.attribute_id);
      if (aid) choiceOptionsMap[aid] = Array.isArray(item.values) ? item.values : [];
    }

    const rawVariants = (existing.variants as Array<Record<string, unknown>>) || [];
    const variants: VariantRow[] = rawVariants.map((v) => ({
      id: v.id ? Number(v.id) : undefined,
      variant: String(v.variant || ""),
      price: String(v.price ?? "0"),
      sku: String(v.sku || ""),
      qty: String(v.qty ?? "0"),
      image: String(v.image || ""),
      image_url: v.image_url ? String(v.image_url) : null,
    }));

    const rawWholesale = (existing.wholesale_prices as Array<Record<string, unknown>>) || [];
    const wholesalePrices = rawWholesale.map((w) => ({
      min_qty: String(w.min_qty ?? ""),
      max_qty: w.max_qty !== null && w.max_qty !== undefined && Number(w.max_qty) > 0 ? String(w.max_qty) : "",
      price: String(w.price ?? ""),
    }));

    const rawFitments = (existing.fitments as Array<Record<string, unknown>>) || [];
    const fitments: FitmentRow[] =
      rawFitments.length > 0
        ? rawFitments.map((f, idx) => ({
            key: `fit-existing-${idx}`,
            vehicle_make_id: f.vehicle_make_id ? String(f.vehicle_make_id) : "",
            vehicle_model_id: f.vehicle_model_id ? String(f.vehicle_model_id) : "",
            vehicle_year_id: f.vehicle_year_id ? String(f.vehicle_year_id) : "",
            vehicle_engine_id: f.vehicle_engine_id ? String(f.vehicle_engine_id) : "",
          }))
        : createInitialFormState().fitments;

    const rawVideos = (existing.video_link as string[]) || [];

    setForm({
      name: String(existing.name || ""),
      brand_id: existing.brand_id ? String(existing.brand_id) : "",
      unit: String(existing.unit || "Pc"),
      weight: String(existing.weight ?? "0"),
      min_qty: String(existing.min_qty ?? "1"),
      tags: Array.isArray(existing.tags) ? (existing.tags as string[]) : [],
      barcode: String(existing.barcode || ""),
      category_ids: Array.isArray(existing.category_ids)
        ? (existing.category_ids as number[])
        : existing.category_id
          ? [Number(existing.category_id)]
          : [],
      category_id: existing.category_id ? Number(existing.category_id) : null,
      description: String(existing.description || ""),
      refundable: Boolean(existing.refundable ?? false),
      refund_note_id: existing.refund_note_id ? Number(existing.refund_note_id) : null,
      refund_note_text: String(existing.refund_note_text || ""),
      featured: Boolean(existing.featured ?? false),
      todays_deal: Boolean(existing.todays_deal ?? false),
      flash_deal_id: existing.flash_deal_id ? String(existing.flash_deal_id) : "",
      flash_discount: String(existing.flash_discount ?? "0"),
      flash_discount_type:
        existing.flash_discount_type === "amount" || existing.flash_discount_type === "percent"
          ? existing.flash_discount_type
          : "",
      taxes:
        mergedTaxes.length > 0
          ? mergedTaxes
          : existingTaxes.map((t) => ({ tax_id: t.tax_id, tax: String(t.tax), tax_type: t.tax_type })),
      tax_exempt: Boolean(existing.tax_exempt ?? false),

      photos_files: (existing.photos_files as UploadedFileItem[]) || [],
      thumbnail_files: (existing.thumbnail_files as UploadedFileItem[]) || [],
      short_video_files: (existing.short_video_files as UploadedFileItem[]) || [],
      short_video_thumbnail_files: (existing.short_video_thumbnail_files as UploadedFileItem[]) || [],
      video_link: rawVideos.length > 0 ? rawVideos : [""],
      pdf_files: (existing.pdf_files as UploadedFileItem[]) || [],

      colors_active: Boolean(existing.colors_active ?? false),
      colors: Array.isArray(existing.colors) ? (existing.colors as string[]) : [],
      choice_attributes: Array.isArray(existing.choice_attributes)
        ? (existing.choice_attributes as number[])
        : [],
      choice_options: choiceOptionsMap,
      unit_price: String(existing.unit_price ?? ""),
      purchase_price: existing.purchase_price !== null && existing.purchase_price !== undefined ? String(existing.purchase_price) : "",
      discount_start_date: String(existing.discount_start_date || ""),
      discount_end_date: String(existing.discount_end_date || ""),
      discount: String(existing.discount ?? "0"),
      discount_type: existing.discount_type === "percent" ? "percent" : "amount",
      earn_point: String(existing.earn_point ?? "0"),
      current_stock: String(existing.current_stock ?? "0"),
      stock_tracking: Boolean(existing.stock_tracking ?? true),
      sku: String(existing.sku || ""),
      wholesale_product: Boolean(existing.wholesale_product ?? false),
      wholesale_prices: wholesalePrices,
      external_link: String(existing.external_link || ""),
      external_link_btn: String(existing.external_link_btn || ""),
      variants,
      low_stock_quantity: String(existing.low_stock_quantity ?? "1"),
      stock_visibility_state:
        existing.stock_visibility_state === "text" || existing.stock_visibility_state === "hide"
          ? existing.stock_visibility_state
          : "quantity",

      meta_title: String(existing.meta_title || ""),
      meta_description: String(existing.meta_description || ""),
      meta_img_files: (existing.meta_img_files as UploadedFileItem[]) || [],

      cash_on_delivery: Boolean(existing.cash_on_delivery ?? true),
      shipping_type: existing.shipping_type === "flat_rate" ? "flat_rate" : "free",
      shipping_cost: String(existing.shipping_cost ?? "0"),
      is_quantity_multiplied: Boolean(existing.is_quantity_multiplied ?? false),
      est_shipping_days: existing.est_shipping_days ? String(existing.est_shipping_days) : "",

      oem_number: String(existing.oem_number || ""),
      part_number: String(existing.part_number || ""),
      part_condition:
        existing.part_condition === "used" || existing.part_condition === "refurbished"
          ? existing.part_condition
          : "new",
      part_type: String(existing.part_type || ""),
      warranty_text: String(existing.warranty_text || ""),
      fitments,

      has_warranty: Boolean(existing.has_warranty ?? false),
      warranty_id: existing.warranty_id ? String(existing.warranty_id) : "",
      warranty_note_id: existing.warranty_note_id ? Number(existing.warranty_note_id) : null,
      warranty_note_text: String(existing.warranty_note_text || ""),

      frequently_bought_selection_type:
        existing.frequently_bought_selection_type === "category" ? "category" : "product",
      fq_bought_products: (existing.fq_bought_products as FqBoughtProduct[]) || [],
      fq_bought_product_category_id: existing.fq_bought_product_category_id
        ? String(existing.fq_bought_product_category_id)
        : "",
    });
  }, [mode, existing, meta?.taxes]);

  const errorMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const err of validationErrors) {
      map[err.field] = err.message;
    }
    return map;
  }, [validationErrors]);

  const tabsWithErrors = useMemo(() => new Set(validationErrors.map((e) => e.tab)), [validationErrors]);

  // Required-fields progress calculation
  const requiredProgress = useMemo(() => {
    const checks = [
      Boolean(form.name.trim()),
      Boolean(form.unit.trim()),
      Number(form.min_qty) >= 1,
      form.category_ids.length > 0 && Boolean(form.category_id),
      Number(form.unit_price) > 0,
    ];
    const done = checks.filter(Boolean).length;
    return { done, total: checks.length, pct: Math.round((done / checks.length) * 100) };
  }, [form.name, form.unit, form.min_qty, form.category_ids.length, form.category_id, form.unit_price]);

  // Live selling price preview
  const priceSummary = useMemo(() => {
    const base = Math.max(0, Number(form.unit_price || 0));
    const disc = Math.max(0, Number(form.discount || 0));
    const discountAmount = form.discount_type === "percent" ? (base * Math.min(disc, 100)) / 100 : disc;
    const finalPrice = Math.max(0, base - discountAmount);
    const totalStock =
      form.variants.length > 0
        ? form.variants.reduce((acc, v) => acc + Math.max(0, Number(v.qty || 0)), 0)
        : Math.max(0, Number(form.current_stock || 0));
    return { base, discountAmount, finalPrice, totalStock };
  }, [form.unit_price, form.discount, form.discount_type, form.variants, form.current_stock]);

  // Tab badges (counts or completion)
  const tabBadges = useMemo(() => {
    const mediaCount = form.photos_files.length + form.thumbnail_files.length + form.short_video_files.length;
    const fitmentCount = form.fitments.filter((f) => f.vehicle_make_id && f.vehicle_model_id).length;
    const fqCount =
      form.frequently_bought_selection_type === "product"
        ? form.fq_bought_products.length
        : form.fq_bought_product_category_id
          ? 1
          : 0;
    const generalDone = Boolean(
      form.name.trim() && form.unit.trim() && form.category_id && form.category_ids.length > 0
    );
    const priceDone = Number(form.unit_price) > 0;

    return {
      general: generalDone ? "done" : null,
      files_and_media: mediaCount > 0 ? String(mediaCount) : null,
      price_and_stocks: form.variants.length > 0 ? `${form.variants.length}v` : priceDone ? "done" : null,
      seo: form.meta_title || form.meta_description ? "done" : null,
      shipping: null,
      spare_parts: fitmentCount > 0 ? String(fitmentCount) : form.oem_number ? "done" : null,
      warranty: form.has_warranty && form.warranty_id ? "done" : null,
      frequently_bought: fqCount > 0 ? String(fqCount) : null,
    } as Record<EditorTabId, string | null>;
  }, [form]);

  const activeTabIndex = TABS.findIndex((t) => t.id === activeTab);
  const prevTab = activeTabIndex > 0 ? TABS[activeTabIndex - 1] : null;
  const nextTab = activeTabIndex < TABS.length - 1 ? TABS[activeTabIndex + 1] : null;

  const clearTempdata = async () => {
    const ok = await confirmAction({
      title: tr("Clear unsaved product draft?"),
      text: tr("All form entries will be reset to their default values."),
      confirmButtonText: tr("Clear Draft"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      localStorage.removeItem(TEMPDATA_KEY);
    } catch {
      // ignore
    }
    const fresh = createInitialFormState();
    setForm(fresh);
    setValidationErrors([]);
    setLastSavedAt(null);
    await notifySuccess(tr("Temporary draft data cleared."));
  };

  const validate = (): Array<{ tab: EditorTabId; field: string; message: string }> => {
    const errs: Array<{ tab: EditorTabId; field: string; message: string }> = [];
    if (!form.name.trim()) {
      errs.push({ tab: "general", field: "name", message: tr("Product name is required.") });
    }
    if (!form.unit.trim()) {
      errs.push({ tab: "general", field: "unit", message: tr("Product unit is required (e.g. Pc, KG, Set).") });
    }
    if (!form.min_qty || Number(form.min_qty) < 1) {
      errs.push({ tab: "general", field: "min_qty", message: tr("Minimum purchase quantity must be at least 1.") });
    }
    if (form.category_ids.length === 0 || !form.category_id) {
      errs.push({
        tab: "general",
        field: "category",
        message: tr("Please select at least one category and mark a Main Category."),
      });
    }
    if (!form.unit_price || Number(form.unit_price) <= 0) {
      errs.push({ tab: "price_and_stocks", field: "unit_price", message: tr("Unit price must be greater than 0.") });
    }
    const discountNum = Number(form.discount || 0);
    const priceNum = Number(form.unit_price || 0);
    if (form.discount_type === "amount" && priceNum > 0 && discountNum >= priceNum) {
      errs.push({ tab: "price_and_stocks", field: "discount", message: tr("Flat discount must be less than unit price.") });
    }
    if (form.discount_type === "percent" && discountNum >= 100) {
      errs.push({ tab: "price_and_stocks", field: "discount", message: tr("Percent discount must be less than 100%.") });
    }
    if (form.has_warranty && !form.warranty_id) {
      errs.push({ tab: "warranty", field: "warranty_id", message: tr("Please select a warranty option.") });
    }
    if (form.frequently_bought_selection_type === "category" && !form.fq_bought_product_category_id) {
      errs.push({
        tab: "frequently_bought",
        field: "fq_bought_product_category_id",
        message: tr("Please select a Frequently Bought category."),
      });
    }
    return errs;
  };

  const handleSave = async (publish: boolean) => {
    const errs = validate();
    if (errs.length > 0) {
      setValidationErrors(errs);
      setActiveTab(errs[0].tab);
      await notifyError(tr("Please fix the highlighted validation errors."));
      return;
    }
    const ok = await confirmAction({
      title:
        mode === "edit"
          ? publish
            ? tr("Save and publish product updates?")
            : tr("Save updates as draft?")
          : publish
            ? tr("Create and publish this product?")
            : tr("Save new product as draft?"),
      text: form.name.trim(),
      confirmButtonText: publish ? tr("Save & Publish") : tr("Save Draft"),
      icon: "question",
    });
    if (!ok) return;
    setValidationErrors([]);
    setSavingAction(publish ? "publish" : "unpublish");

    try {
      const choiceOptionsPayload = form.choice_attributes.map((attrId) => ({
        attribute_id: String(attrId),
        values: form.choice_options[attrId] || [],
      }));

      const validFitments = form.fitments
        .filter((f) => f.vehicle_make_id && f.vehicle_model_id)
        .map((f) => ({
          vehicle_make_id: Number(f.vehicle_make_id),
          vehicle_model_id: Number(f.vehicle_model_id),
          vehicle_year_id: f.vehicle_year_id ? Number(f.vehicle_year_id) : null,
          vehicle_engine_id: f.vehicle_engine_id ? Number(f.vehicle_engine_id) : null,
        }));

      const payload = {
        name: form.name.trim(),
        category_id: form.category_id,
        category_ids: form.category_ids,
        brand_id: form.brand_id ? Number(form.brand_id) : null,
        unit: form.unit.trim() || "Pc",
        weight: Number(form.weight || 0),
        min_qty: Number(form.min_qty || 1),
        tags: form.tags,
        barcode: form.barcode.trim() || null,
        description: form.description,
        refundable: form.refundable,
        refund_note_id: form.refundable ? form.refund_note_id : null,
        published: publish,
        featured: form.featured,
        todays_deal: form.todays_deal,

        flash_deal_id: form.flash_deal_id ? Number(form.flash_deal_id) : null,
        flash_discount: Number(form.flash_discount || 0),
        flash_discount_type: form.flash_discount_type || null,

        tax_exempt: form.tax_exempt,
        taxes: form.tax_exempt
          ? []
          : form.taxes
              .filter((t) => Number(t.tax || 0) > 0)
              .map((t) => ({
                tax_id: t.tax_id,
                tax: Number(t.tax || 0),
                tax_type: t.tax_type,
              })),

        photos: form.photos_files.map((f) => f.id).join(","),
        thumbnail_img: form.thumbnail_files.map((f) => f.id).join(","),
        short_video: form.short_video_files.map((f) => f.id).join(","),
        short_video_thumbnail: form.short_video_thumbnail_files.map((f) => f.id).join(","),
        video_link: form.video_link.map((v) => v.trim()).filter(Boolean),
        pdf: form.pdf_files[0] ? String(form.pdf_files[0].id) : "",

        colors_active: form.colors_active,
        colors: form.colors_active ? form.colors : [],
        choice_attributes: form.choice_attributes,
        choice_options: choiceOptionsPayload,
        unit_price: Number(form.unit_price),
        purchase_price: form.purchase_price !== "" ? Number(form.purchase_price) : null,
        discount_start_date: form.discount_start_date || null,
        discount_end_date: form.discount_end_date || null,
        discount: Number(form.discount || 0),
        discount_type: form.discount_type,
        earn_point: Number(form.earn_point || 0),
        current_stock: Number(form.current_stock || 0),
        stock_tracking: form.stock_tracking,
        sku: form.sku.trim() || null,
        wholesale_product: form.wholesale_product,
        wholesale_prices: form.wholesale_product
          ? form.wholesale_prices
              .filter((w) => Number(w.min_qty) > 0 && w.price !== "")
              .map((w) => ({
                min_qty: Number(w.min_qty),
                max_qty: w.max_qty.trim() !== "" && Number(w.max_qty) > 0 ? Number(w.max_qty) : null,
                price: Number(w.price),
              }))
          : [],
        external_link: form.external_link.trim() || null,
        external_link_btn: form.external_link_btn.trim() || null,
        variants: form.variants.map((v) => ({
          id: v.id,
          variant: v.variant,
          price: Number(v.price || 0),
          sku: v.sku.trim() || null,
          qty: Number(v.qty || 0),
          image: v.image || null,
        })),
        low_stock_quantity: Number(form.low_stock_quantity || 1),
        stock_visibility_state: form.stock_visibility_state,

        meta_title: form.meta_title.trim() || null,
        meta_description: form.meta_description.trim() || null,
        meta_img: form.meta_img_files[0] ? String(form.meta_img_files[0].id) : "",

        cash_on_delivery: form.cash_on_delivery,
        shipping_type: form.shipping_type,
        shipping_cost: form.shipping_type === "flat_rate" ? Number(form.shipping_cost || 0) : 0,
        is_quantity_multiplied: form.is_quantity_multiplied,
        est_shipping_days: form.est_shipping_days ? Number(form.est_shipping_days) : null,

        oem_number: form.oem_number.trim() || null,
        part_number: form.part_number.trim() || null,
        part_condition: form.part_condition,
        part_type: form.part_type || "oem",
        warranty_text: form.warranty_text.trim() || null,
        fitments: validFitments,

        has_warranty: form.has_warranty,
        warranty_id: form.has_warranty && form.warranty_id ? Number(form.warranty_id) : null,
        warranty_note_id: form.has_warranty ? form.warranty_note_id : null,

        frequently_bought_selection_type: form.frequently_bought_selection_type,
        fq_bought_product_ids:
          form.frequently_bought_selection_type === "product"
            ? form.fq_bought_products.map((p) => p.id)
            : [],
        fq_bought_product_category_id:
          form.frequently_bought_selection_type === "category" && form.fq_bought_product_category_id
            ? Number(form.fq_bought_product_category_id)
            : null,
      };

      const res =
        mode === "edit"
          ? await apiClient.put(`${basePath}/${productId}`, payload)
          : await apiClient.post(basePath, payload);

      if (mode === "create") {
        try {
          localStorage.removeItem(TEMPDATA_KEY);
        } catch {
          // ignore
        }
      }

      await notifySuccess(res.data.message || tr("Product saved successfully."));
      router.push(basePath);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingAction(null);
    }
  };

  if (loadingMeta || (mode === "edit" && loadingProduct)) {
    return <FormSkeleton fields={10} />;
  }

  const settings = meta?.settings;
  const hasVariants = form.variants.length > 0;
  const seoTitlePreview = form.meta_title.trim() || form.name.trim() || "Product Meta Title Preview";
  const seoDescPreview =
    form.meta_description.trim() ||
    form.description.replace(/<[^>]*>/g, "").trim() ||
    "Add a clear SEO description so customers and search engines can easily find this spare part.";
  const seoSlugPreview = (form.name || "product-name")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return (
    <div className="space-y-5">
      {/* Sticky Top Action Bar */}
      <div className="sticky top-16 z-20 -mx-4 border-b border-[var(--sg-border)] bg-white/95 px-4 py-3 backdrop-blur-xs sm:-mx-6 sm:px-6 lg:-mx-7 lg:px-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={basePath}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sg-border)] bg-white text-slate-600 transition hover:border-slate-400 hover:text-slate-900"
              title={tr("Back to Products")}
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-extrabold text-slate-900">
                  {mode === "edit" ? tr("Edit Product #{productId}", { productId: productId }) : tr("Add New Product")}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    requiredProgress.done === requiredProgress.total
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {requiredProgress.done === requiredProgress.total && <CheckCircle2 className="h-3 w-3" />}
                  {tr("Required:")}{" "}{requiredProgress.done}/{requiredProgress.total}
                </span>
                {mode === "create" && lastSavedAt && (
                  <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">
                    {tr("Draft saved")}{" "}{lastSavedAt}
                  </span>
                )}
              </div>
              {form.name && (
                <p className="truncate text-xs text-slate-500">{form.name}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === "create" && (
              <button
                type="button"
                onClick={clearTempdata}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-50 px-3 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 cursor-pointer"
                title={tr("Clear saved draft and reset form")}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {tr("Clear Tempdata")}</button>
            )}
            <button
              type="button"
              disabled={savingAction !== null}
              onClick={() => handleSave(false)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {savingAction === "unpublish" ? tr("Saving...") : tr("Save & Unpublish")}
            </button>
            <button
              type="button"
              disabled={savingAction !== null}
              onClick={() => handleSave(true)}
              className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {savingAction === "publish" ? tr("Saving...") : tr("Save & Publish")}
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Left Vertical Navigation */}
        <aside className="admin-editor-steps w-full shrink-0 rounded-2xl border border-[var(--sg-border)] bg-white p-3 shadow-2xs lg:sticky lg:top-36 lg:w-64">
          <div className="mb-3 hidden px-1 lg:block">
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>{tr("Completion")}</span>
              <span>{requiredProgress.pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${requiredProgress.pct}%` }}
              />
            </div>
          </div>

          <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:pb-0" role="tablist">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const hasErr = tabsWithErrors.has(tab.id);
              const badge = tabBadges[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`group flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
                    isActive
                      ? "bg-sky-50 text-sky-700 ring-1 ring-sky-200"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                        isActive
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{tab.label}</div>
                      <div className="hidden truncate text-[10px] font-medium text-slate-400 lg:block">
                        {tab.description}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {hasErr ? (
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500" title={tr("Validation error")} />
                    ) : badge === "done" ? (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    ) : badge ? (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {badge}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Form Content */}
        <div className="min-w-0 flex-1 space-y-5">
          {/* Validation Alert */}
          {validationErrors.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              <div className="mb-1.5 flex items-center gap-1.5 font-bold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {tr("Please fix the following")}{" "}{validationErrors.length} error{validationErrors.length === 1 ? "" : "s"}:
              </div>
              <ul className="list-disc space-y-1 pl-5">
                {validationErrors.map((e, i) => (
                  <li key={`${e.field}-${i}`}>
                    <button
                      type="button"
                      onClick={() => setActiveTab(e.tab)}
                      className="font-semibold underline hover:text-red-900 cursor-pointer"
                    >
                      {e.message}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* TAB 1: GENERAL */}
          {activeTab === "general" && (
            <div className="space-y-5">
              <SectionCard
                title={tr("Product Information")}
                subtitle={tr("Core details customers see on product cards and search results.")}
              >
                <div className="grid gap-6 xl:grid-cols-12">
                  {/* Left Fields */}
                  <div className="space-y-4 xl:col-span-7">
                    {/* Product Name */}
                    <div className="grid gap-1.5 sm:grid-cols-12 sm:items-center">
                      <label className="text-xs font-semibold text-slate-700 sm:col-span-4">
                        {tr("Product Name")}{" "}<span className="text-red-500">*</span>
                      </label>
                      <div className="sm:col-span-8">
                        <Input
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                          placeholder={tr("e.g. Toyota Genuine Front Brake Pads Set")}
                          className={errorMap.name ? "border-red-500" : ""}
                        />
                        {errorMap.name && <p className="mt-1 text-[11px] text-red-600">{errorMap.name}</p>}
                      </div>
                    </div>

                    {/* Brand */}
                    <div className="grid gap-1.5 sm:grid-cols-12 sm:items-start">
                      <label className="text-xs font-semibold text-slate-700 sm:col-span-4 sm:pt-3">{tr("Brand")}</label>
                      <div className="sm:col-span-8">
                        <Select
                          value={form.brand_id}
                          onChange={(e) => setForm({ ...form, brand_id: e.target.value })}
                        >
                          <option value="">{tr("Select Brand")}</option>
                          {(meta?.brands || []).map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </Select>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {tr("Optional — lets buyers filter and browse by brand.")}</p>
                      </div>
                    </div>

                    {/* Unit + Quick Presets */}
                    <div className="grid gap-1.5 sm:grid-cols-12 sm:items-start">
                      <label className="text-xs font-semibold text-slate-700 sm:col-span-4 sm:pt-3">
                        {tr("Unit")}{" "}<span className="text-red-500">*</span>
                      </label>
                      <div className="sm:col-span-8">
                        <Input
                          value={form.unit}
                          onChange={(e) => setForm({ ...form, unit: e.target.value })}
                          placeholder={tr("Unit (e.g. Pc, Set, KG)")}
                          className={errorMap.unit ? "border-red-500" : ""}
                        />
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {UNIT_PRESETS.map((u) => (
                            <button
                              key={u}
                              type="button"
                              onClick={() => setForm({ ...form, unit: u })}
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                                form.unit.toLowerCase() === u.toLowerCase()
                                  ? "border-slate-900 bg-slate-900 text-white"
                                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400"
                              }`}
                            >
                              {u}
                            </button>
                          ))}
                        </div>
                        {errorMap.unit && <p className="mt-1 text-[11px] text-red-600">{errorMap.unit}</p>}
                      </div>
                    </div>

                    {/* Weight & Min Qty side-by-side */}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          {tr("Weight")}{" "}<span className="font-normal text-slate-400">{tr("(In Kg)")}</span>
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.weight}
                          onChange={(e) => setForm({ ...form, weight: e.target.value })}
                          placeholder="0.00"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          {tr("Minimum Purchase Qty")}{" "}<span className="text-red-500">*</span>
                        </label>
                        <Input
                          type="number"
                          min={1}
                          value={form.min_qty}
                          onChange={(e) => setForm({ ...form, min_qty: e.target.value })}
                          placeholder="1"
                          className={errorMap.min_qty ? "border-red-500" : ""}
                        />
                        {errorMap.min_qty && <p className="mt-1 text-[11px] text-red-600">{errorMap.min_qty}</p>}
                      </div>
                    </div>

                    {/* Tags */}
                    <div className="grid gap-1.5 sm:grid-cols-12 sm:items-start">
                      <label className="text-xs font-semibold text-slate-700 sm:col-span-4 sm:pt-3">{tr("Tags")}</label>
                      <div className="sm:col-span-8">
                        <TagInput
                          tags={form.tags}
                          onChange={(tags) => setForm({ ...form, tags })}
                          placeholder={tr("Type and hit enter to add a tag")}
                        />
                        <p className="mt-1 text-[11px] text-slate-400">
                          {tr("Search keywords customers use to find this product.")}</p>
                      </div>
                    </div>

                    {/* Barcode */}
                    {settings?.pos_system_active && (
                      <div className="grid gap-1.5 sm:grid-cols-12 sm:items-center">
                        <label className="text-xs font-semibold text-slate-700 sm:col-span-4">{tr("Barcode")}</label>
                        <div className="sm:col-span-8">
                          <Input
                            value={form.barcode}
                            onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                            placeholder={tr("Barcode")}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Category Tree */}
                  <div className="xl:col-span-5">
                    <CategoryTreePicker
                      categories={meta?.categories || []}
                      selectedIds={form.category_ids}
                      mainCategoryId={form.category_id}
                      error={errorMap.category}
                      onChange={(selectedIds, mainId) =>
                        setForm({ ...form, category_ids: selectedIds, category_id: mainId })
                      }
                    />
                  </div>
                </div>

                {/* Description */}
                <div className="mt-6">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{tr("Description")}</label>
                  <Textarea
                    rows={5}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder={tr("Write detailed product description, specifications, and highlights...")}
                  />
                </div>
              </SectionCard>

              {/* Refund */}
              {settings?.refund_request_active && (
                <SectionCard title={tr("Refund")}>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-bold text-slate-800">{tr("Refundable?")}</div>
                        <p className="text-[11px] text-slate-400">{tr("Allow customers to request a refund for this item.")}</p>
                      </div>
                      <ToggleSwitch
                        checked={form.refundable}
                        onChange={(checked) => setForm({ ...form, refundable: checked })}
                      />
                    </div>
                    {form.refundable && (
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <div className="text-xs font-bold text-slate-700">{tr("Refund Note (Preset)")}</div>
                        {form.refund_note_text && (
                          <div className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                            <span>{form.refund_note_text}</span>
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, refund_note_id: null, refund_note_text: "" })}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setNoteModalType("refund")}
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> {tr("Select Refund Note")}</button>
                      </div>
                    )}
                  </div>
                </SectionCard>
              )}

              {/* Status & Flash Deal (Admin) */}
              {scope === "admin" && (
                <div className="grid gap-5 xl:grid-cols-2">
                  <SectionCard title={tr("Status")} subtitle={tr("Highlight this product in storefront sections.")}>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                        <div>
                          <div className="text-xs font-bold text-slate-800">{tr("Featured Product")}</div>
                          <p className="text-[11px] text-slate-500">
                            {tr("Show in featured carousels and priority placements.")}</p>
                        </div>
                        <ToggleSwitch
                          checked={form.featured}
                          onChange={(checked) => setForm({ ...form, featured: checked })}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                        <div>
                          <div className="text-xs font-bold text-slate-800">{tr("Todays Deal")}</div>
                          <p className="text-[11px] text-slate-500">
                            {tr("Display in the Today's Deal promotional showcase.")}</p>
                        </div>
                        <ToggleSwitch
                          checked={form.todays_deal}
                          onChange={(checked) => setForm({ ...form, todays_deal: checked })}
                        />
                      </div>
                    </div>
                  </SectionCard>

                  <SectionCard
                    title={tr("Flash Deal")}
                    subtitle={tr("Optionally attach this product to an active flash sale.")}
                  >
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">{tr("Add To Flash")}</label>
                        <Select
                          value={form.flash_deal_id}
                          onChange={(e) => setForm({ ...form, flash_deal_id: e.target.value })}
                        >
                          <option value="">{tr("Choose Flash Title")}</option>
                          {(meta?.flash_deals || []).map((fd) => (
                            <option key={fd.id} value={fd.id}>
                              {fd.title}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">{tr("Discount")}</label>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={form.flash_discount}
                            onChange={(e) => setForm({ ...form, flash_discount: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">{tr("Discount Type")}</label>
                          <Select
                            value={form.flash_discount_type}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                flash_discount_type: e.target.value as "" | "amount" | "percent",
                              })
                            }
                          >
                            <option value="">{tr("Choose Type")}</option>
                            <option value="amount">{tr("Flat")}</option>
                            <option value="percent">{tr("Percent")}</option>
                          </Select>
                        </div>
                      </div>
                    </div>
                  </SectionCard>
                </div>
              )}

              {/* Vat & TAX */}
              {(meta?.taxes?.length || 0) > 0 && (
                <SectionCard title={tr("Vat & TAX")} subtitle={tr("Default uses the store default VAT. Specific applies only the tax rows you set below. Tax exempt never adds tax.")}>
                  <div className="mb-4">
                    <label className="mb-2 block text-xs font-bold text-slate-700">{tr("Product tax mode")}</label>
                    <Select
                      value={form.tax_exempt ? "exempt" : form.taxes.some((t) => Number(t.tax || 0) > 0) ? "specific" : "default"}
                      onChange={(e) => {
                        const mode = e.target.value;
                        if (mode === "exempt") {
                          setForm({ ...form, tax_exempt: true });
                        } else if (mode === "specific") {
                          const rows = (meta?.taxes || []).map((tm) => {
                            const existingRow = form.taxes.find((t) => t.tax_id === tm.id);
                            return existingRow && Number(existingRow.tax || 0) > 0
                              ? existingRow
                              : {
                                  tax_id: tm.id,
                                  tax: String(tm.tax ?? 0),
                                  tax_type: (tm.tax_type === "flat" ? "amount" : "percent") as "amount" | "percent",
                                };
                          });
                          setForm({ ...form, tax_exempt: false, taxes: rows });
                        } else {
                          setForm({ ...form, tax_exempt: false, taxes: [] });
                        }
                      }}
                    >
                      <option value="default">{tr("Default (store VAT rate)")}</option>
                      <option value="specific">{tr("Specific tax")}</option>
                      <option value="exempt">{tr("Tax exempt")}</option>
                    </Select>
                  </div>
                  {!form.tax_exempt && form.taxes.some((t) => Number(t.tax || 0) > 0) && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(meta?.taxes || []).map((taxMeta) => {
                      const row = form.taxes.find((t) => t.tax_id === taxMeta.id) || {
                        tax_id: taxMeta.id,
                        tax: "0",
                        tax_type: "amount" as const,
                      };
                      const updateTax = (patch: Partial<TaxInputRow>) => {
                        const exists = form.taxes.some((t) => t.tax_id === taxMeta.id);
                        const next = exists
                          ? form.taxes.map((t) => (t.tax_id === taxMeta.id ? { ...t, ...patch } : t))
                          : [...form.taxes, { ...row, ...patch }];
                        setForm({ ...form, taxes: next });
                      };

                      return (
                        <div
                          key={taxMeta.id}
                          className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5"
                        >
                          <label className="block text-xs font-bold text-slate-800">{taxMeta.name}</label>
                          <div className="grid grid-cols-2 gap-2">
                            <Input
                              type="number"
                              min={0}
                              step="0.01"
                              value={row.tax}
                              onChange={(e) => updateTax({ tax: e.target.value })}
                              placeholder="0"
                            />
                            <Select
                              value={row.tax_type}
                              onChange={(e) =>
                                updateTax({ tax_type: e.target.value as "amount" | "percent" })
                              }
                            >
                              <option value="amount">{tr("Flat")}</option>
                              <option value="percent">{tr("Percent (%)")}</option>
                            </Select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}
                </SectionCard>
              )}
            </div>
          )}

          {/* TAB 2: FILES & MEDIA */}
          {activeTab === "files_and_media" && (
            <SectionCard
              title={tr("Product Files & Media")}
              subtitle={tr("Upload new files or pick directly from the media library.")}
            >
              <div className="space-y-6">
                <div className="grid gap-2 md:grid-cols-12 md:items-start">
                  <label className="text-xs font-semibold text-slate-700 md:col-span-3 md:pt-2.5">
                    {tr("Gallery Images")}</label>
                  <div className="md:col-span-9">
                    <MediaUploaderField
                      acceptType="image"
                      multiple
                      files={form.photos_files}
                      onChange={(photos_files) => setForm({ ...form, photos_files })}
                      helperText={tr("Visible in the product detail gallery. Recommended minimum: 900 × 900 px.")}
                    />
                  </div>
                </div>

                <div className="grid gap-2 md:grid-cols-12 md:items-start">
                  <label className="text-xs font-semibold text-slate-700 md:col-span-3 md:pt-2.5">
                    {tr("Thumbnail Image")}</label>
                  <div className="md:col-span-9">
                    <MediaUploaderField
                      acceptType="image"
                      multiple={false}
                      files={form.thumbnail_files}
                      onChange={(thumbnail_files) => setForm({ ...form, thumbnail_files })}
                      helperText={tr("Used on product cards. Falls back to the first gallery image if empty.")}
                    />
                  </div>
                </div>

                <div className="grid gap-2 md:grid-cols-12 md:items-start">
                  <label className="text-xs font-semibold text-slate-700 md:col-span-3 md:pt-2.5">{tr("Videos")}</label>
                  <div className="md:col-span-9">
                    <MediaUploaderField
                      acceptType="video"
                      multiple
                      files={form.short_video_files}
                      onChange={(short_video_files) => setForm({ ...form, short_video_files })}
                      helperText={tr("Short MP4/WebM clips under 30 seconds load fastest.")}
                    />
                  </div>
                </div>

                <div className="grid gap-2 md:grid-cols-12 md:items-start">
                  <label className="text-xs font-semibold text-slate-700 md:col-span-3 md:pt-2.5">
                    {tr("Video Thumbnails")}</label>
                  <div className="md:col-span-9">
                    <MediaUploaderField
                      acceptType="image"
                      multiple
                      files={form.short_video_thumbnail_files}
                      onChange={(short_video_thumbnail_files) =>
                        setForm({ ...form, short_video_thumbnail_files })
                      }
                      helperText={tr("Add thumbnails in the same order as your videos.")}
                    />
                  </div>
                </div>

                <div className="grid gap-2 md:grid-cols-12 md:items-start">
                  <label className="text-xs font-semibold text-slate-700 md:col-span-3 md:pt-2.5">
                    {tr("Youtube Video / Shorts Link")}</label>
                  <div className="space-y-2.5 md:col-span-9">
                    {form.video_link.map((link, idx) => (
                      <div key={idx} className="flex gap-2">
                        <Input
                          value={link}
                          onChange={(e) => {
                            const next = [...form.video_link];
                            next[idx] = e.target.value;
                            setForm({ ...form, video_link: next });
                          }}
                          placeholder="https://www.youtube.com/watch?v=..."
                        />
                        {form.video_link.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                video_link: form.video_link.filter((_, i) => i !== idx),
                              })
                            }
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-400">
                        {tr("Paste standard YouTube or Shorts URLs (no iframe embed code).")}</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setForm({ ...form, video_link: [...form.video_link, ""] })}
                      >
                        <Plus className="h-3.5 w-3.5" /> {tr("Add Another")}</Button>
                    </div>
                  </div>
                </div>

                <div className="grid gap-2 md:grid-cols-12 md:items-start">
                  <label className="text-xs font-semibold text-slate-700 md:col-span-3 md:pt-2.5">
                    {tr("PDF Specification")}</label>
                  <div className="md:col-span-9">
                    <MediaUploaderField
                      acceptType="document"
                      multiple={false}
                      files={form.pdf_files}
                      onChange={(pdf_files) => setForm({ ...form, pdf_files })}
                      helperText={tr("Attach a technical datasheet or installation guide (PDF).")}
                    />
                  </div>
                </div>
              </div>
            </SectionCard>
          )}

          {/* TAB 3: PRICE & STOCK */}
          {activeTab === "price_and_stocks" && (
            <div className="space-y-5">
              {/* Live Price & Inventory Summary Banner */}
              <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white sm:grid-cols-4">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">{tr("Unit Price")}</div>
                  <div className="mt-0.5 text-lg font-extrabold tabular-nums">
                    BDT {priceSummary.base.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">{tr("Discount")}</div>
                  <div className="mt-0.5 text-lg font-extrabold text-amber-300 tabular-nums">
                    {tr("- BDT")}{" "}{priceSummary.discountAmount.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">{tr("Final Price")}</div>
                  <div className="mt-0.5 text-lg font-extrabold text-emerald-400 tabular-nums">
                    BDT {priceSummary.finalPrice.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">{tr("Total Stock")}</div>
                  <div className="mt-0.5 text-lg font-extrabold tabular-nums">
                    {priceSummary.totalStock} {form.unit || tr("Pc")}
                  </div>
                </div>
              </div>

              <SectionCard
                title={tr("Product Price & Stock")}
                subtitle={tr("Set base pricing, promotional discounts, and optional color/attribute variants.")}
              >
                <div className="space-y-5">
                  <VariantMatrix
                    productName={form.name}
                    unitPrice={form.unit_price}
                    colorsCatalog={meta?.colors || []}
                    attributesCatalog={meta?.attributes || []}
                    colorsActive={form.colors_active}
                    selectedColors={form.colors}
                    selectedAttributes={form.choice_attributes}
                    choiceOptions={form.choice_options}
                    variants={form.variants}
                    onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
                  />

                  <div className="border-t border-dashed border-slate-200 pt-5 space-y-4">
                    {/* Unit Price */}
                    <div className="grid gap-2 md:grid-cols-12 md:items-center">
                      <label className="text-xs font-semibold text-slate-700 md:col-span-3">
                        {tr("Unit Price (BDT)")}{" "}<span className="text-red-500">*</span>
                      </label>
                      <div className="md:col-span-6">
                        <Input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.unit_price}
                          onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                          placeholder="0.00"
                          className={errorMap.unit_price ? "border-red-500" : ""}
                        />
                        {errorMap.unit_price && (
                          <p className="mt-1 text-[11px] text-red-600">{errorMap.unit_price}</p>
                        )}
                      </div>
                    </div>

                    {/* Discount */}
                    <div className="grid gap-2 md:grid-cols-12 md:items-center">
                      <label className="text-xs font-semibold text-slate-700 md:col-span-3">
                        {tr("Discount")}{" "}<span className="text-red-500">*</span>
                      </label>
                      <div className="md:col-span-6">
                        <Input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.discount}
                          onChange={(e) => setForm({ ...form, discount: e.target.value })}
                          placeholder="0"
                          className={errorMap.discount ? "border-red-500" : ""}
                        />
                        {errorMap.discount && (
                          <p className="mt-1 text-[11px] text-red-600">{errorMap.discount}</p>
                        )}
                      </div>
                      <div className="md:col-span-3">
                        <Select
                          value={form.discount_type}
                          onChange={(e) =>
                            setForm({ ...form, discount_type: e.target.value as "amount" | "percent" })
                          }
                        >
                          <option value="amount">{tr("Flat (BDT)")}</option>
                          <option value="percent">{tr("Percent (%)")}</option>
                        </Select>
                      </div>
                    </div>

                    {/* Discount Date Range */}
                    <div className="grid gap-2 md:grid-cols-12 md:items-center">
                      <label className="text-xs font-semibold text-slate-700 md:col-span-3">
                        {tr("Discount Date Range")}</label>
                      <div className="grid gap-2 sm:grid-cols-2 md:col-span-9">
                        <Input
                          type="datetime-local"
                          value={form.discount_start_date}
                          onChange={(e) => setForm({ ...form, discount_start_date: e.target.value })}
                        />
                        <Input
                          type="datetime-local"
                          value={form.discount_end_date}
                          onChange={(e) => setForm({ ...form, discount_end_date: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Club Point */}
                    {settings?.club_point_active && (
                      <div className="grid gap-2 md:grid-cols-12 md:items-center">
                        <label className="text-xs font-semibold text-slate-700 md:col-span-3">{tr("Set Point")}</label>
                        <div className="md:col-span-6">
                          <Input
                            type="number"
                            min={0}
                            value={form.earn_point}
                            onChange={(e) => setForm({ ...form, earn_point: e.target.value })}
                          />
                        </div>
                      </div>
                    )}

                    {/* Quantity & SKU */}
                    {!hasVariants && (
                      <>
                        <div className="grid gap-2 md:grid-cols-12 md:items-center">
                          <label className="text-xs font-semibold text-slate-700 md:col-span-3">
                            {tr("Quantity")}{" "}<span className="text-red-500">*</span>
                          </label>
                          <div className="md:col-span-6">
                            <Input
                              type="number"
                              min={0}
                              value={form.current_stock}
                              onChange={(e) => setForm({ ...form, current_stock: e.target.value })}
                              placeholder={tr("Quantity")}
                            />
                          </div>
                        </div>

                        <div className="grid gap-2 md:grid-cols-12 md:items-center">
                          <label className="text-xs font-semibold text-slate-700 md:col-span-3">SKU</label>
                          <div className="md:col-span-6">
                            <Input
                              value={form.sku}
                              onChange={(e) => setForm({ ...form, sku: e.target.value })}
                              placeholder={tr("e.g. SG-BRK-001")}
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {/* Purchase Price & Stock Tracking */}
                    <div className="grid gap-2 md:grid-cols-12 md:items-center">
                      <label className="text-xs font-semibold text-slate-700 md:col-span-3">
                        {tr("Purchase Price (Cost)")}
                      </label>
                      <div className="md:col-span-4">
                        <Input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.purchase_price}
                          onChange={(e) => setForm({ ...form, purchase_price: e.target.value })}
                          placeholder="0.00"
                        />
                      </div>
                      <div className="flex items-center gap-2 md:col-span-5">
                        <input
                          id="stock-tracking-toggle"
                          type="checkbox"
                          checked={form.stock_tracking}
                          onChange={(e) => setForm({ ...form, stock_tracking: e.target.checked })}
                          className="h-4 w-4 rounded border-slate-300 text-[var(--sg-red)]"
                        />
                        <label htmlFor="stock-tracking-toggle" className="text-xs font-semibold text-slate-700 cursor-pointer">
                          {tr("Track stock levels for this product")}
                        </label>
                      </div>
                    </div>

                    {/* Wholesale Tier Pricing */}
                    <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.wholesale_product}
                              onChange={(e) => {
                                const enabled = e.target.checked;
                                setForm((prev) => ({
                                  ...prev,
                                  wholesale_product: enabled,
                                  wholesale_prices:
                                    enabled && prev.wholesale_prices.length === 0
                                      ? [{ min_qty: "10", max_qty: "", price: prev.unit_price || "" }]
                                      : prev.wholesale_prices,
                                }));
                              }}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            {tr("Enable Wholesale Tier Pricing")}
                          </label>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {tr("Leave Max Qty blank for an open-ended top tier (e.g. 50+).")}
                          </p>
                        </div>
                        {form.wholesale_product && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                wholesale_prices: [
                                  ...prev.wholesale_prices,
                                  { min_qty: "", max_qty: "", price: "" },
                                ],
                              }))
                            }
                            className="h-8 text-xs"
                          >
                            + {tr("Add Tier")}
                          </Button>
                        )}
                      </div>

                      {form.wholesale_product && (
                        <div className="space-y-2">
                          {form.wholesale_prices.map((tier, idx) => (
                            <div key={idx} className="grid grid-cols-12 items-center gap-2">
                              <div className="col-span-3">
                                <Input
                                  type="number"
                                  min={1}
                                  value={tier.min_qty}
                                  onChange={(e) =>
                                    setForm((prev) => ({
                                      ...prev,
                                      wholesale_prices: prev.wholesale_prices.map((t, i) =>
                                        i === idx ? { ...t, min_qty: e.target.value } : t
                                      ),
                                    }))
                                  }
                                  placeholder={tr("Min Qty")}
                                  className="h-9 text-xs bg-white"
                                />
                              </div>
                              <div className="col-span-3">
                                <Input
                                  type="number"
                                  min={1}
                                  value={tier.max_qty}
                                  onChange={(e) =>
                                    setForm((prev) => ({
                                      ...prev,
                                      wholesale_prices: prev.wholesale_prices.map((t, i) =>
                                        i === idx ? { ...t, max_qty: e.target.value } : t
                                      ),
                                    }))
                                  }
                                  placeholder={tr("Max Qty (blank = +)")}
                                  className="h-9 text-xs bg-white"
                                />
                              </div>
                              <div className="col-span-4">
                                <Input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  value={tier.price}
                                  onChange={(e) =>
                                    setForm((prev) => ({
                                      ...prev,
                                      wholesale_prices: prev.wholesale_prices.map((t, i) =>
                                        i === idx ? { ...t, price: e.target.value } : t
                                      ),
                                    }))
                                  }
                                  placeholder={tr("Tier Unit Price")}
                                  className="h-9 text-xs bg-white"
                                />
                              </div>
                              <div className="col-span-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      wholesale_prices: prev.wholesale_prices.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50 cursor-pointer"
                                >
                                  {tr("Remove")}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* External Link */}
                    <div className="grid gap-2 md:grid-cols-12 md:items-start">
                      <label className="text-xs font-semibold text-slate-700 md:col-span-3 md:pt-3">
                        {tr("External Link")}</label>
                      <div className="grid gap-2 sm:grid-cols-2 md:col-span-9">
                        <Input
                          value={form.external_link}
                          onChange={(e) => setForm({ ...form, external_link: e.target.value })}
                          placeholder="https://... (optional)"
                        />
                        <Input
                          value={form.external_link_btn}
                          onChange={(e) => setForm({ ...form, external_link_btn: e.target.value })}
                          placeholder={tr("Button text (optional)")}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </SectionCard>

              <div className="grid gap-5 xl:grid-cols-2">
                <SectionCard title={tr("Low Stock Quantity Warning")}>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {tr("Alert when stock drops to or below")}</label>
                  <Input
                    type="number"
                    min={0}
                    value={form.low_stock_quantity}
                    onChange={(e) => setForm({ ...form, low_stock_quantity: e.target.value })}
                  />
                </SectionCard>

                <SectionCard title={tr("Stock Visibility State")}>
                  <div className="space-y-2.5">
                    {(
                      [
                        { value: "quantity", label: tr("Show Stock Quantity") },
                        { value: "text", label: tr("Show Stock With Text Only") },
                        { value: "hide", label: tr("Hide Stock") },
                      ] as const
                    ).map((opt) => (
                      <div
                        key={opt.value}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                      >
                        <span className="text-xs font-semibold text-slate-700">{opt.label}</span>
                        <ToggleSwitch
                          checked={form.stock_visibility_state === opt.value}
                          onChange={() => setForm({ ...form, stock_visibility_state: opt.value })}
                        />
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            </div>
          )}

          {/* TAB 4: SEO */}
          {activeTab === "seo" && (
            <div className="space-y-5">
              {/* Live Search Snippet Preview */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {tr("Live Search Engine Preview")}</div>
                <div className="text-xs text-emerald-700">
                  {tr("ecomercenext.com › product ›")}{" "}{seoSlugPreview}
                </div>
                <div className="mt-0.5 truncate text-base font-bold text-blue-700">
                  {seoTitlePreview}
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {seoDescPreview}
                </p>
              </div>

              <SectionCard
                title={tr("SEO Meta Tags")}
                subtitle={tr("Leave blank to automatically use the product name, description, and thumbnail.")}
              >
                <div className="space-y-5">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">{tr("Meta Title")}</label>
                      <span
                        className={`text-[11px] font-semibold ${
                          seoTitlePreview.length > 60 ? "text-amber-600" : "text-slate-400"
                        }`}
                      >
                        {form.meta_title.length}/60 chars
                      </span>
                    </div>
                    <Input
                      value={form.meta_title}
                      onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
                      placeholder={form.name || tr("Meta Title")}
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">{tr("Meta Description")}</label>
                      <span
                        className={`text-[11px] font-semibold ${
                          form.meta_description.length > 160 ? "text-amber-600" : "text-slate-400"
                        }`}
                      >
                        {form.meta_description.length}/160 chars
                      </span>
                    </div>
                    <Textarea
                      rows={5}
                      value={form.meta_description}
                      onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                      placeholder={tr("Concise summary shown in Google search results...")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">{tr("Meta Image")}</label>
                    <MediaUploaderField
                      acceptType="image"
                      multiple={false}
                      files={form.meta_img_files}
                      onChange={(meta_img_files) => setForm({ ...form, meta_img_files })}
                      helperText={tr("Used for OpenGraph / social sharing previews.")}
                    />
                  </div>
                </div>
              </SectionCard>
            </div>
          )}

          {/* TAB 5: SHIPPING */}
          {activeTab === "shipping" && (
            <div className="space-y-5">
              <SectionCard title={tr("Shipping Configuration")}>
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <div>
                      <div className="text-xs font-bold text-slate-800">{tr("Cash On Delivery")}</div>
                      <p className="text-[11px] text-slate-500">{tr("Allow COD payment for this product.")}</p>
                    </div>
                    <ToggleSwitch
                      checked={form.cash_on_delivery}
                      onChange={(checked) => setForm({ ...form, cash_on_delivery: checked })}
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, shipping_type: "free" })}
                      className={`flex items-center justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
                        form.shipping_type === "free"
                          ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{tr("Free Shipping")}</div>
                        <div className="text-[11px] text-slate-500">{tr("No per-product shipping fee")}</div>
                      </div>
                      <ToggleSwitch
                        checked={form.shipping_type === "free"}
                        onChange={() => setForm({ ...form, shipping_type: "free" })}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setForm({ ...form, shipping_type: "flat_rate" })}
                      className={`flex items-center justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
                        form.shipping_type === "flat_rate"
                          ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{tr("Flat Rate")}</div>
                        <div className="text-[11px] text-slate-500">{tr("Fixed shipping cost in BDT")}</div>
                      </div>
                      <ToggleSwitch
                        checked={form.shipping_type === "flat_rate"}
                        onChange={() => setForm({ ...form, shipping_type: "flat_rate" })}
                      />
                    </button>
                  </div>

                  {form.shipping_type === "flat_rate" && (
                    <div className="grid gap-2 pt-2 md:grid-cols-12 md:items-center">
                      <label className="text-xs font-semibold text-slate-700 md:col-span-3">
                        {tr("Shipping Cost (BDT)")}</label>
                      <div className="md:col-span-9">
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={form.shipping_cost}
                          onChange={(e) => setForm({ ...form, shipping_cost: e.target.value })}
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <div>
                      <div className="text-xs font-bold text-slate-800">{tr("Is Product Quantity Multiply")}</div>
                      <p className="text-[11px] text-slate-500">
                        {tr("Multiply shipping cost by the ordered quantity.")}</p>
                    </div>
                    <ToggleSwitch
                      checked={form.is_quantity_multiplied}
                      onChange={(checked) => setForm({ ...form, is_quantity_multiplied: checked })}
                    />
                  </div>
                </div>
              </SectionCard>

              <SectionCard title={tr("Estimate Shipping Time")}>
                <div className="grid gap-2 md:grid-cols-12 md:items-center">
                  <label className="text-xs font-semibold text-slate-700 md:col-span-3">{tr("Shipping Days")}</label>
                  <div className="flex md:col-span-6">
                    <Input
                      type="number"
                      min={1}
                      value={form.est_shipping_days}
                      onChange={(e) => setForm({ ...form, est_shipping_days: e.target.value })}
                      placeholder="e.g. 2"
                      className="rounded-r-none"
                    />
                    <span className="inline-flex items-center rounded-r-lg border border-l-0 border-[var(--sg-border)] bg-slate-100 px-4 text-xs font-semibold text-slate-600">
                      {tr("Days")}</span>
                  </div>
                </div>
              </SectionCard>
            </div>
          )}

          {/* TAB 7: WARRANTY */}
          {activeTab === "warranty" && (
            <SectionCard title={tr("Warranty")} subtitle={tr("Enable and configure product warranty coverage.")}>
              <div className="space-y-5">
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-slate-800">{tr("Enable Warranty")}</div>
                    <p className="text-[11px] text-slate-500">{tr("Attach a structured warranty plan and note.")}</p>
                  </div>
                  <ToggleSwitch
                    checked={form.has_warranty}
                    onChange={(checked) => setForm({ ...form, has_warranty: checked })}
                  />
                </div>

                {form.has_warranty && (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        {tr("Warranty Plan")}{" "}<span className="text-red-500">*</span>
                      </label>
                      <Select
                        value={form.warranty_id}
                        onChange={(e) => setForm({ ...form, warranty_id: e.target.value })}
                        className={errorMap.warranty_id ? "border-red-500" : ""}
                      >
                        <option value="">{tr("Select Warranty")}</option>
                        {(meta?.warranties || []).map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.text}
                          </option>
                        ))}
                      </Select>
                      {errorMap.warranty_id && (
                        <p className="mt-1 text-[11px] text-red-600">{errorMap.warranty_id}</p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-800">{tr("Warranty Note")}</label>
                      {form.warranty_note_text && (
                        <div className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                          <span>{form.warranty_note_text}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setForm({ ...form, warranty_note_id: null, warranty_note_text: "" })
                            }
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setNoteModalType("warranty")}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> {tr("Select Warranty Note")}</button>
                    </div>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* TAB 8: FREQUENTLY BOUGHT */}
          {activeTab === "frequently_bought" && (
            <SectionCard
              title={tr("Frequently Bought Together")}
              subtitle={tr("Cross-sell companion parts or an entire related category on the product page.")}
            >
              <FrequentlyBoughtSelector
                scope={scope}
                selectionType={form.frequently_bought_selection_type}
                selectedProducts={form.fq_bought_products}
                selectedCategoryId={form.fq_bought_product_category_id}
                categories={meta?.categories || []}
                onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
              />
            </SectionCard>
          )}

          {/* Bottom Step Navigation & Save Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-2">
              {prevTab && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setActiveTab(prevTab.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {prevTab.label}
                </Button>
              )}
              {nextTab && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setActiveTab(nextTab.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  {tr("Next:")}{" "}{nextTab.label}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={savingAction !== null}
                onClick={() => handleSave(false)}
                className="h-10 min-w-[160px] rounded-lg border border-slate-200 bg-slate-50 px-5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                {savingAction === "unpublish" ? tr("Saving...") : tr("Save & Unpublish")}
              </button>
              <button
                type="button"
                disabled={savingAction !== null}
                onClick={() => handleSave(true)}
                className="h-10 min-w-[160px] rounded-lg bg-emerald-600 px-5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {savingAction === "publish" ? tr("Saving...") : tr("Save & Publish")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Preset Note Modal */}
      <PresetNoteModal
        open={noteModalType !== null}
        title={noteModalType === "refund" ? tr("Select Refund Note") : tr("Select Warranty Note")}
        notes={noteModalType === "refund" ? meta?.notes?.refund || [] : meta?.notes?.warranty || []}
        selectedId={noteModalType === "refund" ? form.refund_note_id : form.warranty_note_id}
        onSelect={(note) => {
          if (noteModalType === "refund") {
            setForm({ ...form, refund_note_id: note.id, refund_note_text: note.description });
          } else {
            setForm({ ...form, warranty_note_id: note.id, warranty_note_text: note.description });
          }
        }}
        onClose={() => setNoteModalType(null)}
      />
    </div>
  );
}
