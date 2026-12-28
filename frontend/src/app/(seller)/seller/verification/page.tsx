"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { FormSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface VerificationEntry {
  type?: string;
  key?: string;
  label: string;
  value: string;
}

interface VerificationPayload {
  verification_status: boolean;
  verification_info?: VerificationEntry[];
  shop_name?: string;
  shop_phone?: string;
  shop_address?: string;
  updated_at?: string;
}

const inputCls =
  "h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] outline-none focus:border-[var(--admin-accent-border)]";

export default function SellerVerificationPage() {
  const qc = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [form, setForm] = useState({
    company_name: "",
    business_type: "Retail / E-Commerce",
    cr_number: "",
    vat_number: "",
    business_email: "",
    phone: "",
    address: "",
    trade_license_doc: "",
    tax_certificate_doc: "",
    id_document: "",
    notes: "",
  });

  const { data, isLoading } = useQuery({
    queryKey: ["seller-verification"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<VerificationPayload>>("/seller/verification")).data.data,
  });

  useEffect(() => {
    if (!data) return;
    const info = data.verification_info || [];
    const lookup = (keys: string[], fallback = "") => {
      const hit = info.find(
        (item) =>
          (item.key && keys.includes(item.key)) ||
          keys.some((k) => item.label?.toLowerCase().includes(k.toLowerCase()))
      );
      return hit?.value || fallback;
    };

    setForm({
      company_name: lookup(["company_name", "company", "shop name"], data.shop_name || ""),
      business_type: lookup(["business_type", "business type"], "Retail / E-Commerce"),
      cr_number: lookup(["cr_number", "trade license", "cr number", "registration"], ""),
      vat_number: lookup(["vat_number", "vat", "tax", "bin"], ""),
      business_email: lookup(["business_email", "email"], ""),
      phone: lookup(["phone"], data.shop_phone || ""),
      address: lookup(["address"], data.shop_address || ""),
      trade_license_doc: lookup(["trade_license_doc", "trade license document"], ""),
      tax_certificate_doc: lookup(["tax_certificate_doc", "tax / vat certificate"], ""),
      id_document: lookup(["id_document", "national id", "passport"], ""),
      notes: lookup(["notes"], ""),
    });
  }, [data]);

  const handleUploadDoc = async (
    field: "trade_license_doc" | "tax_certificate_doc" | "id_document",
    file: File
  ) => {
    setUploadingField(field);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiClient.post<ApiResponse<{ url?: string; id?: number }>>("/uploads", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const url = res.data?.data?.url || "";
      if (!url) throw new Error(tr("Upload succeeded but returned no URL."));
      setForm((prev) => ({ ...prev, [field]: url }));
      await notifySuccess(tr("Verification document uploaded."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setUploadingField(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Submit Shop Verification & KYC?"),
      text: tr("Your legal business information and uploaded documents will be sent for admin verification."),
      confirmButtonText: tr("Submit for Verification"),
      icon: "question",
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      const r = await apiClient.post("/seller/verification", form);
      qc.invalidateQueries({ queryKey: ["seller-verification"] });
      qc.invalidateQueries({ queryKey: ["seller-dashboard"] });
      await notifySuccess(r.data?.message || tr("Verification details submitted successfully."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <FormSkeleton fields={7} />;

  const hasSubmitted = Boolean(data?.verification_info && data.verification_info.length > 0);

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Shop Verification & KYC")}
        subtitle={tr("Verify your legal business credentials to earn the Verified Seller badge and unlock instant payouts.")}
        badge={data?.verification_status ? tr("Verified Seller") : hasSubmitted ? tr("Under Review") : tr("Not Submitted")}
      />

      {/* Status Banner */}
      <div
        className={`admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-5 ${
          data?.verification_status
            ? "border-emerald-500/30 bg-emerald-500/10"
            : "border-amber-500/30 bg-amber-500/10"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
              data?.verification_status ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"
            }`}
          >
            {data?.verification_status ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
          </span>
          <div>
            <p className="text-sm font-black text-[var(--admin-ink)]">
              {data?.verification_status
                ? tr("Your shop is officially verified!")
                : hasSubmitted
                  ? tr("Verification documents submitted — awaiting admin approval")
                  : tr("Complete KYC verification to build shopper trust")}
            </p>
            <p className="text-xs text-[var(--admin-muted)]">
              {data?.updated_at ? `${tr("Last updated:")} ${data.updated_at}` : tr("Submit accurate trade license, tax ID, and owner identity records.")}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="admin-card space-y-6 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Legal Business / Shop Name")} *</label>
            <input required value={form.company_name} onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))} placeholder={tr("e.g. NovaCraft Retail Ltd.")} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Business Category")}</label>
            <select value={form.business_type} onChange={(e) => setForm((f) => ({ ...f, business_type: e.target.value }))} className={inputCls}>
              <option value="Retail / E-Commerce">{tr("Retail / E-Commerce")}</option>
              <option value="Brand / Manufacturer">{tr("Brand / Manufacturer")}</option>
              <option value="Wholesaler / Distributor">{tr("Wholesaler / Distributor")}</option>
              <option value="Independent Creator">{tr("Independent Creator / Artisan")}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Trade License / Business Reg #")} *</label>
            <input required value={form.cr_number} onChange={(e) => setForm((f) => ({ ...f, cr_number: e.target.value }))} placeholder="TRAD-2026-00412" className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Tax / VAT / BIN Number")}</label>
            <input value={form.vat_number} onChange={(e) => setForm((f) => ({ ...f, vat_number: e.target.value }))} placeholder="BIN-000123456" className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Official Business Email")}</label>
            <input type="email" value={form.business_email} onChange={(e) => setForm((f) => ({ ...f, business_email: e.target.value }))} placeholder="compliance@yourshop.com" className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Official Phone Number")} *</label>
            <input required dir="ltr" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+880 17XX-XXXXXX" className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Registered Business / Warehouse Address")} *</label>
            <textarea required rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder={tr("Full legal street address, city, postal code, and country...")} className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]" />
          </div>
        </div>

        {/* KYC Document Uploads */}
        <div className="space-y-3 border-t border-[var(--admin-line)] pt-5">
          <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
            <FileText className="h-3.5 w-3.5" /> {tr("Supporting KYC Documents")}
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                { key: "trade_license_doc" as const, label: tr("Trade License / Reg Scan") },
                { key: "tax_certificate_doc" as const, label: tr("Tax / VAT Certificate") },
                { key: "id_document" as const, label: tr("Owner NID / Passport") },
              ]
            ).map((doc) => {
              const url = form[doc.key];
              const busy = uploadingField === doc.key;
              return (
                <div key={doc.key} className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-[var(--admin-ink)]">{doc.label}</p>
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {tr("Uploaded — View File")} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <p className="text-[11px] text-[var(--admin-muted)]">{tr("No document attached yet.")}</p>
                  )}
                  <label className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]">
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>{busy ? tr("Uploading...") : url ? tr("Replace File") : tr("Upload File")}</span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadDoc(doc.key, f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Additional Notes for Reviewer")}</label>
          <textarea rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder={tr("Optional remarks about your store, brand authorization, or warehouse hours...")} className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]" />
        </div>

        <div className="flex justify-end border-t border-[var(--admin-line)] pt-4">
          <button type="submit" disabled={submitting} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-6 text-xs font-extrabold disabled:opacity-50">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {submitting ? tr("Submitting...") : tr("Submit Verification Details")}
          </button>
        </div>
      </form>
    </div>
  );
}
