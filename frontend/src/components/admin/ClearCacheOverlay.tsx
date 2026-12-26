"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const COLS = ["#BA7517", "#878787", "#EF9F27"];
const BARS: [number, number, number, number][] = [
  [30, 30, 120, 14], [30, 56, 240, 8], [30, 72, 200, 8],
  [30, 100, 70, 50], [115, 100, 70, 50], [200, 100, 70, 50],
];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function ClearCacheOverlay({ task, onClose }: {
  task: Promise<unknown>;
  onClose: (error?: unknown) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.setTransform(2, 0, 0, 2, 0, 0);
    const dust = Array.from({ length: 420 }, () => ({
      x: 20 + Math.random() * 260,
      y: 20 + Math.random() * 140,
      r: 0.6 + Math.random() * 2,
      k: Math.random(),
      c: COLS[(Math.random() * 3) | 0],
    }));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, now = 0, alive = true;
    let start: number | null = null;
    let settled: number | null = null;
    let error: unknown;

    task.then(
      () => { if (alive) settled = now; },
      (e) => { if (alive) { error = e ?? new Error("Clear cache failed"); settled = now; } },
    );

    const frame = (ts: number) => {
      if (start === null) start = ts;
      now = ts - start;
      const p = reduce ? 1 : clamp(now / 2700);
      c.clearRect(0, 0, 300, 180);
      c.fillStyle = "rgba(135,135,135,.25)";
      BARS.forEach((b) => c.fillRect(...b));

      const bx = -30 + p * 360;
      for (const q of dust) {
        const h = clamp((bx - q.x) / 70);
        const a = 1 - h;
        if (a <= 0) continue;
        c.globalAlpha = a;
        c.fillStyle = q.c;
        c.beginPath();
        c.arc(q.x + h * (60 + q.k * 90), q.y - Math.sin(h * 3) * 40 * q.k, q.r, 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;

      if (p < 1) {
        const sw = Math.sin(p * 30) * 8;
        c.strokeStyle = "#854F0B";
        c.lineWidth = 7;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(bx + 40, 10);
        c.lineTo(bx + sw, 110);
        c.stroke();
        c.strokeStyle = "#EF9F27";
        c.lineWidth = 2;
        for (let k = -7; k <= 7; k++) {
          c.beginPath();
          c.moveTo(bx + sw + k * 2, 108);
          c.lineTo(bx + sw * 2 + k * 5 - 8, 165);
          c.stroke();
        }
      }

      if (settled !== null) {
        const at = Math.max(reduce ? 0 : 2736, settled);
        if (now >= at) {
          if (error !== undefined) { closeRef.current(error); return; }
          const k = clamp((now - at) / 360);
          if (k > 0) {
            c.fillStyle = "#1D9E75";
            c.beginPath();
            c.arc(150, 90, 28 * Math.min(1, k * 1.15), 0, 7);
            c.fill();
            c.strokeStyle = "#fff";
            c.lineWidth = 4;
            c.lineCap = "round";
            c.lineJoin = "round";
            c.globalAlpha = k;
            c.beginPath();
            c.moveTo(138, 90);
            c.lineTo(147, 99);
            c.lineTo(164, 81);
            c.stroke();
            c.globalAlpha = 1;
          }
          if (now >= at + 864) { closeRef.current(); return; }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [task]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Clearing cache"
      style={{ position: "fixed", inset: 0, zIndex: 9999, display: "grid",
        placeItems: "center", background: "rgba(0,0,0,.5)" }}>
      <canvas ref={ref} width={600} height={360}
        style={{ width: "min(600px, 92vw)", borderRadius: 12,
          background: "var(--admin-card, #efefef)" }} />
    </div>,
    document.body,
  );
}
