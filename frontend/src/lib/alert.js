"use client";

import Swal from "sweetalert2";

function themeColor(name, fallback) {
  if (typeof document === "undefined") return fallback;
  const root = document.querySelector(".admin-portal") || document.documentElement;
  const value = getComputedStyle(root).getPropertyValue(name).trim();
  return value || fallback;
}

/**
 * Show a success alert/toast.
 * @param {string} message Short success message.
 * @param {string} [text] Optional extra detail.
 */
export function notifySuccess(message, text) {
  return Swal.fire({
    icon: "success",
    title: message || "Saved.",
    text: text || undefined,
    timer: 2200,
    timerProgressBar: true,
    showConfirmButton: false,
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
    title: title || "Something went wrong",
    text: message || "The request failed. Please try again.",
    confirmButtonText: "OK",
    confirmButtonColor: themeColor("--admin-dark", "#17171c"),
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
    title: title || "Are you sure?",
    text: text || undefined,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    confirmButtonColor: danger ? themeColor("--admin-danger", "#dc2626") : themeColor("--admin-dark", "#17171c"),
    cancelButtonColor: danger ? "#475569" : "#e11d48",
    reverseButtons: true,
    focusCancel: true,
  });
  return Boolean(result.isConfirmed);
}
