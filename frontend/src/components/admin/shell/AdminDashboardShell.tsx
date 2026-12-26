"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BarChart3,
  Bookmark,
  Bot,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  ExternalLink,
  FileText,
  Globe,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  Palette,
  ScrollText,
  Search,
  Server,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Users,
  X,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import AdminCardStretchEffect from "./AdminCardStretchEffect";
import AdminSelectEnhancer from "./AdminSelectEnhancer";
import {
  pillIsCurrent,
  resolveNavContext,
  type AdminNavModule,
  type AdminNavPill,
} from "@/config/admin-nav-registry";
import {
  ACCENT_NAMES,
  ACCENT_PRESETS,
  SIDEBAR_NAMES,
  SIDEBAR_PRESETS,
  applyAccentVars,
  applyGlassAlphaVar,
  applySidebarVars,
  applySurfaceVars,
  contrastInk,
  type AdminMode,
  type AdminStyle,
} from "@/config/admin-theme";
import { LiquidSidebar } from "@/components/admin/shell/LiquidSidebar";
import { AdminCursor } from "@/components/admin/shell/AdminCursor";
import { AdminMoreSheet } from "@/components/admin/shell/AdminMoreSheet";
import { AdminModuleTabs } from "@/components/admin/shell/AdminModuleTabs";

const FLYOUT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "ai-dashboard": LayoutDashboard,
  "ai-conv": MessageSquare,
  "ai-reports": FileText,
  "ai-rep-hist": History,
  "ai-rep-tpl": Bookmark,
  "ai-providers": Server,
  "ai-models": Box,
  "ai-features": SlidersHorizontal,
  "ai-prompts": Sparkles,
  "ai-usage": BarChart3,
  "ai-logs": ScrollText,
  "ai-costs": Coins,
  "ai-safety": ShieldCheck,
};

function flyoutGroupLabel(group: number | undefined, isArabic: boolean) {
  switch (group) {
    case 2:
      return isArabic ? "التقارير" : "Reports";
    case 3:
      return isArabic ? "الإعدادات" : "Configuration";
    case 4:
      return isArabic ? "المراقبة" : "Monitoring";
    case 5:
      return isArabic ? "الحوكمة" : "Governance";
    default:
      return isArabic ? "نظرة عامة" : "Overview";
  }
}

function AdminRailItem({
  mod,
  index,
  expanded,
  active,
  hovered,
  reduceMotion,
  setItemRef,
  onEnter,
  onLeave,
  onFocus,
  onNavigate,
}: {
  mod: AdminNavModule;
  index: number;
  expanded: boolean;
  active: boolean;
  hovered: boolean;
  reduceMotion: boolean | null;
  setItemRef: (id: string, node: HTMLElement | null) => void;
  onEnter: (mod: AdminNavModule, target: HTMLElement) => void;
  onLeave: () => void;
  onFocus: (mod: AdminNavModule, target: HTMLElement) => void;
  onNavigate: () => void;
}) {
  const className = `admin-nav-item admin-menu-hit relative flex w-full cursor-pointer items-center gap-2 rounded-full py-0.5 text-start ${
    expanded ? "justify-start px-1.5" : "justify-center px-0"
  } ${
    active
      ? expanded
        ? "is-active bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
        : "is-active text-[var(--admin-accent-ink)]"
      : "text-white/80"
  } ${hovered ? "is-hover" : ""}`;

  const badgeCount = (() => {
    const direct = Number(mod.badge || 0);
    if (direct > 0) return direct;
    let sum = 0;
    for (const main of mod.mains) {
      if (Number(main.badge || 0) > 0) sum += Number(main.badge);
      for (const ch of main.children) {
        if (Number(ch.badge || 0) > 0) sum += Number(ch.badge);
      }
    }
    return sum;
  })();

  const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{
        duration: 0.22,
        delay: reduceMotion ? 0 : Math.min(index, 10) * 0.02,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <Link
        href={mod.href}
        className={className}
        onClick={onNavigate}
        ref={(node) => setItemRef(mod.id, node)}
        onMouseEnter={(e) => onEnter(mod, e.currentTarget)}
        onMouseLeave={onLeave}
        onFocus={(e) => onFocus(mod, e.currentTarget)}
      >
        <span
          data-nav-icon
          className={`admin-nav-glyph relative z-10 flex shrink-0 items-center justify-center ${
            expanded ? "h-9 w-9" : "h-11 w-11 [&_svg]:h-[19px] [&_svg]:w-[19px]"
          } ${
            active ? "text-[var(--admin-accent-ink)]" : "text-white/80"
          }`}
        >
          {mod.icon}
          {!expanded && badgeCount > 0 && (
            <span className="pointer-events-none absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--admin-warn)] px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-[var(--admin-dark)] tabular-nums">
              {badgeLabel}
            </span>
          )}
        </span>
        {expanded && (
          <span className="admin-rail-label relative z-10 truncate text-xs font-semibold">
            {mod.label}
          </span>
        )}
        {expanded && badgeCount > 0 && (
          <span className="relative z-10 ms-auto rounded-full bg-[var(--admin-warn)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
            {badgeLabel}
          </span>
        )}
      </Link>
    </motion.div>
  );
}

function greetingForHour(hour: number, isArabic: boolean) {
  if (hour >= 5 && hour < 12) return isArabic ? "صباح الخير" : "Good morning";
  if (hour >= 12 && hour < 17) return isArabic ? "مساء الخير" : "Good afternoon";
  if (hour >= 17 && hour < 21) return isArabic ? "مساء الخير" : "Good evening";
  return isArabic ? "مساء الخير" : "Good night";
}

function getDhakaHour(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "numeric",
    hour12: false,
  }).formatToParts(date);
  const raw = Number(parts.find((p) => p.type === "hour")?.value ?? date.getHours());
  return raw === 24 ? 0 : raw;
}

function overlayHost() {
  return document.querySelector(".admin-portal") || document.body;
}

export function AdminDashboardShell({
  registry,
  quickAction,
  children,
}: {
  registry: AdminNavModule[];
  quickAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const search = searchParams.toString();
  const reduceMotion = useReducedMotion();
  const { user, bootstrap, isLoading: isBootstrapping, isArabic, switchLocale, logout } = useApp();

  const [pinned, setPinned] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [flyout, setFlyout] = useState<{ mod: AdminNavModule; top: number; left: number } | null>(null);
  const [tooltip, setTooltip] = useState<{ label: string; top: number; left: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const navSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => navSearchInputRef.current?.focus(), 140);
    return () => window.clearTimeout(id);
  }, [searchOpen]);
  const [themeOpen, setThemeOpen] = useState(false);
  const [glassAlpha, setGlassAlpha] = useState(0.62);
  const [accent, setAccent] = useState("#D9F24B");
  const [sidebarColor, setSidebarColor] = useState("#17171C");
  const [mode, setMode] = useState<AdminMode>("light");
  const [style, setStyle] = useState<AdminStyle>("light");
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [clock, setClock] = useState<{
    label: string;
    time: string;
    greetingPrefix: string;
    adminName: string;
    hour: number;
  } | null>(null);

  const themeRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [indicator, setIndicator] = useState({ top: 8, left: 18, size: 32, visible: true });

  const sidebarModules = useMemo(() => registry.filter((m) => m.inSidebar), [registry]);
    const activeContext = useMemo(
    () => resolveNavContext(pathname, search, registry),
    [pathname, search, registry]
  );
  const isAiActive = activeContext.module.id === "ai";

  const wantsWide = pinned || searchOpen || Boolean(navSearch.trim());
  const [showLabels, setShowLabels] = useState(false);
  const expanded = showLabels;

  useEffect(() => {
    const clearOverlays = () => {
      if (window.innerWidth < 1024) {
        setTooltip(null);
        setFlyout(null);
      }
    };
    clearOverlays();
    window.addEventListener("resize", clearOverlays);
    return () => window.removeEventListener("resize", clearOverlays);
  }, []);

  // Hydrate persisted theme state and keep CSS vars synced
  useEffect(() => {
    const storedPin = window.localStorage.getItem("admin-sidebar-pinned");
    if (storedPin === "1") {
      setPinned(true);
      setShowLabels(true);
    }

    const storedStyleRaw = window.localStorage.getItem("admin-style");
    const storedModeRaw = window.localStorage.getItem("admin-mode");
    const storedSurfRaw = window.localStorage.getItem("admin-surface");
    const resolvedStyle: AdminStyle =
      storedStyleRaw === "solid" ||
      storedStyleRaw === "glass" ||
      storedStyleRaw === "night" ||
      storedStyleRaw === "light"
        ? storedStyleRaw
        : storedModeRaw === "night"
          ? "night"
          : storedSurfRaw === "glass"
            ? "glass"
            : "light";
    const resolvedMode: AdminMode = resolvedStyle === "night" ? "night" : "light";
    const resolvedSurf = resolvedStyle === "glass" ? "glass" : "solid";

    const storedAccent = window.localStorage.getItem("admin-accent");
    const nextAccent = storedAccent && /^#[0-9A-Fa-f]{6}$/.test(storedAccent) ? storedAccent.toUpperCase() : "#D9F24B";
    const storedSide = window.localStorage.getItem("admin-sidebar-color");
    const nextSide = storedSide && /^#[0-9A-Fa-f]{6}$/.test(storedSide) ? storedSide.toUpperCase() : "#17171C";
    const storedGlassRaw = window.localStorage.getItem("admin-glass-alpha");
    const parsedGlass = storedGlassRaw ? Number(storedGlassRaw) : NaN;
    const nextGlass = Number.isFinite(parsedGlass) ? Math.min(0.92, Math.max(0.28, parsedGlass)) : 0.62;

    setStyle(resolvedStyle);
    setMode(resolvedMode);
    setAccent(nextAccent);
    setSidebarColor(nextSide);
    setGlassAlpha(nextGlass);

    applySurfaceVars(resolvedSurf, resolvedMode, resolvedStyle);
    applyAccentVars(nextAccent, resolvedMode);
    applySidebarVars(nextSide);
    applyGlassAlphaVar(nextGlass);

    const previousGutter = document.documentElement.style.scrollbarGutter;
    document.documentElement.style.scrollbarGutter = "stable";
    return () => {
      document.documentElement.style.scrollbarGutter = previousGutter;
    };
  }, []);

  useEffect(() => {
    if (!themeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && themeRef.current && !themeRef.current.contains(target)) setThemeOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [themeOpen]);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hour = getDhakaHour(now);
      setClock({
        label: now.toLocaleDateString(isArabic ? "ar-SA" : "en-GB", {
          timeZone: "Asia/Dhaka",
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        time: now.toLocaleTimeString(isArabic ? "ar-SA" : "en-US", {
          timeZone: "Asia/Dhaka",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        greetingPrefix: greetingForHour(hour, isArabic),
        adminName: user?.name || "Admin",
        hour,
      });
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, [isArabic, user?.name]);

  useEffect(() => {
    if (isBootstrapping) return;
    if (!user) {
      router.replace(`/login?portal=admin&redirect=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!["admin", "staff"].includes(user.user_type)) {
      if (user.user_type === "seller") router.replace("/seller/dashboard");
      else router.replace("/customer/dashboard");
    }
  }, [user, isBootstrapping, router, pathname]);

  // Quick search across full registry (modules, mains, pills)
  const searchResults = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ href: string; label: string; group: string; badge?: number }> = [];
    for (const mod of registry) {
      if (mod.label.toLowerCase().includes(q)) {
        hits.push({ href: mod.href, label: mod.label, group: isArabic ? "وحدة" : "Module", badge: mod.badge });
      }
      for (const main of mod.mains) {
        for (const p of main.children) {
          if (p.label.toLowerCase().includes(q) || p.href.toLowerCase().includes(q)) {
            hits.push({
              href: p.href,
              label: p.label,
              group: mod.mains.length > 1 ? `${mod.label} · ${main.label}` : mod.label,
              badge: p.badge,
            });
          }
        }
      }
    }
    return hits.slice(0, 14);
  }, [registry, navSearch, isArabic]);

  const activeRailId = activeContext.module.id;

  useLayoutEffect(() => {
    const measure = () => {
      const node = activeRailId ? itemRefs.current[activeRailId] : null;
      const rail = railRef.current;
      if (!node || !rail) {
        setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const icon = (node.querySelector("[data-nav-icon]") as HTMLElement | null) || node;
      const railRect = rail.getBoundingClientRect();
      const iconRect = icon.getBoundingClientRect();
      const next = {
        top: iconRect.top - railRect.top + rail.scrollTop,
        left: iconRect.left - railRect.left + rail.scrollLeft,
        size: iconRect.width,
        visible: true,
      };
      setIndicator((prev) =>
        prev.top === next.top &&
        prev.left === next.left &&
        prev.size === next.size &&
        prev.visible === next.visible
          ? prev
          : next
      );
    };
    measure();
    const rail = railRef.current;
    const node = activeRailId ? itemRefs.current[activeRailId] : null;
    rail?.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    if (rail) observer.observe(rail);
    if (node) observer.observe(node);
    let frame = 0;
    const started = performance.now();
    const follow = (now: number) => {
      measure();
      if (now - started < 680) frame = window.requestAnimationFrame(follow);
    };
    frame = window.requestAnimationFrame(follow);
    return () => {
      rail?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [activeRailId, expanded, sidebarModules, pinned, isArabic]);

  useLayoutEffect(() => {
    if (!flyout || !flyoutRef.current) return;
    const rect = flyoutRef.current.getBoundingClientRect();
    let top = flyout.top;
    let left = flyout.left;
    if (rect.bottom > window.innerHeight - 12) top = Math.max(12, window.innerHeight - rect.height - 12);
    if (rect.right > window.innerWidth - 12) left = Math.max(12, window.innerWidth - rect.width - 12);
    if (rect.left < 12) left = 12;
    if (top !== flyout.top || left !== flyout.left) setFlyout({ ...flyout, top, left });
  }, [flyout]);

  // Card entrance timing is handled purely via CSS to avoid mutating
  // SSR-streamed Suspense nodes during React hydration.

  const setSidebarPinned = (next: boolean) => {
    setPinned(next);
    window.localStorage.setItem("admin-sidebar-pinned", next ? "1" : "0");
    if (!next) {
      setSearchOpen(false);
      setNavSearch("");
    }
  };

  const toggleRail = () => {
    if (wantsWide) setSidebarPinned(false);
    else setSidebarPinned(true);
  };

  useEffect(() => {
    if (wantsWide) {
      const timer = window.setTimeout(() => setShowLabels(true), reduceMotion ? 0 : 120);
      return () => window.clearTimeout(timer);
    }
    setShowLabels(false);
  }, [wantsWide, reduceMotion]);

  const chooseAccent = (hex: string) => {
    const next = hex.toUpperCase();
    setAccent(next);
    applyAccentVars(next, mode);
    window.localStorage.setItem("admin-accent", next);
  };

  const chooseSidebarColor = (hex: string) => {
    const next = hex.toUpperCase();
    setSidebarColor(next);
    applySidebarVars(next);
    window.localStorage.setItem("admin-sidebar-color", next);
  };

  const chooseStyle = (next: AdminStyle) => {
    const nextSurface = next === "glass" ? "glass" : "solid";
    const nextMode: AdminMode = next === "night" ? "night" : "light";
    setStyle(next);
    setMode(nextMode);
    applySurfaceVars(nextSurface, nextMode, next);
    applyAccentVars(accent, nextMode);
    window.localStorage.setItem("admin-style", next);
    window.localStorage.setItem("admin-surface", nextSurface);
    window.localStorage.setItem("admin-mode", nextMode);
  };

  const chooseMode = (next: AdminMode) => {
    if (next === "night") chooseStyle("night");
    else chooseStyle(style === "night" ? "light" : style);
  };

  if (isBootstrapping || !user || !["admin", "staff"].includes(user.user_type)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--admin-bg)]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--admin-dark)] border-t-transparent" />
      </div>
    );
  }

  const railWidth = wantsWide ? 240 : 76;
  const menuSearchPlaceholder = isArabic ? "بحث في القائمة..." : "Search admin pages...";

  const openFlyout = (mod: AdminNavModule, target: HTMLElement) => {
    const hasPages = mod.mains.some((m) => m.children.length > 0);
    if (!hasPages) {
      setFlyout(null);
      return;
    }
    const rect = target.getBoundingClientRect();
    const toggle = document.querySelector(".admin-rail-toggle")?.getBoundingClientRect();
    const rtl = document.documentElement.dir === "rtl";
    const width = mod.id === "ai" ? 344 : 280;
    const anchor = rtl
      ? Math.min(rect.left, toggle?.left ?? rect.left)
      : Math.max(rect.right, toggle?.right ?? rect.right);
    const left = rtl ? anchor - width : anchor + 14;
    setTooltip(null);
    setFlyout({
      mod,
      top: Math.min(Math.max(12, rect.top), window.innerHeight - 300),
      left: Math.min(Math.max(12, left), window.innerWidth - width - 12),
    });
  };

  const railUsesDarkInk = contrastInk(sidebarColor) === "#17171C";
  const systemLogoSrc = railUsesDarkInk
    ? bootstrap?.site?.logo || "/images/ecomercenext-logo.png"
    : bootstrap?.site?.logo_white || "/images/ecomercenext-logo-white.png";
  const faviconSrc = bootstrap?.site?.favicon || bootstrap?.site?.logo || "/images/ecomercenext-logo.png";

  const RailBody = (
    <>
      <div className={`flex items-center justify-center pt-3 pb-1 ${expanded ? "px-3" : "px-2"}`}>
        <Link
          href="/admin/dashboard"
          className="admin-rail-brand cursor-pointer"
          aria-label={bootstrap?.site?.name || "ecomerceNext"}
          title={bootstrap?.site?.name || "ecomerceNext"}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={expanded ? systemLogoSrc : faviconSrc}
            alt={bootstrap?.site?.name || "ecomerceNext"}
            className={expanded ? "admin-rail-brand-logo" : "admin-rail-brand-favicon"}
          />
        </Link>
      </div>

      <div className="px-3 pb-1">
        <AnimatePresence mode="wait" initial={false}>
          {expanded ? (
            <motion.div
              key="rail-search-expanded"
              initial={reduceMotion ? false : { opacity: 0, scaleX: 0.72, y: -4 }}
              animate={{ opacity: 1, scaleX: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, scaleX: 0.78, y: -4 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              style={{ transformOrigin: isArabic ? "right center" : "left center" }}
              className="relative"
            >
              <motion.span
                animate={
                  reduceMotion
                    ? undefined
                    : navSearch
                    ? { scale: [1, 1.18, 1], rotate: [0, -12, 0] }
                    : { scale: 1, rotate: 0 }
                }
                transition={{ duration: 0.28 }}
                className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-white/50"
              >
                <Search className="h-3.5 w-3.5" />
              </motion.span>
              <input
                ref={navSearchInputRef}
                value={navSearch}
                onChange={(event) => setNavSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setNavSearch("");
                    setSearchOpen(false);
                  }
                }}
                placeholder={menuSearchPlaceholder}
                className="h-9 w-full rounded-full border border-white/15 bg-white/10 ps-8 pe-8 text-xs text-white placeholder:text-white/45 transition-all duration-200 focus:border-[var(--admin-accent)] focus:bg-white/15 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--admin-accent)_28%,transparent)] focus:outline-none"
              />
              <AnimatePresence>
                {(navSearch || searchOpen) && (
                  <motion.button
                    type="button"
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduceMotion ? undefined : { opacity: 0, scale: 0.6 }}
                    transition={{ duration: 0.16 }}
                    onClick={() => {
                      setNavSearch("");
                      setSearchOpen(false);
                    }}
                    className="absolute end-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
                    aria-label={isArabic ? "إغلاق البحث" : "Close search"}
                  >
                    <X className="h-3 w-3" />
                  </motion.button>
                )}
              </AnimatePresence>
            </motion.div>
          ) : (
            <motion.button
              key="rail-search-collapsed"
              type="button"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.75 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, scale: 0.75 }}
              whileHover={reduceMotion ? undefined : { scale: 1.14 }}
              whileTap={reduceMotion ? undefined : { scale: 0.9 }}
              transition={{ type: "spring", stiffness: 450, damping: 24 }}
              className="mx-auto mb-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-[var(--admin-accent)] hover:text-[var(--admin-accent-ink)] hover:shadow-[0_0_18px_color-mix(in_srgb,var(--admin-accent)_45%,transparent)]"
              onClick={() => setSearchOpen(true)}
              title={menuSearchPlaceholder}
              aria-label={menuSearchPlaceholder}
            >
              <Search className="h-4 w-4" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div ref={railRef} className="admin-nav-scroll relative flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-3">
        {!expanded && indicator.visible && (
          <div
            className="admin-rail-goo pointer-events-none absolute start-0 top-0 h-full w-full"
            style={{ filter: "url(#admin-goo)" }}
          >
            <motion.div
              className="absolute rounded-full bg-[var(--admin-accent)]"
              animate={{
                top: indicator.top,
                left: indicator.left,
                width: indicator.size,
                height: indicator.size,
              }}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 28 }}
            />
          </div>
        )}
        <svg className="pointer-events-none absolute h-0 w-0" aria-hidden>
          <filter id="admin-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
            <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" />
          </filter>
        </svg>

        {expanded && searchResults.length > 0 ? (
          <div className="relative z-10 space-y-1">
            {searchResults.map((hit, idx) => (
              <motion.div
                key={hit.href + hit.label}
                initial={reduceMotion ? false : { opacity: 0, x: isArabic ? 10 : -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.18,
                  delay: reduceMotion ? 0 : Math.min(idx, 8) * 0.025,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={reduceMotion ? undefined : { x: isArabic ? -3 : 3 }}
              >
                <Link
                  href={hit.href}
                  onClick={() => {
                    setNavSearch("");
                    setSearchOpen(false);
                  }}
                  className="admin-menu-hit block rounded-xl px-2.5 py-2 text-xs text-white/85"
                >
                  <div className="truncate font-semibold">{hit.label}</div>
                  <div className="truncate text-[10px] opacity-60">{hit.group}</div>
                </Link>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="relative z-10 my-auto flex flex-col gap-[clamp(6px,1.5vh,18px)]">
            {sidebarModules.map((mod, index) => (
              <AdminRailItem
                key={mod.id}
                mod={mod}
                index={index}
                expanded={expanded}
                active={mod.id === activeRailId}
                hovered={hoverKey === mod.id}
                reduceMotion={reduceMotion}
                setItemRef={(id, node) => {
                  itemRefs.current[id] = node;
                }}
                onEnter={(m, target) => {
                  setHoverKey(m.id);
                  const rect = target.getBoundingClientRect();
                  const hasPages = m.mains.some((mm) => mm.children.length > 0);
                  if (hasPages) {
                    openFlyout(m, target);
                    return;
                  }
                  setFlyout(null);
                  if (!expanded) {
                    const toggle = document.querySelector(".admin-rail-toggle")?.getBoundingClientRect();
                    const rtl = document.documentElement.dir === "rtl";
                    const left = rtl
                      ? Math.max(12, Math.min(rect.left, toggle?.left ?? rect.left) - 148)
                      : Math.max(rect.right, toggle?.right ?? rect.right) + 12;
                    setTooltip({ label: m.label, top: rect.top + rect.height / 2, left });
                  }
                }}
                onLeave={() => {
                  setHoverKey(null);
                  setTooltip(null);
                }}
                onFocus={(m, target) => {
                  if (m.mains.some((mm) => mm.children.length > 0)) openFlyout(m, target);
                }}
                onNavigate={() => {
                  setMobileOpen(false);
                  setFlyout(null);
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer: User + Storefront + Sign Out (duplicate Settings link removed per spec) */}
      <div className={`pb-3 pt-1 ${expanded ? "px-2" : "flex flex-col items-center px-0"}`}>
        <div className={`mb-2 flex items-center justify-center gap-2 ${expanded ? "px-1" : ""}`}>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--admin-accent)] text-[11px] font-black text-[var(--admin-accent-ink)]">
            {(user.name || "A").slice(0, 2).toUpperCase()}
          </div>
          {expanded && (
            <div className="min-w-0 text-xs leading-tight text-white">
              <div className="truncate font-semibold">{user.name}</div>
              <div className="capitalize text-white/50">{user.user_type}</div>
            </div>
          )}
        </div>
        <div className={expanded ? "flex items-center justify-between gap-1" : "flex flex-col items-center gap-0.5"}>
          <Link
            href="/"
            className={`admin-nav-item admin-menu-hit flex cursor-pointer items-center justify-center rounded-full text-white/80 ${
              expanded ? "h-9 flex-1" : "h-8 w-8"
            } ${hoverKey === "storefront" ? "is-hover" : ""}`}
            onMouseEnter={() => setHoverKey("storefront")}
            onMouseLeave={() => setHoverKey(null)}
            title={isArabic ? "العودة للمتجر" : "View Storefront"}
          >
            <ExternalLink className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/");
            }}
            className={`admin-nav-item admin-menu-hit flex cursor-pointer items-center justify-center rounded-full text-white/80 ${
              expanded ? "h-9 flex-1" : "h-8 w-8"
            } ${hoverKey === "signout" ? "is-hover" : ""}`}
            onMouseEnter={() => setHoverKey("signout")}
            onMouseLeave={() => setHoverKey(null)}
            title={isArabic ? "تسجيل الخروج" : "Sign Out"}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );

  // Mobile bottom bar order per approved plan: Dashboard -> Orders -> Products -> Customers -> More
  const bottomItems = [
    { id: "dashboard", href: "/admin/dashboard", label: isArabic ? "الرئيسية" : "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "orders", href: "/admin/orders", label: isArabic ? "الطلبات" : "Orders", icon: <Package className="h-4 w-4" /> },
    { id: "products", href: "/admin/products", label: isArabic ? "المنتجات" : "Products", icon: <ShoppingBag className="h-4 w-4" /> },
    { id: "customers", href: "/admin/customers", label: isArabic ? "العملاء" : "Customers", icon: <Users className="h-4 w-4" /> },
  ];
  const moreActive = mobileOpen || !bottomItems.some((item) => item.id === activeContext.module.id);

  return (
    <div className="flex min-h-screen bg-[var(--admin-bg)]">
      <AdminCursor />

      <aside
        className="admin-rail-stretch sticky top-0 hidden h-screen shrink-0 p-3 lg:block"
        style={{ width: railWidth + 24 }}
      >
        <div className="admin-rail-shell relative h-full">
          <LiquidSidebar width={railWidth} expanded={expanded}>
            {RailBody}
          </LiquidSidebar>
          <button
            type="button"
            className="admin-rail-toggle absolute top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[0_10px_24px_rgba(23,23,28,0.16)]"
            style={{ insetInlineEnd: -16 }}
            onClick={toggleRail}
            title={wantsWide ? (isArabic ? "طي القائمة" : "Collapse labels") : isArabic ? "توسيع القائمة" : "Expand labels"}
            aria-label={wantsWide ? (isArabic ? "طي القائمة" : "Collapse labels") : isArabic ? "توسيع القائمة" : "Expand labels"}
            aria-expanded={wantsWide}
          >
            {wantsWide ? (
              isArabic ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />
            ) : isArabic ? (
              <ChevronLeft className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Desktop flyout grouped by legacy mains */}
      {typeof document !== "undefined" &&
        flyout &&
        createPortal(
          <div
            ref={flyoutRef}
            className="admin-flyout admin-flyout-shell fixed z-[80] rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)]"
            style={{ top: flyout.top, left: flyout.left, width: flyout.mod.id === "ai" ? 344 : 280 }}
            onMouseLeave={() => setFlyout(null)}
          >
            <div className="admin-flyout-head flex items-center gap-3 px-4 py-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]">
                {flyout.mod.icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold leading-tight text-[var(--admin-ink)]">
                  {flyout.mod.label}
                </div>
                <div className="mt-0.5 text-[10.5px] font-medium text-[var(--admin-muted)]">
                  {isArabic
                    ? `${flyout.mod.mains.reduce((n, m) => n + m.children.length, 0)} صفحة`
                    : `${flyout.mod.mains.reduce((n, m) => n + m.children.length, 0)} pages`}
                </div>
              </div>
            </div>
            <div className="admin-flyout-scroll px-2 pb-2">
              {flyout.mod.mains.map((m) => {
                const groups = Array.from(new Set(m.children.map((c) => c.group ?? 1)));
                const grouped = flyout.mod.mains.length === 1 && groups.length > 1;
                const renderLink = (child: AdminNavPill) => {
                  const Icon = FLYOUT_ICONS[child.id] || Bot;
                  const active = pillIsCurrent(child, pathname, search);
                  return (
                    <Link
                      key={child.id}
                      href={child.href}
                      className={`admin-flyout-link${active ? " is-active" : ""}`}
                      onClick={() => setFlyout(null)}
                    >
                      <span className="admin-flyout-ic">
                        <Icon className="h-[15px] w-[15px]" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{child.label}</span>
                      {child.badge !== undefined && Number(child.badge) > 0 && (
                        <span className="rounded-full bg-[var(--admin-warn)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                          {child.badge}
                        </span>
                      )}
                      {active && <span className="admin-flyout-active-dot" aria-hidden />}
                    </Link>
                  );
                };
                return (
                  <div key={m.id} className="mb-1 last:mb-0">
                    {flyout.mod.mains.length > 1 && (
                      <div className="admin-flyout-group">{m.label}</div>
                    )}
                    {grouped ? (
                      groups.map((g) => (
                        <div key={g} className="mb-1.5 last:mb-0">
                          <div className="admin-flyout-group">{flyoutGroupLabel(g, isArabic)}</div>
                          <div className="space-y-0.5">
                            {m.children.filter((c) => (c.group ?? 1) === g).map(renderLink)}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="space-y-0.5">{m.children.map(renderLink)}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>,
          overlayHost()
        )}

      {typeof document !== "undefined" &&
        tooltip &&
        !flyout &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[90] -translate-y-1/2 rounded-full bg-[var(--admin-dark)] px-2.5 py-1 text-[11px] font-semibold text-[var(--admin-dark-ink)]"
            style={{ top: tooltip.top, left: tooltip.left }}
          >
            {tooltip.label}
          </div>,
          overlayHost()
        )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="admin-topbar flex flex-wrap items-end justify-between gap-4 px-4 pt-5 pb-3 sm:px-6">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-w-0 items-center gap-3.5"
          >
            {/* Left Animated Music Equalizer Bars (No Border Box) */}
            <div aria-hidden="true" className="admin-eq-bars flex h-11 w-8 shrink-0 items-end justify-center gap-[5px] pb-1">
              <span className="admin-eq-bar" style={{ height: "16px", animationDelay: "0s" }} />
              <span className="admin-eq-bar" style={{ height: "26px", animationDelay: "0.18s" }} />
              <span className="admin-eq-bar" style={{ height: "20px", animationDelay: "0.36s" }} />
              <span className="admin-eq-bar" style={{ height: "28px", animationDelay: "0.52s" }} />
            </div>

            <div className="min-w-0">
              <div className="admin-topbar-meta flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                <span className="admin-live-dot" aria-hidden="true" />
                {clock ? (
                  <>
                    <span className="admin-greeting-icon inline-flex items-center" aria-hidden="true">
                      {clock.hour >= 5 && clock.hour < 12 ? (
                        <Sun className="h-3.5 w-3.5" />
                      ) : clock.hour >= 12 && clock.hour < 18 ? (
                        <Sunset className="h-3.5 w-3.5" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <span>{clock.label}</span>
                    <span aria-hidden="true" className="opacity-45">•</span>
                    <span className="font-mono text-[11px] font-medium tabular-nums opacity-85" suppressHydrationWarning>
                      {clock.time}
                    </span>
                  </>
                ) : (
                  <span>{"\u00a0"}</span>
                )}
              </div>
              <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-[var(--admin-ink)] sm:text-3xl">
                {clock ? (
                  <>
                    <span className="admin-greeting-word">{clock.greetingPrefix},</span>{" "}
                    <span
                      className="admin-greeting-word admin-greeting-name-shimmer font-bold"
                      style={{ animationDelay: "0.45s" }}
                    >
                      {clock.adminName}
                    </span>
                  </>
                ) : (
                  "\u00a0"
                )}
              </h1>
            </div>
          </motion.div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Top Search with instant dropdown */}
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                value={navSearch}
                onChange={(event) => setNavSearch(event.target.value)}
                placeholder={menuSearchPlaceholder}
                className="admin-topbar-input h-11 w-52 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-4 text-sm text-[var(--admin-ink)] shadow-[var(--admin-shadow)] outline-none md:w-64"
              />
              {searchResults.length > 0 && (
                <div className="admin-more-popover absolute start-0 top-full z-[90] mt-2 max-h-80 w-72 overflow-y-auto rounded-2xl p-1.5">
                  {searchResults.map((hit) => (
                    <Link
                      key={`top-${hit.href}-${hit.label}`}
                      href={hit.href}
                      onClick={() => setNavSearch("")}
                      className="admin-more-popover-item flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{hit.label}</span>
                        <span className="block truncate text-[10px] opacity-60">{hit.group}</span>
                      </span>
                      {hit.badge ? (
                        <span className="rounded-full bg-[var(--admin-warn)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {hit.badge}
                        </span>
                      ) : null}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Top Bar AI Button -> opens AI Dashboard with all 13 AI pages as shared tabs */}
            <Link
              href="/admin/ai"
              className={`admin-btn admin-ai-topbar-btn inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-bold shadow-[var(--admin-shadow)] ${
                isAiActive ? "is-active" : ""
              }`}
              title={isArabic ? "إدارة الذكاء الاصطناعي" : "AI Management"}
              aria-current={isAiActive ? "page" : undefined}
            >
              <Bot className="h-4 w-4" />
              <span className="hidden sm:inline">{isArabic ? "الذكاء الاصطناعي" : "AI"}</span>
            </Link>

            {/* Theme Customizer */}
            <div className="relative" ref={themeRef}>
              <button
                type="button"
                className="admin-btn inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)] cursor-pointer"
                onClick={() => setThemeOpen((open) => !open)}
                aria-label={isArabic ? "تخصيص المظهر" : "Theme & colors"}
                title={isArabic ? "تخصيص المظهر" : "Theme & colors"}
                aria-expanded={themeOpen}
              >
                <Palette className="h-4 w-4" />
              </button>
              {themeOpen && (
                <div className="admin-theme-panel absolute end-0 z-[85] mt-2 w-80 rounded-[20px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 shadow-[0_18px_40px_rgba(23,23,28,0.16)]">
                  <div className="mb-2 text-xs font-semibold text-[var(--admin-ink)]">
                    {isArabic ? "ألوان التمييز" : "Accent preset"}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ACCENT_PRESETS.map((color) => {
                      const selected = accent.toUpperCase() === color.toUpperCase();
                      return (
                        <button
                          key={color}
                          type="button"
                          className={`admin-theme-swatch relative h-9 w-9 cursor-pointer rounded-full ${selected ? "is-selected" : ""}`}
                          style={{ background: color }}
                          aria-label={color}
                          aria-pressed={selected}
                          onClick={() => chooseAccent(color)}
                        >
                          {selected && <Check className="mx-auto h-4 w-4 text-[#17171C]" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-[var(--admin-muted)]">
                    {ACCENT_NAMES[accent] || "Custom"} · {accent}
                  </div>
                  <label className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--admin-ink)]">
                    <span>{isArabic ? "لون مخصص" : "Custom accent"}</span>
                    <input
                      type="color"
                      value={accent}
                      onChange={(event) => chooseAccent(event.target.value)}
                      className="h-8 w-10 cursor-pointer rounded-md border-0 bg-transparent"
                    />
                  </label>

                  <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">
                    {isArabic ? "لون الشريط الجانبي" : "Sidebar preset"}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {SIDEBAR_PRESETS.map((color) => {
                      const selected = sidebarColor.toUpperCase() === color.toUpperCase();
                      return (
                        <button
                          key={color}
                          type="button"
                          className={`admin-theme-swatch relative h-9 w-9 cursor-pointer rounded-full ${selected ? "is-selected" : ""}`}
                          style={{ background: color }}
                          aria-label={color}
                          aria-pressed={selected}
                          onClick={() => chooseSidebarColor(color)}
                        >
                          {selected && <Check className="mx-auto h-4 w-4 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-[var(--admin-muted)]">
                    {SIDEBAR_NAMES[sidebarColor] || "Custom"} · {sidebarColor}
                  </div>
                  <label className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--admin-ink)]">
                    <span>{isArabic ? "لون مخصص للشريط" : "Custom sidebar"}</span>
                    <input
                      type="color"
                      value={sidebarColor}
                      onChange={(event) => chooseSidebarColor(event.target.value)}
                      className="h-8 w-10 cursor-pointer rounded-md border-0 bg-transparent"
                    />
                  </label>

                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[var(--admin-ink)]">
                    <span>{isArabic ? "النمط" : "Surface style"}</span>
                    <span className="rounded-full bg-[var(--admin-accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-accent-ink)]">
                      {style}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {(
                      [
                        ["light", isArabic ? "فاتح" : "Light"],
                        ["solid", isArabic ? "صلب" : "Solid"],
                        ["glass", isArabic ? "زجاج" : "Glass"],
                        ["night", isArabic ? "ليلي" : "Night"],
                      ] as const
                    ).map(([option, label]) => {
                      const active = style === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          className={`admin-theme-preview admin-theme-preview-${option} relative cursor-pointer ${
                            active ? "is-selected" : ""
                          }`}
                          aria-pressed={active}
                          onClick={() => chooseStyle(option)}
                        >
                          {active && (
                            <span className="admin-theme-check" aria-hidden>
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                          <span className="admin-theme-preview-art" aria-hidden />
                          <span className="admin-theme-preview-name">{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">
                    {isArabic ? "الوضع" : "Mode"}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(["light", "night"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        className={`admin-theme-mode cursor-pointer ${mode === option ? "is-selected" : ""}`}
                        aria-pressed={mode === option}
                        onClick={() => chooseMode(option)}
                      >
                        {mode === option && <Check className="h-3.5 w-3.5" />}
                        {option === "light" ? (isArabic ? "فاتح" : "Light") : isArabic ? "ليلي" : "Night"}
                      </button>
                    ))}
                  </div>

                  {style === "glass" && (
                    <label className="mt-3 block text-xs font-semibold text-[var(--admin-ink)]">
                      <span className="flex items-center justify-between">
                        <span>{isArabic ? "شفافية الزجاج" : "Glass transparency"}</span>
                        <span className="tabular-nums">{Math.round((1 - glassAlpha) * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={8}
                        max={72}
                        value={Math.round((1 - glassAlpha) * 100)}
                        onChange={(event) => {
                          const next = 1 - Number(event.target.value) / 100;
                          setGlassAlpha(next);
                          applyGlassAlphaVar(next);
                          window.localStorage.setItem("admin-glass-alpha", String(next));
                        }}
                        className="mt-2 w-full accent-[var(--admin-accent)]"
                        aria-label={isArabic ? "شفافية الزجاج" : "Glass transparency"}
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {quickAction}

            <button
              type="button"
              onClick={() => switchLocale(isArabic ? "en" : "sa")}
              className="admin-btn inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] shadow-[var(--admin-shadow)]"
            >
              <Globe className="h-3.5 w-3.5" />
              {isArabic ? "EN" : "العربية"}
            </button>
          </div>
        </header>

        <main ref={mainRef} className="flex-1 px-4 pt-3 pb-28 sm:px-6 lg:pb-8">
          <AdminModuleTabs
            context={activeContext}
            pathname={pathname}
            search={search}
            isArabic={isArabic}
          />
          <div
            key={`${pathname}?tab=${searchParams.get("tab") ?? ""}&section=${searchParams.get("section") ?? ""}`}
            className="admin-page-enter"
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav: Dashboard -> Orders -> Products -> Customers -> More */}
      <nav className="admin-bottom-bar fixed z-40 flex items-center rounded-[22px] lg:hidden">
        {bottomItems.map((item) => {
          const active = item.id === activeContext.module.id;
          return (
            <Link
              key={item.id}
              href={item.href}
              className={`admin-bottom-item ${active ? "is-active" : ""}`}
              aria-current={active ? "page" : undefined}
              aria-label={item.label}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={`admin-bottom-item ${moreActive ? "is-active" : ""}`}
          onClick={() => setMobileOpen(true)}
          aria-label={isArabic ? "المزيد" : "More"}
          aria-expanded={mobileOpen}
        >
          <Menu className="h-4 w-4" />
          <span>{isArabic ? "المزيد" : "More"}</span>
        </button>
      </nav>

      <AdminMoreSheet
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        registry={registry}
        activeContext={activeContext}
        pathname={pathname}
        search={search}
        isArabic={isArabic}
        reduceMotion={reduceMotion}
        onSignOut={async () => {
          await logout();
          router.push("/");
        }}
      />

      <AdminSelectEnhancer />
      <AdminCardStretchEffect />
    </div>
  );
}
