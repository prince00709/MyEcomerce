"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Palette,
  Phone,
  Printer,
  ShieldCheck,
  User,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { printCustomerProfileDocument } from "@/lib/export-print";
import { useApp } from "@/providers/AppProviders";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Input } from "@/components/ui/primitives";
import { tr } from "@/lib/i18n";

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

function PasswordInput({
  value,
  onChange,
  minLength,
  required,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  minLength?: number;
  required?: boolean;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`pe-10 ${fieldCls}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? tr("Hide password") : tr("Show password")}
        className="absolute end-2.5 top-1/2 z-20 -translate-y-1/2 rounded-lg p-1 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function getPasswordStrength(pwd: string): { score: number; label: string; color: string } {
  if (!pwd) return { score: 0, label: "", color: "bg-slate-300" };
  let score = 0;
  if (pwd.length >= 6) score++;
  if (pwd.length >= 10) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score++;
  const labels = [tr("Too Short"), tr("Weak"), tr("Fair"), tr("Good"), tr("Strong")];
  const colors = [
    "bg-rose-500",
    "bg-rose-500",
    "bg-amber-500",
    "bg-sky-500",
    "bg-emerald-500",
  ];
  return { score, label: labels[score], color: colors[score] };
}

export default function CustomerProfilePage() {
  const { user, refreshBootstrap } = useApp();
  const [activeTab, setActiveTab] = useState<"personal" | "business" | "security">("personal");

  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [city, setCity] = useState(user?.city || "");
  const [address, setAddress] = useState(user?.address || "");
  const [companyName, setCompanyName] = useState(user?.company_name || "");
  const [vatNumber, setVatNumber] = useState(user?.vat_number || "");

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const [passwords, setPasswords] = useState({
    current_password: "",
    password: "",
    password_confirmation: "",
  });

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setPhone(user.phone || "");
    setCity(user.city || "");
    setAddress(user.address || "");
    setCompanyName(user.company_name || "");
    setVatNumber(user.vat_number || "");
  }, [user]);

  const strength = useMemo(() => getPasswordStrength(passwords.password), [passwords.password]);
  const passwordsMatch =
    Boolean(passwords.password) && passwords.password === passwords.password_confirmation;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Save profile changes?"),
      text: tr("Your updated contact and billing details will apply to future orders."),
      confirmButtonText: tr("Save Changes"),
      icon: "question",
    });
    if (!ok) return;
    setSavingProfile(true);
    try {
      const r = await apiClient.put("/customer/profile", {
        name: name.trim(),
        phone: phone.trim() || null,
        city: city.trim() || null,
        address: address.trim() || null,
        company_name: companyName.trim() || null,
        vat_number: vatNumber.trim() || null,
      });
      await refreshBootstrap();
      await notifySuccess(r.data.message || tr("Profile updated successfully"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.password !== passwords.password_confirmation) {
      await notifyError(tr("New password and confirmation do not match."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Change your account password?"),
      text: tr("Make sure you remember your new password for your next sign-in."),
      confirmButtonText: tr("Update Password"),
      icon: "warning",
    });
    if (!ok) return;
    setSavingPass(true);
    try {
      const r = await apiClient.put("/customer/password", passwords);
      await notifySuccess(r.data.message || tr("Password updated successfully"));
      setPasswords({ current_password: "", password: "", password_confirmation: "" });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingPass(false);
    }
  };

  const initials = (name || user?.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handlePrintMyProfile = async () => {
    try {
      const addrRes = await apiClient.get<{ data?: Array<{ address: string; city_name?: string; state_name?: string; country_name?: string; postal_code?: string; phone?: string; set_default?: boolean }> }>("/customer/addresses");
      const addresses = (addrRes.data?.data || []).map((a) => ({
        address: a.address,
        city: a.city_name,
        state: a.state_name,
        country: a.country_name,
        postal_code: a.postal_code,
        phone: a.phone,
        set_default: a.set_default,
      }));
      printCustomerProfileDocument({
        id: user?.id,
        name: name || user?.name || tr("Customer"),
        email: user?.email || "",
        phone: phone || user?.phone,
        account_type: user?.account_type,
        verified: user?.email_verified,
        joined: user?.created_at,
        company_name: companyName || user?.company_name,
        vat_number: vatNumber || user?.vat_number,
        customer_group: user?.customer_group?.name,
        address: address || user?.address,
        city: city || user?.city,
        country: user?.country,
        addresses,
      });
    } catch {
      printCustomerProfileDocument({
        id: user?.id,
        name: name || user?.name || tr("Customer"),
        email: user?.email || "",
        phone: phone || user?.phone,
        account_type: user?.account_type,
        verified: user?.email_verified,
        company_name: companyName || user?.company_name,
        vat_number: vatNumber || user?.vat_number,
        address: address || user?.address,
        city: city || user?.city,
      });
    }
  };

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Profile & Security")}
        subtitle={tr("Manage your identity, delivery defaults, business billing info, and account password.")}
        badge={user?.email_verified ? tr("Verified Account") : tr("Customer Account")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePrintMyProfile()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer active:scale-[0.98]"
            >
              <Printer className="h-3.5 w-3.5" /> {tr("Print Profile")}
            </button>
            <Link
              href="/customer/addresses"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
            >
              <MapPin className="h-3.5 w-3.5" /> {tr("Addresses")}
            </Link>
            <Link
              href="/customer/color-presets"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-black"
            >
              <Palette className="h-3.5 w-3.5" /> {tr("Theme Presets")}
            </Link>
          </div>
        }
      />

      {/* Executive Identity Card */}
      <div className="admin-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-5">
        <div className="flex items-center gap-4">
          <div className="admin-accent-badge flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-black shadow-xs">
            {initials}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black text-[var(--admin-ink)]">
                {user?.name || tr("Customer")}
              </h2>
              {user?.email_verified && (
                <Badge tone="success">
                  <BadgeCheck className="me-1 h-3 w-3" /> {tr("Verified")}
                </Badge>
              )}
              <Badge tone="default">
                {user?.account_type === "business" ? tr("B2B Business") : tr("Retail Member")}
              </Badge>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--admin-muted)]">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" /> {user?.email}
              </span>
              {user?.phone && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Phone className="h-3.5 w-3.5" /> {user.phone}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1">
          {(
            [
              { id: "personal", label: tr("Personal & Contact"), icon: User },
              { id: "business", label: tr("Business & Billing"), icon: Building2 },
              { id: "security", label: tr("Password & Security"), icon: ShieldCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const handlePrintMyProfile = async () => {
    try {
      const addrRes = await apiClient.get<{ data?: Array<{ address: string; city_name?: string; state_name?: string; country_name?: string; postal_code?: string; phone?: string; set_default?: boolean }> }>("/customer/addresses");
      const addresses = (addrRes.data?.data || []).map((a) => ({
        address: a.address,
        city: a.city_name,
        state: a.state_name,
        country: a.country_name,
        postal_code: a.postal_code,
        phone: a.phone,
        set_default: a.set_default,
      }));
      printCustomerProfileDocument({
        id: user?.id,
        name: name || user?.name || tr("Customer"),
        email: user?.email || "",
        phone: phone || user?.phone,
        account_type: user?.account_type,
        verified: user?.email_verified,
        joined: user?.created_at,
        company_name: companyName || user?.company_name,
        vat_number: vatNumber || user?.vat_number,
        customer_group: user?.customer_group?.name,
        address: address || user?.address,
        city: city || user?.city,
        country: user?.country,
        addresses,
      });
    } catch {
      printCustomerProfileDocument({
        id: user?.id,
        name: name || user?.name || tr("Customer"),
        email: user?.email || "",
        phone: phone || user?.phone,
        account_type: user?.account_type,
        verified: user?.email_verified,
        company_name: companyName || user?.company_name,
        vat_number: vatNumber || user?.vat_number,
        address: address || user?.address,
        city: city || user?.city,
      });
    }
  };

  return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-2xs"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "personal" && (
        <form
          onSubmit={handleProfileSave}
          className="admin-card space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6"
        >
          <div className="flex items-center gap-3 border-b border-[var(--admin-line)] pb-4">
            <span className="admin-accent-badge flex h-10 w-10 items-center justify-center rounded-xl">
              <User className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Personal & Contact Information")}</h3>
              <p className="text-xs text-[var(--admin-muted)]">
                {tr("Used on order invoices, delivery notifications, and support requests.")}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Full Name *")}</label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} className={fieldCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Email Address")}</label>
              <Input disabled value={user?.email || ""} className="opacity-70" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Phone Number")}</label>
              <Input
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 17XX-XXXXXX"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("City")}</label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={tr("e.g. Dhaka")}
                className={fieldCls}
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Primary Street Address")}
              </label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={tr("House, Road, Area...")}
                className={fieldCls}
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-[var(--admin-line)] pt-4">
            <button
              type="submit"
              disabled={savingProfile}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer active:scale-[0.98] disabled:opacity-60"
            >
              <User className="h-3.5 w-3.5" /> {savingProfile ? tr("Saving...") : tr("Save Personal Details")}
            </button>
          </div>
        </form>
      )}

      {activeTab === "business" && (
        <form
          onSubmit={handleProfileSave}
          className="admin-card space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6"
        >
          <div className="flex items-center gap-3 border-b border-[var(--admin-line)] pb-4">
            <span className="admin-accent-badge flex h-10 w-10 items-center justify-center rounded-xl">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Business & Tax Billing Details")}</h3>
              <p className="text-xs text-[var(--admin-muted)]">
                {tr("Optional company name and tax ID printed on wholesale & corporate invoices.")}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Company Name")}</label>
              <Input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={tr("Your business or organization name")}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("VAT / Tax ID")}</label>
              <Input
                value={vatNumber}
                onChange={(e) => setVatNumber(e.target.value)}
                placeholder="BIN / TIN / VAT #"
                className={`font-mono ${fieldCls}`}
              />
            </div>
          </div>

          {user?.customer_group && (
            <div className="rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-4 text-xs">
              <p className="font-black text-[var(--admin-ink)]">
                {tr("Assigned Pricing Group")}: {user.customer_group.name}
                {user.customer_group.discount_percent > 0 && ` (-${user.customer_group.discount_percent}%)`}
              </p>
            </div>
          )}

          <div className="flex justify-end border-t border-[var(--admin-line)] pt-4">
            <button
              type="submit"
              disabled={savingProfile}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer active:scale-[0.98] disabled:opacity-60"
            >
              <Building2 className="h-3.5 w-3.5" /> {savingProfile ? tr("Saving...") : tr("Save Billing Info")}
            </button>
          </div>
        </form>
      )}

      {activeTab === "security" && (
        <form
          onSubmit={handlePasswordSave}
          className="admin-card space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6"
        >
          <div className="flex items-center gap-3 border-b border-[var(--admin-line)] pb-4">
            <span className="admin-accent-badge flex h-10 w-10 items-center justify-center rounded-xl">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Security & Password")}</h3>
              <p className="text-xs text-[var(--admin-muted)]">
                {tr("Use a strong password with uppercase, lowercase, numbers, and symbols.")}
              </p>
            </div>
          </div>

          <div className="max-w-xl space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Current Password *")}
              </label>
              <PasswordInput
                required
                placeholder="••••••••"
                value={passwords.current_password}
                onChange={(v) => setPasswords({ ...passwords, current_password: v })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                  {tr("New Password *")}
                </label>
                <PasswordInput
                  required
                  minLength={6}
                  placeholder={tr("Min 6 characters")}
                  value={passwords.password}
                  onChange={(v) => setPasswords({ ...passwords, password: v })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                  {tr("Confirm New Password *")}
                </label>
                <PasswordInput
                  required
                  minLength={6}
                  placeholder={tr("Repeat new password")}
                  value={passwords.password_confirmation}
                  onChange={(v) => setPasswords({ ...passwords, password_confirmation: v })}
                />
              </div>
            </div>

            {passwords.password && (
              <div className="space-y-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[var(--admin-muted)]">{tr("Password Strength")}</span>
                  <span className="text-[var(--admin-ink)]">{strength.label}</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((seg) => (
                    <div
                      key={seg}
                      className={`h-1.5 rounded-full transition-colors ${
                        seg <= strength.score ? strength.color : "bg-[var(--admin-line)]"
                      }`}
                    />
                  ))}
                </div>
                {passwords.password_confirmation && (
                  <p
                    className={`mt-1 inline-flex items-center gap-1 text-[11px] font-bold ${
                      passwordsMatch ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {passwordsMatch && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {passwordsMatch ? tr("Passwords match") : tr("Passwords do not match")}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end border-t border-[var(--admin-line)] pt-4">
            <button
              type="submit"
              disabled={savingPass}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer active:scale-[0.98] disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" /> {savingPass ? tr("Updating...") : tr("Update Password")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
