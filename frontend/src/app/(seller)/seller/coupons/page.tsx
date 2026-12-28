"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import { baseCurrencyCode, baseCurrencySymbol } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerCouponRow {
  id: number;
  type: "cart_base" | "product_base" | string;
  code: string;
  discount: number;
  discount_type: "percent" | "amount" | string;
  start_date: string;
  end_date: string;
  min_buy: number;
  max_discount: number;
  product_ids: number[];
  status: boolean;
  created_at?: string;
}

interface SellerProductLite {
  id: number;
  name: string;
  thumbnail?: string | null;
  unit_price_formatted: string;
}

interface CouponFormState {
  type: "cart_base" | "product_base";
  code: string;
  discount: string;
  discount_type: "percent" | "amount";
  start_date: string;
  end_date: string;
  min_buy: string;
  max_discount: string;
  product_ids: number[];
  status: boolean;
}

function defaultDates() {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 30);
  return {
    start_date: start.toISOString().slice(0, 10),
    end_date: end.toISOString().slice(0, 10),
  };
}

function createEmptyCoupon(): CouponFormState {
  const { start_date, end_date } = defaultDates();
  return {
    type: "cart_base",
    code: "",
    discount: "10",
    discount_type: "percent",
    start_date,
    end_date,
    min_buy: "0",
    max_discount: "0",
    product_ids: [],
    status: true,
  };
}

export default function SellerCouponsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SellerCouponRow | null>(null);
  const [form, setForm] = useState<CouponFormState>(() => createEmptyCoupon());
  const [prodQuery, setProdQuery] = useState("");

  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ["seller-coupons"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerCouponRow[]>>("/seller/coupons")).data.data || [],
  });

  const { data: sellerProducts = [] } = useQuery({
    queryKey: ["seller-coupon-products"],
    staleTime: 60_000,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerProductLite[]>>("/seller/products", { params: { per_page: 50 } })).data.data || [],
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      if (scopeFilter && c.type !== scopeFilter) return false;
      if (statusFilter === "active" && !c.status) return false;
      if (statusFilter === "inactive" && c.status) return false;
      if (!q) return true;
      return c.code.toLowerCase().includes(q) || c.type.toLowerCase().includes(q);
    });
  }, [coupons, search, scopeFilter, statusFilter]);

  const activeCount = coupons.filter((c) => c.status).length;
  const cartBaseCount = coupons.filter((c) => c.type !== "product_base").length;
  const prodBaseCount = coupons.filter((c) => c.type === "product_base").length;

  const openCreate = () => {
    setEditing(null);
    setForm(createEmptyCoupon());
    setProdQuery("");
    setModalOpen(true);
  };

  const openEdit = (c: SellerCouponRow) => {
    const { start_date, end_date } = defaultDates();
    setEditing(c);
    setForm({
      type: c.type === "product_base" ? "product_base" : "cart_base",
      code: c.code,
      discount: String(c.discount),
      discount_type: c.discount_type === "amount" ? "amount" : "percent",
      start_date: c.start_date || start_date,
      end_date: c.end_date || end_date,
      min_buy: String(c.min_buy || 0),
      max_discount: String(c.max_discount || 0),
      product_ids: c.product_ids || [],
      status: Boolean(c.status),
    });
    setProdQuery("");
    setModalOpen(true);
  };

  const generateCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let suffix = "";
    for (let i = 0; i < 6; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
    setForm((f) => ({ ...f, code: `SHOP${suffix}` }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.code.trim()) throw new Error(tr("Coupon code is required"));
      if (form.type === "product_base" && form.product_ids.length === 0) {
        throw new Error(tr("Select at least one product for a product-specific coupon."));
      }
      const payload = {
        type: form.type,
        code: form.code.trim().toUpperCase(),
        discount: Number(form.discount),
        discount_type: form.discount_type,
        start_date: form.start_date,
        end_date: form.end_date,
        min_buy: Number(form.min_buy || 0),
        max_discount: Number(form.max_discount || 0),
        product_ids: form.product_ids,
        status: form.status,
      };
      return editing
        ? apiClient.put(`/seller/coupons/${editing.id}`, payload)
        : apiClient.post("/seller/coupons", payload);
    },
    onSuccess: async (res) => {
      setModalOpen(false);
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["seller-coupons"] });
      await notifySuccess(res.data?.message || tr("Coupon saved successfully."));
    },
    onError: async (err) => {
      await notifyError(getApiErrorMessage(err));
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: editing ? tr("Update coupon {code}?", { code: form.code }) : tr("Create coupon {code}?", { code: form.code }),
      text: `${form.discount}${form.discount_type === "percent" ? "%" : ` ${baseCurrencySymbol()}`} · ${form.start_date} → ${form.end_date}`,
      confirmButtonText: editing ? tr("Save Changes") : tr("Create Coupon"),
      icon: "question",
    });
    if (!ok) return;
    saveMutation.mutate();
  };

  const handleToggle = async (c: SellerCouponRow) => {
    const ok = await confirmAction({
      title: c.status ? tr("Deactivate coupon {code}?", { code: c.code }) : tr("Activate coupon {code}?", { code: c.code }),
      confirmButtonText: c.status ? tr("Deactivate") : tr("Activate"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/seller/coupons/${c.id}/toggle-status`);
      qc.invalidateQueries({ queryKey: ["seller-coupons"] });
      await notifySuccess(tr("Coupon status updated."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (c: SellerCouponRow) => {
    const ok = await confirmAction({
      title: tr("Delete coupon {code}?", { code: c.code }),
      text: tr("Shoppers will no longer be able to redeem this code."),
      confirmButtonText: tr("Delete Permanently"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/seller/coupons/${c.id}`);
      qc.invalidateQueries({ queryKey: ["seller-coupons"] });
      await notifySuccess(tr("Coupon deleted."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return void notifyError(tr("No coupons to export."));
    downloadCsv(
      `seller-coupons-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Code"), tr("Scope"), tr("Discount"), tr("Min Spend"), tr("Max Discount"), tr("Start Date"), tr("End Date"), tr("Status")],
      filtered.map((c) => [
        c.code,
        c.type === "product_base" ? "Specific Products" : "Total Order",
        `${c.discount} ${c.discount_type === "percent" ? "%" : baseCurrencyCode()}`,
        c.min_buy,
        c.max_discount,
        c.start_date,
        c.end_date,
        c.status ? "Active" : "Paused",
      ])
    );
    void notifySuccess(tr("Coupons CSV downloaded"));
  };

  const handlePrint = () => {
    if (filtered.length === 0) return void notifyError(tr("No coupons to print."));
    printTableReport({
      title: tr("Shop Coupons Report"),
      subtitle: tr("Active and scheduled promotional discount codes"),
      kpis: [
        { label: tr("Total Coupons"), value: filtered.length },
        { label: tr("Active"), value: filtered.filter((c) => c.status).length },
        { label: tr("Order-Wide"), value: filtered.filter((c) => c.type !== "product_base").length },
        { label: tr("Product-Specific"), value: filtered.filter((c) => c.type === "product_base").length },
      ],
      headers: [tr("Code"), tr("Scope"), tr("Discount"), tr("Valid Period"), tr("Status")],
      rows: filtered.map((c) => [
        c.code,
        c.type === "product_base" ? `${c.product_ids.length} products` : tr("Total Order"),
        `${c.discount}${c.discount_type === "percent" ? "%" : ` ${baseCurrencySymbol()}`}`,
        `${c.start_date || "—"} → ${c.end_date || "—"}`,
        c.status ? tr("Active") : tr("Paused"),
      ]),
    });
  };

  const selectableProducts = useMemo(() => {
    const q = prodQuery.trim().toLowerCase();
    return sellerProducts.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [sellerProducts, prodQuery]);

  if (isLoading) return <TableSkeleton rows={5} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Shop Coupons & Promotions")}
        subtitle={tr("Create order-wide or product-specific discount vouchers with full validity windows and caps.")}
        badge={`${coupons.length} ${tr("coupons")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handlePrint} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Printer className="h-3.5 w-3.5" /> {tr("Print")}
            </button>
            <button type="button" onClick={handleExportCsv} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Download className="h-3.5 w-3.5" /> {tr("CSV")}
            </button>
            <button type="button" onClick={openCreate} className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold">
              <Plus className="h-4 w-4" /> {tr("Create Coupon")}
            </button>
          </div>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Coupons"), value: coupons.length },
          { label: tr("Active Now"), value: activeCount, tone: "success" },
          { label: tr("Cart / Order Wide"), value: cartBaseCount },
          { label: tr("Product Specific"), value: prodBaseCount, tone: "warning" },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search coupon code...")}
            className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-10 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
          />
        </div>
        <select value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)} className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]">
          <option value="">{tr("All Scopes")}</option>
          <option value="cart_base">{tr("Total Order (Cart)")}</option>
          <option value="product_base">{tr("Specific Products")}</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]">
          <option value="">{tr("All Statuses")}</option>
          <option value="active">{tr("Active")}</option>
          <option value="inactive">{tr("Paused")}</option>
        </select>
        {(search || scopeFilter || statusFilter) && (
          <button type="button" onClick={() => { setSearch(""); setScopeFilter(""); setStatusFilter(""); }} className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] px-3 text-xs font-bold text-[var(--admin-muted)]">
            <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] py-14 text-center">
          <Tag className="mx-auto h-10 w-10 text-[var(--admin-muted)] opacity-45" />
          <p className="mt-2.5 text-sm font-black text-[var(--admin-ink)]">{tr("No shop coupons yet")}</p>
          <button type="button" onClick={openCreate} className="admin-accent-btn mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold">
            <Plus className="h-4 w-4" /> {tr("Create First Coupon")}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => (
            <div key={c.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 py-1 font-mono text-sm font-black text-[var(--admin-ink)]">
                    <Tag className="h-3.5 w-3.5 text-[var(--admin-accent-strong)]" />
                    {c.code}
                  </span>
                  <p className="mt-2 text-xl font-black text-[var(--admin-ink)] tabular-nums">
                    {c.discount}
                    {c.discount_type === "percent" ? `% ${tr("OFF")}` : ` ${baseCurrencySymbol()} ${tr("OFF")}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggle(c)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    c.status ? "bg-emerald-500/15 text-emerald-600" : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" /> {c.status ? tr("Active") : tr("Paused")}
                </button>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-[11px] text-[var(--admin-muted)]">
                <div className="flex justify-between">
                  <span>{tr("Scope")}</span>
                  <strong className="text-[var(--admin-ink)]">
                    {c.type === "product_base"
                      ? tr("{n} Selected Products", { n: c.product_ids.length })
                      : tr("Total Order (Cart)")}
                  </strong>
                </div>
                {c.type !== "product_base" && (
                  <div className="flex justify-between">
                    <span>{tr("Min Spend / Max Cap")}</span>
                    <strong className="text-[var(--admin-ink)] tabular-nums">
                      {c.min_buy} / {c.max_discount || tr("No cap")} {baseCurrencySymbol()}
                    </strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" /> {tr("Validity")}</span>
                  <strong className="font-mono text-[var(--admin-ink)]">
                    {c.start_date || "—"} → {c.end_date || "—"}
                  </strong>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--admin-line)] pt-3">
                <button type="button" onClick={() => openEdit(c)} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)]">
                  <Edit3 className="h-3.5 w-3.5" /> {tr("Edit")}
                </button>
                <button type="button" onClick={() => void handleDelete(c)} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT COUPON MODAL WITH LIVE PREVIEW */}
      <AdminWorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? tr("Edit Shop Coupon") : tr("Create Shop Coupon")}
        subtitle={tr("Configure discount rules, eligibility scope, and validity dates with live preview.")}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Coupon Code")} *</label>
                <div className="flex gap-1.5">
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    placeholder="SAVE20"
                    className="h-10 flex-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 font-mono text-xs font-bold uppercase text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
                  />
                  <button type="button" onClick={generateCode} title={tr("Auto Generate")} className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-xs font-bold text-[var(--admin-ink)]">
                    <Sparkles className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Coupon Scope")} *</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as "cart_base" | "product_base" }))}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
                >
                  <option value="cart_base">{tr("Total Order (Cart-Wide)")}</option>
                  <option value="product_base">{tr("Specific Shop Products")}</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Discount Value")} *</label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={form.discount}
                  onChange={(e) => setForm((f) => ({ ...f, discount: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold tabular-nums text-[var(--admin-ink)] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Discount Type")} *</label>
                <select
                  value={form.discount_type}
                  onChange={(e) => setForm((f) => ({ ...f, discount_type: e.target.value as "percent" | "amount" }))}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none"
                >
                  <option value="percent">{tr("Percentage (%)")}</option>
                  <option value="amount">{tr("Fixed Amount ({currency})", { currency: baseCurrencyCode() })}</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Start Date")} *</label>
                <input
                  type="date"
                  required
                  value={form.start_date}
                  onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("End Date")} *</label>
                <input
                  type="date"
                  required
                  value={form.end_date}
                  onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none"
                />
              </div>
            </div>

            {form.type === "cart_base" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("Minimum Order ({currency})", { currency: baseCurrencyCode() })}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.min_buy}
                    onChange={(e) => setForm((f) => ({ ...f, min_buy: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs tabular-nums text-[var(--admin-ink)] outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("Max Discount Cap ({currency})", { currency: baseCurrencyCode() })}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.max_discount}
                    onChange={(e) => setForm((f) => ({ ...f, max_discount: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs tabular-nums text-[var(--admin-ink)] outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--admin-ink)]">
                  <span>{tr("Select Eligible Products")} ({form.product_ids.length})</span>
                </div>
                <input
                  value={prodQuery}
                  onChange={(e) => setProdQuery(e.target.value)}
                  placeholder={tr("Filter your products...")}
                  className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs text-[var(--admin-ink)] outline-none"
                />
                <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                  {selectableProducts.map((p) => {
                    const checked = form.product_ids.includes(p.id);
                    return (
                      <label key={p.id} className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--admin-card)]">
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                product_ids: e.target.checked
                                  ? [...f.product_ids, p.id]
                                  : f.product_ids.filter((id) => id !== p.id),
                              }))
                            }
                            className="h-3.5 w-3.5 rounded accent-[var(--admin-accent)]"
                          />
                          <span className="truncate font-semibold text-[var(--admin-ink)]">{p.name}</span>
                        </span>
                        <span className="shrink-0 text-[10px] text-[var(--admin-muted)]">{p.unit_price_formatted}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[var(--admin-ink)]">
              <input
                type="checkbox"
                checked={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.checked }))}
                className="h-4 w-4 rounded accent-[var(--admin-accent)]"
              />
              {tr("Coupon Active Immediately")}
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-10 cursor-pointer rounded-xl border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]">
                {tr("Cancel")}
              </button>
              <button type="submit" disabled={saveMutation.isPending} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold disabled:opacity-50">
                {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editing ? tr("Save Changes") : tr("Create Coupon")}
              </button>
            </div>
          </div>

          {/* LIVE COUPON CARD PREVIEW */}
          <div className="lg:col-span-5">
            <div className="sticky top-0 space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                {tr("Live Storefront Voucher Preview")}
              </p>
              <div className="admin-card-dark relative overflow-hidden rounded-2xl border border-white/10 p-5 shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[var(--admin-accent)] px-2.5 py-0.5 text-[10px] font-black uppercase text-[var(--admin-accent-ink)]">
                    {form.type === "product_base" ? tr("Product Voucher") : tr("Order Voucher")}
                  </span>
                  <span className="text-[10px] font-bold opacity-70">
                    {form.status ? tr("ACTIVE") : tr("PAUSED")}
                  </span>
                </div>
                <p className="mt-4 text-3xl font-black tracking-tight tabular-nums">
                  {form.discount || "0"}
                  {form.discount_type === "percent" ? `% ${tr("OFF")}` : ` ${baseCurrencySymbol()}`}
                </p>
                <div className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-white/25 bg-white/10 px-3 py-2">
                  <span className="font-mono text-sm font-black tracking-wider">
                    {form.code || "YOURCODE"}
                  </span>
                  <span className="text-[10px] font-bold opacity-80">{tr("APPLY AT CHECKOUT")}</span>
                </div>
                <p className="mt-3 text-[11px] opacity-75">
                  {form.type === "product_base"
                    ? tr("Valid on {n} selected shop item(s).", { n: form.product_ids.length })
                    : Number(form.min_buy) > 0
                      ? tr("Min. spend {min} {sym}", { min: form.min_buy, sym: baseCurrencySymbol() })
                      : tr("Applies to any order from your shop.")}
                </p>
                <p className="mt-1 font-mono text-[10px] opacity-60">
                  {form.start_date} → {form.end_date}
                </p>
              </div>
            </div>
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
