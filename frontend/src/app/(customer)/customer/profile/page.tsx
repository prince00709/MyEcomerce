"use client";

import React, { useState } from "react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";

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
        {isArabic ? "الملف الشخصي وكلمة المرور" : "Profile & Security Settings"}
      </h1>

      <form onSubmit={handleProfileSave} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
        <h2 className="text-sm font-extrabold">{isArabic ? "المعلومات الشخصية" : "Personal Details"}</h2>
        <div>
          <label className="mb-1 block text-xs font-bold">{isArabic ? "الاسم" : "Full Name"}</label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{isArabic ? "البريد الإلكتروني" : "Email"}</label>
          <Input disabled value={user?.email || ""} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{isArabic ? "الجوال" : "Phone"}</label>
          <Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <Button type="submit" disabled={saving}>
          {saving ? "..." : isArabic ? "حفظ التغييرات" : "Save Profile"}
        </Button>
      </form>

      <form onSubmit={handlePasswordSave} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
        <h2 className="text-sm font-extrabold">{isArabic ? "تغيير كلمة المرور" : "Change Password"}</h2>
        <div>
          <label className="mb-1 block text-xs font-bold">{isArabic ? "كلمة المرور الحالية" : "Current Password"}</label>
          <Input
            type="password"
            required
            value={passwords.current_password}
            onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "كلمة المرور الجديدة" : "New Password"}</label>
            <Input
              type="password"
              required
              minLength={6}
              value={passwords.password}
              onChange={(e) => setPasswords({ ...passwords, password: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "تأكيد كلمة المرور" : "Confirm Password"}</label>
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
          {isArabic ? "تحديث كلمة المرور" : "Update Password"}
        </Button>
      </form>
    </div>
  );
}
