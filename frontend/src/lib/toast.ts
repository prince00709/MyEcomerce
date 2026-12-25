"use client";

import { toast, type ToastOptions } from "react-toastify";

const defaultOptions: ToastOptions = {
  autoClose: 3500,
  hideProgressBar: false,
  closeOnClick: true,
  pauseOnHover: true,
  draggable: true,
};

export const notify = {
  success(message: string, id?: string) {
    toast.success(message, { ...defaultOptions, toastId: id || `ok-${message}` });
  },
  error(message: string, id?: string) {
    toast.error(message, { ...defaultOptions, autoClose: 5000, toastId: id || `err-${message}` });
  },
  warning(message: string, id?: string) {
    toast.warning(message, { ...defaultOptions, toastId: id || `warn-${message}` });
  },
  info(message: string, id?: string) {
    toast.info(message, { ...defaultOptions, toastId: id || `info-${message}` });
  },
  loading(message: string) {
    return toast.loading(message);
  },
  dismiss(id?: string | number) {
    toast.dismiss(id);
  },
  validationErrors(errors?: Record<string, string[]>, fallback = "Please check the highlighted fields.") {
    if (!errors) {
      this.error(fallback);
      return;
    }
    const firstKey = Object.keys(errors)[0];
    const firstMsg = firstKey && errors[firstKey]?.[0] ? errors[firstKey][0] : fallback;
    this.error(firstMsg, `val-${firstKey || "form"}`);
  },
};
