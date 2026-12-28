"use client";

import { useEffect } from "react";
import { prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";

interface StorefrontCardStretchEffectProps {
  enabled?: boolean;
}

const FOLLOW_SELECTOR = ".cms-field-follow, .cms-follow, .cms-card-interactive";

function markCmsTargets(root: HTMLElement) {
  // Phase 1: Batch DOM reads before any classList writes
  const cardsToMark: HTMLElement[] = [];
  const fieldsToMark: HTMLElement[] = [];

  const cardCandidates = root.querySelectorAll<HTMLElement>(
    [
      "article",
      "aside > div",
      ".cms-card-interactive",
      ".rounded-3xl",
      ".rounded-2xl",
      '[data-cms-block="card-grid"] > div',
      '[data-cms-block="columns"] > div',
      '[data-cms-block="callout"]',
      ".cms-prose details",
      ".cms-prose blockquote",
    ].join(", ")
  );

  for (let i = 0; i < cardCandidates.length; i += 1) {
    const el = cardCandidates[i];
    if (el.classList.contains("cms-follow")) continue;
    if (el.closest("header, nav, .swal2-container, [data-no-cms-stretch]")) continue;
    if (el.matches("input, select, textarea, button, iframe")) continue;
    // Skip tiny pill/badge containers
    if (el.classList.contains("rounded-full")) continue;
    cardsToMark.push(el);
  }

  const controls = root.querySelectorAll<HTMLElement>("input, select, textarea");
  for (let i = 0; i < controls.length; i += 1) {
    const ctrl = controls[i];
    if (ctrl.classList.contains("cms-field-follow")) continue;
    if (ctrl.closest(".swal2-container, [data-no-field-fx]")) continue;
    if (ctrl instanceof HTMLInputElement) {
      const type = (ctrl.type || "text").toLowerCase();
      if (["hidden", "file", "button", "submit", "reset", "image", "checkbox", "radio", "color"].includes(type)) {
        continue;
      }
    }
    if (ctrl.offsetParent === null) continue;
    fieldsToMark.push(ctrl);
  }

  // Phase 2: Batch DOM writes
  for (let i = 0; i < cardsToMark.length; i += 1) {
    cardsToMark[i].classList.add("cms-follow");
  }
  for (let i = 0; i < fieldsToMark.length; i += 1) {
    fieldsToMark[i].classList.add("cms-field-follow");
  }
}

/**
 * Full admin-grade motion parity for all public CMS pages (.cms-public-page):
 * - Outer cards AND nested inner cards stretch, tilt, and glow toward the pointer
 * - Tall reading <article> cards use damped motion so body text stays comfortable
 * - All inputs, selects, and textareas get pointer-follow stretch + glow
 * - Typing in any input or textarea triggers the tactile accent keystroke pulse
 * - Single shared rAF loop (subscribeAdminFrame) — sleeps when idle/off-screen/hidden
 * - Disabled on coarse/touch pointers (CSS :active tap press takes over) and reduced motion
 */
export function StorefrontCardStretchEffect({ enabled = true }: StorefrontCardStretchEffectProps) {
  // Mark targets on mount & whenever CMS content updates
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const root = document.querySelector<HTMLElement>(".cms-public-page");
    if (!root) return;

    markCmsTargets(root);

    let timer = 0;
    const schedule = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        markCmsTargets(root);
      }, 120);
    };

    const observer = new MutationObserver((mutations) => {
      if (mutations.some((m) => m.addedNodes.length > 0)) schedule();
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => {
      if (timer) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [enabled]);

  // Tactile typing pulse on all CMS form inputs & textareas (matching AdminCardStretchEffect)
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (prefersReducedMotion()) return;

    const root = document.querySelector<HTMLElement>(".cms-public-page");
    if (!root) return;

    const typingTimers = new WeakMap<HTMLElement, number>();
    const onInput = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (!root.contains(target)) return;
      if (
        target instanceof HTMLInputElement &&
        ["checkbox", "radio", "range", "color", "file", "hidden", "submit", "button"].includes(target.type)
      ) {
        return;
      }
      const nextClass = target.classList.contains("is-typing-a") ? "is-typing-b" : "is-typing-a";
      target.classList.remove("is-typing-a", "is-typing-b");
      target.classList.add(nextClass);
      const prevTimer = typingTimers.get(target);
      if (prevTimer) window.clearTimeout(prevTimer);
      typingTimers.set(
        target,
        window.setTimeout(() => {
          target.classList.remove("is-typing-a", "is-typing-b");
          typingTimers.delete(target);
        }, 260)
      );
    };

    root.addEventListener("input", onInput, { passive: true });
    return () => root.removeEventListener("input", onInput);
  }, [enabled]);

  // Delegated pointer-follow stretch for outer cards, nested cards, and form fields
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (prefersReducedMotion()) return;
    if (window.matchMedia?.("(pointer: coarse)").matches && !window.matchMedia?.("(any-pointer: fine)").matches) {
      return;
    }

    const root = document.querySelector<HTMLElement>(".cms-public-page");
    if (!root) return;

    let activeCard: HTMLElement | null = null;
    let activeRect: DOMRect | null = null;
    let activeIsField = false;
    let rectStale = true;
    let unsubscribeFrame: (() => void) | null = null;
    let lastX = 0;
    let lastY = 0;
    let hasPoint = false;

    const resolveTarget = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      const found = target.closest<HTMLElement>(FOLLOW_SELECTOR);
      if (!found || !root.contains(found)) return null;
      return found;
    };

    const cancelPending = () => {
      if (!unsubscribeFrame) return;
      const u = unsubscribeFrame;
      unsubscribeFrame = null;
      u();
    };

    const resetCard = () => {
      if (!activeCard) return;
      const card = activeCard;
      card.classList.remove("is-cms-stretching");
      card.style.removeProperty("transform");
      card.style.removeProperty("--card-mx");
      card.style.removeProperty("--card-my");
      activeCard = null;
      activeRect = null;
      activeIsField = false;
      rectStale = true;
    };

    const setActive = (card: HTMLElement | null) => {
      if (card === activeCard) return;
      resetCard();
      if (!card) return;
      activeCard = card;
      activeIsField = card.classList.contains("cms-field-follow");
      activeRect = null;
      rectStale = true;
    };

    const apply = () => {
      unsubscribeFrame = null;
      if (!activeCard || !hasPoint) return false;
      if (rectStale || !activeRect) {
        activeRect = activeCard.getBoundingClientRect();
        rectStale = false;
      }
      const rect = activeRect;
      if (rect.width < (activeIsField ? 28 : 40) || rect.height < (activeIsField ? 24 : 36)) return false;
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        resetCard();
        return false;
      }

      const px = Math.max(0, Math.min(1, (lastX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (lastY - rect.top) / rect.height));
      const nx = (px - 0.5) * 2;
      const ny = (py - 0.5) * 2;

      const isCompact = rect.width <= 560 && rect.height <= 360;
      const isVeryTall = rect.height > 640;

      let tx = 0;
      let ty = 0;
      let sx = 1;
      let sy = 1;
      let rx = 0;
      let ry = 0;

      if (isCompact) {
        tx = nx * 7;
        ty = ny * 7;
        sx = 1 + (Math.abs(nx) * 0.02 - Math.abs(ny) * 0.008);
        sy = 1 + (Math.abs(ny) * 0.02 - Math.abs(nx) * 0.008);
        rx = -ny * 2.4;
        ry = nx * 2.4;
      } else if (isVeryTall) {
        tx = nx * 4.0;
        ty = ny * 3.0;
        rx = -ny * 0.35;
        ry = nx * 0.45;
      } else {
        tx = nx * 5.5;
        ty = ny * 4.5;
        sx = 1 + (Math.abs(nx) * 0.006 - Math.abs(ny) * 0.003);
        sy = 1 + (Math.abs(ny) * 0.006 - Math.abs(nx) * 0.003);
        rx = -ny * 1.1;
        ry = nx * 1.1;
      }

      const already = activeCard.classList.contains("is-cms-stretching");
      if (!already) activeCard.classList.add("is-cms-stretching");

      activeCard.style.transform = `perspective(900px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;

      if (isCompact || activeIsField || !already) {
        activeCard.style.setProperty("--card-mx", `${(px * 100).toFixed(1)}%`);
        activeCard.style.setProperty("--card-my", `${(py * 100).toFixed(1)}%`);
      }
      return false;
    };

    const schedule = () => {
      if (unsubscribeFrame) return;
      unsubscribeFrame = subscribeAdminFrame(apply);
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      setActive(resolveTarget(e.target));
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      lastX = e.clientX;
      lastY = e.clientY;
      hasPoint = true;
      const next = resolveTarget(e.target);
      if (next !== activeCard) setActive(next);
      if (!activeCard) return;
      schedule();
    };

    const onOut = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const to = e.relatedTarget;
      if (to instanceof Node && activeCard?.contains(to)) return;
      if (to instanceof Node && root.contains(to)) {
        const next = resolveTarget(to);
        if (next) {
          setActive(next);
          return;
        }
      }
      cancelPending();
      resetCard();
    };

    const onScrollOrResize = () => {
      rectStale = true;
    };

    const onLeave = () => {
      cancelPending();
      resetCard();
    };

    const onVisibility = () => {
      if (document.hidden) onLeave();
    };

    root.addEventListener("pointerover", onOver, { passive: true });
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerout", onOut, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelPending();
      resetCard();
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerout", onOut);
      root.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);

  return null;
}
