import { apiClient } from "@/lib/api-client";

export type AdminStyle = "light" | "solid" | "glass" | "night";
export type AdminMode = "light" | "night";
export type AdminSurface = "solid" | "glass";
export type AdminFx = "full" | "balanced" | "lite";
export type AdminFxMode = "auto" | AdminFx;
export type AdminThemeSyncStatus = "idle" | "saving" | "saved" | "error";

export const ADMIN_FX_MODES: AdminFxMode[] = ["auto", "full", "balanced", "lite"];

export const DEFAULT_ADMIN_ACCENT = "#D9F24B";
export const DEFAULT_ADMIN_SIDEBAR = "#17171C";
export const DEFAULT_ADMIN_STYLE: AdminStyle = "light";
export const DEFAULT_ADMIN_GLASS_ALPHA = 0.62;
export const DEFAULT_ADMIN_PAGE_BG = "";

export function isAdminFx(value: unknown): value is AdminFx {
  return value === "full" || value === "balanced" || value === "lite";
}

export function isAdminStyle(value: unknown): value is AdminStyle {
  return value === "light" || value === "solid" || value === "glass" || value === "night";
}

let themeEventRaf = 0;
function scheduleThemeEvent() {
  if (typeof window === "undefined") return;
  if (themeEventRaf) return;
  themeEventRaf = window.requestAnimationFrame(() => {
    themeEventRaf = 0;
    window.dispatchEvent(new Event("admin-theme"));
  });
}

/** Apply the animation quality tier to <html> and the admin portal. */
export function applyFxTier(fx: AdminFx) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-admin-fx", fx);
  document.querySelector(".admin-portal")?.setAttribute("data-admin-fx", fx);
  scheduleThemeEvent();
}

export const ACCENT_PRESETS = ["#D9F24B", "#7DD3FC", "#86EFAC", "#FBBF24", "#FB923C", "#C4B5FD", "#FFFFFF"] as const;

export const EXTENDED_ACCENT_PRESETS = [
  { hex: "#D9F24B", name: "Lime", group: "Core" },
  { hex: "#7DD3FC", name: "Sky", group: "Core" },
  { hex: "#86EFAC", name: "Mint", group: "Core" },
  { hex: "#FBBF24", name: "Amber", group: "Core" },
  { hex: "#FB923C", name: "Orange", group: "Core" },
  { hex: "#C4B5FD", name: "Lilac", group: "Core" },
  { hex: "#FFFFFF", name: "White", group: "Core" },
  { hex: "#2563EB", name: "Cobalt", group: "Vibrant" },
  { hex: "#10B981", name: "Emerald", group: "Vibrant" },
  { hex: "#F43F5E", name: "Rose", group: "Vibrant" },
  { hex: "#6366F1", name: "Indigo", group: "Vibrant" },
  { hex: "#14B8A6", name: "Teal", group: "Vibrant" },
  { hex: "#E11D48", name: "Crimson", group: "Vibrant" },
  { hex: "#EAB308", name: "Gold", group: "Vibrant" },
] as const;

export const ACCENT_NAMES: Record<string, string> = Object.fromEntries(
  EXTENDED_ACCENT_PRESETS.map((p) => [p.hex, p.name])
);

export const SIDEBAR_PRESETS = ["#17171C", "#1F2937", "#3F2A1D", "#1E3A34", "#312E81", "#4C1D24"] as const;

export const EXTENDED_SIDEBAR_PRESETS = [
  { hex: "#17171C", name: "Ink" },
  { hex: "#1F2937", name: "Slate" },
  { hex: "#3F2A1D", name: "Cocoa" },
  { hex: "#1E3A34", name: "Pine" },
  { hex: "#312E81", name: "Indigo" },
  { hex: "#4C1D24", name: "Wine" },
  { hex: "#0F172A", name: "Midnight" },
  { hex: "#18181B", name: "Graphite" },
  { hex: "#134E4A", name: "Deep Teal" },
  { hex: "#3B0764", name: "Plum" },
] as const;

export const SIDEBAR_NAMES: Record<string, string> = Object.fromEntries(
  EXTENDED_SIDEBAR_PRESETS.map((p) => [p.hex, p.name])
);

export const CURATED_THEME_PAIRINGS: ReadonlyArray<{
  id: string;
  name: string;
  description: string;
  accent: string;
  sidebarColor: string;
  style: AdminStyle;
  glassAlpha?: number;
}> = [
  {
    id: "acid-studio",
    name: "Acid Studio",
    description: "Signature lime accent with ink sidebar on warm light paper.",
    accent: "#D9F24B",
    sidebarColor: "#17171C",
    style: "light",
  },
  {
    id: "midnight-cobalt",
    name: "Midnight Cobalt",
    description: "Crisp cobalt accent over deep night canvas for low-glare work.",
    accent: "#2563EB",
    sidebarColor: "#0F172A",
    style: "night",
  },
  {
    id: "nordic-glass",
    name: "Nordic Glass",
    description: "Translucent liquid glass chrome paired with sky blue highlights.",
    accent: "#7DD3FC",
    sidebarColor: "#1F2937",
    style: "glass",
    glassAlpha: 0.6,
  },
  {
    id: "emerald-ledger",
    name: "Emerald Ledger",
    description: "Clean emerald highlights anchored by a deep pine rail.",
    accent: "#10B981",
    sidebarColor: "#1E3A34",
    style: "light",
  },
  {
    id: "obsidian-ember",
    name: "Obsidian Ember",
    description: "High-contrast warm orange on dark graphite for evening ops.",
    accent: "#FB923C",
    sidebarColor: "#18181B",
    style: "night",
  },
  {
    id: "solid-violet",
    name: "Solid Indigo",
    description: "Tinted workspace canvas with soft lilac highlights and deep indigo rail.",
    accent: "#C4B5FD",
    sidebarColor: "#312E81",
    style: "solid",
  },
];

/** Normalize user input (`#abc`, `d9f24b`, `#D9F24B`) into `#RRGGBB` or null if invalid. */
export function normalizeAdminHex(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim().replace(/^#/, "");
  if (/^[0-9A-Fa-f]{6}$/.test(raw)) return `#${raw.toUpperCase()}`;
  if (/^[0-9A-Fa-f]{3}$/.test(raw)) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`.toUpperCase();
  }
  return null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return [217, 242, 75];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

/** WCAG 2.1 relative luminance (0..1). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.1 contrast ratio between two hex colors (1..21). */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Choose `#17171C` or `#FFFFFF` maximizing WCAG 2.1 contrast ratio (always >= 4.5:1). */
export function contrastInk(hex: string): "#17171C" | "#FFFFFF" {
  const darkRatio = contrastRatio(hex, "#17171C");
  const lightRatio = contrastRatio(hex, "#FFFFFF");
  return darkRatio >= lightRatio ? "#17171C" : "#FFFFFF";
}

export function softenAccentForNight(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (channel: number) => Math.round(channel * 0.84 + 195 * 0.16);
  return rgbToHex(mix(r), mix(g), mix(b));
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(r1 * w + r2 * (1 - w), g1 * w + g2 * (1 - w), b1 * w + b2 * (1 - w));
}

/** Adjust foreground hex toward target pole until WCAG contrast >= minRatio on surfaceHex. */
export function ensureReadableOnSurface(hex: string, surfaceHex: string, minRatio = 4.5): string {
  if (contrastRatio(hex, surfaceHex) >= minRatio) return hex.toUpperCase();
  const surfaceLum = relativeLuminance(surfaceHex);
  const pole = surfaceLum > 0.45 ? "#14171F" : "#FFFFFF";
  let low = 0;
  let high = 1;
  let best = pole;
  for (let i = 0; i < 10; i += 1) {
    const mid = (low + high) / 2;
    const candidate = mixHex(hex, pole, mid);
    if (contrastRatio(candidate, surfaceHex) >= minRatio) {
      best = candidate;
      low = mid;
    } else {
      high = mid;
    }
  }
  return best;
}

export interface DerivedAccentPalette {
  base: string;
  rgb: string;
  ink: "#17171C" | "#FFFFFF";
  hover: string;
  hoverInk: "#17171C" | "#FFFFFF";
  active: string;
  activeInk: "#17171C" | "#FFFFFF";
  strong: string;
  border: string;
  soft: string;
  glow: string;
  isLightAccent: boolean;
  inkContrast: number;
  strongContrast: number;
}

export function deriveAccentPalette(hex: string, mode: AdminMode = "light"): DerivedAccentPalette {
  const normalized = normalizeAdminHex(hex) || DEFAULT_ADMIN_ACCENT;
  const base = mode === "night" ? softenAccentForNight(normalized) : normalized;
  const [r, g, b] = hexToRgb(base);
  const lum = relativeLuminance(base);
  const luma255 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const isLightAccent = mode !== "night" && luma255 > 230;

  // Very dark colors brighten on hover/active; light & mid colors deepen on hover/active
  const veryDark = lum < 0.08;
  const hover = veryDark
    ? mixHex(base, "#FFFFFF", 0.86)
    : mode === "night"
      ? mixHex(base, "#FFFFFF", 0.88)
      : mixHex(base, "#14171F", 0.88);
  const active = veryDark
    ? mixHex(base, "#FFFFFF", 0.76)
    : mode === "night"
      ? mixHex(base, "#FFFFFF", 0.78)
      : mixHex(base, "#14171F", 0.78);

  const ink = contrastInk(base);
  const hoverInk = contrastInk(hover);
  const activeInk = contrastInk(active);

  const cardSurface = mode === "night" ? "#191C25" : "#FFFFFF";
  const strong = ensureReadableOnSurface(base, cardSurface, 4.5);

  const border = isLightAccent
    ? "rgba(23, 23, 28, 0.34)"
    : `rgba(${r}, ${g}, ${b}, ${mode === "night" ? 0.52 : 0.48})`;

  return {
    base,
    rgb: `${r}, ${g}, ${b}`,
    ink,
    hover,
    hoverInk,
    active,
    activeInk,
    strong,
    border,
    soft: `rgba(${r}, ${g}, ${b}, ${mode === "night" ? 0.18 : 0.16})`,
    glow: `rgba(${r}, ${g}, ${b}, ${mode === "night" ? 0.30 : 0.36})`,
    isLightAccent,
    inkContrast: Number(contrastRatio(base, ink).toFixed(2)),
    strongContrast: Number(contrastRatio(strong, cardSurface).toFixed(2)),
  };
}

export function applyAccentVars(hex: string, mode: AdminMode = "light", options?: { silent?: boolean }) {
  if (typeof document === "undefined") return;
  const palette = deriveAccentPalette(hex, mode);
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    el.style.setProperty("--admin-accent", palette.base);
    el.style.setProperty("--admin-accent-rgb", palette.rgb);
    el.style.setProperty("--admin-accent-ink", palette.ink);
    el.style.setProperty("--admin-accent-hover", palette.hover);
    el.style.setProperty("--admin-accent-hover-ink", palette.hoverInk);
    el.style.setProperty("--admin-accent-active", palette.active);
    el.style.setProperty("--admin-accent-active-ink", palette.activeInk);
    el.style.setProperty("--admin-accent-border", palette.border);
    el.style.setProperty("--admin-accent-strong", palette.strong);
    el.style.setProperty("--admin-accent-soft", palette.soft);
    el.style.setProperty("--admin-accent-glow", palette.glow);
    if (palette.isLightAccent) el.setAttribute("data-admin-accent-light", "true");
    else el.removeAttribute("data-admin-accent-light");
  }
  if (!options?.silent) scheduleThemeEvent();
}

export function applySidebarVars(hex: string, options?: { silent?: boolean }) {
  if (typeof document === "undefined") return;
  const clean = normalizeAdminHex(hex) || DEFAULT_ADMIN_SIDEBAR;
  const [r, g, b] = hexToRgb(clean);
  const ink = contrastInk(clean);
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    el.style.setProperty("--admin-dark", clean);
    el.style.setProperty("--admin-dark-rgb", `${r}, ${g}, ${b}`);
    el.style.setProperty("--admin-dark-ink", ink);
  }
  if (!options?.silent) scheduleThemeEvent();
}

export function applySurfaceVars(surface: AdminSurface, mode: AdminMode, style: AdminStyle, options?: { silent?: boolean }) {
  if (typeof document === "undefined") return;
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    el.setAttribute("data-admin-surface", surface);
    el.setAttribute("data-admin-mode", mode);
    el.setAttribute("data-admin-style", style);
  }
  if (!options?.silent) scheduleThemeEvent();
}

export function applyPageBgVars(color: string, options?: { silent?: boolean }) {
  if (typeof document === "undefined") return;
  const clean = normalizeAdminHex(color) || "";
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    if (clean) {
      el.style.setProperty("--admin-bg", clean);
      el.setAttribute("data-admin-page-bg", "1");
    } else {
      el.style.removeProperty("--admin-bg");
      el.removeAttribute("data-admin-page-bg");
    }
  }
  if (!options?.silent) scheduleThemeEvent();
}

export function applyGlassAlphaVar(alpha: number) {
  if (typeof document === "undefined") return;
  const clamped = Math.min(0.92, Math.max(0.28, alpha));
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    el.style.setProperty("--admin-glass-alpha", String(clamped));
  }
}

/* ==========================================================================
   EXTERNAL THEME STORE (Zero full-app / shell re-renders on color changes)
   ========================================================================== */

export interface AdminThemeState {
  accent: string;
  sidebarColor: string;
  style: AdminStyle;
  mode: AdminMode;
  surface: AdminSurface;
  glassAlpha: number;
  pageBgColor: string;
  syncStatus: AdminThemeSyncStatus;
}

export interface AdminThemeServerPayload {
  accent?: string | null;
  sidebar_color?: string | null;
  style?: string | null;
  glass_alpha?: number | null;
  page_bg_color?: string | null;
}

const DEFAULT_THEME_STATE: AdminThemeState = {
  accent: DEFAULT_ADMIN_ACCENT,
  sidebarColor: DEFAULT_ADMIN_SIDEBAR,
  style: DEFAULT_ADMIN_STYLE,
  mode: "light",
  surface: "solid",
  glassAlpha: DEFAULT_ADMIN_GLASS_ALPHA,
  pageBgColor: DEFAULT_ADMIN_PAGE_BG,
  syncStatus: "idle",
};

let themeState: AdminThemeState = DEFAULT_THEME_STATE;
const storeListeners = new Set<() => void>();
let localHydrated = false;
let lastServerUserId: number | string | null = null;
let serverHydrated = false;
let hasLocalMutation = false;
let persistTimer: number | null = null;
let savedBadgeTimer: number | null = null;
let pendingDomRaf = 0;

function emitStore() {
  for (const listener of Array.from(storeListeners)) {
    listener();
  }
}

function writeLocalStorage(next: AdminThemeState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem("admin-accent", next.accent);
    window.localStorage.setItem("admin-sidebar-color", next.sidebarColor);
    window.localStorage.setItem("admin-style", next.style);
    window.localStorage.setItem("admin-surface", next.surface);
    window.localStorage.setItem("admin-mode", next.mode);
    window.localStorage.setItem("admin-glass-alpha", String(next.glassAlpha));
    window.localStorage.setItem("admin-page-bg", next.pageBgColor);
  } catch {
    // storage unavailable
  }
}

function applyAllDomVars(next: AdminThemeState) {
  applySurfaceVars(next.surface, next.mode, next.style, { silent: true });
  applyAccentVars(next.accent, next.mode, { silent: true });
  applySidebarVars(next.sidebarColor, { silent: true });
  applyPageBgVars(next.pageBgColor, { silent: true });
  applyGlassAlphaVar(next.glassAlpha);
  scheduleThemeEvent();
}

function scheduleDomApply(next: AdminThemeState) {
  if (typeof window === "undefined") return;
  if (pendingDomRaf) window.cancelAnimationFrame(pendingDomRaf);
  pendingDomRaf = window.requestAnimationFrame(() => {
    pendingDomRaf = 0;
    applyAllDomVars(next);
  });
}

export async function persistAdminThemeNow(stateOverride?: AdminThemeState): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (persistTimer !== null) {
    window.clearTimeout(persistTimer);
    persistTimer = null;
  }
  const snap = stateOverride || themeState;

  // Outside /admin/* (e.g. Customer Portal), persist cleanly to localStorage only
  // so non-admin users never hit 403 on PUT /admin/settings or overwrite store defaults.
  if (!window.location.pathname.startsWith("/admin")) {
    writeLocalStorage(snap);
    themeState = { ...themeState, syncStatus: "saved" };
    emitStore();
    if (savedBadgeTimer !== null) window.clearTimeout(savedBadgeTimer);
    savedBadgeTimer = window.setTimeout(() => {
      savedBadgeTimer = null;
      if (themeState.syncStatus === "saved") {
        themeState = { ...themeState, syncStatus: "idle" };
        emitStore();
      }
    }, 2000);
    return true;
  }

  themeState = { ...themeState, syncStatus: "saving" };
  emitStore();

  try {
    await apiClient.put(
      "/admin/settings",
      {
        settings: {
          admin_accent_color: snap.accent,
          admin_sidebar_color: snap.sidebarColor,
          admin_theme_style: snap.style,
          admin_glass_alpha: Number(snap.glassAlpha.toFixed(2)),
          admin_page_bg_color: snap.pageBgColor,
        },
      },
      { silentError: true } as object
    );
    themeState = { ...themeState, syncStatus: "saved" };
    emitStore();
    window.dispatchEvent(new CustomEvent("site-page-bg", { detail: snap.pageBgColor }));
    if (savedBadgeTimer !== null) window.clearTimeout(savedBadgeTimer);
    savedBadgeTimer = window.setTimeout(() => {
      savedBadgeTimer = null;
      if (themeState.syncStatus === "saved") {
        themeState = { ...themeState, syncStatus: "idle" };
        emitStore();
      }
    }, 2400);
    return true;
  } catch {
    themeState = { ...themeState, syncStatus: "error" };
    emitStore();
    return false;
  }
}

function schedulePersist(delayMs: number) {
  if (typeof window === "undefined") return;
  if (persistTimer !== null) window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    void persistAdminThemeNow();
  }, delayMs);
}

export function getAdminThemeSnapshot(): AdminThemeState {
  return themeState;
}

export function getAdminThemeServerSnapshot(): AdminThemeState {
  return DEFAULT_THEME_STATE;
}

export function subscribeAdminTheme(listener: () => void): () => void {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

/** Hydrate from localStorage synchronously on mount, then reconcile with server bootstrap payload. */
export function hydrateAdminTheme(serverTheme?: AdminThemeServerPayload | null, userId?: number | string | null) {
  if (typeof window === "undefined") return;

  if (userId !== undefined && userId !== null && userId !== lastServerUserId) {
    lastServerUserId = userId;
    serverHydrated = false;
    hasLocalMutation = false;
  }

  if (!localHydrated) {
    localHydrated = true;
    try {
      const storedStyleRaw = window.localStorage.getItem("admin-style");
      const storedModeRaw = window.localStorage.getItem("admin-mode");
      const storedSurfRaw = window.localStorage.getItem("admin-surface");
      const resolvedStyle: AdminStyle = isAdminStyle(storedStyleRaw)
        ? storedStyleRaw
        : storedModeRaw === "night"
          ? "night"
          : storedSurfRaw === "glass"
            ? "glass"
            : DEFAULT_ADMIN_STYLE;
      const resolvedMode: AdminMode = resolvedStyle === "night" ? "night" : "light";
      const resolvedSurf: AdminSurface = resolvedStyle === "glass" ? "glass" : "solid";
      const resolvedAccent = normalizeAdminHex(window.localStorage.getItem("admin-accent")) || DEFAULT_ADMIN_ACCENT;
      const resolvedSidebar = normalizeAdminHex(window.localStorage.getItem("admin-sidebar-color")) || DEFAULT_ADMIN_SIDEBAR;
      const parsedGlass = Number(window.localStorage.getItem("admin-glass-alpha"));
      const resolvedGlass = Number.isFinite(parsedGlass) && parsedGlass > 0
        ? Math.min(0.92, Math.max(0.28, parsedGlass))
        : DEFAULT_ADMIN_GLASS_ALPHA;
      const resolvedPageBg = normalizeAdminHex(window.localStorage.getItem("admin-page-bg")) || DEFAULT_ADMIN_PAGE_BG;

      themeState = {
        accent: resolvedAccent,
        sidebarColor: resolvedSidebar,
        style: resolvedStyle,
        mode: resolvedMode,
        surface: resolvedSurf,
        glassAlpha: resolvedGlass,
        pageBgColor: resolvedPageBg,
        syncStatus: themeState.syncStatus,
      };
      applyAllDomVars(themeState);
      emitStore();
    } catch {
      // ignore localStorage failures
    }
  } else {
    // Re-sync attributes & CSS variables when a new .admin-portal root mounts across route groups
    applyAllDomVars(themeState);
  }

  // Reconcile from persisted server settings (survives refresh, cleared storage, and re-login).
  if (serverTheme && !serverHydrated && !hasLocalMutation) {
    serverHydrated = true;
    const nextAccent = normalizeAdminHex(serverTheme.accent) || themeState.accent;
    const nextSidebar = normalizeAdminHex(serverTheme.sidebar_color) || themeState.sidebarColor;
    const nextStyle: AdminStyle = isAdminStyle(serverTheme.style) ? serverTheme.style : themeState.style;
    const nextMode: AdminMode = nextStyle === "night" ? "night" : "light";
    const nextSurf: AdminSurface = nextStyle === "glass" ? "glass" : "solid";
    const rawAlpha = Number(serverTheme.glass_alpha);
    const nextAlpha = Number.isFinite(rawAlpha) && rawAlpha >= 0.28 && rawAlpha <= 0.92
      ? rawAlpha
      : themeState.glassAlpha;
    const nextPageBg =
      serverTheme.page_bg_color === undefined
        ? themeState.pageBgColor
        : normalizeAdminHex(serverTheme.page_bg_color) || DEFAULT_ADMIN_PAGE_BG;

    const changed =
      nextAccent !== themeState.accent ||
      nextSidebar !== themeState.sidebarColor ||
      nextStyle !== themeState.style ||
      Math.abs(nextAlpha - themeState.glassAlpha) > 0.001 ||
      nextPageBg !== themeState.pageBgColor;

    if (changed) {
      themeState = {
        accent: nextAccent,
        sidebarColor: nextSidebar,
        style: nextStyle,
        mode: nextMode,
        surface: nextSurf,
        glassAlpha: nextAlpha,
        pageBgColor: nextPageBg,
        syncStatus: "idle",
      };
      writeLocalStorage(themeState);
      applyAllDomVars(themeState);
      emitStore();
    }
  }
}

export function setAdminAccent(hex: string, options?: { debounceMs?: number; immediateDom?: boolean }) {
  const normalized = normalizeAdminHex(hex);
  if (!normalized) return;
  hasLocalMutation = true;
  const next: AdminThemeState = { ...themeState, accent: normalized };
  themeState = next;
  writeLocalStorage(next);
  if (options?.immediateDom === false) {
    scheduleDomApply(next);
  } else {
    applyAccentVars(next.accent, next.mode);
  }
  emitStore();
  schedulePersist(options?.debounceMs ?? 150);
}

export function setAdminSidebarColor(hex: string, options?: { debounceMs?: number; immediateDom?: boolean }) {
  const normalized = normalizeAdminHex(hex);
  if (!normalized) return;
  hasLocalMutation = true;
  const next: AdminThemeState = { ...themeState, sidebarColor: normalized };
  themeState = next;
  writeLocalStorage(next);
  if (options?.immediateDom === false) {
    scheduleDomApply(next);
  } else {
    applySidebarVars(next.sidebarColor);
  }
  emitStore();
  schedulePersist(options?.debounceMs ?? 150);
}

export function setAdminStyle(style: AdminStyle, options?: { debounceMs?: number }) {
  hasLocalMutation = true;
  const surface: AdminSurface = style === "glass" ? "glass" : "solid";
  const mode: AdminMode = style === "night" ? "night" : "light";
  const next: AdminThemeState = { ...themeState, style, surface, mode };
  themeState = next;
  writeLocalStorage(next);
  applySurfaceVars(surface, mode, style, { silent: true });
  applyAccentVars(next.accent, mode);
  emitStore();
  schedulePersist(options?.debounceMs ?? 150);
}

export function setAdminMode(mode: AdminMode) {
  if (mode === "night") setAdminStyle("night");
  else setAdminStyle(themeState.style === "night" ? "light" : themeState.style);
}

export function setAdminPageBgColor(color: string, options?: { debounceMs?: number; immediateDom?: boolean }) {
  const normalized = color.trim() === "" ? "" : normalizeAdminHex(color);
  if (normalized === null) return;
  hasLocalMutation = true;
  const next: AdminThemeState = { ...themeState, pageBgColor: normalized };
  themeState = next;
  writeLocalStorage(next);
  if (options?.immediateDom === false) {
    scheduleDomApply(next);
  } else {
    applyPageBgVars(next.pageBgColor);
  }
  emitStore();
  schedulePersist(options?.debounceMs ?? 150);
}

export function setAdminGlassAlpha(alpha: number, options?: { debounceMs?: number }) {
  const clamped = Math.min(0.92, Math.max(0.28, Number(alpha.toFixed(2))));
  hasLocalMutation = true;
  const next: AdminThemeState = { ...themeState, glassAlpha: clamped };
  themeState = next;
  writeLocalStorage(next);
  applyGlassAlphaVar(clamped);
  emitStore();
  schedulePersist(options?.debounceMs ?? 450);
}

export function applyAdminThemePairing(pairing: {
  accent: string;
  sidebarColor: string;
  style: AdminStyle;
  glassAlpha?: number;
  pageBgColor?: string;
}) {
  const accent = normalizeAdminHex(pairing.accent) || DEFAULT_ADMIN_ACCENT;
  const sidebarColor = normalizeAdminHex(pairing.sidebarColor) || DEFAULT_ADMIN_SIDEBAR;
  const style = pairing.style;
  const surface: AdminSurface = style === "glass" ? "glass" : "solid";
  const mode: AdminMode = style === "night" ? "night" : "light";
  const glassAlpha =
    pairing.glassAlpha !== undefined
      ? Math.min(0.92, Math.max(0.28, pairing.glassAlpha))
      : themeState.glassAlpha;
  const pageBgColor =
    pairing.pageBgColor !== undefined
      ? normalizeAdminHex(pairing.pageBgColor) || DEFAULT_ADMIN_PAGE_BG
      : themeState.pageBgColor;
  hasLocalMutation = true;
  const next: AdminThemeState = {
    accent,
    sidebarColor,
    style,
    mode,
    surface,
    glassAlpha,
    pageBgColor,
    syncStatus: themeState.syncStatus,
  };
  themeState = next;
  writeLocalStorage(next);
  applyAllDomVars(next);
  emitStore();
  schedulePersist(150);
}

export function resetAdminTheme() {
  applyAdminThemePairing({
    accent: DEFAULT_ADMIN_ACCENT,
    sidebarColor: DEFAULT_ADMIN_SIDEBAR,
    style: DEFAULT_ADMIN_STYLE,
    glassAlpha: DEFAULT_ADMIN_GLASS_ALPHA,
    pageBgColor: DEFAULT_ADMIN_PAGE_BG,
  });
}

export const ADMIN_PREPAINT_SCRIPT = `
(function(){
  try {
    var d = document.documentElement;
    var rawAccent = localStorage.getItem('admin-accent');
    var accent = (rawAccent && /^#[0-9A-Fa-f]{6}$/.test(rawAccent)) ? rawAccent.toUpperCase() : '#D9F24B';
    var rawSide = localStorage.getItem('admin-sidebar-color');
    var side = (rawSide && /^#[0-9A-Fa-f]{6}$/.test(rawSide)) ? rawSide.toUpperCase() : '#17171C';
    var rawStyle = localStorage.getItem('admin-style');
    var rawMode = localStorage.getItem('admin-mode');
    var rawSurf = localStorage.getItem('admin-surface');
    var style = (rawStyle==='light'||rawStyle==='solid'||rawStyle==='glass'||rawStyle==='night')
      ? rawStyle : (rawMode==='night' ? 'night' : (rawSurf==='glass' ? 'glass' : 'light'));
    var mode = style === 'night' ? 'night' : 'light';
    var surf = style === 'glass' ? 'glass' : 'solid';
    var rawAlpha = localStorage.getItem('admin-glass-alpha');
    var alpha = rawAlpha ? Math.min(0.92, Math.max(0.28, Number(rawAlpha))) : 0.62;
    if (!isFinite(alpha)) alpha = 0.62;
    var rawPageBg = localStorage.getItem('admin-page-bg');
    var pageBg = (rawPageBg && /^#[0-9A-Fa-f]{6}$/.test(rawPageBg)) ? rawPageBg.toUpperCase() : '';
    function rgb(h){ return [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)]; }
    function hex(c){ return '#'+c.map(function(n){ return Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0'); }).join('').toUpperCase(); }
    function mix(h1,h2,w){ var a=rgb(h1),b=rgb(h2); return hex([a[0]*w+b[0]*(1-w), a[1]*w+b[1]*(1-w), a[2]*w+b[2]*(1-w)]); }
    function lum(h){ var c=rgb(h).map(function(v){ var s=v/255; return s<=0.03928 ? s/12.92 : Math.pow((s+0.055)/1.055,2.4); }); return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]; }
    function cr(a,b){ var l1=lum(a),l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); }
    function ink(h){ return cr(h,'#17171C') >= cr(h,'#FFFFFF') ? '#17171C' : '#FFFFFF'; }
    var eff = accent;
    if (mode === 'night') {
      var ac = rgb(accent);
      eff = hex([ac[0]*0.84+195*0.16, ac[1]*0.84+195*0.16, ac[2]*0.84+195*0.16]);
    }
    var ec = rgb(eff);
    var sc = rgb(side);
    var effLum = lum(eff);
    var veryDark = effLum < 0.08;
    var hover = veryDark ? mix(eff,'#FFFFFF',0.86) : (mode==='night' ? mix(eff,'#FFFFFF',0.88) : mix(eff,'#14171F',0.88));
    var active = veryDark ? mix(eff,'#FFFFFF',0.76) : (mode==='night' ? mix(eff,'#FFFFFF',0.78) : mix(eff,'#14171F',0.78));
    var cardSurf = mode==='night' ? '#191C25' : '#FFFFFF';
    var strong = eff;
    if (cr(strong, cardSurf) < 4.5) {
      var pole = mode==='night' ? '#FFFFFF' : '#14171F';
      var lo = 0, hi = 1; strong = pole;
      for (var i = 0; i < 8; i++) {
        var mid = (lo + hi) / 2;
        var cand = mix(eff, pole, mid);
        if (cr(cand, cardSurf) >= 4.5) { strong = cand; lo = mid; } else { hi = mid; }
      }
    }
    var isLightAccent = mode !== 'night' && (0.2126*ec[0]+0.7152*ec[1]+0.0722*ec[2]) > 230;
    var border = isLightAccent ? 'rgba(23,23,28,0.34)' : 'rgba('+ec.join(',')+','+(mode==='night'?0.52:0.48)+')';
    d.setAttribute('data-admin-style', style);
    d.setAttribute('data-admin-mode', mode);
    d.setAttribute('data-admin-surface', surf);
    d.style.setProperty('--admin-accent', eff);
    d.style.setProperty('--admin-accent-rgb', ec.join(', '));
    d.style.setProperty('--admin-accent-ink', ink(eff));
    d.style.setProperty('--admin-accent-hover', hover);
    d.style.setProperty('--admin-accent-hover-ink', ink(hover));
    d.style.setProperty('--admin-accent-active', active);
    d.style.setProperty('--admin-accent-active-ink', ink(active));
    d.style.setProperty('--admin-accent-border', border);
    d.style.setProperty('--admin-accent-strong', strong);
    d.style.setProperty('--admin-accent-soft', 'rgba('+ec.join(',')+','+(mode==='night'?0.18:0.16)+')');
    d.style.setProperty('--admin-accent-glow', 'rgba('+ec.join(',')+','+(mode==='night'?0.30:0.36)+')');
    d.style.setProperty('--admin-dark', side);
    d.style.setProperty('--admin-dark-rgb', sc.join(', '));
    d.style.setProperty('--admin-dark-ink', ink(side));
    d.style.setProperty('--admin-glass-alpha', String(alpha));
    if (pageBg) {
      d.style.setProperty('--admin-bg', pageBg);
      d.setAttribute('data-admin-page-bg', '1');
    } else {
      d.style.removeProperty('--admin-bg');
      d.removeAttribute('data-admin-page-bg');
    }
    if (isLightAccent) d.setAttribute('data-admin-accent-light', 'true');
    else d.removeAttribute('data-admin-accent-light');
    d.setAttribute('data-admin-motion', localStorage.getItem('admin-motion') === '0' ? 'off' : 'on');
    var fxMode = localStorage.getItem('admin-fx-mode');
    var fxRaw = localStorage.getItem('admin-fx-v2');
    var fx = (fxMode==='full'||fxMode==='balanced'||fxMode==='lite')
      ? fxMode : ((fxRaw==='balanced'||fxRaw==='lite') ? fxRaw : 'full');
    d.setAttribute('data-admin-fx', fx);
  } catch (e) {}
})();
`;
