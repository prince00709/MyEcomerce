"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import Link from "next/link";
import { navigateAdminTab } from "@/lib/admin-tab-navigation";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BarChart3,
  Bookmark,
  Bot,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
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
  ADMIN_FX_MODES,
  SIDEBAR_NAMES,
  SIDEBAR_PRESETS,
  applyAccentVars,
  applyFxTier,
  applyGlassAlphaVar,
  applySidebarVars,
  applySurfaceVars,
  contrastInk,
  isAdminFx,
  type AdminFx,
  type AdminFxMode,
  type AdminMode,
  type AdminStyle,
} from "@/config/admin-theme";
import { LiquidSidebar } from "@/components/admin/shell/LiquidSidebar";
import { AdminCursor } from "@/components/admin/shell/AdminCursor";
import { AdminMoreSheet } from "@/components/admin/shell/AdminMoreSheet";
import { AdminModuleTabs } from "@/components/admin/shell/AdminModuleTabs";
import { useNavPosition, type NavSide } from "@/hooks/useNavPosition";
import { tr } from "@/lib/i18n";
import { intlLocale, currentLocale } from "@/lib/i18n";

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
      return tr("Reports");
    case 3:
      return tr("Configuration");
    case 4:
      return tr("Monitoring");
    case 5:
      return tr("Governance");
    default:
      return tr("Overview");
  }
}

function AdminRailItem({
  mod,
  index,
  expanded,
  horizontal,
  active,
  hovered,
  reduceMotion,
  setItemRef,
  onEnter,
  onMove,
  onLeave,
  onFocus,
  onToggle,
  onNavigate,
}: {
  mod: AdminNavModule;
  index: number;
  expanded: boolean;
  horizontal?: boolean;
  active: boolean;
  hovered: boolean;
  reduceMotion: boolean | null;
  setItemRef: (id: string, node: HTMLElement | null) => void;
  onEnter: (mod: AdminNavModule, target: HTMLElement) => void;
  onMove?: (mod: AdminNavModule, target: HTMLElement) => void;
  onLeave: () => void;
  onFocus: (mod: AdminNavModule, target: HTMLElement) => void;
  onToggle: (mod: AdminNavModule, target: HTMLElement) => void;
  onNavigate: () => void;
}) {
  const pointerTypeRef = useRef<string>("mouse");
  const hasPages = mod.mains.some((m) => m.children.length > 0);
  const className = `admin-nav-item admin-menu-hit relative flex cursor-pointer items-center text-start ${
    horizontal
      ? expanded
        ? "h-16 min-w-[64px] flex-col justify-center gap-0.5 rounded-2xl px-1.5"
        : "h-10 w-10 justify-center rounded-full px-0"
      : `w-full gap-2 rounded-full py-0.5 ${expanded ? "justify-start px-1.5" : "justify-center px-0"}`
  } ${
    active
      ? expanded || horizontal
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
        ref={(node) => setItemRef(mod.id, node)}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") onEnter(mod, e.currentTarget);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse") onMove?.(mod, e.currentTarget);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") onLeave();
        }}
        onPointerDown={(e) => {
          pointerTypeRef.current = e.pointerType || "mouse";
        }}
        onClick={(e) => {
          const keyboardClick = e.detail === 0;
          const touchLike = !keyboardClick && pointerTypeRef.current !== "mouse";
          if (hasPages && touchLike) {
            e.preventDefault();
            onToggle(mod, e.currentTarget);
            return;
          }
          onNavigate();
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) onFocus(mod, e.currentTarget);
        }}
      >
        <span
          data-nav-icon
          className={`admin-nav-glyph relative z-10 flex shrink-0 items-center justify-center ${
            horizontal ? "h-8 w-8 [&_svg]:h-[18px] [&_svg]:w-[18px]" : expanded ? "h-9 w-9" : "h-11 w-11 [&_svg]:h-[19px] [&_svg]:w-[19px]"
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
          <span className={`admin-rail-label relative z-10 truncate font-semibold ${horizontal ? "max-w-[92px] whitespace-nowrap text-center text-[11px] leading-none" : "text-xs"}`}>
            {mod.label}
          </span>
        )}
        {expanded && badgeCount > 0 && !horizontal && (
          <span className="relative z-10 ms-auto rounded-full bg-[var(--admin-warn)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
            {badgeLabel}
          </span>
        )}
      </Link>
    </motion.div>
  );
}

function greetingForHour(hour: number, isArabic: boolean) {
  if (hour >= 5 && hour < 12) return tr("Good morning");
  if (hour >= 12 && hour < 17) return tr("Good afternoon");
  if (hour >= 17 && hour < 21) return tr("Good evening");
  return tr("Good night");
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

/** Header date/time + greeting. Owns its 1s tick so the shell does not re-render every second. */
const AdminGreeting = React.memo(function AdminGreeting({
  isArabic,
  userName,
}: {
  isArabic: boolean;
  userName: string;
}) {
  const [clock, setClock] = useState<{
    label: string;
    time: string;
    greetingPrefix: string;
    adminName: string;
    hour: number;
  } | null>(null);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hour = getDhakaHour(now);
      setClock({
        label: now.toLocaleDateString(currentLocale() === "en" ? "en-GB" : intlLocale(), {
          timeZone: "Asia/Dhaka",
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        time: now.toLocaleTimeString(intlLocale(), {
          timeZone: "Asia/Dhaka",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        greetingPrefix: greetingForHour(hour, isArabic),
        adminName: userName || "Admin",
        hour,
      });
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, [isArabic, userName]);

  return (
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
  );
});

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
  const { user, bootstrap, isLoading: isBootstrapping, isArabic, logout, t: translateAdmin } = useApp();

  const [pinned, setPinned] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [flyout, setFlyout] = useState<{
    mod: AdminNavModule;
    anchor: { top: number; bottom: number; left: number; right: number };
    width: number;
    maxHeight: number;
    top: number;
    left: number;
  } | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [tooltip, setTooltip] = useState<{ label: string; top: number; left: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const navSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => navSearchInputRef.current?.focus(), 140);
    return () => window.clearTimeout(id);
  }, [searchOpen]);
  const [themeOpen, setThemeOpen] = useState(false);
  const [themePos, setThemePos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const [animationsOn, setAnimationsOn] = useState(true);
  const [fxMode, setFxMode] = useState<AdminFxMode>("auto");
  const [fx, setFx] = useState<AdminFx>("full");
  const [shellContentIn, setShellContentIn] = useState(true);
  const [prefsReady, setPrefsReady] = useState(false);
  const shellEntrancePlayed = useRef(false);
  const [glassAlpha, setGlassAlpha] = useState(0.62);
  const [accent, setAccent] = useState("#D9F24B");
  const [sidebarColor, setSidebarColor] = useState("#17171C");
  const [mode, setMode] = useState<AdminMode>("light");
  const [style, setStyle] = useState<AdminStyle>("light");
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const themeRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const railAnimatingRef = useRef(false);
  const asideRef = useRef<HTMLElement>(null);
  const shellContentRef = useRef<HTMLDivElement>(null);
  const previousRailRef = useRef<{ edge: "left" | "right" | "top" | "bottom"; width: number } | null>(null);
  const verticalMotionRef = useRef<{
    cleanup: (preserveTransition?: boolean) => void;
    getContent: () => { left: number; width: number };
  } | null>(null);
  const railOverlayGuardRef = useRef(0);
  const blockedRailHoverRef = useRef<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const flyoutCloseTimerRef = useRef<number | null>(null);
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
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setIsMobileViewport(mq.matches);
      if (mq.matches) {
        cancelFlyoutClose();
        setFlyout(null);
        setTooltip(null);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const clearOverlays = () => {
      cancelFlyoutClose();
      setTooltip(null);
      setFlyout(null);
    };
    window.addEventListener("resize", clearOverlays);
    window.addEventListener("orientationchange", clearOverlays);
    return () => {
      window.removeEventListener("resize", clearOverlays);
      window.removeEventListener("orientationchange", clearOverlays);
    };
  }, []);

  const { side: railEdge, allowed: allowedRailSides, setSide: setRailSide } = useNavPosition(isArabic);
  const railHorizontal = railEdge === "top" || railEdge === "bottom";
  const railOnRight = railEdge === "right";
  const reverseRail = !railHorizontal && railOnRight !== isArabic;
  const motionAllowed = animationsOn && reduceMotion !== true;

  useLayoutEffect(() => {
    setAnimationsOn(window.localStorage.getItem("admin-motion") !== "0");
    setPrefsReady(true);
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

  // Keep the theme panel fully inside the viewport on small screens and clamp
  // it near the toggle button on every screen size.
  useEffect(() => {
    if (!themeOpen) {
      setThemePos(null);
      return;
    }
    const place = () => {
      const button = themeRef.current?.querySelector<HTMLElement>('[data-theme-toggle="1"]');
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(320, Math.max(200, vw - 24));
      const left = Math.min(Math.max(12, rect.right - width), Math.max(12, vw - width - 12));
      const top = Math.min(Math.max(12, rect.bottom + 8), Math.max(12, vh - 160));
      const maxHeight = Math.max(160, vh - top - 12);
      setThemePos({ top, left, width, maxHeight });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [themeOpen]);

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
        hits.push({ href: mod.href, label: mod.label, group: tr("Module"), badge: mod.badge });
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
  }, [registry, navSearch, isArabic, translateAdmin]);

  const activeRailId = activeContext.module.id;

  useLayoutEffect(() => {
    const measure = (commit = true) => {
      const node = activeRailId ? itemRefs.current[activeRailId] : null;
      const rail = railRef.current;
      if (!node || !rail) {
        if (commit) setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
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
      const blob = indicatorRef.current;
      if (blob) {
        blob.style.top = `${next.top}px`;
        blob.style.left = `${next.left}px`;
        blob.style.width = `${next.size}px`;
        blob.style.height = `${next.size}px`;
      }
      if (!commit || railAnimatingRef.current) return;
      setIndicator((prev) =>
        prev.top === next.top &&
        prev.left === next.left &&
        prev.size === next.size &&
        prev.visible === next.visible
          ? prev
          : next
      );
    };
    const onScroll = () => measure(true);
    const onResize = () => measure(!railAnimatingRef.current);
    measure(true);
    const rail = railRef.current;
    const node = activeRailId ? itemRefs.current[activeRailId] : null;
    rail?.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    const observer = new ResizeObserver(onResize);
    if (rail) observer.observe(rail);
    if (node) observer.observe(node);
    let frame = 0;
    const started = performance.now();
    railAnimatingRef.current = true;
    const follow = (now: number) => {
      measure(false);
      if (now - started < 680) {
        frame = window.requestAnimationFrame(follow);
        return;
      }
      railAnimatingRef.current = false;
      measure(true);
    };
    frame = window.requestAnimationFrame(follow);
    return () => {
      railAnimatingRef.current = false;
      rail?.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [activeRailId, expanded, sidebarModules, pinned, isArabic]);

  useLayoutEffect(() => {
    if (!flyout || !flyoutRef.current || isMobileViewport) return;
    const place = () => {
      const node = flyoutRef.current;
      if (!node) return;
      const width = Math.min(flyout.width, Math.max(120, window.innerWidth - 24));
      const head = node.querySelector<HTMLElement>(".admin-flyout-head");
      const scrollBody = node.querySelector<HTMLElement>(".admin-flyout-scroll");
      // Full content height, even while the shell itself is height-capped.
      const naturalHeight = (head?.offsetHeight ?? 0) + (scrollBody?.scrollHeight ?? node.offsetHeight);
      const railBox = document.querySelector(".admin-rail-stretch")?.getBoundingClientRect();
      const toggleBox = document.querySelector(".admin-rail-toggle")?.getBoundingClientRect();
      const anchor = flyout.anchor;
      let maxHeight = Math.max(120, window.innerHeight - 24);
      let top: number;
      let left: number;
      if (railEdge === "bottom" && railBox) {
        const edgeBottom = Math.min(railBox.top, toggleBox?.top ?? railBox.top) - 10;
        const available = Math.max(120, edgeBottom - 12);
        maxHeight = Math.min(maxHeight, available);
        const height = Math.min(naturalHeight, maxHeight);
        top = Math.max(12, edgeBottom - height);
        left = anchor.left;
      } else if (railEdge === "top" && railBox) {
        const edgeTop = Math.max(railBox.bottom, toggleBox?.bottom ?? railBox.bottom) + 10;
        const available = Math.max(120, window.innerHeight - 12 - edgeTop);
        maxHeight = Math.min(maxHeight, available);
        top = edgeTop;
        left = anchor.left;
      } else {
        top = anchor.top;
        const edgeAnchor = railOnRight
          ? Math.min(anchor.left, toggleBox?.left ?? anchor.left)
          : Math.max(anchor.right, toggleBox?.right ?? anchor.right);
        left = railOnRight ? edgeAnchor - width - 14 : edgeAnchor + 14;
        const height = Math.min(naturalHeight, maxHeight);
        top = Math.min(Math.max(12, top), Math.max(12, window.innerHeight - height - 12));
      }
      left = Math.min(Math.max(12, left), Math.max(12, window.innerWidth - width - 12));
      top = Math.min(Math.max(12, top), Math.max(12, window.innerHeight - Math.min(naturalHeight, maxHeight) - 12));
      if (
        Math.abs(top - flyout.top) > 1 ||
        Math.abs(left - flyout.left) > 1 ||
        Math.abs(width - flyout.width) > 1 ||
        Math.abs(maxHeight - flyout.maxHeight) > 1
      ) {
        setFlyout((prev) => (prev ? { ...prev, top, left, width, maxHeight } : prev));
      }
    };
    place();
    const frame = window.requestAnimationFrame(place);
    const rail = document.querySelector(".admin-rail-stretch");
    const observer = new ResizeObserver(() => place());
    if (rail) observer.observe(rail);
    observer.observe(flyoutRef.current);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [flyout, railEdge, railOnRight, isMobileViewport]);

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

  const cancelFlyoutClose = () => {
    if (flyoutCloseTimerRef.current !== null) {
      window.clearTimeout(flyoutCloseTimerRef.current);
      flyoutCloseTimerRef.current = null;
    }
  };

  // Delay the flyout close slightly so the pointer can cross the gap between
  // the rail item and the flyout without the menu flickering shut. If a close
  // timer is already pending, keep it running (do not restart it), so moving
  // the mouse outside the menu always closes the flyout after 220ms.
  const scheduleFlyoutClose = () => {
    if (flyoutCloseTimerRef.current !== null) return;
    flyoutCloseTimerRef.current = window.setTimeout(() => {
      flyoutCloseTimerRef.current = null;
      setFlyout(null);
    }, 220);
  };

  useEffect(() => () => cancelFlyoutClose(), []);

  const dismissRailOverlays = () => {
    cancelFlyoutClose();
    blockedRailHoverRef.current = null;
    setFlyout(null);
    setTooltip(null);
    setHoverKey(null);
  };

  const railOverlaysBlocked = () =>
    performance.now() < railOverlayGuardRef.current ||
    Boolean(asideRef.current?.querySelector(".admin-rail-toggle:hover"));

  const toggleRail = () => {
    dismissRailOverlays();
    railOverlayGuardRef.current = performance.now() + (motionAllowed ? 650 : 100);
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

  // Close the flyout when the mouse leaves the open module's rail item and its
  // flyout. Only the current module's item keeps the flyout open.
  useEffect(() => {
    if (!flyout || isMobileViewport) return;
    const currentItem = itemRefs.current[flyout.mod.id] || null;
    const onPointerMove = (ev: PointerEvent) => {
      if (ev.pointerType !== "mouse") return;
      const target = ev.target as Node | null;
      if (target && flyoutRef.current?.contains(target)) {
        cancelFlyoutClose();
        return;
      }
      if (target && currentItem?.contains(target)) {
        cancelFlyoutClose();
        return;
      }
      // Another rail item handles its own open/close through enterRailItem.
      // Do not cancel the close timer for it, and do not restart it either.
      if (target instanceof Element && target.closest(".admin-nav-item")) return;
      scheduleFlyoutClose();
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, [flyout, isMobileViewport]);

  // Close the flyout on outside tap/click, Escape, window blur and when the
  // mouse leaves the browser window.
  useEffect(() => {
    const currentItem = flyout ? itemRefs.current[flyout.mod.id] || null : null;
    const closeNow = () => {
      cancelFlyoutClose();
      setFlyout(null);
      setTooltip(null);
    };
    const onPointerDown = (ev: PointerEvent) => {
      if (!flyout) return;
      const target = ev.target as Node | null;
      if (!target) return;
      if (flyoutRef.current?.contains(target)) return;
      if (currentItem?.contains(target)) return;
      if (target instanceof Element && target.closest(".admin-rail-toggle")) return;
      closeNow();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") closeNow();
    };
    const onWindowLeave = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse") closeNow();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerleave", onWindowLeave);
    window.addEventListener("blur", closeNow);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerleave", onWindowLeave);
      window.removeEventListener("blur", closeNow);
    };
  }, [flyout]);

  // Route change closes any open flyout or tooltip.
  useEffect(() => {
    cancelFlyoutClose();
    setFlyout(null);
    setTooltip(null);
  }, [pathname, search]);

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

  const chooseSidebarSide = (next: NavSide) => {
    setRailSide(next);
    cancelFlyoutClose();
    setFlyout(null);
    setTooltip(null);
  };

  const chooseFxMode = (mode: AdminFxMode) => {
    setFxMode(mode);
    window.localStorage.setItem("admin-fx-mode", mode);
    if (mode === "auto") {
      window.localStorage.removeItem("admin-fx");
      setFx("full");
      applyFxTier("full");
      return;
    }
    setFx(mode);
    applyFxTier(mode);
  };

  const chooseAnimations = (next: boolean) => {
    setAnimationsOn(next);
    window.localStorage.setItem("admin-motion", next ? "1" : "0");
    const portal = document.querySelector(".admin-portal");
    const motionOff = !next || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    portal?.setAttribute("data-admin-motion", motionOff ? "off" : "on");
    document.documentElement.setAttribute("data-admin-motion", motionOff ? "off" : "on");
    if (!next) setShellContentIn(true);
  };

  useLayoutEffect(() => {
    const portal = document.querySelector(".admin-portal");
    const motionOff = !animationsOn || reduceMotion === true;
    portal?.setAttribute("data-admin-motion", motionOff ? "off" : "on");
    document.documentElement.setAttribute("data-admin-motion", motionOff ? "off" : "on");
    portal?.setAttribute("data-rail-side", railEdge);
    document.documentElement.setAttribute("data-rail-side", railEdge);
  }, [animationsOn, railEdge, reduceMotion]);

  // Animation quality tier. Default is full. If the first visit shows slow frames
  // while animations run, step down once (full -> balanced -> lite). It never steps
  // back up on its own, so the UI does not flip between tiers. Manual choice wins.
  useEffect(() => {
    const rawMode = window.localStorage.getItem("admin-fx-mode");
    const mode: AdminFxMode =
      rawMode === "full" || rawMode === "balanced" || rawMode === "lite" ? rawMode : "auto";
    setFxMode(mode);

    const storedRaw = window.localStorage.getItem("admin-fx");
    const storedFx: AdminFx | null = isAdminFx(storedRaw) ? storedRaw : null;

    if (mode !== "auto") {
      setFx(mode);
      applyFxTier(mode);
      return;
    }

    const initial: AdminFx = storedFx === "balanced" || storedFx === "lite" ? storedFx : "full";
    setFx(initial);
    applyFxTier(initial);
    if (storedFx || reduceMotion) return;

    let cancelled = false;
    const sampleFrameTime = (frames: number) =>
      new Promise<number>((resolve) => {
        let count = 0;
        let last = performance.now();
        let total = 0;
        const tick = (now: number) => {
          total += now - last;
          last = now;
          count += 1;
          if (count >= frames) resolve(total / frames);
          else window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });

    const run = async () => {
      await new Promise((r) => window.setTimeout(r, 700));
      if (cancelled) return;
      const first = await sampleFrameTime(80);
      if (cancelled) return;
      let next: AdminFx = "full";
      if (first > 21) {
        next = "balanced";
        setFx(next);
        applyFxTier(next);
        await new Promise((r) => window.setTimeout(r, 900));
        if (cancelled) return;
        const second = await sampleFrameTime(80);
        if (second > 26) {
          next = "lite";
          setFx(next);
          applyFxTier(next);
        }
      }
      window.localStorage.setItem("admin-fx", next);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [reduceMotion]);

  useLayoutEffect(() => {
    if (!prefsReady || isBootstrapping || !user || !["admin", "staff"].includes(user.user_type)) return;
    if (shellEntrancePlayed.current) {
      setShellContentIn(true);
      return;
    }
    const desktop = window.innerWidth >= 1024;
    if (!motionAllowed || !desktop) {
      shellEntrancePlayed.current = true;
      setShellContentIn(true);
      return;
    }
    setShellContentIn(false);
    const timer = window.setTimeout(() => {
      shellEntrancePlayed.current = true;
      setShellContentIn(true);
    }, 540);
    return () => window.clearTimeout(timer);
  }, [prefsReady, isBootstrapping, user, motionAllowed]);

  const shellReady = prefsReady && !isBootstrapping && !!user && ["admin", "staff"].includes(user.user_type);

  useLayoutEffect(() => {
    if (!shellReady) {
      verticalMotionRef.current?.cleanup();
      previousRailRef.current = null;
      return;
    }
    const width = wantsWide ? 240 : 76;
    const previous = previousRailRef.current;
    previousRailRef.current = { edge: railEdge, width };

    const aside = asideRef.current;
    const content = shellContentRef.current;
    const shell = aside?.querySelector<HTMLElement>(":scope > .admin-rail-shell");
    const active = verticalMotionRef.current;

    if (previous && previous.edge === railEdge && previous.width === width) {
      if (!motionAllowed) active?.cleanup();
      return;
    }

    const vertical = railEdge === "left" || railEdge === "right";
    if (
      !previous ||
      previous.edge !== railEdge ||
      !vertical ||
      !motionAllowed ||
      !aside ||
      !content ||
      !shell ||
      window.innerWidth < 1024 ||
      typeof content.animate !== "function"
    ) {
      active?.cleanup();
      return;
    }

    const interrupted = active
      ? {
          content: active.getContent(),
          shellWidth: shell.getBoundingClientRect().width,
        }
      : null;
    active?.cleanup(true);

    // Change the page layout once, then animate the sidebar and content independently.
    aside.style.transition = "none";
    aside.getAnimations().forEach((animation) => {
      if (animation instanceof CSSTransition && animation.transitionProperty === "width") {
        animation.cancel();
      }
    });
    aside.dataset.railMotion = railEdge;

    const target = content.getBoundingClientRect();
    const delta = previous.width - width;
    const fromLeft = interrupted
      ? interrupted.content.left
      : railEdge === "left"
        ? target.left + delta
        : target.left;
    const fromWidth = interrupted ? interrupted.content.width : target.width - delta;
    const fromShellWidth = interrupted ? interrupted.shellWidth : previous.width;

    const options: KeyframeAnimationOptions = {
      duration: 620,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "both",
    };
    const shellAnimation = shell.animate(
      [{ width: `${fromShellWidth}px` }, { width: `${width}px` }],
      options
    );
    const contentAnimation = content.animate(
      [
        {
          transform: `translateX(${fromLeft - target.left}px) scaleX(${target.width > 0 ? fromWidth / target.width : 1})`,
          transformOrigin: "0 0",
        },
        { transform: "translateX(0px) scaleX(1)", transformOrigin: "0 0" },
      ],
      options
    );

    const root = aside.parentElement!;
    const baseOffset = target.left - root.getBoundingClientRect().left;
    const onResize = () => cleanup();
    const cleanup = (preserveTransition = false) => {
      window.removeEventListener("resize", onResize);
      shellAnimation.onfinish = null;
      contentAnimation.onfinish = null;
      shellAnimation.cancel();
      contentAnimation.cancel();
      delete aside.dataset.railMotion;
      if (!preserveTransition) aside.style.removeProperty("transition");
      if (verticalMotionRef.current?.cleanup === cleanup) verticalMotionRef.current = null;
    };
    verticalMotionRef.current = {
      cleanup,
      // React has already applied the next layout when an animation is interrupted.
      // Recover the visible position from the previous animation's base layout.
      getContent: () => {
        const transform = getComputedStyle(content).transform;
        const matrix = new DOMMatrixReadOnly(transform === "none" ? undefined : transform);
        return {
          left: root.getBoundingClientRect().left + baseOffset + matrix.m41,
          width: target.width * matrix.m11,
        };
      },
    };
    window.addEventListener("resize", onResize);
    contentAnimation.onfinish = () => cleanup();
  }, [shellReady, railEdge, wantsWide, motionAllowed]);

  useEffect(() => () => verticalMotionRef.current?.cleanup(), []);

  if (!prefsReady || isBootstrapping || !user || !["admin", "staff"].includes(user.user_type)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--admin-bg)]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--admin-dark)] border-t-transparent" />
      </div>
    );
  }

  const railWidth = wantsWide ? 240 : 76;
  const railHeight = wantsWide ? 72 : 48;
  const menuSearchPlaceholder = tr("Search admin pages...");

  const openFlyout = (mod: AdminNavModule, target: HTMLElement) => {
    if (railOverlaysBlocked()) return;
    cancelFlyoutClose();
    const hasPages = mod.mains.some((m) => m.children.length > 0);
    if (!hasPages) {
      setFlyout(null);
      return;
    }
    // Below 768px the floating flyout is replaced by the mobile drawer.
    if (window.innerWidth < 768) {
      setFlyout(null);
      return;
    }
    const rect = target.getBoundingClientRect();
    const toggle = document.querySelector(".admin-rail-toggle")?.getBoundingClientRect();
    const baseWidth = mod.id === "ai" ? 344 : 280;
    const width = Math.min(baseWidth, Math.max(0, window.innerWidth - 24));
    let left = 12;
    if (railEdge === "top" || railEdge === "bottom") {
      left = rect.left;
    } else {
      const anchor = railOnRight
        ? Math.min(rect.left, toggle?.left ?? rect.left)
        : Math.max(rect.right, toggle?.right ?? rect.right);
      left = railOnRight ? anchor - width - 14 : anchor + 14;
    }
    const top = Math.min(Math.max(12, rect.top), Math.max(12, window.innerHeight - 300));
    setTooltip(null);
    setFlyout({
      mod,
      anchor: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
      width,
      maxHeight: Math.max(120, window.innerHeight - 24),
      top,
      left: Math.min(Math.max(12, left), Math.max(12, window.innerWidth - width - 12)),
    });
  };

  // Touch/pen tap toggles a module's submenu; keyboard and mouse clicks follow
  // the link as before.
  const toggleFlyout = (mod: AdminNavModule, target: HTMLElement) => {
    if (window.innerWidth < 768) return;
    cancelFlyoutClose();
    setHoverKey(mod.id);
    if (flyout?.mod.id === mod.id) {
      setFlyout(null);
      return;
    }
    openFlyout(mod, target);
  };

  const railUsesDarkInk = contrastInk(sidebarColor) === "#17171C";
  const systemLogoSrc = railUsesDarkInk
    ? bootstrap?.site?.logo || "/images/ecomercenext-logo.png"
    : bootstrap?.site?.logo_white || "/images/ecomercenext-logo-white.png";
  const faviconSrc = bootstrap?.site?.favicon || bootstrap?.site?.logo || "/images/ecomercenext-logo.png";

  const enterRailItem = (m: AdminNavModule, target: HTMLElement) => {
    cancelFlyoutClose();
    if (railOverlaysBlocked()) {
      blockedRailHoverRef.current = m.id;
      return;
    }
    blockedRailHoverRef.current = null;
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
      if (railHorizontal) {
        const railBox = document.querySelector(".admin-rail-stretch")?.getBoundingClientRect();
        const top = railEdge === "bottom" ? (railBox?.top ?? rect.top) - 34 : (railBox?.bottom ?? rect.bottom) + 8;
        setTooltip({ label: m.label, top, left: Math.max(12, rect.left) });
      } else {
        const left = railOnRight
          ? Math.max(12, Math.min(rect.left, toggle?.left ?? rect.left) - 148)
          : Math.max(rect.right, toggle?.right ?? rect.right) + 12;
        setTooltip({ label: m.label, top: rect.top + rect.height / 2, left });
      }
    }
  };

  const railToggle = (
    <button
      type="button"
      className={`admin-rail-toggle flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] ${
        railHorizontal ? "is-rail-toggle-horizontal relative h-8 w-8" : "absolute h-9 w-9 top-1/2 -translate-y-1/2 shadow-[0_10px_24px_rgba(23,23,28,0.16)]"
      }`}
      style={railHorizontal ? undefined : railOnRight ? { left: -16 } : { right: -16 }}
      onClick={toggleRail}
      onPointerEnter={dismissRailOverlays}
      onMouseEnter={dismissRailOverlays}
      onPointerDown={dismissRailOverlays}
      onFocus={dismissRailOverlays}
      title={wantsWide ? (tr("Collapse labels")) : tr("Expand labels")}
      aria-label={wantsWide ? (tr("Collapse labels")) : tr("Expand labels")}
      aria-expanded={wantsWide}
    >
      {railEdge === "top" ? (
        wantsWide ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />
      ) : railEdge === "bottom" ? (
        wantsWide ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />
      ) : wantsWide ? (
        railOnRight ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />
      ) : railOnRight ? (
        <ChevronLeft className="h-4 w-4" />
      ) : (
        <ChevronRight className="h-4 w-4" />
      )}
    </button>
  );

  const RailBody = (
    <>
      <div className={railHorizontal ? "admin-rail-start" : "contents"}>
      <div className={`flex items-center justify-center ${railHorizontal ? "shrink-0 px-1" : `pt-3 pb-1 ${expanded ? "px-3" : "px-2"}`}`}>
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

      <div className={railHorizontal ? "flex shrink-0 items-center px-1" : "px-3 pb-1"}>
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
                className={`h-9 rounded-full border border-white/15 bg-white/10 ps-8 pe-8 text-xs text-white placeholder:text-white/45 transition-all duration-200 focus:border-[var(--admin-accent)] focus:bg-white/15 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--admin-accent)_28%,transparent)] focus:outline-none ${railHorizontal ? "w-44" : "w-full"}`}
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
                    aria-label={tr("Close search")}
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
              className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-[var(--admin-accent)] hover:text-[var(--admin-accent-ink)] hover:shadow-[0_0_18px_color-mix(in_srgb,var(--admin-accent)_45%,transparent)] ${railHorizontal ? "" : "mx-auto mb-1"}`}
              onClick={() => setSearchOpen(true)}
              title={menuSearchPlaceholder}
              aria-label={menuSearchPlaceholder}
            >
              <Search className="h-4 w-4" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      </div>
      <div ref={railRef} className={`admin-nav-scroll relative flex min-h-0 ${railHorizontal ? "flex-row items-center justify-center overflow-x-auto overflow-y-hidden px-2" : "flex-1 flex-col overflow-y-auto px-5 py-3"}`}>
        {!railHorizontal && !expanded && indicator.visible && (
          <div
            className="admin-rail-goo pointer-events-none absolute start-0 top-0 h-full w-full"
            style={{ filter: "url(#admin-goo)" }}
          >
            <motion.div
              ref={indicatorRef}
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
          <div className={`relative z-10 ${railHorizontal ? "flex items-center justify-center gap-1" : "space-y-1"}`}>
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
          <div className={`relative z-10 ${railHorizontal ? "flex flex-row items-center justify-center gap-1" : "my-auto flex flex-col gap-[clamp(6px,1.5vh,18px)]"}`}>
            {sidebarModules.map((mod, index) => (
              <AdminRailItem
                key={mod.id}
                mod={mod}
                index={index}
                expanded={expanded}
                horizontal={railHorizontal}
                active={mod.id === activeRailId}
                hovered={hoverKey === mod.id}
                reduceMotion={reduceMotion || !animationsOn}
                setItemRef={(id, node) => {
                  itemRefs.current[id] = node;
                }}
                onEnter={enterRailItem}
                onMove={(m, target) => {
                  if (blockedRailHoverRef.current === m.id && !railOverlaysBlocked()) enterRailItem(m, target);
                }}
                onLeave={() => {
                  blockedRailHoverRef.current = null;
                  setHoverKey(null);
                  setTooltip(null);
                  scheduleFlyoutClose();
                }}
                onFocus={(m, target) => {
                  if (m.mains.some((mm) => mm.children.length > 0)) openFlyout(m, target);
                }}
                onToggle={toggleFlyout}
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
      <div className={railHorizontal ? "admin-rail-end" : "contents"}>
      <div className={`${railHorizontal ? "flex shrink-0 items-center gap-1.5 px-1" : `pb-3 pt-1 ${expanded ? "px-2" : "flex flex-col items-center px-0"}`}`}>
        <div className={`${railHorizontal ? "flex items-center gap-1.5" : `mb-2 flex items-center justify-center gap-2 ${expanded ? "px-1" : ""}`}`}>
          <div className={`flex items-center justify-center rounded-full bg-[var(--admin-accent)] font-black text-[var(--admin-accent-ink)] ${railHorizontal ? "h-8 w-8 text-[10px]" : "h-10 w-10 text-[11px]"}`}>
            {(user.name || "A").slice(0, 2).toUpperCase()}
          </div>
          {expanded && !railHorizontal && (
            <div className="min-w-0 text-xs leading-tight text-white">
              <div className="truncate font-semibold">{user.name}</div>
              <div className="capitalize text-white/50">{tr(user.user_type.charAt(0).toUpperCase() + user.user_type.slice(1))}</div>
            </div>
          )}
        </div>
        <div className={railHorizontal || expanded ? "flex items-center justify-between gap-1" : "flex flex-col items-center gap-0.5"}>
          <Link
            href="/"
            className={`admin-nav-item admin-menu-hit flex cursor-pointer items-center justify-center rounded-full text-white/80 ${
              railHorizontal ? "h-8 w-8" : expanded ? "h-9 flex-1" : "h-8 w-8"
            } ${hoverKey === "storefront" ? "is-hover" : ""}`}
            onMouseEnter={() => setHoverKey("storefront")}
            onMouseLeave={() => setHoverKey(null)}
            title={tr("View Storefront")}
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
              railHorizontal ? "h-8 w-8" : expanded ? "h-9 flex-1" : "h-8 w-8"
            } ${hoverKey === "signout" ? "is-hover" : ""}`}
            onMouseEnter={() => setHoverKey("signout")}
            onMouseLeave={() => setHoverKey(null)}
            title={tr("Sign Out")}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
      {railHorizontal && <div className="admin-rail-toggle-slot">{railToggle}</div>}
      </div>
    </>
  );

  // Mobile bottom bar order per approved plan: Dashboard -> Orders -> Products -> Customers -> More
  const bottomItems = [
    { id: "dashboard", href: "/admin/dashboard", label: tr("Dashboard"), icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "orders", href: "/admin/orders", label: tr("Orders"), icon: <Package className="h-4 w-4" /> },
    { id: "products", href: "/admin/products", label: tr("Products"), icon: <ShoppingBag className="h-4 w-4" /> },
    { id: "customers", href: "/admin/customers", label: tr("Customers"), icon: <Users className="h-4 w-4" /> },
  ];
  const moreActive = mobileOpen || !bottomItems.some((item) => item.id === activeContext.module.id);

  return (
    <div
      className={`admin-shell-root flex min-h-screen bg-[var(--admin-bg)] ${
        railHorizontal ? (railEdge === "bottom" ? "flex-col-reverse" : "flex-col") : reverseRail ? "flex-row-reverse" : ""
      }`}
      data-rail-side={railEdge}
    >
      <AdminCursor nativeCursor={fx === "lite"} />

      <aside
        ref={asideRef}
        className={`admin-rail-stretch hidden shrink-0 md:block ${
          railHorizontal ? "sticky z-30 w-full p-2" : "sticky top-0 h-screen p-3"
        } ${railEdge === "bottom" ? "bottom-0" : "top-0"} ${!shellContentIn && motionAllowed ? "is-rail-entering" : ""}`}
        data-rail-edge={railEdge}
        data-rail-side={railEdge}
        style={
          railHorizontal
            ? { height: `calc(${railHeight + 16}px + env(safe-area-inset-${railEdge}, 0px))` }
            : { width: railWidth + 24 }
        }
      >
        <div className={`admin-rail-shell relative ${railHorizontal ? "h-full w-full" : "h-full"}`}>
          {railHorizontal ? (
            <div className={`admin-rail-glass admin-rail-horizontal relative h-full w-full${expanded ? " is-rail-expanded" : ""}`}>
              <div className="admin-rail-inner relative z-10 flex h-full w-full flex-row items-center overflow-x-hidden rounded-[22px]">{RailBody}</div>
            </div>
          ) : (
            <LiquidSidebar width={railWidth} expanded={expanded} bulgeLeft={railOnRight}>
              {RailBody}
            </LiquidSidebar>
          )}
          {!railHorizontal && railToggle}
        </div>
      </aside>

      {/* Desktop/tablet flyout grouped by legacy mains (hidden below 768px) */}
      {typeof document !== "undefined" &&
        flyout &&
        !isMobileViewport &&
        createPortal(
          <div
            ref={flyoutRef}
            className="admin-flyout admin-flyout-shell fixed z-[80] rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)]"
            data-rail-side={railEdge}
            data-flyout-mod={flyout.mod.id}
            style={{
              top: flyout.top,
              left: flyout.left,
              width: flyout.width,
              maxWidth: "calc(100vw - 24px)",
              maxHeight: `${flyout.maxHeight}px`,
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") cancelFlyoutClose();
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") scheduleFlyoutClose();
            }}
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
                  {tr("{children} pages", { children: flyout.mod.mains.reduce((n, m) => n + m.children.length, 0) })}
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
                      onClick={(event) => {
                        cancelFlyoutClose();
                        navigateAdminTab(event, child.href);
                        setFlyout(null);
                      }}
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
            className={`pointer-events-none fixed z-[90] rounded-full bg-[var(--admin-dark)] px-2.5 py-1 text-[11px] font-semibold text-[var(--admin-dark-ink)] ${railHorizontal ? "" : "-translate-y-1/2"}`}
            style={{ top: tooltip.top, left: tooltip.left }}
          >
            {tooltip.label}
          </div>,
          overlayHost()
        )}

      <div ref={shellContentRef} className={`admin-shell-content flex min-w-0 flex-1 flex-col ${shellContentIn ? "is-in" : "is-waiting"}`}>
        <header className="admin-topbar flex flex-wrap items-end justify-between gap-4 px-4 pt-5 pb-3 sm:px-6">
          <motion.div
            initial={motionAllowed ? { opacity: 0, y: 10 } : false}
            animate={shellContentIn ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: motionAllowed ? 0.38 : 0, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-w-0 items-center gap-3.5"
          >
            {/* Left Animated Music Equalizer Bars (No Border Box) */}
            <div aria-hidden="true" className="admin-eq-bars flex h-11 w-8 shrink-0 items-end justify-center gap-[5px] pb-1">
              <span className="admin-eq-bar" style={{ height: "16px", animationDelay: "0s" }} />
              <span className="admin-eq-bar" style={{ height: "26px", animationDelay: "0.18s" }} />
              <span className="admin-eq-bar" style={{ height: "20px", animationDelay: "0.36s" }} />
              <span className="admin-eq-bar" style={{ height: "28px", animationDelay: "0.52s" }} />
            </div>

            <AdminGreeting isArabic={isArabic} userName={user?.name || "Admin"} />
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
              title={tr("AI Management")}
              aria-current={isAiActive ? "page" : undefined}
            >
              <Bot className="h-4 w-4" />
              <span className="hidden sm:inline">{tr("AI")}</span>
            </Link>

            {/* Theme Customizer */}
            <div className="relative" ref={themeRef}>
              <button
                type="button"
                className="admin-btn inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)] cursor-pointer"
                onClick={() => setThemeOpen((open) => !open)}
                data-theme-toggle="1"
                aria-label={tr("Theme & colors")}
                title={tr("Theme & colors")}
                aria-expanded={themeOpen}
              >
                <Palette className="h-4 w-4" />
              </button>
              {themeOpen && (
                <div
                  className="admin-theme-panel fixed z-[85] rounded-[20px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 shadow-[0_18px_40px_rgba(23,23,28,0.16)]"
                  style={
                    themePos
                      ? { top: themePos.top, left: themePos.left, width: themePos.width, maxHeight: themePos.maxHeight }
                      : { visibility: "hidden" }
                  }
                >
                  <div className="mb-2 text-xs font-semibold text-[var(--admin-ink)]">
                    {tr("Accent preset")}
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
                    {ACCENT_NAMES[accent] || tr("Custom")} · {accent}
                  </div>
                  <label className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--admin-ink)]">
                    <span>{tr("Custom accent")}</span>
                    <input
                      type="color"
                      value={accent}
                      onChange={(event) => chooseAccent(event.target.value)}
                      className="h-8 w-10 cursor-pointer rounded-md border-0 bg-transparent"
                    />
                  </label>

                  <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">
                    {tr("Sidebar preset")}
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
                    {SIDEBAR_NAMES[sidebarColor] || tr("Custom")} · {sidebarColor}
                  </div>
                  <label className="mt-3 flex items-center justify-between gap-2 text-xs font-semibold text-[var(--admin-ink)]">
                    <span>{tr("Custom sidebar")}</span>
                    <input
                      type="color"
                      value={sidebarColor}
                      onChange={(event) => chooseSidebarColor(event.target.value)}
                      className="h-8 w-10 cursor-pointer rounded-md border-0 bg-transparent"
                    />
                  </label>

                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[var(--admin-ink)]">
                    <span>{tr("Surface style")}</span>
                    <span className="rounded-full bg-[var(--admin-accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-accent-ink)]">
                      {style}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {(
                      [
                        ["light", tr("Light")],
                        ["solid", tr("Solid")],
                        ["glass", tr("Glass")],
                        ["night", tr("Night")],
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
                    {tr("Mode")}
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
                        {option === "light" ? (tr("Light")) : tr("Night")}
                      </button>
                    ))}
                  </div>

                  {style === "glass" && (
                    <label className="mt-3 block text-xs font-semibold text-[var(--admin-ink)]">
                      <span className="flex items-center justify-between">
                        <span>{tr("Glass transparency")}</span>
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
                        aria-label={tr("Glass transparency")}
                      />
                    </label>
                  )}

                  <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">
                    {tr("Sidebar position")}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {allowedRailSides.map((option) => {
                      const label =
                        option === "left"
                          ? tr("Left")
                          : option === "right"
                            ? tr("Right")
                            : option === "top"
                              ? tr("Top")
                              : tr("Bottom");
                      const selected = railEdge === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          data-nav-position={option}
                          className={`admin-theme-mode cursor-pointer ${selected ? "is-selected" : ""}`}
                          aria-pressed={selected}
                          onClick={() => chooseSidebarSide(option)}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 text-xs font-semibold text-[var(--admin-ink)]">
                    {tr("Animations")}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(
                      [
                        [true, tr("On")],
                        [false, tr("Off")],
                      ] as const
                    ).map(([option, label]) => (
                      <button
                        key={label}
                        type="button"
                        className={`admin-theme-mode cursor-pointer ${animationsOn === option ? "is-selected" : ""}`}
                        aria-pressed={animationsOn === option}
                        onClick={() => chooseAnimations(option)}
                      >
                        {animationsOn === option && <Check className="h-3.5 w-3.5" />}
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[var(--admin-ink)]">
                    <span>{tr("Animation quality")}</span>
                    <span className="rounded-full bg-[var(--admin-accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-accent-strong)]">
                      {fx}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {ADMIN_FX_MODES.map((option) => (
                      <button
                        key={option}
                        type="button"
                        className={`admin-theme-mode cursor-pointer ${fxMode === option ? "is-selected" : ""}`}
                        aria-pressed={fxMode === option}
                        onClick={() => chooseFxMode(option)}
                      >
                        {fxMode === option && <Check className="h-3 w-3" />}
                        {option === "auto" ? tr("Auto") : option === "full" ? tr("Full") : option === "balanced" ? tr("Balanced") : tr("Lite")}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {quickAction}

            <LanguageSwitcher variant="admin" />
          </div>
        </header>

        <main ref={mainRef} className={`flex-1 px-4 pt-3 pb-28 sm:px-6 md:pb-8 ${railEdge === "bottom" ? "lg:pb-10" : "lg:pb-8"}`}>
          <AdminModuleTabs
            context={activeContext}
            pathname={pathname}
            search={search}
            isArabic={isArabic}
          />
          <div
            key={`${pathname}?tab=${searchParams.get("tab") ?? ""}&section=${searchParams.get("section") ?? ""}`}
            className={`admin-page-enter ${shellContentIn ? "" : "is-waiting"}`}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav: Dashboard -> Orders -> Products -> Customers -> More */}
      <nav className="admin-bottom-bar fixed z-40 flex items-center rounded-[22px] md:hidden">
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
          aria-label={tr("More")}
          aria-expanded={mobileOpen}
        >
          <Menu className="h-4 w-4" />
          <span>{tr("More")}</span>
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
