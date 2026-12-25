"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { isArabic, t } = useApp();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiResponse>("/auth/forgot-password", { email });
      notify.success(res.data.message);
      router.push(`/reset-password?email=${encodeURIComponent(email)}`);
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)] text-center">
        {t("Reset Your Password", "استعادة كلمة المرور")}
      </h1>
      <p className="mt-1 mb-6 text-center text-xs text-[var(--sg-muted)]">
        {isArabic
          ? "أدخل بريدك الإلكتروني وسنرسل لك رمز التحقق."
          : "Enter your account email and we will send a verification code."}
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Email Address", "البريد الإلكتروني")}</label>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.sa" />
        </div>
        <Button type="submit" disabled={submitting} size="lg" className="w-full">
          {submitting ? t("Sending...", "جارٍ الإرسال...") : t("Send Reset Code", "إرسال رمز التحقق")}
        </Button>
      </form>
      <div className="mt-5 text-center text-xs">
        <Link href="/login" className="font-bold text-[var(--sg-red)] hover:underline">
          {t("Back to Sign In", "العودة لتسجيل الدخول")}
        </Link>
      </div>
    </div>
  );
}
