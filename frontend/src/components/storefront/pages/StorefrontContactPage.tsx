"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Headphones,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Store,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { sanitizeCmsHtml } from "@/lib/sanitize-html";
import { useApp } from "@/providers/AppProviders";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import type { StorefrontCmsPageData } from "./StorefrontPolicyPage";
import { tr } from "@/lib/i18n";

const TOPICS = [
  "Order & Delivery Support",
  "Returns & Refunds Inquiry",
  "Product Information",
  "Seller Onboarding & Account",
  "Bulk / Wholesale Inquiry",
  "Other",
];

function isJsonString(val?: string | null): boolean {
  const s = (val || "").trim();
  return (s.startsWith("{") && s.endsWith("}")) || (s.startsWith("[") && s.endsWith("]"));
}

export function StorefrontContactPage({ cmsPage }: { cmsPage?: StorefrontCmsPageData | null }) {
  const { bootstrap } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", content: "" });

  const siteName = bootstrap?.site?.name || "ecomerceNext";
  const address =
    bootstrap?.localized_site?.contact_address ||
    bootstrap?.site?.contact_address ||
    tr("House 42, Road 11, Banani, Dhaka 1213, Bangladesh");
  const phone = bootstrap?.site?.contact_phone || "+880 1700-000000";
  const email = bootstrap?.site?.contact_email || "support@ecomercenext.com";

  const sanitizedIntro = useMemo(() => {
    if (!cmsPage?.content || isJsonString(cmsPage.content)) return "";
    return sanitizeCmsHtml(cmsPage.content);
  }, [cmsPage?.content]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        content: `[${topic}]\n${form.content.trim()}`,
      };
      const res = await apiClient.post("/contact", payload);
      await notifySuccess(
        tr("Message sent"),
        res.data?.message || tr("Thank you for contacting us. Our support team will respond shortly.")
      );
      setForm({ name: "", email: "", phone: "", content: "" });
      setTopic(TOPICS[0]);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900">
      {/* Header Band */}
      <div className="border-b border-slate-200/90 bg-white">
        <div className="sg-container max-w-6xl py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Link href="/" className="transition hover:text-slate-950">
              {tr("Home")}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <span className="font-semibold text-slate-800">{cmsPage?.title || tr("Contact Us")}</span>
          </nav>

          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700">
              <Headphones className="h-3.5 w-3.5 text-slate-900" />
              {tr("Customer & Seller Support")}
            </span>
            <h1 className="text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
              {cmsPage?.title || tr("Contact {siteName}", { siteName })}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              {tr("Reach our customer care, order tracking, or seller support specialists. Send a message below or use any of our direct channels.")}
            </p>
          </div>

          {/* Direct Contact Channels Row */}
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <a
              href={`tel:${phone.replace(/\s+/g, "")}`}
              className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 transition hover:border-slate-900 hover:bg-white"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
                <Phone className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-500">{tr("Phone Support")}</p>
                <p dir="ltr" className="mt-0.5 truncate text-sm font-black text-slate-950">
                  {phone}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{tr("Sat – Thu, 9:00 AM – 8:00 PM")}</p>
              </div>
            </a>

            <a
              href={`mailto:${email}`}
              className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 transition hover:border-slate-900 hover:bg-white"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
                <Mail className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-500">{tr("Email Desk")}</p>
                <p dir="ltr" className="mt-0.5 truncate text-sm font-black text-slate-950">
                  {email}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{tr("Orders, returns & partnerships")}</p>
              </div>
            </a>

            <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
                <MapPin className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-500">{tr("Head Office")}</p>
                <p className="mt-0.5 text-xs font-bold leading-relaxed text-slate-900">{address}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Contact Studio */}
      <div className="sg-container max-w-6xl py-10 sm:py-12">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Interactive Message Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-8 lg:col-span-7"
          >
            <div>
              <h2 className="text-lg font-black tracking-tight text-slate-950">
                {tr("Send Us a Message")}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {tr("Include your order number if asking about a delivery or return.")}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">{tr("Full Name *")}</label>
                <Input
                  required
                  placeholder={tr("Your name")}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">{tr("Email Address *")}</label>
                <Input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">{tr("Phone Number")}</label>
                <Input
                  dir="ltr"
                  placeholder="+880 1700-000000"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">{tr("Topic")}</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--sg-border)] bg-white px-3 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                >
                  {TOPICS.map((tItem) => (
                    <option key={tItem} value={tItem}>
                      {tr(tItem)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-800">{tr("How can we help? *")}</label>
              <Textarea
                rows={5}
                required
                placeholder={tr("Share details about your order, product question, or seller request...")}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
            </div>

            <Button
              type="submit"
              disabled={submitting}
              size="lg"
              className="w-full sm:w-auto active:scale-[0.98]"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{submitting ? tr("Sending...") : tr("Send Message")}</span>
            </Button>
          </form>

          {/* Right Rail: Self-Service Quick Links + CMS Details */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6">
              <h2 className="text-sm font-black tracking-tight text-slate-950">
                {tr("Quick Self-Service")}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {tr("Find instant answers or check your order status right away.")}
              </p>

              <div className="mt-4 space-y-2">
                {[
                  { href: "/track-your-order", icon: Package, label: tr("Track Your Order"), hint: tr("Check real-time shipment status") },
                  { href: "/return-policy", icon: RotateCcw, label: tr("Return Policy"), hint: tr("Eligibility and return guidelines") },
                  { href: "/support-policy", icon: ShieldCheck, label: tr("Support Policy"), hint: tr("Service hours & response guidance") },
                  { href: "/seller/register", icon: Store, label: tr("Become a Seller"), hint: tr("Open your verified vendor storefront") },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 transition hover:border-slate-900 hover:bg-white"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200/80">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-slate-950">{link.label}</p>
                          <p className="truncate text-[11px] text-slate-500">{link.hint}</p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                    </Link>
                  );
                })}
              </div>
            </div>

            {sanitizedIntro && (
              <div className="rounded-3xl border border-slate-200/90 bg-white p-6">
                <div className="mb-3 flex items-center gap-2 text-xs font-black text-slate-950">
                  <Clock className="h-4 w-4 text-slate-700" />
                  <span>{tr("Additional Support Notes")}</span>
                </div>
                <div
                  className="prose prose-xs max-w-none text-slate-600 prose-headings:text-slate-900 prose-a:text-indigo-600"
                  dangerouslySetInnerHTML={{ __html: sanitizedIntro }}
                />
              </div>
            )}
          </div>

          {/* Optional Map Embed */}
          {bootstrap?.integrations?.google_map && (
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white lg:col-span-12">
              <iframe
                title={tr("Store Location")}
                src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(
                  bootstrap.integrations.google_map
                )}&q=${encodeURIComponent(address)}`}
                className="h-80 w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
