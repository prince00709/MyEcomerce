"use client";

import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { notify } from "./toast";
import { normalizeLocale, tr } from "./i18n";
import { invalidateUploadsIfNeeded } from "./upload-cache";
import type { ApiResponse } from "@/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";

function resolveCsrfCookieUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SANCTUM_CSRF_URL;
  if (explicit) return explicit;
  if (/^https?:\/\//i.test(API_BASE)) {
    return `${API_BASE.replace(/\/api\/v\d+\/?$/i, "").replace(/\/+$/, "")}/sanctum/csrf-cookie`;
  }
  return "/sanctum/csrf-cookie";
}

const CSRF_COOKIE_URL = resolveCsrfCookieUrl();

let csrfPromise: Promise<void> | null = null;
let isRedirecting401 = false;

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _csrfRetried?: boolean;
  silentError?: boolean;
}

export const apiClient = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
  timeout: 25000,
  headers: {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  },
});

function readXsrfTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  const parts = document.cookie.split(";").map((c) => c.trim());
  let token: string | null = null;
  for (const part of parts) {
    if (part.startsWith("XSRF-TOKEN=")) {
      const raw = part.slice("XSRF-TOKEN=".length);
      if (raw) {
        try {
          token = decodeURIComponent(raw);
        } catch {
          token = raw;
        }
      }
    }
  }
  return token;
}

export async function ensureCsrfCookie(force = false): Promise<void> {
  if (typeof window === "undefined") return;
  if (!force && readXsrfTokenFromCookie()) return;
  if (force || !csrfPromise) {
    csrfPromise = axios
      .get(CSRF_COOKIE_URL, {
        withCredentials: true,
        headers: {
          Accept: "application/json",
          "X-Requested-With": "XMLHttpRequest",
          "Cache-Control": "no-cache",
        },
      })
      .then(() => undefined)
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const method = (config.method || "get").toLowerCase();
  if (["post", "put", "patch", "delete"].includes(method)) {
    await ensureCsrfCookie();
    const xsrf = readXsrfTokenFromCookie();
    if (xsrf) {
      config.headers.set("X-XSRF-TOKEN", xsrf);
    }
  }

  if (typeof window !== "undefined") {
    let lang: string | null = null;
    try {
      lang = window.localStorage.getItem("sg_locale");
    } catch {
      lang = null;
    }
    if (!lang) {
      const cookie = document.cookie.split("; ").find((part) => part.startsWith("sg_locale="));
      lang = cookie ? cookie.slice("sg_locale=".length) : null;
    }
    const currency = window.localStorage.getItem("sg_currency");
    const explicit = config.headers.get("X-App-Language");
    if (explicit) {
      config.headers.set("X-App-Language", normalizeLocale(String(explicit)));
    } else if (lang) {
      config.headers.set("X-App-Language", normalizeLocale(lang));
    }
    if (currency) {
      config.headers.set("X-App-Currency", currency);
    }
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    invalidateUploadsIfNeeded(response.config);
    return response;
  },
  async (error: AxiosError<ApiResponse>) => {
    const status = error.response?.status;
    const payload = error.response?.data;
    const originalConfig = error.config as RetryableRequestConfig | undefined;
    const silent = Boolean(originalConfig?.silentError);

    if (!error.response) {
      if (!silent) {
        notify.error(tr("Network error. Please verify your connection and try again."), "network-err");
      }
      return Promise.reject(error);
    }

    if (status === 419 && originalConfig && !originalConfig._csrfRetried) {
      originalConfig._csrfRetried = true;
      try {
        await ensureCsrfCookie(true);
        const freshToken = readXsrfTokenFromCookie();
        if (originalConfig.headers) {
          originalConfig.headers.delete("X-XSRF-TOKEN");
          originalConfig.headers.delete("x-xsrf-token");
          if (freshToken) {
            originalConfig.headers.set("X-XSRF-TOKEN", freshToken);
          }
        }
        return apiClient(originalConfig);
      } catch {
        // Fall through to reject with original 419 error
      }
    }

    if (status === 401) {
      const path = typeof window !== "undefined" ? window.location.pathname : "";
      const isProtectedRoute =
        path.startsWith("/customer") || path.startsWith("/seller") || path.startsWith("/admin");

      if (isProtectedRoute && !isRedirecting401 && typeof window !== "undefined") {
        isRedirecting401 = true;
        notify.warning(tr("Your session has expired. Please sign in again."), "session-expired");
        const portal = path.startsWith("/admin")
          ? "admin"
          : path.startsWith("/seller")
            ? "seller"
            : "customer";
        window.location.href = `/login?portal=${portal}&next=${encodeURIComponent(path)}`;
        setTimeout(() => {
          isRedirecting401 = false;
        }, 3000);
      }
    } else if (status === 403 && !silent) {
      notify.error(payload?.message || tr("You do not have permission for this action."), "err-403");
    } else if (status === 422 && !silent) {
      notify.validationErrors(payload?.errors, payload?.message || "Validation error.");
    } else if (status === 429 && !silent) {
      notify.warning(tr("Too many requests. Please wait a moment and try again."), "err-429");
    } else if (status && status >= 500 && !silent) {
      notify.error(payload?.message || tr("Server error occurred. Please try again shortly."), "err-500");
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error: unknown, fallback = "Something went wrong."): string {
  if (axios.isAxiosError<ApiResponse>(error)) {
    const errors = error.response?.data?.errors;
    if (errors) {
      const firstKey = Object.keys(errors)[0];
      if (firstKey && errors[firstKey]?.[0]) return tr(errors[firstKey][0]);
    }
    return tr(error.response?.data?.message || error.message || fallback);
  }
  if (error instanceof Error) return tr(error.message);
  return tr(fallback);
}
