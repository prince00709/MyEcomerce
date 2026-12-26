export function normalizeHexColor(input: string | null | undefined, fallback: string): string {
  const raw = (input || "").trim();
  if (!raw) return fallback;
  const hex = raw.startsWith("#") ? raw : `#${raw}`;
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return fallback;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function darkenHex(hex: string, amount = 0.2): string {
  const clean = hex.replace("#", "");
  const channels = [0, 2, 4].map((i) => {
    const v = parseInt(clean.slice(i, i + 2), 16);
    return Math.max(0, Math.round(v * (1 - amount)));
  });
  return `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export const DEFAULT_BASE_COLOR = "#E31824";
export const DEFAULT_BASE_HOVER_COLOR = "#B9121C";

/** CSS custom properties that drive the storefront brand color (base_color setting). */
export function baseColorVars(
  baseColor?: string | null,
  hoverColor?: string | null
): Record<string, string> {
  const base = normalizeHexColor(baseColor, DEFAULT_BASE_COLOR);
  const hover = normalizeHexColor(
    hoverColor,
    base === DEFAULT_BASE_COLOR ? DEFAULT_BASE_HOVER_COLOR : darkenHex(base, 0.2)
  );
  return {
    "--sg-red": base,
    "--sg-red-dark": hover,
    "--sg-red-soft": hexToRgba(base, 0.09),
    "--sg-red-border": hexToRgba(base, 0.28),
  };
}
