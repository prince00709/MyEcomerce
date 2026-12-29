"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { tr } from "@/lib/i18n";

export function AdminSideDrawer({
  open,
  onClose,
  title,
  subtitle,
  widthClass = "max-w-xl",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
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

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-black/55 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`admin-drawer-shell flex h-[100dvh] w-full flex-col overflow-hidden border-s border-[var(--admin-line)] shadow-2xl ${widthClass}`}
      >
        <div
          className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--admin-line)] px-6 py-4"
          style={{
            background:
              "linear-gradient(120deg, color-mix(in srgb, var(--admin-accent) 14%, transparent) 0%, transparent 68%)",
          }}
        >
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold text-[var(--admin-ink)]">
              {title}
            </h2>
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
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </div>,
    portalTarget
  );
}
