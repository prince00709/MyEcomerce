"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock, Mail, ShieldCheck, Store, User } from "lucide-react";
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
type PortalType = "customer" | "seller" | "admin";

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
  const { t, refreshBootstrap, bootstrap } = useApp();
  const prefersReducedMotion = useReducedMotion();

  const initialPortal = (searchParams.get("portal") as PortalType) || "customer";
  const nextUrl = getSafeRedirectPath(searchParams.get("next") || searchParams.get("redirect"));
  const [portal, setPortal] = useState<PortalType>(initialPortal);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [twoFactorChallenge, setTwoFactorChallenge] = useState<{
    token: string;
    expiresAt: number;
  } | null>(null);
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [twoFactorInput, setTwoFactorInput] = useState("");
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [verifyingTwoFactor, setVerifyingTwoFactor] = useState(false);

  const siteName = bootstrap?.site?.name || "ecomerceNext";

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
    setTwoFactorError(null);
    try {
      const recaptchaToken = await getRecaptchaToken(bootstrap?.integrations?.google_recaptcha, "login");
      const res = await apiClient.post<
        ApiResponse<{
          requires_two_factor?: boolean;
          challenge_token?: string;
          challenge_expires_in?: number;
          user: UserProfile | null;
          redirect_to: string | null;
        }>
      >("/auth/login", {
        ...values,
        portal,
        ...(recaptchaToken ? { "g-recaptcha-response": recaptchaToken } : {}),
      });
      if (res.data.success) {
        if (res.data.data?.requires_two_factor && res.data.data?.challenge_token) {
          const ttlSec = Number(res.data.data.challenge_expires_in || 300);
          setTwoFactorChallenge({
            token: res.data.data.challenge_token,
            expiresAt: Date.now() + ttlSec * 1000,
          });
          setUseRecoveryCode(false);
          setTwoFactorInput("");
          setTwoFactorError(null);
          notify.info(res.data.message || tr("Enter your two-factor authentication code."));
          return;
        }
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

  const handleTwoFactorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorChallenge) return;

    if (Date.now() > twoFactorChallenge.expiresAt) {
      const msg = tr("Your verification session expired. Please sign in again.");
      setTwoFactorError(msg);
      notify.error(msg);
      setTwoFactorChallenge(null);
      return;
    }

    const trimmed = twoFactorInput.trim();
    if (!trimmed) {
      setTwoFactorError(
        useRecoveryCode
          ? tr("Please enter a recovery code.")
          : tr("Please enter the 6-digit code from your authenticator app.")
      );
      return;
    }

    setVerifyingTwoFactor(true);
    setTwoFactorError(null);
    try {
      const payload = useRecoveryCode
        ? { challenge_token: twoFactorChallenge.token, recovery_code: trimmed }
        : { challenge_token: twoFactorChallenge.token, code: trimmed };

      const res = await apiClient.post<
        ApiResponse<{
          user: UserProfile;
          redirect_to: string;
          used_recovery_code?: boolean;
          recovery_codes_remaining?: number;
        }>
      >("/auth/two-factor/challenge", payload);

      if (res.data.success) {
        setTwoFactorChallenge(null);
        setTwoFactorInput("");
        await refreshBootstrap();
        notify.success(res.data.message || tr("Signed in successfully"));
        if (
          res.data.data?.used_recovery_code &&
          typeof res.data.data.recovery_codes_remaining === "number" &&
          res.data.data.recovery_codes_remaining <= 2
        ) {
          notify.info(
            tr("Low recovery codes remaining ({count}). Regenerate recovery codes in Account Security.", {
              count: res.data.data.recovery_codes_remaining,
            })
          );
        }
        router.push(nextUrl || res.data.data.redirect_to || "/admin/dashboard");
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, tr("Invalid verification code."));
      setTwoFactorError(msg);
      notify.error(msg);
    } finally {
      setVerifyingTwoFactor(false);
    }
  };

  if (twoFactorChallenge) {
    return (
      <div className="w-full rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-sm backdrop-blur-md sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
            {useRecoveryCode ? <KeyRound className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-950">
            {tr("Two-Factor Verification")}
          </h1>
          <p className="mt-1.5 text-xs text-slate-500">
            {useRecoveryCode
              ? tr("Enter one of your single-use backup recovery codes.")
              : tr("Enter the 6-digit code from your authenticator app to finish signing in.")}
          </p>
        </div>

        <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-800">
              {useRecoveryCode ? tr("Recovery Code") : tr("Authenticator Code")}
            </label>
            <Input
              value={twoFactorInput}
              onChange={(e) => {
                setTwoFactorInput(e.target.value);
                if (twoFactorError) setTwoFactorError(null);
              }}
              placeholder={useRecoveryCode ? "XXXX-XXXX-XXXX" : "000000"}
              inputMode={useRecoveryCode ? "text" : "numeric"}
              autoComplete="one-time-code"
              maxLength={useRecoveryCode ? 24 : 8}
              className="text-center font-mono text-base tracking-[0.22em]"
              autoFocus
            />
            {twoFactorError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
                {twoFactorError}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={verifyingTwoFactor}
            className="w-full transition-transform active:scale-[0.98]"
            size="lg"
          >
            {verifyingTwoFactor && <Loader2 className="h-4 w-4 animate-spin" />}
            {verifyingTwoFactor ? tr("Verifying...") : tr("Verify & Sign In")}
          </Button>
        </form>

        <div className="mt-5 flex flex-col gap-2.5 border-t border-slate-100 pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setUseRecoveryCode((prev) => !prev);
              setTwoFactorInput("");
              setTwoFactorError(null);
            }}
            className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            {useRecoveryCode
              ? tr("Use authenticator app code instead")
              : tr("Lost your authenticator? Use a recovery code")}
          </button>

          <button
            type="button"
            onClick={() => {
              setTwoFactorChallenge(null);
              setTwoFactorInput("");
              setTwoFactorError(null);
            }}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{tr("Back to sign in")}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-sm backdrop-blur-md sm:p-8">
      {searchParams.get("social_error") === "1" && (
        <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
          {tr("Social sign-in could not be completed. Please try again.")}
        </p>
      )}

      <div className="mb-6 text-center">
        <h1 className="text-2xl font-black tracking-tight text-slate-950">
          {t(`Sign in to ${siteName}`, `تسجيل الدخول إلى ${siteName}`)}
        </h1>
        <p className="mt-1.5 text-xs text-slate-500">
          {tr("Choose your portal to access orders, store tools, or admin controls.")}
        </p>
      </div>

      {/* Animated Role Portal Switcher */}
      <div className="relative mb-6 grid grid-cols-3 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1">
        {(
          [
            { id: "customer" as const, label: tr("Customer"), icon: User },
            { id: "seller" as const, label: tr("Seller"), icon: Store },
            { id: "admin" as const, label: tr("Admin"), icon: ShieldCheck },
          ]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = portal === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPortal(tab.id)}
              className={`relative z-10 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
                active ? "text-slate-950" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="auth-portal-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 460, damping: 34 }
                  }
                  className="absolute inset-0 -z-10 rounded-xl bg-white shadow-xs ring-1 ring-slate-200/70"
                />
              )}
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-800">
            {t("Email or Phone", "البريد الإلكتروني أو رقم الجوال")}
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              {...register("email")}
              placeholder="you@example.com"
              className="ps-10"
              autoComplete="username"
            />
          </div>
          {errors.email && <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800">{t("Password", "كلمة المرور")}</label>
            <Link href="/forgot-password" className="text-xs font-semibold text-indigo-600 hover:underline">
              {t("Forgot password?", "نسيت كلمة المرور؟")}
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute start-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              {...register("password")}
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              className="ps-10 pe-11"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? tr("Hide password") : tr("Show password")}
              className="absolute end-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs font-medium text-rose-600">{errors.password.message}</p>}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            {...register("remember")}
            className="h-4 w-4 rounded border-slate-300 accent-slate-950"
          />
          <span>{t("Keep me signed in", "تذكر تسجيل الدخول")}</span>
        </label>

        <Button
          type="submit"
          disabled={submitting}
          className="w-full transition-transform active:scale-[0.98]"
          size="lg"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? t("Signing in...", "جارٍ الدخول...") : t("Sign In", "تسجيل الدخول")}
        </Button>
      </form>

      {portal === "customer" &&
        (bootstrap?.feature_flags?.google_login ||
          bootstrap?.feature_flags?.facebook_login ||
          bootstrap?.feature_flags?.twitter_login) && (
          <div className="mt-5">
            <div className="mb-3 flex items-center gap-3 text-[11px] font-semibold text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              {tr("or continue with")}
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid gap-2">
              {bootstrap?.feature_flags?.google_login && (
                <a
                  href={`/social-login/redirect/google?from=frontend&redirect=${encodeURIComponent(nextUrl || "/")}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98]"
                >
                  {tr("Continue with Google")}
                </a>
              )}
              {bootstrap?.feature_flags?.facebook_login && (
                <a
                  href={`/social-login/redirect/facebook?from=frontend&redirect=${encodeURIComponent(nextUrl || "/")}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98]"
                >
                  {tr("Continue with Facebook")}
                </a>
              )}
              {bootstrap?.feature_flags?.twitter_login && (
                <a
                  href={`/social-login/redirect/twitter?from=frontend&redirect=${encodeURIComponent(nextUrl || "/")}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98]"
                >
                  {tr("Continue with X")}
                </a>
              )}
            </div>
          </div>
        )}

      <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
        <div>
          {tr("New to {siteName}?", { siteName })}{" "}
          <Link href="/register" className="font-bold text-slate-950 hover:underline">
            {t("Create Account", "إنشاء حساب جديد")}
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <Link href="/seller/register" className="font-semibold text-indigo-600 hover:underline">
            {tr("Open a Seller Store")}
          </Link>
          <span className="text-slate-300">·</span>
          <Link href="/business/register" className="font-semibold text-slate-700 hover:underline">
            {t("Wholesale B2B Account", "حساب أعمال B2B")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-3xl bg-white p-8" />}>
      <LoginFormInner />
    </Suspense>
  );
}
