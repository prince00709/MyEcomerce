"use client";

import { useEffect } from "react";
import { animate } from "framer-motion";
import { attachLiquidStretch, detachLiquidStretch } from "@/components/ui/liquidStretch";
import { adminMotionEnabled, prefersReducedMotion } from "@/lib/admin-motion-loop";

type ModalVariant = "center" | "right" | "left" | "bottom";

type OriginBox = { x: number; y: number; scale: number; opacity: number };

const OVERLAY_SELECTOR = "div.fixed.inset-0";
const SKIP_SELECTOR =
  ".pointer-events-none, .admin-cursor-layer, .admin-select-popover, .swal2-container, .sg-modal-exit-clone, .sg-origin-exit-clone, nextjs-portal, [data-no-modal-fx], [data-admin-modal]";

const OPEN_SPRING = { type: "spring" as const, stiffness: 280, damping: 32, mass: 0.92 };
const CLOSE_SPRING = { type: "spring" as const, stiffness: 340, damping: 36, mass: 0.88 };
const DRAWER_OPEN_SPRING = { type: "spring" as const, stiffness: 260, damping: 34, mass: 0.95 };
const DRAWER_CLOSE_SPRING = { type: "spring" as const, stiffness: 300, damping: 36, mass: 0.9 };

type PanelPaint = { backgroundColor: string; borderColor: string; boxShadow: string; color: string };

const origins = new WeakMap<HTMLElement, HTMLElement | null>();
const hosts = new WeakMap<HTMLElement, HTMLElement>();
const paints = new WeakMap<HTMLElement, PanelPaint>();
let pageOrigin: HTMLElement | null = null;
let innerOrigin: HTMLElement | null = null;

function readPaint(panel: HTMLElement): PanelPaint {
  const cs = window.getComputedStyle(panel);
  return {
    backgroundColor: cs.backgroundColor,
    borderColor: cs.borderTopColor,
    boxShadow: cs.boxShadow,
    color: cs.color,
  };
}

function applyPaint(panel: HTMLElement, paint: PanelPaint | undefined) {
  if (!paint) return;
  if (paint.backgroundColor && paint.backgroundColor !== "rgba(0, 0, 0, 0)" && paint.backgroundColor !== "transparent") {
    panel.style.backgroundColor = paint.backgroundColor;
  }
  if (paint.borderColor) panel.style.borderColor = paint.borderColor;
  if (paint.boxShadow && paint.boxShadow !== "none") panel.style.boxShadow = paint.boxShadow;
  if (paint.color) panel.style.color = paint.color;
}

function originVisible(origin: HTMLElement | null) {
  if (!origin || !origin.isConnected) return false;
  const rect = origin.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  return rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
}

function isOverlay(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.tagName !== "DIV") return false;
  if (!el.classList.contains("fixed") || !el.classList.contains("inset-0")) return false;
  if (el.matches(SKIP_SELECTOR)) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  if (el.closest("nextjs-portal, .swal2-container, .admin-cursor-layer, .sg-modal-exit-clone, .sg-origin-exit-clone, [data-no-modal-fx], [data-admin-modal]")) return false;
  const cs = window.getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden") return false;
  if (cs.pointerEvents === "none") return false;
  return true;
}

function isBackdrop(el: HTMLElement) {
  return el.matches(".absolute.inset-0, .fixed.inset-0, .admin-more-backdrop, [data-modal-backdrop], .inset-0");
}

function findPanel(overlay: HTMLElement): HTMLElement | null {
  if (overlay.classList.contains("admin-more-layer")) {
    return overlay.querySelector<HTMLElement>(".admin-more-sheet");
  }
  const kids = Array.from(overlay.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
  const panels = kids.filter((el) => !isBackdrop(el));
  if (!panels.length) return null;
  return panels[panels.length - 1];
}

function detectVariant(overlay: HTMLElement, panel: HTMLElement): ModalVariant {
  const rect = panel.getBoundingClientRect();
  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const cls = typeof overlay.className === "string" ? overlay.className : "";

  if (overlay.classList.contains("admin-more-layer")) return "bottom";

  const fullHeightSide = rect.height >= vh * 0.86 && rect.width < vw * 0.96;
  if (fullHeightSide && rect.width > 0) {
    return rect.left + rect.width / 2 > vw / 2 ? "right" : "left";
  }

  const bottomAnchored = rect.width >= vw * 0.86 && Math.abs(vh - rect.bottom) <= 28 && rect.height < vh * 0.9;
  if (bottomAnchored) return "bottom";
  if (cls.includes("items-end") && !cls.includes("sm:items-center") && window.innerWidth < 640) return "bottom";
  if (cls.includes("justify-end") && rect.width > 0 && rect.height >= vh * 0.7) {
    return rect.left + rect.width / 2 > vw / 2 ? "right" : "left";
  }
  if (cls.includes("justify-start") && rect.width > 0 && rect.height >= vh * 0.7) {
    return rect.left + rect.width / 2 > vw / 2 ? "right" : "left";
  }
  return "center";
}

function measureFrom(panel: DOMRect, origin: HTMLElement | null, variant: ModalVariant): OriginBox {
  if (variant === "right" || variant === "left") {
    const travel = panel.width + 36;
    const rtl = document.documentElement.dir === "rtl";
    const toRight = variant === "right" ? !rtl : rtl;
    return { x: toRight ? travel : -travel, y: 0, scale: 1, opacity: 1 };
  }
  if (variant === "bottom") return { x: 0, y: panel.height + 28, scale: 1, opacity: 1 };
  if (!originVisible(origin) || !origin) return { x: 0, y: 0, scale: 0.96, opacity: 0 };
  const rect = origin.getBoundingClientRect();
  const scale = Math.min(0.46, Math.max(0.16, Math.max(rect.width, rect.height) / Math.max(panel.width, panel.height, 1)));
  return {
    x: rect.left + rect.width / 2 - (panel.left + panel.width / 2),
    y: rect.top + rect.height / 2 - (panel.top + panel.height / 2),
    scale,
    opacity: 0.35,
  };
}

function copyScrollPositions(source: HTMLElement, clone: HTMLElement) {
  clone.scrollTop = source.scrollTop;
  clone.scrollLeft = source.scrollLeft;
  const sourceNodes = Array.from(source.querySelectorAll<HTMLElement>("*"));
  const cloneNodes = Array.from(clone.querySelectorAll<HTMLElement>("*"));
  sourceNodes.forEach((node, index) => {
    const copy = cloneNodes[index];
    if (!copy) return;
    if (node.scrollTop || node.scrollLeft) {
      copy.scrollTop = node.scrollTop;
      copy.scrollLeft = node.scrollLeft;
    }
  });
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
    } else if (src instanceof HTMLSelectElement && dst instanceof HTMLSelectElement) {
      dst.value = src.value;
    }
  });
}

function pickOrigin() {
  const open = document.querySelector("[data-sg-origin-fx='opening'], [data-sg-origin-fx='open']");
  if (open && innerOrigin) return innerOrigin;
  return pageOrigin;
}

function playPanel(panel: HTMLElement, from: OriginBox, variant: ModalVariant, opening: boolean) {
  const reduced = prefersReducedMotion();
  const spring = reduced
    ? { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const }
    : variant === "center"
      ? opening
        ? OPEN_SPRING
        : CLOSE_SPRING
      : opening
        ? DRAWER_OPEN_SPRING
        : DRAWER_CLOSE_SPRING;

  if (opening) {
    return animate(
      panel,
      reduced
        ? { opacity: [0, 1] }
        : { x: [from.x, 0], y: [from.y, 0], scale: [from.scale, 1], opacity: [from.opacity, 1] },
      spring
    );
  }
  return animate(
    panel,
    reduced ? { opacity: 0 } : { x: from.x, y: from.y, scale: from.scale, opacity: from.opacity },
    spring
  );
}

function startOverlay(overlay: HTMLElement) {
  if (overlay.dataset.sgOriginFx) return;
  const panel = findPanel(overlay);
  if (!panel) {
    overlay.dataset.sgOriginFx = "skip";
    return;
  }

  const variant = detectVariant(overlay, panel);
  const origin = pickOrigin();
  origins.set(overlay, origin);
  hosts.set(overlay, overlay.parentElement || document.body);
  paints.set(overlay, readPaint(panel));
  overlay.dataset.sgOriginFx = "opening";
  overlay.dataset.sgOriginModal = "";
  panel.dataset.sgModalShell = "1";
  panel.style.transformOrigin = "center center";
  if (panel.classList.contains("admin-more-sheet")) panel.style.animation = "none";

  const rect = panel.getBoundingClientRect();
  const from = prefersReducedMotion() ? { x: 0, y: 0, scale: 1, opacity: 0 } : measureFrom(rect, origin, variant);
  const controls = playPanel(panel, from, variant, true);
  controls.then(() => {
    if (!overlay.isConnected || overlay.dataset.sgOriginFx !== "opening") return;
    overlay.dataset.sgOriginFx = "open";
    panel.style.transform = "";
    panel.style.opacity = "";
    // The mobile More sheet grows/shrinks with its accordion submenu, so a
    // fixed-outline liquid fill would leave the lower part transparent.
    if (adminMotionEnabled() && !panel.classList.contains("admin-more-sheet")) attachLiquidStretch(panel);
  });
}

function liftOverlayBackdrop(clone: HTMLElement) {
  const cs = window.getComputedStyle(clone);
  const background = cs.backgroundColor;
  const blur = cs.backdropFilter || cs.getPropertyValue("-webkit-backdrop-filter");
  const hasBackground = Boolean(background && background !== "rgba(0, 0, 0, 0)" && background !== "transparent");
  const hasBlur = Boolean(blur && blur !== "none");
  if (!hasBackground && !hasBlur) return null;

  const layer = document.createElement("div");
  layer.setAttribute("data-modal-backdrop", "");
  layer.style.position = "absolute";
  layer.style.inset = "0";
  layer.style.zIndex = "0";
  layer.style.pointerEvents = "none";
  layer.style.backgroundColor = background;
  if (hasBlur) {
    layer.style.backdropFilter = blur;
    layer.style.setProperty("-webkit-backdrop-filter", blur);
  }
  clone.style.backgroundColor = "transparent";
  clone.style.backdropFilter = "none";
  clone.style.setProperty("-webkit-backdrop-filter", "none");
  clone.insertBefore(layer, clone.firstChild);
  return layer;
}

function playExit(overlay: HTMLElement) {
  const sourcePanel = findPanel(overlay);
  detachLiquidStretch(sourcePanel);
  const clone = overlay.cloneNode(true) as HTMLElement;
  copyFieldValues(overlay, clone);
  copyScrollPositions(overlay, clone);
  clone.querySelectorAll(".sg-liquid-runtime-svg").forEach((node) => node.remove());
  clone.classList.remove("sg-liquid-live");
  clone.querySelectorAll(".sg-liquid-live").forEach((node) => node.classList.remove("sg-liquid-live"));
  clone.removeAttribute("data-sg-origin-fx");
  clone.removeAttribute("data-sg-origin-modal");
  clone.classList.add("sg-origin-exit-clone");
  clone.setAttribute("aria-hidden", "true");
  clone.setAttribute("inert", "");
  clone.style.setProperty("pointer-events", "none", "important");
  clone.style.setProperty("z-index", "2147482000", "important");
  clone.style.animation = "none";
  clone.style.opacity = "1";

  const savedHost = hosts.get(overlay);
  const host = savedHost?.isConnected ? savedHost : document.body;
  host.appendChild(clone);
  const panel = findPanel(clone);
  if (!panel) {
    clone.remove();
    return;
  }
  panel.classList.remove("sg-liquid-live", "is-stretching");
  panel.removeAttribute("data-sg-liquid");
  applyPaint(panel, paints.get(overlay));
  panel.style.transform = "none";
  panel.style.transformOrigin = "center center";
  panel.style.animation = "none";
  panel.style.transition = "none";
  clone.style.transition = "none";
  if (window.getComputedStyle(panel).position === "static") panel.style.position = "relative";
  panel.style.zIndex = "1";

  const backdrops = Array.from(clone.children).filter(
    (child): child is HTMLElement => child instanceof HTMLElement && child !== panel && isBackdrop(child)
  );
  const lifted = liftOverlayBackdrop(clone);
  if (lifted) backdrops.push(lifted);

  const variant = detectVariant(clone, panel);
  const reduced = prefersReducedMotion();
  const fadeClose = clone.dataset.sgModalExit === "fade";
  const from = reduced || fadeClose
    ? { x: 0, y: 0, scale: fadeClose && !reduced ? 0.985 : 1, opacity: 0 }
    : measureFrom(panel.getBoundingClientRect(), origins.get(overlay) || null, variant);
  const closeEase = reduced
    ? { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const }
    : fadeClose
      ? { duration: 0.24, ease: [0.4, 0, 0.2, 1] as const }
      : null;
  const backdropEase = reduced
    ? { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const }
    : { duration: fadeClose ? 0.22 : 0.28, ease: [0.4, 0, 0.2, 1] as const };
  const panelClose = fadeClose || reduced
    ? animate(panel, reduced ? { opacity: 0 } : { opacity: 0, scale: 0.985 }, closeEase ?? { duration: 0.16 })
    : playPanel(panel, from, variant, false);
  void Promise.all([
    Promise.resolve(panelClose),
    ...backdrops.map((backdrop) => Promise.resolve(animate(backdrop, { opacity: 0 }, backdropEase))),
  ]).then(() => clone.remove());
}

function trackOrigin(event: PointerEvent) {
  const target = event.target instanceof Element ? event.target : null;
  const trigger = target?.closest<HTMLElement>("button, a, [role='button'], input[type='submit']");
  if (!trigger) return;
  const overlay = trigger.closest<HTMLElement>("[data-sg-origin-modal], [data-admin-modal], .swal2-container");
  if (overlay) {
    innerOrigin = trigger;
    return;
  }
  pageOrigin = trigger;
  innerOrigin = null;
}

declare global {
  interface Window {
    __sgModalOrigin?: () => HTMLElement | null;
  }
}

export default function ModalMotion() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof MutationObserver === "undefined") return;

    window.__sgModalOrigin = () => pickOrigin();
    document.addEventListener("pointerdown", trackOrigin, true);

    const handleAdded = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.closest(".recharts-wrapper, .recharts-tooltip-wrapper")) return;
      const isSelfFixed = node.classList.contains("fixed");
      if (isSelfFixed && isOverlay(node)) startOverlay(node);
      if (node.getElementsByClassName("fixed").length > 0) {
        node.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR).forEach((el) => {
          if (isOverlay(el)) startOverlay(el);
        });
      }
    };

    const handleRemoved = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      const exit = (overlay: HTMLElement) => {
        if (overlay.dataset.sgOriginFx !== "open" && overlay.dataset.sgOriginFx !== "opening") return;
        overlay.dataset.sgOriginFx = "closing";
        playExit(overlay);
      };
      if (node.classList.contains("fixed") && node.matches(OVERLAY_SELECTOR)) exit(node);
      if (node.getElementsByClassName("fixed").length > 0) {
        node.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR).forEach((el) => {
          if (!el.isConnected) exit(el);
        });
      }
    };

    document.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR).forEach((el) => {
      if (isOverlay(el)) startOverlay(el);
    });

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach(handleAdded);
        record.removedNodes.forEach(handleRemoved);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", trackOrigin, true);
      delete window.__sgModalOrigin;
    };
  }, []);

  return null;
}
