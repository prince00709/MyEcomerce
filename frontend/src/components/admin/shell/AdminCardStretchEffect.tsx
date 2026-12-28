"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { adminMotionEnabled, onAdminMotionChange, prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";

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

/** Class-only action button pass. No layout reads and skips already-styled buttons to avoid dirtying styles. */
function paintActionButtons(main: HTMLElement) {
  const nodes = main.querySelectorAll<HTMLElement>("button, a");
  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i];
    if (el.closest(".fixed, [role='dialog'], thead, .admin-seg-control, .admin-module-tabs-bar")) continue;
    if (el.getAttribute("role") === "switch") continue;
    if (el.classList.contains("admin-accent-btn") || el.classList.contains("admin-seg-btn")) continue;

    const hasActionClass =
      el.classList.contains("admin-action") || el.classList.contains("admin-action-label");
    const tone = actionTone(el);
    if (!tone) {
      if (hasActionClass) {
        el.classList.remove("admin-action", "admin-action-label");
        for (let t = 0; t < ACTION_TONES.length; t += 1) {
          el.classList.remove(`admin-action-${ACTION_TONES[t]}`);
        }
      }
      continue;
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
        for (let t = 0; t < ACTION_TONES.length; t += 1) {
          el.classList.remove(`admin-action-${ACTION_TONES[t]}`);
        }
      }
      continue;
    }

    const baseClass = iconOnly ? "admin-action" : "admin-action-label";
    const otherBaseClass = iconOnly ? "admin-action-label" : "admin-action";
    const toneClass = `admin-action-${tone}`;

    // Skip DOM mutation completely if already painted with the exact target classes
    if (
      el.classList.contains(baseClass) &&
      el.classList.contains(toneClass) &&
      !el.classList.contains(otherBaseClass)
    ) {
      continue;
    }

    el.classList.remove(otherBaseClass);
    for (let t = 0; t < ACTION_TONES.length; t += 1) {
      const name = `admin-action-${ACTION_TONES[t]}`;
      if (name !== toneClass) el.classList.remove(name);
    }
    el.classList.add(baseClass, toneClass);
  }
}

function isRedOrDestructive(el: HTMLElement): boolean {
  const text = (el.textContent || "").toLowerCase();
  if (/\b(delete|remove|destroy|ban|block|reject|trash)\b/.test(text)) return true;
  const cls = el.className?.toString() || "";
  return /bg-(red|rose)|admin-action-delete|danger/.test(cls);
}

function paintCancelButtons(portal: HTMLElement) {
  const nodes = portal.querySelectorAll<HTMLElement>("button, a");
  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i];
    if (el.closest(".admin-module-tabs-bar, .admin-seg-control, thead")) continue;
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!/^(cancel|إلغاء)$/i.test(text)) continue;

    const group = el.parentElement;
    const siblings = group
      ? Array.from(group.querySelectorAll<HTMLElement>("button, a")).filter((node) => node !== el)
      : [];
    const hasRedSibling = siblings.some((node) => isRedOrDestructive(node));

    if (hasRedSibling) {
      if (!el.classList.contains("admin-cancel-btn-neutral") || el.classList.contains("admin-cancel-btn")) {
        el.classList.remove("admin-cancel-btn");
        el.classList.add("admin-cancel-btn-neutral");
      }
    } else if (!el.classList.contains("admin-cancel-btn") || el.classList.contains("admin-cancel-btn-neutral")) {
      el.classList.remove("admin-cancel-btn-neutral");
      el.classList.add("admin-cancel-btn");
    }
  }
}

function markFollowTargets(main: HTMLElement) {
  main.querySelectorAll<HTMLElement>(".admin-card, .admin-card-dark, .admin-table-card").forEach((el) => {
    if (!el.classList.contains("admin-follow") && !el.closest(".fixed, [role='dialog']")) {
      el.classList.add("admin-follow");
    }
  });

  main.querySelectorAll("table").forEach((table) => {
    if (table.closest(".fixed")) return;
    let wrap: HTMLElement | null = table.parentElement;
    while (wrap && wrap !== main) {
      if (/(^|\s)(admin-card|rounded-2xl|rounded-\[20px\]|rounded-xl)(\s|$)/.test(wrap.className || "")) {
        if (!wrap.classList.contains("admin-follow")) wrap.classList.add("admin-follow");
        if (!wrap.classList.contains("admin-card")) wrap.classList.add("admin-card");
        return;
      }
      wrap = wrap.parentElement;
    }
    const target = table.parentElement || table;
    if (!target.classList.contains("admin-follow")) target.classList.add("admin-follow");
    if (!target.classList.contains("admin-card")) target.classList.add("admin-card");
  });

  main.querySelectorAll<HTMLElement>(".rounded-2xl, .rounded-xl").forEach((el) => {
    if (el.classList.contains("admin-follow")) return;
    if (el.closest(".fixed, [role='dialog']")) return;
    if (el.matches("input, button, a, label, select")) return;
    el.classList.add("admin-follow");
  });

  // Modals themselves must stay still: only fields inside them get the hover motion.
  document.querySelectorAll<HTMLElement>('[role="dialog"]').forEach((dialog) => {
    if (dialog.closest(".swal2-container, nextjs-portal, .sg-modal-exit-clone")) return;
    if (dialog.classList.contains("admin-follow")) dialog.classList.remove("admin-follow");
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
    if (el.classList.contains("admin-follow")) return;
    if (el.matches('[role="dialog"]') || el.closest(".swal2-container, .sg-modal-exit-clone")) return;
    el.classList.add("admin-follow");
  });

  document.querySelectorAll<HTMLElement>("[data-sg-origin-modal] .admin-card, [data-sg-origin-modal] .admin-card-dark, [data-sg-origin-modal] .rounded-2xl, [data-sg-origin-modal] .rounded-xl").forEach((el) => {
    if (el.classList.contains("admin-follow")) return;
    if (
      el.hasAttribute("data-sg-modal-shell") ||
      el.hasAttribute("data-modal-clipper") ||
      el.hasAttribute("data-no-stretch") ||
      el.matches('[role="dialog"], input, select, textarea, button, a, label') ||
      el.closest(".sg-origin-exit-clone, .swal2-container, .admin-select-popover")
    ) {
      return;
    }
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w < 64 || h < 44) return;
    // Skip container wrappers that hold form fields directly unless explicitly an admin-card
    if (!el.matches(".admin-card, .admin-card-dark") && el.querySelector("input, select, textarea")) {
      return;
    }
    el.classList.add("admin-follow");
  });
}

/**
 * Every text / select / textarea (and its tight rounded wrapper) gets its own
 * pointer-follow hover effect, including inputs inside cards and modals.
 * Batches all offsetParent reads BEFORE any classList writes to avoid layout thrashing.
 */
function markFieldTargets(main: HTMLElement) {
  const scopes: ParentNode[] = [main];
  document.querySelectorAll<HTMLElement>('[role="dialog"], [data-sg-origin-modal]').forEach((dialog) => {
    if (dialog.closest(".swal2-container, nextjs-portal, .sg-modal-exit-clone, .sg-origin-exit-clone")) return;
    if (scopes.includes(dialog)) return;
    scopes.push(dialog);
  });

  // Phase 1: Batch DOM reads (offsetParent)
  const toMark: HTMLElement[] = [];
  for (let s = 0; s < scopes.length; s += 1) {
    const controls = scopes[s].querySelectorAll<HTMLElement>("input, select, textarea");
    for (let i = 0; i < controls.length; i += 1) {
      const ctrl = controls[i];
      if (ctrl.closest(".swal2-container, .admin-select-popover, [data-no-field-fx]")) continue;
      if (ctrl.classList.contains("admin-field-follow") || ctrl.closest(".admin-field-follow")) continue;
      if (ctrl instanceof HTMLInputElement) {
        const type = (ctrl.type || "text").toLowerCase();
        if (["hidden", "file", "button", "submit", "reset", "image"].includes(type)) continue;
      }
      if (ctrl.offsetParent === null) continue;

      let target: HTMLElement = ctrl;
      const wrap = ctrl.closest<HTMLElement>(".rounded-xl, .rounded-2xl, .rounded-lg, .rounded-full, .rounded-3xl");
      const wrapIsOurCard = wrap ? wrap.matches(".admin-card, .admin-card-dark, .admin-table-card, .admin-follow") : false;
      if (wrap && !wrapIsOurCard) {
        const fieldCount = wrap.querySelectorAll("input, select, textarea").length;
        target = fieldCount <= 2 ? wrap : ctrl;
      }
      if (!target.classList.contains("admin-field-follow")) {
        toMark.push(target);
      }
    }
  }

  // Phase 2: Batch DOM writes
  for (let i = 0; i < toMark.length; i += 1) {
    toMark[i].classList.add("admin-field-follow");
  }
}

function refreshPortal() {
  const portal = document.querySelector<HTMLElement>(".admin-portal");
  const main = portal?.querySelector<HTMLElement>("main");
  if (!portal || !main) return;
  // Batch field visibility reads before mutating follow/action classes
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
 * - Card rect & noStretch flag are measured inside rAF and cached; scroll/resize invalidates rect.
 * - Transform is written directly to `element.style.transform` (NOT inherited CSS variables),
 *   preventing per-frame style recalculation across hundreds/thousands of descendant table nodes.
 * - Non-inheriting `@property --card-mx` / `--card-my` drive the cursor glow with zero child recalc.
 * - Uses shared `subscribeAdminFrame` loop (sleeps when idle or tab hidden).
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
      }, 120);
    };
    const relevantMutation = (mutations: MutationRecord[]) =>
      mutations.some((m) => {
        const target = m.target;
        if (target instanceof Element && target.closest(".recharts-wrapper, .recharts-tooltip-wrapper, [data-perf-hud]")) {
          return false;
        }
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof Element)) continue;
          if (node.closest(".recharts-wrapper, .recharts-tooltip-wrapper, [data-perf-hud]")) continue;
          return true;
        }
        return false;
      });
    const observer = new MutationObserver((mutations) => {
      if (relevantMutation(mutations)) schedule();
    });
    observer.observe(main, { childList: true, subtree: true });
    // Also watch direct children of .admin-portal so portaled modals (AdminWorkspaceModal, MediaLibraryModal)
    // immediately decorate their inner cards & form fields upon opening.
    if (portal) observer.observe(portal, { childList: true, subtree: false });
    return () => {
      if (timer) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  // Typing pulse on admin inputs (delegated, passive).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (prefersReducedMotion()) return;
    const typingTimers = new WeakMap<HTMLElement, number>();
    const onInput = (e: Event) => {
      if (!adminMotionEnabled()) return;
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
    if (prefersReducedMotion()) return;
    if (
      window.matchMedia?.("(pointer: coarse)").matches &&
      !window.matchMedia?.("(any-pointer: fine)").matches
    ) {
      return;
    }

    const main = portal.querySelector<HTMLElement>("main");

    let activeCard: HTMLElement | null = null;
    let activeRect: DOMRect | null = null;
    let activeIsField = false;
    let activeNoStretch = false;
    let rectStale = true;
    let unsubscribeFrame: (() => void) | null = null;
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
      if (found.getAttribute("data-select-open") === "true") return null;
      return found;
    };

    const cancelPendingFrame = () => {
      if (!unsubscribeFrame) return;
      const u = unsubscribeFrame;
      unsubscribeFrame = null;
      u();
    };

    const resetCard = () => {
      if (!activeCard) return;
      const card = activeCard;
      card.classList.remove("is-stretching");
      card.style.removeProperty("transform");
      card.style.removeProperty("--card-mx");
      card.style.removeProperty("--card-my");
      activeCard = null;
      activeRect = null;
      activeIsField = false;
      activeNoStretch = false;
      rectStale = true;
    };

    const setActive = (card: HTMLElement | null) => {
      if (card === activeCard) return;
      resetCard();
      if (!card) return;
      activeCard = card;
      activeIsField = card.classList.contains("admin-field-follow");
      // Cache row-count check once per card entry instead of querying every frame
      activeNoStretch =
        card.hasAttribute("data-no-stretch") ||
        card.querySelectorAll("tbody tr").length > 30;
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
      if (rect.width < (activeIsField ? 28 : 40) || rect.height < (activeIsField ? 24 : 40)) return false;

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

      if (activeNoStretch) {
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
      if (!alreadyStretching) activeCard.classList.add("is-stretching");

      // Direct transform write avoids inherited CSS variable recalc across large card/table subtrees
      if (activeNoStretch) {
        style.removeProperty("transform");
      } else {
        style.transform = `perspective(900px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      }

      const moveGlow = isCompact || activeIsField;
      if (moveGlow || !alreadyStretching) {
        style.setProperty("--card-mx", `${(px * 100).toFixed(1)}%`);
        style.setProperty("--card-my", `${(py * 100).toFixed(1)}%`);
      }
      return false;
    };

    const scheduleApply = () => {
      if (unsubscribeFrame) return;
      unsubscribeFrame = subscribeAdminFrame(apply);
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
      if (!activeCard) {
        const card = resolveCard(e.target);
        if (card) setActive(card);
        if (!activeCard) return;
      } else if (!(e.target instanceof Element) || !activeCard.contains(e.target)) {
        const card = resolveCard(e.target);
        if (card !== activeCard) setActive(card);
        if (!activeCard) return;
      }
      scheduleApply();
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
      cancelPendingFrame();
      resetCard();
    };

    const onScrollOrResize = () => {
      rectStale = true;
    };

    const onLeavePortal = () => {
      cancelPendingFrame();
      resetCard();
    };

    const onVisibility = () => {
      if (document.hidden) onLeavePortal();
    };

    const unsubscribeMotion = onAdminMotionChange((enabled) => {
      if (!enabled) onLeavePortal();
    });

    portal.addEventListener("pointerover", onOver, { passive: true });
    portal.addEventListener("pointermove", onMove, { passive: true });
    portal.addEventListener("pointerout", onOut, { passive: true });
    portal.addEventListener("pointerleave", onLeavePortal);
    window.addEventListener("scroll", onScrollOrResize, { passive: true, capture: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("blur", onLeavePortal);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      unsubscribeMotion();
      cancelPendingFrame();
      resetCard();
      portal.removeEventListener("pointerover", onOver);
      portal.removeEventListener("pointermove", onMove);
      portal.removeEventListener("pointerout", onOut);
      portal.removeEventListener("pointerleave", onLeavePortal);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("blur", onLeavePortal);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
