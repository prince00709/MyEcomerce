"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { adminMotionEnabled, subscribeAdminFrame } from "@/lib/admin-motion-loop";

const ARROW = "M4 2.5 L4 24.5 L10.2 18.6 L14.4 27.2 L18.2 25.4 L14 16.8 L22.5 16.8 Z";
const HAND =
  "M11 3.2c1.2 0 2.1.9 2.1 2.1v6.1h.7V6.4c0-1.2.9-2.1 2.1-2.1s2.1.9 2.1 2.1v5.2h.6V8.2c0-1.1.9-2 2-2s2 .9 2 2v8.1c0 4.4-2.7 7.5-7.1 7.5h-1.7c-3.2 0-5.4-1.5-6.8-4.1L4.2 15c-.6-1.1-.2-2.4.9-3 1-.5 2.2-.2 2.9.7l1.2 1.7V5.3c0-1.2.9-2.1 2.1-2.1z";

const INTERACTIVE_SELECTOR =
  "a, button, select, input:not([type='hidden']), textarea, [contenteditable='true'], [role='button'], [role='option'], [role='listbox'] *, [data-admin-dropdown] button, summary, label, .admin-menu-hit, .admin-tab, .cursor-pointer";

export function AdminCursor({ nativeCursor = false }: { nativeCursor?: boolean } = {}) {
  const arrowRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.body);
  }, []);

  useEffect(() => {
    if (nativeCursor) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const noHover = window.matchMedia("(hover: none)").matches;
    if (!fine || coarse || noHover) return;

    const root = document.querySelector(".admin-portal") as HTMLElement | null;
    if (!root) return;
    root.classList.add("admin-cursor-on");
    document.body.classList.add("admin-cursor-body");
    const layer = arrowRef.current?.parentElement;
    const syncAccent = () => {
      const inlineAccent =
        root.style.getPropertyValue("--admin-accent").trim() ||
        document.documentElement.style.getPropertyValue("--admin-accent").trim();
      const accent = inlineAccent || getComputedStyle(root).getPropertyValue("--admin-accent").trim() || "#D9F24B";
      layer?.style.setProperty("--admin-accent", accent);
    };
    syncAccent();
    window.addEventListener("admin-theme", syncAccent);

    let hover = false;
    let lastTarget: Element | null = null;
    let lastPaintedX = Number.NaN;
    let lastPaintedY = Number.NaN;
    let lastPaintedHover: boolean | null = null;

    const paint = (x: number, y: number) => {
      if (x === lastPaintedX && y === lastPaintedY && hover === lastPaintedHover) return;
      lastPaintedX = x;
      lastPaintedY = y;
      lastPaintedHover = hover;

      const arrow = arrowRef.current;
      const hand = handRef.current;
      if (arrow) {
        arrow.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${hover ? 1.08 : 1})`;
        arrow.style.opacity = hover ? "0" : "1";
      }
      if (hand) {
        hand.style.transform = `translate3d(${x - 8}px, ${y - 2}px, 0) scale(${hover ? 1.22 : 1})`;
        hand.style.opacity = hover ? "1" : "0";
      }
    };

    let pendingX = 0;
    let pendingY = 0;
    let unsubscribe: (() => void) | null = null;
    let rippleRaf = 0;

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const target = event.target instanceof Element ? event.target : null;
      if (target !== lastTarget) {
        lastTarget = target;
        hover = Boolean(target?.closest(INTERACTIVE_SELECTOR));
      }
      pendingX = event.clientX;
      pendingY = event.clientY;
      if (unsubscribe) return;
      unsubscribe = subscribeAdminFrame(() => {
        paint(pendingX, pendingY);
        unsubscribe = null;
        return false;
      });
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !adminMotionEnabled()) return;
      const ripple = rippleRef.current;
      if (!ripple) return;
      if (rippleRaf) window.cancelAnimationFrame(rippleRaf);
      const cx = event.clientX;
      const cy = event.clientY;
      ripple.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%) scale(0.35)`;
      ripple.style.opacity = "0.9";
      rippleRaf = window.requestAnimationFrame(() => {
        rippleRaf = 0;
        ripple.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%) scale(2.1)`;
        ripple.style.opacity = "0";
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      if (unsubscribe) {
        const u = unsubscribe;
        unsubscribe = null;
        u();
      }
      if (rippleRaf) window.cancelAnimationFrame(rippleRaf);
      root.classList.remove("admin-cursor-on");
      document.body.classList.remove("admin-cursor-body");
      window.removeEventListener("admin-theme", syncAccent);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [host, nativeCursor]);

  const layer = (
    <div className="admin-cursor-layer" aria-hidden>
      <div ref={arrowRef} className="admin-cursor-arrow">
        <svg viewBox="0 0 28 30" width="28" height="30">
          <path d={ARROW} fill="none" stroke="#ffffff" strokeWidth="5" strokeLinejoin="round" />
          <path d={ARROW} fill="none" stroke="#17171C" strokeWidth="2.6" strokeLinejoin="round" />
          <path d={ARROW} fill="var(--admin-accent)" stroke="#17171C" strokeWidth="1.1" strokeLinejoin="round" />
        </svg>
      </div>
      <div ref={handRef} className="admin-cursor-hand">
        <svg viewBox="0 0 28 30" width="28" height="30">
          <path d={HAND} fill="none" stroke="#ffffff" strokeWidth="4.6" strokeLinejoin="round" />
          <path d={HAND} fill="none" stroke="#17171C" strokeWidth="2.4" strokeLinejoin="round" />
          <path d={HAND} fill="var(--admin-accent)" stroke="#17171C" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      </div>
      <div ref={rippleRef} className="admin-cursor-ripple" />
    </div>
  );

  return host ? createPortal(layer, host) : layer;
}
