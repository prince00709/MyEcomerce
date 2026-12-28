"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Kanban, LayoutGrid, Sparkles, Table2, X } from "lucide-react";
import { tr } from "@/lib/i18n";

export type WorkspaceViewMode = "table" | "grid" | "kanban";

export function AdminViewSwitcher({
  value,
  onChange,
  showKanban = true,
}: {
  value: WorkspaceViewMode;
  onChange: (next: WorkspaceViewMode) => void;
  showKanban?: boolean;
}) {
  const modes: Array<{ id: WorkspaceViewMode; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
    { id: "table", label: tr("Table"), Icon: Table2 },
    { id: "grid", label: tr("Cards"), Icon: LayoutGrid },
    ...(showKanban ? [{ id: "kanban" as const, label: tr("Kanban"), Icon: Kanban }] : []),
  ];

  return (
    <div
      className="inline-flex items-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1"
      role="group"
      aria-label={tr("Switch view")}
    >
      {modes.map(({ id, label, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition duration-150 active:scale-[0.97] cursor-pointer ${
              active
                ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AdminWorkspaceModal({
  open,
  onClose,
  title,
  subtitle,
  badge,
  maxWidth,
  preview,
  previewTitle,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badge?: string;
  maxWidth?: string;
  preview?: React.ReactNode;
  previewTitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const portalTarget =
    (document.querySelector(".admin-portal") as HTMLElement | null) || document.body;

  const resolvedMaxWidth = maxWidth || (preview ? "max-w-6xl" : "max-w-2xl");

  const modalNode = (
    <div
      className="admin-modal-backdrop fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-3 sm:p-5 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`admin-modal-shell relative isolate flex max-h-[90dvh] w-full flex-col rounded-3xl ${resolvedMaxWidth}`}
      >
        {/* Inner rounded clipper keeps header, preview & footer cleanly inside rounded-3xl while outer SVG stretches 40px freely */}
        <div
          data-modal-clipper=""
          className="relative z-10 flex min-h-0 max-h-[90dvh] w-full flex-1 flex-col overflow-hidden rounded-3xl"
        >
          {/* Sticky Theme-Native Header */}
          <div
            className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--admin-line)] px-5 py-4 sm:px-6"
            style={{
              background:
                "linear-gradient(120deg, color-mix(in srgb, var(--admin-accent) 14%, transparent) 0%, transparent 68%)",
            }}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-black tracking-tight text-[var(--admin-ink)] sm:text-lg">
                  {title}
                </h2>
                {badge && (
                  <span className="admin-accent-badge inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                    <Sparkles className="h-3 w-3" /> {badge}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr("Close")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Body — Single Column OR Split Studio (Form Left | Sticky Live Preview Right) */}
          {preview ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.9fr)] lg:overflow-hidden">
              <div className="p-5 sm:p-6 lg:overflow-y-auto">{children}</div>
              <aside className="border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/65 p-5 sm:p-6 lg:border-s lg:border-t-0 lg:overflow-y-auto">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: "var(--admin-accent)" }}
                    />
                    {previewTitle || tr("Live Preview")}
                  </span>
                  <span className="rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                    {tr("Real-Time")}
                  </span>
                </div>
                <div className="space-y-4">{preview}</div>
              </aside>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">{children}</div>
          )}

          {/* Optional Sticky Footer */}
          {footer && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[var(--admin-line)] bg-transparent px-5 py-3.5 sm:px-6">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, portalTarget);
}
