"use client";

import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface AnimatedFlipTimerProps {
  /** Unix timestamp in seconds for countdown mode */
  endTimestamp?: number;
  /** "countdown" counts down to endTimestamp; "clock" displays live local HH:MM:SS editorial clock */
  mode?: "countdown" | "clock";
  /** Visual style preset */
  variant?: "hero-glass" | "admin-pill" | "compact";
  /** Optional label shown before digits */
  label?: string;
  /** Optional custom className */
  className?: string;
}

function RollingDigit({ value, sizeCls }: { value: string; sizeCls: string }) {
  return (
    <span className={`relative inline-flex items-center justify-center overflow-hidden tabular-nums ${sizeCls}`}>
      <span
        key={value}
        className="sg-digit-roll inline-block will-change-transform"
      >
        {value}
      </span>
    </span>
  );
}

function UnitBlock({
  value,
  label,
  variant,
}: {
  value: number;
  label: string;
  variant: "hero-glass" | "admin-pill" | "compact";
}) {
  const str = String(Math.max(0, value)).padStart(2, "0");

  if (variant === "hero-glass") {
    return (
      <div className="group relative flex min-w-[60px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-white/12 px-2.5 py-2 backdrop-blur-md shadow-inner transition-transform duration-200 hover:-translate-y-0.5 sm:min-w-[68px]">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/15" />
        <div className="flex items-center text-xl font-black leading-none tracking-tight text-white sm:text-2xl">
          <RollingDigit value={str[0]} sizeCls="w-[0.62em]" />
          <RollingDigit value={str[1]} sizeCls="w-[0.62em]" />
        </div>
        <span className="mt-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/75">
          {label}
        </span>
      </div>
    );
  }

  if (variant === "admin-pill") {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-1.5 py-0.5 text-[11px] font-black text-[var(--admin-ink)] shadow-2xs">
        <RollingDigit value={str[0]} sizeCls="w-[0.62em]" />
        <RollingDigit value={str[1]} sizeCls="w-[0.62em]" />
        <span className="ms-0.5 text-[9px] font-bold uppercase text-[var(--admin-muted)]">{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center font-mono text-[11px] font-black text-[var(--admin-ink)]">
      <RollingDigit value={str[0]} sizeCls="w-[0.62em]" />
      <RollingDigit value={str[1]} sizeCls="w-[0.62em]" />
      <span className="ms-0.5 text-[9px] font-bold opacity-70">{label}</span>
    </span>
  );
}

export function AnimatedFlipTimer({
  endTimestamp = 0,
  mode = "countdown",
  variant = "hero-glass",
  label,
  className = "",
}: AnimatedFlipTimerProps) {
  const [parts, setParts] = useState<{ d: number; h: number; m: number; s: number; ended: boolean } | null>(null);

  useEffect(() => {
    const compute = () => {
      if (mode === "clock") {
        const now = new Date();
        setParts({
          d: 0,
          h: now.getHours(),
          m: now.getMinutes(),
          s: now.getSeconds(),
          ended: false,
        });
        return;
      }
      const diff = Math.max(0, endTimestamp - Math.floor(Date.now() / 1000));
      setParts({
        d: Math.floor(diff / 86400),
        h: Math.floor((diff % 86400) / 3600),
        m: Math.floor((diff % 3600) / 60),
        s: diff % 60,
        ended: diff <= 0,
      });
    };

    compute();
    const id = window.setInterval(compute, 1000);
    return () => window.clearInterval(id);
  }, [endTimestamp, mode]);

  if (!parts) return null;

  if (variant === "hero-glass") {
    return (
      <div
        className={`inline-flex flex-col items-start gap-2 rounded-3xl border border-white/20 bg-black/30 p-3.5 backdrop-blur-md shadow-xl sm:items-end ${className}`}
      >
        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em] text-amber-300">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
          </span>
          <Clock className="h-3.5 w-3.5" />
          <span>{label || (parts.ended ? "Campaign Ended" : "Ends In")}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {mode === "countdown" && (
            <>
              <UnitBlock value={parts.d} label="Days" variant="hero-glass" />
              <span className="sg-timer-colon text-lg font-black text-white/60">:</span>
            </>
          )}
          <UnitBlock value={parts.h} label="Hrs" variant="hero-glass" />
          <span className="sg-timer-colon text-lg font-black text-white/60">:</span>
          <UnitBlock value={parts.m} label="Min" variant="hero-glass" />
          <span className="sg-timer-colon text-lg font-black text-white/60">:</span>
          <UnitBlock value={parts.s} label="Sec" variant="hero-glass" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-1.5 ${className}`}
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span
          className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
          style={{ backgroundColor: "var(--admin-accent)" }}
        />
        <span
          className="relative inline-flex h-2 w-2 rounded-full"
          style={{ backgroundColor: "var(--admin-accent)" }}
        />
      </span>
      {label && (
        <span className="text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
          {label}
        </span>
      )}
      <div className="flex items-center gap-1">
        {mode === "countdown" && parts.d > 0 && (
          <>
            <UnitBlock value={parts.d} label="d" variant={variant} />
            <span className="sg-timer-colon text-[10px] font-black text-[var(--admin-muted)]">:</span>
          </>
        )}
        <UnitBlock value={parts.h} label="h" variant={variant} />
        <span className="sg-timer-colon text-[10px] font-black text-[var(--admin-muted)]">:</span>
        <UnitBlock value={parts.m} label="m" variant={variant} />
        <span className="sg-timer-colon text-[10px] font-black text-[var(--admin-muted)]">:</span>
        <UnitBlock value={parts.s} label="s" variant={variant} />
      </div>
    </div>
  );
}
