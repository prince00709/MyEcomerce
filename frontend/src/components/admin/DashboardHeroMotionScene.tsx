"use client";

import React, { useEffect, useRef, useState } from "react";
import { Activity, Truck } from "lucide-react";
import { tr } from "@/lib/i18n";

const BUILDINGS = [
  { x: 10, w: 34, h: 30, wins: [16, 28] },
  { x: 52, w: 30, h: 24, wins: [58, 70] },
  { x: 90, w: 36, h: 34, wins: [96, 110] },
  { x: 134, w: 28, h: 22, wins: [140, 150] },
  { x: 170, w: 34, h: 28, wins: [176, 190] },
  { x: 212, w: 32, h: 36, wins: [218, 232] },
  { x: 252, w: 30, h: 24, wins: [258, 270] },
  { x: 290, w: 38, h: 32, wins: [298, 314] },
  { x: 336, w: 28, h: 26, wins: [342, 352] },
  { x: 372, w: 36, h: 34, wins: [378, 394] },
  { x: 416, w: 32, h: 22, wins: [422, 434] },
  { x: 456, w: 34, h: 30, wins: [462, 476] },
  { x: 498, w: 30, h: 36, wins: [504, 516] },
  { x: 536, w: 36, h: 26, wins: [544, 558] },
  { x: 580, w: 32, h: 32, wins: [586, 598] },
  { x: 620, w: 34, h: 24, wins: [626, 640] },
  { x: 662, w: 38, h: 34, wins: [670, 686] },
  { x: 708, w: 30, h: 28, wins: [714, 726] },
  { x: 746, w: 36, h: 36, wins: [754, 768] },
  { x: 790, w: 32, h: 24, wins: [796, 808] },
  { x: 830, w: 34, h: 30, wins: [836, 850] },
  { x: 872, w: 36, h: 34, wins: [878, 894] },
  { x: 916, w: 30, h: 26, wins: [922, 934] },
  { x: 954, w: 36, h: 32, wins: [960, 976] },
  { x: 998, w: 34, h: 28, wins: [1004, 1018] },
  { x: 1040, w: 38, h: 34, wins: [1048, 1064] },
  { x: 1086, w: 32, h: 24, wins: [1092, 1104] },
  { x: 1126, w: 36, h: 30, wins: [1132, 1148] },
  { x: 1170, w: 30, h: 34, wins: [1176, 1188] },
];

const PULSE_BARS = [18, 28, 36, 26, 44, 52, 40, 34, 48, 56, 38, 26, 42, 50, 30];

// Windows are rendered as HTML spans (not SVG rects) so their twinkle animation is
// composited by the GPU instead of repainting the whole skyline SVG every frame.
const SKYLINE_WINDOWS = BUILDINGS.flatMap((b, bi) =>
  b.wins.map((wx, wi) => ({
    x: wx,
    y: 52 - b.h + 6,
    delay: ((bi * 3 + wi * 7) % 11) * 0.45,
  }))
);

export const DashboardHeroMotionScene = React.memo(function DashboardHeroMotionScene({
  accent = "var(--admin-accent)",
}: {
  accent?: string;
}) {
  const [scene, setScene] = useState<"truck" | "pulse">("truck");
  const rootRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const pausedRef = useRef(false);

  // Pause CSS/SMIL animations directly on DOM refs when offscreen or tab hidden (0 React re-renders).
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let visible = true;
    const apply = () => {
      const nextPaused = !visible || document.hidden;
      pausedRef.current = nextPaused;
      el.classList.toggle("admin-hero-paused", nextPaused);
      const svg = svgRef.current;
      if (svg) {
        if (nextPaused) svg.pauseAnimations?.();
        else svg.unpauseAnimations?.();
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        apply();
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    document.addEventListener("visibilitychange", apply);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", apply);
      el.classList.remove("admin-hero-paused");
    };
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (pausedRef.current) svg.pauseAnimations?.();
    else svg.unpauseAnimations?.();
  }, [scene]);

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 overflow-hidden"
    >
      {/* Compact Scene Toggle (Truck Skyline / Live Pulse Wave) */}
      <div className="pointer-events-auto absolute end-4 bottom-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-black/70 p-0.5">
        <button
          type="button"
          onClick={() => setScene("truck")}
          title={tr("Delivery Truck Skyline")}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition cursor-pointer ${
            scene === "truck" ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]" : "text-white/60 hover:text-white"
          }`}
        >
          <Truck className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => setScene("pulse")}
          title={tr("Live Pulse Wave")}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition cursor-pointer ${
            scene === "pulse" ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]" : "text-white/60 hover:text-white"
          }`}
        >
          <Activity className="h-3 w-3" />
        </button>
      </div>

      {scene === "truck" ? (
        <div className="relative h-full w-full">
          {/* Night City Skyline + Dashed Yellow Road */}
          <svg
            viewBox="0 0 1200 64"
            preserveAspectRatio="none"
            className="h-full w-full"
            aria-hidden="true"
          >
            {BUILDINGS.map((b) => (
              <rect
                key={b.x}
                x={b.x}
                y={52 - b.h}
                width={b.w}
                height={b.h}
                rx="2"
                fill="rgba(30, 32, 62, 0.85)"
              />
            ))}
            {/* Road base */}
            <rect x="0" y="52" width="1200" height="12" fill="rgba(10, 11, 20, 0.92)" />
            {/* Dashed road markings */}
            <line
              x1="0"
              y1="58"
              x2="1200"
              y2="58"
              stroke="#EAB308"
              strokeWidth="1.8"
              strokeDasharray="16 18"
              strokeOpacity="0.65"
            />
          </svg>

          {/* Twinkling windows: HTML overlay so the animation is GPU-composited */}
          <div aria-hidden="true" className="admin-skyline-wins pointer-events-none absolute inset-0">
            {SKYLINE_WINDOWS.map((w, i) => (
              <span
                key={i}
                className="admin-skyline-win"
                style={{
                  left: `${((w.x / 1200) * 100).toFixed(3)}%`,
                  top: `${((w.y / 64) * 100).toFixed(3)}%`,
                  width: `${((4 / 1200) * 100).toFixed(3)}%`,
                  height: `${((4 / 64) * 100).toFixed(3)}%`,
                  animationDelay: `${w.delay}s`,
                }}
              />
            ))}
          </div>

          {/* Animated Moving Delivery Truck */}
          <div className="admin-hero-truck-track absolute bottom-[6px] start-0">
            <svg width="136" height="44" viewBox="0 0 136 44" fill="none" aria-hidden="true">
              {/* Headlight beam cone */}
              <polygon points="88,24 136,15 136,36 88,32" fill="url(#truckBeamGrad)" />
              {/* Cargo Box */}
              <rect x="4" y="6" width="54" height="28" rx="5" fill={accent || "#6366F1"} />
              {/* Subtle Isometric Cube Emblem on Cargo Box */}
              <polygon
                points="31,12 40,17 40,26 31,31 22,26 22,17"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                strokeOpacity="0.92"
                fill="none"
              />
              <polyline points="22,17 31,22 40,17" stroke="#FFFFFF" strokeWidth="1.3" strokeOpacity="0.8" fill="none" />
              <line x1="31" y1="22" x2="31" y2="31" stroke="#FFFFFF" strokeWidth="1.3" strokeOpacity="0.8" />
              {/* Truck Cab */}
              <path
                d="M58 14 H76 L88 23 V34 H58 Z"
                fill="#E2E8F0"
              />
              {/* Cab Windshield */}
              <polygon points="63,17 74,17 83,23 63,23" fill="#6366F1" fillOpacity="0.85" />
              {/* Headlight */}
              <rect x="86" y="25" width="3" height="5" rx="1" fill="#FEF08A" />
              {/* Rear Wheel */}
              <g className="admin-truck-wheel" style={{ transformOrigin: "21px 34px" }}>
                <circle cx="21" cy="34" r="7" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
                <line x1="17" y1="30" x2="25" y2="38" stroke="#0F172A" strokeWidth="1.8" />
                <line x1="25" y1="30" x2="17" y2="38" stroke="#0F172A" strokeWidth="1.8" />
              </g>
              {/* Front Wheel */}
              <g className="admin-truck-wheel" style={{ transformOrigin: "72px 34px" }}>
                <circle cx="72" cy="34" r="7" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
                <line x1="68" y1="30" x2="76" y2="38" stroke="#0F172A" strokeWidth="1.8" />
                <line x1="76" y1="30" x2="68" y2="38" stroke="#0F172A" strokeWidth="1.8" />
              </g>
              <defs>
                <linearGradient id="truckBeamGrad" x1="88" y1="26" x2="136" y2="26" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#FEF08A" stopOpacity="0.48" />
                  <stop offset="1" stopColor="#FEF08A" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>
      ) : (
        <div className="relative h-full w-full">
          {/* Live Pulse Wave + Glowing Traveling Orb + Pulsing Bars */}
          <svg
            ref={svgRef}
            viewBox="0 0 1200 68"
            preserveAspectRatio="none"
            className="h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="pulseWaveGrad" x1="0" y1="0" x2="1200" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={accent || "#818CF8"} stopOpacity="0.15" />
                <stop offset="50%" stopColor={accent || "#818CF8"} stopOpacity="0.95" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.35" />
              </linearGradient>
              <radialGradient id="pulseOrbGlow">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
                <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Background soft wave */}
            <path
              d="M0 52 C 160 22, 320 62, 500 42 C 680 22, 840 58, 1020 38 C 1100 28, 1160 44, 1200 40"
              fill="none"
              stroke="rgba(129, 140, 248, 0.25)"
              strokeWidth="1.6"
            />

            {/* Main glowing pulse wave */}
            <path
              id="adminHeroPulsePath"
              d="M0 56 C 180 48, 300 26, 480 46 C 640 62, 740 16, 860 36 C 980 56, 1080 24, 1200 44"
              fill="none"
              stroke="url(#pulseWaveGrad)"
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Traveling glowing orb along the pulse wave (pre-blurred gradient glow) */}
            <g>
              <circle r="14" fill="url(#pulseOrbGlow)" />
              <circle r="5" fill="#FFFFFF" />
              <animateMotion dur="7.5s" repeatCount="indefinite" rotate="auto">
                <mpath href="#adminHeroPulsePath" />
              </animateMotion>
            </g>
          </svg>

          {/* Right-aligned pulsing histogram bars: HTML overlay, GPU-composited */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            {PULSE_BARS.map((h, idx) => (
              <span
                key={idx}
                className="admin-pulse-bar"
                style={{
                  left: `${(((620 + idx * 36) / 1200) * 100).toFixed(3)}%`,
                  width: `${((20 / 1200) * 100).toFixed(3)}%`,
                  height: `${((h / 68) * 100).toFixed(3)}%`,
                  background: accent || "#6366F1",
                  animationDelay: `${idx * 0.14}s`,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
