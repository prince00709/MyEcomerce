"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Printer,
  Save,
  User,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { MediaLibraryModal, type MediaLibraryFile } from "@/components/media/MediaLibraryModal";
import { ProfileSkeleton } from "@/components/skeletons";
import { printCustomerProfileDocument } from "@/lib/export-print";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerProfilePayload {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  avatar_original: string;
  avatar: string | null;
  shop_name: string;
  shop_slug: string;
  verification_status: boolean;
  rating: number;
  bank_name: string;
  bank_acc_name: string;
  bank_acc_no: string;
  bank_routing_no: string;
  cash_on_delivery_status: boolean;
  bank_payment_status: boolean;
  created_at_formatted?: string;
}

const inputCls =
  "h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] outline-none focus:border-[var(--admin-accent-border)]";

function EyePasswordInput({
  label,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{label}</label>
      <div className="relative">
        <input
          type={visible ? "text" : "password"}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${inputCls} pe-10`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? tr("Hide password") : tr("Show password")}
          className="absolute end-2 top-1/2 z-20 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export default function SellerProfilePage() {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    country: "",
    avatar_original: "",
    avatar: "",
    bank_name: "",
    bank_acc_name: "",
    bank_acc_no: "",
    bank_routing_no: "",
    cash_on_delivery_status: true,
    bank_payment_status: true,
  });

  const [pwdForm, setPwdForm] = useState({
    current_password: "",
    password: "",
    password_confirmation: "",
  });

  const { data, isLoading } = useQuery({
    queryKey: ["seller-profile"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerProfilePayload>>("/seller/profile")).data.data,
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      name: data.name || "",
      phone: data.phone || "",
      address: data.address || "",
      city: data.city || "",
      country: data.country || "",
      avatar_original: data.avatar_original || "",
      avatar: data.avatar || "",
      bank_name: data.bank_name || "",
      bank_acc_name: data.bank_acc_name || "",
      bank_acc_no: data.bank_acc_no || "",
      bank_routing_no: data.bank_routing_no || "",
      cash_on_delivery_status: Boolean(data.cash_on_delivery_status),
      bank_payment_status: Boolean(data.bank_payment_status),
    });
  }, [data]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Save Profile & Payout Bank Details?"),
      text: form.bank_name ? `${form.name} · ${form.bank_name}` : form.name,
      confirmButtonText: tr("Save Changes"),
      icon: "question",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const r = await apiClient.put("/seller/profile", {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        country: form.country.trim() || null,
        avatar_original: form.avatar_original || null,
        bank_name: form.bank_name.trim() || null,
        bank_acc_name: form.bank_acc_name.trim() || null,
        bank_acc_no: form.bank_acc_no.trim() || null,
        bank_routing_no: form.bank_routing_no.trim() || null,
        cash_on_delivery_status: form.cash_on_delivery_status,
        bank_payment_status: form.bank_payment_status,
      });
      qc.invalidateQueries({ queryKey: ["seller-profile"] });
      qc.invalidateQueries({ queryKey: ["seller-earnings"] });
      await notifySuccess(r.data?.message || tr("Seller profile updated successfully."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.password.length < 6) {
      await notifyError(tr("New password must be at least 6 characters."));
      return;
    }
    if (pwdForm.password !== pwdForm.password_confirmation) {
      await notifyError(tr("New password and confirmation do not match."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Update your account password?"),
      text: tr("Use the new password the next time you sign into Seller Center."),
      confirmButtonText: tr("Change Password"),
      icon: "warning",
    });
    if (!ok) return;

    setChangingPwd(true);
    try {
      const r = await apiClient.post("/seller/change-password", pwdForm);
      setPwdForm({ current_password: "", password: "", password_confirmation: "" });
      await notifySuccess(r.data?.message || tr("Password updated successfully."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setChangingPwd(false);
    }
  };

  const handlePrintProfile = () => {
    if (!data) return;
    printCustomerProfileDocument({
      id: data.id,
      name: form.name || data.name,
      email: data.email,
      phone: form.phone,
      account_type: "business",
      verified: data.verification_status,
      joined: data.created_at_formatted,
      company_name: data.shop_name,
      address: form.address,
      city: form.city,
      country: form.country,
      commercial_registration_no: form.bank_name ? `${form.bank_name} (${form.bank_acc_no || "—"})` : undefined,
      vat_number: form.bank_routing_no ? `Routing: ${form.bank_routing_no}` : undefined,
      customer_group: `Seller Rating: ${data.rating.toFixed(1)} ★`,
    });
  };

  if (isLoading) return <ProfileSkeleton />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Seller Profile, Bank & Security")}
        subtitle={tr("Manage your personal account identity, bank settlement details, and login password.")}
        badge={data?.shop_name || tr("Seller")}
        actions={
          <button
            type="button"
            onClick={handlePrintProfile}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
          >
            <Printer className="h-3.5 w-3.5" /> {tr("Print Profile")}
          </button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: IDENTITY + BANK PAYOUT FORM */}
        <form onSubmit={handleSaveProfile} className="space-y-5 lg:col-span-7">
          <div className="admin-card space-y-5 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
            <div className="flex flex-wrap items-center gap-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[var(--admin-accent-border)] bg-[var(--admin-dark)]">
                {form.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.avatar} alt={form.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-lg font-black text-[var(--admin-accent)]">
                    {(form.name || "S").slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-black text-[var(--admin-ink)]">{form.name || data?.name}</p>
                <p className="text-xs text-[var(--admin-muted)]">{data?.email}</p>
                <button
                  type="button"
                  onClick={() => setAvatarPickerOpen(true)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)]"
                >
                  <ImageIcon className="h-3 w-3" /> {tr("Change Avatar")}
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Full Name")} *</label>
                <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Email Address")}</label>
                <input readOnly value={data?.email || ""} className={`${inputCls} opacity-70`} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Phone Number")}</label>
                <input dir="ltr" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+880 17XX-XXXXXX" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("City & Country")}</label>
                <div className="grid grid-cols-2 gap-2">
                  <input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} placeholder={tr("City")} className={inputCls} />
                  <input value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} placeholder={tr("Country")} className={inputCls} />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Address")}</label>
                <input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder={tr("Street address...")} className={inputCls} />
              </div>
            </div>
          </div>

          {/* BANK PAYOUT CARD */}
          <div className="admin-card space-y-4 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
            <h2 className="flex items-center gap-2 text-sm font-black text-[var(--admin-ink)]">
              <Building2 className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              {tr("Bank Payout Account")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Bank Name")}</label>
                <input value={form.bank_name} onChange={(e) => setForm((f) => ({ ...f, bank_name: e.target.value }))} placeholder={tr("e.g. City Bank / BRAC Bank / HSBC")} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Account Holder Name")}</label>
                <input value={form.bank_acc_name} onChange={(e) => setForm((f) => ({ ...f, bank_acc_name: e.target.value }))} placeholder={tr("Exact legal account name")} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Account Number / IBAN")}</label>
                <input dir="ltr" value={form.bank_acc_no} onChange={(e) => setForm((f) => ({ ...f, bank_acc_no: e.target.value }))} placeholder="12345678901234" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Routing / Branch Code")}</label>
                <input dir="ltr" value={form.bank_routing_no} onChange={(e) => setForm((f) => ({ ...f, bank_routing_no: e.target.value }))} placeholder="e.g. 090261234" className={`${inputCls} font-mono`} />
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-ink)]">
                <span>{tr("Accept Cash Settlement")}</span>
                <input type="checkbox" checked={form.cash_on_delivery_status} onChange={(e) => setForm((f) => ({ ...f, cash_on_delivery_status: e.target.checked }))} className="h-4 w-4 accent-[var(--admin-accent)]" />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-ink)]">
                <span>{tr("Enable Direct Bank Payouts")}</span>
                <input type="checkbox" checked={form.bank_payment_status} onChange={(e) => setForm((f) => ({ ...f, bank_payment_status: e.target.checked }))} className="h-4 w-4 accent-[var(--admin-accent)]" />
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={saving} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-extrabold disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {tr("Save Profile & Bank")}
              </button>
            </div>
          </div>
        </form>

        {/* RIGHT: CHANGE PASSWORD SECURITY CARD */}
        <form onSubmit={handleChangePassword} className="admin-card h-fit space-y-4 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Account Security & Password")}</h2>
              <p className="text-[11px] text-[var(--admin-muted)]">{tr("Use a strong password of at least 6 characters.")}</p>
            </div>
          </div>

          <div className="space-y-3.5 pt-1">
            <EyePasswordInput
              label={`${tr("Current Password")} *`}
              required
              value={pwdForm.current_password}
              onChange={(v) => setPwdForm((p) => ({ ...p, current_password: v }))}
              placeholder="••••••••"
            />
            <EyePasswordInput
              label={`${tr("New Password")} *`}
              required
              value={pwdForm.password}
              onChange={(v) => setPwdForm((p) => ({ ...p, password: v }))}
              placeholder={tr("Minimum 6 characters")}
            />
            <EyePasswordInput
              label={`${tr("Confirm New Password")} *`}
              required
              value={pwdForm.password_confirmation}
              onChange={(v) => setPwdForm((p) => ({ ...p, password_confirmation: v }))}
              placeholder={tr("Repeat new password")}
            />
          </div>

          <button
            type="submit"
            disabled={changingPwd}
            className="admin-accent-btn inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-extrabold disabled:opacity-50"
          >
            {changingPwd ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            {tr("Update Password")}
          </button>

          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5 text-[11px] text-[var(--admin-muted)] space-y-1">
            <p className="flex items-center gap-1.5 font-bold text-[var(--admin-ink)]"><User className="h-3.5 w-3.5" /> {tr("Account Summary")}</p>
            <p>{tr("Seller ID:")} <strong className="font-mono text-[var(--admin-ink)]">#{data?.id}</strong></p>
            {data?.created_at_formatted && <p>{tr("Member since:")} <strong className="text-[var(--admin-ink)]">{data.created_at_formatted}</strong></p>}
          </div>
        </form>
      </div>

      <MediaLibraryModal
        open={avatarPickerOpen}
        multiple={false}
        acceptType="image"
        title={tr("Select Profile Avatar")}
        onClose={() => setAvatarPickerOpen(false)}
        onConfirm={(files: MediaLibraryFile[]) => {
          const f = files[0];
          if (f) setForm((prev) => ({ ...prev, avatar_original: String(f.id), avatar: f.url }));
          setAvatarPickerOpen(false);
        }}
      />
    </div>
  );
}
