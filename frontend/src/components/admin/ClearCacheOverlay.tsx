"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tr } from "@/lib/i18n";

export interface ClearCacheResult {
  freed_bytes?: number | null;
  message?: string;
}

const COLORS = ["#b98545", "#9ba6b1", "#f1ad52", "#d77a36"];
const FLOAT_COLORS = ["#C7D2FE", "#818CF8", "#A5B4FC", "#E0E7FF", "#6366F1"];
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const roundedRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

function formatBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = value >= 100 ? Math.round(value) : value >= 10 ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100;
  return `${rounded} ${units[unit]}`;
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, rotation = 0) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (i * Math.PI) / 4;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawBrush(ctx: CanvasRenderingContext2D, sweep: number, progress: number, elapsed: number) {
  const bounce = Math.sin(progress * Math.PI * 14) * 5;
  const scrub = Math.sin(elapsed * 0.017) * 7;
  const sway = Math.sin(progress * Math.PI * 10) * 0.035;

  // Soft contact shadow and cleaning glow under the bristles.
  ctx.save();
  const contact = ctx.createRadialGradient(sweep, 314, 4, sweep, 314, 78);
  contact.addColorStop(0, "rgba(224, 231, 255, 0.34)");
  contact.addColorStop(0.45, "rgba(129, 140, 248, 0.16)");
  contact.addColorStop(1, "rgba(99, 102, 241, 0)");
  ctx.fillStyle = contact;
  ctx.fillRect(sweep - 100, 236, 200, 160);
  ctx.restore();

  ctx.save();
  ctx.translate(sweep - 16 + scrub, 268 + bounce);
  ctx.rotate(-0.42 + sway);
  ctx.scale(1.72, 1.72);

  // Wooden handle with gradient, grain and a glossy highlight.
  const handleGrad = ctx.createLinearGradient(-8, -62, 16, -4);
  handleGrad.addColorStop(0, "#5C3317");
  handleGrad.addColorStop(0.28, "#A56831");
  handleGrad.addColorStop(0.5, "#E7B06B");
  handleGrad.addColorStop(0.7, "#B87333");
  handleGrad.addColorStop(1, "#6B3B1B");
  ctx.strokeStyle = handleGrad;
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.bezierCurveTo(4, -22, 14, -39, 27, -59);
  ctx.stroke();

  ctx.strokeStyle = "rgba(48, 24, 8, 0.45)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(4, -10);
  ctx.bezierCurveTo(8, -25, 17, -40, 29, -57);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 238, 196, 0.62)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2, -12);
  ctx.bezierCurveTo(2, -27, 11, -41, 23, -56);
  ctx.stroke();

  // Hanging hole at the handle end.
  ctx.fillStyle = "rgba(46, 24, 8, 0.72)";
  ctx.beginPath();
  ctx.arc(25, -55, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Brushed brass ferrule with rivets and specular sheen.
  const ferruleGrad = ctx.createLinearGradient(-20, -8, 18, 10);
  ferruleGrad.addColorStop(0, "#6D4A1D");
  ferruleGrad.addColorStop(0.24, "#D9A34E");
  ferruleGrad.addColorStop(0.48, "#FFF0BC");
  ferruleGrad.addColorStop(0.68, "#C58A36");
  ferruleGrad.addColorStop(1, "#76501F");
  roundedRect(ctx, -18, -9, 36, 19, 5.5);
  ctx.fillStyle = ferruleGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(63, 38, 10, 0.6)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "rgba(74, 44, 14, 0.65)";
  for (const rivet of [-10, 10]) {
    ctx.beginPath();
    ctx.arc(rivet, -0.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(255, 250, 224, 0.72)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-13, -5.5);
  ctx.lineTo(12, -5.5);
  ctx.stroke();

  // Dense bristle bed.
  const bristleGrad = ctx.createLinearGradient(0, 6, 0, 45);
  bristleGrad.addColorStop(0, "#8D5C22");
  bristleGrad.addColorStop(0.3, "#D89A3E");
  bristleGrad.addColorStop(0.68, "#F6C869");
  bristleGrad.addColorStop(1, "#FCE7B0");
  ctx.fillStyle = bristleGrad;
  ctx.beginPath();
  ctx.moveTo(-16, 8);
  ctx.quadraticCurveTo(-23, 27, -16, 42);
  ctx.quadraticCurveTo(0, 47, 16, 42);
  ctx.quadraticCurveTo(23, 27, 16, 8);
  ctx.closePath();
  ctx.fill();

  // Individual curved bristles that flex while scrubbing.
  ctx.lineCap = "round";
  for (let i = -16; i <= 16; i++) {
    const baseX = i * 1.02;
    const swayOffset = Math.sin(progress * Math.PI * 16 + i * 0.34) * (2.1 + Math.abs(i) * 0.05);
    const length = 34 + Math.abs(i) * 0.25 + (i % 3) * 1.2;
    ctx.strokeStyle =
      i % 4 === 0
        ? "rgba(255, 245, 210, 0.92)"
        : i % 4 === 1
          ? "rgba(137, 84, 28, 0.78)"
          : i % 4 === 2
            ? "rgba(248, 198, 104, 0.9)"
            : "rgba(183, 119, 44, 0.8)";
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(baseX, 8);
    ctx.quadraticCurveTo(baseX + i * 0.16 + swayOffset * 0.4, 24, baseX + i * 0.32 + swayOffset, length);
    ctx.stroke();
  }

  // Light catching the damp bristle tips.
  ctx.strokeStyle = "rgba(255, 250, 226, 0.72)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-11, 40);
  ctx.quadraticCurveTo(0, 44, 11, 40);
  ctx.stroke();

  ctx.restore();
}

const OVERLAY_CSS = `
.cc-root {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: 24px;
  color: #0F172A;
  font-family: var(--font-manrope), var(--font-jakarta), var(--font-bengali), var(--font-cairo), sans-serif;
  background: transparent;
  animation: ccFadeIn 0.28s ease-out both;
}
.cc-content {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(360px, 86vw);
}
.cc-scene {
  position: relative;
  width: 100%;
  aspect-ratio: 360 / 420;
}
.cc-art,
.cc-canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
.cc-art { z-index: 10; }
.cc-canvas { z-index: 30; pointer-events: none; }
.cc-badge {
  position: absolute;
  left: 50%;
  top: 18.57%;
  width: 25.56%;
  z-index: 20;
  transform: translateX(-50%);
}
.cc-badge-svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  filter: drop-shadow(0 10px 28px rgba(129, 140, 248, 0.7));
  animation: ccBadgeIn 0.42s cubic-bezier(0.2, 0.9, 0.3, 1.18) both;
}
.cc-tick {
  fill: none;
  stroke: #FFFFFF;
  stroke-width: 11;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 72;
  stroke-dashoffset: 72;
  animation: ccTickDraw 0.42s ease-out 0.16s forwards;
}
.cc-copy {
  min-height: 94px;
  padding-top: 4px;
  text-align: center;
}
.cc-heading {
  margin: 0;
  font-size: clamp(24px, 6.8vw, 28px);
  line-height: 1.2;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: #0F172A;
  text-shadow: 0 2px 18px rgba(255, 255, 255, 0.85);
}
.cc-sub {
  margin: 12px 0 0;
  font-size: 16px;
  line-height: 1.4;
  font-weight: 600;
  color: #475569;
  text-shadow: 0 2px 14px rgba(255, 255, 255, 0.75);
}
.cc-error-text {
  color: #B42318;
  font-size: clamp(22px, 6vw, 26px);
}
.cc-layer-top {
  animation: ccLayerLift 1.3s cubic-bezier(0.4, 0, 0.2, 1) 0.5s both;
  filter: drop-shadow(0 8px 14px rgba(2, 6, 23, 0.3));
}
.cc-layer-mid {
  animation: ccLayerLift 1.5s cubic-bezier(0.4, 0, 0.2, 1) 1.8s both;
  filter: drop-shadow(0 8px 14px rgba(2, 6, 23, 0.28));
}
.cc-layer-bottom {
  filter: drop-shadow(0 18px 22px rgba(2, 6, 23, 0.48));
}
@keyframes ccFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes ccLayerLift {
  0% { transform: translateY(0) scale(1); opacity: 1; }
  16% { transform: translateY(-4px) scale(1.015); opacity: 1; }
  58% { opacity: 0.58; }
  100% { transform: translateY(-46px) scale(1.02); opacity: 0; }
}
@keyframes ccBadgeIn {
  0% { opacity: 0; transform: scale(0.25); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes ccTickDraw {
  to { stroke-dashoffset: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .cc-root, .cc-layer-top, .cc-layer-mid, .cc-badge-svg, .cc-tick { animation: none !important; }
  .cc-tick { stroke-dashoffset: 0; }
}
`;

export function ClearCacheOverlay({ task, onClose }: {
  task: Promise<ClearCacheResult>;
  onClose: (error?: unknown) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [phase, setPhase] = useState<"working" | "success" | "error">("working");
  const [freedBytes, setFreedBytes] = useState<number | null>(null);
  const [showReady, setShowReady] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReducedMotion(reduced);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!reduced && (!canvas || !ctx)) return;
    if (ctx) ctx.setTransform(2, 0, 0, 2, 0, 0);

    const dust = Array.from({ length: 175 }, () => ({
      x: 38 + Math.random() * 284,
      y: 92 + Math.random() * 252,
      r: 0.5 + Math.random() * 1.8,
      drift: (Math.random() - 0.5) * 32,
      color: COLORS[(Math.random() * COLORS.length) | 0],
    }));
    const floaters = Array.from({ length: 30 }, () => ({
      x: 42 + Math.random() * 276,
      y: 300 + Math.random() * 88,
      rise: 145 + Math.random() * 95,
      size: 3 + Math.random() * 6,
      delay: Math.random() * 1500,
      duration: 1650 + Math.random() * 1450,
      drift: (Math.random() - 0.5) * 58,
      rotation: (Math.random() - 0.5) * 2.6,
      color: FLOAT_COLORS[(Math.random() * FLOAT_COLORS.length) | 0],
    }));
    const sparkles = Array.from({ length: 16 }, () => ({
      x: 54 + Math.random() * 252,
      y: 160 + Math.random() * 170,
      size: 2 + Math.random() * 2.6,
      phase: Math.random() * Math.PI * 2,
    }));
    const bubbles = Array.from({ length: 12 }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 16 + Math.random() * 34,
      size: 1.6 + Math.random() * 3.4,
      phase: Math.random() * Math.PI * 2,
    }));

    let frameId = 0;
    let elapsed = 0;
    let startedAt: number | null = null;
    let hiddenAt: number | null = null;
    let pausedTotal = 0;
    let settledAt: number | null = null;
    let outcome: "success" | "error" | null = null;
    let result: ClearCacheResult = {};
    let error: unknown;
    let alive = true;
    let badgeShown = false;
    let readyShown = false;
    let errorShown = false;

    const onVisibility = () => {
      if (!alive) return;
      if (document.hidden) {
        if (frameId) {
          cancelAnimationFrame(frameId);
          frameId = 0;
        }
        if (hiddenAt === null) hiddenAt = performance.now();
      } else {
        if (hiddenAt !== null) {
          pausedTotal += performance.now() - hiddenAt;
          hiddenAt = null;
        }
        if (!frameId) frameId = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    task.then(
      (value) => {
        if (!alive) return;
        outcome = "success";
        result = value ?? {};
        settledAt = elapsed;
      },
      (reason) => {
        if (!alive) return;
        outcome = "error";
        error = reason ?? new Error("Cache clear failed");
        settledAt = elapsed;
      },
    );

    const draw = (timestamp: number) => {
      if (!alive) return;
      if (document.hidden) {
        frameId = 0;
        if (hiddenAt === null) hiddenAt = performance.now();
        return;
      }
      if (startedAt === null) startedAt = timestamp;
      elapsed = timestamp - startedAt - pausedTotal;

      if (reduced) {
        if (outcome === "success" && !badgeShown) {
          badgeShown = true;
          setFreedBytes(typeof result.freed_bytes === "number" ? result.freed_bytes : null);
          setPhase("success");
          setShowReady(true);
        }
        if (outcome === "error" && !errorShown) {
          errorShown = true;
          setPhase("error");
        }
        if (outcome === "success" && badgeShown && elapsed >= (settledAt ?? 0) + 1400) {
          closeRef.current();
          return;
        }
        if (outcome === "error" && errorShown && elapsed >= (settledAt ?? 0) + 2200) {
          closeRef.current(error);
          return;
        }
        frameId = requestAnimationFrame(draw);
        return;
      }

      if (!ctx) return;
      ctx.clearRect(0, 0, 360, 420);

      if (outcome === "error" && !errorShown) {
        errorShown = true;
        setPhase("error");
      }
      if (errorShown) {
        if (elapsed >= (settledAt ?? 0) + 2200) {
          closeRef.current(error);
          return;
        }
        frameId = requestAnimationFrame(draw);
        return;
      }

      const badgeStart = outcome === "success" ? Math.max(4100, settledAt ?? 0) : null;
      if (badgeStart !== null && !badgeShown && elapsed >= badgeStart) {
        badgeShown = true;
        setFreedBytes(typeof result.freed_bytes === "number" ? result.freed_bytes : null);
        setPhase("success");
      }
      if (badgeShown && badgeStart !== null && !readyShown && elapsed >= badgeStart + 820) {
        readyShown = true;
        setShowReady(true);
      }
      if (badgeShown && badgeStart !== null && elapsed >= badgeStart + 1450) {
        closeRef.current();
        return;
      }

      const particlesStop =
        outcome === "success"
          ? Math.max(4700, settledAt ?? 0)
          : outcome === "error"
            ? (settledAt ?? elapsed)
            : Number.POSITIVE_INFINITY;

      // Small glowing squares drift upward while the cache is being cleared.
      if (elapsed >= 700 && elapsed <= particlesStop) {
        const fadeOut = particlesStop === Infinity ? 1 : clamp((particlesStop - elapsed) / 260);
        for (const floater of floaters) {
          const local = elapsed - 700 - floater.delay;
          if (local < 0) continue;
          const t = (local % floater.duration) / floater.duration;
          const alpha = (t < 0.15 ? t / 0.15 : t > 0.82 ? (1 - t) / 0.18 : 1) * fadeOut;
          if (alpha <= 0) continue;
          ctx.save();
          ctx.translate(
            floater.x + floater.drift * t,
            floater.y - floater.rise * t + Math.sin(t * Math.PI * 2) * 5,
          );
          ctx.rotate(floater.rotation * t);
          ctx.globalAlpha = alpha * 0.95;
          ctx.fillStyle = floater.color;
          ctx.shadowColor = "rgba(165, 180, 252, 0.65)";
          ctx.shadowBlur = 8;
          ctx.fillRect(-floater.size / 2, -floater.size / 2, floater.size, floater.size);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }

      const brushProgress = clamp((elapsed - 280) / 3500);
      const sweep = 40 + brushProgress * 290;

      // Dirt on the cache stack fades as the brush passes across it.
      if (elapsed < 3900) {
        for (const particle of dust) {
          const cleaned = clamp((sweep - particle.x) / 40);
          if (cleaned > 0.98) continue;
          ctx.globalAlpha = 0.92 * (1 - cleaned);
          ctx.fillStyle = particle.color;
          ctx.beginPath();
          ctx.arc(
            particle.x + cleaned * particle.drift,
            particle.y - Math.sin(cleaned * Math.PI) * 15,
            particle.r * (1 - cleaned * 0.35),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Bright trail and fresh sparkles left behind by the moving brush.
      if (elapsed >= 240 && brushProgress < 1) {
        ctx.save();
        const trail = ctx.createRadialGradient(sweep, 272, 8, sweep, 272, 108);
        trail.addColorStop(0, "rgba(224, 231, 255, 0.3)");
        trail.addColorStop(0.45, "rgba(129, 140, 248, 0.14)");
        trail.addColorStop(1, "rgba(99, 102, 241, 0)");
        ctx.fillStyle = trail;
        ctx.fillRect(sweep - 120, 164, 240, 216);
        ctx.strokeStyle = "rgba(224, 231, 255, 0.6)";
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        ctx.shadowColor = "#A5B4FC";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(sweep - 112, 296);
        ctx.quadraticCurveTo(sweep - 86, 242, sweep - 36, 226);
        ctx.stroke();
        ctx.restore();

        for (const sparkle of sparkles) {
          const near = Math.max(0, 1 - Math.abs(sweep - sparkle.x) / 58);
          const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 0.014 + sparkle.phase);
          const alpha = near * twinkle;
          if (alpha <= 0.04) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(sparkle.x, sparkle.y);
          ctx.rotate(sparkle.phase + elapsed * 0.0007);
          ctx.fillStyle = "#FFFFFF";
          ctx.shadowColor = "#A5B4FC";
          ctx.shadowBlur = 12;
          drawStar(ctx, 0, 0, sparkle.size * 2.4, sparkle.size * 0.55);
          ctx.fill();
          ctx.restore();
        }
      }

      // The larger realistic brush stays in front and overlaps the whole layer stack.
      if (elapsed >= 240 && brushProgress < 1) {
        drawBrush(ctx, sweep, brushProgress, elapsed);

        // Tiny foam bubbles around the bristles while scrubbing.
        ctx.save();
        for (const bubble of bubbles) {
          const angle = bubble.angle + elapsed * 0.0018;
          const bx = sweep - 10 + Math.cos(angle) * bubble.radius + Math.sin(elapsed * 0.004 + bubble.phase) * 6;
          const by = 306 + Math.sin(angle * 1.3) * bubble.radius * 0.45 - Math.abs(Math.cos(angle)) * 8;
          ctx.globalAlpha = 0.42 + 0.28 * Math.sin(elapsed * 0.006 + bubble.phase);
          ctx.fillStyle = "rgba(224, 231, 255, 0.55)";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(bx, by, bubble.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      frameId = requestAnimationFrame(draw);
    };

    if (!document.hidden) frameId = requestAnimationFrame(draw);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisibility);
      cancelAnimationFrame(frameId);
    };
  }, [task]);

  const freedLabel =
    freedBytes !== null ? tr("{size} freed", { size: formatBytes(freedBytes) }) : tr("Cache cleared");
  const heading =
    phase === "error"
      ? tr("Couldn’t clear cache. Try again")
      : phase === "success"
        ? freedLabel
        : tr("Clearing cache");

  const backdropStyle = {
    position: "fixed" as const,
    inset: 0,
    zIndex: 9999,
    display: "grid",
    placeItems: "center",
    padding: 24,
    color: "#0F172A",
    fontFamily: "var(--font-manrope), var(--font-jakarta), var(--font-bengali), var(--font-cairo), sans-serif",
    background: "transparent",
  };

  if (reducedMotion) {
    return createPortal(
      <div role="dialog" aria-modal="true" aria-label={tr("Clearing cache")} style={backdropStyle}>
        <div
          aria-live="polite"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 14,
            maxWidth: 320,
            textAlign: "center",
          }}
        >
          {phase === "success" && (
            <svg width="76" height="76" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="48" fill="#4F46E5" />
              <path
                d="M27 51 L43 67 L74 32"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="11"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <p
            style={{
              margin: 0,
              fontSize: 28,
              lineHeight: 1.2,
              fontWeight: 800,
              color: phase === "error" ? "#B42318" : "#0F172A",
              textShadow: "0 2px 18px rgba(255, 255, 255, 0.85)",
            }}
          >
            {heading}
          </p>
          {phase === "success" && (
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.4, fontWeight: 600, color: "#475569" }}>
              {tr("Your app is ready")}
            </p>
          )}
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr("Clearing cache")}
      aria-busy={phase === "working"}
      className="cc-root"
    >
      <style>{OVERLAY_CSS}</style>
      <div className="cc-content">
        <div className="cc-scene">
          <svg className="cc-art" viewBox="0 0 360 420" aria-hidden="true">
            <defs>
              <linearGradient id="ccTopFace" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E0E7FF" />
                <stop offset="100%" stopColor="#C7D2FE" />
              </linearGradient>
              <linearGradient id="ccTopLeft" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#C9D4FF" />
                <stop offset="100%" stopColor="#B4C2FC" />
              </linearGradient>
              <linearGradient id="ccTopRight" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#B8C5FE" />
                <stop offset="100%" stopColor="#A3B2F8" />
              </linearGradient>
              <linearGradient id="ccMidFace" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#A0AAFF" />
                <stop offset="100%" stopColor="#818CF8" />
              </linearGradient>
              <linearGradient id="ccMidLeft" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#8794F8" />
                <stop offset="100%" stopColor="#707CF2" />
              </linearGradient>
              <linearGradient id="ccMidRight" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7C88F3" />
                <stop offset="100%" stopColor="#6470E8" />
              </linearGradient>
              <linearGradient id="ccBottomFace" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6B63EE" />
                <stop offset="100%" stopColor="#4F46E5" />
              </linearGradient>
              <linearGradient id="ccBottomLeft" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#4F46E5" />
                <stop offset="100%" stopColor="#4338CA" />
              </linearGradient>
              <linearGradient id="ccBottomRight" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#4338CA" />
                <stop offset="100%" stopColor="#3730A3" />
              </linearGradient>
            </defs>
            <ellipse cx="180" cy="398" rx="130" ry="15" fill="rgba(30, 27, 75, 0.22)" />
            <g className="cc-layer-bottom">
              <polygon points="30,262 180,184 330,262 180,340" fill="url(#ccBottomFace)" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
              <polygon points="30,262 180,340 180,368 30,290" fill="url(#ccBottomLeft)" />
              <polygon points="180,340 330,262 330,290 180,368" fill="url(#ccBottomRight)" />
            </g>
            <g className="cc-layer-mid">
              <polygon points="30,204 180,126 330,204 180,282" fill="url(#ccMidFace)" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
              <polygon points="30,204 180,282 180,310 30,232" fill="url(#ccMidLeft)" />
              <polygon points="180,282 330,204 330,232 180,310" fill="url(#ccMidRight)" />
            </g>
            <g className="cc-layer-top">
              <polygon points="30,146 180,68 330,146 180,224" fill="url(#ccTopFace)" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
              <polygon points="30,146 180,224 180,252 30,174" fill="url(#ccTopLeft)" />
              <polygon points="180,224 330,146 330,174 180,252" fill="url(#ccTopRight)" />
            </g>
          </svg>
          <canvas ref={canvasRef} width={720} height={840} className="cc-canvas" />
          {phase === "success" && (
            <div className="cc-badge" aria-hidden="true">
              <svg className="cc-badge-svg" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="48" fill="#4F46E5" />
                <path className="cc-tick" d="M27 51 L43 67 L74 32" />
              </svg>
            </div>
          )}
        </div>
        <div className="cc-copy" aria-live="polite">
          <p className={`cc-heading${phase === "error" ? " cc-error-text" : ""}`}>{heading}</p>
          {phase === "success" && showReady && <p className="cc-sub">{tr("Your app is ready")}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
