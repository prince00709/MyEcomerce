"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShoppingBag, ShoppingCart } from "lucide-react";
import {
  subscribeCartFly,
  type CartFlyEvent,
} from "@/lib/cart-fly-animation";

interface ImpactBurst {
  id: string;
  x: number;
  y: number;
  color: string;
  direction: "in" | "out";
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function bezierPoint(item: CartFlyEvent, t: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const inv = 1 - clamped;
  return {
    x: inv * inv * item.startX + 2 * inv * clamped * item.controlX + clamped * clamped * item.endX,
    y: inv * inv * item.startY + 2 * inv * clamped * item.controlY + clamped * clamped * item.endY,
  };
}

const TRAIL_OFFSETS = [0.06, 0.12, 0.18];
const SPARKLE_ANGLES = [0, 60, 120, 180, 240, 300];

function FlyingProductParticle({
  item,
  onComplete,
}: {
  item: CartFlyEvent;
  onComplete: (item: CartFlyEvent) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const trailRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / item.durationMs);
      const t = easeInOutCubic(rawT);
      const { x, y } = bezierPoint(item, t);

      let scaleX = 1;
      let scaleY = 1;
      let rotate = 0;
      let opacity = 1;

      if (item.direction === "in") {
        // Phase 1 (0–18%): Lift & anticipation pop
        // Phase 2 (18–82%): Parabolic glide with banking rotation
        // Phase 3 (82–100%): Bag-mouth vertical squeeze swallow
        const baseScale =
          (item.startSize + (item.endSize - item.startSize) * t) / item.startSize;
        if (rawT < 0.18) {
          const pop = 1 + Math.sin((rawT / 0.18) * Math.PI) * 0.16;
          scaleX = baseScale * pop;
          scaleY = baseScale * pop;
          rotate = -6 * (rawT / 0.18);
        } else if (rawT > 0.82) {
          const swallowT = (rawT - 0.82) / 0.18;
          scaleX = baseScale * (1 - swallowT * 0.35);
          scaleY = baseScale * (1 + Math.sin(swallowT * Math.PI) * 0.32);
          rotate = 10 * swallowT;
          opacity = Math.max(0, 1 - swallowT * 1.15);
        } else {
          scaleX = baseScale;
          scaleY = baseScale;
          rotate = Math.sin(t * Math.PI) * -14 + t * 12;
        }
      } else {
        // Reverse "Out-of-the-Bag" pop-out arc
        const popCurve =
          rawT < 0.28
            ? 0.45 + (rawT / 0.28) * 0.65
            : 1.1 - ((rawT - 0.28) / 0.72) * 0.62;
        scaleX = popCurve;
        scaleY = popCurve;
        rotate = -30 * t;
        opacity = rawT > 0.58 ? Math.max(0, 1 - (rawT - 0.58) / 0.42) : 1;
      }

      const node = elRef.current;
      if (node) {
        node.style.transform = `translate3d(${x - item.startSize / 2}px, ${
          y - item.startSize / 2
        }px, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}) rotate(${rotate.toFixed(1)}deg)`;
        node.style.opacity = opacity.toFixed(3);
      }

      // Update 3 fading motion-trail ghost dots behind the flying product
      TRAIL_OFFSETS.forEach((offset, idx) => {
        const dot = trailRefs.current[idx];
        if (!dot) return;
        const trailRawT = rawT - offset;
        if (trailRawT <= 0.02 || rawT > 0.94) {
          dot.style.opacity = "0";
          return;
        }
        const pt = bezierPoint(item, easeInOutCubic(trailRawT));
        const dotSize = 14 - idx * 3;
        const dotOpacity = (0.45 - idx * 0.12) * Math.max(0, 1 - rawT * 0.7);
        dot.style.transform = `translate3d(${pt.x - dotSize / 2}px, ${pt.y - dotSize / 2}px, 0)`;
        dot.style.opacity = dotOpacity.toFixed(3);
      });

      if (rawT < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        onComplete(item);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [item, onComplete]);

  return (
    <>
      {/* 3-dot fading motion trail */}
      {TRAIL_OFFSETS.map((_, idx) => {
        const size = 14 - idx * 3;
        return (
          <div
            key={idx}
            ref={(el) => {
              trailRefs.current[idx] = el;
            }}
            style={{
              width: size,
              height: size,
              left: 0,
              top: 0,
              opacity: 0,
              backgroundColor: item.direction === "in" ? item.accentColor : "#EF4444",
              willChange: "transform, opacity",
            }}
            className="fixed rounded-full blur-[1px] pointer-events-none"
          />
        );
      })}

      {/* Main flying product thumbnail */}
      <div
        ref={elRef}
        style={{
          width: item.startSize,
          height: item.startSize,
          left: 0,
          top: 0,
          willChange: "transform, opacity",
          boxShadow:
            item.direction === "in"
              ? "0 22px 46px -8px rgba(15, 23, 42, 0.44), 0 0 0 3px rgba(255, 255, 255, 0.96)"
              : "0 16px 36px -8px rgba(239, 68, 68, 0.44), 0 0 0 2.5px rgba(254, 202, 202, 0.96)",
        }}
        className="fixed overflow-hidden rounded-2xl bg-white pointer-events-none select-none"
      >
        {item.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.image}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-white"
            style={{
              background:
                item.direction === "in"
                  ? `linear-gradient(135deg, ${item.accentColor}, #111827)`
                  : "linear-gradient(135deg, #EF4444, #991B1B)",
            }}
          >
            {item.direction === "in" ? (
              <ShoppingCart className="h-7 w-7" />
            ) : (
              <ShoppingBag className="h-7 w-7" />
            )}
          </div>
        )}

        <span
          className={`absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black text-white shadow-sm ${
            item.direction === "in" ? "bg-emerald-500" : "bg-red-500"
          }`}
        >
          {item.direction === "in" ? "+" : "−"}
        </span>
      </div>
    </>
  );
}

export function CartFlyOverlay() {
  const [particles, setParticles] = useState<CartFlyEvent[]>([]);
  const [bursts, setBursts] = useState<ImpactBurst[]>([]);

  useEffect(() => {
    return subscribeCartFly((event) => {
      setParticles((prev) => [...prev.slice(-5), event]);
      // For "out" events, immediately spawn the eject halo + floating "-1" pill at the origin
      if (event.direction === "out") {
        const burstId = `burst-${event.id}`;
        setBursts((prev) => [
          ...prev,
          {
            id: burstId,
            x: event.startX,
            y: event.startY,
            color: "#EF4444",
            direction: "out",
          },
        ]);
        window.setTimeout(() => {
          setBursts((prev) => prev.filter((b) => b.id !== burstId));
        }, 640);
      }
    });
  }, []);

  const handleComplete = React.useCallback((finished: CartFlyEvent) => {
    setParticles((prev) => prev.filter((p) => p.id !== finished.id));

    if (finished.direction === "in") {
      const burstId = `burst-${finished.id}`;
      setBursts((prev) => [
        ...prev,
        {
          id: burstId,
          x: finished.endX,
          y: finished.endY,
          color: finished.accentColor,
          direction: "in",
        },
      ]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 680);
    }
  }, []);

  if (particles.length === 0 && bursts.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[140] overflow-hidden"
    >
      {particles.map((item) => (
        <FlyingProductParticle key={item.id} item={item} onComplete={handleComplete} />
      ))}

      {bursts.map((burst) => (
        <div
          key={burst.id}
          style={{ left: burst.x, top: burst.y }}
          className="fixed pointer-events-none"
        >
          {/* Shockwave impact ring */}
          <div
            style={{ borderColor: burst.color }}
            className="cart-impact-ring absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          />

          {/* 6-particle radial sparkle burst on Bag-In catch */}
          {burst.direction === "in" &&
            SPARKLE_ANGLES.map((deg) => (
              <span
                key={deg}
                style={
                  {
                    "--spark-angle": `${deg}deg`,
                    backgroundColor: deg % 120 === 0 ? "#10B981" : burst.color,
                  } as React.CSSProperties
                }
                className="cart-sparkle-dot absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
              />
            ))}

          {/* Floating "+1" or "−1" rising badge */}
          <span
            className={`cart-float-pill absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2 py-0.5 text-[11px] font-black text-white shadow-md ${
              burst.direction === "in" ? "bg-emerald-500" : "bg-red-500"
            }`}
          >
            {burst.direction === "in" ? "+1" : "−1"}
          </span>
        </div>
      ))}
    </div>
  );
}
