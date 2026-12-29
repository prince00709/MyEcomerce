"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Loader2,
  Moon,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { confirmAction, notifySuccess } from "@/lib/alert";
import {
  ACCENT_NAMES,
  CURATED_THEME_PAIRINGS,
  EXTENDED_ACCENT_PRESETS,
  EXTENDED_SIDEBAR_PRESETS,
  SIDEBAR_NAMES,
  applyAdminThemePairing,
  contrastInk,
  contrastRatio,
  deriveAccentPalette,
  getAdminThemeServerSnapshot,
  getAdminThemeSnapshot,
  normalizeAdminHex,
  persistAdminThemeNow,
  resetAdminTheme,
  setAdminAccent,
  setAdminGlassAlpha,
  setAdminMode,
  setAdminPageBgColor,
  setAdminSidebarColor,
  setAdminStyle,
  subscribeAdminTheme,
  type AdminStyle,
} from "@/config/admin-theme";
import { tr } from "@/lib/i18n";

const PAGE_BG_PRESETS = [
  { hex: "#F3EFE6", name: "Warm Paper" },
  { hex: "#FFFFFF", name: "White" },
  { hex: "#F8FAFC", name: "Slate" },
  { hex: "#EFF6FF", name: "Sky" },
  { hex: "#ECFDF5", name: "Mint" },
  { hex: "#FFFBEB", name: "Amber" },
  { hex: "#FFF1F2", name: "Rose" },
  { hex: "#F5F3FF", name: "Lavender" },
  { hex: "#E5E7EB", name: "Graphite" },
  { hex: "#0F172A", name: "Night" },
] as const;

function contrastGrade(ratio: number): "AAA" | "AA" | "Check" {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  return "Check";
}

export function ColorPresetsStudio({ scope = "admin" }: { scope?: "admin" | "customer" | "seller" }) {
  const theme = useSyncExternalStore(
    subscribeAdminTheme,
    getAdminThemeSnapshot,
    getAdminThemeServerSnapshot
  );

  const [accentHexInput, setAccentHexInput] = useState(theme.accent);
  const [accentHexError, setAccentHexError] = useState(false);
  const [sidebarHexInput, setSidebarHexInput] = useState(theme.sidebarColor);
  const [sidebarHexError, setSidebarHexError] = useState(false);
  const [pageBgHexInput, setPageBgHexInput] = useState(theme.pageBgColor);
  const [pageBgHexError, setPageBgHexError] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  useEffect(() => {
    setAccentHexInput(theme.accent);
    setAccentHexError(false);
  }, [theme.accent]);

  useEffect(() => {
    setSidebarHexInput(theme.sidebarColor);
    setSidebarHexError(false);
  }, [theme.sidebarColor]);

  useEffect(() => {
    setPageBgHexInput(theme.pageBgColor);
    setPageBgHexError(false);
  }, [theme.pageBgColor]);

  const derived = useMemo(
    () => deriveAccentPalette(theme.accent, theme.mode),
    [theme.accent, theme.mode]
  );

  const sidebarInk = useMemo(() => contrastInk(theme.sidebarColor), [theme.sidebarColor]);
  const sidebarContrast = useMemo(
    () => Number(contrastRatio(theme.sidebarColor, sidebarInk).toFixed(2)),
    [theme.sidebarColor, sidebarInk]
  );

  const handleAccentHexChange = (raw: string) => {
    const cleaned = raw.toUpperCase();
    setAccentHexInput(cleaned);
    const trimmed = cleaned.trim().replace(/^#/, "");
    if (trimmed.length === 0) {
      setAccentHexError(false);
      return;
    }
    const parsed = normalizeAdminHex(cleaned);
    if (parsed && trimmed.length === 6) {
      setAccentHexError(false);
      setAdminAccent(parsed, { debounceMs: 350 });
    } else if (trimmed.length >= 6) {
      setAccentHexError(true);
    } else {
      setAccentHexError(false);
    }
  };

  const commitAccentHex = () => {
    const parsed = normalizeAdminHex(accentHexInput);
    if (parsed) {
      setAccentHexInput(parsed);
      setAccentHexError(false);
      setAdminAccent(parsed, { debounceMs: 150 });
    } else {
      setAccentHexInput(theme.accent);
      setAccentHexError(false);
    }
  };

  const handleSidebarHexChange = (raw: string) => {
    const cleaned = raw.toUpperCase();
    setSidebarHexInput(cleaned);
    const trimmed = cleaned.trim().replace(/^#/, "");
    if (trimmed.length === 0) {
      setSidebarHexError(false);
      return;
    }
    const parsed = normalizeAdminHex(cleaned);
    if (parsed && trimmed.length === 6) {
      setSidebarHexError(false);
      setAdminSidebarColor(parsed, { debounceMs: 350 });
    } else if (trimmed.length >= 6) {
      setSidebarHexError(true);
    } else {
      setSidebarHexError(false);
    }
  };

  const commitSidebarHex = () => {
    const parsed = normalizeAdminHex(sidebarHexInput);
    if (parsed) {
      setSidebarHexInput(parsed);
      setSidebarHexError(false);
      setAdminSidebarColor(parsed, { debounceMs: 150 });
    } else {
      setSidebarHexInput(theme.sidebarColor);
      setSidebarHexError(false);
    }
  };

  const handlePageBgHexChange = (raw: string) => {
    const cleaned = raw.trim().toUpperCase();
    setPageBgHexInput(cleaned);
    if (cleaned === "") {
      setPageBgHexError(false);
      setAdminPageBgColor("", { debounceMs: 350 });
      return;
    }
    const parsed = normalizeAdminHex(cleaned);
    if (parsed && cleaned.replace(/^#/, "").length === 6) {
      setPageBgHexError(false);
      setAdminPageBgColor(parsed, { debounceMs: 350 });
    } else if (cleaned.replace(/^#/, "").length >= 6) {
      setPageBgHexError(true);
    } else {
      setPageBgHexError(false);
    }
  };

  const commitPageBgHex = () => {
    if (pageBgHexInput.trim() === "") {
      setPageBgHexInput("");
      setPageBgHexError(false);
      setAdminPageBgColor("", { debounceMs: 150 });
      return;
    }
    const parsed = normalizeAdminHex(pageBgHexInput);
    if (parsed) {
      setPageBgHexInput(parsed);
      setPageBgHexError(false);
      setAdminPageBgColor(parsed, { debounceMs: 150 });
    } else {
      setPageBgHexInput(theme.pageBgColor);
      setPageBgHexError(false);
    }
  };

  const handleReset = async () => {
    const ok = await confirmAction({
      title: tr("Reset theme to defaults?"),
      text: tr("Your accent color, sidebar color, page background, and surface style will be restored to defaults."),
      confirmButtonText: tr("Reset Default"),
      icon: "question",
    });
    if (!ok) return;
    resetAdminTheme();
    await notifySuccess(tr("Theme reset to defaults"));
  };

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedToken(key);
      window.setTimeout(() => {
        setCopiedToken((prev) => (prev === key ? null : prev));
      }, 1400);
    } catch {
      // clipboard unavailable
    }
  };

  const shadeTokens = useMemo(
    () => [
      { key: "base", label: tr("Base Accent"), varName: "--admin-accent", value: derived.base, fg: derived.ink },
      { key: "hover", label: tr("Hover Shade"), varName: "--admin-accent-hover", value: derived.hover, fg: derived.hoverInk },
      { key: "active", label: tr("Active Shade"), varName: "--admin-accent-active", value: derived.active, fg: derived.activeInk },
      { key: "strong", label: tr("Readable Text"), varName: "--admin-accent-strong", value: derived.strong, fg: contrastInk(derived.strong) },
      { key: "border", label: tr("Border Tone"), varName: "--admin-accent-border", value: derived.border, fg: derived.ink },
      { key: "soft", label: tr("Soft Surface"), varName: "--admin-accent-soft", value: derived.soft, fg: "var(--admin-ink)" },
      { key: "glow", label: tr("Glow Shadow"), varName: "--admin-accent-glow", value: derived.glow, fg: "var(--admin-ink)" },
    ],
    [derived]
  );

  const isCustomer = scope === "customer";
  const isSeller = scope === "seller";

  return (
    <div className="space-y-6 pb-12">
      <AdminPageHeader
        title={
          isCustomer
            ? tr("Color Presets")
            : isSeller
              ? tr("Seller Color Presets")
              : tr("Admin Color Presets")
        }
        subtitle={
          isCustomer
            ? tr(
                "Pick a curated preset or custom hex color to personalize every button, tab, focus ring, border, and glow live with guaranteed contrast."
              )
            : isSeller
              ? tr(
                  "Pick a curated preset or custom hex color to personalize every Seller Center button, tab, focus ring, border, and glow live with guaranteed contrast."
                )
              : tr(
                  "Pick a curated preset or custom hex color to update every admin button, tab, focus ring, border, and glow live with guaranteed contrast."
                )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {theme.syncStatus === "saving" && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{tr("Saving...")}</span>
              </span>
            )}
            {theme.syncStatus === "saved" && (
              <span className="admin-status-pill admin-status-success inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{isCustomer ? tr("Saved") : tr("Saved to server")}</span>
              </span>
            )}
            {theme.syncStatus === "error" && (
              <button
                type="button"
                onClick={() => void persistAdminThemeNow()}
                className="admin-status-pill admin-status-warning inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                <span>{tr("Retry sync")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleReset()}
              className="admin-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{tr("Reset Default")}</span>
            </button>
          </div>
        }
      />

      {/* Curated One-Click Pairings */}
      <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Curated Theme Pairings")}</h2>
              <p className="text-xs text-[var(--admin-muted)]">
                {tr("Apply a coordinated accent, sidebar, and surface finish in one click.")}
              </p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {CURATED_THEME_PAIRINGS.map((pairing) => {
            const active =
              theme.accent.toUpperCase() === pairing.accent.toUpperCase() &&
              theme.sidebarColor.toUpperCase() === pairing.sidebarColor.toUpperCase() &&
              theme.style === pairing.style;
            return (
              <button
                key={pairing.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyAdminThemePairing(pairing)}
                className={`group flex min-w-0 cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-start transition active:scale-[0.98] ${
                  active
                    ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]"
                    : "border-[var(--admin-line)] bg-[var(--admin-bg)]/45 hover:border-[var(--admin-accent-border)]"
                }`}
              >
                <span className="mt-0.5 flex shrink-0 items-center -space-x-1.5">
                  <span
                    className="h-7 w-7 rounded-full ring-2 ring-[var(--admin-card)]"
                    style={{ backgroundColor: pairing.accent }}
                  />
                  <span
                    className="h-7 w-7 rounded-full ring-2 ring-[var(--admin-card)]"
                    style={{ backgroundColor: pairing.sidebarColor }}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[var(--admin-ink)]">{tr(pairing.name)}</span>
                    <span className="shrink-0 rounded-full border border-[var(--admin-line)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--admin-muted)]">
                      {pairing.style}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-[var(--admin-muted)]">
                    {tr(pairing.description)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Responsive Split: Controls (Left) + Sticky Live Preview & Derived Shades (Right) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* LEFT COLUMN: Controls */}
        <div className="min-w-0 space-y-5 xl:col-span-7">
          {/* Accent Color Presets + Custom Picker & Hex Input */}
          <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]">
                  <Palette className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Accent Color")}</h2>
                  <p className="text-xs text-[var(--admin-muted)]">
                    {tr("Active: {name} ({hex})", {
                      name: ACCENT_NAMES[theme.accent] || tr("Custom"),
                      hex: theme.accent,
                    })}
                  </p>
                </div>
              </div>
              <span
                className="admin-mono shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: derived.base,
                  color: derived.ink,
                  border: `1px solid ${derived.border}`,
                }}
              >
                {derived.base}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
              {EXTENDED_ACCENT_PRESETS.map((preset) => {
                const selected = theme.accent.toUpperCase() === preset.hex.toUpperCase();
                const ink = contrastInk(preset.hex);
                const isWhite = preset.hex === "#FFFFFF";
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAdminAccent(preset.hex)}
                    className={`flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition active:scale-[0.97] ${
                      selected
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)]/35 hover:border-[var(--admin-accent-border)]"
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-full shadow-xs ${
                        isWhite ? "ring-1 ring-black/20" : "ring-1 ring-black/10"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="h-4 w-4" style={{ color: ink }} />}
                    </span>
                    <span className="w-full truncate text-[11px] font-bold text-[var(--admin-ink)]">
                      {tr(preset.name)}
                    </span>
                    <span className="admin-mono text-[10px] text-[var(--admin-muted)]">{preset.hex}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom Accent Picker + Hex Input */}
            <div className="mt-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label htmlFor="color-preset-accent-hex" className="block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("Custom Accent Color")}
                  </label>
                  <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                    {tr("Use the color picker or enter any 3- or 6-digit hex value.")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={theme.accent}
                    onChange={(e) => setAdminAccent(e.target.value, { debounceMs: 450, immediateDom: false })}
                    aria-label={tr("Custom accent color picker")}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1"
                  />
                  <input
                    id="color-preset-accent-hex"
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
                    aria-invalid={accentHexError}
                    className={`admin-mono h-11 w-32 rounded-xl border bg-[var(--admin-card)] px-3 text-sm font-bold uppercase text-[var(--admin-ink)] outline-none ${
                      accentHexError ? "border-rose-500" : "border-[var(--admin-line)]"
                    }`}
                  />
                </div>
              </div>
              {accentHexError && (
                <p className="mt-2 text-[11px] font-semibold text-rose-500">
                  {tr("Enter a valid hex color such as #2563EB or #D9F24B.")}
                </p>
              )}
            </div>
          </section>

          {/* Sidebar Color Presets + Custom Picker & Hex Input */}
          <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3.5">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Sidebar & Navigation Rail")}</h2>
                <p className="text-xs text-[var(--admin-muted)]">
                  {tr("Active: {name} ({hex})", {
                    name: SIDEBAR_NAMES[theme.sidebarColor] || tr("Custom"),
                    hex: theme.sidebarColor,
                  })}
                </p>
              </div>
              <span
                className="admin-mono shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold"
                style={{ backgroundColor: theme.sidebarColor, color: sidebarInk }}
              >
                {theme.sidebarColor}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {EXTENDED_SIDEBAR_PRESETS.map((preset) => {
                const selected = theme.sidebarColor.toUpperCase() === preset.hex.toUpperCase();
                const ink = contrastInk(preset.hex);
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAdminSidebarColor(preset.hex)}
                    className={`flex min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl border p-2.5 text-start transition active:scale-[0.97] ${
                      selected
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)]/35 hover:border-[var(--admin-accent-border)]"
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="h-3.5 w-3.5" style={{ color: ink }} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-bold text-[var(--admin-ink)]">
                        {tr(preset.name)}
                      </span>
                      <span className="admin-mono block truncate text-[10px] text-[var(--admin-muted)]">
                        {preset.hex}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label htmlFor="color-preset-sidebar-hex" className="block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("Custom Sidebar Color")}
                  </label>
                  <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                    {tr("Navigation labels and icons switch ink automatically for contrast.")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={theme.sidebarColor}
                    onChange={(e) => setAdminSidebarColor(e.target.value, { debounceMs: 450, immediateDom: false })}
                    aria-label={tr("Custom sidebar color picker")}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1"
                  />
                  <input
                    id="color-preset-sidebar-hex"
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
                    aria-invalid={sidebarHexError}
                    className={`admin-mono h-11 w-32 rounded-xl border bg-[var(--admin-card)] px-3 text-sm font-bold uppercase text-[var(--admin-ink)] outline-none ${
                      sidebarHexError ? "border-rose-500" : "border-[var(--admin-line)]"
                    }`}
                  />
                </div>
              </div>
              {sidebarHexError && (
                <p className="mt-2 text-[11px] font-semibold text-rose-500">
                  {tr("Enter a valid hex color such as #17171C.")}
                </p>
              )}
            </div>
          </section>

          {/* Page Background */}
          <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Page Background")}</h2>
                  <p className="text-xs text-[var(--admin-muted)]">
                    {theme.pageBgColor
                      ? tr("Active: {hex}", { hex: theme.pageBgColor })
                      : tr("Using the default background for the selected surface style.")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdminPageBgColor("")}
                className="admin-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{tr("Default")}</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {PAGE_BG_PRESETS.map((preset) => {
                const selected = theme.pageBgColor.toUpperCase() === preset.hex;
                const ink = contrastInk(preset.hex);
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAdminPageBgColor(preset.hex)}
                    className={`flex min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl border p-2.5 text-start transition active:scale-[0.97] ${
                      selected
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)]/35 hover:border-[var(--admin-accent-border)]"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ${
                        preset.hex === "#FFFFFF" ? "ring-black/20" : "ring-black/10"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="h-3.5 w-3.5" style={{ color: ink }} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-bold text-[var(--admin-ink)]">
                        {tr(preset.name)}
                      </span>
                      <span className="admin-mono block truncate text-[10px] text-[var(--admin-muted)]">
                        {preset.hex}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label htmlFor="color-preset-page-bg-hex" className="block text-xs font-bold text-[var(--admin-ink)]">
                    {tr("Custom page background color")}
                  </label>
                  <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                    {tr("Leave empty to use the default background.")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={theme.pageBgColor || "#F3EFE6"}
                    onChange={(e) => setAdminPageBgColor(e.target.value, { debounceMs: 450, immediateDom: false })}
                    aria-label={tr("Custom page background color picker")}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1"
                  />
                  <input
                    id="color-preset-page-bg-hex"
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
                    aria-invalid={pageBgHexError}
                    className={`admin-mono h-11 w-32 rounded-xl border bg-[var(--admin-card)] px-3 text-sm font-bold uppercase text-[var(--admin-ink)] outline-none ${
                      pageBgHexError ? "border-rose-500" : "border-[var(--admin-line)]"
                    }`}
                  />
                </div>
              </div>
              {pageBgHexError && (
                <p className="mt-2 text-[11px] font-semibold text-rose-500">
                  {tr("Enter a valid hex color such as #F3EFE6.")}
                </p>
              )}
            </div>
          </section>

          {/* Surface Style & Mode */}
          <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3.5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Surface Style & Mode")}</h2>
              </div>
              <div className="inline-flex rounded-xl border border-[var(--admin-line)] p-0.5">
                <button
                  type="button"
                  onClick={() => setAdminMode("light")}
                  aria-pressed={theme.mode === "light"}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    theme.mode === "light"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  <span>{tr("Light")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminMode("night")}
                  aria-pressed={theme.mode === "night"}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    theme.mode === "night"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  <span>{tr("Night")}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  { id: "light" as AdminStyle, label: tr("Light"), desc: tr("Warm paper cards") },
                  { id: "solid" as AdminStyle, label: tr("Solid"), desc: tr("Accent-tinted wash") },
                  { id: "glass" as AdminStyle, label: tr("Glass"), desc: tr("Liquid frosted chrome") },
                  { id: "night" as AdminStyle, label: tr("Night"), desc: tr("Deep slate dark") },
                ] as const
              ).map((option) => {
                const active = theme.style === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAdminStyle(option.id)}
                    className={`admin-theme-preview admin-theme-preview-${option.id} relative cursor-pointer !p-2.5 ${
                      active ? "is-selected" : ""
                    }`}
                  >
                    {active && (
                      <span className="admin-theme-check" aria-hidden>
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                    <span className="admin-theme-preview-art" aria-hidden />
                    <span className="mt-1 text-xs font-bold">{option.label}</span>
                    <span className="text-[10px] opacity-70">{option.desc}</span>
                  </button>
                );
              })}
            </div>

            {theme.style === "glass" && (
              <div className="mt-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5">
                <label className="block text-xs font-bold text-[var(--admin-ink)]">
                  <span className="flex items-center justify-between gap-2">
                    <span>{tr("Liquid Glass Transparency")}</span>
                    <span className="admin-mono tabular-nums text-[var(--admin-accent-strong)]">
                      {Math.round((1 - theme.glassAlpha) * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={8}
                    max={72}
                    value={Math.round((1 - theme.glassAlpha) * 100)}
                    onChange={(e) => setAdminGlassAlpha(1 - Number(e.target.value) / 100)}
                    className="mt-2.5 w-full cursor-pointer accent-[var(--admin-accent)]"
                  />
                </label>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Sticky Live Preview, Derived Shades & Contrast Verification */}
        <div className="min-w-0 space-y-5 xl:sticky xl:top-5 xl:col-span-5">
          {/* Interactive Live Surface Preview */}
          <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[var(--admin-ink)]">
              {isCustomer ? tr("Live Surface Preview") : tr("Live Admin Surface Preview")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
              {tr("Hover and press controls below to verify live CSS variables with zero reload.")}
            </p>

            <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3.5">
              <div className="flex flex-col gap-3 sm:flex-row">
                {/* Mini Sidebar Preview */}
                <div
                  className="flex shrink-0 items-center justify-between gap-2 rounded-2xl p-2.5 sm:w-14 sm:flex-col sm:justify-start"
                  style={{ backgroundColor: "var(--admin-dark)", color: "var(--admin-dark-ink)" }}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--admin-accent)] text-xs font-black text-[var(--admin-accent-ink)]">
                    {isCustomer ? "C" : "A"}
                  </span>
                  <div className="flex items-center gap-1.5 sm:flex-col">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--admin-accent)]" />
                    <span className="h-2.5 w-2.5 rounded-full opacity-40" style={{ backgroundColor: "currentColor" }} />
                    <span className="h-2.5 w-2.5 rounded-full opacity-40" style={{ backgroundColor: "currentColor" }} />
                  </div>
                </div>

                {/* Mini Content Card Preview */}
                <div className="min-w-0 flex-1 space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--admin-ink)]">{tr("Orders Overview")}</span>
                    <span className="admin-accent-badge rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums">
                      +18.4%
                    </span>
                  </div>

                  {/* Interactive CTA Buttons showcasing Base, Hover, Active, Glow */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="admin-btn admin-accent-btn inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-xs font-bold"
                    >
                      {tr("Primary Action")}
                    </button>
                    <span
                      className="inline-flex h-9 items-center rounded-full px-3 text-xs font-bold"
                      style={{
                        backgroundColor: "var(--admin-accent-hover)",
                        color: "var(--admin-accent-hover-ink)",
                      }}
                    >
                      {tr("Hover")}
                    </span>
                    <span
                      className="inline-flex h-9 items-center rounded-full px-3 text-xs font-bold"
                      style={{
                        backgroundColor: "var(--admin-accent-active)",
                        color: "var(--admin-accent-active-ink)",
                      }}
                    >
                      {tr("Active")}
                    </span>
                  </div>

                  {/* Focus Ring & Border + Accent Link + Glow */}
                  <div
                    className="rounded-xl border p-2.5 text-xs"
                    style={{
                      borderColor: "var(--admin-accent-border)",
                      backgroundColor: "var(--admin-accent-soft)",
                      boxShadow: "0 10px 24px -10px var(--admin-accent-glow)",
                    }}
                  >
                    <span className="font-bold" style={{ color: "var(--admin-accent-strong)" }}>
                      {tr("Highlighted surface & readable accent text")}
                    </span>
                    <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                      {tr("Border, soft fill, and glow derive automatically from your chosen hue.")}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Contrast Verification Card */}
          <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--admin-success)]" />
              <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("WCAG Contrast Guard")}</h2>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-1">
              {[
                {
                  label: tr("Button Text on Accent"),
                  ratio: derived.inkContrast,
                  bg: derived.base,
                  fg: derived.ink,
                },
                {
                  label: tr("Accent Text on Card"),
                  ratio: derived.strongContrast,
                  bg: theme.mode === "night" ? "#191C25" : "#FFFFFF",
                  fg: derived.strong,
                },
                {
                  label: tr("Sidebar Text on Rail"),
                  ratio: sidebarContrast,
                  bg: theme.sidebarColor,
                  fg: sidebarInk,
                },
              ].map((row) => {
                const grade = contrastGrade(row.ratio);
                return (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-black/10 text-xs font-extrabold"
                        style={{ backgroundColor: row.bg, color: row.fg }}
                      >
                        Aa
                      </span>
                      <span className="truncate text-xs font-semibold text-[var(--admin-ink)]">{row.label}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="admin-mono text-xs font-bold tabular-nums text-[var(--admin-ink)]">
                        {row.ratio.toFixed(1)}:1
                      </span>
                      <span
                        className={`admin-status-pill rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          grade === "Check" ? "admin-status-warning" : "admin-status-success"
                        }`}
                      >
                        {grade}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Derived CSS Variables & Copyable Shades */}
          <section className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Derived CSS Variables")}</h2>
            <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
              {tr("All hover, active, border, soft tint, and glow shades compute automatically.")}
            </p>
            <div className="mt-3 space-y-2">
              {shadeTokens.map((token) => (
                <div
                  key={token.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-7 w-7 shrink-0 rounded-lg border border-black/15"
                      style={{ background: token.value }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[var(--admin-ink)]">{token.label}</div>
                      <div className="admin-mono truncate text-[10px] text-[var(--admin-muted)]">
                        {token.varName}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyValue(token.key, token.value)}
                    className="admin-mono inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-line)] px-2 py-1 text-[10px] font-semibold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                    title={tr("Copy value")}
                  >
                    <span className="max-w-[110px] truncate">{token.value}</span>
                    {copiedToken === token.key ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3 opacity-60" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
