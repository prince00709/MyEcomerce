"use client";

import { useEffect } from "react";

const FOLLOW_SELECTOR =
  '.admin-portal main .admin-card, .admin-portal main .admin-card-dark, .admin-portal main .admin-table-card, .admin-portal main .admin-follow, .admin-portal main .admin-field-follow, [role="dialog"] .admin-field-follow, [data-admin-modal] [data-modal-stretch], [data-sg-origin-modal] .admin-follow, [data-sg-origin-modal] .admin-field-follow';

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

function paintActionButtons(main: HTMLElement) {
  main.querySelectorAll<HTMLElement>("button, a").forEach((el) => {
    if (el.closest(".fixed, [role='dialog'], thead, .admin-seg-control, .admin-module-tabs-bar")) return;
    if (el.getAttribute("role") === "switch") return;
    if (el.classList.contains("admin-accent-btn") || el.classList.contains("admin-seg-btn")) return;

    const clearAction = () => {
      el.classList.remove("admin-action", "admin-action-label");
      ACTION_TONES.forEach((name) => el.classList.remove(`admin-action-${name}`));
    };

    const tone = actionTone(el);
    const rect = el.getBoundingClientRect();
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    const iconOnly = text.length === 0;
    const inTable = Boolean(el.closest("table"));
    const compact = rect.height > 0 && rect.height <= 40 && rect.width <= 140;
    const rowAction = Boolean(tone) && (inTable || iconOnly) && (compact || el.className.includes("h-8") || el.className.includes("h-7")) && (iconOnly || text.length <= 18);

    if (!rowAction || !tone) {
      if (el.classList.contains("admin-action") || el.classList.contains("admin-action-label")) clearAction();
      return;
    }

    ACTION_TONES.forEach((name) => el.classList.remove(`admin-action-${name}`));
    el.classList.add(iconOnly ? "admin-action" : "admin-action-label", `admin-action-${tone}`);
    if (!iconOnly) el.classList.remove("admin-action");
    else el.classList.remove("admin-action-label");
  });
}

function isRedOrDestructive(el: HTMLElement): boolean {
  const text = (el.textContent || "").toLowerCase();
  if (/\b(delete|remove|destroy|ban|block|reject|trash)\b/.test(text)) return true;
  const cls = el.className?.toString() || "";
  if (/bg-(red|rose)|admin-action-delete|danger/.test(cls)) return true;
  const bg = getComputedStyle(el).backgroundColor;
  const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (match) {
    const [, r, g, b] = match.map(Number);
    if (r > 170 && g < 90 && b < 110) return true;
  }
  return false;
}

function paintCancelButtons() {
  const portal = document.querySelector<HTMLElement>(".admin-portal");
  if (!portal) return;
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
      const radius = parseFloat(getComputedStyle(wrap).borderRadius) || 0;
      if (radius >= 12 && wrap.clientHeight >= 80) {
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
    if (el.clientWidth < 120 || el.clientHeight < 56) return;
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

  const controls = new Set<HTMLElement>();
  scopes.forEach((scope) => {
    scope.querySelectorAll<HTMLElement>("input, select, textarea").forEach((ctrl) => {
      if (ctrl.closest(".swal2-container, .admin-select-popover, [data-no-field-fx]")) return;
      controls.add(ctrl);
    });
  });

  controls.forEach((ctrl) => {
    if (ctrl instanceof HTMLInputElement) {
      const type = (ctrl.type || "text").toLowerCase();
      if (["hidden", "file", "button", "submit", "reset", "image"].includes(type)) return;
    }
    if (ctrl.classList.contains("admin-field-follow") || ctrl.closest(".admin-field-follow")) return;
    const cs = getComputedStyle(ctrl);
    if (cs.display === "none" || cs.visibility === "hidden") return;

    let target: HTMLElement = ctrl;
    const wrap = ctrl.closest<HTMLElement>(".rounded-xl, .rounded-2xl, .rounded-lg, .rounded-full, .rounded-3xl");
    const wrapIsOurCard = wrap ? wrap.matches(".admin-card, .admin-card-dark, .admin-table-card, .admin-follow") : false;
    if (wrap && !wrapIsOurCard) {
      const rect = wrap.getBoundingClientRect();
      const fieldCount = wrap.querySelectorAll("input, select, textarea").length;
      if (fieldCount <= 2 && rect.height > 0 && rect.height <= 160 && rect.width <= 780) {
        target = wrap;
      }
    }

    target.classList.add("admin-field-follow");
  });
}

/**
 * Pointer-follow stretch for admin cards and tables, plus one colorful
 * action-button treatment across admin pages.
 */
export default function AdminCardStretchEffect() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const currentMain = () => document.querySelector<HTMLElement>(".admin-portal main");

    let refreshTimer = 0;
    const refresh = () => {
      refreshTimer = 0;
      const main = currentMain();
      if (!main) return;
      markFollowTargets(main);
      markFieldTargets(main);
      paintActionButtons(main);
      paintCancelButtons();
    };
    const scheduleRefresh = () => {
      if (refreshTimer) return;
      refreshTimer = window.setTimeout(refresh, 120);
    };

    const observer = new MutationObserver(() => scheduleRefresh());

    // Defer initial DOM decoration & observation slightly so nested <Suspense>
    // routes finish React hydration cleanly with zero attribute mismatch warnings.
    const initTimer = window.setTimeout(() => {
      scheduleRefresh();
      observer.observe(document.body, { childList: true, subtree: true });
    }, 350);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches;

    const typingTimers = new WeakMap<HTMLElement, number>();
    const onInput = (e: Event) => {
      if (reducedMotion) return;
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

    if (reducedMotion || coarsePointer) {
      return () => {
        window.clearTimeout(initTimer);
        if (refreshTimer) window.clearTimeout(refreshTimer);
        observer.disconnect();
        document.removeEventListener("input", onInput);
      };
    }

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
      const main = currentMain();
      const portal = document.querySelector<HTMLElement>(".admin-portal");
      const card = target?.closest<HTMLElement>(FOLLOW_SELECTOR);

      if (card !== activeCard) {
        resetCard(activeCard);
        const dialog = card?.closest<HTMLElement>('[role="dialog"]') ?? null;
        const inScope = Boolean(
          card &&
            (main?.contains(card) ||
              Boolean(dialog && card.classList.contains("admin-field-follow")) ||
              Boolean(card.closest("[data-admin-modal]") && card.hasAttribute("data-modal-stretch")) ||
              Boolean(card.closest("[data-sg-origin-modal]") && !card.hasAttribute("data-sg-modal-shell")))
        );
        activeCard = inScope && card ? card : null;
      }

      if (!activeCard) return;

      const rect = activeCard.getBoundingClientRect();
      const isField = activeCard.classList.contains("admin-field-follow");
      if (rect.width < (isField ? 28 : 40) || rect.height < (isField ? 24 : 40)) return;

      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const nx = Math.max(-1, Math.min(1, (px - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (py - 0.5) * 2));

      // Scale elastic pointer-follow gently by surface size so ALL cards and
      // tables visibly move with the cursor while massive scrollable tables
      // (data-no-stretch or >30 rows) stay rock-steady without jitter.
      const noStretch =
        activeCard.hasAttribute("data-no-stretch") ||
        activeCard.querySelectorAll("tbody tr").length > 30;
      const isCompact = rect.width <= 560 && rect.height <= 360;
      const isVeryTall = rect.height > 640;

      let tx = "0.00";
      let ty = "0.00";
      let sx = "1";
      let sy = "1";
      let rx = "0.00";
      let ry = "0.00";

      if (noStretch) {
        // Keep cursor glow & border highlight only — zero 3D jitter on large scrollable tables
      } else if (isCompact) {
        tx = (nx * 7).toFixed(2);
        ty = (ny * 7).toFixed(2);
        sx = (1 + (Math.abs(nx) * 0.02 - Math.abs(ny) * 0.008)).toFixed(4);
        sy = (1 + (Math.abs(ny) * 0.02 - Math.abs(nx) * 0.008)).toFixed(4);
        rx = (-ny * 2.4).toFixed(2);
        ry = (nx * 2.4).toFixed(2);
      } else if (isVeryTall) {
        tx = (nx * 4.0).toFixed(2);
        ty = (ny * 3.0).toFixed(2);
        rx = (-ny * 0.35).toFixed(2);
        ry = (nx * 0.45).toFixed(2);
      } else {
        tx = (nx * 5.5).toFixed(2);
        ty = (ny * 4.5).toFixed(2);
        sx = (1 + (Math.abs(nx) * 0.006 - Math.abs(ny) * 0.003)).toFixed(4);
        sy = (1 + (Math.abs(ny) * 0.006 - Math.abs(nx) * 0.003)).toFixed(4);
        rx = (-ny * 1.1).toFixed(2);
        ry = (nx * 1.1).toFixed(2);
      }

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
      window.clearTimeout(initTimer);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      resetCard(activeCard);
      document.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onLeaveWindow);
      document.removeEventListener("mouseleave", onLeaveWindow);
      document.removeEventListener("input", onInput);
    };
  }, []);

  return null;
}
