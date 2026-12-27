"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { adminMotionEnabled } from "@/lib/admin-motion-loop";

const FOLLOW_SELECTOR =
  '.admin-card, .admin-card-dark, .admin-table-card, .admin-follow, .admin-field-follow, [data-admin-modal] [data-modal-stretch], [data-sg-origin-modal] .admin-card, [data-sg-origin-modal] .admin-card-dark';

const ACTION_TONES = ["view", "edit", "copy", "star", "delete", "success", "warn", "login"] as const;

function actionTone(el: HTMLElement): (typeof ACTION_TONES)[number] | null {
  const label = `${el.getAttribute("title") || ""} ${el.getAttribute("aria-label") || ""} ${el.textContent || ""}`.toLowerCase();
  const icon = el.querySelector("svg")?.getAttribute("class") || "";

  if (/delete|remove|trash/.test(label) || /lucide-trash/.test(icon)) return "delete";
  if (/edit|pencil/.test(label) || /lucide-pencil|lucide-edit|lucide-square-pen/.test(icon)) return "edit";
  if (/view|details/.test(label) || /lucide-eye/.test(icon)) return "view";
  if (/duplicate|download|invoice/.test(label) || /lucide-copy|lucide-download/.test(icon)) return "copy";
  if (/\bcopy\b/.test(label) && !/click to copy|oem|sku/.test(label)) return "copy";
  if (/default|star|feature/.test(label) || /lucide-star/.test(icon)) return "star";
  if (/publish|approve|unblock|activate|restore/.test(label) || /lucide-check|lucide-shield-check/.test(icon)) return "success";
  if (/block|ban|hide|reminder|warn/.test(label) || /lucide-ban|lucide-bell/.test(icon)) return "warn";
  if (/login as|log in as|impersonat/.test(label) || /lucide-log-in/.test(icon)) return "login";
  return null;
}

/** Class-only action button pass. No layout reads (no gBCR / getComputedStyle). */
function paintActionButtons(main: HTMLElement) {
  main.querySelectorAll<HTMLElement>("button, a").forEach((el) => {
    if (el.closest(".fixed, [role='dialog'], thead, .admin-seg-control, .admin-module-tabs-bar")) return;
    if (el.getAttribute("role") === "switch") return;
    if (el.classList.contains("admin-accent-btn") || el.classList.contains("admin-seg-btn")) return;

    const hasActionClass =
      el.classList.contains("admin-action") || el.classList.contains("admin-action-label");
    const tone = actionTone(el);
    if (!tone) {
      if (hasActionClass) {
        el.classList.remove("admin-action", "admin-action-label");
        ACTION_TONES.forEach((name) => el.classList.remove(`admin-action-${name}`));
      }
      return;
    }

    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    const iconOnly = text.length === 0;
    const inTable = Boolean(el.closest("table"));
    const cls = typeof el.className === "string" ? el.className : "";
    const compactClass = /(^|\s)h-(7|8|9|10)(\s|$)/.test(cls);
    const rowAction = (inTable || iconOnly) && (compactClass || iconOnly) && (iconOnly || text.length <= 18);

    if (!rowAction) {
      if (hasActionClass) {
        el.classList.remove("admin-action", "admin-action-label");
        ACTION_TONES.forEach((name) => el.classList.remove(`admin-action-${name}`));
      }
      return;
    }

    ACTION_TONES.forEach((name) => el.classList.remove(`admin-action-${name}`));
    el.classList.add(iconOnly ? "admin-action" : "admin-action-label", `admin-action-${tone}`);
  });
}

function isRedOrDestructive(el: HTMLElement): boolean {
  const text = (el.textContent || "").toLowerCase();
  if (/\b(delete|remove|destroy|ban|block|reject|trash)\b/.test(text)) return true;
  const cls = el.className?.toString() || "";
  return /bg-(red|rose)|admin-action-delete|danger/.test(cls);
}

function paintCancelButtons(portal: HTMLElement) {
  portal.querySelectorAll<HTMLElement>("button, a").forEach((el) => {
    if (el.closest(".admin-module-tabs-bar, .admin-seg-control, thead")) return;
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!/^(cancel|إلغاء)$/i.test(text)) return;

    const group = el.parentElement;
    const siblings = group
      ? Array.from(group.querySelectorAll<HTMLElement>("button, a")).filter((node) => node !== el)
      : [];
    const hasRedSibling = siblings.some((node) => isRedOrDestructive(node));

    if (hasRedSibling) {
      el.classList.remove("admin-cancel-btn");
      el.classList.add("admin-cancel-btn-neutral");
    } else {
      el.classList.remove("admin-cancel-btn-neutral");
      el.classList.add("admin-cancel-btn");
    }
  });
}

function markFollowTargets(main: HTMLElement) {
  main.querySelectorAll<HTMLElement>(".admin-card, .admin-card-dark, .admin-table-card").forEach((el) => {
    if (!el.closest(".fixed, [role='dialog']")) el.classList.add("admin-follow");
  });

  main.querySelectorAll("table").forEach((table) => {
    if (table.closest(".fixed")) return;
    let wrap: HTMLElement | null = table.parentElement;
    while (wrap && wrap !== main) {
      // class-based check instead of getComputedStyle
      if (/(^|\s)(admin-card|rounded-2xl|rounded-\[20px\]|rounded-xl)(\s|$)/.test(wrap.className || "")) {
        wrap.classList.add("admin-follow", "admin-card");
        return;
      }
      wrap = wrap.parentElement;
    }
    (table.parentElement || table).classList.add("admin-follow", "admin-card");
  });

  main.querySelectorAll<HTMLElement>(".rounded-2xl, .rounded-xl").forEach((el) => {
    if (el.closest(".fixed, [role='dialog']")) return;
    if (el.matches("input, button, a, label, select")) return;
    el.classList.add("admin-follow");
  });

  // Modals themselves must stay still: only fields inside them get the hover
  // motion. Strip any follow class that markup or a previous pass added.
  document.querySelectorAll<HTMLElement>('[role="dialog"]').forEach((dialog) => {
    if (dialog.closest(".swal2-container, nextjs-portal, .sg-modal-exit-clone")) return;
    dialog.classList.remove("admin-follow");
    dialog.querySelectorAll<HTMLElement>(".admin-follow").forEach((el) => {
      if (el.closest("[data-admin-modal]") && el.hasAttribute("data-modal-stretch")) return;
      if (el.closest("[data-sg-origin-modal]") && !el.hasAttribute("data-sg-modal-shell")) return;
      el.classList.remove("admin-follow");
    });
  });
  main.querySelectorAll<HTMLElement>(".fixed .admin-follow").forEach((el) => {
    if (el.closest("[data-sg-origin-modal]") && !el.hasAttribute("data-sg-modal-shell")) return;
    el.classList.remove("admin-follow");
  });

  // Demo modal: inner cards stretch with the pointer. The modal shell does not.
  document.querySelectorAll<HTMLElement>("[data-admin-modal] [data-modal-stretch]").forEach((el) => {
    if (el.matches('[role="dialog"]') || el.closest(".swal2-container, .sg-modal-exit-clone")) return;
    el.classList.add("admin-follow");
  });

  document.querySelectorAll<HTMLElement>("[data-sg-origin-modal] .admin-card, [data-sg-origin-modal] .admin-card-dark").forEach((el) => {
    if (el.hasAttribute("data-sg-modal-shell") || el.closest(".sg-origin-exit-clone, .swal2-container")) return;
    el.classList.add("admin-follow");
  });
}

/**
 * Every text / select / textarea (and its tight rounded wrapper) gets its own
 * pointer-follow hover effect, including inputs inside cards and modals.
 */
function markFieldTargets(main: HTMLElement) {
  const scopes: ParentNode[] = [main];
  document.querySelectorAll<HTMLElement>('[role="dialog"], [data-sg-origin-modal]').forEach((dialog) => {
    if (dialog.closest(".swal2-container, nextjs-portal, .sg-modal-exit-clone, .sg-origin-exit-clone")) return;
    if (scopes.includes(dialog)) return;
    scopes.push(dialog);
  });

  scopes.forEach((scope) => {
    scope.querySelectorAll<HTMLElement>("input, select, textarea").forEach((ctrl) => {
      if (ctrl.closest(".swal2-container, .admin-select-popover, [data-no-field-fx]")) return;
      if (ctrl.classList.contains("admin-field-follow") || ctrl.closest(".admin-field-follow")) return;
      if (ctrl instanceof HTMLInputElement) {
        const type = (ctrl.type || "text").toLowerCase();
        if (["hidden", "file", "button", "submit", "reset", "image"].includes(type)) return;
      }
      // Visibility check via offsetParent is cheaper than getComputedStyle.
      if (ctrl.offsetParent === null) return;

      let target: HTMLElement = ctrl;
      const wrap = ctrl.closest<HTMLElement>(".rounded-xl, .rounded-2xl, .rounded-lg, .rounded-full, .rounded-3xl");
      const wrapIsOurCard = wrap ? wrap.matches(".admin-card, .admin-card-dark, .admin-table-card, .admin-follow") : false;
      if (wrap && !wrapIsOurCard) {
        const fieldCount = wrap.querySelectorAll("input, select, textarea").length;
        target = fieldCount <= 2 ? wrap : ctrl;
      }
      target.classList.add("admin-field-follow");
    });
  });
}

function refreshPortal() {
  const portal = document.querySelector<HTMLElement>(".admin-portal");
  const main = portal?.querySelector<HTMLElement>("main");
  if (!portal || !main) return;
  markFollowTargets(main);
  markFieldTargets(main);
  paintActionButtons(main);
  paintCancelButtons(portal);
}

/**
 * Pointer-follow stretch for admin cards and tables, plus one colorful
 * action-button treatment across admin pages.
 *
 * Performance notes:
 * - One delegated pointer listener on .admin-portal (no per-element handlers).
 * - Card rect is measured once on pointerenter and cached; scroll/resize invalidates it.
 * - Pointer moves only write CSS custom properties, batched in a single rAF.
 * - DOM decoration runs on route change and on debounced childList mutations of <main>.
 */
export default function AdminCardStretchEffect() {
  const pathname = usePathname();

  // Re-decorate when the route changes. Runs after paint, once.
  useEffect(() => {
    const timer = window.setTimeout(refreshPortal, 80);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  // Observe only <main>, childList only, debounced. No body-wide attribute watching.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const portal = document.querySelector<HTMLElement>(".admin-portal");
    const main = portal?.querySelector<HTMLElement>("main");
    if (!main) return;

    let timer = 0;
    const schedule = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        refreshPortal();
      }, 450);
    };
    // Ignore chart tooltip churn so hovering a chart does not trigger a page scan.
    const relevantMutation = (mutations: MutationRecord[]) =>
      mutations.some((m) => {
        const target = m.target;
        if (target instanceof Element && target.closest(".recharts-wrapper, .recharts-tooltip-wrapper")) return false;
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof Element)) continue;
          if (node.closest(".recharts-wrapper, .recharts-tooltip-wrapper")) continue;
          return true;
        }
        return false;
      });
    const observer = new MutationObserver((mutations) => {
      if (relevantMutation(mutations)) schedule();
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => {
      if (timer) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  // Typing pulse on admin inputs (delegated, passive).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const typingTimers = new WeakMap<HTMLElement, number>();
    const onInput = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (!target.closest(".admin-portal")) return;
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

  // Delegated pointer handling. No document-wide listeners.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const portal = document.querySelector<HTMLElement>(".admin-portal");
    if (!portal) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia?.("(pointer: coarse)").matches) return;

    const main = portal.querySelector<HTMLElement>("main");

    let activeCard: HTMLElement | null = null;
    let activeRect: DOMRect | null = null;
    let rectStale = true;
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;
    let hasPoint = false;

    const inScope = (card: HTMLElement) => {
      if (main?.contains(card)) return true;
      if (card.closest("[data-admin-modal]") && card.hasAttribute("data-modal-stretch")) return true;
      if (card.closest("[data-sg-origin-modal]") && !card.hasAttribute("data-sg-modal-shell")) return true;
      const dialog = card.closest<HTMLElement>('[role="dialog"]');
      return Boolean(dialog && card.classList.contains("admin-field-follow"));
    };

    const resolveCard = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      const found = target.closest<HTMLElement>(FOLLOW_SELECTOR);
      if (!found || !portal.contains(found) || !inScope(found)) return null;
      return found;
    };

    const resetCard = () => {
      if (!activeCard) return;
      activeCard.classList.remove("is-stretching");
      activeCard.style.removeProperty("--card-tx");
      activeCard.style.removeProperty("--card-ty");
      activeCard.style.removeProperty("--card-sx");
      activeCard.style.removeProperty("--card-sy");
      activeCard.style.removeProperty("--card-rx");
      activeCard.style.removeProperty("--card-ry");
      activeCard.style.removeProperty("--card-mx");
      activeCard.style.removeProperty("--card-my");
      activeCard = null;
      activeRect = null;
    };

    const setActive = (card: HTMLElement | null) => {
      if (card === activeCard) return;
      resetCard();
      if (!card) return;
      activeCard = card;
      activeRect = card.getBoundingClientRect();
      rectStale = false;
    };

    const apply = () => {
      rafId = 0;
      if (!activeCard || !activeRect || !hasPoint) return;
      if (rectStale) {
        activeRect = activeCard.getBoundingClientRect();
        rectStale = false;
      }
      const rect = activeRect;
      const isField = activeCard.classList.contains("admin-field-follow");
      if (rect.width < (isField ? 28 : 40) || rect.height < (isField ? 24 : 40)) return;

      const px = Math.max(0, Math.min(1, (lastX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (lastY - rect.top) / rect.height));
      const nx = (px - 0.5) * 2;
      const ny = (py - 0.5) * 2;

      const noStretch =
        activeCard.hasAttribute("data-no-stretch") ||
        activeCard.querySelectorAll("tbody tr").length > 30;
      const isCompact = rect.width <= 560 && rect.height <= 360;
      const isVeryTall = rect.height > 640;

      let tx = 0;
      let ty = 0;
      let sx = 1;
      let sy = 1;
      let rx = 0;
      let ry = 0;

      if (noStretch) {
        // Keep cursor glow & border highlight only — zero 3D jitter on large scrollable tables
      } else if (isCompact) {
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

      const style = activeCard.style;
      const alreadyStretching = activeCard.classList.contains("is-stretching");
      activeCard.classList.add("is-stretching");
      style.setProperty("--card-tx", `${tx.toFixed(2)}px`);
      style.setProperty("--card-ty", `${ty.toFixed(2)}px`);
      style.setProperty("--card-sx", sx.toFixed(4));
      style.setProperty("--card-sy", sy.toFixed(4));
      style.setProperty("--card-rx", `${rx.toFixed(2)}deg`);
      style.setProperty("--card-ry", `${ry.toFixed(2)}deg`);
      // The cursor glow repaints its gradient when it moves. Update it every frame
      // only on small surfaces. On large cards/tables keep it fixed where the pointer
      // entered, so the tilt stays a pure composited transform with no per-frame paint.
      const moveGlow = isCompact || isField;
      if (moveGlow || !alreadyStretching) {
        style.setProperty("--card-mx", `${(px * 100).toFixed(1)}%`);
        style.setProperty("--card-my", `${(py * 100).toFixed(1)}%`);
      }
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (!adminMotionEnabled()) {
        resetCard();
        return;
      }
      const card = resolveCard(e.target);
      setActive(card);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (!adminMotionEnabled()) {
        resetCard();
        return;
      }
      lastX = e.clientX;
      lastY = e.clientY;
      hasPoint = true;
      if (!activeCard) return;
      // Pointer may have moved into a different card without a pointerover (fast moves / overlays).
      if (!(e.target instanceof Element) || !activeCard.contains(e.target)) {
        const card = resolveCard(e.target);
        if (card !== activeCard) setActive(card);
        if (!activeCard) return;
      }
      if (!rafId) rafId = window.requestAnimationFrame(apply);
    };

    const onOut = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const to = e.relatedTarget;
      if (to instanceof Node && activeCard?.contains(to)) return;
      if (to instanceof Node && portal.contains(to)) {
        const next = resolveCard(to);
        if (next) {
          setActive(next);
          return;
        }
      }
      resetCard();
    };

    const onScrollOrResize = () => {
      rectStale = true;
    };

    const onLeavePortal = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      resetCard();
    };

    // Stop stretching right away when animations are turned off.
    const motionObserver = new MutationObserver(() => {
      if (document.documentElement.getAttribute("data-admin-motion") === "off") onLeavePortal();
    });
    motionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-admin-motion"] });

    portal.addEventListener("pointerover", onOver, { passive: true });
    portal.addEventListener("pointermove", onMove, { passive: true });
    portal.addEventListener("pointerout", onOut, { passive: true });
    portal.addEventListener("pointerleave", onLeavePortal);
    window.addEventListener("scroll", onScrollOrResize, { passive: true, capture: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("blur", onLeavePortal);

    return () => {
      motionObserver.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      resetCard();
      portal.removeEventListener("pointerover", onOver);
      portal.removeEventListener("pointermove", onMove);
      portal.removeEventListener("pointerout", onOut);
      portal.removeEventListener("pointerleave", onLeavePortal);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("blur", onLeavePortal);
    };
  }, []);

  return null;
}
