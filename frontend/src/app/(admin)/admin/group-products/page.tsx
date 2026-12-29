"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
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
  pricing_mode: "fixed" | "sum_slots";
  bundle_price: string;
  has_discount: boolean;
  discount_type: "percentage" | "fixed";
  discount_amount: string;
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
  pricing_mode: "sum_slots",
  bundle_price: "",
  has_discount: false,
  discount_type: "percentage",
  discount_amount: "0",
  published: true,
  featured: false,
  slots: [emptySlot(1), emptySlot(2)],
});

export default function AdminGroupProductsPage() {
  const qc = useQueryClient();
  const sym = baseCurrencySymbol();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<BundleFormState>(emptyForm());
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
  const summary = (listQuery.data?.meta as unknown as { summary?: { total: number; published: number; featured: number; warnings: number } })?.summary;
  const categories = metaQuery.data?.categories ?? [];
  const catalogProducts = metaQuery.data?.products ?? [];

  const productMap = useMemo(() => new Map(catalogProducts.map((p) => [p.id, p])), [catalogProducts]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = async (id: number) => {
    try {
      const res = await apiClient.get<ApiResponse<Record<string, unknown>>>(`/admin/group-products/${id}`);
      const d = res.data.data;
      const slotsRaw = (d.slots as Array<Record<string, unknown>>) || [];
      setEditingId(id);
      setForm({
        name: String(d.name || ""),
        slug: String(d.slug || ""),
        description: String(d.description || ""),
        category_id: d.category_id ? String(d.category_id) : "",
        thumbnail_img: String(d.thumbnail_img || ""),
        thumbnail_url: d.thumbnail ? String(d.thumbnail) : null,
        pricing_mode: d.pricing_mode === "fixed" ? "fixed" : "sum_slots",
        bundle_price: d.bundle_price !== null && d.bundle_price !== undefined ? String(d.bundle_price) : "",
        has_discount: Boolean(d.has_discount),
        discount_type: d.discount_type === "fixed" ? "fixed" : "percentage",
        discount_amount: String(d.discount_amount ?? "0"),
        published: Boolean(d.published ?? true),
        featured: Boolean(d.featured ?? false),
        slots:
          slotsRaw.length > 0
            ? slotsRaw.map((s) => ({
                name: String(s.name || ""),
                min_qty: String(s.min_qty ?? 1),
                max_qty: String(s.max_qty ?? 1),
                is_required: Boolean(s.is_required ?? true),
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
              }))
            : [emptySlot(1)],
      });
      setModalOpen(true);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        description: form.description,
        category_id: form.category_id ? Number(form.category_id) : null,
        thumbnail_img: form.thumbnail_img || null,
        pricing_mode: form.pricing_mode,
        bundle_price: form.pricing_mode === "fixed" && form.bundle_price !== "" ? Number(form.bundle_price) : null,
        has_discount: form.pricing_mode === "sum_slots" ? form.has_discount : false,
        discount_type: form.discount_type,
        discount_amount: form.has_discount ? Number(form.discount_amount || 0) : 0,
        published: form.published,
        featured: form.featured,
        active: true,
        slots: form.slots.map((s) => ({
          name: s.name.trim(),
          min_qty: Number(s.min_qty || 1),
          max_qty: Number(s.max_qty || 1),
          is_required: form.pricing_mode === "fixed" ? true : s.is_required,
          allow_duplicates: s.allow_duplicates,
          is_free: s.is_free,
          discount_type: s.is_free ? "none" : s.discount_type,
          discount_value: s.is_free ? 0 : Number(s.discount_value || 0),
          items: s.items.map((it) => ({
            product_id: it.product_id,
            override_price: it.override_price !== "" ? Number(it.override_price) : null,
          })),
        })),
      };

      const res = editingId
        ? await apiClient.put(`/admin/group-products/${editingId}`, payload)
        : await apiClient.post("/admin/group-products", payload);

      const costsMore = Boolean(res.data?.data?.costs_more_warning);
      setModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-group-products"] });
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
    mutationFn: async ({ id, field }: { id: number; field: "published" | "featured" }) =>
      apiClient.post(`/admin/group-products/${id}/toggle`, { field }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-group-products"] }),
    onError: (err) => void notifyError(getApiErrorMessage(err)),
  });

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

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={tr("Group Products & Bundles")}
        subtitle={tr("Build slot-based bundles with per-slot product lists, quantity rules, fixed or summed pricing, and live savings checks.")}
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
                <th className="px-3 py-3 text-center">{tr("Status")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listQuery.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    {tr("Loading bundles...")}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center">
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
                    <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-700">{r.slots_count}</td>
                    <td className="px-3 py-3 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleMutation.mutate({ id: r.id, field: "published" })}
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold cursor-pointer ${
                            r.published ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {r.published ? tr("Published") : tr("Draft")}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMutation.mutate({ id: r.id, field: "featured" })}
                          title={tr("Toggle Featured")}
                          className={`rounded-full p-1 cursor-pointer ${
                            r.featured ? "bg-amber-50 text-amber-600" : "text-slate-300 hover:text-slate-500"
                          }`}
                        >
                          <Star className="h-3.5 w-3.5 fill-current" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/bundles/${r.slug}`}
                          target="_blank"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-slate-900"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => void openEdit(r.id)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(r)}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-extrabold text-slate-900">
                {editingId ? tr("Edit Group Product") : tr("Create Group Product (Bundle)")}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Bundle Name")} *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Category")}</label>
                  <select
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium"
                  >
                    <option value="">{tr("None")}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Description")}</label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 p-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">{tr("Pricing Mode")}</label>
                  <select
                    value={form.pricing_mode}
                    onChange={(e) => setForm({ ...form, pricing_mode: e.target.value as "fixed" | "sum_slots" })}
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-bold"
                  >
                    <option value="sum_slots">{tr("Sum of Selected Slots (+ Optional Bundle Discount)")}</option>
                    <option value="fixed">{tr("Fixed Bundle Price (All Slots Required, Min = Max)")}</option>
                  </select>
                </div>
                {form.pricing_mode === "fixed" ? (
                  <div>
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
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-bold"
                    />
                  </div>
                ) : (
                  <div className="flex items-end gap-2">
                    <label className="inline-flex h-10 items-center gap-2 text-xs font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={form.has_discount}
                        onChange={(e) => setForm({ ...form, has_discount: e.target.checked })}
                      />
                      {tr("Bundle Discount")}
                    </label>
                    {form.has_discount && (
                      <>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.discount_amount}
                          onChange={(e) => setForm({ ...form, discount_amount: e.target.value })}
                          className="h-10 w-24 rounded-xl border border-slate-200 px-2.5 text-xs font-bold"
                        />
                        <select
                          value={form.discount_type}
                          onChange={(e) =>
                            setForm({ ...form, discount_type: e.target.value as "percentage" | "fixed" })
                          }
                          className="h-10 rounded-xl border border-slate-200 px-2 text-xs font-bold"
                        >
                          <option value="percentage">%</option>
                          <option value="fixed">{sym}</option>
                        </select>
                      </>
                    )}
                  </div>
                )}

                <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    {form.thumbnail_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={form.thumbnail_url} alt="" className="h-10 w-10 rounded-lg border object-cover" />
                    )}
                    <ImagePickButton
                      label={form.thumbnail_url ? tr("Change Banner") : tr("Pick Bundle Image")}
                      onSelect={(file) =>
                        setForm({ ...form, thumbnail_img: String(file.id), thumbnail_url: file.url })
                      }
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={form.published}
                      onChange={(e) => setForm({ ...form, published: e.target.checked })}
                    />
                    {tr("Published")}
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                    />
                    {tr("Featured")}
                  </label>
                </div>
              </div>

              {/* Slot Builder */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{tr("Bundle Slots")}</h3>
                    <p className="text-[11px] text-slate-500">
                      {tr("All items across slots must be in-house or from the same seller. Free slots must have their own allowed product list.")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, slots: [...f.slots, emptySlot(f.slots.length + 1)] }))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> {tr("Add Slot")}
                  </button>
                </div>

                {form.slots.map((slot, sIdx) => (
                  <div key={sIdx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        required
                        value={slot.name}
                        onChange={(e) => updateSlot(sIdx, { name: e.target.value })}
                        placeholder={tr("Slot Name (e.g. Main Device, Free Accessory)")}
                        className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold"
                      />
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-slate-500">{tr("Min")}</span>
                        <input
                          type="number"
                          min={0}
                          value={slot.min_qty}
                          onChange={(e) =>
                            updateSlot(sIdx, {
                              min_qty: e.target.value,
                              ...(form.pricing_mode === "fixed" ? { max_qty: e.target.value } : {}),
                            })
                          }
                          className="h-9 w-16 rounded-lg border border-slate-200 bg-white px-2 text-center font-bold"
                        />
                        <span className="font-bold text-slate-500">{tr("Max")}</span>
                        <input
                          type="number"
                          min={1}
                          value={slot.max_qty}
                          disabled={form.pricing_mode === "fixed"}
                          onChange={(e) => updateSlot(sIdx, { max_qty: e.target.value })}
                          className="h-9 w-16 rounded-lg border border-slate-200 bg-white px-2 text-center font-bold disabled:bg-slate-100"
                        />
                      </div>
                      {form.slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({ ...f, slots: f.slots.filter((_, i) => i !== sIdx) }))
                          }
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5 font-semibold">
                        <input
                          type="checkbox"
                          checked={form.pricing_mode === "fixed" ? true : slot.is_required}
                          disabled={form.pricing_mode === "fixed"}
                          onChange={(e) => updateSlot(sIdx, { is_required: e.target.checked })}
                        />
                        {tr("Required")}
                      </label>
                      <label className="inline-flex items-center gap-1.5 font-semibold">
                        <input
                          type="checkbox"
                          checked={slot.allow_duplicates}
                          onChange={(e) => updateSlot(sIdx, { allow_duplicates: e.target.checked })}
                        />
                        {tr("Allow Same Item Multiple Times")}
                      </label>
                      <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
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
                              updateSlot(sIdx, { discount_type: e.target.value as "none" | "percent" | "flat" })
                            }
                            className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold"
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
                              className="h-7 w-16 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold"
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {/* Allowed Products Picker */}
                    <div className="space-y-2">
                      <select
                        value=""
                        onChange={(e) => {
                          const pid = Number(e.target.value);
                          if (!pid || slot.items.some((it) => it.product_id === pid)) return;
                          updateSlot(sIdx, { items: [...slot.items, { product_id: pid, override_price: "" }] });
                        }}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                      >
                        <option value="">+ {tr("Add allowed product to this slot...")}</option>
                        {catalogProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {p.unit_price_formatted} ({p.added_by === "seller" ? `Seller #${p.user_id}` : "In-house"}, stock {p.current_stock})
                          </option>
                        ))}
                      </select>

                      {slot.items.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {slot.items.map((it) => {
                            const prod = productMap.get(it.product_id);
                            return (
                              <span
                                key={it.product_id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                              >
                                {prod ? `${prod.name} (${prod.unit_price_formatted})` : `#${it.product_id}`}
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
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {tr("Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="admin-accent-btn h-10 rounded-xl px-5 text-xs font-black disabled:opacity-50 cursor-pointer"
                >
                  {saving ? tr("Saving...") : editingId ? tr("Save Changes") : tr("Create Bundle")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
