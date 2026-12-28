"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Box,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { printTableReport } from "@/lib/export-print";
import { baseCurrencyCode, baseCurrencySymbol } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

interface PosProduct {
  id: number;
  name: string;
  sku?: string | null;
  category_name?: string;
  unit_price: number;
  unit_price_formatted: string;
  stock: number;
  thumbnail?: string | null;
}

interface CompletedReceipt {
  id: number;
  code: string;
  date: string;
  customer_name: string;
  customer_phone?: string;
  payment_type: string;
  subtotal_formatted: string;
  discount_formatted: string;
  shipping_formatted: string;
  grand_total_formatted: string;
  items: Array<{ product_name: string; qty: number; unit_price_formatted: string; line_total_formatted: string }>;
}

export default function SellerPosPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [customerName, setCustomerName] = useState("Walk-in Counter Buyer");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [paymentType, setPaymentType] = useState("cash");
  const [discount, setDiscount] = useState("0");
  const [shipping, setShipping] = useState("0");
  const [notes, setNotes] = useState("");
  const [cart, setCart] = useState<Array<{ product: PosProduct; qty: number }>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<CompletedReceipt | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["seller-pos-products", search],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ addon_activated: boolean; products: PosProduct[] }>>("/seller/pos/products", {
        params: { search: search.trim() || undefined },
      })).data.data,
    placeholderData: (prev) => prev,
  });

  const products = data?.products || [];

  const categories = useMemo(() => {
    const names = Array.from(new Set(products.map((p) => p.category_name || "General")));
    return ["all", ...names];
  }, [products]);

  const visibleProducts = useMemo(() => {
    if (activeCategory === "all") return products;
    return products.filter((p) => (p.category_name || "General") === activeCategory);
  }, [products, activeCategory]);

  const addToCart = (p: PosProduct) => {
    if (p.stock <= 0) {
      void notifyError(tr("This product is currently out of stock."));
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === p.id);
      if (idx >= 0) {
        const nextQty = Math.min(p.stock, prev[idx].qty + 1);
        return prev.map((i, k) => (k === idx ? { ...i, qty: nextQty } : i));
      }
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((row) => {
          if (row.product.id !== productId) return row;
          const next = Math.min(row.product.stock, row.qty + delta);
          return next <= 0 ? null : { ...row, qty: next };
        })
        .filter((r): r is { product: PosProduct; qty: number } => Boolean(r))
    );
  };

  const subtotal = cart.reduce((acc, row) => acc + row.product.unit_price * row.qty, 0);
  const discountNum = Math.max(0, Number(discount) || 0);
  const shippingNum = Math.max(0, Number(shipping) || 0);
  const grandTotal = Math.max(0, subtotal - discountNum + shippingNum);

  const printPosReceipt = (rec: CompletedReceipt) => {
    printTableReport({
      title: `${tr("POS Sales Receipt")} — #${rec.code}`,
      subtitle: `${rec.customer_name}${rec.customer_phone ? ` · ${rec.customer_phone}` : ""}`,
      meta: [
        { label: tr("Date"), value: rec.date },
        { label: tr("Payment"), value: formatStatusLabel(rec.payment_type) },
      ],
      kpis: [
        { label: tr("Subtotal"), value: rec.subtotal_formatted },
        { label: tr("Discount"), value: rec.discount_formatted },
        { label: tr("Shipping"), value: rec.shipping_formatted },
        { label: tr("Paid Total"), value: rec.grand_total_formatted },
      ],
      headers: [tr("Product"), tr("Unit Price"), tr("Qty"), tr("Line Total")],
      rows: rec.items.map((it) => [it.product_name, it.unit_price_formatted, it.qty, it.line_total_formatted]),
    });
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) {
      await notifyError(tr("Add at least one product to the counter bill."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Complete POS Counter Sale?"),
      text: `${customerName} · ${cart.reduce((s, r) => s + r.qty, 0)} ${tr("item(s)")} · ${grandTotal.toFixed(2)} ${baseCurrencySymbol()}`,
      confirmButtonText: tr("Confirm & Issue Receipt"),
      icon: "question",
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      const r = await apiClient.post<ApiResponse<CompletedReceipt>>("/seller/pos/orders", {
        customer_name: customerName.trim() || "Walk-in Buyer",
        customer_phone: customerPhone.trim() || null,
        customer_email: customerEmail.trim() || null,
        payment_type: paymentType,
        discount: discountNum,
        shipping: shippingNum,
        notes: notes.trim() || null,
        items: cart.map((c) => ({ product_id: c.product.id, qty: c.qty })),
      });
      setLastReceipt(r.data.data);
      setCart([]);
      setDiscount("0");
      setShipping("0");
      setNotes("");
      qc.invalidateQueries({ queryKey: ["seller-pos-products"] });
      qc.invalidateQueries({ queryKey: ["seller-orders"] });
      qc.invalidateQueries({ queryKey: ["seller-dashboard"] });
      await notifySuccess(tr("Counter sale #{code} completed!", { code: r.data.data?.code || "" }));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Point of Sale (POS Terminal)")}
        subtitle={tr("Ring up walk-in or counter customers with live inventory sync and instant printable receipts.")}
        badge={data?.addon_activated ? tr("POS Active") : tr("Counter Ready")}
        actions={
          lastReceipt ? (
            <button
              type="button"
              onClick={() => printPosReceipt(lastReceipt)}
              className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
            >
              <Printer className="h-4 w-4" /> {tr("Print Last Receipt")} (#{lastReceipt.code})
            </button>
          ) : null
        }
      />

      {lastReceipt && (
        <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
          <div className="flex items-center gap-2.5 text-emerald-700">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-extrabold">
                {tr("Last Sale Completed:")} <span className="font-mono">#{lastReceipt.code}</span> · {lastReceipt.grand_total_formatted}
              </p>
              <p className="text-[11px] opacity-80">{lastReceipt.customer_name} · {lastReceipt.date}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => printPosReceipt(lastReceipt)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
          >
            <Printer className="h-3.5 w-3.5" /> {tr("Print Receipt")}
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: CATALOG GRID */}
        <div className="space-y-3 lg:col-span-7">
          <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search products by name, SKU, or barcode...")}
                className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-10 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    activeCategory === cat
                      ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                      : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {cat === "all" ? tr("All Categories") : cat}
                </button>
              ))}
            </div>
          </div>

          {visibleProducts.length === 0 ? (
            <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] py-12 text-center text-xs text-[var(--admin-muted)]">
              {tr("No published products found for POS.")}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {visibleProducts.map((p) => {
                const inCart = cart.find((c) => c.product.id === p.id);
                return (
                  <div
                    key={p.id}
                    className={`admin-card flex items-center gap-3 rounded-2xl border p-3 transition ${
                      inCart
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/30"
                        : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                    }`}
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                      {p.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.thumbnail} alt={p.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--admin-muted)]">
                          <Box className="h-5 w-5 opacity-45" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[var(--admin-ink)]">{p.name}</p>
                      <p className="mt-0.5 text-[11px] font-black text-[var(--admin-ink)] tabular-nums">
                        {p.unit_price_formatted}
                      </p>
                      <p className={`text-[10px] font-bold ${p.stock <= 0 ? "text-rose-600" : "text-[var(--admin-muted)]"}`}>
                        {p.stock <= 0 ? tr("Out of stock") : `${p.stock} ${tr("in stock")}`}
                        {p.sku ? ` · ${p.sku}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => addToCart(p)}
                      className="admin-accent-btn inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:opacity-40"
                      title={tr("Add to Counter Cart")}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: COUNTER CART & CHECKOUT */}
        <form onSubmit={handleCheckout} className="admin-card h-fit space-y-4 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:sticky lg:top-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-black text-[var(--admin-ink)]">
              <ShoppingBag className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              {tr("Counter Bill")} ({cart.reduce((s, r) => s + r.qty, 0)})
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmAction({ title: tr("Clear POS cart?"), confirmButtonText: tr("Clear"), icon: "warning", danger: true });
                  if (ok) setCart([]);
                }}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline"
              >
                <RotateCcw className="h-3 w-3" /> {tr("Clear")}
              </button>
            )}
          </div>

          {/* Buyer Details */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Customer Name")} *</label>
              <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Phone")}</label>
              <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+880..." className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Email")}</label>
              <input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="optional" className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Payment Method")}</label>
              <select value={paymentType} onChange={(e) => setPaymentType(e.target.value)} className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]">
                <option value="cash">{tr("Cash Payment")}</option>
                <option value="card_terminal">{tr("Card / POS Terminal")}</option>
                <option value="mobile_banking">{tr("Mobile Banking (bKash / Nagad)")}</option>
                <option value="bank_transfer">{tr("Bank Transfer")}</option>
              </select>
            </div>
          </div>

          {/* Cart Items */}
          <div className="max-h-56 divide-y divide-[var(--admin-line)] overflow-y-auto rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 px-3">
            {cart.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--admin-muted)]">
                {tr("Select products on the left to build the counter order.")}
              </p>
            ) : (
              cart.map((c) => (
                <div key={c.product.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-[var(--admin-ink)]">{c.product.name}</p>
                    <p className="text-[10px] text-[var(--admin-muted)] tabular-nums">
                      {c.product.unit_price.toFixed(2)} × {c.qty} = <strong>{(c.product.unit_price * c.qty).toFixed(2)} {baseCurrencySymbol()}</strong>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" onClick={() => updateQty(c.product.id, -1)} className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)]">
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">{c.qty}</span>
                    <button type="button" onClick={() => updateQty(c.product.id, 1)} className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)]">
                      <Plus className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => setCart((p) => p.filter((x) => x.product.id !== c.product.id))} className="ms-1 text-rose-600 cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discount / Shipping / Notes */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                {tr("Discount ({currency})", { currency: baseCurrencyCode() })}
              </label>
              <input type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs tabular-nums text-[var(--admin-ink)]" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                {tr("Shipping ({currency})", { currency: baseCurrencyCode() })}
              </label>
              <input type="number" min={0} step="0.01" value={shipping} onChange={(e) => setShipping(e.target.value)} className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs tabular-nums text-[var(--admin-ink)]" />
            </div>
            <div className="col-span-2">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tr("Order note (optional)...")} className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)]" />
            </div>
          </div>

          {/* Summary */}
          <div className="space-y-1 border-t border-[var(--admin-line)] pt-3 text-xs">
            <div className="flex justify-between text-[var(--admin-muted)]"><span>{tr("Subtotal")}</span><span className="tabular-nums">{subtotal.toFixed(2)} {baseCurrencySymbol()}</span></div>
            {discountNum > 0 && <div className="flex justify-between text-emerald-600"><span>{tr("Discount")}</span><span className="tabular-nums">-{discountNum.toFixed(2)} {baseCurrencySymbol()}</span></div>}
            {shippingNum > 0 && <div className="flex justify-between text-[var(--admin-muted)]"><span>{tr("Shipping")}</span><span className="tabular-nums">+{shippingNum.toFixed(2)} {baseCurrencySymbol()}</span></div>}
            <div className="flex justify-between pt-1 text-base font-black text-[var(--admin-ink)]">
              <span>{tr("Payable Total")}</span>
              <span className="tabular-nums">{grandTotal.toFixed(2)} {baseCurrencySymbol()}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="admin-accent-btn inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-extrabold disabled:opacity-45"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingBag className="h-4 w-4" />}
            {submitting ? tr("Processing Sale...") : tr("Complete Counter Sale")}
          </button>
        </form>
      </div>
    </div>
  );
}
