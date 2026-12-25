"use client";

import React, { useEffect, useRef, useState } from "react";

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
  children,
}: {
  width: number;
  expanded: boolean;
  children: React.ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [isRtl, setIsRtl] = useState(false);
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

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const noHover = window.matchMedia("(hover: none)").matches;
    setEnabled(!reduce && !coarse && !noHover);

    const syncDir = () => setIsRtl(document.documentElement.dir === "rtl");
    syncDir();
    const mo = new MutationObserver(syncDir);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();

    const draw = () => {
      const s = state.current;
      const path = pathRef.current;
      if (!path) return;
      path.setAttribute("d", roundedRectPath(s.width, s.height, 28, enabled ? s.stretch : 0, s.focusY, isRtl));
      const svg = path.ownerSVGElement;
      if (svg) svg.setAttribute("width", String(s.width + MAX_STRETCH + 8));
    };

    if (!enabled) {
      const follow = () => {
        draw();
        frame = requestAnimationFrame(follow);
      };
      frame = requestAnimationFrame(follow);
      return () => cancelAnimationFrame(frame);
    }

    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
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

      draw();
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [enabled, width, isRtl]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      state.current.height = rect.height;
      state.current.width = rect.width;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const onMove = (event: PointerEvent) => {
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dist = isRtl ? rect.left - event.clientX : event.clientX - rect.right;
      const insideY = event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (insideY && dist > -18 && dist < INFLUENCE) {
        const proximity = 1 - Math.max(0, dist) / INFLUENCE;
        state.current.targetStretch = MAX_STRETCH * proximity;
        state.current.targetY = event.clientY - rect.top;
      } else {
        state.current.targetStretch = 0;
      }
    };

    const onLeave = () => {
      state.current.targetStretch = 0;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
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
        width={width + MAX_STRETCH + 8}
        height="100%"
        aria-hidden
      >
        <path
          ref={pathRef}
          className="admin-rail-fill"
          d={roundedRectPath(width, 640, 28, 0, 160, isRtl)}
          fill="var(--admin-dark)"
        />
      </svg>
      <div className="admin-rail-inner relative z-10 flex h-full flex-col overflow-x-hidden rounded-[28px]">{children}</div>
    </div>
  );
}
