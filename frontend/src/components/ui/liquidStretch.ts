import { adminMotionEnabled, onAdminMotionChange, prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";

const MAX_STRETCH = 40;
const INFLUENCE = 88;
const REACH = 148;
const PAD = MAX_STRETCH + 8;

type Sample = { x: number; y: number; nx: number; ny: number };
type Lock = "left" | "right" | "bottom" | null;
type Radii = { tl: number; tr: number; br: number; bl: number };

type StretchState = {
  panel: HTMLElement;
  svg: SVGSVGElement;
  path: SVGPathElement;
  samples: Sample[];
  pulls: Float64Array;
  smoothA: Float64Array;
  smoothB: Float64Array;
  radii: Radii;
  width: number;
  height: number;
  rect: DOMRect;
  rectStale: boolean;
  resizeObserver: ResizeObserver | null;
  lock: Lock;
  stretch: number;
  stretchVel: number;
  focusX: number;
  focusY: number;
  focusVelX: number;
  focusVelY: number;
  targetStretch: number;
  targetFocusX: number;
  targetFocusY: number;
  saved: {
    background: string;
    borderColor: string;
    boxShadow: string;
    overflow: string;
    position: string;
  };
};

const active = new Set<StretchState>();
let unsubscribeLoop: (() => void) | null = null;
let unsubscribeMotion: (() => void) | null = null;
let listening = false;

function clampRadius(radius: number, width: number, height: number) {
  return Math.max(0, Math.min(radius, width / 2, height / 2));
}

function sampleRoundedRect(width: number, height: number, radii: Radii): Sample[] {
  const tl = clampRadius(radii.tl, width, height);
  const tr = clampRadius(radii.tr, width, height);
  const br = clampRadius(radii.br, width, height);
  const bl = clampRadius(radii.bl, width, height);
  const samples: Sample[] = [];
  const push = (x: number, y: number, nx: number, ny: number) => samples.push({ x: x + PAD, y: y + PAD, nx, ny });
  const line = (x1: number, y1: number, x2: number, y2: number, nx: number, ny: number) => {
    const steps = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 6));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps;
      push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, nx, ny);
    }
  };
  const arc = (cx: number, cy: number, radius: number, start: number, end: number) => {
    if (radius < 0.5) {
      push(cx, cy, Math.cos((start + end) / 2), Math.sin((start + end) / 2));
      return;
    }
    const steps = Math.max(6, Math.round((Math.abs(end - start) * radius) / 5));
    for (let i = 0; i < steps; i += 1) {
      const t = start + ((end - start) * i) / steps;
      push(cx + Math.cos(t) * radius, cy + Math.sin(t) * radius, Math.cos(t), Math.sin(t));
    }
  };
  line(tl, 0, width - tr, 0, 0, -1);
  arc(width - tr, tr, tr, -Math.PI / 2, 0);
  line(width, tr, width, height - br, 1, 0);
  arc(width - br, height - br, br, 0, Math.PI / 2);
  line(width - br, height, bl, height, 0, 1);
  arc(bl, height - bl, bl, Math.PI / 2, Math.PI);
  line(0, height - bl, 0, tl, -1, 0);
  arc(tl, tl, tl, Math.PI, Math.PI * 1.5);
  return samples;
}

function outlinePath(state: StretchState): string {
  const { samples, focusX, focusY, stretch, lock, pulls, smoothA, smoothB } = state;
  const n = samples.length;
  if (!n) return "";
  const amount = Math.max(0, stretch);

  if (amount < 0.05) {
    let out = "";
    for (let i = 0; i < n; i += 1) {
      const s = samples[i];
      out += `${i === 0 ? "M" : " L"} ${s.x.toFixed(2)} ${s.y.toFixed(2)}`;
    }
    return `${out} Z`;
  }

  const reachSq = REACH * REACH;
  for (let i = 0; i < n; i += 1) {
    const sample = samples[i];
    const docked =
      (lock === "right" && sample.nx > 0.72) ||
      (lock === "left" && sample.nx < -0.72) ||
      (lock === "bottom" && sample.ny > 0.72);
    if (docked) {
      pulls[i] = 0;
      continue;
    }
    const dx = sample.x - focusX;
    const dy = sample.y - focusY;
    const distSq = dx * dx + dy * dy;
    if (distSq >= reachSq) {
      pulls[i] = 0;
      continue;
    }
    const dist = Math.sqrt(distSq);
    pulls[i] = amount * (0.5 + 0.5 * Math.cos(Math.PI * (dist / REACH)));
  }

  for (let i = 0; i < n; i += 1) {
    const prev = pulls[(i - 1 + n) % n];
    const next = pulls[(i + 1) % n];
    smoothA[i] = prev * 0.28 + pulls[i] * 0.44 + next * 0.28;
  }
  for (let i = 0; i < n; i += 1) {
    const prev = smoothA[(i - 1 + n) % n];
    const next = smoothA[(i + 1) % n];
    smoothB[i] = prev * 0.28 + smoothA[i] * 0.44 + next * 0.28;
  }

  let out = "";
  for (let i = 0; i < n; i += 1) {
    const sample = samples[i];
    const pull = smoothB[i];
    const x = sample.x + sample.nx * pull;
    const y = sample.y + sample.ny * pull;
    out += `${i === 0 ? "M" : " L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return `${out} Z`;
}

function closestOnRect(rect: DOMRect, x: number, y: number) {
  const cx = Math.min(rect.right, Math.max(rect.left, x));
  const cy = Math.min(rect.bottom, Math.max(rect.top, y));
  const inside = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  if (!inside) return { x: cx, y: cy, dist: Math.hypot(x - cx, y - cy) };
  const toLeft = x - rect.left;
  const toRight = rect.right - x;
  const toTop = y - rect.top;
  const toBottom = rect.bottom - y;
  const nearest = Math.min(toLeft, toRight, toTop, toBottom);
  if (nearest === toLeft) return { x: rect.left, y, dist: -nearest };
  if (nearest === toRight) return { x: rect.right, y, dist: -nearest };
  if (nearest === toTop) return { x, y: rect.top, dist: -nearest };
  return { x, y: rect.bottom, dist: -nearest };
}

function detectLock(rect: DOMRect): Lock {
  if (rect.bottom >= window.innerHeight - 2 && rect.height < window.innerHeight * 0.92) return "bottom";
  if (rect.right >= window.innerWidth - 2 && rect.width < window.innerWidth * 0.96) return "right";
  if (rect.left <= 2 && rect.width < window.innerWidth * 0.96) return "left";
  return null;
}

function syncSize(state: StretchState, width: number, height: number) {
  state.width = width;
  state.height = height;
  state.svg.setAttribute("width", String(width + PAD * 2));
  state.svg.setAttribute("height", String(height + PAD * 2));
  state.samples = sampleRoundedRect(width, height, state.radii);
  const n = state.samples.length;
  state.pulls = new Float64Array(n);
  state.smoothA = new Float64Array(n);
  state.smoothB = new Float64Array(n);
  state.rect = state.panel.getBoundingClientRect();
  state.rectStale = false;
  state.lock = detectLock(state.rect);
  state.path.setAttribute("d", outlinePath(state));
}

function paintPath(state: StretchState) {
  state.path.setAttribute("d", outlinePath(state));
}

function wakeLoop() {
  if (unsubscribeLoop || active.size === 0) return;
  unsubscribeLoop = subscribeAdminFrame((dt) => {
    let anyMoving = false;
    const clampedDt = Math.min(0.032, dt);

    for (const state of Array.from(active)) {
      if (!state.panel.isConnected) {
        detachLiquidStretch(state.panel);
        continue;
      }

      state.stretchVel += (state.targetStretch - state.stretch) * 170 * clampedDt;
      state.stretchVel *= Math.exp(-12 * clampedDt);
      state.stretch += state.stretchVel * clampedDt;

      if (state.stretch < 0.35 && state.targetStretch > 0) {
        state.focusX = state.targetFocusX;
        state.focusY = state.targetFocusY;
        state.focusVelX = 0;
        state.focusVelY = 0;
      } else {
        state.focusVelX += (state.targetFocusX - state.focusX) * 220 * clampedDt;
        state.focusVelX *= Math.exp(-16 * clampedDt);
        state.focusX += state.focusVelX * clampedDt;
        state.focusVelY += (state.targetFocusY - state.focusY) * 220 * clampedDt;
        state.focusVelY *= Math.exp(-16 * clampedDt);
        state.focusY += state.focusVelY * clampedDt;
      }

      const settled =
        Math.abs(state.targetStretch - state.stretch) < 0.05 &&
        Math.abs(state.stretchVel) < 0.05 &&
        (state.targetStretch === 0 ||
          (Math.abs(state.targetFocusX - state.focusX) < 0.05 &&
            Math.abs(state.targetFocusY - state.focusY) < 0.05 &&
            Math.abs(state.focusVelX) < 0.05 &&
            Math.abs(state.focusVelY) < 0.05));

      if (settled) {
        state.stretch = state.targetStretch;
        state.stretchVel = 0;
        state.focusX = state.targetFocusX;
        state.focusY = state.targetFocusY;
        state.focusVelX = 0;
        state.focusVelY = 0;
      } else {
        anyMoving = true;
      }

      paintPath(state);
    }

    if (!anyMoving || active.size === 0) {
      unsubscribeLoop = null;
      return false;
    }
  });
}

function onMove(event: PointerEvent) {
  if (event.pointerType === "touch") return;
  const motionOn = adminMotionEnabled();
  let shouldWake = false;

  active.forEach((state) => {
    if (!motionOn) {
      if (state.targetStretch !== 0) {
        state.targetStretch = 0;
        shouldWake = true;
      }
      return;
    }

    if (state.rectStale) {
      state.rect = state.panel.getBoundingClientRect();
      state.rectStale = false;
    }
    const rect = state.rect;
    const hit = closestOnRect(rect, event.clientX, event.clientY);
    if (hit.dist <= -22 || hit.dist >= INFLUENCE) {
      if (state.targetStretch !== 0 || state.stretch > 0.05) {
        state.targetStretch = 0;
        shouldWake = true;
      }
      return;
    }
    state.targetStretch = MAX_STRETCH * (1 - Math.max(0, hit.dist) / INFLUENCE);
    state.targetFocusX = hit.x - rect.left + PAD;
    state.targetFocusY = hit.y - rect.top + PAD;
    shouldWake = true;
  });

  if (shouldWake) wakeLoop();
}

function onLeave() {
  let shouldWake = false;
  active.forEach((state) => {
    if (state.targetStretch !== 0 || state.stretch > 0.05) {
      state.targetStretch = 0;
      shouldWake = true;
    }
  });
  if (shouldWake) wakeLoop();
}

function markRectsStale() {
  active.forEach((state) => {
    state.rectStale = true;
  });
}

function bindListeners() {
  if (listening) return;
  listening = true;
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerleave", onLeave);
  window.addEventListener("scroll", markRectsStale, { passive: true, capture: true });
  window.addEventListener("resize", markRectsStale, { passive: true });
  unsubscribeMotion = onAdminMotionChange((enabled) => {
    if (!enabled) onLeave();
  });
}

function unbindListenersIfIdle() {
  if (active.size > 0) return;
  if (unsubscribeLoop) {
    const u = unsubscribeLoop;
    unsubscribeLoop = null;
    u();
  }
  if (unsubscribeMotion) {
    unsubscribeMotion();
    unsubscribeMotion = null;
  }
  if (listening) {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("scroll", markRectsStale, true);
    window.removeEventListener("resize", markRectsStale);
    listening = false;
  }
}

export function attachLiquidStretch(panel: HTMLElement) {
  if (panel.dataset.sgLiquid === "1") return;
  if (prefersReducedMotion() || !adminMotionEnabled()) return;
  // Only skip on pure touch-only devices; allow hybrid Windows touchscreen laptops with mouse
  if (
    window.matchMedia?.("(pointer: coarse)").matches &&
    !window.matchMedia?.("(any-pointer: fine)").matches
  ) {
    return;
  }
  const style = getComputedStyle(panel);
  const bg = style.backgroundColor;
  if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") return;
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  if (width < 80 || height < 48) return;

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.classList.add("sg-liquid-runtime-svg");
  svg.setAttribute("aria-hidden", "true");
  path.classList.add("sg-liquid-runtime-fill");
  path.style.fill = bg;
  path.style.stroke = style.borderTopColor || "transparent";
  path.style.strokeWidth = style.borderTopWidth && style.borderTopStyle !== "none" ? style.borderTopWidth : "0";
  if (style.boxShadow && style.boxShadow !== "none") {
    svg.style.filter = `drop-shadow(${style.boxShadow.split(/,(?![^(]*\))/)[0]})`;
  }
  svg.appendChild(path);

  const saved = {
    background: panel.style.background,
    borderColor: panel.style.borderColor,
    boxShadow: panel.style.boxShadow,
    overflow: panel.style.overflow,
    position: panel.style.position,
  };

  const radii: Radii = {
    tl: parseFloat(style.borderTopLeftRadius) || 0,
    tr: parseFloat(style.borderTopRightRadius) || 0,
    br: parseFloat(style.borderBottomRightRadius) || 0,
    bl: parseFloat(style.borderBottomLeftRadius) || 0,
  };
  const rect = panel.getBoundingClientRect();

  panel.classList.add("sg-liquid-live");
  panel.dataset.sgLiquid = "1";
  panel.dataset.sgModalShell = "1";
  if (style.position === "static") panel.style.position = "relative";
  panel.insertBefore(svg, panel.firstChild);

  const samples = sampleRoundedRect(width, height, radii);
  const n = samples.length;
  const state: StretchState = {
    panel,
    svg,
    path,
    samples,
    pulls: new Float64Array(n),
    smoothA: new Float64Array(n),
    smoothB: new Float64Array(n),
    radii,
    width,
    height,
    rect,
    rectStale: false,
    resizeObserver: null,
    lock: detectLock(rect),
    stretch: 0,
    stretchVel: 0,
    focusX: PAD,
    focusY: PAD,
    focusVelX: 0,
    focusVelY: 0,
    targetStretch: 0,
    targetFocusX: PAD,
    targetFocusY: PAD,
    saved,
  };

  svg.setAttribute("width", String(width + PAD * 2));
  svg.setAttribute("height", String(height + PAD * 2));
  paintPath(state);

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.round(panel.offsetWidth);
      const nextH = Math.round(panel.offsetHeight);
      if (Math.abs(nextW - state.width) >= 1 || Math.abs(nextH - state.height) >= 1) {
        syncSize(state, nextW, nextH);
      } else {
        state.rectStale = true;
      }
    });
    ro.observe(panel);
    state.resizeObserver = ro;
  }

  (panel as HTMLElement & { __sgStretch?: StretchState }).__sgStretch = state;
  active.add(state);
  bindListeners();
}

export function detachLiquidStretch(panel: HTMLElement | null) {
  if (!panel) return;
  const state = (panel as HTMLElement & { __sgStretch?: StretchState }).__sgStretch;
  if (!state) return;
  state.resizeObserver?.disconnect();
  active.delete(state);
  state.svg.remove();
  panel.classList.remove("sg-liquid-live");
  panel.style.background = state.saved.background;
  panel.style.borderColor = state.saved.borderColor;
  panel.style.boxShadow = state.saved.boxShadow;
  panel.style.overflow = state.saved.overflow;
  panel.style.position = state.saved.position;
  delete panel.dataset.sgLiquid;
  delete (panel as HTMLElement & { __sgStretch?: StretchState }).__sgStretch;
  unbindListenersIfIdle();
}
