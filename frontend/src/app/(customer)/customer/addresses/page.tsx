"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, MapPin, Plus, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerAddressesPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    address: "",
    country_id: "",
    state_id: "",
    city_id: "",
    postal_code: "",
    phone: "",
  });

  const { data: addresses = [] } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<
          Array<{
            id: number;
            address: string;
            country_name?: string;
            state_name?: string;
            city_name?: string;
            postal_code?: string;
            phone?: string;
            set_default: boolean;
          }>
        >
      >("/customer/addresses");
      return r.data.data || [];
    },
  });

  const { data: countries = [] } = useQuery({
    queryKey: ["geo-countries"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>("/geo/countries");
      return r.data.data || [];
    },
  });

  const { data: states = [] } = useQuery({
    queryKey: ["geo-states", form.country_id],
    enabled: Boolean(form.country_id),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/geo/countries/${form.country_id}/states`);
      return r.data.data || [];
    },
  });

  const { data: cities = [] } = useQuery({
    queryKey: ["geo-cities", form.state_id],
    enabled: Boolean(form.state_id),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(`/geo/states/${form.state_id}/cities`);
      return r.data.data || [];
    },
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post("/customer/addresses", {
        ...form,
        country_id: Number(form.country_id),
        state_id: form.state_id ? Number(form.state_id) : null,
        city_id: form.city_id ? Number(form.city_id) : null,
      });
      notify.success(r.data.message);
      setShowAdd(false);
      setForm({ address: "", country_id: "", state_id: "", city_id: "", postal_code: "", phone: "" });
      qc.invalidateQueries({ queryKey: ["customer-addresses"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "عناوين التوصيل" : "Saved Shipping Addresses"}
        </h1>
        <Button size="sm" onClick={() => setShowAdd((v) => !v)}>
          <Plus className="h-4 w-4" />
          {isArabic ? "إضافة عنوان" : "Add Address"}
        </Button>
      </div>

      {showAdd && (
        <form onSubmit={handleSave} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">{isArabic ? "العنوان *" : "Street Address *"}</label>
            <Input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "الدولة *" : "Country *"}</label>
            <Select required value={form.country_id} onChange={(e) => setForm({ ...form, country_id: e.target.value, state_id: "", city_id: "" })}>
              <option value="">Select</option>
              {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "المنطقة" : "Region / State"}</label>
            <Select value={form.state_id} disabled={!form.country_id} onChange={(e) => setForm({ ...form, state_id: e.target.value, city_id: "" })}>
              <option value="">Select</option>
              {states.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "المدينة" : "City"}</label>
            <Select value={form.city_id} disabled={!form.state_id} onChange={(e) => setForm({ ...form, city_id: e.target.value })}>
              <option value="">Select</option>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "رقم الجوال *" : "Phone *"}</label>
            <Input required dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>
              {isArabic ? "إلغاء" : "Cancel"}
            </Button>
            <Button type="submit">{isArabic ? "حفظ العنوان" : "Save Address"}</Button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {addresses.map((addr) => (
          <div key={addr.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[var(--sg-ink)]">
                <MapPin className="h-4 w-4 text-[var(--sg-red)]" />
                <span>{addr.address}</span>
              </div>
              {addr.set_default && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  {isArabic ? "افتراضي" : "Default"}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--sg-muted)]">
              {[addr.city_name, addr.state_name, addr.country_name].filter(Boolean).join(", ")}
            </p>
            {addr.phone && <p className="mt-1 font-mono text-xs">{addr.phone}</p>}

            <div className="mt-4 flex gap-2">
              {!addr.set_default && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await apiClient.post(`/customer/addresses/${addr.id}/default`);
                    notify.success(isArabic ? "تم تعيين العنوان الافتراضي" : "Default address updated");
                    qc.invalidateQueries({ queryKey: ["customer-addresses"] });
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  {isArabic ? "تعيين كافتراضي" : "Set Default"}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await apiClient.delete(`/customer/addresses/${addr.id}`);
                  notify.info(isArabic ? "تم حذف العنوان" : "Address deleted");
                  qc.invalidateQueries({ queryKey: ["customer-addresses"] });
                }}
              >
                <Trash2 className="h-3.5 w-3.5 text-red-600" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
