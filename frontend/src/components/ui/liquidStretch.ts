const MAX_STRETCH = 40;
const INFLUENCE = 88;
const REACH = 148;
const PAD = MAX_STRETCH + 8;

type Sample = { x: number; y: number; nx: number; ny: number };
type Lock = "left" | "right" | "bottom" | null;

type StretchState = {
  panel: HTMLElement;
  svg: SVGSVGElement;
  path: SVGPathElement;
  samples: Sample[];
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
let frame = 0;
let last = 0;
let listening = false;

function clampRadius(radius: number, width: number, height: number) {
  return Math.max(0, Math.min(radius, width / 2, height / 2));
}

function sampleRoundedRect(width: number, height: number, radii: { tl: number; tr: number; br: number; bl: number }): Sample[] {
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

function outlinePath(samples: Sample[], focusX: number, focusY: number, stretch: number, lock: Lock) {
  if (!samples.length) return "";
  const amount = Math.max(0, stretch);
  const pulls = samples.map((sample) => {
    const docked =
      (lock === "right" && sample.nx > 0.72) ||
      (lock === "left" && sample.nx < -0.72) ||
      (lock === "bottom" && sample.ny > 0.72);
    if (docked || amount < 0.05) return 0;
    const dist = Math.hypot(sample.x - focusX, sample.y - focusY);
    if (dist >= REACH) return 0;
    return amount * (0.5 + 0.5 * Math.cos(Math.PI * (dist / REACH)));
  });
  const soften = (values: number[]) =>
    values.map((pull, index) => {
      const prev = values[(index - 1 + values.length) % values.length];
      const next = values[(index + 1) % values.length];
      return prev * 0.28 + pull * 0.44 + next * 0.28;
    });
  const smoothed = soften(soften(pulls));
  return `${samples
    .map((sample, index) => {
      const pull = smoothed[index];
      const x = sample.x + sample.nx * pull;
      const y = sample.y + sample.ny * pull;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ")} Z`;
}

function closestOnRect(rect: DOMRect, x: number, y: number) {
  const cx = Math.min(rect.right, Math.max(rect.left, x));
  const cy = Math.min(rect.bottom, Math.max(rect.top, y));
  const inside = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  if (!inside) return { x: cx, y: cy, dist: Math.hypot(x - cx, y - cy) };
  const edges = [
    { dist: x - rect.left, x: rect.left, y },
    { dist: rect.right - x, x: rect.right, y },
    { dist: y - rect.top, x, y: rect.top },
    { dist: rect.bottom - y, x, y: rect.bottom },
  ];
  edges.sort((a, b) => a.dist - b.dist);
  return { x: edges[0].x, y: edges[0].y, dist: -edges[0].dist };
}

function detectLock(panel: HTMLElement): Lock {
  const rect = panel.getBoundingClientRect();
  if (rect.bottom >= window.innerHeight - 2 && rect.height < window.innerHeight * 0.92) return "bottom";
  if (rect.right >= window.innerWidth - 2 && rect.width < window.innerWidth * 0.96) return "right";
  if (rect.left <= 2 && rect.width < window.innerWidth * 0.96) return "left";
  return null;
}

function paint(state: StretchState) {
  const width = state.panel.offsetWidth;
  const height = state.panel.offsetHeight;
  state.svg.setAttribute("width", String(width + PAD * 2));
  state.svg.setAttribute("height", String(height + PAD * 2));
  state.path.setAttribute("d", outlinePath(state.samples, state.focusX, state.focusY, state.stretch, state.lock));
}

function tick(now: number) {
  const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
  last = now;
  active.forEach((state) => {
    if (!state.panel.isConnected) {
      detachLiquidStretch(state.panel);
      return;
    }
    state.stretchVel += (state.targetStretch - state.stretch) * 170 * dt;
    state.stretchVel *= Math.exp(-12 * dt);
    state.stretch += state.stretchVel * dt;
    if (state.stretch < 0.35 && state.targetStretch > 0) {
      state.focusX = state.targetFocusX;
      state.focusY = state.targetFocusY;
      state.focusVelX = 0;
      state.focusVelY = 0;
    } else {
      state.focusVelX += (state.targetFocusX - state.focusX) * 220 * dt;
      state.focusVelX *= Math.exp(-16 * dt);
      state.focusX += state.focusVelX * dt;
      state.focusVelY += (state.targetFocusY - state.focusY) * 220 * dt;
      state.focusVelY *= Math.exp(-16 * dt);
      state.focusY += state.focusVelY * dt;
    }
    paint(state);
  });
  frame = active.size ? requestAnimationFrame(tick) : 0;
}

function onMove(event: PointerEvent) {
  if (event.pointerType === "touch") return;
  active.forEach((state) => {
    const rect = state.panel.getBoundingClientRect();
    const hit = closestOnRect(rect, event.clientX, event.clientY);
    if (hit.dist <= -22 || hit.dist >= INFLUENCE) {
      state.targetStretch = 0;
      return;
    }
    state.targetStretch = MAX_STRETCH * (1 - Math.max(0, hit.dist) / INFLUENCE);
    state.targetFocusX = hit.x - rect.left + PAD;
    state.targetFocusY = hit.y - rect.top + PAD;
  });
}

function ensureLoop() {
  if (!listening) {
    window.addEventListener("pointermove", onMove, { passive: true });
    listening = true;
  }
  if (!frame && active.size) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

export function attachLiquidStretch(panel: HTMLElement) {
  if (panel.dataset.sgLiquid === "1") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  if (window.matchMedia?.("(pointer: coarse)").matches) return;
  const style = getComputedStyle(panel);
  const bg = style.backgroundColor;
  if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") return;
  if (panel.offsetWidth < 80 || panel.offsetHeight < 48) return;

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.classList.add("sg-liquid-runtime-svg");
  svg.setAttribute("aria-hidden", "true");
  path.classList.add("sg-liquid-runtime-fill");
  path.style.fill = bg;
  path.style.stroke = style.borderTopColor || "transparent";
  path.style.strokeWidth = style.borderTopWidth && style.borderTopStyle !== "none" ? style.borderTopWidth : "0";
  if (style.boxShadow && style.boxShadow !== "none") svg.style.filter = `drop-shadow(${style.boxShadow.split(/,(?![^(]*\))/)[0]})`;
  svg.appendChild(path);

  const saved = {
    background: panel.style.background,
    borderColor: panel.style.borderColor,
    boxShadow: panel.style.boxShadow,
    overflow: panel.style.overflow,
    position: panel.style.position,
  };

  panel.classList.add("sg-liquid-live");
  panel.dataset.sgLiquid = "1";
  panel.dataset.sgModalShell = "1";
  if (style.position === "static") panel.style.position = "relative";
  panel.insertBefore(svg, panel.firstChild);

  const radii = {
    tl: parseFloat(style.borderTopLeftRadius) || 0,
    tr: parseFloat(style.borderTopRightRadius) || 0,
    br: parseFloat(style.borderBottomRightRadius) || 0,
    bl: parseFloat(style.borderBottomLeftRadius) || 0,
  };
  const state: StretchState = {
    panel,
    svg,
    path,
    samples: sampleRoundedRect(panel.offsetWidth, panel.offsetHeight, radii),
    lock: detectLock(panel),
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
  (panel as HTMLElement & { __sgStretch?: StretchState }).__sgStretch = state;
  active.add(state);
  paint(state);
  ensureLoop();
}

export function detachLiquidStretch(panel: HTMLElement | null) {
  if (!panel) return;
  const state = (panel as HTMLElement & { __sgStretch?: StretchState }).__sgStretch;
  if (!state) return;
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
}
