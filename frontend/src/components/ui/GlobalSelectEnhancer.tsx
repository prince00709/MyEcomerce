"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { Check, Search, X } from "lucide-react";
import { deriveAccentPalette } from "@/config/admin-theme";
import { tr } from "@/lib/i18n";

interface SelectOptionItem {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

interface PopoverThemeVars {
  isNight: boolean;
  isGlass: boolean;
  cardBg: string;
  borderColor: string;
  inkColor: string;
  mutedColor: string;
  accentBg: string;
  accentInk: string;
  accentSoft: string;
  accentBorder: string;
}

interface ActiveSelectState {
  el: HTMLSelectElement;
  rect: DOMRect;
  options: SelectOptionItem[];
  currentValue: string;
  rtl: boolean;
  theme: PopoverThemeVars;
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

function isNearWhite(color: string): boolean {
  const c = color.trim().toLowerCase();
  if (c === "#fff" || c === "#ffffff" || c === "white" || c === "rgb(255, 255, 255)") {
    return true;
  }
  const m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) {
    return Number(m[1]) > 240 && Number(m[2]) > 240 && Number(m[3]) > 240;
  }
  return false;
}

function resolvePopoverTheme(select: HTMLSelectElement): PopoverThemeVars {
  const portalEl =
    select.closest<HTMLElement>(".admin-portal") ||
    document.querySelector<HTMLElement>(".admin-portal");

  if (portalEl) {
    const cs = getComputedStyle(portalEl);
    const mode = portalEl.getAttribute("data-admin-mode");
    const styleAttr = portalEl.getAttribute("data-admin-style");
    const isNight = mode === "night" || styleAttr === "night";
    const isGlass = styleAttr === "glass";

    const accentRaw = cs.getPropertyValue("--admin-accent").trim() || "#D9F24B";
    const accentInkRaw = cs.getPropertyValue("--admin-accent-ink").trim() || "#17171C";
    const accentSoftRaw = cs.getPropertyValue("--admin-accent-soft").trim() || "rgba(217, 242, 75, 0.16)";
    const accentBorderRaw =
      cs.getPropertyValue("--admin-accent-border").trim() || "rgba(154, 178, 30, 0.45)";
    const cardRaw = cs.getPropertyValue("--admin-card").trim() || (isNight ? "#191C25" : "#FFFFFF");
    const lineRaw =
      cs.getPropertyValue("--admin-line").trim() ||
      (isNight ? "rgba(255, 255, 255, 0.12)" : "rgba(23, 23, 28, 0.1)");
    const inkRaw = cs.getPropertyValue("--admin-ink").trim() || (isNight ? "#F2F3F5" : "#17171C");
    const mutedRaw = cs.getPropertyValue("--admin-muted").trim() || (isNight ? "#9AA0AE" : "#64748B");

    const lightAccentOnLight = !isNight && isNearWhite(accentRaw);

    return {
      isNight,
      isGlass,
      cardBg: isGlass
        ? isNight
          ? "rgba(25, 28, 37, 0.86)"
          : "rgba(255, 255, 255, 0.86)"
        : cardRaw,
      borderColor: lineRaw,
      inkColor: inkRaw,
      mutedColor: mutedRaw,
      accentBg: lightAccentOnLight ? "#17171C" : accentRaw,
      accentInk: lightAccentOnLight ? "#FFFFFF" : accentInkRaw,
      accentSoft: lightAccentOnLight ? "rgba(23, 23, 28, 0.08)" : accentSoftRaw,
      accentBorder: accentBorderRaw,
    };
  }

  // Outside Admin/Customer portal (Storefront, Seller, Checkout, Flash Deals, Auth):
  // Exact same Admin Panel floating popover aesthetic with guaranteed WCAG contrast.
  const rootCs = getComputedStyle(document.documentElement);
  let storedAccent = rootCs.getPropertyValue("--admin-accent").trim();

  if (!storedAccent) {
    try {
      const saved = window.localStorage.getItem("admin-accent");
      if (saved && /^#[0-9a-fA-F]{6}$/.test(saved.trim())) {
        storedAccent = saved.trim();
      }
    } catch {
      // ignore
    }
  }

  const baseHex = storedAccent && !isNearWhite(storedAccent) ? storedAccent : "#D9F24B";
  const palette = deriveAccentPalette(baseHex, "light");

  return {
    isNight: false,
    isGlass: true,
    cardBg: "rgba(255, 255, 255, 0.96)",
    borderColor: "rgba(23, 23, 28, 0.11)",
    inkColor: "#17171C",
    mutedColor: "#64748B",
    accentBg: palette.base,
    accentInk: palette.ink,
    accentSoft: palette.soft,
    accentBorder: palette.border,
  };
}

function commitSelectValue(select: HTMLSelectElement, value: string) {
  const prevValue = select.value;
  if (prevValue === value) return;

  const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  if (descriptor?.set) {
    descriptor.set.call(select, value);
  } else {
    select.value = value;
  }

  // Keep React 18/19 internal _valueTracker aligned so synthetic onChange ALWAYS fires
  const tracker = (select as HTMLSelectElement & {
    _valueTracker?: { setValue: (v: string) => void };
  })._valueTracker;
  if (tracker) {
    tracker.setValue(prevValue);
  }

  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function isEnhanceableSelect(target: EventTarget | null): target is HTMLSelectElement {
  if (!(target instanceof HTMLSelectElement)) return false;
  if (target.disabled || target.multiple || target.size > 1) return false;
  if (target.dataset.nativeSelect === "true") return false;
  if (target.closest("[data-native-select='true']")) return false;
  return true;
}

export default function GlobalSelectEnhancer() {
  const pathname = usePathname();
  const [active, setActive] = useState<ActiveSelectState | null>(null);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [mounted, setMounted] = useState(false);

  const activeRef = useRef<ActiveSelectState | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const lastMouseDownRef = useRef<{ el: HTMLSelectElement; ts: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const clearOpenMarker = useCallback((el?: HTMLSelectElement | null) => {
    if (el && el.isConnected) {
      el.removeAttribute("data-select-open");
      el.removeAttribute("aria-expanded");
    }
  }, []);

  const close = useCallback(
    (returnFocus = false) => {
      const prev = activeRef.current;
      if (prev?.el) {
        clearOpenMarker(prev.el);
        if (returnFocus && prev.el.isConnected) {
          requestAnimationFrame(() => prev.el.focus());
        }
      }
      activeRef.current = null;
      setActive(null);
      setQuery("");
    },
    [clearOpenMarker]
  );

  // Close cleanly on route change
  useEffect(() => {
    close(false);
  }, [pathname, close]);

  const openForSelect = useCallback(
    (select: HTMLSelectElement) => {
      if (!select.isConnected) return;
      if (activeRef.current?.el && activeRef.current.el !== select) {
        clearOpenMarker(activeRef.current.el);
      }
      // Remove transient pointer-follow transform before measuring so popover anchors cleanly
      select.classList.remove("is-sg-stretching", "is-cms-stretching", "is-stretching");
      select.style.removeProperty("transform");

      const rect = select.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const options = readSelectOptions(select);
      const rtl =
        document.documentElement.dir === "rtl" ||
        getComputedStyle(select).direction === "rtl";
      const selectedIdx = options.findIndex((o) => o.value === select.value && !o.disabled);
      const firstEnabledIdx = options.findIndex((o) => !o.disabled);
      const initialIdx = selectedIdx >= 0 ? selectedIdx : Math.max(0, firstEnabledIdx);
      const theme = resolvePopoverTheme(select);

      select.setAttribute("data-select-open", "true");
      select.setAttribute("aria-expanded", "true");

      const nextState: ActiveSelectState = {
        el: select,
        rect,
        options,
        currentValue: select.value,
        rtl,
        theme,
      };
      activeRef.current = nextState;
      setQuery("");
      setHighlightIdx(initialIdx);
      setActive(nextState);
    },
    [clearOpenMarker]
  );

  // Global capture listeners: intercept EVERY enhanceable <select> in the entire app
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (!isEnhanceableSelect(e.target)) return;
      e.preventDefault();
      const target = e.target;
      lastMouseDownRef.current = { el: target, ts: performance.now() };

      if (activeRef.current && activeRef.current.el === target) {
        close(true);
        return;
      }
      openForSelect(target);
    };

    // Handles <label> clicks and touch taps where click fires without a prevented mousedown
    const onClick = (e: MouseEvent) => {
      if (!isEnhanceableSelect(e.target)) return;
      const target = e.target;
      const recent = lastMouseDownRef.current;
      if (recent && recent.el === target && performance.now() - recent.ts < 350) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      if (activeRef.current && activeRef.current.el === target) {
        close(true);
        return;
      }
      openForSelect(target);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isEnhanceableSelect(e.target)) return;
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        openForSelect(e.target);
      }
    };

    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [openForSelect, close]);

  // Focus search box on fine-pointer (desktop) open; keep ready-to-tap on mobile touch
  // so the virtual keyboard doesn't jump over short dropdown lists immediately
  useEffect(() => {
    if (!active) return;
    const hasFinePointer =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: fine)").matches ||
        !window.matchMedia?.("(pointer: coarse)").matches);
    const id = requestAnimationFrame(() => {
      if (hasFinePointer) {
        searchInputRef.current?.focus({ preventScroll: true });
      }
      // Scroll currently selected option into view immediately
      const selectedBtn = listRef.current?.querySelector<HTMLElement>('[data-selected="true"]');
      selectedBtn?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(id);
  }, [active]);

  // Outside click, capture Escape (prevents closing parent modals!), and smooth scroll/resize tracking
  useEffect(() => {
    if (!active) return;

    let rafId = 0;

    const syncRect = () => {
      rafId = 0;
      const cur = activeRef.current;
      if (!cur) return;
      if (!cur.el.isConnected) {
        close(false);
        return;
      }
      const nextRect = cur.el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const vw = window.innerWidth || 1200;
      if (
        nextRect.width === 0 ||
        nextRect.height === 0 ||
        nextRect.bottom < 0 ||
        nextRect.top > vh ||
        nextRect.right < 0 ||
        nextRect.left > vw
      ) {
        close(false);
        return;
      }
      setActive((prev) => (prev ? { ...prev, rect: nextRect } : null));
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(syncRect);
    };

    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (active.el.contains(target)) return;
      close(false);
    };

    const onCaptureEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };

    const onScroll = (e: Event) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      scheduleSync();
    };

    const onResize = () => scheduleSync();

    document.addEventListener("mousedown", onDocDown, true);
    window.addEventListener("keydown", onCaptureEscape, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize, { passive: true });
    window.visualViewport?.addEventListener("resize", onResize, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener("mousedown", onDocDown, true);
      window.removeEventListener("keydown", onCaptureEscape, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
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

  // Always land highlight on first enabled match when query changes
  useEffect(() => {
    const firstEnabled = filtered.findIndex((o) => !o.disabled);
    setHighlightIdx(firstEnabled >= 0 ? firstEnabled : 0);
  }, [query, filtered]);

  // Scroll keyboard-highlighted option into view
  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-opt-idx="${highlightIdx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightIdx]);

  const handleSelect = useCallback(
    (opt: SelectOptionItem) => {
      const cur = activeRef.current;
      if (!cur || opt.disabled) return;
      commitSelectValue(cur.el, opt.value);
      close(true);
    },
    [close]
  );

  const moveHighlight = useCallback(
    (dir: 1 | -1) => {
      if (filtered.length === 0) return;
      setHighlightIdx((prev) => {
        let next = (prev + dir + filtered.length) % filtered.length;
        let guard = 0;
        while (filtered[next]?.disabled && guard < filtered.length) {
          next = (next + dir + filtered.length) % filtered.length;
          guard++;
        }
        return next;
      });
    },
    [filtered]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (e.key === "Tab") {
      close(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveHighlight(1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveHighlight(-1);
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      const idx = filtered.findIndex((o) => !o.disabled);
      if (idx >= 0) setHighlightIdx(idx);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      for (let i = filtered.length - 1; i >= 0; i--) {
        if (!filtered[i].disabled) {
          setHighlightIdx(i);
          break;
        }
      }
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
  const vh =
    typeof window !== "undefined"
      ? window.visualViewport?.height || window.innerHeight
      : 800;
  const width = Math.min(Math.max(active.rect.width, 224), vw - 24);
  const estimatedHeight = Math.min(filtered.length * 38 + 64, 326);
  const spaceBelow = vh - active.rect.bottom - 12;
  const openAbove = spaceBelow < estimatedHeight && active.rect.top > spaceBelow;

  let left = active.rtl ? active.rect.right - width : active.rect.left;
  left = Math.max(12, Math.min(left, vw - width - 12));

  const top = openAbove
    ? Math.max(12, active.rect.top - estimatedHeight - 6)
    : Math.min(vh - 72, active.rect.bottom + 6);

  const maxListHeight = openAbove
    ? Math.max(120, Math.min(264, active.rect.top - 72))
    : Math.max(120, Math.min(264, vh - active.rect.bottom - 72));

  const t = active.theme;
  let lastGroup: string | undefined = undefined;

  return createPortal(
    <div
      ref={popoverRef}
      dir={active.rtl ? "rtl" : "ltr"}
      data-no-modal-fx=""
      data-no-field-fx=""
      data-no-stretch=""
      data-placement={openAbove ? "top" : "bottom"}
      data-night={t.isNight ? "true" : "false"}
      className="admin-select-popover fixed z-[10000] overflow-hidden rounded-2xl"
      style={
        {
          top,
          left,
          width,
          backgroundColor: t.cardBg,
          color: t.inkColor,
          border: `1px solid ${t.borderColor}`,
          boxShadow: t.isNight
            ? "0 20px 52px rgba(0, 0, 0, 0.52), 0 0 0 1px rgba(255,255,255,0.06)"
            : "0 18px 48px rgba(15, 17, 23, 0.18), 0 4px 14px rgba(15, 17, 23, 0.06)",
          backdropFilter: t.isGlass ? "blur(28px) saturate(180%)" : undefined,
          WebkitBackdropFilter: t.isGlass ? "blur(28px) saturate(180%)" : undefined,
          "--sel-accent": t.accentBg,
          "--sel-accent-ink": t.accentInk,
          "--sel-accent-soft": t.accentSoft,
          "--sel-line": t.borderColor,
          "--sel-muted": t.mutedColor,
        } as React.CSSProperties
      }
      role="listbox"
      onMouseDown={(e) => {
        // Prevent losing focus/closing if clicking empty padding inside popover
        if (e.target !== searchInputRef.current) {
          e.preventDefault();
        }
      }}
    >
      {/* Search Header */}
      <div
        className="flex items-center gap-2 px-3 py-2.5"
        style={{ borderBottom: `1px solid ${t.borderColor}` }}
      >
        <Search className="h-3.5 w-3.5 shrink-0" style={{ color: t.mutedColor }} />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder={active.rtl ? "ابحث..." : tr("Search...")}
          className="w-full bg-transparent text-xs font-medium outline-none"
          style={{ color: t.inkColor }}
          autoComplete="off"
          spellCheck={false}
        />
        {query ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("");
              searchInputRef.current?.focus();
            }}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full opacity-65 transition hover:opacity-100 cursor-pointer"
            style={{ color: t.inkColor }}
            aria-label={tr("Clear search")}
          >
            <X className="h-3 w-3" />
          </button>
        ) : (
          active.options.length > 0 && (
            <span
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums opacity-65"
              style={{ color: t.mutedColor }}
            >
              {active.options.length}
            </span>
          )
        )}
      </div>

      {/* Options List */}
      <div
        ref={listRef}
        className="admin-select-list overflow-y-auto p-1.5"
        style={{ maxHeight: maxListHeight }}
      >
        {filtered.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs font-medium" style={{ color: t.mutedColor }}>
            {active.rtl ? "لا توجد نتائج" : tr("No matching options")}
          </div>
        ) : (
          filtered.map((opt, idx) => {
            const isSelected = opt.value === active.currentValue;
            const isHighlighted = idx === highlightIdx;
            const showGroupHeader = Boolean(opt.group && opt.group !== lastGroup);
            lastGroup = opt.group;

            return (
              <React.Fragment key={`${opt.group ?? ""}-${opt.value}-${idx}`}>
                {showGroupHeader && (
                  <div
                    className="px-2.5 pb-1 pt-2 text-[10px] font-extrabold uppercase tracking-wider"
                    style={{ color: t.mutedColor }}
                  >
                    {opt.group}
                  </div>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-opt-idx={idx}
                  data-selected={isSelected ? "true" : undefined}
                  disabled={opt.disabled}
                  onMouseEnter={() => {
                    if (!opt.disabled) setHighlightIdx(idx);
                  }}
                  onMouseDown={(e) => {
                    // Commit cleanly on mouse click without native focus interference
                    e.preventDefault();
                  }}
                  onClick={() => handleSelect(opt)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-start text-xs transition-colors duration-100 ${
                    opt.disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer"
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: t.accentBg,
                          color: t.accentInk,
                          fontWeight: 700,
                        }
                      : isHighlighted && !opt.disabled
                      ? {
                          backgroundColor: t.accentSoft,
                          color: t.inkColor,
                          fontWeight: 600,
                        }
                      : {
                          backgroundColor: "transparent",
                          color: t.inkColor,
                          fontWeight: 500,
                        }
                  }
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" />}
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
