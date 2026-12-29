"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Gift,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { baseCurrencySymbol } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface AdminBundleRow {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  category_name: string | null;
  thumbnail: string | null;
  pricing_mode: "fixed" | "sum_slots";
  bundle_price: number | null;
  published: boolean;
  featured: boolean;
  active: boolean;
  slots_count: number;
  preview_bundle_total: number;
  preview_bundle_total_formatted: string;
  preview_standalone_total: number;
  preview_standalone_total_formatted: string;
  preview_real_savings: number;
  preview_real_savings_formatted: string;
  preview_savings_pct: number;
  costs_more_warning: boolean;
  in_stock: boolean;
}

interface MetaProduct {
  id: number;
  name: string;
  added_by: string;
  user_id: number;
  unit_price: number;
  unit_price_formatted: string;
  current_stock: number;
}

interface SlotItemDraft {
  product_id: number;
  override_price: string;
}

interface SlotDraft {
  name: string;
  min_qty: string;
  max_qty: string;
  is_required: boolean;
  allow_duplicates: boolean;
  is_free: boolean;
  discount_type: "none" | "percent" | "flat";
  discount_value: string;
  items: SlotItemDraft[];
}

interface BundleFormState {
  name: string;
  slug: string;
  description: string;
  category_id: string;
  thumbnail_img: string;
  thumbnail_url: string | null;
  deal_type: "custom" | "buy_3_get_1_free" | "buy_5_get_2_free" | "signature_polo_bundle";
  pricing_mode: "fixed" | "sum_slots";
  bundle_price: string;
  has_discount: boolean;
  discount_type: "percentage" | "fixed";
  discount_amount: string;
  refundable: boolean;
  published: boolean;
  featured: boolean;
  slots: SlotDraft[];
}

const emptySlot = (idx = 1): SlotDraft => ({
  name: `Slot ${idx}`,
  min_qty: "1",
  max_qty: "1",
  is_required: true,
  allow_duplicates: false,
  is_free: false,
  discount_type: "none",
  discount_value: "0",
  items: [],
});

const emptyForm = (): BundleFormState => ({
  name: "",
  slug: "",
  description: "",
  category_id: "",
  thumbnail_img: "",
  thumbnail_url: null,
  deal_type: "custom",
  pricing_mode: "sum_slots",
  bundle_price: "",
  has_discount: false,
  discount_type: "percentage",
  discount_amount: "0",
  refundable: true,
  published: true,
  featured: false,
  slots: [emptySlot(1), emptySlot(2)],
});

function BundleRowSwitch({
  checked,
  disabled,
  onChange,
  label,
  tone = "emerald",
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
  tone?: "emerald" | "amber";
}) {
  const onBg = tone === "amber" ? "bg-amber-500" : "bg-emerald-500";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--admin-accent-border)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
        checked ? onBg : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
          checked ? "translate-x-4.5 rtl:-translate-x-4.5" : "translate-x-0.5 rtl:-translate-x-0.5"
        }`}
      />
    </button>
  );
}

export default function AdminGroupProductsPage() {
  const qc = useQueryClient();
  const sym = baseCurrencySymbol();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<number | null>(null);
  const [form, setForm] = useState<BundleFormState>(emptyForm());
  const [slotQueries, setSlotQueries] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);

  const listQuery = useQuery({
    queryKey: ["admin-group-products", search],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<AdminBundleRow[]>>("/admin/group-products", {
          params: { search: search || undefined, per_page: 50 },
        })
      ).data,
  });

  const metaQuery = useQuery({
    queryKey: ["admin-group-products-meta"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            categories: Array<{ id: number; name: string }>;
            products: MetaProduct[];
          }>
        >("/admin/group-products/meta")
      ).data.data,
  });

  const rows = listQuery.data?.data ?? [];
  const summary = (
    listQuery.data?.meta as unknown as {
      summary?: { total: number; published: number; featured: number; warnings: number };
    }
  )?.summary;
  const categories = metaQuery.data?.categories ?? [];
  const catalogProducts = metaQuery.data?.products ?? [];

  const productMap = useMemo(() => new Map(catalogProducts.map((p) => [p.id, p])), [catalogProducts]);

  const livePreview = useMemo(() => {
    let separateTotal = 0;
    let slotsNetTotal = 0;
    const sellers = new Set<string>();
    const missingSlots: string[] = [];

    form.slots.forEach((slot, idx) => {
      const qty = Math.max(slot.is_required ? 1 : 0, Number(slot.min_qty) || 0);
      if (slot.items.length === 0) {
        missingSlots.push(slot.name || `Slot ${idx + 1}`);
        return;
      }

      slot.items.forEach((it) => {
        const p = productMap.get(it.product_id);
        if (p) {
          sellers.add(p.added_by === "seller" ? `seller:${p.user_id}` : "in_house");
        }
      });

      const first = slot.items[0];
      const prod = productMap.get(first.product_id);
      const baseUnit =
        first.override_price !== "" && !Number.isNaN(Number(first.override_price))
          ? Number(first.override_price)
          : prod?.unit_price ?? 0;

      const lineSeparate = baseUnit * qty;
      separateTotal += lineSeparate;

      if (slot.is_free) {
        return;
      }

      let unit = baseUnit;
      if (form.pricing_mode === "sum_slots") {
        const dVal = Number(slot.discount_value || 0);
        if (slot.discount_type === "percent") {
          unit = Math.max(0, unit * (1 - Math.min(100, dVal) / 100));
        } else if (slot.discount_type === "flat") {
          unit = Math.max(0, unit - dVal);
        }
      }
      slotsNetTotal += unit * qty;
    });

    let bundleTotal = slotsNetTotal;
    if (form.pricing_mode === "fixed") {
      bundleTotal = Math.max(0, Number(form.bundle_price || 0));
    } else if (form.has_discount) {
      const bVal = Number(form.discount_amount || 0);
      if (form.discount_type === "percentage") {
        bundleTotal = Math.max(0, bundleTotal * (1 - Math.min(100, bVal) / 100));
      } else {
        bundleTotal = Math.max(0, bundleTotal - bVal);
      }
    }

    const savings = separateTotal - bundleTotal;
    const savingsPct = separateTotal > 0 ? Math.round((savings / separateTotal) * 100) : 0;
    const mixedSellers = sellers.size > 1;
    const costsMore = separateTotal > 0 && bundleTotal > separateTotal + 0.005;

    return {
      separateTotal,
      bundleTotal,
      savings,
      savingsPct,
      mixedSellers,
      costsMore,
      missingSlots,
    };
  }, [form, productMap]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setSlotQueries({});
    setModalOpen(true);
  };

  const openEdit = async (id: number) => {
    setLoadingEditId(id);
    try {
      const res = await apiClient.get<ApiResponse<Record<string, unknown>>>(`/admin/group-products/${id}`);
      const d = res.data.data;
      const slotsRaw = (d.slots as Array<Record<string, unknown>>) || [];
      const pricingMode: "fixed" | "sum_slots" = d.pricing_mode === "fixed" ? "fixed" : "sum_slots";
      setEditingId(id);
      setSlotQueries({});
      setForm({
        name: String(d.name || ""),
        slug: String(d.slug || ""),
        description: String(d.description || ""),
        category_id: d.category_id ? String(d.category_id) : "",
        thumbnail_img: String(d.thumbnail_img || ""),
        thumbnail_url: d.thumbnail ? String(d.thumbnail) : null,
        deal_type:
          d.deal_type === "buy_3_get_1_free" ||
          d.deal_type === "buy_5_get_2_free" ||
          d.deal_type === "signature_polo_bundle"
            ? d.deal_type
            : "custom",
        pricing_mode: pricingMode,
        bundle_price: d.bundle_price !== null && d.bundle_price !== undefined ? String(d.bundle_price) : "",
        has_discount: Boolean(d.has_discount),
        discount_type: d.discount_type === "fixed" ? "fixed" : "percentage",
        discount_amount: String(d.discount_amount ?? "0"),
        refundable: Boolean(d.refundable ?? true),
        published: Boolean(d.published ?? true),
        featured: Boolean(d.featured ?? false),
        slots:
          slotsRaw.length > 0
            ? slotsRaw.map((s) => {
                const minQ = Math.max(pricingMode === "fixed" ? 1 : 0, Number(s.min_qty ?? 1));
                const maxQ = pricingMode === "fixed" ? minQ : Math.max(1, Number(s.max_qty ?? minQ));
                return {
                  name: String(s.name || ""),
                  min_qty: String(minQ),
                  max_qty: String(maxQ),
                  is_required: pricingMode === "fixed" ? true : Boolean(s.is_required ?? true),
                  allow_duplicates: Boolean(s.allow_duplicates ?? false),
                  is_free: Boolean(s.is_free ?? false),
                  discount_type:
                    s.discount_type === "percent" || s.discount_type === "flat" ? s.discount_type : "none",
                  discount_value: String(s.discount_value ?? "0"),
                  items: ((s.items as Array<Record<string, unknown>>) || []).map((it) => ({
                    product_id: Number(it.product_id),
                    override_price:
                      it.override_price !== null && it.override_price !== undefined ? String(it.override_price) : "",
                  })),
                };
              })
            : [emptySlot(1)],
      });
      setModalOpen(true);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setLoadingEditId(null);
    }
  };

  const handlePricingModeChange = (mode: "fixed" | "sum_slots") => {
    setForm((prev) => ({
      ...prev,
      pricing_mode: mode,
      has_discount: mode === "fixed" ? false : prev.has_discount,
      slots:
        mode === "fixed"
          ? prev.slots.map((s) => {
              const fixedQty = String(Math.max(1, Number(s.min_qty) || 1));
              return {
                ...s,
                is_required: true,
                min_qty: fixedQty,
                max_qty: fixedQty,
              };
            })
          : prev.slots,
    }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!form.name.trim()) {
      await notifyError(tr("Bundle name is required."), tr("Missing Bundle Name"));
      return;
    }
    if (form.pricing_mode === "fixed" && (!(Number(form.bundle_price) > 0))) {
      await notifyError(
        tr("Fixed-price bundles must have a bundle price greater than 0."),
        tr("Invalid Fixed Price"),
      );
      return;
    }
    if (form.slots.length === 0) {
      await notifyError(tr("Add at least one slot to the bundle."), tr("No Slots"));
      return;
    }

    for (let i = 0; i < form.slots.length; i++) {
      const s = form.slots[i];
      if (!s.name.trim()) {
        await notifyError(tr("Slot #{n} needs a name.", { n: i + 1 }), tr("Missing Slot Name"));
        return;
      }
      if (s.items.length === 0) {
        await notifyError(
          tr("Slot \"{name}\" must include at least one allowed product.", { name: s.name.trim() }),
          tr("Empty Slot"),
        );
        return;
      }
      const minQ = Number(s.min_qty || 0);
      const maxQ = Number(s.max_qty || 1);
      if (minQ > maxQ) {
        await notifyError(
          tr("Slot \"{name}\": maximum quantity must be greater than or equal to minimum quantity.", {
            name: s.name.trim(),
          }),
          tr("Invalid Slot Quantities"),
        );
        return;
      }
      if (s.is_required && minQ < 1) {
        await notifyError(
          tr("Required slot \"{name}\" must have a minimum quantity of at least 1.", {
            name: s.name.trim(),
          }),
          tr("Invalid Slot Quantities"),
        );
        return;
      }
    }

    if (livePreview.mixedSellers) {
      await notifyError(
        tr("All items across slots must be either in-house products or from the same single seller."),
        tr("Mixed Sellers Not Allowed"),
      );
      return;
    }

    const ok = await confirmAction({
      title: editingId ? tr("Save changes to this bundle?") : tr("Create new group product?"),
      text: livePreview.costsMore
        ? tr("\"{name}\" currently costs more than buying its items separately. Continue anyway?", {
            name: form.name.trim(),
          })
        : tr("{name} ({slots} slots · {mode})", {
            name: form.name.trim(),
            slots: form.slots.length,
            mode: form.pricing_mode === "fixed" ? tr("Fixed Price") : tr("Sum of Slots"),
          }),
      confirmButtonText: editingId ? tr("Save Changes") : tr("Create Bundle"),
      icon: livePreview.costsMore ? "warning" : "question",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        description: form.description,
        category_id: form.category_id ? Number(form.category_id) : null,
        thumbnail_img: form.thumbnail_img || null,
        deal_type: form.deal_type,
        pricing_mode: form.pricing_mode,
        bundle_price:
          form.pricing_mode === "fixed" && form.bundle_price !== "" ? Number(form.bundle_price) : null,
        has_discount: form.pricing_mode === "sum_slots" ? form.has_discount : false,
        discount_type: form.discount_type,
        discount_amount: form.has_discount ? Number(form.discount_amount || 0) : 0,
        refundable: form.refundable,
        published: form.published,
        featured: form.featured,
        active: true,
        slots: form.slots.map((s) => {
          const minQty =
            form.pricing_mode === "fixed"
              ? Math.max(1, Number(s.min_qty || 1))
              : Math.max(0, Number(s.min_qty || 0));
          const maxQty =
            form.pricing_mode === "fixed" ? minQty : Math.max(1, Number(s.max_qty || 1));
          return {
            name: s.name.trim(),
            min_qty: minQty,
            max_qty: maxQty,
            is_required: form.pricing_mode === "fixed" ? true : s.is_required,
            allow_duplicates: s.allow_duplicates,
            is_free: s.is_free,
            discount_type: s.is_free || form.pricing_mode === "fixed" ? "none" : s.discount_type,
            discount_value:
              s.is_free || form.pricing_mode === "fixed" ? 0 : Number(s.discount_value || 0),
            items: s.items.map((it) => ({
              product_id: it.product_id,
              override_price: it.override_price !== "" ? Number(it.override_price) : null,
            })),
          };
        }),
      };

      const res = editingId
        ? await apiClient.put(`/admin/group-products/${editingId}`, payload)
        : await apiClient.post("/admin/group-products", payload);

      const costsMore = Boolean(res.data?.data?.costs_more_warning);
      setModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-group-products"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
      qc.invalidateQueries({ queryKey: ["admin-homepage"] });
      await notifySuccess(
        editingId ? tr("Bundle updated") : tr("Bundle created"),
        costsMore
          ? tr("Warning: This bundle currently costs more than buying its items separately.")
          : undefined,
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleMutation = useMutation({
    mutationFn: async ({
      id,
      field,
      value,
    }: {
      id: number;
      field: "published" | "featured";
      value: boolean;
    }) => apiClient.post(`/admin/group-products/${id}/toggle`, { field, value }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["admin-group-products"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
      qc.invalidateQueries({ queryKey: ["admin-homepage"] });
      if (vars.field === "published") {
        void notifySuccess(vars.value ? tr("Bundle published") : tr("Bundle moved to draft"));
      } else {
        void notifySuccess(
          vars.value ? tr("Bundle marked as featured") : tr("Bundle removed from featured"),
        );
      }
    },
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

  const handleToggleFlag = async (row: AdminBundleRow, field: "published" | "featured", next: boolean) => {
    const title =
      field === "published"
        ? next
          ? tr("Publish this bundle?")
          : tr("Move bundle to draft?")
        : next
          ? tr("Mark bundle as featured?")
          : tr("Remove bundle from featured?");
    const ok = await confirmAction({
      title,
      text: row.name,
      confirmButtonText: tr("Confirm"),
      icon: "question",
    });
    if (ok) {
      toggleMutation.mutate({ id: row.id, field, value: next });
    }
  };

  const handleDelete = async (row: AdminBundleRow) => {
    const ok = await confirmAction({
      title: tr("Delete \"{name}\"?", { name: row.name }),
      text: tr("If this bundle appears in existing orders, it will be deactivated safely instead of deleted."),
      confirmButtonText: tr("Delete"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await apiClient.delete(`/admin/group-products/${row.id}`);
      await notifySuccess(r.data.message || tr("Removed"));
      qc.invalidateQueries({ queryKey: ["admin-group-products"] });
      qc.invalidateQueries({ queryKey: ["homepage"] });
      qc.invalidateQueries({ queryKey: ["admin-homepage"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const updateSlot = (idx: number, patch: Partial<SlotDraft>) => {
    setForm((prev) => ({
      ...prev,
      slots: prev.slots.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };

  const removeSlot = async (idx: number) => {
    const target = form.slots[idx];
    if (target && target.items.length > 0) {
      const ok = await confirmAction({
        title: tr("Remove slot \"{name}\"?", { name: target.name || `Slot ${idx + 1}` }),
        text: tr("{n} allowed product(s) will be removed from this slot.", {
          n: target.items.length,
        }),
        confirmButtonText: tr("Remove Slot"),
        icon: "warning",
        danger: true,
      });
      if (!ok) return;
    }
    setForm((f) => ({ ...f, slots: f.slots.filter((_, i) => i !== idx) }));
  };

  const previewSidebar = (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
        <div className="relative aspect-[16/10] w-full bg-slate-100">
          {form.thumbnail_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={form.thumbnail_url} alt={form.name || "Bundle"} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 text-slate-400">
              <Layers className="h-8 w-8 opacity-40" />
              <span className="text-[11px] font-semibold">{tr("No bundle image selected")}</span>
            </div>
          )}
          <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[10px] font-bold text-white">
              {form.slots.length} {tr("Slots")}
            </span>
            {form.featured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-bold text-white">
                <Star className="h-2.5 w-2.5 fill-current" /> {tr("Featured")}
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                form.published ? "bg-emerald-600 text-white" : "bg-slate-600 text-white"
              }`}
            >
              {form.published ? tr("Published") : tr("Draft")}
            </span>
          </div>
        </div>
        <div className="space-y-2 p-4">
          <div className="text-sm font-black text-[var(--admin-ink)]">
            {form.name.trim() || tr("Untitled Group Bundle")}
          </div>
          <div className="flex items-baseline justify-between gap-2 border-t border-[var(--admin-line)] pt-2.5">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                {tr("Est. Bundle Price")}
              </div>
              <div className="text-lg font-black tabular-nums text-[var(--admin-ink)]">
                {sym}
                {livePreview.bundleTotal.toFixed(2)}
              </div>
            </div>
            <div className="text-end">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                {tr("Separate Total")}
              </div>
              <div className="text-sm font-bold tabular-nums text-[var(--admin-muted)] line-through">
                {sym}
                {livePreview.separateTotal.toFixed(2)}
              </div>
            </div>
          </div>

          {livePreview.savings > 0.005 && (
            <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {tr("Customer saves {amt} ({pct}%)", {
                amt: `${sym}${livePreview.savings.toFixed(2)}`,
                pct: livePreview.savingsPct,
              })}
            </div>
          )}

          {livePreview.costsMore && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{tr("Warning: Bundle costs more than buying items separately.")}</span>
            </div>
          )}

          {livePreview.mixedSellers && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{tr("Cannot mix in-house and seller products in one bundle.")}</span>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
          {tr("Slot Summary")}
        </div>
        {form.slots.map((s, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-[var(--admin-ink)]">
                <span className="truncate">{s.name || `Slot ${idx + 1}`}</span>
                {s.is_free && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700">
                    <Gift className="h-2.5 w-2.5" /> {tr("Free")}
                  </span>
                )}
              </div>
              <div className="text-[10.5px] text-[var(--admin-muted)]">
                {tr("Qty {min}–{max}", { min: s.min_qty || 0, max: s.max_qty || 1 })} ·{" "}
                {s.is_required ? tr("Required") : tr("Optional")}
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                s.items.length > 0
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-600"
              }`}
            >
              {s.items.length} {tr("items")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={tr("Group Products & Bundles")}
        subtitle={tr(
          "Build slot-based bundles with per-slot product lists, quantity rules, fixed or summed pricing, and live savings checks.",
        )}
        badge={tr("{n} bundles", { n: summary?.total ?? rows.length })}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/bundles"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              {tr("View Storefront")} <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={openCreate}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black cursor-pointer"
            >
              <Plus className="h-4 w-4" /> {tr("New Bundle")}
            </button>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Total Bundles"), value: summary?.total ?? rows.length },
          { label: tr("Published"), value: summary?.published ?? 0, tone: "success" },
          { label: tr("Featured"), value: summary?.featured ?? 0 },
          {
            label: tr("Price Warnings"),
            value: summary?.warnings ?? 0,
            tone: (summary?.warnings ?? 0) > 0 ? "warning" : "default",
            hint: tr("Bundle costs more than separate"),
          },
        ]}
      />

      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5">
        <div className="relative min-w-[240px] max-w-sm flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search bundles...")}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 text-xs font-medium focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Bundle")}</th>
                <th className="px-3 py-3 text-start">{tr("Pricing Mode")}</th>
                <th className="px-3 py-3 text-start">{tr("Bundle vs Separate")}</th>
                <th className="px-3 py-3 text-center">{tr("Slots")}</th>
                <th className="px-3 py-3 text-center">{tr("Published")}</th>
                <th className="px-3 py-3 text-center">{tr("Featured")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    {tr("Loading bundles...")}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center">
                    <Layers className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    <p className="font-bold text-slate-700">{tr("No group products yet")}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {tr("Create your first slot-based bundle with custom pricing and stock tracking.")}
                    </p>
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                          {r.thumbnail ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={r.thumbnail} alt={r.name} className="h-full w-full object-cover" />
                          ) : (
                            <Layers className="h-4 w-4 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">{r.name}</div>
                          <div className="text-[11px] text-slate-400">
                            /bundles/{r.slug} {r.category_name ? `· ${r.category_name}` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-700">
                        {r.pricing_mode === "fixed" ? tr("Fixed Price") : tr("Sum of Slots")}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-extrabold text-slate-900">{r.preview_bundle_total_formatted}</div>
                      <div className="text-[11px] text-slate-400">
                        {tr("Separate:")} {r.preview_standalone_total_formatted}
                        {r.preview_real_savings > 0 && (
                          <span className="ms-1.5 font-bold text-emerald-700">
                            ({tr("Save")} {r.preview_real_savings_formatted})
                          </span>
                        )}
                      </div>
                      {r.costs_more_warning && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertTriangle className="h-3 w-3 text-amber-600" />
                          {tr("Costs more than buying separately")}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-700">
                      {r.slots_count}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="inline-flex flex-col items-center gap-1">
                        <BundleRowSwitch
                          checked={r.published}
                          disabled={toggleMutation.isPending}
                          onChange={() => void handleToggleFlag(r, "published", !r.published)}
                          label={tr("Toggle Published")}
                          tone="emerald"
                        />
                        <span className="text-[10px] font-semibold text-slate-500">
                          {r.published ? tr("Published") : tr("Draft")}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="inline-flex flex-col items-center gap-1">
                        <BundleRowSwitch
                          checked={r.featured}
                          disabled={toggleMutation.isPending}
                          onChange={() => void handleToggleFlag(r, "featured", !r.featured)}
                          label={tr("Toggle Featured")}
                          tone="amber"
                        />
                        <span className="text-[10px] font-semibold text-slate-500">
                          {r.featured ? tr("Featured") : tr("Standard")}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/bundles/${r.slug}`}
                          target="_blank"
                          title={tr("View on Storefront")}
                          aria-label={tr("View on Storefront")}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          disabled={loadingEditId === r.id}
                          onClick={() => void openEdit(r.id)}
                          title={tr("Edit Bundle")}
                          aria-label={tr("Edit Bundle")}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                        >
                          {loadingEditId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Pencil className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(r)}
                          title={tr("Delete Bundle")}
                          aria-label={tr("Delete Bundle")}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal — portaled to .admin-portal via AdminWorkspaceModal (z-[95] above topbar) */}
      <AdminWorkspaceModal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingId ? tr("Edit Group Product") : tr("Create Group Product (Bundle)")}
        subtitle={tr("Configure bundle pricing, slots, allowed products, and storefront visibility.")}
        badge={editingId ? tr("Edit Mode") : tr("New Bundle")}
        maxWidth="max-w-6xl"
        preview={previewSidebar}
        previewTitle={tr("Live Bundle Summary")}
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            <span className="text-[11px] text-[var(--admin-muted)]">
              {livePreview.missingSlots.length > 0
                ? tr("Add products to: {slots}", { slots: livePreview.missingSlots.join(", ") })
                : tr("Ready to save · {n} slot(s) configured", { n: form.slots.length })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 text-xs font-bold text-[var(--admin-ink)] hover:bg-[var(--admin-bg)] cursor-pointer"
              >
                {tr("Cancel")}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-xs font-black disabled:opacity-50 cursor-pointer"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {saving ? tr("Saving...") : editingId ? tr("Save Changes") : tr("Create Bundle")}
              </button>
            </div>
          </div>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Bundle Name")} *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={tr("e.g. Creator Desk Pro Bundle")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Category")}</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900"
              >
                <option value="">{tr("None")}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Deal Type")}</label>
              <select
                value={form.deal_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deal_type: e.target.value as BundleFormState["deal_type"],
                  })
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900"
              >
                <option value="custom">{tr("Custom Slot Bundle")}</option>
                <option value="buy_3_get_1_free">{tr("Buy 3 Get 1 Free")}</option>
                <option value="buy_5_get_2_free">{tr("Buy 5 Get 2 Free")}</option>
                <option value="signature_polo_bundle">{tr("Signature Pack")}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Pricing Mode")}</label>
              <select
                value={form.pricing_mode}
                onChange={(e) => handlePricingModeChange(e.target.value as "fixed" | "sum_slots")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-900"
              >
                <option value="sum_slots">{tr("Sum of Selected Slots (+ Optional Bundle Discount)")}</option>
                <option value="fixed">{tr("Fixed Bundle Price (All Slots Required, Min = Max)")}</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Description")}</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={tr("Short customer-facing summary of what's inside this bundle...")}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900"
              />
            </div>

            {form.pricing_mode === "fixed" ? (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {tr("Fixed Bundle Price")} ({sym}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  required
                  value={form.bundle_price}
                  onChange={(e) => setForm({ ...form, bundle_price: e.target.value })}
                  placeholder="199.00"
                  className="h-10 w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-900"
                />
              </div>
            ) : (
              <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                <label className="inline-flex h-10 items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.has_discount}
                    onChange={(e) => setForm({ ...form, has_discount: e.target.checked })}
                  />
                  {tr("Apply Extra Bundle-Level Discount")}
                </label>
                {form.has_discount && (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={form.discount_amount}
                      onChange={(e) => setForm({ ...form, discount_amount: e.target.value })}
                      className="h-10 w-24 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900"
                    />
                    <select
                      value={form.discount_type}
                      onChange={(e) =>
                        setForm({ ...form, discount_type: e.target.value as "percentage" | "fixed" })
                      }
                      className="h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900"
                    >
                      <option value="percentage">%</option>
                      <option value="fixed">{sym}</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="sm:col-span-2 flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-2.5">
                {form.thumbnail_url && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={form.thumbnail_url} alt="" className="h-11 w-11 rounded-xl border object-cover" />
                )}
                <ImagePickButton
                  label={form.thumbnail_url ? tr("Change Image") : tr("Pick Bundle Image")}
                  onSelect={(file) =>
                    setForm({ ...form, thumbnail_img: String(file.id), thumbnail_url: file.url })
                  }
                />
                {form.thumbnail_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, thumbnail_img: "", thumbnail_url: null })}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    {tr("Remove")}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.published}
                    onChange={(e) => setForm({ ...form, published: e.target.checked })}
                  />
                  {tr("Published")}
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  />
                  {tr("Featured")}
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.refundable}
                    onChange={(e) => setForm({ ...form, refundable: e.target.checked })}
                  />
                  {tr("Refundable")}
                </label>
              </div>
            </div>
          </div>

          {/* Slot Builder */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{tr("Bundle Slots")}</h3>
                <p className="text-[11px] text-slate-500">
                  {tr(
                    "All items across slots must be in-house or from the same seller. Free slots must have their own allowed product list.",
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({ ...f, slots: [...f.slots, emptySlot(f.slots.length + 1)] }))
                }
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> {tr("Add Slot")}
              </button>
            </div>

            {form.slots.map((slot, sIdx) => {
              const q = (slotQueries[sIdx] || "").trim().toLowerCase();
              const filteredProducts = q
                ? catalogProducts.filter((p) => p.name.toLowerCase().includes(q))
                : catalogProducts;

              return (
                <div key={sIdx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      required
                      value={slot.name}
                      onChange={(e) => updateSlot(sIdx, { name: e.target.value })}
                      placeholder={tr("Slot Name (e.g. Main Device, Free Accessory)")}
                      className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-900"
                    />
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-slate-500">{tr("Min")}</span>
                      <input
                        type="number"
                        min={form.pricing_mode === "fixed" ? 1 : 0}
                        value={slot.min_qty}
                        onChange={(e) =>
                          updateSlot(sIdx, {
                            min_qty: e.target.value,
                            ...(form.pricing_mode === "fixed" ? { max_qty: e.target.value } : {}),
                          })
                        }
                        className="h-9 w-16 rounded-lg border border-slate-200 bg-white px-2 text-center font-bold text-slate-900"
                      />
                      <span className="font-bold text-slate-500">{tr("Max")}</span>
                      <input
                        type="number"
                        min={1}
                        value={slot.max_qty}
                        disabled={form.pricing_mode === "fixed"}
                        onChange={(e) => updateSlot(sIdx, { max_qty: e.target.value })}
                        className="h-9 w-16 rounded-lg border border-slate-200 bg-white px-2 text-center font-bold text-slate-900 disabled:bg-slate-100"
                      />
                    </div>
                    {form.slots.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void removeSlot(sIdx)}
                        title={tr("Remove Slot")}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.pricing_mode === "fixed" ? true : slot.is_required}
                        disabled={form.pricing_mode === "fixed"}
                        onChange={(e) => updateSlot(sIdx, { is_required: e.target.checked })}
                      />
                      {tr("Required")}
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.allow_duplicates}
                        onChange={(e) => updateSlot(sIdx, { allow_duplicates: e.target.checked })}
                      />
                      {tr("Allow Same Item Multiple Times")}
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.is_free}
                        onChange={(e) => updateSlot(sIdx, { is_free: e.target.checked })}
                      />
                      {tr("Free Slot (Gift)")}
                    </label>
                    {!slot.is_free && form.pricing_mode === "sum_slots" && (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500">{tr("Slot Discount:")}</span>
                        <select
                          value={slot.discount_type}
                          onChange={(e) =>
                            updateSlot(sIdx, {
                              discount_type: e.target.value as "none" | "percent" | "flat",
                            })
                          }
                          className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-900"
                        >
                          <option value="none">{tr("None")}</option>
                          <option value="percent">%</option>
                          <option value="flat">{sym}</option>
                        </select>
                        {slot.discount_type !== "none" && (
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={slot.discount_value}
                            onChange={(e) => updateSlot(sIdx, { discount_value: e.target.value })}
                            className="h-7 w-16 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-900"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Allowed Products Picker with Quick Search */}
                  <div className="space-y-2">
                    <div className="grid gap-2 sm:grid-cols-[180px_1fr]">
                      <div className="relative">
                        <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={slotQueries[sIdx] || ""}
                          onChange={(e) =>
                            setSlotQueries((prev) => ({ ...prev, [sIdx]: e.target.value }))
                          }
                          placeholder={tr("Filter products...")}
                          className="h-9 w-full rounded-lg border border-slate-200 bg-white ps-8 pe-2.5 text-xs text-slate-900"
                        />
                      </div>
                      <select
                        value=""
                        onChange={(e) => {
                          const pid = Number(e.target.value);
                          if (!pid || slot.items.some((it) => it.product_id === pid)) return;
                          updateSlot(sIdx, {
                            items: [...slot.items, { product_id: pid, override_price: "" }],
                          });
                        }}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900"
                      >
                        <option value="">
                          + {tr("Add allowed product ({n} available)...", { n: filteredProducts.length })}
                        </option>
                        {filteredProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {p.unit_price_formatted} (
                            {p.added_by === "seller" ? `Seller #${p.user_id}` : "In-house"}, stock{" "}
                            {p.current_stock})
                          </option>
                        ))}
                      </select>
                    </div>

                    {slot.items.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {slot.items.map((it) => {
                          const prod = productMap.get(it.product_id);
                          return (
                            <span
                              key={it.product_id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                            >
                              {prod
                                ? `${prod.name} (${prod.unit_price_formatted})`
                                : `#${it.product_id}`}
                              <button
                                type="button"
                                onClick={() =>
                                  updateSlot(sIdx, {
                                    items: slot.items.filter((x) => x.product_id !== it.product_id),
                                  })
                                }
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
