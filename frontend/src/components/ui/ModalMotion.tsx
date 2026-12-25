"use client";

import { useEffect } from "react";

type ModalVariant = "center" | "right" | "left" | "bottom";

const OVERLAY_SELECTOR = "div.fixed.inset-0";
const SKIP_SELECTOR =
  ".pointer-events-none, .admin-cursor-layer, .admin-select-popover, .swal2-container, .sg-modal-exit-clone, nextjs-portal, [data-no-modal-fx]";
const INLINE_MOTION_RE = /(?:^|;)\s*(opacity|transform)\s*:/;

function isOverlay(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.tagName !== "DIV") return false;
  if (!el.classList.contains("fixed") || !el.classList.contains("inset-0")) return false;
  if (el.matches(SKIP_SELECTOR)) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  if (el.closest("nextjs-portal, .swal2-container, .admin-cursor-layer, .sg-modal-exit-clone, [data-no-modal-fx]")) return false;
  const cs = window.getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden") return false;
  if (cs.pointerEvents === "none") return false;
  return true;
}

function hasNativeMotion(overlay: HTMLElement): boolean {
  if (INLINE_MOTION_RE.test(overlay.getAttribute("style") || "")) return true;
  const styled = overlay.querySelectorAll<HTMLElement>("[style]");
  let checked = 0;
  for (const node of Array.from(styled)) {
    if (INLINE_MOTION_RE.test(node.getAttribute("style") || "")) return true;
    if (++checked >= 16) break;
  }
  return false;
}

function findPanel(overlay: HTMLElement): HTMLElement | null {
  const kids = Array.from(overlay.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
  if (!kids.length) return null;
  const isBackdrop = (el: HTMLElement) =>
    el.matches(".absolute.inset-0, .fixed.inset-0, .inset-0, [data-modal-backdrop]");
  const panels = kids.filter((el) => !isBackdrop(el));
  if (!panels.length) return overlay.getAttribute("role") === "dialog" ? overlay : null;
  return panels[panels.length - 1];
}

function detectVariant(overlay: HTMLElement, panel: HTMLElement): ModalVariant {
  const rect = panel.getBoundingClientRect();
  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const cls = typeof overlay.className === "string" ? overlay.className : "";

  const fullHeightSide = rect.height >= vh * 0.86 && rect.width < vw * 0.96;
  if (fullHeightSide && rect.width > 0) {
    return rect.left + rect.width / 2 > vw / 2 ? "right" : "left";
  }

  const bottomAnchored = rect.width >= vw * 0.86 && Math.abs(vh - rect.bottom) <= 28 && rect.height < vh * 0.9;
  if (bottomAnchored) return "bottom";
  if (cls.includes("items-end") && !cls.includes("sm:items-center")) return "bottom";
  if (cls.includes("justify-end") && rect.width > 0) return rect.left + rect.width / 2 > vw / 2 ? "right" : "left";
  if (cls.includes("justify-start") && rect.width > 0) return rect.left + rect.width / 2 > vw / 2 ? "right" : "left";

  return "center";
}

function applyOpen(overlay: HTMLElement) {
  if (overlay.dataset.sgModalFx) return;
  if (hasNativeMotion(overlay)) {
    overlay.dataset.sgModalFx = "native";
    return;
  }

  const panel = findPanel(overlay);
  overlay.dataset.sgModalFx = "open";

  if (!panel) {
    overlay.classList.add("sg-modal-enter", "sg-modal-enter--center");
    return;
  }

  const variant = detectVariant(overlay, panel);
  panel.classList.add("sg-modal-panel");
  panel.dataset.sgModalVariant = variant;
  overlay.classList.add("sg-modal-enter", `sg-modal-enter--${variant}`);
}

function copyFieldValues(source: HTMLElement, clone: HTMLElement) {
  const sourceFields = Array.from(source.querySelectorAll("input, textarea, select"));
  const cloneFields = Array.from(clone.querySelectorAll("input, textarea, select"));
  sourceFields.forEach((src, index) => {
    const dst = cloneFields[index];
    if (!dst) return;
    if (src instanceof HTMLInputElement && dst instanceof HTMLInputElement) {
      if (src.type === "checkbox" || src.type === "radio") dst.checked = src.checked;
      else dst.value = src.value;
    } else if (src instanceof HTMLTextAreaElement && dst instanceof HTMLTextAreaElement) {
      dst.value = src.value;
      dst.textContent = src.value;
    } else if (src instanceof HTMLSelectElement && dst instanceof HTMLSelectElement) {
      dst.value = src.value;
    }
  });
}

function playExit(overlay: HTMLElement) {
  const panel = overlay.querySelector<HTMLElement>(".sg-modal-panel");
  const variant = (panel?.dataset.sgModalVariant as ModalVariant | undefined) || "center";

  const clone = overlay.cloneNode(true) as HTMLElement;
  copyFieldValues(overlay, clone);

  clone.removeAttribute("data-sg-modal-fx");
  clone.classList.remove(
    "sg-modal-enter",
    "sg-modal-enter--center",
    "sg-modal-enter--right",
    "sg-modal-enter--left",
    "sg-modal-enter--bottom"
  );
  clone.classList.add("sg-modal-exit-clone", `sg-modal-exit--${variant}`);
  clone.setAttribute("aria-hidden", "true");
  clone.setAttribute("inert", "");
  clone.style.setProperty("position", "fixed", "important");
  clone.style.setProperty("inset", "0", "important");
  clone.style.setProperty("width", "100vw", "important");
  clone.style.setProperty("height", "100vh", "important");
  clone.style.setProperty("margin", "0", "important");
  clone.style.setProperty("pointer-events", "none", "important");
  clone.style.setProperty("z-index", "2147482000", "important");

  const host = document.querySelector<HTMLElement>(".admin-portal") || document.body;
  host.appendChild(clone);
  window.setTimeout(() => clone.remove(), 360);
}

/**
 * Gives every full-screen dialog / drawer / bottom sheet in the project an
 * animated open and close, even when the component unmounts it instantly.
 */
export default function ModalMotion() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof MutationObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const startOverlay = (el: HTMLElement) => {
      if (el.dataset.sgModalFx) return;
      applyOpen(el);
    };

    const handleAdded = (node: Node) => {
      if (!(node instanceof Element)) return;
      if (isOverlay(node)) startOverlay(node);
      node.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR).forEach((el) => {
        if (isOverlay(el)) startOverlay(el);
      });
    };

    const handleRemoved = (node: Node) => {
      if (!(node instanceof Element)) return;
      if (node instanceof HTMLElement && node.dataset.sgModalFx === "open") {
        playExit(node);
        return;
      }
      node.querySelectorAll<HTMLElement>('[data-sg-modal-fx="open"]').forEach((el) => {
        if (el.isConnected) return;
        playExit(el);
      });
    };

    // Existing overlays that were already mounted before hydration.
    document.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR).forEach((el) => {
      if (isOverlay(el)) applyOpen(el);
    });

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach(handleAdded);
        record.removedNodes.forEach(handleRemoved);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, []);

  return null;
}
