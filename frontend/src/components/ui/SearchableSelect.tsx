"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { tr } from "@/lib/i18n";

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  variant?: "dark" | "light";
  allowClear?: boolean;
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = tr("Search..."),
  emptyText = tr("No matches found"),
  disabled = false,
  variant = "light",
  allowClear = true,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 10);
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const triggerClasses =
    variant === "dark"
      ? "h-11 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-sm text-white focus:border-[var(--admin-accent-border)] focus:outline-none disabled:opacity-50"
      : "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[var(--admin-accent-border)] focus:outline-none disabled:bg-slate-50 disabled:opacity-60";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery("");
        }}
        className={`flex items-center justify-between gap-2 text-start transition cursor-pointer disabled:cursor-not-allowed ${triggerClasses}`}
      >
        <span
          className={`truncate ${
            selected
              ? variant === "dark"
                ? "text-white font-semibold"
                : "text-slate-900 font-semibold"
              : variant === "dark"
                ? "text-white/65"
                : "text-slate-400"
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>

        <span className="flex shrink-0 items-center gap-1">
          {allowClear && selected && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={tr("Clear selection")}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setQuery("");
              }}
              className={`rounded p-0.5 transition ${
                variant === "dark"
                  ? "text-white/60 hover:bg-white/15 hover:text-white"
                  : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""} ${
              variant === "dark" ? "text-white/60" : "text-slate-400"
            }`}
          />
        </span>
      </button>

      {open && !disabled && (
        <div
          data-no-field-fx=""
          data-no-stretch=""
          className="admin-select-popover absolute left-0 right-0 top-[calc(100%+6px)] z-[10000] overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 text-slate-900 shadow-[0_18px_48px_rgba(15,17,23,0.18)] backdrop-blur-xl"
        >
          {/* Search Input */}
          <div className="flex items-center gap-2 border-b border-slate-200/80 px-3 py-2.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && filtered.length > 0) {
                  e.preventDefault();
                  setHighlightIdx((prev) => (prev + 1) % filtered.length);
                } else if (e.key === "ArrowUp" && filtered.length > 0) {
                  e.preventDefault();
                  setHighlightIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
                } else if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault();
                  const chosen = filtered[highlightIdx] ?? filtered[0];
                  onChange(chosen.value);
                  setOpen(false);
                  setQuery("");
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="admin-select-list max-h-64 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs font-medium text-slate-400">
                {emptyText}
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs transition cursor-pointer ${
                      isSelected
                        ? "bg-[var(--admin-accent,#D9F24B)] font-bold text-[var(--admin-accent-ink,#17171C)]"
                        : isHighlighted
                        ? "bg-[var(--admin-accent-soft,rgba(217,242,75,0.2))] font-semibold text-slate-900"
                        : "font-medium text-slate-700 hover:bg-[var(--admin-accent-soft,rgba(217,242,75,0.2))]"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {opt.label}
                      {opt.sublabel && (
                        <span className="ms-1.5 text-[10px] font-normal opacity-65">
                          {opt.sublabel}
                        </span>
                      )}
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
