"use client";

import React from "react";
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
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--sg-border)] px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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

        <div className="flex justify-end border-t border-[var(--sg-border)] px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {tr("Close")}</Button>
        </div>
      </div>
    </div>
  );
}
