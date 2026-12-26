"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { User } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { ProfileSkeleton } from "@/components/skeletons";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerProfilePage() {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    bank_name: "",
    bank_acc_name: "",
    bank_acc_no: "",
    bank_routing_no: "",
  });

  const { data, isLoading } = useQuery({
    queryKey: ["seller-profile"],
    queryFn: async () => (await apiClient.get<ApiResponse<typeof form & { email?: string }>>("/seller/profile")).data.data,
  });

  useEffect(() => {
    if (data) {
      setForm({
        name: data.name || "",
        phone: data.phone || "",
        bank_name: data.bank_name || "",
        bank_acc_name: data.bank_acc_name || "",
        bank_acc_no: data.bank_acc_no || "",
        bank_routing_no: data.bank_routing_no || "",
      });
    }
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await apiClient.put("/seller/profile", form);
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["seller-profile"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <ProfileSkeleton />;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="flex items-center gap-2 text-xl font-extrabold">
        <User className="h-5 w-5 text-[var(--sg-red)]" /> {tr("Seller Account & Bank Payout Info")}</h1>

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Full Name *")}</label>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Phone")}</label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Bank Name")}</label>
            <Input value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} placeholder={tr("Al Rajhi Bank / SNB")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Account Holder Name")}</label>
            <Input value={form.bank_acc_name} onChange={(e) => setForm({ ...form, bank_acc_name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("IBAN / Account Number")}</label>
            <Input value={form.bank_acc_no} onChange={(e) => setForm({ ...form, bank_acc_no: e.target.value })} placeholder="SA..." />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("SWIFT / Routing Code")}</label>
            <Input value={form.bank_routing_no} onChange={(e) => setForm({ ...form, bank_routing_no: e.target.value })} />
          </div>
        </div>
        <Button type="submit" disabled={saving}>{saving ? tr("Saving...") : tr("Save Profile & Bank Details")}</Button>
      </form>
    </div>
  );
}
