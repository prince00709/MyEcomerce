"use client";

import Swal from "sweetalert2";
import { tr } from "./i18n";

const translateAlert = (value) => (typeof value === "string" ? tr(value) : value);

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
};

const ERROR_ICON = `
  <span class="sg-swal-badge sg-swal-badge-error" aria-hidden="true">
    <span class="sg-swal-halo"></span>
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path class="sg-swal-x-path" d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    </svg>
  </span>
`;

function themeColor(name, fallback) {
  if (typeof document === "undefined") return fallback;
  const root = document.querySelector(".admin-portal") || document.documentElement;
  const value = getComputedStyle(root).getPropertyValue(name).trim();
  return value || fallback;
}

function originVisible(origin) {
  if (!origin || !origin.isConnected) return false;
  const rect = origin.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  return rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
}

function swalFrom(popup, origin) {
  const rect = popup.getBoundingClientRect();
  if (!originVisible(origin)) return { x: 0, y: 0, scale: 0.96, opacity: 0 };
  const box = origin.getBoundingClientRect();
  const scale = Math.min(0.46, Math.max(0.16, Math.max(box.width, box.height) / Math.max(rect.width, rect.height, 1)));
  return {
    x: box.left + box.width / 2 - (rect.left + rect.width / 2),
    y: box.top + box.height / 2 - (rect.top + rect.height / 2),
    scale,
    opacity: 0.35,
  };
}

let swalOrigin = null;

function playSwal(popup, opening) {
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const from = swalFrom(popup, swalOrigin);
  popup.style.transformOrigin = "center center";
  const frames = opening
    ? [
        { transform: `translate(${from.x}px, ${from.y}px) scale(${from.scale})`, opacity: from.opacity },
        { transform: "translate(0px, 0px) scale(1)", opacity: 1 },
      ]
    : [
        { transform: "translate(0px, 0px) scale(1)", opacity: 1 },
        { transform: `translate(${from.x}px, ${from.y}px) scale(${from.scale})`, opacity: from.opacity },
      ];
  popup.animate(frames, {
    duration: opening ? 460 : 380,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    fill: "forwards",
  });
}

const swalOriginMotion = {
  showClass: { popup: "sg-swal-origin-show", backdrop: "swal2-backdrop-show" },
  hideClass: { popup: "sg-swal-origin-hide", backdrop: "swal2-backdrop-hide" },
  didOpen: (popup) => {
    swalOrigin = window.__sgModalOrigin?.() || null;
    playSwal(popup, true);
  },
  willClose: (popup) => playSwal(popup, false),
};

/**
 * Show a success alert.
 * @param {string} message Short success message.
 * @param {string} [text] Optional extra detail.
 */
export function notifySuccess(title, text) {
  const body = el("div", "ok-body");

  const orb = el("span", "ok-orb");
  orb.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  const copy = el("div", "ok-copy");
  copy.append(el("strong", "ok-title", translateAlert(title || "Saved.")));
  if (text) copy.append(el("span", "ok-text", translateAlert(text)));

  body.append(orb, copy);

  let onPointerDown = null;

  return Swal.fire({
    toast: true,
    position: "bottom",
    html: body,
    timer: 2800,
    showConfirmButton: false,
    showCloseButton: false,
    customClass: { container: "ok-wrap", popup: "ok-pill" },
    showClass: { popup: "ok-in" },
    hideClass: { popup: "ok-out" },
    didOpen: (popup) => {
      popup.addEventListener("mouseenter", Swal.stopTimer);
      popup.addEventListener("mouseleave", Swal.resumeTimer);

      onPointerDown = (event) => {
        if (popup.contains(event.target)) return;
        document.removeEventListener("pointerdown", onPointerDown, true);
        onPointerDown = null;
        Swal.close();
      };
      document.addEventListener("pointerdown", onPointerDown, true);
    },
    willClose: () => {
      if (onPointerDown) {
        document.removeEventListener("pointerdown", onPointerDown, true);
        onPointerDown = null;
      }
    },
  });
}

/**
 * Show an error alert. Pass the server message when it is available.
 * @param {string} message Error message.
 * @param {string} [title] Dialog title.
 */
export function notifyError(message, title) {
  return Swal.fire({
    icon: "error",
    iconHtml: ERROR_ICON,
    title: translateAlert(title || "Something went wrong"),
    text: translateAlert(message || "The request failed. Please try again."),
    confirmButtonText: tr("OK"),
    confirmButtonColor: "#dc2626",
    ...swalOriginMotion,
    customClass: {
      popup: "sg-swal sg-swal-error",
      title: "sg-swal-title",
      htmlContainer: "sg-swal-text",
      confirmButton: "sg-swal-btn",
      actions: "sg-swal-actions",
    },
  });
}

/**
 * Show a warning alert.
 * @param {string} message Warning message.
 * @param {string} [title] Dialog title.
 */
export function notifyWarning(message, title) {
  return Swal.fire({
    icon: "warning",
    title: translateAlert(title || "Please check"),
    text: translateAlert(message || ""),
    confirmButtonText: tr("OK"),
    confirmButtonColor: "#d97706",
    ...swalOriginMotion,
    customClass: {
      popup: "sg-swal sg-swal-confirm",
      title: "sg-swal-title",
      htmlContainer: "sg-swal-text",
      confirmButton: "sg-swal-btn",
      actions: "sg-swal-actions",
    },
  });
}

/**
 * Ask the user to confirm an action.
 * @param {object} options
 * @param {string} options.title
 * @param {string} [options.text]
 * @param {string} [options.confirmButtonText]
 * @param {string} [options.cancelButtonText]
 * @param {"warning"|"question"|"info"|"error"} [options.icon]
 * @param {boolean} [options.danger] Use the red confirm button.
 * @returns {Promise<boolean>} True when the user confirms.
 */
export async function confirmAction({
  title,
  text,
  confirmButtonText = "Confirm",
  cancelButtonText = "Cancel",
  icon = "warning",
  danger = false,
} = {}) {
  const result = await Swal.fire({
    icon,
    title: translateAlert(title || "Are you sure?"),
    text: text ? translateAlert(text) : undefined,
    showCancelButton: true,
    confirmButtonText: translateAlert(confirmButtonText),
    cancelButtonText: translateAlert(cancelButtonText),
    confirmButtonColor: danger ? themeColor("--admin-danger", "#dc2626") : themeColor("--admin-dark", "#17171c"),
    cancelButtonColor: "#eef2f6",
    reverseButtons: true,
    focusCancel: true,
    ...swalOriginMotion,
    customClass: {
      popup: `sg-swal ${danger ? "sg-swal-danger" : "sg-swal-confirm"}`,
      title: "sg-swal-title",
      htmlContainer: "sg-swal-text",
      confirmButton: "sg-swal-btn",
      cancelButton: "sg-swal-btn sg-swal-btn-cancel",
      actions: "sg-swal-actions",
    },
  });
  return Boolean(result.isConfirmed);
}
