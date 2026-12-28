"use client";

import React, { useEffect, useRef, useState } from "react";
import { adminMotionEnabled, onAdminMotionChange, prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";

const MAX_STRETCH = 40;
const INFLUENCE = 88;
const REACH = 148;
const PAD = MAX_STRETCH + 8;

type Radii = { tl: number; tr: number; br: number; bl: number };
type Sample = { x: number; y: number; nx: number; ny: number };

type ScratchBuffers = {
  pulls: Float64Array;
  smoothA: Float64Array;
  smoothB: Float64Array;
};

function clampRadius(radius: number, width: number, height: number) {
  return Math.max(0, Math.min(radius, width / 2, height / 2));
}

function sampleRoundedRect(width: number, height: number, radii: Radii): Sample[] {
  const tl = clampRadius(radii.tl, width, height);
  const tr = clampRadius(radii.tr, width, height);
  const br = clampRadius(radii.br, width, height);
  const bl = clampRadius(radii.bl, width, height);
  const samples: Sample[] = [];

  const push = (x: number, y: number, nx: number, ny: number) => {
    samples.push({ x: x + PAD, y: y + PAD, nx, ny });
  };

  const line = (x1: number, y1: number, x2: number, y2: number, nx: number, ny: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.round(len / 6));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps;
      push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, nx, ny);
    }
  };

  const arc = (cx: number, cy: number, radius: number, start: number, end: number) => {
    if (radius < 0.5) {
      push(cx, cy, Math.cos(start), Math.sin(start));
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

function outlinePath(
  samples: Sample[],
  scratch: ScratchBuffers,
  focusX: number,
  focusY: number,
  stretch: number,
  lock: "left" | "right" | null
): string {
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

  const { pulls, smoothA, smoothB } = scratch;
  const reachSq = REACH * REACH;
  for (let i = 0; i < n; i += 1) {
    const sample = samples[i];
    const docked =
      (lock === "right" && sample.nx > 0.72) ||
      (lock === "left" && sample.nx < -0.72);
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
    const t = Math.sqrt(distSq) / REACH;
    pulls[i] = amount * (0.5 + 0.5 * Math.cos(Math.PI * t));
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
  if (!inside) {
    return { x: cx, y: cy, dist: Math.hypot(x - cx, y - cy) };
  }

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

export function LiquidModalShell({
  active,
  variant,
  children,
}: {
  active: boolean;
  variant: "center" | "right";
  children: React.ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const wakeRef = useRef<() => void>(() => {});
  const samplesRef = useRef<Sample[]>([]);
  const scratchRef = useRef<ScratchBuffers>({
    pulls: new Float64Array(0),
    smoothA: new Float64Array(0),
    smoothB: new Float64Array(0),
  });
  const rectRef = useRef<DOMRect | null>(null);
  const rectStaleRef = useRef(true);
  const [enabled, setEnabled] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const state = useRef({
    stretch: 0,
    stretchVel: 0,
    focusX: 0,
    focusY: 0,
    focusVelX: 0,
    focusVelY: 0,
    targetStretch: 0,
    targetFocusX: 0,
    targetFocusY: 0,
    width: 0,
    height: 0,
    lock: null as "left" | "right" | null,
  });

  useEffect(() => {
    const syncEnabled = () => {
      const reduce = prefersReducedMotion();
      const coarseOnly =
        window.matchMedia("(pointer: coarse)").matches &&
        !window.matchMedia("(any-pointer: fine)").matches;
      const noHover =
        window.matchMedia("(hover: none)").matches &&
        !window.matchMedia("(any-hover: hover)").matches;
      setEnabled(!reduce && !coarseOnly && !noHover);
    };
    syncEnabled();
    return onAdminMotionChange(() => {
      syncEnabled();
      if (!adminMotionEnabled() && (state.current.targetStretch !== 0 || state.current.stretch > 0.05)) {
        state.current.targetStretch = 0;
        wakeRef.current();
      }
    });
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => {
      const surface = el.querySelector<HTMLElement>(":scope > .sg-liquid-modal-content > *");
      const style = surface ? getComputedStyle(surface) : null;
      const rtl = document.documentElement.dir === "rtl";
      const read = (value: string | undefined, fallback: number) => {
        const parsed = parseFloat(value || "");
        return Number.isFinite(parsed) ? parsed : fallback;
      };
      const radii: Radii =
        variant === "right"
          ? {
              tl: rtl ? 0 : read(style?.borderTopLeftRadius, 28),
              tr: rtl ? read(style?.borderTopRightRadius, 28) : 0,
              br: rtl ? read(style?.borderBottomRightRadius, 28) : 0,
              bl: rtl ? 0 : read(style?.borderBottomLeftRadius, 28),
            }
          : {
              tl: read(style?.borderTopLeftRadius, 16),
              tr: read(style?.borderTopRightRadius, 16),
              br: read(style?.borderBottomRightRadius, 16),
              bl: read(style?.borderBottomLeftRadius, 16),
            };
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      const samples = sampleRoundedRect(width, height, radii);
      samplesRef.current = samples;
      if (scratchRef.current.pulls.length !== samples.length) {
        scratchRef.current = {
          pulls: new Float64Array(samples.length),
          smoothA: new Float64Array(samples.length),
          smoothB: new Float64Array(samples.length),
        };
      }
      state.current.width = width;
      state.current.height = height;
      state.current.lock = variant === "right" ? (rtl ? "left" : "right") : null;
      rectRef.current = el.getBoundingClientRect();
      rectStaleRef.current = false;
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, [variant]);

  useEffect(() => {
    const draw = () => {
      const s = state.current;
      const path = pathRef.current;
      if (!path || s.width < 2 || s.height < 2) return;
      path.setAttribute(
        "d",
        outlinePath(
          samplesRef.current,
          scratchRef.current,
          s.focusX,
          s.focusY,
          enabled && active ? s.stretch : 0,
          s.lock
        )
      );
    };

    let unsubscribe: (() => void) | null = null;
    const wake = () => {
      if (unsubscribe) return;
      unsubscribe = subscribeAdminFrame((dt) => {
        const s = state.current;

        const stretchForce = (s.targetStretch - s.stretch) * 170;
        s.stretchVel += stretchForce * dt;
        s.stretchVel *= Math.exp(-12 * dt);
        s.stretch += s.stretchVel * dt;

        if (s.stretch < 0.35 && s.targetStretch > 0) {
          s.focusX = s.targetFocusX;
          s.focusY = s.targetFocusY;
          s.focusVelX = 0;
          s.focusVelY = 0;
        } else {
          s.focusVelX += (s.targetFocusX - s.focusX) * 220 * dt;
          s.focusVelX *= Math.exp(-16 * dt);
          s.focusX += s.focusVelX * dt;
          s.focusVelY += (s.targetFocusY - s.focusY) * 220 * dt;
          s.focusVelY *= Math.exp(-16 * dt);
          s.focusY += s.focusVelY * dt;
        }

        draw();

        const engaged = enabled && active;
        const settled = !engaged
          ? Math.abs(s.stretch) < 0.05 && Math.abs(s.stretchVel) < 0.05
          : Math.abs(s.targetStretch - s.stretch) < 0.05 &&
            Math.abs(s.stretchVel) < 0.05 &&
            (s.targetStretch === 0 ||
              (Math.abs(s.targetFocusX - s.focusX) < 0.05 &&
                Math.abs(s.targetFocusY - s.focusY) < 0.05 &&
                Math.abs(s.focusVelX) < 0.05 &&
                Math.abs(s.focusVelY) < 0.05));
        if (settled) {
          if (engaged) {
            s.stretch = s.targetStretch;
            s.focusX = s.targetFocusX;
            s.focusY = s.targetFocusY;
            s.stretchVel = 0;
            s.focusVelX = 0;
            s.focusVelY = 0;
          } else {
            s.stretch = 0;
            s.stretchVel = 0;
          }
          draw();
          unsubscribe = null;
          return false;
        }
      });
    };

    wakeRef.current = wake;
    if (!enabled || !active) {
      state.current.targetStretch = 0;
      if (state.current.stretch < 0.05) {
        state.current.stretch = 0;
        state.current.stretchVel = 0;
        draw();
        return () => {
          wakeRef.current = () => {};
        };
      }
    }
    if (state.current.targetStretch > 0 || state.current.stretch > 0.05) {
      wake();
    } else {
      draw();
    }
    return () => {
      if (unsubscribe) {
        const u = unsubscribe;
        unsubscribe = null;
        u();
      }
      wakeRef.current = () => {};
    };
  }, [active, enabled]);

  useEffect(() => {
    if (!enabled || !active) {
      state.current.targetStretch = 0;
      return;
    }

    const markStale = () => {
      rectStaleRef.current = true;
    };

    const onMove = (event: PointerEvent) => {
      const el = wrapRef.current;
      if (!el || event.pointerType === "touch") return;
      const s = state.current;
      if (!adminMotionEnabled()) {
        if (s.targetStretch !== 0 || s.stretch > 0.05) {
          s.targetStretch = 0;
          wakeRef.current();
        }
        return;
      }
      if (rectStaleRef.current || !rectRef.current) {
        rectRef.current = el.getBoundingClientRect();
        rectStaleRef.current = false;
      }
      const rect = rectRef.current;
      const hit = closestOnRect(rect, event.clientX, event.clientY);
      if (hit.dist <= -22 || hit.dist >= INFLUENCE) {
        if (s.targetStretch !== 0 || s.stretch > 0.05) {
          s.targetStretch = 0;
          wakeRef.current();
        }
        return;
      }

      const proximity = 1 - Math.max(0, hit.dist) / INFLUENCE;
      s.targetStretch = MAX_STRETCH * proximity;
      s.targetFocusX = hit.x - rect.left + PAD;
      s.targetFocusY = hit.y - rect.top + PAD;
      wakeRef.current();
    };

    const onLeave = () => {
      if (state.current.targetStretch !== 0 || state.current.stretch > 0.05) {
        state.current.targetStretch = 0;
        wakeRef.current();
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", markStale, { passive: true, capture: true });
    window.addEventListener("resize", markStale, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", markStale, true);
      window.removeEventListener("resize", markStale);
      state.current.targetStretch = 0;
      if (state.current.stretch > 0.05) wakeRef.current();
    };
  }, [active, enabled]);

  const svgWidth = Math.max(size.width, 1) + PAD * 2;
  const svgHeight = Math.max(size.height, 1) + PAD * 2;
  const restPath = outlinePath(samplesRef.current, scratchRef.current, 0, 0, 0, null);

  return (
    <div ref={wrapRef} className="sg-liquid-modal relative h-full w-full overflow-visible">
      <svg
        className="sg-liquid-modal-svg pointer-events-none absolute overflow-visible"
        style={{ left: -PAD, top: -PAD }}
        width={svgWidth}
        height={svgHeight}
        aria-hidden
      >
        <path ref={pathRef} className="sg-liquid-modal-fill" d={restPath} />
      </svg>
      <div className="sg-liquid-modal-content relative z-10 h-full">{children}</div>
    </div>
  );
}
