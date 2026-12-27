"use client";

import React from "react";
import Link from "next/link";
import { Check, ExternalLink, Eye, LayoutTemplate, Loader2, RotateCcw, Save, SlidersHorizontal, X } from "lucide-react";
import { tr } from "@/lib/i18n";
import { getHomepageLayoutSpec } from "@/config/homepage-layouts";

export function WebsiteSectionCard({
  title,
  description,
  icon,
  actions,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)] transition-shadow duration-200 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/45 px-5 py-4">
        <div className="flex items-start gap-3">
          {icon && (
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
              {icon}
            </div>
          )}
          <div>
            <h2 className="text-sm font-black tracking-tight text-[var(--admin-ink)]">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function WebsiteToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 px-4 py-3 transition-colors duration-150 hover:border-[var(--admin-ink)]/25">
      <div className="min-w-0">
        <p className="text-xs font-bold text-[var(--admin-ink)]">{label}</p>
        {description && <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--admin-muted)]">{description}</p>}
      </div>
      <button
        type="button"
        dir="ltr"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 active:scale-[0.97] disabled:opacity-50 ${
          checked ? "bg-emerald-500" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function WebsiteSaveBar({
  saving,
  dirty = true,
  onSave,
  onReset,
  label = tr("Save Changes"),
  hint,
}: {
  saving: boolean;
  dirty?: boolean;
  onSave: () => void;
  onReset?: () => void;
  label?: string;
  hint?: string;
}) {
  return (
    <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]/95 px-5 py-3.5 shadow-xl backdrop-blur-md">
      <div className="flex items-center gap-2.5">
        <span
          className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
            dirty ? "bg-amber-500" : "bg-emerald-500"
          }`}
        />
        <p className="text-xs font-semibold text-[var(--admin-muted)]">
          {hint || tr("Changes apply to the live storefront immediately after saving.")}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {onReset && dirty && (
          <button
            type="button"
            disabled={saving}
            onClick={onReset}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97] disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {tr("Discard")}
          </button>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="admin-accent-btn inline-flex h-10 items-center gap-2 rounded-xl px-5 text-xs font-extrabold shadow-sm transition active:scale-[0.97] disabled:opacity-60 cursor-pointer"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? tr("Saving...") : label}
        </button>
      </div>
    </div>
  );
}

export function ConnectedHomepageBanner({
  homepageSelect,
  currentPage,
  onPreview,
}: {
  homepageSelect?: string | null;
  currentPage: "settings" | "sections";
  onPreview?: () => void;
}) {
  const spec = getHomepageLayoutSpec(homepageSelect);
  return (
    <div className="admin-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-5 py-4 shadow-[var(--admin-shadow)]">
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
          style={{ backgroundColor: spec.accentHex }}
        >
          <LayoutTemplate className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-black text-[var(--admin-ink)]">{spec.name}</span>
            <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
              {tr("Connected Active Layout")}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{spec.tagline}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onPreview && (
          <button
            type="button"
            onClick={onPreview}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            {tr("Preview")}
          </button>
        )}
        <Link
          href={currentPage === "settings" ? "/admin/ecomercenext/homepage" : "/admin/website/homepage-settings"}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {currentPage === "settings" ? tr("Manage Sections") : tr("Layout Settings")}
        </Link>
        <Link
          href="/admin/website/select-homepage"
          className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition active:scale-[0.97]"
        >
          <LayoutTemplate className="h-3.5 w-3.5" />
          {tr("Switch Layout")}
        </Link>
        <Link
          href={`/?preview_homepage=${spec.id}`}
          target="_blank"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          {tr("Open Live")}
        </Link>
      </div>
    </div>
  );
}

export function LayoutOptionCard({
  id,
  name,
  badge,
  description,
  selected,
  onSelect,
  onPreview,
  wireframe,
}: {
  id: string;
  name: string;
  badge?: string;
  description: string;
  selected: boolean;
  onSelect: (id: string) => void;
  onPreview?: () => void;
  wireframe: React.ReactNode;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(id);
        }
      }}
      className={`admin-card group relative flex flex-col rounded-2xl border-2 bg-[var(--admin-card)] p-4 text-left transition-all duration-200 cursor-pointer ${
        selected
          ? "border-[var(--admin-accent-strong)] shadow-md"
          : "border-[var(--admin-line)] hover:border-[var(--admin-ink)]/30 hover:shadow-sm"
      }`}
    >
      <div className="relative mb-4 overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
        {wireframe}
        {selected && (
          <span className="absolute right-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--admin-accent-strong)] text-white shadow">
            <Check className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-black text-[var(--admin-ink)]">{name}</h3>
            {badge && (
              <span className="rounded-full bg-[var(--admin-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                {badge}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">{description}</p>
        </div>
      </div>

      {onPreview && (
        <div className="mt-4 flex items-center justify-between border-t border-[var(--admin-line)] pt-3">
          <span className={`text-xs font-bold ${selected ? "text-[var(--admin-accent-strong)]" : "text-[var(--admin-muted)]"}`}>
            {selected ? tr("Selected Active Layout") : tr("Click to select")}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreview();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            {tr("Preview")}
          </button>
        </div>
      )}
    </div>
  );
}

export function LayoutPreviewModal({
  open,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-6 py-4">
          <div>
            <h3 className="text-base font-black text-[var(--admin-ink)]">{title}</h3>
            {description && <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="bg-[var(--admin-bg)] p-5">{children}</div>
      </div>
    </div>
  );
}
