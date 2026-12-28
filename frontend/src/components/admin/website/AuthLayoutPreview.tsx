"use client";

import React, { useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { tr } from "@/lib/i18n";

export type AuthPreviewDirection = "ltr" | "rtl";
type AuthPreviewRoute = "/login" | "/register" | "/forgot-password";

/**
 * Instant, zero-network architectural miniature for the 3 Authentication layouts.
 * Clicking View opens the full interactive live auth iframe on demand.
 */
export function AuthLayoutThumbnail({
  layout,
  direction = "ltr",
  alt,
}: {
  layout: string;
  direction?: AuthPreviewDirection;
  alt?: string;
}) {
  const isRtl = direction === "rtl";

  const formMock = (
    <div className="flex w-full flex-col justify-center gap-2 rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
      <div className="mx-auto h-2.5 w-20 rounded bg-slate-900" />
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5">
        <span className="h-3 rounded bg-white shadow-2xs" />
        <span className="h-3 rounded" />
        <span className="h-3 rounded" />
      </div>
      <div className="h-4 w-full rounded-md border border-slate-200 bg-slate-50" />
      <div className="h-4 w-full rounded-md border border-slate-200 bg-slate-50" />
      <div className="h-4.5 w-full rounded-md bg-slate-950" />
    </div>
  );

  const artworkMock = (
    <div
      className="flex h-full flex-col justify-between rounded-xl p-3 text-white"
      style={{
        background:
          "radial-gradient(circle at 20% 20%, rgba(99,102,241,0.5), transparent 55%), linear-gradient(145deg, #070B14 0%, #0F172A 60%, #172554 100%)",
      }}
    >
      <span className="h-2 w-12 rounded bg-white/30" />
      <div className="space-y-1.5">
        <div className="h-2.5 w-4/5 rounded bg-white/90" />
        <div className="h-1.5 w-3/5 rounded bg-white/50" />
        <div className="h-4 w-full rounded-lg bg-white/10" />
      </div>
    </div>
  );

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      aria-label={alt || `${layout} auth layout miniature`}
      className="flex h-full w-full items-center justify-center bg-slate-100 p-4 select-none"
    >
      {layout === "glass_panel" ? (
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-700/60 p-4"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, rgba(99,102,241,0.55), transparent 52%), radial-gradient(circle at 80% 80%, rgba(14,165,233,0.45), transparent 52%), #0F172A",
          }}
        >
          <div className="w-4/5 max-w-[195px] rounded-2xl border border-white/30 bg-white/15 p-2 shadow-xl backdrop-blur-md">
            {formMock}
          </div>
        </div>
      ) : layout === "free" ? (
        <div className="grid h-full w-full grid-cols-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-full p-2">{artworkMock}</div>
          <div className="flex items-center justify-center p-3">{formMock}</div>
        </div>
      ) : layout === "focused" ? (
        <div
          className="flex h-full w-full items-center justify-center rounded-2xl border border-slate-200/80 p-5"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, rgba(99,102,241,0.14), transparent 50%), #F8FAFC",
          }}
        >
          <div className="w-3/4 max-w-[190px]">{formMock}</div>
        </div>
      ) : (
        <div className="grid h-5/6 w-11/12 grid-cols-2 gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          {artworkMock}
          <div className="flex items-center justify-center p-1">{formMock}</div>
        </div>
      )}
    </div>
  );
}

/**
 * Interactive full-size authentication layout inspector with route & viewport switchers.
 */
export function AuthLayoutPreview({
  layout,
  direction,
  onDirectionChange,
}: {
  layout: string;
  direction: AuthPreviewDirection;
  onDirectionChange: (dir: AuthPreviewDirection) => void;
  isArabic?: boolean;
}) {
  const [route, setRoute] = useState<AuthPreviewRoute>("/login");
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const iframeSrc = `${route}?preview_auth=${encodeURIComponent(layout)}&embed=1&dir=${direction}`;

  const widthClass =
    viewport === "mobile" ? "w-[390px]" : viewport === "tablet" ? "w-[768px]" : "w-full";

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-2.5">
        <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
          {(
            [
              { href: "/login" as const, label: tr("Sign In") },
              { href: "/register" as const, label: tr("Register") },
              { href: "/forgot-password" as const, label: tr("Forgot Password") },
            ]
          ).map((r) => (
            <button
              key={r.href}
              type="button"
              onClick={() => setRoute(r.href)}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                route === r.href
                  ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
            {(
              [
                { id: "desktop" as const, icon: Monitor },
                { id: "tablet" as const, icon: Tablet },
                { id: "mobile" as const, icon: Smartphone },
              ]
            ).map((vp) => {
              const Icon = vp.icon;
              return (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setViewport(vp.id)}
                  className={`rounded-md p-1.5 transition cursor-pointer ${
                    viewport === vp.id
                      ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
            <button
              type="button"
              onClick={() => onDirectionChange("ltr")}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                direction === "ltr"
                  ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              LTR
            </button>
            <button
              type="button"
              onClick={() => onDirectionChange("rtl")}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                direction === "rtl"
                  ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                  : "text-[var(--admin-muted)]"
              }`}
            >
              RTL
            </button>
          </div>
        </div>
      </div>

      <div className="flex w-full justify-center overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-slate-900/5 p-3">
        <iframe
          key={`${route}-${layout}-${direction}-${viewport}`}
          title={`${layout} auth live preview`}
          src={iframeSrc}
          className={`${widthClass} h-[66vh] max-w-full rounded-xl border border-[var(--admin-line)] bg-white shadow-lg transition-[width] duration-200`}
        />
      </div>
    </div>
  );
}
