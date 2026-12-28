"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";

const ARROW = "M4 2.5 L4 24.5 L10.2 18.6 L14.4 27.2 L18.2 25.4 L14 16.8 L22.5 16.8 Z";
const HAND =
  "M11 3.2c1.2 0 2.1.9 2.1 2.1v6.1h.7V6.4c0-1.2.9-2.1 2.1-2.1s2.1.9 2.1 2.1v5.2h.6V8.2c0-1.1.9-2 2-2s2 .9 2 2v8.1c0 4.4-2.7 7.5-7.1 7.5h-1.7c-3.2 0-5.4-1.5-6.8-4.1L4.2 15c-.6-1.1-.2-2.4.9-3 1-.5 2.2-.2 2.9.7l1.2 1.7V5.3c0-1.2.9-2.1 2.1-2.1z";

const INTERACTIVE_SELECTOR = [
  "a",
  "button",
  "select",
  "option",
  "input:not([type='hidden'])",
  "textarea",
  "[contenteditable='true']",
  ".ProseMirror",
  "[role='button']",
  "[role='tab']",
  "[role='switch']",
  "[role='option']",
  "[role='listbox'] *",
  "[data-admin-dropdown] button",
  "summary",
  "label",
  ".admin-menu-hit",
  ".admin-tab",
  ".cms-card-interactive",
  ".cursor-pointer",
].join(", ");

/**
 * Global GPU-composited custom cursor (Arrow + Hand/Select pointer + Click ripple)
 * shared across the entire project (Admin, Storefront, CMS, Customer, Seller, Auth).
 *
 * - Single shared rAF loop (subscribeAdminFrame) — 0 ticks when mouse is idle or tab hidden
 * - Zero React re-renders on pointermove; direct translate3d + opacity mutations
 * - Hybrid mouse/touch detection: works on Windows touchscreen laptops when moving a mouse,
 *   and automatically hides & restores native cursor on touch input or over cross-origin iframes.
 * - Syncs accent fill automatically with --admin-accent (in admin) or saved theme / #D9F24B.
 */
export function GlobalCursor() {
  const layerRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.body);
  }, []);

  useEffect(() => {
    if (!host || typeof window === "undefined") return;
    // Skip only on pure touch-only devices that have no fine pointer at all
    const hasAnyFine =
      window.matchMedia?.("(any-pointer: fine)").matches ||
      window.matchMedia?.("(pointer: fine)").matches;
    if (!hasAnyFine) return;

    const rootEl = document.documentElement;
    const syncAccent = () => {
      const portal = document.querySelector<HTMLElement>(".admin-portal");
      const accent =
        portal?.style.getPropertyValue("--admin-accent").trim() ||
        rootEl.style.getPropertyValue("--admin-accent").trim() ||
        (portal ? getComputedStyle(portal).getPropertyValue("--admin-accent").trim() : "") ||
        "#D9F24B";
      layerRef.current?.style.setProperty("--sg-cursor-accent", accent || "#D9F24B");
    };
    syncAccent();

    let active = false;
    let visible = false;
    let hover = false;
    let lastTarget: Element | null = null;
    let lastPaintedX = Number.NaN;
    let lastPaintedY = Number.NaN;
    let lastPaintedHover: boolean | null = null;
    let pendingX = 0;
    let pendingY = 0;
    let unsubscribe: (() => void) | null = null;
    let rippleRaf = 0;

    const enableCursorClass = () => {
      if (active) return;
      active = true;
      rootEl.classList.add("sg-cursor-on");
      document.body.classList.add("admin-cursor-body");
    };

    const disableCursorClass = () => {
      if (!active) return;
      active = false;
      rootEl.classList.remove("sg-cursor-on");
      document.body.classList.remove("admin-cursor-body");
    };

    const hideCursor = () => {
      if (!visible) return;
      visible = false;
      if (arrowRef.current) arrowRef.current.style.opacity = "0";
      if (handRef.current) handRef.current.style.opacity = "0";
    };

    const paint = (x: number, y: number) => {
      const reduced = prefersReducedMotion();
      if (visible && x === lastPaintedX && y === lastPaintedY && hover === lastPaintedHover) return;
      visible = true;
      lastPaintedX = x;
      lastPaintedY = y;
      lastPaintedHover = hover;

      const arrow = arrowRef.current;
      const hand = handRef.current;
      if (arrow) {
        arrow.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${!reduced && hover ? 1.08 : 1})`;
        arrow.style.opacity = hover ? "0" : "1";
      }
      if (hand) {
        hand.style.transform = `translate3d(${x - 8}px, ${y - 2}px, 0) scale(${!reduced && hover ? 1.18 : 1})`;
        hand.style.opacity = hover ? "1" : "0";
      }
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        hideCursor();
        disableCursorClass();
        return;
      }

      const target = event.target instanceof Element ? event.target : null;
      // Restore native cursor cleanly over cross-origin iframes (e.g. embedded maps)
      if (target && target.tagName === "IFRAME") {
        hideCursor();
        disableCursorClass();
        return;
      }

      enableCursorClass();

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
      if (event.pointerType === "touch") {
        hideCursor();
        disableCursorClass();
        return;
      }
      if (prefersReducedMotion()) return;
      const ripple = rippleRef.current;
      if (!ripple) return;
      if (rippleRaf) window.cancelAnimationFrame(rippleRaf);
      const cx = event.clientX;
      const cy = event.clientY;
      ripple.style.transition = "none";
      ripple.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%) scale(0.35)`;
      ripple.style.opacity = "0.9";
      rippleRaf = window.requestAnimationFrame(() => {
        rippleRaf = 0;
        ripple.style.transition = "";
        ripple.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%) scale(2.05)`;
        ripple.style.opacity = "0";
      });
    };

    const onLeave = () => hideCursor();
    const onVisibility = () => {
      if (document.hidden) hideCursor();
    };

    window.addEventListener("admin-theme", syncAccent);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (unsubscribe) {
        const u = unsubscribe;
        unsubscribe = null;
        u();
      }
      if (rippleRaf) window.cancelAnimationFrame(rippleRaf);
      hideCursor();
      disableCursorClass();
      window.removeEventListener("admin-theme", syncAccent);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [host]);

  if (!host) return null;

  return createPortal(
    <div ref={layerRef} className="sg-cursor-layer" aria-hidden="true">
      <div ref={arrowRef} className="sg-cursor-arrow">
        <svg viewBox="0 0 28 30" width="28" height="30">
          <path d={ARROW} fill="none" stroke="#ffffff" strokeWidth="5" strokeLinejoin="round" />
          <path d={ARROW} fill="none" stroke="#17171C" strokeWidth="2.6" strokeLinejoin="round" />
          <path d={ARROW} fill="var(--sg-cursor-accent, #D9F24B)" stroke="#17171C" strokeWidth="1.1" strokeLinejoin="round" />
        </svg>
      </div>
      <div ref={handRef} className="sg-cursor-hand">
        <svg viewBox="0 0 28 30" width="28" height="30">
          <path d={HAND} fill="none" stroke="#ffffff" strokeWidth="4.6" strokeLinejoin="round" />
          <path d={HAND} fill="none" stroke="#17171C" strokeWidth="2.4" strokeLinejoin="round" />
          <path d={HAND} fill="var(--sg-cursor-accent, #D9F24B)" stroke="#17171C" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      </div>
      <div ref={rippleRef} className="sg-cursor-ripple" />
    </div>,
    host
  );
}
