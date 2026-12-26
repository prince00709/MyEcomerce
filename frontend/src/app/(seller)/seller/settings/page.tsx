"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerSettingsPage() {
  const { isArabic } = useApp();
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    bank_name: "",
    bank_acc_name: "",
    bank_acc_no: "",
    meta_title: "",
    meta_description: "",
  });

  const { data: shop } = useQuery({
    queryKey: ["seller-shop"],
    queryFn: async () => (await apiClient.get<ApiResponse<Record<string, string>>>("/seller/shop")).data.data,
  });

  useEffect(() => {
    if (shop) {
      setForm({
        name: shop.name || "",
        phone: shop.phone || "",
        address: shop.address || "",
        bank_name: shop.bank_name || "",
        bank_acc_name: shop.bank_acc_name || "",
        bank_acc_no: shop.bank_acc_no || "",
        meta_title: shop.meta_title || "",
        meta_description: shop.meta_description || "",
      });
    }
  }, [shop]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.put("/seller/shop", form);
      notify.success(r.data.message);
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-5">
      <h1 className="text-xl font-extrabold">{tr("Shop & Bank Payout Settings")}</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Shop Name *")}</label>
          <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Phone")}</label>
          <Input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold">{tr("Address")}</label>
          <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Bank Name")}</label>
          <Input value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Account Holder")}</label>
          <Input value={form.bank_acc_name} onChange={(e) => setForm({ ...form, bank_acc_name: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold">{tr("IBAN / Account Number")}</label>
          <Input dir="ltr" value={form.bank_acc_no} onChange={(e) => setForm({ ...form, bank_acc_no: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold">{tr("Meta Description")}</label>
          <Textarea rows={2} value={form.meta_description} onChange={(e) => setForm({ ...form, meta_description: e.target.value })} />
        </div>
      </div>
      <Button type="submit">{tr("Save Shop Settings")}</Button>
    </form>
  );
}
