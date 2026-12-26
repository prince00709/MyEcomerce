"use client";

import React from "react";
import { AlertTriangle, Inbox, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "dark" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  const variants = {
    primary: "bg-[var(--sg-red)] text-white hover:bg-[var(--sg-red-dark)] border border-transparent",
    dark: "bg-[#111111] text-white hover:bg-[#262930] border border-transparent",
    secondary: "bg-[#111111] text-white hover:bg-[#262930] border border-transparent",
    outline: "bg-white text-[var(--sg-ink)] border border-[var(--sg-border)] hover:border-[#111111]",
    ghost: "bg-transparent text-[var(--sg-ink-2)] hover:bg-[var(--sg-surface)] border border-transparent",
    danger: "bg-red-600 text-white hover:bg-red-700 border border-transparent",
  };
  const sizes = {
    sm: "h-9 px-3 text-xs rounded-lg",
    md: "h-11 px-4 text-sm rounded-lg",
    lg: "h-12 px-6 text-sm rounded-xl",
  };
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

export function Input({
  label,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const el = (
    <input
      className={cn(
        "h-11 w-full rounded-lg border border-[var(--sg-border)] bg-white px-3.5 text-sm text-[var(--sg-ink)] placeholder:text-[var(--sg-subtle)] focus:border-[var(--sg-red)] focus:outline-none focus:ring-2 focus:ring-[var(--sg-red)]/15 transition",
        className
      )}
      {...props}
    />
  );
  if (!label) return el;
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-semibold text-[var(--sg-ink-2)]">{label}</span>
      {el}
    </label>
  );
}

export function Select({
  label,
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const el = (
    <select
      className={cn(
        "h-11 w-full rounded-lg border border-[var(--sg-border)] bg-white px-3.5 text-sm text-[var(--sg-ink)] focus:border-[var(--sg-red)] focus:outline-none focus:ring-2 focus:ring-[var(--sg-red)]/15 transition",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
  if (!label) return el;
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-semibold text-[var(--sg-ink-2)]">{label}</span>
      {el}
    </label>
  );
}

export function Textarea({
  label,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  const el = (
    <textarea
      className={cn(
        "w-full rounded-lg border border-[var(--sg-border)] bg-white p-3.5 text-sm text-[var(--sg-ink)] placeholder:text-[var(--sg-subtle)] focus:border-[var(--sg-red)] focus:outline-none focus:ring-2 focus:ring-[var(--sg-red)]/15 transition",
        className
      )}
      {...props}
    />
  );
  if (!label) return el;
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-semibold text-[var(--sg-ink-2)]">{label}</span>
      {el}
    </label>
  );
}

export function Badge({
  children,
  tone,
  variant,
  className,
}: {
  children: React.ReactNode;
  tone?: "default" | "info" | "success" | "warning" | "danger";
  variant?: "default" | "info" | "success" | "warning" | "danger" | "secondary" | string;
  className?: string;
}) {
  const tones = {
    default: "bg-[var(--sg-surface)] text-[var(--sg-ink)] border-[var(--sg-border)]",
    info: "bg-blue-50 text-blue-700 border-blue-200",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warning: "bg-amber-50 text-amber-800 border-amber-200",
    danger: "bg-red-50 text-red-700 border-red-200",
  };
  const resolved = (tone || (variant && variant in tones ? variant : "default")) as keyof typeof tones;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
        tones[resolved],
        className
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--sg-border-strong)] bg-[var(--sg-surface)]/50 px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[var(--sg-muted)] shadow-xs">
        {icon || <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-bold text-[var(--sg-ink)]">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-[var(--sg-muted)]">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = tr("Unable to load data"),
  description,
  message,
  onRetry,
}: {
  title?: string;
  description?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/60 px-6 py-12 text-center">
      <AlertTriangle className="mb-3 h-8 w-8 text-[var(--sg-red)]" />
      <h3 className="text-base font-bold text-[var(--sg-ink)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--sg-muted)]">
        {description || message || tr("Please check your connection and try again.")}
      </p>
      {onRetry && (
        <Button variant="dark" size="sm" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-4 w-4" />
          {tr("Retry")}</Button>
      )}
    </div>
  );
}

export function PaginationBar({
  currentPage,
  lastPage,
  meta,
  onPageChange,
}: {
  currentPage?: number;
  lastPage?: number;
  meta?: { current_page: number; last_page: number };
  onPageChange: (page: number) => void;
}) {
  const cur = currentPage ?? meta?.current_page ?? 1;
  const last = lastPage ?? meta?.last_page ?? 1;
  if (last <= 1) return null;
  const pages: number[] = [];
  for (let p = Math.max(1, cur - 2); p <= Math.min(last, cur + 2); p++) {
    pages.push(p);
  }
  return (
    <nav className="mt-8 flex items-center justify-center gap-1.5" aria-label={tr("Pagination")}>
      <Button
        variant="outline"
        size="sm"
        disabled={cur <= 1}
        onClick={() => onPageChange(cur - 1)}
      >
        {tr("Prev")}</Button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPageChange(p)}
          className={cn(
            "h-9 min-w-9 rounded-lg px-3 text-sm font-semibold transition cursor-pointer",
            p === cur
              ? "bg-[var(--sg-red)] text-white"
              : "border border-[var(--sg-border)] bg-white text-[var(--sg-ink)] hover:border-[#111111]"
          )}
        >
          {p}
        </button>
      ))}
      <Button
        variant="outline"
        size="sm"
        disabled={cur >= last}
        onClick={() => onPageChange(cur + 1)}
      >
        {tr("Next")}</Button>
    </nav>
  );
}
