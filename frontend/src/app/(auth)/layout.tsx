"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ShieldCheck, ShoppingBag, Sparkles, Truck } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { tr } from "@/lib/i18n";

type AuthLayoutId = "boxed" | "free" | "focused" | "glass_panel";

const AUTH_LAYOUTS: AuthLayoutId[] = ["boxed", "free", "focused", "glass_panel"];
const FALLBACK_LOGO = "/images/ecomercenext-logo.png";
const FALLBACK_LOGO_WHITE = "/images/ecomercenext-logo-white.png";

function resolveAuthImage(
  pathname: string,
  portal: string | null,
  images: Record<string, string> | undefined
): string {
  if (pathname.startsWith("/register")) {
    return images?.customer_register_page_image || "/images/auth/customer-register.jpg";
  }
  if (pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password")) {
    return images?.forgot_password_page_image || "/images/auth/forgot-password.jpg";
  }
  if (portal === "seller") {
    return images?.seller_login_page_image || "/images/auth/seller-login.jpg";
  }
  return images?.customer_login_page_image || "/images/auth/customer-login.jpg";
}

function AuthShowcasePanel({
  imageUrl,
  compact = false,
}: {
  imageUrl: string;
  compact?: boolean;
}) {
  const { bootstrap } = useApp();
  const prefersReducedMotion = useReducedMotion();
  const siteName = bootstrap?.site?.name || "ecomerceNext";
  const logoWhite = bootstrap?.site?.logo_white || FALLBACK_LOGO_WHITE;

  const highlights = [
    { icon: ShoppingBag, label: tr("Verified multi-vendor marketplace") },
    { icon: Truck, label: tr("Real-time order tracking & updates") },
    { icon: ShieldCheck, label: tr("Encrypted checkout & buyer protection") },
  ];

  return (
    <div
      className={`relative hidden overflow-hidden bg-slate-950 md:flex md:flex-col md:justify-between ${
        compact ? "min-h-[540px] p-8" : "min-h-screen p-10 lg:p-14"
      }`}
    >
      {imageUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={imageUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 18% 18%, rgba(99,102,241,0.42), transparent 48%), radial-gradient(circle at 82% 76%, rgba(16,185,129,0.26), transparent 52%), linear-gradient(145deg, #070b14 0%, #0f172a 52%, #172554 100%)",
          }}
        />
      )}

      {/* Subtle architectural grid overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/20" />

      {/* Top Brand Pill */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
        className="relative z-10 flex items-center justify-between"
      >
        <div className="inline-flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoWhite}
            alt={siteName}
            onError={(e) => {
              if (e.currentTarget.src !== window.location.origin + FALLBACK_LOGO_WHITE) {
                e.currentTarget.src = FALLBACK_LOGO_WHITE;
              }
            }}
            className="h-6 w-auto max-w-[130px] object-contain"
          />
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-white/85 backdrop-blur-md">
          <Sparkles className="h-3 w-3 text-emerald-300" />
          {tr("Unified Account")}
        </span>
      </motion.div>

      {/* Bottom Copy & Liquid-Glass Feature Strip */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.06, ease: [0.23, 1, 0.32, 1] }}
        className="relative z-10 space-y-6 text-white"
      >
        <div>
          <h2 className="max-w-md text-2xl font-black leading-[1.15] tracking-tight lg:text-3xl">
            {tr("Shop curated brands, track every delivery, and manage your store in one place.")}
          </h2>
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-white/75">
            {tr("Sign in as a customer, seller, or store administrator with instant access to your personalized workspace.")}
          </p>
        </div>

        <div className="space-y-2.5">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-center gap-3 rounded-2xl border border-white/12 bg-white/[0.07] px-3.5 py-2.5 backdrop-blur-md"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-xs font-semibold text-white/90">{item.label}</span>
              </div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}

function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/login";
  const searchParams = useSearchParams();
  const { bootstrap } = useApp();
  const prefersReducedMotion = useReducedMotion();

  const preview = searchParams.get("preview_auth");
  const isEmbed = searchParams.get("embed") === "1";
  const previewDir = searchParams.get("dir") === "rtl" ? "rtl" : searchParams.get("dir") === "ltr" ? "ltr" : undefined;

  const saved = bootstrap?.website?.auth_layout?.layout;
  const layout: AuthLayoutId = AUTH_LAYOUTS.includes(preview as AuthLayoutId)
    ? (preview as AuthLayoutId)
    : AUTH_LAYOUTS.includes(saved as AuthLayoutId)
      ? (saved as AuthLayoutId)
      : "boxed";

  const imageUrl = resolveAuthImage(
    pathname,
    searchParams.get("portal"),
    bootstrap?.website?.auth_layout?.images
  );
  const logoSrc = bootstrap?.site?.logo || FALLBACK_LOGO;

  const logo = (
    <Link href="/" className="inline-flex items-center gap-2 transition-transform duration-150 active:scale-[0.98]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoSrc}
        alt={bootstrap?.site?.name || "ecomerceNext"}
        className="h-10 w-auto max-w-[180px] object-contain"
        onError={(event) => {
          if (event.currentTarget.src !== window.location.origin + FALLBACK_LOGO) {
            event.currentTarget.src = FALLBACK_LOGO;
          }
        }}
      />
    </Link>
  );

  const animatedChildren = (
    <motion.div
      key={pathname}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
      className="w-full max-w-md"
    >
      {children}
    </motion.div>
  );

  if (layout === "glass_panel") {
    return (
      <div
        dir={previewDir}
        className="relative flex min-h-screen flex-col overflow-hidden bg-slate-950"
      >
        {/* Full-bleed Ambient Artwork Backdrop */}
        {imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={imageUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-50 blur-[2px]"
          />
        ) : null}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 18% 22%, rgba(99, 102, 241, 0.45), transparent 46%), radial-gradient(circle at 82% 78%, rgba(14, 165, 233, 0.36), transparent 48%), linear-gradient(155deg, rgba(7, 11, 20, 0.72) 0%, rgba(15, 23, 42, 0.84) 100%)",
          }}
        />

        {!isEmbed && (
          <header className="relative z-10 flex items-center justify-between gap-3 px-5 py-5 sm:px-8">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 backdrop-blur-xl transition active:scale-[0.98]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bootstrap?.site?.logo_white || FALLBACK_LOGO_WHITE}
                alt={bootstrap?.site?.name || "ecomerceNext"}
                className="h-7 w-auto max-w-[150px] object-contain"
              />
            </Link>
            <div className="flex items-center gap-2.5">
              <LanguageSwitcher />
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-xl transition hover:bg-white/20"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {tr("Storefront")}
              </Link>
            </div>
          </header>
        )}

        <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
          <div className="w-full max-w-[460px] rounded-[2rem] border border-white/25 bg-white/15 p-3 shadow-[0_28px_80px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:p-4">
            <div className="rounded-[1.45rem] bg-white/92 shadow-inner backdrop-blur-md">
              {animatedChildren}
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (layout === "free") {
    return (
      <div dir={previewDir} className="grid min-h-screen bg-slate-50 md:grid-cols-2">
        <AuthShowcasePanel imageUrl={imageUrl} />
        <div className="flex min-h-screen flex-col bg-white">
          {!isEmbed && (
            <header className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              {logo}
              <div className="flex items-center gap-3">
                <LanguageSwitcher />
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-slate-900 hover:text-slate-950"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {tr("Storefront")}
                </Link>
              </div>
            </header>
          )}
          <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
            {animatedChildren}
          </main>
        </div>
      </div>
    );
  }

  if (layout === "focused") {
    return (
      <div
        dir={previewDir}
        className="relative flex min-h-screen flex-col overflow-hidden bg-slate-50"
        style={{
          backgroundImage:
            "radial-gradient(circle at 12% 14%, rgba(99,102,241,0.12), transparent 42%), radial-gradient(circle at 88% 82%, rgba(16,185,129,0.10), transparent 44%)",
        }}
      >
        {!isEmbed && (
          <header className="flex items-center justify-between gap-3 px-5 py-5 sm:px-8">
            {logo}
            <div className="flex items-center gap-3">
              <LanguageSwitcher />
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-1.5 text-xs font-bold text-slate-700 backdrop-blur-md transition hover:border-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {tr("Storefront")}
              </Link>
            </div>
          </header>
        )}
        <main className="flex flex-1 items-center justify-center px-4 py-8">
          {animatedChildren}
        </main>
      </div>
    );
  }

  // Default: Boxed Split Glass Showcase
  return (
    <div
      dir={previewDir}
      className="flex min-h-screen flex-col bg-slate-50"
      style={{
        backgroundImage:
          "radial-gradient(circle at 16% 10%, rgba(99,102,241,0.10), transparent 44%), radial-gradient(circle at 88% 90%, rgba(15,23,42,0.06), transparent 44%)",
      }}
    >
      {!isEmbed && (
        <header className="border-b border-slate-200/80 bg-white/85 py-3.5 backdrop-blur-md">
          <div className="sg-container flex items-center justify-between">
            {logo}
            <div className="flex items-center gap-3">
              <LanguageSwitcher />
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-slate-900 hover:text-slate-950"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {tr("Back to Storefront")}
              </Link>
            </div>
          </div>
        </header>
      )}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-10">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-24px_rgba(15,23,42,0.22)] md:grid-cols-[1.05fr_0.95fr]">
          <AuthShowcasePanel imageUrl={imageUrl} compact />
          <div className="flex items-center justify-center p-5 sm:p-8">{animatedChildren}</div>
        </div>
      </main>
    </div>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="h-96 w-full max-w-md animate-pulse rounded-3xl bg-white shadow-sm" />
        </div>
      }
    >
      <AuthShell>{children}</AuthShell>
    </Suspense>
  );
}
