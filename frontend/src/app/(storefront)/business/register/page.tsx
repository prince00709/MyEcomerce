"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Building2, CheckCircle2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function B2BRegisterPage() {
  const router = useRouter();
  const { isArabic, refreshBootstrap } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    password_confirmation: "",
    company_name: "",
    commercial_registration_no: "",
    vat_number: "",
    business_type: "retailer",
    country: "",
    city: "",
    address: "",
  });

  const { data: groups = [] } = useQuery({
    queryKey: ["b2b-groups"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string; discount_percent: number; description?: string }>>>("/b2b/groups");
      return r.data.data || [];
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiResponse<{ redirect_to: string }>>("/auth/register-b2b", form);
      if (res.data.success) {
        await refreshBootstrap();
        notify.success(res.data.message);
        router.push(res.data.data.redirect_to || "/customer/dashboard");
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container max-w-4xl">
        <div className="mb-8 rounded-2xl bg-[#111111] p-7 text-white">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--sg-red)]">
            <Building2 className="h-4 w-4" />
            <span>{tr("ecomerceNext B2B PROGRAM")}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {tr("Register a B2B Wholesale Account")}
          </h1>
          <p className="mt-2 text-sm text-white/70">
            {tr("Access wholesale tier pricing, VAT-ready tax invoices, bulk SKU ordering, and dedicated account support.")}
          </p>
          {groups.length > 0 && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
              {groups.map((g) => (
                <div key={g.id} className="rounded-xl border border-white/15 bg-white/5 p-3">
                  <div className="text-xs font-bold text-white">{g.name}</div>
                  <div className="mt-1 text-lg font-extrabold text-[var(--sg-red)]">
                    {g.discount_percent}% {tr("OFF")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-xs sm:p-8 space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Company / Business Name *")}</label>
              <Input required value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Business Type *")}</label>
              <Select value={form.business_type} onChange={(e) => setForm({ ...form, business_type: e.target.value })}>
                <option value="retailer">{tr("Retail Store / Reseller")}</option>
                <option value="corporate">{tr("Corporate / Enterprise Buyer")}</option>
                <option value="wholesaler">{tr("Wholesaler")}</option>
                <option value="distributor">{tr("Distributor")}</option>
                <option value="fleet">{tr("Fleet Operator")}</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Commercial Registration No (CR) *")}</label>
              <Input required value={form.commercial_registration_no} onChange={(e) => setForm({ ...form, commercial_registration_no: e.target.value })} dir="ltr" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("VAT Number (Optional)")}</label>
              <Input value={form.vat_number} onChange={(e) => setForm({ ...form, vat_number: e.target.value })} dir="ltr" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Contact Full Name *")}</label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Business Phone *")}</label>
              <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={tr("+880 1XXX-XXXXXX")} dir="ltr" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Business Email *")}</label>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Country")}</label>
              <Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} placeholder={tr("Enter country")} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("City *")}</label>
              <Input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={tr("Enter city")} />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold">{tr("Street Address")}</label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Password *")}</label>
              <Input type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{tr("Confirm Password *")}</label>
              <Input type="password" required minLength={6} value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} />
            </div>
          </div>

          <Button type="submit" disabled={submitting} size="lg" className="w-full sm:w-auto">
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? (tr("Submitting...")) : tr("Submit B2B Application")}
          </Button>
        </form>
      </div>
    </div>
  );
}
