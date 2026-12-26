"use client";

import { useCallback, useLayoutEffect, useMemo, useState } from "react";

export type NavSide = "left" | "right" | "top" | "bottom";
export type NavSizeClass = "small" | "large";

export const NAV_SMALL_WIDTH = 1024;
export const NAV_FULL_WIDTH = 1280;

const SMALL_SIDES: NavSide[] = ["top", "bottom"];
const LARGE_SIDES: NavSide[] = ["left", "right", "top", "bottom"];

const STORAGE_KEY_SMALL = "admin-sidebar-side-small";
const STORAGE_KEY_LARGE = "admin-sidebar-side-large";

/**
 * Single source of truth for which rail positions are allowed on the current
 * viewport. USB/devices are never detected by name or user agent: only the
 * viewport size decides.
 *
 * - width < 1024 (phone, portrait tablet): top, bottom only
 * - 1024..1279 portrait: top, bottom only
 * - 1024..1279 landscape and width >= 1280: left, right, top, bottom
 */
export function navSizeClassFor(width: number, height: number): NavSizeClass {
  if (width >= NAV_FULL_WIDTH) return "large";
  if (width >= NAV_SMALL_WIDTH && width > height) return "large";
  return "small";
}

export function allowedNavSidesFor(sizeClass: NavSizeClass): NavSide[] {
  return sizeClass === "small" ? SMALL_SIDES : LARGE_SIDES;
}

function isNavSide(value: string | null): value is NavSide {
  return value === "left" || value === "right" || value === "top" || value === "bottom";
}

export function useNavPosition(isArabic: boolean) {
  const [sizeClass, setSizeClass] = useState<NavSizeClass>("large");
  const [smallPref, setSmallPref] = useState<NavSide | null>(null);
  const [largePref, setLargePref] = useState<NavSide | null>(null);

  useLayoutEffect(() => {
    const syncViewport = () => {
      setSizeClass(navSizeClassFor(window.innerWidth, window.innerHeight));
    };
    syncViewport();

    try {
      const storedSmall = window.localStorage.getItem(STORAGE_KEY_SMALL);
      const storedLarge = window.localStorage.getItem(STORAGE_KEY_LARGE);
      if (isNavSide(storedSmall)) setSmallPref(storedSmall);
      if (isNavSide(storedLarge)) setLargePref(storedLarge);
    } catch {
      // localStorage can be unavailable; defaults still apply.
    }

    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
    };
  }, []);

  const allowed = useMemo(() => allowedNavSidesFor(sizeClass), [sizeClass]);
  const defaultSide: NavSide = sizeClass === "small" ? "bottom" : isArabic ? "right" : "left";
  const storedPref = sizeClass === "small" ? smallPref : largePref;
  const side: NavSide = storedPref && allowed.includes(storedPref) ? storedPref : defaultSide;

  const setSide = useCallback((next: NavSide) => {
    const cls = navSizeClassFor(window.innerWidth, window.innerHeight);
    const allowedNow = allowedNavSidesFor(cls);
    if (!allowedNow.includes(next)) return;
    const key = cls === "small" ? STORAGE_KEY_SMALL : STORAGE_KEY_LARGE;
    try {
      window.localStorage.setItem(key, next);
    } catch {
      // ignore storage failures
    }
    if (cls === "small") setSmallPref(next);
    else setLargePref(next);
  }, []);

  return { side, allowed, sizeClass, setSide };
}
