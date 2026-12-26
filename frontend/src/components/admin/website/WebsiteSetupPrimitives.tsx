"use client";

import React from "react";
import { Check, Eye, Loader2, Save, X } from "lucide-react";
import { tr } from "@/lib/i18n";

export function WebsiteSectionCard({
  title,
  description,
  icon,
  actions,
  children,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-6 py-4">
        <div className="flex items-start gap-3">
          {icon && (
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#E31824]">
              {icon}
            </div>
          )}
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      <div className="p-6">{children}</div>
    </section>
  );
}

export function WebsiteToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/40 px-4 py-3 transition hover:border-slate-200">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800">{label}</p>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          checked ? "bg-[#E31824]" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function WebsiteSaveBar({
  saving,
  onSave,
  label = tr("Save Changes"),
  hint,
}: {
  saving: boolean;
  onSave: () => void;
  label?: string;
  hint?: string;
}) {
  return (
    <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur">
      <p className="text-xs font-medium text-slate-600">
        {hint || tr("Changes apply dynamically to the live storefront immediately after saving.")}
      </p>
      <button
        type="button"
        disabled={saving}
        onClick={onSave}
        className="inline-flex items-center gap-2 rounded-xl bg-[#E31824] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {saving ? tr("Saving...") : label}
      </button>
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
      className={`group relative flex flex-col rounded-2xl border-2 bg-white p-4 text-left transition-all cursor-pointer ${
        selected
          ? "border-[#E31824] ring-4 ring-red-500/10 shadow-md"
          : "border-slate-200 hover:border-slate-300 hover:shadow-sm"
      }`}
    >
      <div className="relative mb-4 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 p-3">
        {wireframe}
        {selected && (
          <span className="absolute right-2.5 top-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E31824] text-white shadow">
            <Check className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-900">{name}</h3>
            {badge && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                {badge}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>
        </div>
      </div>

      {onPreview && (
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <span className={`text-xs font-bold ${selected ? "text-[#E31824]" : "text-slate-400"}`}>
            {selected ? tr("Selected Active Layout") : tr("Click card to select")}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreview();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            {tr("Preview")}</button>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="bg-slate-50 p-6">{children}</div>
      </div>
    </div>
  );
}
