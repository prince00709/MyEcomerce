"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";

const FOLLOW_SELECTOR = ".sg-field-follow, .sg-follow, .cms-follow, .cms-card-interactive";

const CARD_CANDIDATES_SELECTOR = [
  "main article",
  "main aside > div",
  "main .rounded-3xl",
  "main .rounded-2xl",
  "main .rounded-xl",
  ".cms-card-interactive",
  '[data-cms-block="card-grid"] > div',
  '[data-cms-block="columns"] > div',
  '[data-cms-block="callout"]',
  ".cms-prose details",
  ".cms-prose blockquote",
].join(", ");

function isStickyOrFixed(el: HTMLElement): boolean {
  const cls = typeof el.className === "string" ? el.className : "";
  return /(^|\s)(fixed|sticky)(\s|$|:)/.test(cls);
}

function isExcludedScope(el: Element): boolean {
  return Boolean(
    el.closest(
      ".admin-portal, .admin-select-popover, header, footer, nav, .swal2-container, .sg-cursor-layer, .recharts-wrapper, [data-no-stretch], [data-sg-modal-shell], [role='dialog']"
    )
  );
}

function markGlobalTargets() {
  if (typeof document === "undefined") return;
  if (document.querySelector(".admin-portal")) return;
  if (document.querySelector('[data-cms-motion="off"]')) return;

  const vw = window.innerWidth || 1440;
  const vh = window.innerHeight || 900;

  // Phase 1: Batch DOM reads before any classList writes
  const cardsToMark: HTMLElement[] = [];
  const fieldsToMark: HTMLElement[] = [];

  const cardNodes = document.querySelectorAll<HTMLElement>(CARD_CANDIDATES_SELECTOR);
  for (let i = 0; i < cardNodes.length; i += 1) {
    const el = cardNodes[i];
    if (el.classList.contains("sg-follow")) continue;
    if (isExcludedScope(el)) continue;
    if (isStickyOrFixed(el)) continue;
    if (el.matches("input, select, textarea, button, iframe, svg, canvas, img")) continue;
    if (el.classList.contains("rounded-full")) continue;

    // Skip huge page-level layout wrappers and tiny chips
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w < 48 || h < 40) continue;
    if (w > vw * 0.94 && h > vh * 0.9) continue;

    cardsToMark.push(el);
  }

  const fieldNodes = document.querySelectorAll<HTMLElement>("input, select, textarea");
  for (let i = 0; i < fieldNodes.length; i += 1) {
    const ctrl = fieldNodes[i];
    if (ctrl.classList.contains("sg-field-follow")) continue;
    if (ctrl.closest(".admin-portal, .admin-select-popover, .swal2-container, .sg-cursor-layer, [data-no-field-fx]")) continue;
    if (ctrl instanceof HTMLInputElement) {
      const type = (ctrl.type || "text").toLowerCase();
      if (["hidden", "file", "button", "submit", "reset", "image", "checkbox", "radio", "color", "range"].includes(type)) {
        continue;
      }
    }
    if (ctrl.offsetParent === null) continue;
    fieldsToMark.push(ctrl);
  }

  // Phase 2: Batch DOM writes
  for (let i = 0; i < cardsToMark.length; i += 1) {
    cardsToMark[i].classList.add("sg-follow");
  }
  for (let i = 0; i < fieldsToMark.length; i += 1) {
    fieldsToMark[i].classList.add("sg-field-follow");
  }
}

/**
 * Project-wide motion & interaction engine for all non-admin routes
 * (Storefront, Product, Cart, Checkout, Auth, Customer, Seller, CMS pages).
 * Admin routes (/admin/*) continue using AdminCardStretchEffect with zero overlap.
 *
 * - Outer & nested card pointer-follow stretch + 3D tilt + radial cursor glow
 * - Input/select/textarea hover stretch + tactile typing pulse (is-typing-a/b)
 * - Below-the-fold scroll reveals via IntersectionObserver (zero LCP delay)
 * - Single shared rAF loop (subscribeAdminFrame) — 0 ticks when idle/off-screen/hidden
 */
export function GlobalInteractionEffect() {
  const pathname = usePathname();

  // 1. Mark targets on route change and observe dynamic DOM additions
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname?.startsWith("/admin")) return;

    const initialTimer = window.setTimeout(markGlobalTargets, 60);

    let debounceTimer = 0;
    const schedule = () => {
      if (debounceTimer) return;
      debounceTimer = window.setTimeout(() => {
        debounceTimer = 0;
        markGlobalTargets();
      }, 150);
    };

    const observer = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        if (m.addedNodes.length === 0) return false;
        const target = m.target;
        if (target instanceof Element && target.closest(".admin-portal, .admin-select-popover, .sg-cursor-layer, .recharts-wrapper")) {
          return false;
        }
        return true;
      });
      if (relevant) schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(initialTimer);
      if (debounceTimer) window.clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, [pathname]);

  // 2. Below-the-fold scroll reveals per route (above-the-fold stays immediately visible for zero LCP delay)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname?.startsWith("/admin")) return;
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
    if (document.querySelector('[data-cms-motion="off"]')) return;

    let observer: IntersectionObserver | null = null;
    const setupTimer = window.setTimeout(() => {
      const main = document.querySelector<HTMLElement>("main") || document.body;
      const vh = window.innerHeight || 900;
      const candidates = Array.from(
        main.querySelectorAll<HTMLElement>(
          "section, article, .sg-follow, .cms-card-interactive"
        )
      );
      const belowFold: HTMLElement[] = [];

      for (let i = 0; i < candidates.length; i += 1) {
        const el = candidates[i];
        if (el.classList.contains("sg-reveal-item") || el.classList.contains("cms-reveal-item")) continue;
        if (isExcludedScope(el) || isStickyOrFixed(el)) continue;
        const rect = el.getBoundingClientRect();
        // Only animate elements strictly below the initial viewport fold
        if (rect.top > vh * 1.02 && rect.height >= 48) {
          el.classList.add("sg-reveal-item");
          belowFold.push(el);
        }
      }

      if (belowFold.length === 0) return;
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-revealed");
              observer?.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -4% 0px", threshold: 0.03 }
      );
      belowFold.forEach((el) => observer?.observe(el));
    }, 140);

    return () => {
      window.clearTimeout(setupTimer);
      observer?.disconnect();
    };
  }, [pathname]);

  // 3. Tactile typing pulse on all non-admin inputs & textareas
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (prefersReducedMotion()) return;

    const typingTimers = new WeakMap<HTMLElement, number>();
    const onInput = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (target.closest(".admin-portal, .admin-select-popover, .swal2-container, [data-cms-motion='off']")) return;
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

    document.addEventListener("input", onInput, { passive: true });
    return () => document.removeEventListener("input", onInput);
  }, []);

  // 4. Delegated pointer-follow stretch on document.body (non-admin routes only)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (prefersReducedMotion()) return;
    if (window.matchMedia?.("(pointer: coarse)").matches && !window.matchMedia?.("(any-pointer: fine)").matches) {
      return;
    }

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
      if (target.closest(".admin-portal, .admin-select-popover, [data-cms-motion='off'], .swal2-container")) return null;
      const found = target.closest<HTMLElement>(FOLLOW_SELECTOR);
      if (!found) return null;
      if (found.getAttribute("data-select-open") === "true") return null;
      if (found.closest(".admin-portal, .admin-select-popover, [data-cms-motion='off']")) return null;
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
      card.classList.remove("is-sg-stretching", "is-cms-stretching");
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
      activeIsField = card.classList.contains("sg-field-follow") || card.classList.contains("cms-field-follow");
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

      const already = activeCard.classList.contains("is-sg-stretching");
      if (!already) {
        activeCard.classList.add("is-sg-stretching", "is-cms-stretching");
      }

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
      if (to instanceof Element) {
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

    document.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerout", onOut, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("scroll", onScrollOrResize, { passive: true, capture: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelPending();
      resetCard();
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
