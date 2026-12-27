"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { adminMotionEnabled, onAdminMotionChange, prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";

const MAX_STRETCH = 40;
const INFLUENCE = 88;

function roundedRectPath(
  width: number,
  height: number,
  radius: number,
  stretch: number,
  focusY: number,
  rtl: boolean
) {
  const r = Math.min(radius, width / 2, height / 2);
  const s = Math.max(0, stretch);
  const y = Math.min(height - r - 18, Math.max(r + 18, focusY));
  const bulge = 56;

  if (rtl) {
    // Shift entire rect right by MAX_STRETCH so left bulge stays in positive SVG coordinates
    const ox = MAX_STRETCH;
    return [
      `M ${ox + r} 0`,
      `H ${ox + width - r}`,
      `Q ${ox + width} 0 ${ox + width} ${r}`,
      `V ${height - r}`,
      `Q ${ox + width} ${height} ${ox + width - r} ${height}`,
      `H ${ox + r}`,
      `Q ${ox} ${height} ${ox} ${height - r}`,
      `L ${ox} ${Math.min(height - r, y + bulge)}`,
      `C ${ox} ${y + bulge * 0.45}, ${ox - s} ${y + bulge * 0.28}, ${ox - s} ${y}`,
      `C ${ox - s} ${y - bulge * 0.28}, ${ox} ${y - bulge * 0.45}, ${ox} ${Math.max(r, y - bulge)}`,
      `L ${ox} ${r}`,
      `Q ${ox} 0 ${ox + r} 0`,
      "Z",
    ].join(" ");
  }

  return [
    `M ${r} 0`,
    `H ${width - r}`,
    `Q ${width} 0 ${width} ${r}`,
    `L ${width} ${Math.max(r, y - bulge)}`,
    `C ${width} ${y - bulge * 0.45}, ${width + s} ${y - bulge * 0.28}, ${width + s} ${y}`,
    `C ${width + s} ${y + bulge * 0.28}, ${width} ${y + bulge * 0.45}, ${width} ${Math.min(height - r, y + bulge)}`,
    `L ${width} ${height - r}`,
    `Q ${width} ${height} ${width - r} ${height}`,
    `H ${r}`,
    `Q 0 ${height} 0 ${height - r}`,
    `V ${r}`,
    `Q 0 0 ${r} 0`,
    "Z",
  ].join(" ");
}

export function LiquidSidebar({
  width,
  expanded,
  bulgeLeft = false,
  children,
}: {
  width: number;
  expanded: boolean;
  bulgeLeft?: boolean;
  children: React.ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const drawRef = useRef<() => void>(() => {});
  const wakeRef = useRef<() => void>(() => {});
  const rectRef = useRef<DOMRect | null>(null);
  const rectStaleRef = useRef(true);
  const lastSvgWidthRef = useRef(-1);
  const [enabled, setEnabled] = useState(false);
  const isRtl = bulgeLeft;
  const enabledRef = useRef(false);
  const bulgeRef = useRef(isRtl);
  enabledRef.current = enabled;
  bulgeRef.current = isRtl;
  const widthRef = useRef(width);
  widthRef.current = width;
  const state = useRef({
    stretch: 0,
    stretchVel: 0,
    focusY: 160,
    focusVel: 0,
    targetStretch: 0,
    targetY: 160,
    height: 640,
    width,
  });

  drawRef.current = () => {
    const s = state.current;
    const path = pathRef.current;
    if (!path) return;
    path.setAttribute(
      "d",
      roundedRectPath(s.width, s.height, 28, enabledRef.current ? s.stretch : 0, s.focusY, bulgeRef.current)
    );
    const svgWidth = s.width + MAX_STRETCH + 8;
    if (lastSvgWidthRef.current !== svgWidth) {
      const svg = path.ownerSVGElement;
      if (svg) {
        svg.setAttribute("width", String(svgWidth));
        lastSvgWidthRef.current = svgWidth;
      }
    }
  };

  useEffect(() => {
    const sync = () => {
      const reduce = prefersReducedMotion();
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const noHover = window.matchMedia("(hover: none)").matches;
      setEnabled(!reduce && !coarse && !noHover);
    };
    sync();
    return onAdminMotionChange(() => {
      sync();
      if (!adminMotionEnabled() && (state.current.targetStretch !== 0 || state.current.stretch > 0.05)) {
        state.current.targetStretch = 0;
        wakeRef.current();
      }
    });
  }, []);

  // Shared rAF loop. It stops when the spring settles and wakes on pointer move.
  useEffect(() => {
    if (!enabled) {
      state.current.stretch = 0;
      state.current.stretchVel = 0;
      drawRef.current();
      wakeRef.current = () => {};
      return;
    }

    let unsubscribe: (() => void) | null = null;
    const stop = () => {
      if (!unsubscribe) return;
      const u = unsubscribe;
      unsubscribe = null;
      u();
    };

    const wake = () => {
      if (unsubscribe) return;
      unsubscribe = subscribeAdminFrame((dt) => {
        const s = state.current;
        const stiffness = 170;
        const damping = 12;

        const stretchForce = (s.targetStretch - s.stretch) * stiffness;
        s.stretchVel += stretchForce * dt;
        s.stretchVel *= Math.exp(-damping * dt);
        s.stretch += s.stretchVel * dt;

        const yForce = (s.targetY - s.focusY) * 220;
        s.focusVel += yForce * dt;
        s.focusVel *= Math.exp(-16 * dt);
        s.focusY += s.focusVel * dt;

        drawRef.current();

        const settled =
          Math.abs(s.targetStretch - s.stretch) < 0.05 &&
          Math.abs(s.stretchVel) < 0.05 &&
          Math.abs(s.targetY - s.focusY) < 0.05 &&
          Math.abs(s.focusVel) < 0.05;
        if (settled) {
          s.stretch = s.targetStretch;
          s.focusY = s.targetY;
          s.stretchVel = 0;
          s.focusVel = 0;
          drawRef.current();
          unsubscribe = null;
          return false;
        }
      });
    };

    wakeRef.current = wake;
    drawRef.current();
    return () => {
      stop();
      wakeRef.current = () => {};
    };
  }, [enabled, isRtl]);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const sync = (widthPx: number, heightPx: number) => {
      state.current.width = widthPx > 1 ? widthPx : widthRef.current;
      state.current.height = heightPx > 1 ? heightPx : state.current.height;
      rectStaleRef.current = true;
      drawRef.current();
    };
    const rect = wrap.getBoundingClientRect();
    rectRef.current = rect;
    rectStaleRef.current = false;
    sync(rect.width, rect.height);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      sync(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!enabled) return;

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
      const dist = isRtl ? rect.left - event.clientX : event.clientX - rect.right;
      const insideY = event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (insideY && dist > -18 && dist < INFLUENCE) {
        const proximity = 1 - Math.max(0, dist) / INFLUENCE;
        s.targetStretch = MAX_STRETCH * proximity;
        s.targetY = event.clientY - rect.top;
        wakeRef.current();
      } else if (s.targetStretch !== 0 || s.stretch > 0.05) {
        s.targetStretch = 0;
        wakeRef.current();
      }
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
    };
  }, [enabled, isRtl]);

  return (
    <div
      ref={wrapRef}
      className={`admin-rail-glass relative h-full w-full${expanded ? " is-rail-expanded" : ""}`}
    >
      <svg
        className="pointer-events-none absolute inset-y-0 overflow-visible"
        style={isRtl ? { right: 0, left: -MAX_STRETCH } : { left: 0 }}
        height="100%"
        aria-hidden
      >
        <path ref={pathRef} className="admin-rail-fill" fill="var(--admin-dark)" />
      </svg>
      <div className="admin-rail-inner relative z-10 flex h-full flex-col overflow-x-hidden rounded-[28px]">{children}</div>
    </div>
  );
}
