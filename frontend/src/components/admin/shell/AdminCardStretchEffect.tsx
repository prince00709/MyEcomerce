"use client";

import { useEffect } from "react";

/**
 * Global mouse-following elastic stretch & pointer-glow effect for all
 * `.admin-card` and `.admin-card-dark` surfaces across every admin page.
 */
export default function AdminCardStretchEffect() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches;
    if (reducedMotion || coarsePointer) return;

    let activeCard: HTMLElement | null = null;
    let rafId = 0;
    let lastEvent: PointerEvent | null = null;

    const resetCard = (card: HTMLElement | null) => {
      if (!card) return;
      card.classList.remove("is-stretching");
      card.style.removeProperty("--card-tx");
      card.style.removeProperty("--card-ty");
      card.style.removeProperty("--card-sx");
      card.style.removeProperty("--card-sy");
      card.style.removeProperty("--card-rx");
      card.style.removeProperty("--card-ry");
      card.style.removeProperty("--card-mx");
      card.style.removeProperty("--card-my");
    };

    const applyStretch = () => {
      rafId = 0;
      const e = lastEvent;
      if (!e) return;

      const target = e.target instanceof Element ? e.target : null;
      const card = target?.closest<HTMLElement>(
        ".admin-portal main .admin-card, .admin-portal main .admin-card-dark"
      );

      if (card !== activeCard) {
        resetCard(activeCard);
        activeCard = card || null;
      }

      if (!activeCard) return;

      const rect = activeCard.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) return;

      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const nx = Math.max(-1, Math.min(1, (px - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (py - 0.5) * 2));

      // Scale stretch amplitude down slightly on very large table cards so text stays crisp
      const sizeDamp = rect.width > 760 || rect.height > 440 ? 0.45 : 1;

      const tx = (nx * 9 * sizeDamp).toFixed(2);
      const ty = (ny * 9 * sizeDamp).toFixed(2);
      const sx = (1 + (Math.abs(nx) * 0.028 - Math.abs(ny) * 0.01) * sizeDamp).toFixed(4);
      const sy = (1 + (Math.abs(ny) * 0.028 - Math.abs(nx) * 0.01) * sizeDamp).toFixed(4);
      const rx = (-ny * 3.2 * sizeDamp).toFixed(2);
      const ry = (nx * 3.2 * sizeDamp).toFixed(2);

      activeCard.classList.add("is-stretching");
      activeCard.style.setProperty("--card-tx", `${tx}px`);
      activeCard.style.setProperty("--card-ty", `${ty}px`);
      activeCard.style.setProperty("--card-sx", sx);
      activeCard.style.setProperty("--card-sy", sy);
      activeCard.style.setProperty("--card-rx", `${rx}deg`);
      activeCard.style.setProperty("--card-ry", `${ry}deg`);
      activeCard.style.setProperty("--card-mx", `${(px * 100).toFixed(1)}%`);
      activeCard.style.setProperty("--card-my", `${(py * 100).toFixed(1)}%`);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      lastEvent = e;
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyStretch);
      }
    };

    const onLeaveWindow = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastEvent = null;
      resetCard(activeCard);
      activeCard = null;
    };

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", onLeaveWindow);
    document.addEventListener("mouseleave", onLeaveWindow);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resetCard(activeCard);
      document.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onLeaveWindow);
      document.removeEventListener("mouseleave", onLeaveWindow);
    };
  }, []);

  return null;
}
