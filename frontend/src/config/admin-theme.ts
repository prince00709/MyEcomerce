export type AdminStyle = "light" | "solid" | "glass" | "night";
export type AdminMode = "light" | "night";
export type AdminSurface = "solid" | "glass";
export type AdminFx = "full" | "balanced" | "lite";
export type AdminFxMode = "auto" | AdminFx;
export const ADMIN_FX_MODES: AdminFxMode[] = ["auto", "full", "balanced", "lite"];

export function isAdminFx(value: unknown): value is AdminFx {
  return value === "full" || value === "balanced" || value === "lite";
}

/** Apply the animation quality tier to <html> and the admin portal. */
export function applyFxTier(fx: AdminFx) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-admin-fx", fx);
  document.querySelector(".admin-portal")?.setAttribute("data-admin-fx", fx);
  window.dispatchEvent(new Event("admin-theme"));
}

export const ACCENT_PRESETS = ["#D9F24B", "#7DD3FC", "#86EFAC", "#FBBF24", "#FB923C", "#C4B5FD", "#FFFFFF"] as const;
export const ACCENT_NAMES: Record<string, string> = {
  "#D9F24B": "Lime",
  "#7DD3FC": "Sky",
  "#86EFAC": "Mint",
  "#FBBF24": "Amber",
  "#FB923C": "Orange",
  "#C4B5FD": "Lilac",
  "#FFFFFF": "White",
};

export const SIDEBAR_PRESETS = ["#17171C", "#1F2937", "#3F2A1D", "#1E3A34", "#312E81", "#4C1D24"] as const;
export const SIDEBAR_NAMES: Record<string, string> = {
  "#17171C": "Ink",
  "#1F2937": "Slate",
  "#3F2A1D": "Cocoa",
  "#1E3A34": "Pine",
  "#312E81": "Indigo",
  "#4C1D24": "Wine",
};

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return [217, 242, 75];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

export function contrastInk(hex: string): "#17171C" | "#FFFFFF" {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.58 ? "#17171C" : "#FFFFFF";
}

export function softenAccentForNight(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (channel: number) => Math.round(channel * 0.84 + 195 * 0.16);
  return `#${[mix(r), mix(g), mix(b)].map((p) => p.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  const ch = (a: number, b: number) => Math.round(a * w + b * (1 - w));
  return `#${[ch(r1, r2), ch(g1, g2), ch(b1, b2)].map((p) => p.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

export function applyAccentVars(hex: string, mode: AdminMode = "light") {
  if (typeof document === "undefined") return;
  const effective = mode === "night" ? softenAccentForNight(hex) : hex.toUpperCase();
  const [r, g, b] = hexToRgb(effective);
  const ink = contrastInk(effective);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const isLightAccent = mode !== "night" && luma > 230;
  const strong = mode === "night" ? mixHex(effective, "#FFFFFF", 0.78) : mixHex(effective, "#14171F", 0.52);
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    el.style.setProperty("--admin-accent", effective);
    el.style.setProperty("--admin-accent-rgb", `${r}, ${g}, ${b}`);
    el.style.setProperty("--admin-accent-ink", ink);
    el.style.setProperty("--admin-accent-strong", strong);
    el.style.setProperty("--admin-accent-soft", `rgba(${r}, ${g}, ${b}, ${mode === "night" ? 0.18 : 0.16})`);
    el.style.setProperty("--admin-accent-glow", `rgba(${r}, ${g}, ${b}, ${mode === "night" ? 0.28 : 0.34})`);
    if (isLightAccent) el.setAttribute("data-admin-accent-light", "true");
    else el.removeAttribute("data-admin-accent-light");
  }
  window.dispatchEvent(new Event("admin-theme"));
}

export function applySidebarVars(hex: string) {
  if (typeof document === "undefined") return;
  const clean = hex.toUpperCase();
  const [r, g, b] = hexToRgb(clean);
  const ink = contrastInk(clean);
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    el.style.setProperty("--admin-dark", clean);
    el.style.setProperty("--admin-dark-rgb", `${r}, ${g}, ${b}`);
    el.style.setProperty("--admin-dark-ink", ink);
  }
  window.dispatchEvent(new Event("admin-theme"));
}

export function applySurfaceVars(surface: AdminSurface, mode: AdminMode, style: AdminStyle) {
  if (typeof document === "undefined") return;
  const targets = [document.documentElement, document.querySelector(".admin-portal") as HTMLElement | null];
  for (const el of targets) {
    if (!el) continue;
    el.setAttribute("data-admin-surface", surface);
    el.setAttribute("data-admin-mode", mode);
    el.setAttribute("data-admin-style", style);
  }
  window.dispatchEvent(new Event("admin-theme"));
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
    function rgb(h){ return [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)]; }
    function ink(h){ var c=rgb(h); return (0.2126*c[0]+0.7152*c[1]+0.0722*c[2])/255 > 0.58 ? '#17171C' : '#FFFFFF'; }
    function hex(c){ return '#'+c.map(function(n){ return Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0'); }).join('').toUpperCase(); }
    var eff = accent;
    if (mode === 'night') {
      var ac = rgb(accent);
      eff = hex([ac[0]*0.84+195*0.16, ac[1]*0.84+195*0.16, ac[2]*0.84+195*0.16]);
    }
    var ec = rgb(eff);
    var sc = rgb(side);
    var strong = mode === 'night'
      ? hex([ec[0]*0.78+255*0.22, ec[1]*0.78+255*0.22, ec[2]*0.78+255*0.22])
      : hex([ec[0]*0.52+20*0.48, ec[1]*0.52+23*0.48, ec[2]*0.52+31*0.48]);
    d.setAttribute('data-admin-style', style);
    d.setAttribute('data-admin-mode', mode);
    d.setAttribute('data-admin-surface', surf);
    d.style.setProperty('--admin-accent', eff);
    d.style.setProperty('--admin-accent-rgb', ec.join(', '));
    d.style.setProperty('--admin-accent-ink', ink(eff));
    d.style.setProperty('--admin-accent-strong', strong);
    d.style.setProperty('--admin-accent-soft', 'rgba('+ec.join(',')+','+(mode==='night'?0.18:0.16)+')');
    d.style.setProperty('--admin-accent-glow', 'rgba('+ec.join(',')+','+(mode==='night'?0.28:0.34)+')');
    d.style.setProperty('--admin-dark', side);
    d.style.setProperty('--admin-dark-rgb', sc.join(', '));
    d.style.setProperty('--admin-dark-ink', ink(side));
    d.style.setProperty('--admin-glass-alpha', String(alpha));
    if (mode !== 'night' && (0.2126*ec[0]+0.7152*ec[1]+0.0722*ec[2]) > 230) d.setAttribute('data-admin-accent-light', 'true');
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
