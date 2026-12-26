"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Search, X } from "lucide-react";
import { tr } from "@/lib/i18n";

interface SelectOptionItem {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

interface ActiveSelectState {
  el: HTMLSelectElement;
  rect: DOMRect;
  options: SelectOptionItem[];
  currentValue: string;
  rtl: boolean;
}

function readSelectOptions(select: HTMLSelectElement): SelectOptionItem[] {
  const items: SelectOptionItem[] = [];
  for (const child of Array.from(select.children)) {
    if (child instanceof HTMLOptGroupElement) {
      const groupLabel = child.label || undefined;
      for (const opt of Array.from(child.children)) {
        if (opt instanceof HTMLOptionElement) {
          items.push({
            value: opt.value,
            label: (opt.textContent || opt.label || "").trim(),
            disabled: child.disabled || opt.disabled,
            group: groupLabel,
          });
        }
      }
    } else if (child instanceof HTMLOptionElement) {
      items.push({
        value: child.value,
        label: (child.textContent || child.label || "").trim(),
        disabled: child.disabled,
      });
    }
  }
  return items;
}

function commitSelectValue(select: HTMLSelectElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  if (descriptor?.set) {
    descriptor.set.call(select, value);
  } else {
    select.value = value;
  }
  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

export default function AdminSelectEnhancer() {
  const [active, setActive] = useState<ActiveSelectState | null>(null);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [mounted, setMounted] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const close = useCallback((returnFocus = false) => {
    setActive((prev) => {
      if (returnFocus && prev?.el) {
        requestAnimationFrame(() => prev.el.focus());
      }
      return null;
    });
    setQuery("");
  }, []);

  const openForSelect = useCallback((select: HTMLSelectElement) => {
    const rect = select.getBoundingClientRect();
    const options = readSelectOptions(select);
    const rtl =
      document.documentElement.dir === "rtl" ||
      getComputedStyle(select).direction === "rtl";
    const selectedIdx = Math.max(
      0,
      options.findIndex((o) => o.value === select.value && !o.disabled)
    );
    setQuery("");
    setHighlightIdx(selectedIdx);
    setActive({
      el: select,
      rect,
      options,
      currentValue: select.value,
      rtl,
    });
  }, []);

  // Intercept native select clicks & keyboard open inside .admin-portal
  useEffect(() => {
    const isEnhanceable = (target: EventTarget | null): target is HTMLSelectElement => {
      if (!(target instanceof HTMLSelectElement)) return false;
      if (target.disabled || target.multiple || target.size > 1) return false;
      if (target.dataset.nativeSelect === "true") return false;
      return Boolean(target.closest(".admin-portal"));
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (!isEnhanceable(e.target)) return;
      e.preventDefault();
      const target = e.target;
      setActive((prev) => {
        if (prev && prev.el === target) {
          return null;
        }
        // Defer opening cleanly
        queueMicrotask(() => openForSelect(target));
        return prev;
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isEnhanceable(e.target)) return;
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        openForSelect(e.target);
      }
    };

    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [openForSelect]);

  // Focus search input when opened
  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [active]);

  // Close on outside click, Escape, resize, or external scroll
  useEffect(() => {
    if (!active) return;

    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (active.el.contains(target)) return;
      close(false);
    };

    const onScroll = (e: Event) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      close(false);
    };

    const onResize = () => close(false);

    document.addEventListener("mousedown", onDocDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [active, close]);

  const filtered = useMemo(() => {
    if (!active) return [];
    const q = query.trim().toLowerCase();
    if (!q) return active.options;
    return active.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.group && opt.group.toLowerCase().includes(q))
    );
  }, [active, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-opt-idx="${highlightIdx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightIdx]);

  const handleSelect = useCallback(
    (opt: SelectOptionItem) => {
      if (!active || opt.disabled) return;
      commitSelectValue(active.el, opt.value);
      close(true);
    },
    [active, close]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
      return;
    }
    if (e.key === "Tab") {
      close(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length === 0) return;
      setHighlightIdx((prev) => {
        let next = (prev + 1) % filtered.length;
        let guard = 0;
        while (filtered[next]?.disabled && guard < filtered.length) {
          next = (next + 1) % filtered.length;
          guard++;
        }
        return next;
      });
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length === 0) return;
      setHighlightIdx((prev) => {
        let next = (prev - 1 + filtered.length) % filtered.length;
        let guard = 0;
        while (filtered[next]?.disabled && guard < filtered.length) {
          next = (next - 1 + filtered.length) % filtered.length;
          guard++;
        }
        return next;
      });
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const chosen = filtered[highlightIdx];
      if (chosen && !chosen.disabled) {
        handleSelect(chosen);
      }
    }
  };

  if (!mounted || !active) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const width = Math.min(Math.max(active.rect.width, 220), vw - 24);
  const estimatedHeight = Math.min(filtered.length * 36 + 64, 320);
  const spaceBelow = vh - active.rect.bottom - 12;
  const openAbove = spaceBelow < estimatedHeight && active.rect.top > spaceBelow;

  let left = active.rtl ? active.rect.right - width : active.rect.left;
  left = Math.max(12, Math.min(left, vw - width - 12));

  const top = openAbove
    ? Math.max(12, active.rect.top - estimatedHeight - 6)
    : Math.min(vh - 60, active.rect.bottom + 6);

  let lastGroup: string | undefined = undefined;

  return createPortal(
    <div
      ref={popoverRef}
      dir={active.rtl ? "rtl" : "ltr"}
      className="admin-select-popover fixed z-[140] overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[0_18px_48px_rgba(15,17,23,0.22)]"
      style={{ top, left, width }}
      role="listbox"
    >
      {/* Search box */}
      <div className="flex items-center gap-2 border-b border-[var(--admin-line)] px-3 py-2">
        <Search className="h-3.5 w-3.5 shrink-0 opacity-50" />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder={active.rtl ? "ابحث..." : tr("Search...")}
          className="w-full bg-transparent text-xs outline-none placeholder:opacity-50"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              searchInputRef.current?.focus();
            }}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full opacity-60 hover:opacity-100"
            aria-label={tr("Clear search")}
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Options */}
      <div ref={listRef} className="max-h-[260px] overflow-y-auto p-1.5">
        {filtered.length === 0 ? (
          <div className="px-3 py-5 text-center text-xs opacity-55">
            {active.rtl ? "لا توجد نتائج" : tr("No matching options")}
          </div>
        ) : (
          filtered.map((opt, idx) => {
            const isSelected = opt.value === active.currentValue;
            const isHighlighted = idx === highlightIdx;
            const showGroupHeader = opt.group && opt.group !== lastGroup;
            lastGroup = opt.group;

            return (
              <React.Fragment key={`${opt.group ?? ""}-${opt.value}-${idx}`}>
                {showGroupHeader && (
                  <div className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider opacity-50">
                    {opt.group}
                  </div>
                )}
                <button
                  type="button"
                  data-opt-idx={idx}
                  disabled={opt.disabled}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => handleSelect(opt)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs transition ${
                    opt.disabled
                      ? "cursor-not-allowed opacity-40"
                      : isSelected
                      ? "bg-[var(--admin-accent)] font-semibold text-[var(--admin-accent-ink)]"
                      : isHighlighted
                      ? "bg-[var(--admin-accent-soft)] font-medium"
                      : "hover:bg-[var(--admin-accent-soft)]"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              </React.Fragment>
            );
          })
        )}
      </div>
    </div>,
    document.body
  );
}
