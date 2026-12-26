"use client";

import React from "react";
import { tr } from "@/lib/i18n";

export const APPEARANCE_INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 transition focus:border-[#E31824] focus:outline-none focus:ring-4 focus:ring-[#E31824]/10";

export const APPEARANCE_TEXTAREA_CLASS =
  "w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium leading-relaxed text-slate-900 placeholder:text-slate-400 transition focus:border-[#E31824] focus:outline-none focus:ring-4 focus:ring-[#E31824]/10";

export type WatermarkPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right"
  | "center";

const POSITION_LABELS: Record<WatermarkPosition, string> = {
  get "top-left"() { return tr("Top Left"); },
  get "top-center"() { return tr("Top Center"); },
  get "top-right"() { return tr("Top Right"); },
  get center() { return tr("Center"); },
  get "bottom-left"() { return tr("Bottom Left"); },
  get "bottom-center"() { return tr("Bottom Center"); },
  get "bottom-right"() { return tr("Bottom Right"); },
};

export function formatWatermarkPosition(position: string): string {
  return POSITION_LABELS[position as WatermarkPosition] ?? "Bottom Right";
}

type BadgeTone = "slate" | "red" | "green" | "amber";

const BADGE_TONES: Record<BadgeTone, string> = {
  slate: "bg-slate-100 text-slate-600 ring-1 ring-slate-200/70",
  red: "bg-red-50 text-[#B9121C] ring-1 ring-red-100",
  green: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
  amber: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
};

export function AppearanceSectionCard({
  title,
  description,
  icon,
  badge,
  badgeTone = "slate",
  actions,
  children,
  className = "",
  bodyClassName = "",
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  badge?: string;
  badgeTone?: BadgeTone;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={`admin-card admin-follow overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_14px_44px_-28px_rgba(15,23,42,0.4)] ${className}`}
    >
      <div className="admin-section-head flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-white px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E31824] to-[#ff5a36] text-white shadow-[0_8px_18px_-6px_rgba(227,24,36,0.65)]">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-black tracking-tight text-slate-950">{title}</h3>
            {description && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{description}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {badge && (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${BADGE_TONES[badgeTone] ?? BADGE_TONES.slate}`}
            >
              {badge}
            </span>
          )}
        </div>
      </div>
      <div className={`p-5 sm:p-6 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function AppearanceField({
  label,
  hint,
  counter,
  children,
}: {
  label: string;
  hint?: string;
  counter?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">{label}</span>
        {counter}
      </div>
      {children}
      {hint && <p className="text-[11px] leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}

export function AppearanceCounter({ value, max }: { value: number; max: number }) {
  const over = value > max;
  const near = !over && value > Math.floor(max * 0.9);
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
        over
          ? "bg-red-50 text-red-600 ring-1 ring-red-100"
          : near
            ? "bg-amber-50 text-amber-700 ring-1 ring-amber-100"
            : "bg-slate-100 text-slate-500"
      }`}
    >
      {value} / {max}
    </span>
  );
}

export function AppearanceToggleCard({
  icon,
  label,
  description,
  checked,
  onChange,
  onLabel = "Enabled",
  offLabel = "Disabled",
}: {
  icon?: React.ReactNode;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  onLabel?: string;
  offLabel?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-2xl border p-4 transition ${
        checked
          ? "border-[#E31824]/25 bg-gradient-to-r from-red-50/70 to-white shadow-[0_12px_30px_-24px_rgba(227,24,36,0.65)]"
          : "border-slate-200 bg-slate-50/50"
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {icon && (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
              checked
                ? "bg-[#E31824] text-white shadow-[0_8px_16px_-8px_rgba(227,24,36,0.8)]"
                : "bg-white text-slate-400 ring-1 ring-slate-200"
            }`}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-slate-900">{label}</p>
          {description && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{description}</p>}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          onClick={() => onChange(!checked)}
          className={`relative inline-flex h-7 w-12 cursor-pointer items-center rounded-full transition-colors duration-200 ${
            checked ? "bg-[#E31824]" : "bg-slate-300"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200 ${
              checked ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
        <span
          className={`text-[10px] font-bold uppercase tracking-wider ${
            checked ? "text-[#B9121C]" : "text-slate-400"
          }`}
        >
          {checked ? onLabel : offLabel}
        </span>
      </div>
    </div>
  );
}

export interface SegmentOption {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

export function AppearanceSegmented({
  value,
  options,
  onChange,
}: {
  value: string;
  options: SegmentOption[];
  onChange: (id: string) => void;
}) {
  return (
    <div className="grid gap-2 rounded-2xl bg-slate-100/80 p-1.5 sm:grid-cols-2">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition ${
              active
                ? "bg-white text-slate-950 shadow-[0_6px_16px_-8px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5"
                : "text-slate-500 hover:bg-white/60 hover:text-slate-800"
            }`}
          >
            {opt.icon && (
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  active ? "bg-[#E31824] text-white" : "bg-white text-slate-400 ring-1 ring-slate-200"
                }`}
              >
                {opt.icon}
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-xs font-extrabold">{opt.label}</span>
              {opt.description && (
                <span
                  className={`mt-0.5 block text-[11px] leading-snug ${
                    active ? "text-slate-500" : "text-slate-400"
                  }`}
                >
                  {opt.description}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function AppearanceSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  hint?: string;
}) {
  const safeValue = Number.isFinite(value) ? value : min;
  const pct = Math.max(0, Math.min(100, ((safeValue - min) / (max - min || 1)) * 100));
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">{label}</span>
        <span className="rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-xs font-bold text-white">
          {safeValue}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={safeValue}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3.5 h-2 w-full cursor-pointer appearance-none rounded-full outline-none [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[#E31824] [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#E31824] [&::-webkit-slider-thumb]:shadow-md"
        style={{
          background: `linear-gradient(90deg, #E31824 0%, #E31824 ${pct}%, #E2E8F0 ${pct}%, #E2E8F0 100%)`,
        }}
      />
      <div className="mt-1.5 flex justify-between text-[10px] font-semibold text-slate-400">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
      {hint && <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}

const POSITION_CELLS: Array<{ id: WatermarkPosition | null; label: string }> = [
  { id: "top-left", get label() { return tr("Top Left"); } },
  { id: "top-center", get label() { return tr("Top Center"); } },
  { id: "top-right", get label() { return tr("Top Right"); } },
  { id: null, label: "" },
  { id: "center", get label() { return tr("Center"); } },
  { id: null, label: "" },
  { id: "bottom-left", get label() { return tr("Bottom Left"); } },
  { id: "bottom-center", get label() { return tr("Bottom Center"); } },
  { id: "bottom-right", get label() { return tr("Bottom Right"); } },
];

export function AppearancePositionGrid({
  value,
  onChange,
}: {
  value: WatermarkPosition;
  onChange: (position: WatermarkPosition) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">{tr("Watermark Position")}</span>
        <span className="rounded-lg bg-red-50 px-2.5 py-1 text-[11px] font-extrabold text-[#B9121C] ring-1 ring-red-100">
          {formatWatermarkPosition(value)}
        </span>
      </div>
      <div className="mx-auto mt-3 grid aspect-[16/9] w-full max-w-[340px] grid-cols-3 grid-rows-3 gap-1.5 rounded-xl bg-slate-100 p-1.5">
        {POSITION_CELLS.map((cell, idx) => {
          if (!cell.id) {
            return <span key={`empty-${idx}`} className="rounded-lg bg-slate-200/30" aria-hidden="true" />;
          }
          const active = value === cell.id;
          return (
            <button
              key={cell.id}
              type="button"
              aria-label={cell.label}
              aria-pressed={active}
              title={cell.label}
              onClick={() => onChange(cell.id as WatermarkPosition)}
              className={`group flex cursor-pointer items-center justify-center rounded-lg transition ${
                active
                  ? "bg-white shadow-[0_6px_16px_-8px_rgba(227,24,36,0.65)] ring-2 ring-[#E31824]"
                  : "bg-white/70 ring-1 ring-transparent hover:bg-white hover:ring-slate-200"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full transition ${
                  active ? "scale-125 bg-[#E31824]" : "bg-slate-300 group-hover:bg-slate-500"
                }`}
              />
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-500">{tr("Click the spot where the watermark should sit.")}</p>
    </div>
  );
}

const CODE_TONES = {
  sky: {
    text: "text-sky-200 focus:border-sky-400/60",
    badge: "bg-sky-400/15 text-sky-200 ring-sky-400/25",
  },
  amber: {
    text: "text-amber-200 focus:border-amber-400/60",
    badge: "bg-amber-400/15 text-amber-200 ring-amber-400/25",
  },
  emerald: {
    text: "text-emerald-200 focus:border-emerald-400/60",
    badge: "bg-emerald-400/15 text-emerald-200 ring-emerald-400/25",
  },
} as const;

export function AppearanceCodePanel({
  title,
  description,
  badge,
  tone = "emerald",
  value,
  onChange,
  rows = 6,
  placeholder,
  hint,
}: {
  title: string;
  description?: string;
  badge?: string;
  tone?: keyof typeof CODE_TONES;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  hint?: string;
}) {
  const lines = value ? value.split("\n").length : 0;
  const toneStyles = CODE_TONES[tone] ?? CODE_TONES.emerald;
  return (
    <div className="admin-card admin-code-panel admin-follow overflow-hidden rounded-3xl border border-slate-800/80 bg-[#0B1220] shadow-[0_22px_54px_-30px_rgba(2,6,23,0.9)]">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/5 bg-white/[0.03] px-4 py-3">
        <div className="flex items-start gap-3">
          <span className="mt-1 flex shrink-0 gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          </span>
          <div className="min-w-0">
            <p className="admin-code-title text-xs font-extrabold text-white">{title}</p>
            {description && <p className="admin-code-desc mt-0.5 text-[11px] leading-relaxed text-slate-400">{description}</p>}
          </div>
        </div>
        {badge && (
          <span
            data-tone={tone}
            className="admin-code-badge inline-flex shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold tracking-wide"
          >
            {badge}
          </span>
        )}
      </div>
      <textarea
        rows={rows}
        dir="ltr"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`block w-full resize-y bg-transparent px-4 py-3.5 font-mono text-xs leading-6 outline-none placeholder:text-slate-600 ${toneStyles.text}`}
      />
      <div className="admin-code-meta flex flex-wrap items-center justify-between gap-2 border-t border-white/5 px-4 py-2 text-[10px] font-semibold text-slate-500">
        <span>
          {lines} {lines === 1 ? "line" : "lines"} · {value.length} chars
        </span>
        {hint && <span>{hint}</span>}
      </div>
    </div>
  );
}

export function PreviewStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 truncate text-xs font-extrabold text-slate-900">{value}</p>
    </div>
  );
}
