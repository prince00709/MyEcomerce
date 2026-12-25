"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, ShieldCheck, Store, Truck } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Textarea } from "@/components/ui/primitives";

export default function SellerRegisterPage() {
  const router = useRouter();
  const { isArabic } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    password_confirmation: "",
    shop_name: "",
    address: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post("/shops/register", form);
      notify.success(res.data.message || "Seller account registered!");
      router.push("/login?redirect=/seller/dashboard");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-12">
      <div className="sg-container max-w-5xl">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--sg-red)]">
              <Store className="h-3.5 w-3.5" />
              <span>{isArabic ? "انضم كمورد معتمد" : "Verified Vendor Network"}</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight text-[var(--sg-black)]">
              {isArabic ? "افتح متجر قطع غيار على إيكوميرس نكست" : "Sell Auto Parts Across Saudi Arabia"}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--sg-muted)]">
              {isArabic
                ? "صل إلى آلاف الورش والأساطيل ومتاجر التجزئة في الرياض وجدة والدمام مع تسوية فواتير منظمة وإدارة مخزون متكاملة."
                : "Reach verified workshops, commercial fleets, and retail buyers across Riyadh, Jeddah, and Dammam with centralized inventory, OEM fitment matching, and automated payouts."}
            </p>
            <div className="space-y-3 rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              {[
                { icon: <ShieldCheck className="h-4 w-4 text-[var(--sg-red)]" />, text: isArabic ? "حساب مورد معتمد ولوحة تحكم شاملة" : "Dedicated Seller Center & Live Analytics" },
                { icon: <Truck className="h-4 w-4 text-[var(--sg-red)]" />, text: isArabic ? "دعم الطلبات بالجملة وطلبات التسعير RFQ" : "B2B Wholesale Tiers & RFQ Lead Routing" },
                { icon: <CheckCircle2 className="h-4 w-4 text-[var(--sg-red)]" />, text: isArabic ? "توثيق فوري وسحب أرباح شفاف" : "Transparent Commission & Scheduled Payouts" },
              ].map((b, i) => (
                <div key={i} className="flex items-center gap-3 text-xs font-bold text-[var(--sg-ink)]">
                  {b.icon}
                  <span>{b.text}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
            <h2 className="text-lg font-extrabold text-[var(--sg-black)]">
              {isArabic ? "بيانات المورد والمتجر" : "Seller & Shop Registration"}
            </h2>
            <p className="mt-1 text-xs text-[var(--sg-muted)]">
              {isArabic ? "أكمل الحقول التالية لإنشاء متجرك على المنصة." : "Complete the details below to launch your ecomerceNext storefront."}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">{isArabic ? "الاسم الكامل" : "Full Name *"}</label>
                  <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Abdullah Al-Harbi" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">{isArabic ? "اسم المتجر / الشركة" : "Shop / Company Name *"}</label>
                  <Input required value={form.shop_name} onChange={(e) => setForm({ ...form, shop_name: e.target.value })} placeholder="Riyadh Genuine Parts Co." />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">{isArabic ? "البريد الإلكتروني" : "Business Email *"}</label>
                  <Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="sales@company.sa" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">{isArabic ? "رقم الجوال" : "Phone Number"}</label>
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+966 5X XXX XXXX" />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">{isArabic ? "عنوان المستودع / المتجر" : "Shop / Warehouse Address *"}</label>
                <Textarea required rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Old Industrial Area, Riyadh, Saudi Arabia" />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">{isArabic ? "كلمة المرور" : "Password *"}</label>
                  <Input required type="password" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">{isArabic ? "تأكيد كلمة المرور" : "Confirm Password *"}</label>
                  <Input required type="password" minLength={6} value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Link href="/login" className="text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-red)]">
                  {isArabic ? "لديك حساب مورد بالفعل؟ تسجيل الدخول" : "Already a seller? Sign in"}
                </Link>
                <Button type="submit" disabled={submitting}>
                  <span>{submitting ? (isArabic ? "جارٍ التسجيل..." : "Creating Shop...") : (isArabic ? "تسجيل المتجر" : "Create Seller Account")}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
