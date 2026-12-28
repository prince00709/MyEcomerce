"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

function ResetFormInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useApp();
  const [email, setEmail] = useState(params.get("email") || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPwd, setShowPwd] = useState(false);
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
    <div className="w-full rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-sm backdrop-blur-md sm:p-8">
      <div className="mb-6 text-center">
        <span className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-xs">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <h1 className="text-xl font-black tracking-tight text-slate-950">
          {t("Set New Password", "تعيين كلمة مرور جديدة")}
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          {tr("Enter the verification code sent to your email and choose a strong new password.")}
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Email", "البريد الإلكتروني")}</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="ps-10" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Verification Code", "رمز التحقق")}</label>
          <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" dir="ltr" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("New Password", "كلمة المرور الجديدة")}</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute start-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type={showPwd ? "text" : "password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="ps-10 pe-10"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? tr("Hide password") : tr("Show password")}
              className="absolute end-3 top-1/2 z-20 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Confirm Password", "تأكيد كلمة المرور")}</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute start-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type={showPwd ? "text" : "password"}
              required
              minLength={6}
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              className="ps-10"
            />
          </div>
        </div>
        <Button type="submit" disabled={submitting} size="lg" className="w-full active:scale-[0.98]">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? t("Updating...", "جارٍ التحديث...") : t("Reset Password", "تغيير كلمة المرور")}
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="h-80 w-full max-w-md animate-pulse rounded-3xl bg-white p-8" />}>
      <ResetFormInner />
    </Suspense>
  );
}
