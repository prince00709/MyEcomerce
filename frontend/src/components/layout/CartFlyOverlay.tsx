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

function FlyingProductParticle({
  item,
  onComplete,
}: {
  item: CartFlyEvent;
  onComplete: (item: CartFlyEvent) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / item.durationMs);
      const t = easeInOutCubic(rawT);
      const inv = 1 - t;

      // Quadratic Bezier curve for true parabolic arc
      const x = inv * inv * item.startX + 2 * inv * t * item.controlX + t * t * item.endX;
      const y = inv * inv * item.startY + 2 * inv * t * item.controlY + t * t * item.endY;

      let scale = 1;
      let rotate = 0;
      let opacity = 1;

      if (item.direction === "in") {
        // Pop up slightly at launch, glide down smoothly into the cart badge
        const launchPop = rawT < 0.18 ? 1 + Math.sin((rawT / 0.18) * Math.PI) * 0.14 : 1;
        const sizeRatio =
          (item.startSize + (item.endSize - item.startSize) * t) / item.startSize;
        scale = sizeRatio * launchPop;
        rotate = Math.sin(t * Math.PI) * -14 + t * 12;
        opacity = rawT > 0.84 ? Math.max(0, 1 - (rawT - 0.84) / 0.16) : 1;
      } else {
        // Reverse "pop out of cart" arc: burst outward, spin gently, fade out
        const popCurve = rawT < 0.3 ? 0.65 + (rawT / 0.3) * 0.55 : 1.2 - ((rawT - 0.3) / 0.7) * 0.78;
        scale = popCurve;
        rotate = -28 * t;
        opacity = rawT > 0.55 ? Math.max(0, 1 - (rawT - 0.55) / 0.45) : 1;
      }

      const node = elRef.current;
      if (node) {
        node.style.transform = `translate3d(${x - item.startSize / 2}px, ${
          y - item.startSize / 2
        }px, 0) scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(1)}deg)`;
        node.style.opacity = opacity.toFixed(3);
      }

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
            ? "0 20px 44px -8px rgba(15, 23, 42, 0.42), 0 0 0 3px rgba(255, 255, 255, 0.95)"
            : "0 16px 36px -8px rgba(239, 68, 68, 0.42), 0 0 0 2.5px rgba(254, 202, 202, 0.95)",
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

      {/* Subtle directional badge */}
      <span
        className={`absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black text-white shadow-sm ${
          item.direction === "in" ? "bg-emerald-500" : "bg-red-500"
        }`}
      >
        {item.direction === "in" ? "+" : "−"}
      </span>
    </div>
  );
}

export function CartFlyOverlay() {
  const [particles, setParticles] = useState<CartFlyEvent[]>([]);
  const [bursts, setBursts] = useState<ImpactBurst[]>([]);

  useEffect(() => {
    return subscribeCartFly((event) => {
      setParticles((prev) => [...prev.slice(-6), event]);
      // For "out" events, spawn an immediate subtle eject ring at start point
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
        }, 520);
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
      }, 560);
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
          style={{
            left: burst.x,
            top: burst.y,
            borderColor: burst.color,
          }}
          className="cart-impact-ring fixed -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
        />
      ))}
    </div>
  );
}
