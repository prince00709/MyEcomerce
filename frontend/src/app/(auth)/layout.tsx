"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useApp } from "@/providers/AppProviders";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { tr } from "@/lib/i18n";

type AuthLayoutId = "boxed" | "free" | "focused";

const AUTH_LAYOUTS: AuthLayoutId[] = ["boxed", "free", "focused"];
const FALLBACK_LOGO = "/images/ecomercenext-logo.png";

function resolveAuthImage(
  pathname: string,
  portal: string | null,
  images: Record<string, string> | undefined
): string {
  if (!images) return "";
  if (pathname.startsWith("/register")) return images.customer_register_page_image || "";
  if (pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password")) {
    return images.forgot_password_page_image || "";
  }
  if (portal === "seller") return images.seller_login_page_image || "";
  return images.customer_login_page_image || "";
}

function AuthVisual({ imageUrl }: { imageUrl: string }) {
  const { bootstrap, isArabic } = useApp();
  const siteName = bootstrap?.site?.name || "ecomerceNext";
  return (
    <div className="relative hidden min-h-[280px] overflow-hidden bg-[#0f172a] md:block">
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 18% 20%, rgba(227,24,36,0.42), transparent 46%), linear-gradient(145deg, #111827 0%, #0f172a 55%, #1e293b 100%)",
          }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
      <div className="relative z-10 flex h-full flex-col justify-end p-8 text-white">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/70">
          {siteName}
        </p>
        <h2 className="mt-2 max-w-sm text-2xl font-black leading-tight">
          {tr("Genuine parts for workshops and wholesale buyers")}
        </h2>
      </div>
    </div>
  );
}

function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/login";
  const searchParams = useSearchParams();
  const { bootstrap, isArabic } = useApp();

  const preview = searchParams.get("preview_auth");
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
    <Link href="/" className="inline-flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoSrc}
        alt={bootstrap?.site?.name || "ecomerceNext"}
        className="h-11 w-auto object-contain"
        onError={(event) => {
          if (event.currentTarget.src !== window.location.origin + FALLBACK_LOGO) {
            event.currentTarget.src = FALLBACK_LOGO;
          }
        }}
      />
    </Link>
  );

  if (layout === "free") {
    return (
      <div className="grid min-h-screen bg-white md:grid-cols-2">
        <AuthVisual imageUrl={imageUrl} />
        <div className="flex min-h-screen flex-col">
          <header className="flex items-center justify-between px-6 py-5">
            {logo}
            <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link href="/" className="text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-red)]">
              {tr("Back to Storefront")}
            </Link>
            </div>
          </header>
          <main className="flex flex-1 items-center justify-center px-4 py-8">{children}</main>
        </div>
      </div>
    );
  }

  if (layout === "focused") {
    return (
      <div className="flex min-h-screen flex-col bg-[var(--sg-surface)]">
        <header className="flex items-center justify-between gap-3 px-4 py-6 sm:px-6">
          {logo}
          <LanguageSwitcher />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 pb-12">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--sg-surface)]">
      <header className="border-b border-[var(--sg-border)] bg-white py-4">
        <div className="sg-container flex items-center justify-between">
          {logo}
          <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link href="/" className="text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-red)]">
            {tr("Back to Storefront")}
          </Link>
          </div>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[var(--sg-border)] bg-white shadow-sm md:grid-cols-[1.05fr_0.95fr]">
          <AuthVisual imageUrl={imageUrl} />
          <div className="flex items-center justify-center p-4 sm:p-6">{children}</div>
        </div>
      </main>
    </div>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--sg-surface)]">
          <div className="h-40 w-full max-w-md animate-pulse rounded-2xl bg-white" />
        </div>
      }
    >
      <AuthShell>{children}</AuthShell>
    </Suspense>
  );
}
