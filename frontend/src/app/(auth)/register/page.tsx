"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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

export default function RegisterPage() {
  const router = useRouter();
  const { isArabic, t, refreshBootstrap, bootstrap } = useApp();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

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
    <div className="w-full max-w-md rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-extrabold text-[var(--sg-black)] text-center">
        {t("Create Your Account", "إنشاء حساب جديد")}
      </h1>
      <p className="mt-1 mb-6 text-center text-xs text-[var(--sg-muted)]">
        {tr("Save your vehicles, track orders, and enjoy fast KSA delivery")}
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Full Name", "الاسم الكامل")}</label>
          <Input {...register("name")} placeholder={tr("Mohammed Al-Harbi")} />
          {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Email", "البريد الإلكتروني")}</label>
          <Input {...register("email")} type="email" placeholder="buyer@example.com" />
          {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Phone", "رقم الجوال")}</label>
          <Input {...register("phone")} placeholder={tr("+966 5X XXX XXXX")} dir="ltr" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Password", "كلمة المرور")}</label>
          <Input {...register("password")} type="password" placeholder="••••••••" />
          {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold">{t("Confirm Password", "تأكيد كلمة المرور")}</label>
          <Input {...register("password_confirmation")} type="password" placeholder="••••••••" />
          {errors.password_confirmation && (
            <p className="mt-1 text-xs text-red-600">{errors.password_confirmation.message}</p>
          )}
        </div>
        <Button type="submit" disabled={submitting} size="lg" className="w-full">
          {submitting ? t("Creating account...", "جارٍ الإنشاء...") : t("Create Account", "إنشاء الحساب")}
        </Button>
      </form>

      {(bootstrap?.feature_flags?.google_login ||
        bootstrap?.feature_flags?.facebook_login ||
        bootstrap?.feature_flags?.twitter_login) && (
        <div className="mt-5">
          <div className="mb-3 flex items-center gap-3 text-[11px] font-semibold text-[var(--sg-muted)]">
            <span className="h-px flex-1 bg-[var(--sg-border)]" />
            {tr("or sign up with")}
            <span className="h-px flex-1 bg-[var(--sg-border)]" />
          </div>
          <div className="grid gap-2">
            {bootstrap?.feature_flags?.google_login && (
              <a
                href={`/social-login/redirect/google?from=frontend&redirect=${encodeURIComponent("/customer/dashboard")}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--sg-border)] bg-white text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
              >
                {tr("Continue with Google")}
              </a>
            )}
            {bootstrap?.feature_flags?.facebook_login && (
              <a
                href={`/social-login/redirect/facebook?from=frontend&redirect=${encodeURIComponent("/customer/dashboard")}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--sg-border)] bg-white text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
              >
                {tr("Continue with Facebook")}
              </a>
            )}
            {bootstrap?.feature_flags?.twitter_login && (
              <a
                href={`/social-login/redirect/twitter?from=frontend&redirect=${encodeURIComponent("/customer/dashboard")}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--sg-border)] bg-white text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
              >
                {tr("Continue with X")}
              </a>
            )}
          </div>
        </div>
      )}

      <div className="mt-6 border-t border-[var(--sg-border)] pt-4 text-center text-xs text-[var(--sg-muted)] space-y-1.5">
        <div>
          {tr("Already registered?")}{" "}
          <Link href="/login" className="font-bold text-[var(--sg-red)] hover:underline">
            {t("Sign In", "تسجيل الدخول")}
          </Link>
        </div>
        <div>
          <Link href="/business/register" className="font-bold text-[var(--sg-black)] hover:underline">
            {tr("Register a B2B Workshop / Wholesale Account")}
          </Link>
        </div>
      </div>
    </div>
  );
}
