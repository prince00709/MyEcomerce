"use client";

import React, { useState } from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { Button, Input, Select } from "@/components/ui/primitives";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function AdminMarketingPage() {
  const qc = useQueryClient();
  const [coupon, setCoupon] = useState({ code: "", discount: "10", discount_type: "percent" });
  const [pageForm, setPageForm] = useState({ title: "", slug: "", content: "" });

  const { data: coupons = [] } = useQuery({
    queryKey: ["admin-coupons"],
    queryFn: async () => (await apiClient.get<ApiResponse<Array<{ id: number; code: string; discount: number; discount_type: string }>>>("/admin/coupons")).data.data || [],
  });
  const { data: subscribers = [] } = useQuery({
    queryKey: ["admin-subscribers"],
    queryFn: async () => (await apiClient.get<ApiResponse<Array<{ id: number; email: string; created_at: string }>>>("/admin/subscribers")).data.data || [],
  });
  const { data: pages = [] } = useQuery({
    queryKey: ["admin-pages"],
    queryFn: async () => (await apiClient.get<ApiResponse<Array<{ id: number; title: string; slug: string }>>>("/admin/pages")).data.data || [],
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tr("Marketing, Coupons & CMS Pages")}
        subtitle={tr("Manage promotional discount coupons, newsletter subscribers, and storefront CMS pages.")}
      />
      <StatStrip
        animate
        items={[
          { label: tr("Active Coupons"), value: coupons.length },
          { label: tr("Subscribers"), value: subscribers.length, tone: "success" },
          { label: tr("CMS Pages"), value: pages.length },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
          <h2 className="text-sm font-extrabold">{tr("Active Coupons (")}{coupons.length})</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/coupons", { ...coupon, discount: Number(coupon.discount) });
                setCoupon({ code: "", discount: "10", discount_type: "percent" });
                notify.success(tr("Coupon created."));
                qc.invalidateQueries({ queryKey: ["admin-coupons"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="space-y-2"
          >
            <Input required value={coupon.code} onChange={(e) => setCoupon({ ...coupon, code: e.target.value })} placeholder={tr("Code (e.g. KSA15)")} />
            <div className="flex gap-2">
              <Input required type="number" min={1} value={coupon.discount} onChange={(e) => setCoupon({ ...coupon, discount: e.target.value })} />
              <Select value={coupon.discount_type} onChange={(e) => setCoupon({ ...coupon, discount_type: e.target.value })} className="w-28">
                <option value="percent">%</option>
                <option value="amount">{baseCurrencySymbol()}</option>
              </Select>
              <Button type="submit" size="sm">{tr("Add")}</Button>
            </div>
          </form>
          {coupons.map((c) => (
            <div key={c.id} className="flex items-center justify-between border-b border-[var(--admin-line)] pb-2 text-xs">
              <span className="font-mono font-bold text-[var(--admin-ink)]">{c.code}</span>
              <div className="flex items-center gap-2">
                <span>{c.discount} ({c.discount_type})</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.delete(`/admin/coupons/${c.id}`);
                    qc.invalidateQueries({ queryKey: ["admin-coupons"] });
                  }}
                  className="text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
          <h2 className="text-sm font-extrabold">{tr("CMS Pages (")}{pages.length})</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/pages", pageForm);
                setPageForm({ title: "", slug: "", content: "" });
                notify.success(tr("CMS Page created."));
                qc.invalidateQueries({ queryKey: ["admin-pages"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="space-y-2"
          >
            <Input required value={pageForm.title} onChange={(e) => setPageForm({ ...pageForm, title: e.target.value })} placeholder={tr("Page Title")} />
            <div className="flex gap-2">
              <Input value={pageForm.slug} onChange={(e) => setPageForm({ ...pageForm, slug: e.target.value })} placeholder={tr("slug (optional)")} />
              <Button type="submit" size="sm">{tr("Add")}</Button>
            </div>
          </form>
          {pages.map((p) => (
            <div key={p.id} className="flex justify-between border-b border-[var(--admin-line)] pb-2 text-xs">
              <span className="font-bold text-[var(--admin-ink)]">{p.title}</span>
              <span className="font-mono text-[var(--admin-muted)]">/{p.slug}</span>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
          <h2 className="text-sm font-extrabold">{tr("Newsletter Subscribers (")}{subscribers.length})</h2>
          {subscribers.slice(0, 20).map((s) => (
            <div key={s.id} className="truncate border-b border-[var(--admin-line)] pb-2 text-xs text-[var(--admin-ink)]">
              {s.email}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
