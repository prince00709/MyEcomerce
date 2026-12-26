"use client";

import React, { useState } from "react";
import { baseCurrencySymbol, baseCurrencyCode } from "@/lib/currency";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerCouponsPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const [form, setForm] = useState({ code: "", discount: "10", discount_type: "percent" });

  const { data: coupons = [] } = useQuery({
    queryKey: ["seller-coupons"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Array<{ id: number; code: string; discount: number; discount_type: string }>>>("/seller/coupons")).data.data || [],
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post("/seller/coupons", {
        ...form,
        discount: Number(form.discount),
      });
      notify.success(r.data.message);
      setForm({ code: "", discount: "10", discount_type: "percent" });
      qc.invalidateQueries({ queryKey: ["seller-coupons"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold">{tr("Shop Coupons")}</h1>

      <form onSubmit={handleCreate} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 grid gap-3 sm:grid-cols-4">
        <Input required placeholder={tr("CODE2026")} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        <Input type="number" required placeholder={tr("Discount")} value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} />
        <Select value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })}>
          <option value="percent">{tr("Percent (%)")}</option>
          <option value="amount">{tr("Fixed ({currency})", { currency: baseCurrencyCode() })}</option>
        </Select>
        <Button type="submit">
          <Plus className="h-4 w-4" />
          {tr("Add Coupon")}</Button>
      </form>

      <div className="space-y-2.5">
        {coupons.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-xl border border-[var(--sg-border)] bg-white p-4">
            <div>
              <span className="font-mono text-sm font-extrabold text-[var(--sg-red)]">{c.code}</span>
              <span className="ms-3 text-xs text-[var(--sg-muted)]">
                {c.discount} {c.discount_type === "percent" ? "%" : baseCurrencySymbol()}
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiClient.delete(`/seller/coupons/${c.id}`);
                notify.info(tr("Coupon deleted"));
                qc.invalidateQueries({ queryKey: ["seller-coupons"] });
              }}
              className="text-red-600 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
