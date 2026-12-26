"use client";

import React, { useState } from "react";
import { baseCurrencyCode } from "@/lib/currency";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse, BrandItem, CategoryItem } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerProductsPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: "",
    category_id: "",
    brand_id: "",
    unit_price: "",
    current_stock: "10",
    sku: "",
    oem_number: "",
    part_type: "oem",
    description: "",
  });

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["seller-products", search],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<
          Array<{
            id: number;
            name: string;
            sku?: string;
            oem_number?: string;
            unit_price_formatted: string;
            current_stock: number;
            published: boolean;
            approved: boolean;
          }>
        >
      >("/seller/products", { params: { search: search || undefined } });
      return r.data.data || [];
    },
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["seller-cats"],
    queryFn: async () => (await apiClient.get<ApiResponse<CategoryItem[]>>("/categories")).data.data || [],
  });

  const { data: brands = [] } = useQuery({
    queryKey: ["seller-brands"],
    queryFn: async () => (await apiClient.get<ApiResponse<BrandItem[]>>("/brands")).data.data || [],
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post("/seller/products", {
        ...form,
        category_id: Number(form.category_id),
        brand_id: form.brand_id ? Number(form.brand_id) : null,
        unit_price: Number(form.unit_price),
        current_stock: Number(form.current_stock),
      });
      notify.success(r.data.message);
      setShowAdd(false);
      setForm({ name: "", category_id: "", brand_id: "", unit_price: "", current_stock: "10", sku: "", oem_number: "", part_type: "oem", description: "" });
      qc.invalidateQueries({ queryKey: ["seller-products"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
          {tr("Seller Products")}
        </h1>
        <div className="flex gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search part or OEM...")}
            className="w-56"
          />
          <Button size="sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus className="h-4 w-4" />
            {tr("Add Product")}
          </Button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">{tr("Part Name *")}</label>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Category *")}</label>
            <Select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              <option value="">{tr("Select")}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Brand")}</label>
            <Select value={form.brand_id} onChange={(e) => setForm({ ...form, brand_id: e.target.value })}>
              <option value="">{tr("None")}</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Unit Price ({currency}) *", { currency: baseCurrencyCode() })}</label>
            <Input type="number" step="0.01" required value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Stock Qty *")}</label>
            <Input type="number" required value={form.current_stock} onChange={(e) => setForm({ ...form, current_stock: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">SKU</label>
            <Input dir="ltr" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("OEM Number")}</label>
            <Input dir="ltr" value={form.oem_number} onChange={(e) => setForm({ ...form, oem_number: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">{tr("Description")}</label>
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>{tr("Cancel")}</Button>
            <Button type="submit">{tr("Create Product")}</Button>
          </div>
        </form>
      )}

      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--sg-border)] bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-xs text-[var(--sg-muted)]">
                <th className="p-3.5 text-start">{tr("Part")}</th>
                <th className="p-3.5 text-start">{tr("OEM / SKU")}</th>
                <th className="p-3.5 text-start">{tr("Price")}</th>
                <th className="p-3.5 text-start">{tr("Stock")}</th>
                <th className="p-3.5 text-start">{tr("Published")}</th>
                <th className="p-3.5 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b border-[var(--sg-border)]">
                  <td className="p-3.5 font-bold">{p.name}</td>
                  <td className="p-3.5 font-mono text-xs">{p.oem_number || p.sku || "—"}</td>
                  <td className="p-3.5 font-bold text-[var(--sg-red)]">{p.unit_price_formatted}</td>
                  <td className="p-3.5">{p.current_stock}</td>
                  <td className="p-3.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.post(`/seller/products/${p.id}/toggle-published`);
                        notify.success(tr("Updated"));
                        qc.invalidateQueries({ queryKey: ["seller-products"] });
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                        p.published ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {p.published ? tr("Live") : tr("Draft")}
                    </button>
                  </td>
                  <td className="p-3.5 text-end">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.delete(`/seller/products/${p.id}`);
                        notify.info(tr("Product deleted"));
                        qc.invalidateQueries({ queryKey: ["seller-products"] });
                      }}
                      className="text-red-600 hover:opacity-75 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
