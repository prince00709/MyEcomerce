"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { FormSkeleton } from "@/components/skeletons";
import { Badge, Button, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerVerificationPage() {
  const qc = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    company_name: "",
    cr_number: "",
    vat_number: "",
    phone: "",
    address: "",
    notes: "",
  });

  const { data, isLoading } = useQuery({
    queryKey: ["seller-verification"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ verification_status: boolean; shop_name?: string; verification_info?: Array<{ label: string; value: string }> }>>("/seller/verification")).data.data,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const r = await apiClient.post("/seller/verification", form);
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["seller-verification"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <FormSkeleton fields={6} />;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-extrabold">
          <ShieldCheck className="h-5 w-5 text-[var(--sg-red)]" /> {tr("Shop Verification & KYC")}</h1>
        <Badge tone={data?.verification_status ? "success" : "warning"}>
          {data?.verification_status ? tr("Verified Vendor") : tr("Verification Pending")}
        </Badge>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Legal Company / Shop Name *")}</label>
            <Input required value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} placeholder={data?.shop_name || tr("Riyadh Parts LLC")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Commercial Registration (CR) *")}</label>
            <Input required value={form.cr_number} onChange={(e) => setForm({ ...form, cr_number: e.target.value })} placeholder="1010XXXXXX" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("ZATCA VAT Number")}</label>
            <Input value={form.vat_number} onChange={(e) => setForm({ ...form, vat_number: e.target.value })} placeholder="3XXXXXXXXXXXXXX" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Official Phone *")}</label>
            <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={tr("+966 5X XXX XXXX")} />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Registered Warehouse Address *")}</label>
          <Textarea required rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Additional Notes")}</label>
          <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <Button type="submit" disabled={submitting}>{submitting ? tr("Submitting...") : tr("Submit Verification Details")}</Button>
      </form>
    </div>
  );
}
