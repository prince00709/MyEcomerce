"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, Mail, ShieldCheck, Store, User } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse, UserProfile } from "@/types";
import { tr } from "@/lib/i18n";
import { getRecaptchaToken } from "@/lib/recaptcha";

const loginSchema = z.object({
  email: z.string().min(3, { error: () => tr("Email or phone is required") }),
  password: z.string().min(4, { error: () => tr("Password is required") }),
  remember: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function getSafeRedirectPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }
  return trimmed;
}

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isArabic, t, refreshBootstrap, bootstrap } = useApp();

  const initialPortal = (searchParams.get("portal") as "customer" | "seller" | "admin") || "customer";
  const nextUrl = getSafeRedirectPath(searchParams.get("next") || searchParams.get("redirect"));
  const [portal, setPortal] = useState<"customer" | "seller" | "admin">(initialPortal);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", remember: true },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      const recaptchaToken = await getRecaptchaToken(bootstrap?.integrations?.google_recaptcha, "login");
      const res = await apiClient.post<ApiResponse<{ user: UserProfile; redirect_to: string }>>(
        "/auth/login",
        {
          ...values,
          portal,
          ...(recaptchaToken ? { "g-recaptcha-response": recaptchaToken } : {}),
        }
      );
      if (res.data.success) {
        await refreshBootstrap();
        notify.success(res.data.message || tr("Signed in successfully"));
        router.push(nextUrl || res.data.data.redirect_to || "/customer/dashboard");
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Invalid login credentials")));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-sm sm:p-8">
      {searchParams.get("social_error") === "1" && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-700">
          {tr("Social login failed. Please try again.")}
        </p>
      )}

      <div className="mb-6 text-center">
        <h1 className="text-2xl font-extrabold text-[var(--sg-black)]">
          {t("Sign In to ecomerceNext", "تسجيل الدخول إلى إيكوميرس نكست")}
        </h1>
        <p className="mt-1 text-xs text-[var(--sg-muted)]">
          {tr("Select your account portal to access orders, pricing, and management tools")}
        </p>
      </div>

      {/* Role Portal Tabs */}
      <div className="mb-6 grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--sg-surface)] p-1">
        {[
          { id: "customer", label: tr("Customer"), icon: User },
          { id: "seller", label: tr("Seller"), icon: Store },
          { id: "admin", label: tr("Admin"), icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = portal === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPortal(tab.id as "customer" | "seller" | "admin")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                active ? "bg-white text-[var(--sg-red)] shadow-xs" : "text-[var(--sg-muted)] hover:text-[var(--sg-ink)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-[var(--sg-ink)]">
            {t("Email or Phone", "البريد الإلكتروني أو رقم الجوال")}
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3.5 top-3.5 h-4 w-4 text-[var(--sg-subtle)]" />
            <Input
              {...register("email")}
              placeholder="name@company.sa"
              className="ps-10"
              autoComplete="username"
            />
          </div>
          {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-bold text-[var(--sg-ink)]">{t("Password", "كلمة المرور")}</label>
            <Link href="/forgot-password" className="text-xs font-semibold text-[var(--sg-red)] hover:underline">
              {t("Forgot password?", "نسيت كلمة المرور؟")}
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute start-3.5 top-3.5 h-4 w-4 text-[var(--sg-subtle)]" />
            <Input
              {...register("password")}
              type="password"
              placeholder="••••••••"
              className="ps-10"
              autoComplete="current-password"
            />
          </div>
          {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--sg-ink-2)] cursor-pointer">
          <input type="checkbox" {...register("remember")} className="rounded border-[var(--sg-border)] accent-[var(--sg-red)]" />
          <span>{t("Keep me signed in", "تذكر تسجيل الدخول")}</span>
        </label>

        <Button type="submit" disabled={submitting} className="w-full" size="lg">
          {submitting ? t("Signing in...", "جارٍ الدخول...") : t("Sign In", "تسجيل الدخول")}
        </Button>
      </form>

      {portal === "customer" &&
        (bootstrap?.feature_flags?.google_login ||
          bootstrap?.feature_flags?.facebook_login ||
          bootstrap?.feature_flags?.twitter_login) && (
          <div className="mt-5">
            <div className="mb-3 flex items-center gap-3 text-[11px] font-semibold text-[var(--sg-muted)]">
              <span className="h-px flex-1 bg-[var(--sg-border)]" />
              {tr("or continue with")}
              <span className="h-px flex-1 bg-[var(--sg-border)]" />
            </div>
            <div className="grid gap-2">
              {bootstrap?.feature_flags?.google_login && (
                <a
                  href={`/social-login/redirect/google?from=frontend&redirect=${encodeURIComponent(nextUrl || "/")}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--sg-border)] bg-white text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
                >
                  {tr("Continue with Google")}
                </a>
              )}
              {bootstrap?.feature_flags?.facebook_login && (
                <a
                  href={`/social-login/redirect/facebook?from=frontend&redirect=${encodeURIComponent(nextUrl || "/")}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--sg-border)] bg-white text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
                >
                  {tr("Continue with Facebook")}
                </a>
              )}
              {bootstrap?.feature_flags?.twitter_login && (
                <a
                  href={`/social-login/redirect/twitter?from=frontend&redirect=${encodeURIComponent(nextUrl || "/")}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--sg-border)] bg-white text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)]"
                >
                  {tr("Continue with X")}
                </a>
              )}
            </div>
          </div>
        )}

      {searchParams.get("social_error") === "1" && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-700">
          {tr("Social login failed. Please try again.")}
        </p>
      )}

      <div className="mt-6 border-t border-[var(--sg-border)] pt-5 text-center text-xs text-[var(--sg-muted)] space-y-2">
        <div>
          {tr("New to ecomerceNext?")}{" "}
          <Link href="/register" className="font-bold text-[var(--sg-red)] hover:underline">
            {t("Create Account", "إنشاء حساب جديد")}
          </Link>
        </div>
        <div>
          {tr("Workshop or wholesale buyer?")}{" "}
          <Link href="/business/register" className="font-bold text-[var(--sg-black)] hover:underline">
            {t("Register B2B Account", "تسجيل حساب أعمال B2B")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="h-96 w-full max-w-md rounded-2xl bg-white p-8 animate-pulse" />}>
      <LoginFormInner />
    </Suspense>
  );
}
