"use client";

import React, { useState } from "react";
import { Mail, MapPin, Phone, Send } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Textarea } from "@/components/ui/primitives";

export default function ContactPage() {
  const { bootstrap, isArabic } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", content: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post("/contact", form);
      notify.success(res.data.message);
      setForm({ name: "", email: "", phone: "", content: "" });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[var(--sg-surface)] py-12">
      <div className="sg-container max-w-5xl grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-2xl bg-[#111111] p-7 text-white space-y-5">
          <h1 className="text-2xl font-extrabold">{isArabic ? "تواصل مع إيكوميرس نكست" : "Contact ecomerceNext"}</h1>
          <p className="text-sm text-white/70">
            {isArabic
              ? "فريق دعم قطع الغيار والمبيعات متواجد لخدمتكم في كافة مناطق المملكة."
              : "Our KSA parts specialists & B2B desk are ready to help with fitment, quotes, and orders."}
          </p>
          <div className="space-y-3 text-sm text-white/85">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 text-[var(--sg-red)]" />
              <span>{bootstrap?.site?.contact_address || "King Fahd Rd, Riyadh, Saudi Arabia"}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 text-[var(--sg-red)]" />
              <span dir="ltr">{bootstrap?.site?.contact_phone || "+966 11 510 8420"}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-[var(--sg-red)]" />
              <span>{bootstrap?.site?.contact_email || "sales@ecomercenext.com"}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 rounded-2xl border border-[var(--sg-border)] bg-white p-7 space-y-4">
          <h2 className="text-lg font-extrabold text-[var(--sg-black)]">
            {isArabic ? "أرسل لنا رسالة" : "Send Us a Message"}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "الاسم *" : "Name *"}</label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{isArabic ? "البريد الإلكتروني *" : "Email *"}</label>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "رقم الجوال" : "Phone"}</label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "الرسالة *" : "Message *"}</label>
            <Textarea rows={4} required value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          </div>
          <Button type="submit" disabled={submitting}>
            <Send className="h-4 w-4" />
            {submitting ? "..." : isArabic ? "إرسال الرسالة" : "Send Message"}
          </Button>
        </form>
      </div>
    </div>
  );
}
