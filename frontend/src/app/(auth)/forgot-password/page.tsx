"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Loader2, Mail } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { t } = useApp();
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
    <div className="w-full rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-sm backdrop-blur-md sm:p-8">
      <div className="mb-6 text-center">
        <span className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-xs">
          <KeyRound className="h-5 w-5" />
        </span>
        <h1 className="text-xl font-black tracking-tight text-slate-950">
          {t("Reset Your Password", "استعادة كلمة المرور")}
        </h1>
        <p className="mt-1.5 text-xs text-slate-500">
          {tr("Enter your account email and we will send a verification code.")}
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-800">
            {t("Email Address", "البريد الإلكتروني")}
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ps-10"
            />
          </div>
        </div>
        <Button type="submit" disabled={submitting} size="lg" className="w-full active:scale-[0.98]">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? t("Sending...", "جارٍ الإرسال...") : t("Send Reset Code", "إرسال رمز التحقق")}
        </Button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs">
        <Link href="/login" className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-slate-950">
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("Back to Sign In", "العودة لتسجيل الدخول")}
        </Link>
      </div>
    </div>
  );
}
