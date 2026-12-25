export const COOKIE_CONSENT_KEY = "sg_cookie_consent";
export const COOKIE_CONSENT_VERSION = "1";
export const COOKIE_CONSENT_MAX_AGE_DAYS = 180;
export const COOKIE_CONSENT_EVENT = "sg:cookie-consent-changed";

export const POPUP_DISMISS_KEY = "sg_welcome_popup_dismissed";
export const POPUP_VERSION = "1";
export const POPUP_DISMISS_DAYS = 30;
export const POPUP_DELAY_MS = 1800;

export interface CookieConsentCategories {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
}

export interface CookieConsentRecord {
  version: string;
  status: "accepted" | "rejected" | "custom";
  categories: CookieConsentCategories;
  timestamp: number;
}

interface PopupDismissRecord {
  version: string;
  timestamp: number;
}

function safeGet(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readCookieConsent(now: number = Date.now()): CookieConsentRecord | null {
  const raw = safeGet(COOKIE_CONSENT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CookieConsentRecord> | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.version !== COOKIE_CONSENT_VERSION) return null;
    if (typeof parsed.timestamp !== "number" || !Number.isFinite(parsed.timestamp)) return null;
    if (parsed.timestamp > now + 60_000) return null; // clock moved backwards
    const maxAgeMs = COOKIE_CONSENT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
    if (now - parsed.timestamp > maxAgeMs) return null;
    if (parsed.status !== "accepted" && parsed.status !== "rejected" && parsed.status !== "custom") {
      return null;
    }
    const cats = parsed.categories;
    if (!cats || typeof cats !== "object") return null;
    return {
      version: COOKIE_CONSENT_VERSION,
      status: parsed.status,
      categories: {
        necessary: true,
        analytics: Boolean(cats.analytics),
        marketing: Boolean(cats.marketing),
      },
      timestamp: parsed.timestamp,
    };
  } catch {
    return null;
  }
}

export function saveCookieConsent(
  status: CookieConsentRecord["status"],
  categories: { analytics: boolean; marketing: boolean }
): CookieConsentRecord {
  const record: CookieConsentRecord = {
    version: COOKIE_CONSENT_VERSION,
    status,
    categories: {
      necessary: true,
      analytics: Boolean(categories.analytics),
      marketing: Boolean(categories.marketing),
    },
    timestamp: Date.now(),
  };
  safeSet(COOKIE_CONSENT_KEY, JSON.stringify(record));
  try {
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: record }));
  } catch {
    // CustomEvent is not available in very old browsers; gating still works on next load.
  }
  return record;
}

export function hasNonEssentialConsent(record: CookieConsentRecord | null): boolean {
  if (!record) return false;
  return Boolean(record.categories.analytics || record.categories.marketing);
}

export function readPopupDismissed(now: number = Date.now()): boolean {
  const raw = safeGet(POPUP_DISMISS_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as Partial<PopupDismissRecord> | null;
    if (!parsed || parsed.version !== POPUP_VERSION) return false;
    if (typeof parsed.timestamp !== "number" || !Number.isFinite(parsed.timestamp)) return false;
    const maxAgeMs = POPUP_DISMISS_DAYS * 24 * 60 * 60 * 1000;
    if (now - parsed.timestamp > maxAgeMs) return false;
    if (parsed.timestamp > now + 60_000) return false;
    return true;
  } catch {
    return false;
  }
}

export function savePopupDismissed(): void {
  const record: PopupDismissRecord = { version: POPUP_VERSION, timestamp: Date.now() };
  safeSet(POPUP_DISMISS_KEY, JSON.stringify(record));
}

export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
