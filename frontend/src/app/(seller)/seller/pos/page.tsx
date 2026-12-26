"use client";

import React, { useState } from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import { useQuery } from "@tanstack/react-query";
import { Plus, ShoppingBag, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface PosProduct {
  id: number;
  name: string;
  oem_number: string | null;
  unit_price: number;
  unit_price_formatted: string;
  stock: number;
}

export default function SellerPosPage() {
  const [search, setSearch] = useState("");
  const [customerName, setCustomerName] = useState("Walk-in Counter Buyer");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentType, setPaymentType] = useState("cash_on_delivery");
  const [cart, setCart] = useState<Array<{ product: PosProduct; qty: number }>>([]);
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["seller-pos-products", search],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ addon_activated: boolean; products: PosProduct[] }>>(`/seller/pos/products?search=${encodeURIComponent(search)}`)).data.data,
  });

  const addToCart = (p: PosProduct) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === p.id);
      if (idx >= 0) {
        return prev.map((i, k) => (k === idx ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const total = cart.reduce((acc, row) => acc + row.product.unit_price * row.qty, 0);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return notify.warning(tr("Add at least one item to POS cart."));
    setSubmitting(true);
    try {
      const r = await apiClient.post("/seller/pos/orders", {
        customer_name: customerName,
        customer_phone: customerPhone,
        payment_type: paymentType,
        items: cart.map((c) => ({ product_id: c.product.id, qty: c.qty })),
      });
      notify.success(`${r.data.message} (${r.data.data?.code})`);
      setCart([]);
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-extrabold">
          <ShoppingBag className="h-5 w-5 text-[var(--sg-red)]" /> {tr("Point of Sale (POS Terminal)")}</h1>
        <Badge tone={data?.addon_activated ? "success" : "warning"}>
          {data?.addon_activated ? tr("POS Addon Active") : tr("POS Ready (Enable in Admin Addons)")}
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr("Search spare part or OEM number...")} />
          <div className="grid gap-3 sm:grid-cols-2">
            {(data?.products || []).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sg-border)] bg-white p-3.5">
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold">{p.name}</div>
                  <div className="text-[11px] text-[var(--sg-muted)]">{p.unit_price_formatted} {tr("• Stock:")}{" "}{p.stock}</div>
                </div>
                <Button type="button" size="sm" onClick={() => addToCart(p)}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleCheckout} className="space-y-4 rounded-2xl border border-[var(--sg-border)] bg-white p-5 lg:col-span-5">
          <h2 className="text-sm font-extrabold">{tr("POS Counter Order (")}{cart.length})</h2>
          <Input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={tr("Customer Name")} />
          <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder={tr("Phone (optional)")} />
          <Select value={paymentType} onChange={(e) => setPaymentType(e.target.value)}>
            <option value="cash_on_delivery">{tr("Cash")}</option>
            <option value="mada_pos">{tr("Mada / Card Terminal")}</option>
            <option value="bank_transfer">{tr("Bank Transfer")}</option>
          </Select>

          <div className="divide-y divide-[var(--sg-border)] border-y border-[var(--sg-border)] py-2">
            {cart.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--sg-muted)]">{tr("Select parts from the left to add them to the counter bill.")}</p>
            ) : (
              cart.map((c) => (
                <div key={c.product.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <span className="truncate font-semibold">{c.product.name} × {c.qty}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold">{(c.product.unit_price * c.qty).toFixed(2)} {baseCurrencySymbol()}</span>
                    <button type="button" onClick={() => setCart((p) => p.filter((x) => x.product.id !== c.product.id))} className="text-red-600 cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex justify-between text-base font-black">
            <span>{tr("Total")}</span>
            <span className="text-[var(--sg-red)]">{total.toFixed(2)} {baseCurrencySymbol()}</span>
          </div>
          <Button type="submit" disabled={submitting || !cart.length} className="w-full">
            {submitting ? tr("Processing...") : tr("Complete Counter Sale")}
          </Button>
        </form>
      </div>
    </div>
  );
}
