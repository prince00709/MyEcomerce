"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Plus, Send, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function RfqPage() {
  const router = useRouter();
  const { user, isArabic } = useApp();
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    company_name: user?.company_name || "",
    contact_name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    vat_number: user?.vat_number || "",
    city: user?.city || "Riyadh",
    notes: "",
  });

  const [items, setItems] = useState([
    { part_name: "", sku: "", oem_number: "", quantity: 10, target_price: "" },
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiResponse<{ reference_code: string }>>("/b2b/rfq", {
        ...form,
        items: items.map((i) => ({
          ...i,
          quantity: Number(i.quantity) || 1,
          target_price: i.target_price ? Number(i.target_price) : null,
        })),
      });
      notify.success(res.data.message);
      if (user) {
        router.push("/customer/rfqs");
      } else {
        setItems([{ part_name: "", sku: "", oem_number: "", quantity: 10, target_price: "" }]);
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container max-w-4xl space-y-6">
        <div className="rounded-2xl bg-[#111111] p-7 text-white">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--sg-red)]">
            <FileText className="h-4 w-4" />
            <span>{isArabic ? "طلب عرض سعر للجملة RFQ" : "REQUEST FOR QUOTATION (RFQ)"}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {isArabic ? "اطلب تسعيرة جملة مخصصة لقطع الغيار" : "Request Custom B2B Wholesale Pricing"}
          </h1>
          <p className="mt-1.5 text-sm text-white/70">
            {isArabic
              ? "أرسل قائمة القطع والكميات المطلوبة وسيتواصل معك فريق المبيعات بعرض سعر رسمي خلال ساعات."
              : "Submit your part list and target quantities. Our KSA wholesale desk responds with formal SAR quotes."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 sm:p-8 space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "اسم الشركة *" : "Company Name *"}</label>
              <Input required value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "اسم الشخص المسؤول *" : "Contact Person *"}</label>
              <Input required value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "الجوال *" : "Phone *"}</label>
              <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "البريد الإلكتروني *" : "Email *"}</label>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "الرقم الضريبي" : "VAT Number"}</label>
              <Input value={form.vat_number} onChange={(e) => setForm({ ...form, vat_number: e.target.value })} dir="ltr" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "المدينة" : "City"}</label>
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--sg-black)]">
                {isArabic ? "قائمة القطع المطلوبة" : "Requested Parts"}
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setItems((p) => [...p, { part_name: "", sku: "", oem_number: "", quantity: 5, target_price: "" }])}
              >
                <Plus className="h-3.5 w-3.5" />
                {isArabic ? "إضافة قطعة" : "Add Item"}
              </Button>
            </div>

            {items.map((item, idx) => (
              <div key={idx} className="grid gap-3 rounded-xl border border-[var(--sg-border)] p-3 md:grid-cols-12">
                <div className="md:col-span-4">
                  <Input
                    required
                    placeholder={isArabic ? "اسم القطعة *" : "Part Name *"}
                    value={item.part_name}
                    onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, part_name: e.target.value } : x)))}
                  />
                </div>
                <div className="md:col-span-3">
                  <Input
                    placeholder="OEM / SKU"
                    dir="ltr"
                    value={item.oem_number}
                    onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, oem_number: e.target.value } : x)))}
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    type="number"
                    min={1}
                    required
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x)))}
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    type="number"
                    step="0.01"
                    placeholder={isArabic ? "السعر المستهدف" : "Target SAR"}
                    value={item.target_price}
                    onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, target_price: e.target.value } : x)))}
                  />
                </div>
                <div className="flex items-center justify-end md:col-span-1">
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-[var(--sg-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "ملاحظات إضافية" : "Additional Notes"}</label>
            <Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>

          <Button type="submit" disabled={submitting} size="lg">
            <Send className="h-4 w-4" />
            {submitting ? "..." : isArabic ? "إرسال طلب التسعيرة" : "Submit Quotation Request"}
          </Button>
        </form>
      </div>
    </div>
  );
}
