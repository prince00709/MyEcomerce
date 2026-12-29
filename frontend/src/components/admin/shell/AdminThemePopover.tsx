"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, Palette, RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  ACCENT_NAMES,
  ACCENT_PRESETS,
  ADMIN_FX_MODES,
  SIDEBAR_NAMES,
  SIDEBAR_PRESETS,
  contrastInk,
  getAdminThemeServerSnapshot,
  getAdminThemeSnapshot,
  normalizeAdminHex,
  resetAdminTheme,
  setAdminAccent,
  setAdminGlassAlpha,
  setAdminMode,
  setAdminPageBgColor,
  setAdminSidebarColor,
  setAdminStyle,
  subscribeAdminTheme,
  type AdminFx,
  type AdminFxMode,
} from "@/config/admin-theme";
import type { NavSide } from "@/hooks/useNavPosition";
import { tr } from "@/lib/i18n";

const PAGE_BG_PRESETS = [
  "#F3EFE6",
  "#FFFFFF",
  "#F8FAFC",
  "#EFF6FF",
  "#ECFDF5",
  "#FFFBEB",
  "#FFF1F2",
  "#F5F3FF",
  "#E5E7EB",
  "#0F172A",
] as const;

interface AdminThemePopoverProps {
  railEdge: NavSide;
  allowedRailSides: NavSide[];
  onChooseSidebarSide: (side: NavSide) => void;
  animationsOn: boolean;
  onChooseAnimations: (next: boolean) => void;
  fxMode: AdminFxMode;
  fx: AdminFx;
  onChooseFxMode: (mode: AdminFxMode) => void;
  presetsHref?: string;
}

export const AdminThemePopover = React.memo(function AdminThemePopover({
  railEdge,
  allowedRailSides,
  onChooseSidebarSide,
  animationsOn,
  onChooseAnimations,
  fxMode,
  fx,
  onChooseFxMode,
  presetsHref = "/admin/color-presets",
}: AdminThemePopoverProps) {
  const theme = useSyncExternalStore(
    subscribeAdminTheme,
    getAdminThemeSnapshot,
    getAdminThemeServerSnapshot
  );

  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const [accentHexInput, setAccentHexInput] = useState(theme.accent);
  const [sidebarHexInput, setSidebarHexInput] = useState(theme.sidebarColor);
  const [pageBgHexInput, setPageBgHexInput] = useState(theme.pageBgColor);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAccentHexInput(theme.accent);
  }, [theme.accent]);

  useEffect(() => {
    setSidebarHexInput(theme.sidebarColor);
  }, [theme.sidebarColor]);

  useEffect(() => {
    setPageBgHexInput(theme.pageBgColor);
  }, [theme.pageBgColor]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Clamp panel strictly inside the viewport on every screen size (including 375px mobile).
  useEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const button = containerRef.current?.querySelector<HTMLElement>('[data-theme-toggle="1"]');
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const margin = 12;
      const width = Math.min(340, Math.max(240, vw - margin * 2));
      const idealLeft = vw < 520 ? (vw - width) / 2 : rect.right - width;
      const left = Math.min(Math.max(margin, idealLeft), Math.max(margin, vw - width - margin));
      const top = Math.min(Math.max(margin, rect.bottom + 8), Math.max(margin, vh - 220));
      const maxHeight = Math.max(180, Math.floor(vh - top - margin));
      setPos({ top, left, width, maxHeight });
    };
    place();
    window.addEventListener("resize", place, { passive: true });
    window.addEventListener("scroll", place, { passive: true, capture: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const handleAccentHexChange = (raw: string) => {
    const cleaned = raw.toUpperCase();
    setAccentHexInput(cleaned);
    const parsed = normalizeAdminHex(cleaned);
    if (parsed && cleaned.replace(/^#/, "").length === 6) {
      setAdminAccent(parsed, { debounceMs: 350 });
    }
  };

  const commitAccentHex = () => {
    const parsed = normalizeAdminHex(accentHexInput);
    if (parsed) {
      setAccentHexInput(parsed);
      setAdminAccent(parsed, { debounceMs: 150 });
    } else {
      setAccentHexInput(theme.accent);
    }
  };

  const handlePageBgHexChange = (raw: string) => {
    const cleaned = raw.trim().toUpperCase();
    setPageBgHexInput(cleaned);
    if (cleaned === "") {
      setAdminPageBgColor("", { debounceMs: 350 });
      return;
    }
    const parsed = normalizeAdminHex(cleaned);
    if (parsed && cleaned.replace(/^#/, "").length === 6) {
      setAdminPageBgColor(parsed, { debounceMs: 350 });
    }
  };

  const commitPageBgHex = () => {
    if (pageBgHexInput.trim() === "") {
      setPageBgHexInput("");
      setAdminPageBgColor("", { debounceMs: 150 });
      return;
    }
    const parsed = normalizeAdminHex(pageBgHexInput);
    if (parsed) {
      setPageBgHexInput(parsed);
      setAdminPageBgColor(parsed, { debounceMs: 150 });
    } else {
      setPageBgHexInput(theme.pageBgColor);
    }
  };

  const handleSidebarHexChange = (raw: string) => {
    const cleaned = raw.toUpperCase();
    setSidebarHexInput(cleaned);
    const parsed = normalizeAdminHex(cleaned);
    if (parsed && cleaned.replace(/^#/, "").length === 6) {
      setAdminSidebarColor(parsed, { debounceMs: 350 });
    }
  };

  const commitSidebarHex = () => {
    const parsed = normalizeAdminHex(sidebarHexInput);
    if (parsed) {
      setSidebarHexInput(parsed);
      setAdminSidebarColor(parsed, { debounceMs: 150 });
    } else {
      setSidebarHexInput(theme.sidebarColor);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className="admin-btn inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)] cursor-pointer"
        onClick={() => setOpen((v) => !v)}
        data-theme-toggle="1"
        aria-label={tr("Theme & colors")}
        title={tr("Theme & colors")}
        aria-expanded={open}
      >
        <Palette className="h-4 w-4" />
      </button>

      {open && (
        <div
          className="admin-theme-panel fixed z-[85] rounded-[20px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 shadow-[0_18px_40px_rgba(23,23,28,0.16)]"
          style={
            pos
              ? {
                  top: pos.top,
                  left: pos.left,
                  width: pos.width,
                  maxHeight: `${pos.maxHeight}px`,
                }
              : { visibility: "hidden" }
          }
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Accent preset")}</span>
            <span className="text-[10px] font-semibold text-[var(--admin-muted)]">
              {theme.syncStatus === "saving"
                ? tr("Saving...")
                : theme.syncStatus === "saved"
                  ? tr("Saved")
                  : ACCENT_NAMES[theme.accent] || tr("Custom")}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {ACCENT_PRESETS.map((color) => {
              const selected = theme.accent.toUpperCase() === color.toUpperCase();
              const checkInk = contrastInk(color);
              const isWhite = color.toUpperCase() === "#FFFFFF";
              return (
                <button
                  key={color}
                  type="button"
                  className={`admin-theme-swatch relative h-9 w-9 cursor-pointer rounded-full ${
                    selected ? "is-selected" : isWhite ? "ring-1 ring-black/20" : ""
                  }`}
                  style={{ background: color }}
                  aria-label={`${ACCENT_NAMES[color] || color} (${color})`}
                  aria-pressed={selected}
                  onClick={() => setAdminAccent(color)}
                >
                  {selected && <Check className="mx-auto h-4 w-4" style={{ color: checkInk }} />}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <label className="text-xs font-semibold text-[var(--admin-ink)] shrink-0" htmlFor="admin-popover-accent-hex">
              {tr("Custom")}
            </label>
            <input
              type="color"
              value={theme.accent}
              onChange={(event) => setAdminAccent(event.target.value, { debounceMs: 450, immediateDom: false })}
              aria-label={tr("Custom accent color picker")}
              className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-[var(--admin-line)] bg-transparent p-0.5"
            />
            <input
              id="admin-popover-accent-hex"
              type="text"
              dir="ltr"
              value={accentHexInput}
              onChange={(e) => handleAccentHexChange(e.target.value)}
              onBlur={commitAccentHex}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitAccentHex();
              }}
              maxLength={7}
              placeholder="#D9F24B"
              aria-label={tr("Custom accent hex code")}
              className="admin-mono h-8 min-w-0 flex-1 rounded-lg border border-[var(--admin-line)] bg-transparent px-2 text-xs font-bold uppercase text-[var(--admin-ink)] outline-none"
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--admin-ink)]">
            <span>{tr("Sidebar preset")}</span>
            <span className="text-[10px] font-semibold text-[var(--admin-muted)]">
              {SIDEBAR_NAMES[theme.sidebarColor] || tr("Custom")}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {SIDEBAR_PRESETS.map((color) => {
              const selected = theme.sidebarColor.toUpperCase() === color.toUpperCase();
              const checkInk = contrastInk(color);
              return (
                <button
                  key={color}
                  type="button"
                  className={`admin-theme-swatch relative h-9 w-9 cursor-pointer rounded-full ${selected ? "is-selected" : ""}`}
                  style={{ background: color }}
                  aria-label={`${SIDEBAR_NAMES[color] || color} (${color})`}
                  aria-pressed={selected}
                  onClick={() => setAdminSidebarColor(color)}
                >
                  {selected && <Check className="mx-auto h-4 w-4" style={{ color: checkInk }} />}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <label className="text-xs font-semibold text-[var(--admin-ink)] shrink-0" htmlFor="admin-popover-sidebar-hex">
              {tr("Custom")}
            </label>
            <input
              type="color"
              value={theme.sidebarColor}
              onChange={(event) => setAdminSidebarColor(event.target.value, { debounceMs: 450, immediateDom: false })}
              aria-label={tr("Custom sidebar color picker")}
              className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-[var(--admin-line)] bg-transparent p-0.5"
            />
            <input
              id="admin-popover-sidebar-hex"
              type="text"
              dir="ltr"
              value={sidebarHexInput}
              onChange={(e) => handleSidebarHexChange(e.target.value)}
              onBlur={commitSidebarHex}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitSidebarHex();
              }}
              maxLength={7}
              placeholder="#17171C"
              aria-label={tr("Custom sidebar hex code")}
              className="admin-mono h-8 min-w-0 flex-1 rounded-lg border border-[var(--admin-line)] bg-transparent px-2 text-xs font-bold uppercase text-[var(--admin-ink)] outline-none"
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--admin-ink)]">
            <span>{tr("Page background")}</span>
            <button
              type="button"
              onClick={() => setAdminPageBgColor("")}
              className="rounded-full border border-[var(--admin-line)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)] transition hover:text-[var(--admin-ink)] cursor-pointer"
            >
              {tr("Default")}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {PAGE_BG_PRESETS.map((color) => {
              const selected = theme.pageBgColor.toUpperCase() === color;
              return (
                <button
                  key={color}
                  type="button"
                  className={`admin-theme-swatch relative h-8 w-8 cursor-pointer rounded-full ${
                    selected ? "is-selected" : color === "#FFFFFF" ? "ring-1 ring-black/20" : ""
                  }`}
                  style={{ background: color }}
                  aria-label={`${tr("Page background")} ${color}`}
                  aria-pressed={selected}
                  onClick={() => setAdminPageBgColor(color)}
                >
                  {selected && <Check className="mx-auto h-3.5 w-3.5" style={{ color: contrastInk(color) }} />}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <label className="text-xs font-semibold text-[var(--admin-ink)] shrink-0" htmlFor="admin-popover-page-bg-hex">
              {tr("Custom")}
            </label>
            <input
              type="color"
              value={theme.pageBgColor || "#F3EFE6"}
              onChange={(event) => setAdminPageBgColor(event.target.value, { debounceMs: 450, immediateDom: false })}
              aria-label={tr("Custom page background color picker")}
              className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-[var(--admin-line)] bg-transparent p-0.5"
            />
            <input
              id="admin-popover-page-bg-hex"
              type="text"
              dir="ltr"
              value={pageBgHexInput}
              onChange={(e) => handlePageBgHexChange(e.target.value)}
              onBlur={commitPageBgHex}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitPageBgHex();
              }}
              maxLength={7}
              placeholder="#F3EFE6"
              aria-label={tr("Page background hex code")}
              className="admin-mono h-8 min-w-0 flex-1 rounded-lg border border-[var(--admin-line)] bg-transparent px-2 text-xs font-bold uppercase text-[var(--admin-ink)] outline-none"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[var(--admin-ink)]">
            <span>{tr("Surface style")}</span>
            <span className="rounded-full bg-[var(--admin-accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-accent-ink)]">
              {theme.style}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {(
              [
                ["light", tr("Light")],
                ["solid", tr("Solid")],
                ["glass", tr("Glass")],
                ["night", tr("Night")],
              ] as const
            ).map(([option, label]) => {
              const active = theme.style === option;
              return (
                <button
                  key={option}
                  type="button"
                  className={`admin-theme-preview admin-theme-preview-${option} relative cursor-pointer ${
                    active ? "is-selected" : ""
                  }`}
                  aria-pressed={active}
                  onClick={() => setAdminStyle(option)}
                >
                  {active && (
                    <span className="admin-theme-check" aria-hidden>
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                  <span className="admin-theme-preview-art" aria-hidden />
                  <span className="admin-theme-preview-name">{label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">{tr("Mode")}</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(["light", "night"] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={`admin-theme-mode cursor-pointer ${theme.mode === option ? "is-selected" : ""}`}
                aria-pressed={theme.mode === option}
                onClick={() => setAdminMode(option)}
              >
                {theme.mode === option && <Check className="h-3.5 w-3.5" />}
                {option === "light" ? tr("Light") : tr("Night")}
              </button>
            ))}
          </div>

          {theme.style === "glass" && (
            <label className="mt-3 block text-xs font-semibold text-[var(--admin-ink)]">
              <span className="flex items-center justify-between">
                <span>{tr("Glass transparency")}</span>
                <span className="tabular-nums">{Math.round((1 - theme.glassAlpha) * 100)}%</span>
              </span>
              <input
                type="range"
                min={8}
                max={72}
                value={Math.round((1 - theme.glassAlpha) * 100)}
                onChange={(event) => {
                  const next = 1 - Number(event.target.value) / 100;
                  setAdminGlassAlpha(next);
                }}
                className="mt-2 w-full accent-[var(--admin-accent)]"
                aria-label={tr("Glass transparency")}
              />
            </label>
          )}

          <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">{tr("Sidebar position")}</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {allowedRailSides.map((option) => {
              const label =
                option === "left"
                  ? tr("Left")
                  : option === "right"
                    ? tr("Right")
                    : option === "top"
                      ? tr("Top")
                      : tr("Bottom");
              const selected = railEdge === option;
              return (
                <button
                  key={option}
                  type="button"
                  data-nav-position={option}
                  className={`admin-theme-mode cursor-pointer ${selected ? "is-selected" : ""}`}
                  aria-pressed={selected}
                  onClick={() => onChooseSidebarSide(option)}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                  {label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">{tr("Animations")}</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                [true, tr("On")],
                [false, tr("Off")],
              ] as const
            ).map(([option, label]) => (
              <button
                key={label}
                type="button"
                className={`admin-theme-mode cursor-pointer ${animationsOn === option ? "is-selected" : ""}`}
                aria-pressed={animationsOn === option}
                onClick={() => onChooseAnimations(option)}
              >
                {animationsOn === option && <Check className="h-3.5 w-3.5" />}
                {label}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[var(--admin-ink)]">
            <span>{tr("Animation quality")}</span>
            <span className="rounded-full bg-[var(--admin-accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-accent-strong)]">
              {fx}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {ADMIN_FX_MODES.map((option) => (
              <button
                key={option}
                type="button"
                className={`admin-theme-mode cursor-pointer ${fxMode === option ? "is-selected" : ""}`}
                aria-pressed={fxMode === option}
                onClick={() => onChooseFxMode(option)}
              >
                {fxMode === option && <Check className="h-3 w-3" />}
                {option === "auto"
                  ? tr("Auto")
                  : option === "full"
                    ? tr("Full")
                    : option === "balanced"
                      ? tr("Balanced")
                      : tr("Lite")}
              </button>
            ))}
          </div>

          <div className="mt-3.5 flex items-center gap-2 border-t border-[var(--admin-line)] pt-3">
            <Link
              href={presetsHref}
              onClick={() => setOpen(false)}
              className="admin-accent-btn inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{tr("Color Presets Page")}</span>
            </Link>
            <button
              type="button"
              onClick={() => resetAdminTheme()}
              title={tr("Reset theme to defaults")}
              aria-label={tr("Reset theme to defaults")}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--admin-line)] text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
