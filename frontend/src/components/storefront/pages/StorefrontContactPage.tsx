"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  ExternalLink,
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
import type { StorefrontCmsPageData } from "./StorefrontPolicyPage";
import { StorefrontCmsShell } from "./StorefrontCmsShell";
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

interface FormErrors {
  name?: string;
  email?: string;
  content?: string;
}

export function StorefrontContactPage({ cmsPage }: { cmsPage?: StorefrontCmsPageData | null }) {
  const { bootstrap } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", content: "" });
  const [errors, setErrors] = useState<FormErrors>({});

  const siteName = bootstrap?.site?.name || "ecomerceNext";
  const rawAddress = (
    bootstrap?.localized_site?.contact_address ||
    bootstrap?.site?.contact_address ||
    ""
  ).trim();
  const phone = (bootstrap?.site?.contact_phone || "").trim();
  const email = (bootstrap?.site?.contact_email || "").trim();

  const sanitizedIntro = useMemo(() => {
    if (!cmsPage?.content || isJsonString(cmsPage.content)) return "";
    return sanitizeCmsHtml(cmsPage.content);
  }, [cmsPage?.content]);

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (form.name.trim().length < 2) {
      next.name = tr("Please enter your full name (at least 2 characters).");
    }
    const emailVal = form.email.trim();
    if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      next.email = tr("Please enter a valid email address.");
    }
    if (form.content.trim().length < 10) {
      next.content = tr("Please enter a message of at least 10 characters so our team can assist you.");
    }
    return next;
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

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
      setErrors({});
      setTopic(TOPICS[0]);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const mapEmbedUrl = rawAddress
    ? `https://maps.google.com/maps?q=${encodeURIComponent(rawAddress)}&t=&z=14&ie=UTF8&iwloc=&output=embed`
    : null;
  const mapOpenUrl = rawAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(rawAddress)}`
    : null;

  return (
    <StorefrontCmsShell
      slug="contact-us"
      title={cmsPage?.title || tr("Contact {siteName}", { siteName })}
      subtitle={
        cmsPage?.meta_description ||
        tr("Reach our customer care, order tracking, or seller support specialists. Send a message below or use any of our direct store channels.")
      }
      bannerUrl={cmsPage?.style_config?.banner_url}
      customHeaderColor={cmsPage?.style_config?.header_color}
      animationsEnabled={cmsPage?.style_config?.animations_enabled !== false}
      containerWidth={cmsPage?.style_config?.layout_width || "standard"}
    >
      <div className="space-y-8">
        {/* Store Contact Info Cards (from Store Settings) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {phone && (
            <div className="cms-card-interactive group flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-xs"
                  style={{ background: "var(--cms-accent)" }}
                >
                  <Phone className="h-5 w-5" />
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy("phone", phone)}
                  aria-label={tr("Copy phone number")}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition hover:border-slate-400 hover:text-slate-900 cursor-pointer"
                >
                  {copiedField === "phone" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="mt-4">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {tr("Call Support")}
                </p>
                <a
                  href={`tel:${phone.replace(/\s+/g, "")}`}
                  dir="ltr"
                  className="mt-1 block truncate text-sm font-extrabold text-slate-900 hover:underline"
                >
                  {phone}
                </a>
              </div>
            </div>
          )}

          {email && (
            <div className="cms-card-interactive group flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-xs"
                  style={{ background: "var(--cms-accent)" }}
                >
                  <Mail className="h-5 w-5" />
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy("email", email)}
                  aria-label={tr("Copy email address")}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition hover:border-slate-400 hover:text-slate-900 cursor-pointer"
                >
                  {copiedField === "email" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="mt-4">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {tr("Email Us")}
                </p>
                <a
                  href={`mailto:${email}`}
                  dir="ltr"
                  className="mt-1 block truncate text-sm font-extrabold text-slate-900 hover:underline"
                >
                  {email}
                </a>
              </div>
            </div>
          )}

          {rawAddress && (
            <div className="cms-card-interactive group flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-xs"
                  style={{ background: "var(--cms-accent)" }}
                >
                  <MapPin className="h-5 w-5" />
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy("address", rawAddress)}
                  aria-label={tr("Copy office address")}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition hover:border-slate-400 hover:text-slate-900 cursor-pointer"
                >
                  {copiedField === "address" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="mt-4">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  {tr("Store Address")}
                </p>
                <p className="mt-1 line-clamp-2 text-xs font-bold leading-relaxed text-slate-800">
                  {rawAddress}
                </p>
              </div>
            </div>
          )}

          <div className="cms-card-interactive flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-xs"
              style={{ background: "var(--cms-accent)" }}
            >
              <Clock className="h-5 w-5" />
            </span>
            <div className="mt-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                {tr("Response Time")}
              </p>
              <p className="mt-1 text-sm font-extrabold text-slate-900">
                {tr("Within 24 Business Hours")}
              </p>
            </div>
          </div>
        </div>

        {/* Optional CMS Intro HTML (if admin wrote custom copy on contact-us page) */}
        {sanitizedIntro && (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_6px_24px_rgba(15,23,42,0.04)] sm:p-8">
            <div className="cms-prose max-w-[70ch]" dangerouslySetInnerHTML={{ __html: sanitizedIntro }} />
          </div>
        )}

        {/* Main Grid: Validated Form + Quick Self-Service & Map */}
        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* Contact Form Card */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:p-8 lg:col-span-7">
            <h2 className="cms-heading text-xl font-extrabold text-slate-950">
              {tr("Send us a message")}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {tr("Select a topic and share your details. Fields marked with * are required.")}
            </p>

            {/* Topic Pills */}
            <div className="mt-5 flex flex-wrap gap-2">
              {TOPICS.map((t) => {
                const selected = topic === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopic(t)}
                    className="rounded-full border px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] cursor-pointer"
                    style={
                      selected
                        ? {
                            background: "var(--cms-accent)",
                            borderColor: "var(--cms-accent)",
                            color: "#ffffff",
                          }
                        : {
                            background: "#f8fafc",
                            borderColor: "#e2e8f0",
                            color: "#475569",
                          }
                    }
                  >
                    {tr(t)}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="mb-1.5 block text-xs font-bold text-slate-800">
                    {tr("Full Name *")}
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => {
                      setForm({ ...form, name: e.target.value });
                      if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    placeholder={tr("Your full name")}
                    aria-invalid={Boolean(errors.name)}
                    className={`h-11 w-full rounded-xl border bg-slate-50/70 px-3.5 text-sm text-slate-900 transition focus:bg-white focus:outline-none ${
                      errors.name ? "border-rose-400 ring-2 ring-rose-100" : "border-slate-200 focus:border-[var(--cms-accent)]"
                    }`}
                  />
                  {errors.name && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                      <AlertCircle className="h-3 w-3" /> {errors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="contact-email" className="mb-1.5 block text-xs font-bold text-slate-800">
                    {tr("Email Address *")}
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    dir="ltr"
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    placeholder="you@example.com"
                    aria-invalid={Boolean(errors.email)}
                    className={`h-11 w-full rounded-xl border bg-slate-50/70 px-3.5 text-sm text-slate-900 transition focus:bg-white focus:outline-none ${
                      errors.email ? "border-rose-400 ring-2 ring-rose-100" : "border-slate-200 focus:border-[var(--cms-accent)]"
                    }`}
                  />
                  {errors.email && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                      <AlertCircle className="h-3 w-3" /> {errors.email}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="contact-phone" className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr("Phone Number (Optional)")}
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  dir="ltr"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+880 1XXX-XXXXXX"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 transition focus:border-[var(--cms-accent)] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr("How can we help? *")}
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  value={form.content}
                  onChange={(e) => {
                    setForm({ ...form, content: e.target.value });
                    if (errors.content) setErrors((prev) => ({ ...prev, content: undefined }));
                  }}
                  placeholder={tr("Include your order number or details so we can resolve your request faster...")}
                  aria-invalid={Boolean(errors.content)}
                  className={`w-full rounded-xl border bg-slate-50/70 p-3.5 text-sm text-slate-900 transition focus:bg-white focus:outline-none ${
                    errors.content ? "border-rose-400 ring-2 ring-rose-100" : "border-slate-200 focus:border-[var(--cms-accent)]"
                  }`}
                />
                {errors.content && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                    <AlertCircle className="h-3 w-3" /> {errors.content}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-6 text-sm font-extrabold text-white shadow-sm transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60 sm:w-auto cursor-pointer"
                style={{ background: "var(--cms-accent)" }}
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>{submitting ? tr("Sending...") : tr("Send Message")}</span>
              </button>
            </form>
          </div>

          {/* Right Column: Embedded Map (when address exists) + Self-Service Links */}
          <div className="space-y-6 lg:col-span-5">
            {mapEmbedUrl && (
              <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" style={{ color: "var(--cms-accent)" }} />
                    <h3 className="cms-heading text-sm font-extrabold text-slate-900">
                      {tr("Find Us on Map")}
                    </h3>
                  </div>
                  {mapOpenUrl && (
                    <a
                      href={mapOpenUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                      style={{ color: "var(--cms-accent-deep)" }}
                    >
                      {tr("Open Maps")} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <iframe
                  title={tr("Store location map")}
                  src={mapEmbedUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="h-64 w-full border-0"
                />
                <div className="bg-slate-50/70 px-5 py-3 text-xs font-medium text-slate-600">
                  {rawAddress}
                </div>
              </div>
            )}

            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
              <h3 className="cms-heading text-base font-extrabold text-slate-900">
                {tr("Quick Self-Service")}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {tr("Find instant answers without waiting for a reply.")}
              </p>

              <div className="mt-4 space-y-2.5">
                {[
                  { href: "/track-your-order", label: tr("Track Your Order"), icon: Package },
                  { href: "/return-policy", label: tr("Return & Refund Policy"), icon: RotateCcw },
                  { href: "/support-policy", label: tr("Customer Support Policy"), icon: ShieldCheck },
                  { href: "/seller-policy", label: tr("Seller Policy & Onboarding"), icon: Store },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="cms-card-interactive group flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs font-bold text-slate-800 transition hover:bg-white"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-xl"
                          style={{ background: "var(--cms-accent-soft)", color: "var(--cms-accent-deep)" }}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span>{item.label}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-900 rtl:rotate-180" />
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </StorefrontCmsShell>
  );
}
