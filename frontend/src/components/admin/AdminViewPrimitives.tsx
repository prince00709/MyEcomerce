"use client";

import React, { useEffect, useRef, useState } from "react";
import { Columns3, LayoutGrid, List, Rows3, Search } from "lucide-react";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";
import { adminMotionEnabled, subscribeAdminFrame } from "@/lib/admin-motion-loop";

export type AdminViewMode = "list" | "card" | "kanban" | "compact";

export interface AdminHeaderTab {
  id: string;
  label: string;
  count?: number | string;
}

export function useAdminThemeColors() {
  const [colors, setColors] = useState({
    accent: "#D9F24B",
    accentInk: "#17171C",
    accentStrong: "#5B6A12",
    dark: "#17171C",
    muted: "#6F706A",
    line: "rgba(23, 23, 28, 0.08)",
    card: "#FFFFFF",
    isNight: false,
  });

  useEffect(() => {
    const read = () => {
      const root = (document.querySelector(".admin-portal") as HTMLElement | null) || document.documentElement;
      const isNight =
        root.getAttribute("data-admin-mode") === "night" ||
        document.documentElement.getAttribute("data-admin-mode") === "night";
      const readVar = (name: string) =>
        root.style.getPropertyValue(name).trim() ||
        document.documentElement.style.getPropertyValue(name).trim();
      const cs = !readVar("--admin-muted") || !readVar("--admin-card") ? getComputedStyle(root) : null;
      const next = {
        accent: readVar("--admin-accent") || cs?.getPropertyValue("--admin-accent").trim() || "#D9F24B",
        accentInk: readVar("--admin-accent-ink") || cs?.getPropertyValue("--admin-accent-ink").trim() || "#17171C",
        accentStrong: readVar("--admin-accent-strong") || cs?.getPropertyValue("--admin-accent-strong").trim() || "#17171C",
        dark: readVar("--admin-dark") || cs?.getPropertyValue("--admin-dark").trim() || "#17171C",
        muted: readVar("--admin-muted") || cs?.getPropertyValue("--admin-muted").trim() || (isNight ? "#9AA0AE" : "#6F706A"),
        line: readVar("--admin-line") || cs?.getPropertyValue("--admin-line").trim() || "rgba(23,23,28,0.08)",
        card: readVar("--admin-card") || cs?.getPropertyValue("--admin-card").trim() || (isNight ? "#191C25" : "#FFFFFF"),
        isNight,
      };
      setColors((prev) =>
        prev.accent === next.accent &&
        prev.accentInk === next.accentInk &&
        prev.accentStrong === next.accentStrong &&
        prev.dark === next.dark &&
        prev.muted === next.muted &&
        prev.line === next.line &&
        prev.card === next.card &&
        prev.isNight === next.isNight
          ? prev
          : next
      );
    };
    read();
    window.addEventListener("admin-theme", read);
    return () => window.removeEventListener("admin-theme", read);
  }, []);

  return colors;
}

export function AdminQueryError({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-6 py-12 text-center">
      <h2 className="text-base font-bold text-[var(--admin-ink)]">{title}</h2>
      <p className="mt-1 text-sm text-[var(--admin-muted)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="admin-accent-btn mt-4 inline-flex h-9 items-center rounded-full px-4 text-xs font-bold"
      >
        {tr("Retry")}</button>
    </div>
  );
}

export function AdminPageHeader({
  title,
  subtitle,
  badge,
  actions,
  tabs,
  activeTab,
  onTabChange,
  onTabHover,
}: {
  title: string;
  subtitle?: string;
  badge?: string | number;
  actions?: React.ReactNode;
  tabs?: AdminHeaderTab[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  onTabHover?: (id: string) => void;
}) {
  return (
    <div className="admin-card admin-page-header rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-5 pt-4 pb-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[var(--admin-ink)] sm:text-2xl">{title}</h1>
            {badge !== undefined && (
              <span className="admin-accent-badge rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-1 text-xs text-[var(--admin-muted)]">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {tabs && tabs.length > 0 && onTabChange && (
        <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-[var(--admin-line)] pt-3">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onMouseEnter={() => onTabHover?.(tab.id)}
                onFocus={() => onTabHover?.(tab.id)}
                onClick={() => onTabChange(tab.id)}
                className={`admin-count-tab relative inline-flex items-center gap-2 pb-2 text-xs font-semibold cursor-pointer ${
                  active ? "is-active" : ""
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="admin-count-tab-badge rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CountUpValue({ value }: { value: string | number }) {
  const numeric = typeof value === "number" ? value : null;
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (numeric === null || !spanRef.current) return;
    const node = spanRef.current;
    const locale = intlLocale();
    if (!adminMotionEnabled()) {
      node.textContent = numeric.toLocaleString(locale);
      return;
    }
    const start = performance.now();
    const duration = 520;
    node.textContent = (0).toLocaleString(locale);
    return subscribeAdminFrame((_dt, now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      node.textContent = Math.round(numeric * eased).toLocaleString(locale);
      return p < 1;
    });
  }, [numeric]);

  if (numeric === null) return <>{value}</>;
  return <span ref={spanRef}>{numeric.toLocaleString(intlLocale())}</span>;
}

export function StatStrip({
  items,
  animate = false,
}: {
  items: Array<{
    label: string;
    value: string | number;
    hint?: string;
    tone?: "default" | "success" | "warning" | "danger";
    icon?: React.ReactNode;
  }>;
  animate?: boolean;
}) {
  const toneClass = {
    default: "admin-stat-accent",
    success: "admin-stat-success",
    warning: "admin-stat-warning",
    danger: "admin-stat-danger",
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className={`admin-card admin-stat-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3.5 ${
            toneClass[item.tone || "default"]
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
                {item.label}
              </div>
              <div className="mt-1.5 text-xl font-bold tabular-nums leading-none text-[var(--admin-ink)]">
                {animate ? <CountUpValue value={item.value} /> : item.value}
              </div>
            </div>
            {item.icon && (
              <span
                aria-hidden="true"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
              >
                {item.icon}
              </span>
            )}
          </div>
          {item.hint && <div className="mt-1.5 text-[11px] leading-snug text-[var(--admin-muted)]">{item.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export function AdminSegmentedFilter({
  options,
  value,
  onChange,
  onOptionHover,
}: {
  options: Array<{ id: string; label: string; count?: number }>;
  value: string;
  onChange: (id: string) => void;
  onOptionHover?: (id: string) => void;
}) {
  return (
    <div className="admin-seg-control inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-[var(--admin-line)] p-1">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onMouseEnter={() => onOptionHover?.(opt.id)}
            onFocus={() => onOptionHover?.(opt.id)}
            onClick={() => onChange(opt.id)}
            className={`admin-seg-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
              active ? "is-active" : ""
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && <span className="tabular-nums opacity-75">({opt.count})</span>}
          </button>
        );
      })}
    </div>
  );
}

export function AdminTableCard({
  toolbar,
  bulkBar,
  footer,
  children,
  className = "",
}: {
  toolbar?: React.ReactNode;
  bulkBar?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`admin-card admin-table-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] ${className}`}
    >
      {toolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] px-4 py-3.5">
          {toolbar}
        </div>
      )}
      {bulkBar}
      {children}
      {footer && <div className="border-t border-[var(--admin-line)] px-4 py-3">{footer}</div>}
    </section>
  );
}

export function AdminSearchInput({
  value,
  onChange,
  placeholder,
  onSubmit,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onSubmit?: () => void;
  className?: string;
}) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="pointer-events-none absolute start-3 h-3.5 w-3.5 text-[var(--admin-muted)]" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onSubmit) onSubmit();
        }}
        placeholder={placeholder}
        className="admin-input h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] outline-none"
      />
    </div>
  );
}

export function AdminBulkBar({
  count,
  label,
  onClear,
  children,
}: {
  count: number;
  label?: string;
  onClear?: () => void;
  children: React.ReactNode;
}) {
  if (count <= 0) return null;
  return (
    <div className="admin-bulk-bar flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] px-4 py-2.5 text-xs font-semibold">
      <div className="flex items-center gap-2">
        <span className="tabular-nums">{label || tr("{count} selected", { count: count })}</span>
        {onClear && (
          <button type="button" onClick={onClear} className="underline opacity-75 hover:opacity-100 cursor-pointer">
            {tr("Clear")}</button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function AdminStatusPill({
  tone = "neutral",
  children,
}: {
  tone?: "success" | "warning" | "danger" | "info" | "neutral";
  children: React.ReactNode;
}) {
  return (
    <span className={`admin-status-pill admin-status-${tone} inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      <span>{children}</span>
    </span>
  );
}

export function AdminFormCard({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`admin-card admin-form-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 ${className}`}
    >
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--admin-line)] pb-3">
          <div>
            {title && <h2 className="text-sm font-bold text-[var(--admin-ink)]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function AdminChartCard({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`admin-card admin-chart-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--admin-ink)]">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function ViewModeSwitcher({
  value,
  onChange,
  modes = ["list", "card", "kanban", "compact"],
}: {
  value: AdminViewMode;
  onChange: (mode: AdminViewMode) => void;
  modes?: AdminViewMode[];
}) {
  const config: Record<AdminViewMode, { label: string; icon: React.ReactNode }> = {
    list: { label: tr("List"), icon: <List className="h-3.5 w-3.5" /> },
    card: { label: tr("Cards"), icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    kanban: { label: tr("Kanban"), icon: <Columns3 className="h-3.5 w-3.5" /> },
    compact: { label: tr("Compact"), icon: <Rows3 className="h-3.5 w-3.5" /> },
  };

  return (
    <div className="admin-seg-control inline-flex items-center rounded-xl border border-[var(--admin-line)] p-1">
      {modes.map((m) => {
        const active = value === m;
        return (
          <button
            key={m}
            type="button"
            aria-label={config[m].label}
            aria-pressed={active}
            title={config[m].label}
            onClick={() => onChange(m)}
            className={`admin-seg-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
              active ? "is-active" : ""
            }`}
          >
            {config[m].icon}
            <span className="hidden sm:inline">{config[m].label}</span>
          </button>
        );
      })}
    </div>
  );
}
