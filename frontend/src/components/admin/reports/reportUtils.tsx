"use client";

import React from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { tr, intlLocale, currentLocale, formatLocaleNumber } from "@/lib/i18n";

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface FiltersMeta {
  categories: Array<{ id: number; name: string }>;
  brands: Array<{ id: number; name: string }>;
  sellers: Array<{ id: number; name: string; shop_name?: string | null }>;
}

export function formatCompact(value: number): string {
  const n = Number(value || 0);
  if (currentLocale() !== "en") {
    return formatLocaleNumber(n, { notation: "compact", maximumFractionDigits: 1 });
  }
  if (Math.abs(n) < 1_000) return n % 1 === 0 ? String(n) : n.toFixed(1);
  if (Math.abs(n) < 1_000_000) return `${(n / 1_000).toFixed(1)}K`;
  if (Math.abs(n) < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${(n / 1_000_000_000).toFixed(1)}B`;
}

export function formatSar(value: number): string {
  return `${baseCurrencySymbol()} ${Number(value || 0).toLocaleString(intlLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
) {
  const escape = (v: string | number | boolean | null | undefined) => {
    const str = v === null || v === undefined ? "" : String(v);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function IntervalTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div className="admin-seg-control inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] p-1">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`admin-seg-btn rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
              active ? "is-active" : ""
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function ExportCsvButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-extrabold text-[var(--sg-ink)] transition hover:border-[var(--sg-black)] disabled:opacity-50 cursor-pointer"
    >
      <Download className="h-3.5 w-3.5" />
      <span>{tr("Export CSV")}</span>
    </button>
  );
}

export function ReportPagination({
  meta,
  onPageChange,
}: {
  meta?: PaginationMeta;
  onPageChange: (page: number) => void;
}) {
  if (!meta || meta.last_page <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sg-border)] pt-3 text-xs text-[var(--sg-muted)]">
      <span className="tabular-nums">
        {tr("Page")}{" "}<strong className="text-[var(--sg-black)]">{meta.current_page}</strong> of{" "}
        <strong className="text-[var(--sg-black)]">{meta.last_page}</strong> •{" "}
        <strong className="text-[var(--sg-black)]">{meta.total}</strong> records
      </span>
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={meta.current_page <= 1}
          onClick={() => onPageChange(meta.current_page - 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--sg-border)] bg-white px-2.5 text-xs font-bold text-[var(--sg-ink)] hover:border-[var(--sg-black)] disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          {tr("Prev")}</button>
        <button
          type="button"
          disabled={meta.current_page >= meta.last_page}
          onClick={() => onPageChange(meta.current_page + 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--sg-border)] bg-white px-2.5 text-xs font-bold text-[var(--sg-ink)] hover:border-[var(--sg-black)] disabled:opacity-40 cursor-pointer"
        >
          {tr("Next")}<ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
