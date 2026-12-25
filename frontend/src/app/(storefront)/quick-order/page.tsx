"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

interface LookupResult {
  found: boolean;
  name?: string;
  brand?: string;
  sku?: string;
  oem_number?: string;
  stock_qty?: number;
  unit_price_formatted?: string;
  line_total_formatted?: string;
  message?: string;
}

interface QuickRow {
  code: string;
  qty: number;
  lookup?: LookupResult | null;
}

export default function QuickOrderPage() {
  const router = useRouter();
  const { isArabic } = useApp();
  const fetchCart = useCartStore((s) => s.fetchCart);

  const [rows, setRows] = useState<QuickRow[]>([
    { code: "", qty: 1, lookup: null },
    { code: "", qty: 1, lookup: null },
    { code: "", qty: 1, lookup: null },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const { data: samples = [] } = useQuery({
    queryKey: ["quick-order-samples"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ product_id: number; name: string; sku: string; oem_number?: string; price_formatted: string }>>>("/b2b/quick-order/samples");
      return r.data.data || [];
    },
  });

  const lookupRow = async (index: number, code: string, qty: number) => {
    if (!code.trim()) return;
    try {
      const res = await apiClient.get<ApiResponse<LookupResult>>(
        `/b2b/quick-order/lookup?code=${encodeURIComponent(code.trim())}&qty=${qty}`
      );
      setRows((prev) => prev.map((r, i) => (i === index ? { ...r, lookup: res.data.data } : r)));
    } catch {
      // ignore
    }
  };

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = rows.filter((r) => r.code.trim() !== "").map((r) => ({ code: r.code.trim(), qty: r.qty }));
    if (valid.length === 0) {
      notify.warning(isArabic ? "أدخل رقم SKU أو OEM واحد على الأقل" : "Enter at least one SKU or OEM part number");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiResponse<{ added: number; skipped: string[] }>>("/b2b/quick-order/add-bulk", {
        items: valid,
      });
      await fetchCart();
      notify.success(res.data.message);
      if (res.data.data.added > 0) {
        router.push("/cart");
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container max-w-5xl space-y-6">
        <div className="rounded-2xl bg-[#111111] p-7 text-white">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--sg-red)]">
            <FileSpreadsheet className="h-4 w-4" />
            <span>{isArabic ? "الطلب السريع برقم القطعة" : "QUICK ORDER BY SKU / OEM"}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {isArabic ? "أضف عشرات القطع للسلة في ثوانٍ" : "Bulk Add Auto Parts by OEM or SKU"}
          </h1>
          <p className="mt-1.5 text-sm text-white/70">
            {isArabic
              ? "أدخل أرقام OEM أو SKU والكميات للتحقق الفوري من المخزون وأسعار الجملة."
              : "Enter OEM numbers or SKUs with quantities for live stock validation and tiered wholesale pricing."}
          </p>
        </div>

        <form onSubmit={handleBulkAdd} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
          <div className="space-y-3">
            {rows.map((row, idx) => (
              <div key={idx} className="grid items-center gap-3 rounded-xl border border-[var(--sg-border)] p-3 md:grid-cols-12">
                <div className="md:col-span-4">
                  <Input
                    value={row.code}
                    dir="ltr"
                    placeholder="OEM / SKU (e.g. 04465-33471)"
                    onChange={(e) => {
                      const val = e.target.value;
                      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, code: val } : r)));
                    }}
                    onBlur={() => lookupRow(idx, row.code, row.qty)}
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    type="number"
                    min={1}
                    value={row.qty}
                    onChange={(e) => {
                      const qty = Math.max(1, Number(e.target.value) || 1);
                      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, qty } : r)));
                      if (row.code.trim()) lookupRow(idx, row.code, qty);
                    }}
                  />
                </div>
                <div className="md:col-span-5 text-xs">
                  {row.lookup ? (
                    row.lookup.found ? (
                      <div>
                        <div className="font-bold text-[var(--sg-ink)]">{row.lookup.name}</div>
                        <div className="text-[var(--sg-muted)]">
                          {row.lookup.unit_price_formatted} × {row.qty} ={" "}
                          <strong className="text-emerald-700">{row.lookup.line_total_formatted}</strong> (Stock: {row.lookup.stock_qty})
                        </div>
                      </div>
                    ) : (
                      <span className="font-semibold text-red-600">{row.lookup.message || "Part not found"}</span>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => lookupRow(idx, row.code, row.qty)}
                      className="inline-flex items-center gap-1 font-bold text-[var(--sg-red)] hover:underline cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5" />
                      {isArabic ? "تحقق من السعر" : "Check Stock & Price"}
                    </button>
                  )}
                </div>
                <div className="flex justify-end md:col-span-1">
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-[var(--sg-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRows((prev) => [...prev, { code: "", qty: 1, lookup: null }])}
            >
              <Plus className="h-4 w-4" />
              {isArabic ? "إضافة سطر جديد" : "Add Row"}
            </Button>

            <Button type="submit" disabled={submitting} size="lg">
              <ShoppingCart className="h-4 w-4" />
              {submitting ? "..." : isArabic ? "إضافة جميع القطع للسلة" : "Add All to Cart"}
            </Button>
          </div>
        </form>

        {samples.length > 0 && (
          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
            <h2 className="mb-3 text-sm font-extrabold text-[var(--sg-black)]">
              {isArabic ? "أمثلة لأرقام قطع متوفرة الآن (اضغط للتعبئة)" : "Live In-Stock Reference Codes (Click to Fill)"}
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {samples.map((s) => {
                const refCode = s.oem_number || s.sku;
                return (
                  <button
                    key={s.product_id}
                    type="button"
                    onClick={() => {
                      if (!refCode) return;
                      const emptyIdx = rows.findIndex((r) => !r.code.trim());
                      const targetIdx = emptyIdx >= 0 ? emptyIdx : rows.length;
                      if (emptyIdx >= 0) {
                        setRows((prev) => prev.map((r, i) => (i === targetIdx ? { ...r, code: refCode } : r)));
                      } else {
                        setRows((prev) => [...prev, { code: refCode, qty: 1, lookup: null }]);
                      }
                      lookupRow(targetIdx, refCode, 1);
                    }}
                    className="flex items-center justify-between rounded-xl border border-[var(--sg-border)] p-3 text-start hover:border-[var(--sg-red)] transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-extrabold text-[var(--sg-red)]">{refCode}</div>
                      <div className="truncate text-xs text-[var(--sg-ink)]">{s.name}</div>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-[var(--sg-black)]">{s.price_formatted}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
