"use client";

import React, { useState } from "react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import { tr } from "@/lib/i18n";

export default function CustomerProfilePage() {
  const { user, isArabic, refreshBootstrap } = useApp();
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [saving, setSaving] = useState(false);

  const [passwords, setPasswords] = useState({
    current_password: "",
    password: "",
    password_confirmation: "",
  });

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await apiClient.put("/customer/profile", { name, phone });
      await refreshBootstrap();
      notify.success(r.data.message);
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.put("/customer/password", passwords);
      notify.success(r.data.message);
      setPasswords({ current_password: "", password: "", password_confirmation: "" });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
        {tr("Profile & Security Settings")}
      </h1>

      <form onSubmit={handleProfileSave} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
        <h2 className="text-sm font-extrabold">{tr("Personal Details")}</h2>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Full Name")}</label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Email")}</label>
          <Input disabled value={user?.email || ""} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Phone")}</label>
          <Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <Button type="submit" disabled={saving}>
          {saving ? "..." : tr("Save Profile")}
        </Button>
      </form>

      <form onSubmit={handlePasswordSave} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
        <h2 className="text-sm font-extrabold">{tr("Change Password")}</h2>
        <div>
          <label className="mb-1 block text-xs font-bold">{tr("Current Password")}</label>
          <Input
            type="password"
            required
            value={passwords.current_password}
            onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("New Password")}</label>
            <Input
              type="password"
              required
              minLength={6}
              value={passwords.password}
              onChange={(e) => setPasswords({ ...passwords, password: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Confirm Password")}</label>
            <Input
              type="password"
              required
              minLength={6}
              value={passwords.password_confirmation}
              onChange={(e) => setPasswords({ ...passwords, password_confirmation: e.target.value })}
            />
          </div>
        </div>
        <Button type="submit" variant="secondary">
          {tr("Update Password")}
        </Button>
      </form>
    </div>
  );
}
