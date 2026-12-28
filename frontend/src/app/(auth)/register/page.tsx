"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2, Lock, Mail, Phone, User } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { getRecaptchaToken } from "@/lib/recaptcha";

const schema = z
  .object({
    name: z.string().min(2, { error: () => tr("Full name is required") }),
    email: z.string().email({ error: () => tr("Valid email address required") }),
    phone: z.string().optional(),
    password: z.string().min(6, { error: () => tr("Password must be at least 6 characters") }),
    password_confirmation: z.string().min(6, { error: () => tr("Please confirm password") }),
  })
  .refine((d) => d.password === d.password_confirmation, {
    get message() { return tr("Passwords do not match"); },
    path: ["password_confirmation"],
  });

type FormValues = z.infer<typeof schema>;

function passwordStrength(pwd: string): { score: number; label: string; color: string } {
  if (!pwd) return { score: 0, label: "", color: "bg-slate-200" };
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (pwd.length >= 10) score += 1;
  if (/[A-Z]/.test(pwd) && /[0-9]/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd)) score += 1;
  if (score <= 1) return { score: 1, label: tr("Weak"), color: "bg-rose-500" };
  if (score === 2) return { score: 2, label: tr("Fair"), color: "bg-amber-500" };
  if (score === 3) return { score: 3, label: tr("Good"), color: "bg-emerald-500" };
  return { score: 4, label: tr("Strong"), color: "bg-emerald-600" };
}

export default function RegisterPage() {
  const router = useRouter();
  const { t, refreshBootstrap, bootstrap } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const pwdValue = watch("password") || "";
  const strength = passwordStrength(pwdValue);

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      const recaptchaToken = await getRecaptchaToken(bootstrap?.integrations?.google_recaptcha, "register");
      const res = await apiClient.post<ApiResponse<{ redirect_to: string }>>("/auth/register", {
        ...values,
        ...(recaptchaToken ? { "g-recaptcha-response": recaptchaToken } : {}),
      });
      if (res.data.success) {
        await refreshBootstrap();
        notify.success(res.data.message);
        router.push(res.data.data.redirect_to || "/customer/dashboard");
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Registration failed")));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-sm backdrop-blur-md sm:p-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-black tracking-tight text-slate-950">
          {t("Create Your Account", "إنشاء حساب جديد")}
        </h1>
        <p className="mt-1.5 text-xs text-slate-500">
          {tr("Track orders, save wishlists, and unlock member-only offers.")}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Full Name", "الاسم الكامل")}</label>
          <div className="relative">
            <User className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input {...register("name")} placeholder={tr("Your full name")} className="ps-10" />
          </div>
          {errors.name && <p className="mt-1 text-xs font-medium text-rose-600">{errors.name.message}</p>}
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Email", "البريد الإلكتروني")}</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input {...register("email")} type="email" placeholder="you@example.com" className="ps-10" />
          </div>
          {errors.email && <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>}
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Phone", "رقم الجوال")}</label>
          <div className="relative">
            <Phone className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input {...register("phone")} placeholder="+880 1700-000000" dir="ltr" className="ps-10" />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Password", "كلمة المرور")}</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute start-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              {...register("password")}
              type={showPwd ? "text" : "password"}
              placeholder="••••••••"
              className="ps-10 pe-11"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? tr("Hide password") : tr("Show password")}
              className="absolute end-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {pwdValue.length > 0 && (
            <div className="mt-2 flex items-center gap-2">
              <div className="grid flex-1 grid-cols-4 gap-1">
                {[1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={`h-1 rounded-full transition-colors ${
                      step <= strength.score ? strength.color : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[10px] font-bold text-slate-500">{strength.label}</span>
            </div>
          )}
          {errors.password && <p className="mt-1 text-xs font-medium text-rose-600">{errors.password.message}</p>}
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-800">{t("Confirm Password", "تأكيد كلمة المرور")}</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              {...register("password_confirmation")}
              type={showPwd ? "text" : "password"}
              placeholder="••••••••"
              className="ps-10"
            />
          </div>
          {errors.password_confirmation && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.password_confirmation.message}</p>
          )}
        </div>

        <Button type="submit" disabled={submitting} size="lg" className="w-full active:scale-[0.98]">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? t("Creating account...", "جارٍ الإنشاء...") : t("Create Account", "إنشاء الحساب")}
        </Button>
      </form>

      {(bootstrap?.feature_flags?.google_login ||
        bootstrap?.feature_flags?.facebook_login ||
        bootstrap?.feature_flags?.twitter_login) && (
        <div className="mt-5">
          <div className="mb-3 flex items-center gap-3 text-[11px] font-semibold text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            {tr("or sign up with")}
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <div className="grid gap-2">
            {bootstrap?.feature_flags?.google_login && (
              <a
                href={`/social-login/redirect/google?from=frontend&redirect=${encodeURIComponent("/customer/dashboard")}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50"
              >
                {tr("Continue with Google")}
              </a>
            )}
            {bootstrap?.feature_flags?.facebook_login && (
              <a
                href={`/social-login/redirect/facebook?from=frontend&redirect=${encodeURIComponent("/customer/dashboard")}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50"
              >
                {tr("Continue with Facebook")}
              </a>
            )}
            {bootstrap?.feature_flags?.twitter_login && (
              <a
                href={`/social-login/redirect/twitter?from=frontend&redirect=${encodeURIComponent("/customer/dashboard")}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50"
              >
                {tr("Continue with X")}
              </a>
            )}
          </div>
        </div>
      )}

      <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
        <div>
          {tr("Already have an account?")}{" "}
          <Link href="/login" className="font-bold text-slate-950 hover:underline">
            {t("Sign In", "تسجيل الدخول")}
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <Link href="/seller/register" className="font-semibold text-indigo-600 hover:underline">
            {tr("Become a Seller")}
          </Link>
          <span className="text-slate-300">·</span>
          <Link href="/business/register" className="font-semibold text-slate-700 hover:underline">
            {tr("Register a Business / Wholesale Account")}
          </Link>
        </div>
      </div>
    </div>
  );
}
