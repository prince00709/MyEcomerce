"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import type { NoteMeta } from "./types";
import { tr } from "@/lib/i18n";

interface PresetNoteModalProps {
  open: boolean;
  title: string;
  notes: NoteMeta[];
  selectedId: number | null;
  onSelect: (note: NoteMeta) => void;
  onClose: () => void;
}

export function PresetNoteModal({
  open,
  title,
  notes,
  selectedId,
  onSelect,
  onClose,
}: PresetNoteModalProps) {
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

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-5 py-3.5">
          <h3 className="text-sm font-bold text-[var(--admin-ink)]">{title}</h3>
          <button
            type="button"
            aria-label={tr("Close")}
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto p-5">
          {notes.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              {tr("No preset notes configured yet.")}</p>
          ) : (
            notes.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  onSelect(n);
                  onClose();
                }}
                className={`cursor-pointer rounded-xl border p-3 text-xs leading-relaxed transition ${
                  selectedId === n.id
                    ? "border-[var(--sg-red)] bg-red-50/40"
                    : "border-[var(--sg-border)] hover:border-slate-400 hover:bg-slate-50"
                }`}
              >
                <div className="text-slate-800">{n.description}</div>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end border-t border-[var(--admin-line)] px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {tr("Close")}</Button>
        </div>
      </div>
    </div>,
    (document.querySelector(".admin-portal") as HTMLElement | null) || document.body
  );
}
