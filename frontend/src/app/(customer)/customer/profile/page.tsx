"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, User } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Input } from "@/components/ui/primitives";
import { tr } from "@/lib/i18n";

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

function PasswordInput({
  value,
  onChange,
  minLength,
  required,
}: {
  value: string;
  onChange: (val: string) => void;
  minLength?: number;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`pe-10 ${fieldCls}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? tr("Hide password") : tr("Show password")}
        className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export default function CustomerProfilePage() {
  const { user, refreshBootstrap } = useApp();
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const [passwords, setPasswords] = useState({
    current_password: "",
    password: "",
    password_confirmation: "",
  });

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Update your profile details?"),
      confirmButtonText: tr("Save Profile"),
      icon: "question",
    });
    if (!ok) return;
    setSavingProfile(true);
    try {
      const r = await apiClient.put("/customer/profile", { name, phone });
      await refreshBootstrap();
      await notifySuccess(r.data.message || tr("Profile updated"));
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
      confirmButtonText: tr("Update Password"),
      icon: "warning",
    });
    if (!ok) return;
    setSavingPass(true);
    try {
      const r = await apiClient.put("/customer/password", passwords);
      await notifySuccess(r.data.message || tr("Password updated"));
      setPasswords({ current_password: "", password: "", password_confirmation: "" });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Profile & Security")}
        subtitle={tr("Manage your personal contact information and keep your account password secure.")}
        badge={user?.email || tr("Verified")}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Personal Info */}
        <form
          onSubmit={handleProfileSave}
          className="admin-card space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6"
        >
          <div className="flex items-center gap-3 border-b border-[var(--admin-line)] pb-4">
            <span className="admin-accent-badge flex h-11 w-11 items-center justify-center rounded-2xl text-base font-black">
              {(name || user?.name || "U").slice(0, 1).toUpperCase()}
            </span>
            <div>
              <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Personal Details")}</h2>
              <p className="text-xs text-[var(--admin-muted)]">{tr("Used on orders, receipts, and delivery updates")}</p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Full Name")}</label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} className={fieldCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Email Address")}</label>
            <Input disabled value={user?.email || ""} className="opacity-70" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Phone Number")}</label>
            <Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className={fieldCls} />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              <User className="h-3.5 w-3.5" /> {savingProfile ? tr("Saving...") : tr("Save Profile")}
            </button>
          </div>
        </form>

        {/* Password & Security */}
        <form
          onSubmit={handlePasswordSave}
          className="admin-card space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6"
        >
          <div className="flex items-center gap-3 border-b border-[var(--admin-line)] pb-4">
            <span className="admin-accent-badge flex h-11 w-11 items-center justify-center rounded-2xl">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Security & Password")}</h2>
              <p className="text-xs text-[var(--admin-muted)]">{tr("Use at least 6 characters with letters and numbers")}</p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Current Password")}</label>
            <PasswordInput
              required
              value={passwords.current_password}
              onChange={(v) => setPasswords({ ...passwords, current_password: v })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("New Password")}</label>
              <PasswordInput
                required
                minLength={6}
                value={passwords.password}
                onChange={(v) => setPasswords({ ...passwords, password: v })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Confirm Password")}</label>
              <PasswordInput
                required
                minLength={6}
                value={passwords.password_confirmation}
                onChange={(v) => setPasswords({ ...passwords, password_confirmation: v })}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingPass}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" /> {savingPass ? tr("Updating...") : tr("Update Password")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
