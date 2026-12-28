"use client";

import React, { useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { tr } from "@/lib/i18n";

export type PreviewDirection = "ltr" | "rtl";
type ViewportSize = "desktop" | "tablet" | "mobile";

/**
 * Instant, zero-network architectural UI miniature for each of the 8 homepage layouts.
 * Prevents spawning 8 simultaneous SSR iframes on grid load while keeping View modal 100% live.
 */
export function HomepageTemplateThumbnail({
  template,
  direction = "ltr",
  alt,
}: {
  template: string;
  direction?: PreviewDirection;
  previewImage?: string;
  alt?: string;
}) {
  const isRtl = direction === "rtl";

  const themes: Record<
    string,
    { bg: string; heroBg: string; accent: string; pill: string; cardBg: string; darkHero: boolean; style: string }
  > = {
    metro: {
      bg: "#FFFFFF",
      heroBg: "linear-gradient(135deg, #18181B 0%, #27272A 100%)",
      accent: "#FBBF24",
      pill: "BENTO + 3D",
      cardBg: "#F4F4F5",
      darkHero: true,
      style: "bento",
    },
    ecomercenext_default: {
      bg: "#FFFFFF",
      heroBg: "linear-gradient(125deg, #020617 0%, #0F172A 60%, #1E293B 100%)",
      accent: "#6366F1",
      pill: "FLAGSHIP",
      cardBg: "#F1F5F9",
      darkHero: true,
      style: "split",
    },
    ecomercenext_motion: {
      bg: "#FFFFFF",
      heroBg: "linear-gradient(120deg, #F8FAFC 0%, #EEF2FF 55%, #E0E7FF 100%)",
      accent: "#4F46E5",
      pill: "MOTION PRO",
      cardBg: "#F8FAFC",
      darkHero: false,
      style: "kinetic",
    },
    napa_pro: {
      bg: "#FFFFFF",
      heroBg: "linear-gradient(120deg, #070B19 0%, #0B1B7A 100%)",
      accent: "#F6BE13",
      pill: "NAVY & GOLD",
      cardBg: "#F6F7FB",
      darkHero: true,
      style: "department",
    },
    classic: {
      bg: "#F8FAFC",
      heroBg: "linear-gradient(120deg, #0F172A 0%, #1E293B 100%)",
      accent: "#0F172A",
      pill: "CLASSIC",
      cardBg: "#FFFFFF",
      darkHero: true,
      style: "classic",
    },
    minima: {
      bg: "#FFFFFF",
      heroBg: "#F9F9F7",
      accent: "#18181B",
      pill: "EDITORIAL",
      cardBg: "#F4F4F5",
      darkHero: false,
      style: "minima",
    },
    megamart: {
      bg: "#F1F5F9",
      heroBg: "linear-gradient(135deg, #0F172A 0%, #312E81 100%)",
      accent: "#F59E0B",
      pill: "SUPERSTORE",
      cardBg: "#FFFFFF",
      darkHero: true,
      style: "megamart",
    },
    reclassic: {
      bg: "#FFFFFF",
      heroBg: "linear-gradient(135deg, #09090B 0%, #1E1B4B 100%)",
      accent: "#4F46E5",
      pill: "HIGH CONTRAST",
      cardBg: "#F8FAFC",
      darkHero: true,
      style: "reclassic",
    },
  };

  const t = themes[template] || themes.ecomercenext_default;

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      aria-label={alt || `${template} layout miniature`}
      style={{ backgroundColor: t.bg }}
      className="relative h-full w-full overflow-hidden select-none"
    >
      {/* Full-page tall preview canvas that smoothly auto-scrolls on parent card hover */}
      <div
        className="flex w-full flex-col gap-2.5 p-3 transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] will-change-transform motion-safe:group-hover:duration-[5200ms] motion-safe:group-hover:ease-in-out motion-safe:group-hover:[transform:translateY(calc(-100%+296px))]"
      >
        {/* 1. Mini Storefront Topbar */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 shadow-2xs">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.accent }} />
            <span className="h-2 w-12 rounded bg-slate-800" />
          </div>
          <div className="h-2 w-24 rounded-full bg-slate-200" />
          <div className="flex items-center gap-1">
            <span className="h-2 w-4 rounded bg-slate-300" />
            <span className="h-2.5 w-6 rounded bg-slate-900" />
          </div>
        </div>

        {/* 2. Layout-Specific Hero Miniature */}
        {t.style === "bento" ? (
          <div className="grid h-[132px] grid-cols-12 gap-2">
            <div
              style={{ background: t.heroBg }}
              className="col-span-8 flex flex-col justify-between rounded-xl p-3 text-white"
            >
              <span
                className="w-fit rounded-full px-2 py-0.5 text-[8px] font-black text-zinc-950"
                style={{ backgroundColor: t.accent }}
              >
                {t.pill}
              </span>
              <div className="space-y-1.5">
                <div className="h-2.5 w-3/4 rounded bg-white/90" />
                <div className="h-2 w-1/2 rounded bg-white/50" />
                <div className="flex gap-1.5 pt-1">
                  <span className="h-3.5 w-14 rounded-full" style={{ backgroundColor: t.accent }} />
                  <span className="h-3.5 w-12 rounded-full bg-white/20" />
                </div>
              </div>
            </div>
            <div className="col-span-4 flex flex-col gap-2">
              <div className="flex-1 rounded-xl bg-rose-950/90 p-2">
                <div className="h-1.5 w-10 rounded bg-rose-400" />
                <div className="mt-2 h-2 w-full rounded bg-white/75" />
              </div>
              <div className="flex-1 rounded-xl bg-zinc-900 p-2">
                <div className="h-1.5 w-10 rounded bg-amber-400" />
                <div className="mt-2 h-2 w-full rounded bg-white/75" />
              </div>
            </div>
          </div>
        ) : t.style === "megamart" ? (
          <div className="grid h-[132px] grid-cols-12 gap-2">
            <div className="col-span-3 space-y-1.5 rounded-xl border border-slate-200 bg-white p-2">
              <div className="h-2 w-full rounded bg-slate-900" />
              <div className="h-1.5 w-4/5 rounded bg-slate-200" />
              <div className="h-1.5 w-3/4 rounded bg-slate-200" />
              <div className="h-1.5 w-5/6 rounded bg-slate-200" />
              <div className="h-1.5 w-2/3 rounded bg-slate-200" />
            </div>
            <div
              style={{ background: t.heroBg }}
              className="col-span-6 flex flex-col justify-between rounded-xl p-3 text-white"
            >
              <span className="w-fit rounded-full bg-amber-400 px-2 py-0.5 text-[8px] font-black text-slate-950">
                {t.pill}
              </span>
              <div className="space-y-1.5">
                <div className="h-2.5 w-4/5 rounded bg-white/90" />
                <div className="h-2 w-3/5 rounded bg-white/50" />
                <span className="mt-1 inline-block h-3.5 w-14 rounded-md bg-white" />
              </div>
            </div>
            <div className="col-span-3 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-2">
              <span className="h-2 w-10 rounded-full bg-rose-500/80" />
              <div className="my-1.5 flex-1 rounded-lg bg-slate-100" />
              <div className="h-2 w-full rounded bg-slate-800" />
            </div>
          </div>
        ) : t.style === "minima" ? (
          <div
            style={{ background: t.heroBg }}
            className="flex h-[132px] flex-col items-center justify-center gap-2 rounded-xl border border-slate-200/80 p-4 text-center"
          >
            <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[8px] font-bold text-slate-700">
              {t.pill}
            </span>
            <div className="h-3 w-3/5 rounded bg-slate-900" />
            <div className="h-2 w-2/5 rounded bg-slate-400" />
            <div className="flex gap-1.5 pt-1">
              <span className="h-3.5 w-14 rounded-full bg-slate-950" />
              <span className="h-3.5 w-14 rounded-full border border-slate-300 bg-white" />
            </div>
          </div>
        ) : (
          <div
            style={{ background: t.heroBg }}
            className={`grid h-[132px] grid-cols-12 items-center gap-2 rounded-xl p-3 ${
              t.darkHero ? "text-white" : "border border-slate-200/80 text-slate-900"
            }`}
          >
            <div className="col-span-7 space-y-1.5">
              <span
                className="inline-block rounded-full px-2 py-0.5 text-[8px] font-black"
                style={{
                  backgroundColor: t.accent,
                  color: t.accent === "#F6BE13" || t.accent === "#FBBF24" ? "#081259" : "#FFFFFF",
                }}
              >
                {t.pill}
              </span>
              <div className={`h-2.5 w-4/5 rounded ${t.darkHero ? "bg-white/90" : "bg-slate-900"}`} />
              <div className={`h-2 w-3/5 rounded ${t.darkHero ? "bg-white/50" : "bg-slate-500"}`} />
              <div className="flex gap-1.5 pt-1">
                <span
                  className="h-3.5 w-14 rounded-md"
                  style={{ backgroundColor: t.darkHero ? "#FFFFFF" : "#0F172A" }}
                />
                <span
                  className={`h-3.5 w-12 rounded-md ${t.darkHero ? "bg-white/20" : "bg-slate-300"}`}
                />
              </div>
            </div>
            <div className="col-span-5 rounded-xl border border-white/20 bg-white/90 p-2 shadow-xs">
              <div className="h-2 w-3/4 rounded bg-slate-800" />
              <div className="mt-1.5 h-3.5 w-full rounded bg-slate-200" />
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                <div className="h-4 rounded bg-slate-100" />
                <div className="h-4 rounded bg-slate-100" />
              </div>
            </div>
          </div>
        )}

        {/* 3. Featured Categories Row */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-16 rounded bg-slate-700/80" />
            <span className="h-1.5 w-8 rounded bg-slate-300" />
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                style={{ backgroundColor: t.cardBg }}
                className="flex flex-col items-center gap-1 rounded-lg border border-slate-200/70 p-1.5"
              >
                <span className="h-5 w-5 rounded-full bg-slate-300/80" />
                <span className="h-1.5 w-4/5 rounded bg-slate-500/50" />
              </div>
            ))}
          </div>
        </div>

        {/* 4. Flash Deals / Featured Products Row */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-20 rounded bg-slate-800" />
            <span className="h-2 w-10 rounded-full" style={{ backgroundColor: t.accent }} />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                style={{ backgroundColor: t.cardBg }}
                className="rounded-lg border border-slate-200/70 p-1.5"
              >
                <div className="h-10 rounded bg-slate-200/85" />
                <div className="mt-1.5 h-1.5 w-4/5 rounded bg-slate-700/70" />
                <div className="mt-1 h-1.5 w-1/2 rounded" style={{ backgroundColor: t.accent }} />
              </div>
            ))}
          </div>
        </div>

        {/* 5. Dual Promotional Campaign Banners */}
        <div className="grid grid-cols-2 gap-2">
          <div style={{ background: t.heroBg }} className="h-16 rounded-xl p-2.5 flex flex-col justify-between">
            <span className="h-1.5 w-10 rounded-full" style={{ backgroundColor: t.accent }} />
            <div className="space-y-1">
              <div className={`h-2 w-3/4 rounded ${t.darkHero ? "bg-white/85" : "bg-slate-900"}`} />
              <div className={`h-1.5 w-1/2 rounded ${t.darkHero ? "bg-white/45" : "bg-slate-500"}`} />
            </div>
          </div>
          <div className="h-16 rounded-xl border border-slate-200/80 bg-slate-900 p-2.5 flex flex-col justify-between">
            <span className="h-1.5 w-12 rounded-full bg-emerald-400" />
            <div className="space-y-1">
              <div className="h-2 w-4/5 rounded bg-white/85" />
              <div className="h-1.5 w-2/5 rounded bg-white/45" />
            </div>
          </div>
        </div>

        {/* 6. Best Selling Catalog Grid */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-24 rounded bg-slate-800" />
            <span className="h-1.5 w-10 rounded bg-slate-300" />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                style={{ backgroundColor: t.cardBg }}
                className="rounded-lg border border-slate-200/70 p-1.5"
              >
                <div className="h-9 rounded bg-slate-200/80" />
                <div className="mt-1.5 h-1.5 w-3/4 rounded bg-slate-700/70" />
                <div className="mt-1 h-1.5 w-2/5 rounded bg-slate-400" />
              </div>
            ))}
          </div>
        </div>

        {/* 7. Brands & Trust Strip */}
        <div className="grid grid-cols-5 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-4 rounded bg-slate-200/90" />
          ))}
        </div>

        {/* 8. Newsletter & Storefront Footer */}
        <div className="rounded-xl bg-slate-950 p-3 text-white space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1 flex-1">
              <div className="h-2 w-24 rounded bg-white/80" />
              <div className="h-1.5 w-32 rounded bg-white/40" />
            </div>
            <span className="h-4 w-14 rounded-full" style={{ backgroundColor: t.accent }} />
          </div>
          <div className="grid grid-cols-4 gap-2 border-t border-white/10 pt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-1">
                <div className="h-1.5 w-10 rounded bg-white/60" />
                <div className="h-1 w-8 rounded bg-white/25" />
                <div className="h-1 w-11 rounded bg-white/25" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Subtle Hover-to-Scroll cue badge that fades out while scrolling */}
      <div className="pointer-events-none absolute bottom-2 end-2 rounded-full bg-slate-950/75 px-2 py-0.5 text-[9px] font-bold text-white backdrop-blur-xs transition-opacity duration-200 group-hover:opacity-0">
        {tr("Hover to scroll")}
      </div>
    </div>
  );
}

/**
 * Interactive full-size live homepage preview modal body with Desktop / Tablet / Mobile
 * viewport switcher and LTR / RTL direction toggle (single iframe loaded on demand).
 */
export function HomepageTemplatePreview({
  template,
  direction,
  onDirectionChange,
}: {
  template: string;
  direction: PreviewDirection;
  onDirectionChange: (dir: PreviewDirection) => void;
  previewImage?: string;
  isArabic?: boolean;
}) {
  const [viewport, setViewport] = useState<ViewportSize>("desktop");
  const iframeSrc = `/?preview_homepage=${encodeURIComponent(template)}&embed=1&dir=${direction}`;

  const widthClass =
    viewport === "mobile"
      ? "w-[390px]"
      : viewport === "tablet"
        ? "w-[768px]"
        : "w-full";

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-2.5">
        <span className="text-xs font-bold text-[var(--admin-ink)]">
          {tr("Live Storefront Preview — Scroll inside frame to inspect every section")}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
            {(
              [
                { id: "desktop", label: tr("Desktop"), icon: Monitor },
                { id: "tablet", label: tr("Tablet"), icon: Tablet },
                { id: "mobile", label: tr("Mobile"), icon: Smartphone },
              ] as const
            ).map((vp) => {
              const Icon = vp.icon;
              const active = viewport === vp.id;
              return (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setViewport(vp.id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{vp.label}</span>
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
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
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
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              RTL
            </button>
          </div>
        </div>
      </div>

      <div className="flex w-full justify-center overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-slate-900/5 p-3">
        <iframe
          key={`${template}-${direction}-${viewport}`}
          title={`${template} live storefront preview`}
          src={iframeSrc}
          className={`${widthClass} h-[68vh] max-w-full rounded-xl border border-[var(--admin-line)] bg-white shadow-lg transition-[width] duration-200`}
        />
      </div>
    </div>
  );
}
