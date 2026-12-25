"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

function ResetFormInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useApp();
  const [email, setEmail] = useState(params.get("email") || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiResponse>("/auth/reset-password", {
        email,
        code,
        password,
        password_confirmation: passwordConfirmation,
      });
      notify.success(res.data.message);
      router.push("/login");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)] text-center mb-5">
        {t("Set New Password", "تعيين كلمة مرور جديدة")}
      </h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Email", "البريد الإلكتروني")}</label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Verification Code", "رمز التحقق")}</label>
          <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{t("New Password", "كلمة المرور الجديدة")}</label>
          <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Confirm Password", "تأكيد كلمة المرور")}</label>
          <Input
            type="password"
            required
            minLength={6}
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={submitting} size="lg" className="w-full">
          {submitting ? t("Updating...", "جارٍ التحديث...") : t("Reset Password", "تغيير كلمة المرور")}
        </Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="h-80 w-full max-w-md rounded-2xl bg-white p-8 animate-pulse" />}>
      <ResetFormInner />
    </Suspense>
  );
}
