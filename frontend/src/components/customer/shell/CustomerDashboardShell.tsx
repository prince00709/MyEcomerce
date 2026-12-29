"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Sun,
  Sunset,
  Ticket,
  X,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { apiClient } from "@/lib/api-client";
import { confirmAction, notifySuccess } from "@/lib/alert";
import { notify } from "@/lib/toast";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AdminThemePopover } from "@/components/admin/shell/AdminThemePopover";
import { PortalUserMenu } from "@/components/admin/shell/PortalUserMenu";
import { LiquidSidebar } from "@/components/admin/shell/LiquidSidebar";
import AdminCardStretchEffect from "@/components/admin/shell/AdminCardStretchEffect";
import { useNavPosition, type NavSide } from "@/hooks/useNavPosition";
import {
  applyFxTier,
  contrastInk,
  getAdminThemeServerSnapshot,
  getAdminThemeSnapshot,
  hydrateAdminTheme,
  isAdminFx,
  subscribeAdminTheme,
  type AdminFx,
  type AdminFxMode,
} from "@/config/admin-theme";
import {
  filterCustomerModules,
  isCustomerTabActive,
  resolveCustomerNavContext,
  type CustomerNavModule,
  type CustomerNavTab,
} from "@/config/customer-nav-registry";
import type { ApiResponse } from "@/types";
import { currentLocale, intlLocale, tr } from "@/lib/i18n";

function greetingForHour(hour: number) {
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

/** Sidebar brand leaf — mirrors AdminRailBrand so color updates don't re-render the shell. */
const CustomerRailBrand = React.memo(function CustomerRailBrand({
  expanded,
  siteName,
  logoDark,
  logoWhite,
  favicon,
}: {
  expanded: boolean;
  siteName: string;
  logoDark: string;
  logoWhite: string;
  favicon: string;
}) {
  const usesDarkInk = useSyncExternalStore(
    subscribeAdminTheme,
    () => contrastInk(getAdminThemeSnapshot().sidebarColor) === "#17171C",
    () => contrastInk(getAdminThemeServerSnapshot().sidebarColor) === "#17171C"
  );
  const src = expanded ? (usesDarkInk ? logoDark : logoWhite) : favicon;
  return (
    <Link
      href="/customer/dashboard"
      className="admin-rail-brand cursor-pointer"
      aria-label={siteName}
      title={siteName}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={siteName}
        className={expanded ? "admin-rail-brand-logo" : "admin-rail-brand-favicon"}
      />
    </Link>
  );
});

/** Executive live clock & greeting — matches AdminGreeting identically and pauses when tab hidden. */
const CustomerGreeting = React.memo(function CustomerGreeting({
  isArabic,
  userName,
  breadcrumb,
}: {
  isArabic: boolean;
  userName: string;
  breadcrumb?: string;
}) {
  const [clock, setClock] = useState<{
    label: string;
    time: string;
    greetingPrefix: string;
    customerName: string;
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
        greetingPrefix: greetingForHour(hour),
        customerName: userName || tr("Customer"),
        hour,
      });
    };
    let timer: number | null = null;
    const start = () => {
      if (timer !== null) return;
      updateClock();
      timer = window.setInterval(updateClock, 1000);
    };
    const stop = () => {
      if (timer === null) return;
      window.clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    if (!document.hidden) start();
    else updateClock();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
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
            {breadcrumb && (
              <>
                <span aria-hidden="true" className="hidden opacity-45 sm:inline">•</span>
                <span className="hidden font-mono text-[11px] font-semibold tracking-tight opacity-75 sm:inline">
                  {breadcrumb}
                </span>
              </>
            )}
          </>
        ) : (
          <span>{"\u00a0"}</span>
        )}
      </div>
      <h1 className="mt-0.5 truncate text-xl font-bold tracking-tight text-[var(--admin-ink)] sm:text-2xl">
        {clock ? (
          <>
            <span className="admin-greeting-word">{clock.greetingPrefix},</span>{" "}
            <span
              className="admin-greeting-word admin-greeting-name-shimmer font-bold"
              style={{ animationDelay: "0.45s" }}
            >
              {clock.customerName}
            </span>
          </>
        ) : (
          "\u00a0"
        )}
      </h1>
    </div>
  );
});

/** Single module button on the rail — mirrors AdminRailItem identically (icons-only collapsed, pill expanded). */
function CustomerRailItem({
  mod,
  index,
  expanded,
  horizontal,
  active,
  hovered,
  badgeCount,
  reduceMotion,
  setItemRef,
  onEnter,
  onMove,
  onLeave,
  onFocus,
  onToggle,
  onNavigate,
}: {
  mod: CustomerNavModule;
  index: number;
  expanded: boolean;
  horizontal: boolean;
  active: boolean;
  hovered: boolean;
  badgeCount: number;
  reduceMotion: boolean | null;
  setItemRef: (id: string, node: HTMLElement | null) => void;
  onEnter: (mod: CustomerNavModule, target: HTMLElement) => void;
  onMove?: (mod: CustomerNavModule, target: HTMLElement) => void;
  onLeave: () => void;
  onFocus: (mod: CustomerNavModule, target: HTMLElement) => void;
  onToggle: (mod: CustomerNavModule, target: HTMLElement) => void;
  onNavigate: () => void;
}) {
  const pointerTypeRef = useRef<string>("mouse");
  const hasPages = mod.tabs.length > 0;
  const Icon = mod.icon;
  const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);

  const className = `admin-nav-item admin-menu-hit relative flex cursor-pointer items-center text-start ${
    horizontal
      ? expanded
        ? "h-16 min-w-[68px] flex-col justify-center gap-0.5 rounded-2xl px-2"
        : "h-10 w-10 justify-center rounded-full px-0"
      : `w-full gap-2 rounded-full py-0.5 ${expanded ? "justify-start px-1.5" : "justify-center px-0"}`
  } ${
    active
      ? expanded || horizontal
        ? "is-active bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
        : "is-active text-[var(--admin-accent-ink)]"
      : "text-white/80"
  } ${hovered ? "is-hover" : ""}`;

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
            horizontal
              ? "h-8 w-8 [&_svg]:h-[18px] [&_svg]:w-[18px]"
              : expanded
                ? "h-9 w-9"
                : "h-11 w-11 [&_svg]:h-[19px] [&_svg]:w-[19px]"
          } ${active ? "text-[var(--admin-accent-ink)]" : "text-white/80"}`}
        >
          <Icon className="h-[18px] w-[18px]" />
          {!expanded && badgeCount > 0 && (
            <span className="pointer-events-none absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--admin-warn)] px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-[var(--admin-dark)] tabular-nums">
              {badgeLabel}
            </span>
          )}
        </span>
        {expanded && (
          <span
            className={`admin-rail-label relative z-10 truncate font-semibold ${
              horizontal ? "max-w-[92px] whitespace-nowrap text-center text-[11px] leading-none" : "text-xs"
            }`}
          >
            {tr(mod.label)}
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

/** Floating dark module sub-tab bar matching AdminModuleTabs identically. */
function CustomerModuleTabs({
  mod,
  pathname,
  unreadNotifs,
}: {
  mod: CustomerNavModule;
  pathname: string;
  unreadNotifs: number;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [indicator, setIndicator] = useState({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
  });

  const activeTabId = useMemo(
    () => mod.tabs.find((t) => isCustomerTabActive(t, pathname))?.id || mod.tabs[0]?.id || "",
    [mod.tabs, pathname]
  );

  useLayoutEffect(() => {
    let alive = true;
    let rafId = 0;
    const measure = () => {
      const bar = barRef.current;
      const node = tabRefs.current[activeTabId];
      if (!bar || !node) {
        setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const barRect = bar.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      const scroller = scrollerRef.current;
      const view = scroller?.getBoundingClientRect() ?? null;

      const left = nodeRect.left - barRect.left;
      const top = nodeRect.top - barRect.top;
      const width = nodeRect.width;
      const height = nodeRect.height;

      if (scroller && view) {
        if (nodeRect.left < view.left + 8) {
          scroller.scrollBy({ left: nodeRect.left - view.left - 16, behavior: "auto" });
        } else if (nodeRect.right > view.right - 8) {
          scroller.scrollBy({ left: nodeRect.right - view.right + 16, behavior: "auto" });
        }
      }
      setIndicator((prev) =>
        Math.abs(prev.left - left) < 0.5 &&
        Math.abs(prev.top - top) < 0.5 &&
        Math.abs(prev.width - width) < 0.5 &&
        Math.abs(prev.height - height) < 0.5 &&
        prev.visible
          ? prev
          : { left, top, width, height, visible: true }
      );
    };
    const schedule = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (alive) measure();
      });
    };
    measure();
    const ro = new ResizeObserver(schedule);
    if (barRef.current) ro.observe(barRef.current);
    window.addEventListener("resize", schedule, { passive: true });
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (alive) schedule();
      });
    }
    return () => {
      alive = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [activeTabId, mod.tabs, pathname]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent) => {
      if (scroller.scrollWidth <= scroller.clientWidth + 1) return;
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (!delta) return;
      event.preventDefault();
      scroller.scrollLeft += delta;
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, []);

  if (mod.tabs.length <= 1) return null;

  return (
    <div
      className="admin-module-tabs mb-5 flex flex-col gap-2.5 print:hidden"
      role="navigation"
      aria-label={tr(mod.label)}
    >
      <div className="flex min-w-0 max-w-full items-center gap-2">
        <div ref={scrollerRef} className="admin-module-tabs-scroller">
          <div
            ref={barRef}
            className="admin-floating-tabbar relative inline-flex w-max flex-nowrap items-center gap-1 rounded-[22px] p-1.5"
          >
            {indicator.visible && (
              <div
                className="admin-floating-indicator pointer-events-none absolute rounded-[16px]"
                style={{
                  left: 0,
                  top: 0,
                  width: indicator.width,
                  height: indicator.height,
                  transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
                }}
                aria-hidden
              />
            )}
            {mod.tabs.map((tab) => {
              const TabIcon = tab.icon;
              const active = tab.id === activeTabId;
              const tabBadge = tab.id === "notifications" && unreadNotifs > 0 ? unreadNotifs : 0;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  ref={(node) => {
                    tabRefs.current[tab.id] = node;
                  }}
                  aria-current={active ? "page" : undefined}
                  className={`admin-floating-tab relative z-10 inline-flex items-center gap-2 rounded-[16px] px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                    active ? "is-active" : ""
                  }`}
                >
                  <span className="admin-floating-tab-ico flex items-center">
                    <TabIcon className="h-3.5 w-3.5" />
                  </span>
                  <span>{tr(tab.label)}</span>
                  {tabBadge > 0 && (
                    <span className="admin-floating-tab-badge rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                      {tabBadge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface FlyoutState {
  mod: CustomerNavModule;
  anchor: { top: number; bottom: number; left: number; right: number };
  width: number;
  maxHeight: number;
  top: number;
  left: number;
}

export function CustomerDashboardShell({ children }: { children: React.ReactNode }) {
  const { user, bootstrap, isLoading: authLoading, isLoggingOut, isArabic, isModuleEnabled, logout } = useApp();
  const cartCount = useCartStore((s) => s.cart?.count ?? s.cart?.items?.length ?? 0);
  const pathname = usePathname() || "/customer/dashboard";
  const router = useRouter();
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotion();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefreshData = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      window.setTimeout(() => setRefreshing(false), 450);
    }
  };

  const { side: railEdge, allowed: allowedRailSides, setSide: setRailSide } = useNavPosition(isArabic);
  const railHorizontal = railEdge === "top" || railEdge === "bottom";
  const railOnRight = railEdge === "right";
  const reverseRail = !railHorizontal && railOnRight !== isArabic;

  const [pinned, setPinned] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearch, setMobileSearch] = useState("");
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [flyout, setFlyout] = useState<FlyoutState | null>(null);
  const [tooltip, setTooltip] = useState<{ label: string; top: number; left: number } | null>(null);
  const [animationsOn, setAnimationsOn] = useState(true);
  const [fxMode, setFxMode] = useState<AdminFxMode>("auto");
  const [fx, setFx] = useState<AdminFx>("full");
  const [prefsReady, setPrefsReady] = useState(false);

  const railRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const lastIndicatorSizeRef = useRef<number>(-1);
  const prevRailExpandRef = useRef<{ expanded: boolean; pinned: boolean } | null>(null);
  const railAnimatingRef = useRef(false);
  const asideRef = useRef<HTMLElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const flyoutCloseTimerRef = useRef<number | null>(null);
  const railOverlayGuardRef = useRef(0);
  const blockedRailHoverRef = useRef<string | null>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const navSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [indicator, setIndicator] = useState({ top: 8, left: 18, size: 32, visible: true });

  const wantsWide = pinned || searchOpen || Boolean(navSearch.trim());
  const expanded = showLabels;
  const motionAllowed = animationsOn && reduceMotion !== true;

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => navSearchInputRef.current?.focus(), 140);
    return () => window.clearTimeout(id);
  }, [searchOpen]);

  useEffect(() => {
    if (wantsWide) {
      const timer = window.setTimeout(() => setShowLabels(true), reduceMotion ? 0 : 100);
      return () => window.clearTimeout(timer);
    }
    setShowLabels(false);
  }, [wantsWide, reduceMotion]);

  const cancelFlyoutClose = useCallback(() => {
    if (flyoutCloseTimerRef.current !== null) {
      window.clearTimeout(flyoutCloseTimerRef.current);
      flyoutCloseTimerRef.current = null;
    }
  }, []);

  const scheduleFlyoutClose = useCallback(() => {
    if (flyoutCloseTimerRef.current !== null) return;
    flyoutCloseTimerRef.current = window.setTimeout(() => {
      flyoutCloseTimerRef.current = null;
      setFlyout(null);
    }, 220);
  }, []);

  useEffect(() => () => cancelFlyoutClose(), [cancelFlyoutClose]);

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
  }, [cancelFlyoutClose]);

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
  }, [cancelFlyoutClose]);

  // Pause CSS ambient animations while tab is hidden
  useEffect(() => {
    const syncHidden = () => {
      const portal = document.querySelector(".admin-portal");
      if (!portal) return;
      if (document.hidden) portal.setAttribute("data-tab-hidden", "true");
      else portal.removeAttribute("data-tab-hidden");
    };
    syncHidden();
    document.addEventListener("visibilitychange", syncHidden);
    return () => {
      document.removeEventListener("visibilitychange", syncHidden);
      document.querySelector(".admin-portal")?.removeAttribute("data-tab-hidden");
    };
  }, []);

  useLayoutEffect(() => {
    try {
      setAnimationsOn(window.localStorage.getItem("admin-motion") !== "0");
    } catch {
      // ignore
    }
    setPrefsReady(true);
  }, []);

  // Hydrate persisted pin & theme
  useEffect(() => {
    try {
      const storedPin = window.localStorage.getItem("customer-sidebar-pinned");
      if (storedPin === "1") {
        setPinned(true);
        setShowLabels(true);
      }
      const rawMode = window.localStorage.getItem("admin-fx-mode");
      const mode: AdminFxMode =
        rawMode === "full" || rawMode === "balanced" || rawMode === "lite" ? rawMode : "auto";
      setFxMode(mode);
      const storedFx = window.localStorage.getItem("admin-fx-v2");
      const initialFx: AdminFx =
        mode !== "auto" ? mode : isAdminFx(storedFx) ? storedFx : "full";
      setFx(initialFx);
      applyFxTier(initialFx);
    } catch {
      // ignore
    }
    let storedPageBg: string | null = null;
    try {
      storedPageBg = window.localStorage.getItem("admin-page-bg");
    } catch {
      storedPageBg = null;
    }
    const fallbackPageBg = bootstrap?.site?.page_bg_color;
    hydrateAdminTheme(
      storedPageBg === null && fallbackPageBg ? { page_bg_color: fallbackPageBg } : undefined,
      user?.id
    );

    const previousGutter = document.documentElement.style.scrollbarGutter;
    document.documentElement.style.scrollbarGutter = "stable";
    return () => {
      document.documentElement.style.scrollbarGutter = previousGutter;
    };
  }, [user?.id, bootstrap?.site?.page_bg_color]);

  // Sync attributes onto .admin-portal & html
  useLayoutEffect(() => {
    const portal = document.querySelector(".admin-portal");
    const motionOff = !animationsOn || reduceMotion === true;
    portal?.setAttribute("data-admin-motion", motionOff ? "off" : "on");
    document.documentElement.setAttribute("data-admin-motion", motionOff ? "off" : "on");
    portal?.setAttribute("data-rail-side", railEdge);
    document.documentElement.setAttribute("data-rail-side", railEdge);
  }, [animationsOn, railEdge, reduceMotion]);

  // Auth & role guard: Admins/Staff cannot enter Customer Panel directly (must use Impersonation)
  useEffect(() => {
    if (authLoading || isLoggingOut) return;
    if (!user) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }
    if (["admin", "staff"].includes(user.user_type)) {
      notify.warning(tr("Admin accounts cannot access the Customer Panel. Use Customer Impersonation from Admin → Customers."));
      router.replace("/admin/dashboard");
    }
  }, [authLoading, isLoggingOut, user, router, pathname]);

  // Close overlays on route change
  useEffect(() => {
    cancelFlyoutClose();
    setFlyout(null);
    setTooltip(null);
    setMobileOpen(false);
  }, [pathname, cancelFlyoutClose]);

  // Unread notifications badge
  const { data: notifList = [] } = useQuery({
    queryKey: ["customer-notifications-badge"],
    enabled: Boolean(user),
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const r = await apiClient.get<ApiResponse<Array<{ read_at?: string | null }>>>("/customer/notifications");
        return r.data.data || [];
      } catch {
        return [];
      }
    },
  });
  const unreadNotifs = useMemo(() => notifList.filter((n) => !n.read_at).length, [notifList]);

  const visibleModules = useMemo(() => filterCustomerModules(isModuleEnabled), [isModuleEnabled]);
  const { activeModule } = useMemo(
    () => resolveCustomerNavContext(pathname, visibleModules),
    [pathname, visibleModules]
  );
  const activeRailId = activeModule.id;

  const searchResults = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ href: string; label: string; group: string }> = [];
    for (const mod of visibleModules) {
      if (tr(mod.label).toLowerCase().includes(q) || mod.label.toLowerCase().includes(q)) {
        hits.push({ href: mod.href, label: tr(mod.label), group: tr("Module") });
      }
      for (const tab of mod.tabs) {
        if (
          tr(tab.label).toLowerCase().includes(q) ||
          tab.label.toLowerCase().includes(q) ||
          tab.href.toLowerCase().includes(q)
        ) {
          hits.push({
            href: tab.href,
            label: tr(tab.label),
            group: tr(mod.label),
          });
        }
      }
    }
    return hits.slice(0, 12);
  }, [visibleModules, navSearch]);

  // Measure active goo indicator on collapsed vertical rail
  useLayoutEffect(() => {
    const prevExpand = prevRailExpandRef.current;
    const isRailResizing = Boolean(
      prevExpand && (prevExpand.expanded !== expanded || prevExpand.pinned !== pinned)
    );
    prevRailExpandRef.current = { expanded, pinned };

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
        blob.style.transform = `translate3d(${next.left}px, ${next.top}px, 0)`;
        if (lastIndicatorSizeRef.current !== next.size) {
          blob.style.width = `${next.size}px`;
          blob.style.height = `${next.size}px`;
          lastIndicatorSizeRef.current = next.size;
        }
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
    window.addEventListener("resize", onResize, { passive: true });
    const observer = new ResizeObserver(onResize);
    if (rail) observer.observe(rail);
    if (node) observer.observe(node);

    let frame = 0;
    if (isRailResizing) {
      const started = performance.now();
      railAnimatingRef.current = true;
      const follow = (now: number) => {
        measure(false);
        if (now - started < 480) {
          frame = window.requestAnimationFrame(follow);
          return;
        }
        railAnimatingRef.current = false;
        measure(true);
      };
      frame = window.requestAnimationFrame(follow);
    }
    return () => {
      railAnimatingRef.current = false;
      rail?.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [activeRailId, expanded, visibleModules, pinned, isArabic, railEdge]);

  // Dynamic ResizeObserver placement for portaled flyout (Left, Right, Top, Bottom!)
  useLayoutEffect(() => {
    if (!flyout || !flyoutRef.current || isMobileViewport) return;
    const place = () => {
      const node = flyoutRef.current;
      if (!node) return;
      const width = Math.min(flyout.width, Math.max(120, window.innerWidth - 24));
      const head = node.querySelector<HTMLElement>(".admin-flyout-head");
      const scrollBody = node.querySelector<HTMLElement>(".admin-flyout-scroll");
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

  // Close flyout when mouse moves away from rail item & flyout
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
      if (target instanceof Element && target.closest(".admin-nav-item")) return;
      scheduleFlyoutClose();
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, [flyout, isMobileViewport, cancelFlyoutClose, scheduleFlyoutClose]);

  // Close flyout on outside click, Escape, window blur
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
  }, [flyout, cancelFlyoutClose]);

  const setSidebarPinned = (next: boolean) => {
    setPinned(next);
    try {
      window.localStorage.setItem("customer-sidebar-pinned", next ? "1" : "0");
    } catch {
      // ignore
    }
    if (!next) {
      setSearchOpen(false);
      setNavSearch("");
    }
  };

  const dismissRailOverlays = () => {
    cancelFlyoutClose();
    blockedRailHoverRef.current = null;
    setFlyout(null);
    setTooltip(null);
  };

  const railOverlaysBlocked = () =>
    performance.now() < railOverlayGuardRef.current ||
    Boolean(asideRef.current?.querySelector(".admin-rail-toggle:hover"));

  const toggleRail = () => {
    dismissRailOverlays();
    railOverlayGuardRef.current = performance.now() + (motionAllowed ? 450 : 100);
    if (wantsWide) setSidebarPinned(false);
    else setSidebarPinned(true);
  };

  const chooseSidebarSide = useCallback(
    (next: NavSide) => {
      setRailSide(next);
      cancelFlyoutClose();
      setFlyout(null);
      setTooltip(null);
    },
    [setRailSide, cancelFlyoutClose]
  );

  const chooseAnimations = useCallback((next: boolean) => {
    setAnimationsOn(next);
    try {
      window.localStorage.setItem("admin-motion", next ? "1" : "0");
    } catch {
      // ignore
    }
    const portal = document.querySelector(".admin-portal");
    const motionOff = !next || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    portal?.setAttribute("data-admin-motion", motionOff ? "off" : "on");
    document.documentElement.setAttribute("data-admin-motion", motionOff ? "off" : "on");
  }, []);

  const chooseFxMode = useCallback((nextMode: AdminFxMode) => {
    setFxMode(nextMode);
    try {
      window.localStorage.setItem("admin-fx-mode", nextMode);
      if (nextMode === "auto") {
        window.localStorage.removeItem("admin-fx-v2");
      }
    } catch {
      // ignore
    }
    const resolved: AdminFx = nextMode === "auto" ? "full" : nextMode;
    setFx(resolved);
    applyFxTier(resolved);
  }, []);

  const handleLogout = async () => {
    const ok = await confirmAction({
      title: tr("Sign out of your account?"),
      text: tr("You can sign back in anytime to view your orders and rewards."),
      confirmButtonText: tr("Sign Out"),
      icon: "question",
    });
    if (!ok) return;
    await logout("/login");
  };

  const openFlyout = (mod: CustomerNavModule, target: HTMLElement) => {
    if (railOverlaysBlocked()) return;
    cancelFlyoutClose();
    if (mod.tabs.length === 0 || window.innerWidth < 768) {
      setFlyout(null);
      return;
    }
    const rect = target.getBoundingClientRect();
    const toggle = document.querySelector(".admin-rail-toggle")?.getBoundingClientRect();
    const width = Math.min(280, Math.max(120, window.innerWidth - 24));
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

  const toggleFlyout = (mod: CustomerNavModule, target: HTMLElement) => {
    if (window.innerWidth < 768) return;
    cancelFlyoutClose();
    if (flyout?.mod.id === mod.id) {
      setFlyout(null);
      return;
    }
    openFlyout(mod, target);
  };

  const enterRailItem = (mod: CustomerNavModule, target: HTMLElement) => {
    cancelFlyoutClose();
    if (railOverlaysBlocked()) {
      blockedRailHoverRef.current = mod.id;
      return;
    }
    blockedRailHoverRef.current = null;
    if (mod.tabs.length > 0) {
      openFlyout(mod, target);
      return;
    }
    setFlyout(null);
    if (!expanded) {
      const rect = target.getBoundingClientRect();
      const toggle = document.querySelector(".admin-rail-toggle")?.getBoundingClientRect();
      if (railHorizontal) {
        const railBox = document.querySelector(".admin-rail-stretch")?.getBoundingClientRect();
        const top =
          railEdge === "bottom" ? (railBox?.top ?? rect.top) - 34 : (railBox?.bottom ?? rect.bottom) + 8;
        setTooltip({ label: tr(mod.label), top, left: Math.max(12, rect.left) });
      } else {
        const left = railOnRight
          ? Math.max(12, Math.min(rect.left, toggle?.left ?? rect.left) - 148)
          : Math.max(rect.right, toggle?.right ?? rect.right) + 12;
        setTooltip({ label: tr(mod.label), top: rect.top + rect.height / 2, left });
      }
    }
  };

  const filteredMobileModules = useMemo(() => {
    const q = mobileSearch.trim().toLowerCase();
    if (!q) return visibleModules;
    return visibleModules
      .map((mod) => ({
        ...mod,
        tabs: mod.tabs.filter(
          (tab) =>
            tr(tab.label).toLowerCase().includes(q) ||
            tab.label.toLowerCase().includes(q) ||
            tr(mod.label).toLowerCase().includes(q)
        ),
      }))
      .filter((mod) => mod.tabs.length > 0);
  }, [visibleModules, mobileSearch]);

  if (!prefsReady || authLoading || !user || ["admin", "staff"].includes(user.user_type)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--admin-bg)]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--admin-dark)] border-t-transparent" />
      </div>
    );
  }

  const railWidth = wantsWide ? 240 : 76;
  const railHeight = wantsWide ? 72 : 48;
  const menuSearchPlaceholder = tr("Search account pages...");
  const logoDarkSrc = bootstrap?.site?.logo || "/images/ecomercenext-logo.png";
  const logoWhiteSrc = bootstrap?.site?.logo_white || "/images/ecomercenext-logo-white.png";
  const faviconSrc = bootstrap?.site?.favicon || bootstrap?.site?.logo || "/images/ecomercenext-logo.png";
  const initials = (user.name || "CU")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "CU";

  const railToggle = (
    <button
      type="button"
      className={`admin-rail-toggle flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] ${
        railHorizontal
          ? "is-rail-toggle-horizontal relative h-8 w-8"
          : "absolute top-1/2 h-9 w-9 -translate-y-1/2 shadow-[0_10px_24px_rgba(23,23,28,0.16)]"
      }`}
      style={railHorizontal ? undefined : railOnRight ? { left: -16 } : { right: -16 }}
      onClick={toggleRail}
      onPointerEnter={dismissRailOverlays}
      onMouseEnter={dismissRailOverlays}
      onPointerDown={dismissRailOverlays}
      onFocus={dismissRailOverlays}
      title={wantsWide ? tr("Collapse labels") : tr("Expand labels")}
      aria-label={wantsWide ? tr("Collapse labels") : tr("Expand labels")}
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
        <div
          className={`flex items-center justify-center ${
            railHorizontal ? "shrink-0 px-1" : `pt-3 pb-1 ${expanded ? "px-3" : "px-2"}`
          }`}
        >
          <CustomerRailBrand
            expanded={expanded}
            siteName={bootstrap?.site?.name || "ecomerceNext"}
            logoDark={logoDarkSrc}
            logoWhite={logoWhiteSrc}
            favicon={faviconSrc}
          />
        </div>

        <div className={railHorizontal ? "flex shrink-0 items-center px-1" : "px-3 pb-1"}>
          <AnimatePresence mode="wait" initial={false}>
            {expanded ? (
              <motion.div
                key="cust-rail-search-expanded"
                initial={reduceMotion ? false : { opacity: 0, scaleX: 0.78 }}
                animate={{ opacity: 1, scaleX: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, scaleX: 0.82 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                style={{ transformOrigin: isArabic ? "right center" : "left center" }}
                className="relative"
              >
                <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-white/50">
                  <Search className="h-3.5 w-3.5" />
                </span>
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
                  className={`h-9 rounded-full border border-white/15 bg-white/10 ps-8 pe-8 text-xs text-white placeholder:text-white/45 transition-colors duration-200 focus:border-[var(--admin-accent)] focus:bg-white/15 focus:outline-none ${
                    railHorizontal ? "w-44" : "w-full"
                  }`}
                />
                {(navSearch || searchOpen) && (
                  <button
                    type="button"
                    onClick={() => {
                      setNavSearch("");
                      setSearchOpen(false);
                    }}
                    className="absolute end-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
                    aria-label={tr("Close search")}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </motion.div>
            ) : (
              <motion.button
                key="cust-rail-search-collapsed"
                type="button"
                initial={reduceMotion ? false : { opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, scale: 0.85 }}
                whileHover={reduceMotion ? undefined : { scale: 1.1 }}
                whileTap={reduceMotion ? undefined : { scale: 0.94 }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-[var(--admin-accent)] hover:text-[var(--admin-accent-ink)] ${
                  railHorizontal ? "" : "mx-auto mb-1"
                }`}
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

      <div
        ref={railRef}
        className={`admin-nav-scroll relative flex min-h-0 ${
          railHorizontal
            ? "flex-row items-center justify-center overflow-x-auto overflow-y-hidden px-2"
            : "flex-1 flex-col overflow-y-auto px-5 py-3"
        }`}
      >
        {!railHorizontal && !expanded && indicator.visible && (
          <div className="admin-rail-goo pointer-events-none absolute start-0 top-0 h-full w-full">
            <motion.div
              ref={indicatorRef}
              className="absolute left-0 top-0 rounded-full bg-[var(--admin-accent)]"
              initial={false}
              animate={{ x: indicator.left, y: indicator.top }}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 28 }}
              style={{ width: indicator.size, height: indicator.size }}
            />
          </div>
        )}

        {expanded && searchResults.length > 0 ? (
          <div className={`relative z-10 ${railHorizontal ? "flex items-center justify-center gap-1" : "space-y-1"}`}>
            {searchResults.map((hit) => (
              <Link
                key={hit.href + hit.label}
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
            ))}
          </div>
        ) : (
          <div
            className={`relative z-10 ${
              railHorizontal
                ? "flex flex-row items-center justify-center gap-1.5"
                : "my-auto flex flex-col gap-[clamp(6px,1.5vh,18px)]"
            }`}
          >
            {visibleModules.map((mod, index) => (
              <CustomerRailItem
                key={mod.id}
                mod={mod}
                index={index}
                expanded={expanded}
                horizontal={railHorizontal}
                active={mod.id === activeRailId}
                hovered={flyout?.mod.id === mod.id}
                badgeCount={mod.id === "overview" ? unreadNotifs : 0}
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
                  setTooltip(null);
                  scheduleFlyoutClose();
                }}
                onFocus={(m, target) => {
                  if (m.tabs.length > 0) openFlyout(m, target);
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

      {/* Footer / End: User Avatar + Storefront + Logout + Horizontal Toggle */}
      <div className={railHorizontal ? "admin-rail-end" : "contents"}>
        <div
          className={
            railHorizontal
              ? "flex shrink-0 items-center gap-1.5 px-1"
              : `pb-3 pt-1 ${expanded ? "px-2" : "flex flex-col items-center px-0"}`
          }
        >
          <Link
            href="/customer/profile"
            className={
              railHorizontal
                ? "flex items-center gap-1.5"
                : `mb-2 flex items-center justify-center gap-2 ${expanded ? "px-1" : ""}`
            }
            title={user.name}
          >
            <div
              className={`flex items-center justify-center rounded-full bg-[var(--admin-accent)] font-black text-[var(--admin-accent-ink)] ${
                railHorizontal ? "h-8 w-8 text-[10px]" : "h-10 w-10 text-[11px]"
              }`}
            >
              {initials}
            </div>
            {expanded && !railHorizontal && (
              <div className="min-w-0 text-xs leading-tight text-white">
                <div className="truncate font-semibold">{user.name}</div>
                <div className="text-white/55">{tr("Customer")}</div>
              </div>
            )}
          </Link>
          <div
            className={
              railHorizontal || expanded
                ? "flex items-center justify-between gap-1"
                : "flex flex-col items-center gap-0.5"
            }
          >
            <Link
              href="/"
              className={`admin-nav-item admin-menu-hit flex cursor-pointer items-center justify-center rounded-full text-white/80 ${
                railHorizontal ? "h-8 w-8" : expanded ? "h-9 flex-1" : "h-8 w-8"
              }`}
              title={tr("View Storefront")}
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className={`admin-nav-item admin-menu-hit flex cursor-pointer items-center justify-center rounded-full text-white/80 ${
                railHorizontal ? "h-8 w-8" : expanded ? "h-9 flex-1" : "h-8 w-8"
              }`}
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

  // Mobile floating bottom bar items
  const bottomItems = [
    { id: "overview", href: "/customer/dashboard", label: tr("Dashboard"), icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "orders", href: "/customer/orders", label: tr("Orders"), icon: <Package className="h-4 w-4" /> },
    { id: "collections", href: "/customer/wishlist", label: tr("Collections"), icon: <Heart className="h-4 w-4" /> },
    { id: "rewards", href: "/customer/coupons", label: tr("Rewards"), icon: <Ticket className="h-4 w-4" /> },
  ];
  const moreActive = mobileOpen || !bottomItems.some((item) => item.id === activeModule.id);

  // Group tabs cleanly for flyout
  const groupTabs = (tabs: CustomerNavTab[], fallback: string) => {
    const groups: Array<{ label: string; tabs: CustomerNavTab[] }> = [];
    for (const tab of tabs) {
      const gLabel = tab.groupLabel || fallback.toUpperCase();
      const existing = groups.find((g) => g.label === gLabel);
      if (existing) existing.tabs.push(tab);
      else groups.push({ label: gLabel, tabs: [tab] });
    }
    return groups;
  };

  return (
    <div
      className={`admin-shell-root flex min-h-screen bg-[var(--admin-bg)] ${
        railHorizontal
          ? railEdge === "bottom"
            ? "flex-col-reverse"
            : "flex-col"
          : reverseRail
            ? "flex-row-reverse"
            : ""
      }`}
      data-rail-side={railEdge}
    >
      {/* ======================== STICKY 4-SIDE ADMIN-IDENTICAL RAIL ======================== */}
      <aside
        ref={asideRef}
        className={`admin-rail-stretch hidden shrink-0 md:block z-30 ${
          railHorizontal ? "relative w-full p-2" : "sticky p-3"
        }`}
        data-rail-edge={railEdge}
        data-rail-side={railEdge}
        style={
          railHorizontal
            ? {
                height: `calc(${railHeight + 16}px + env(safe-area-inset-${railEdge}, 0px))`,
              }
            : {
                width: railWidth + 24,
                top: "var(--impersonation-bar-h, 0px)",
                height: "calc(100dvh - var(--impersonation-bar-h, 0px))",
              }
        }
      >
        <div className={`admin-rail-shell relative ${railHorizontal ? "h-full w-full" : "h-full"}`}>
          {railHorizontal ? (
            <div
              className={`admin-rail-glass admin-rail-horizontal relative h-full w-full${
                expanded ? " is-rail-expanded" : ""
              }`}
            >
              <div className="admin-rail-inner relative z-10 flex h-full w-full flex-row items-center overflow-x-hidden rounded-[22px]">
                {RailBody}
              </div>
            </div>
          ) : (
            <LiquidSidebar width={railWidth} expanded={expanded} bulgeLeft={railOnRight}>
              {RailBody}
            </LiquidSidebar>
          )}
          {!railHorizontal && railToggle}
        </div>
      </aside>

      {/* ======================== PORTALED HOVER FLYOUT ======================== */}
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
                {React.createElement(flyout.mod.icon, { className: "h-4 w-4" })}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold leading-tight text-[var(--admin-ink)]">
                  {tr(flyout.mod.label)}
                </div>
                <div className="mt-0.5 text-[10.5px] font-medium text-[var(--admin-muted)]">
                  {flyout.mod.tabs.length === 1
                    ? tr("1 page")
                    : tr("{children} pages", { children: flyout.mod.tabs.length })}
                </div>
              </div>
            </div>
            <div className="admin-flyout-scroll px-2 pb-2">
              {groupTabs(flyout.mod.tabs, flyout.mod.label).map((group) => (
                <div key={group.label} className="mb-1.5 last:mb-0">
                  <div className="admin-flyout-group">{tr(group.label)}</div>
                  <div className="space-y-0.5">
                    {group.tabs.map((tab) => {
                      const TabIcon = tab.icon;
                      const active = isCustomerTabActive(tab, pathname);
                      return (
                        <Link
                          key={tab.id}
                          href={tab.href}
                          className={`admin-flyout-link${active ? " is-active" : ""}`}
                          onClick={() => {
                            cancelFlyoutClose();
                            setFlyout(null);
                          }}
                        >
                          <span className="admin-flyout-ic">
                            <TabIcon className="h-[15px] w-[15px]" />
                          </span>
                          <span className="min-w-0 flex-1 truncate">{tr(tab.label)}</span>
                          {tab.id === "notifications" && unreadNotifs > 0 && (
                            <span className="rounded-full bg-[var(--admin-warn)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                              {unreadNotifs}
                            </span>
                          )}
                          {active && <span className="admin-flyout-active-dot" aria-hidden />}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>,
          overlayHost()
        )}

      {/* Collapsed Rail Tooltip Portal */}
      {typeof document !== "undefined" &&
        tooltip &&
        !flyout &&
        createPortal(
          <div
            className={`pointer-events-none fixed z-[90] rounded-full bg-[var(--admin-dark)] px-2.5 py-1 text-[11px] font-semibold text-[var(--admin-dark-ink)] ${
              railHorizontal ? "" : "-translate-y-1/2"
            }`}
            style={{ top: tooltip.top, left: tooltip.left }}
          >
            {tooltip.label}
          </div>,
          overlayHost()
        )}

      {/* ======================== FULL-WIDTH CONTENT WORKSPACE ======================== */}
      <div className="admin-shell-content is-in flex min-w-0 flex-1 flex-col">
        <header className="admin-topbar px-4 pt-3.5 pb-2 sm:px-6">
          <div className="admin-topbar-card flex flex-col gap-3 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 shadow-[var(--admin-shadow)] sm:px-5 sm:py-3.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {/* Exact Animated Equalizer Bars */}
                <div aria-hidden="true" className="admin-eq-bars flex h-10 w-7 shrink-0 items-end justify-center gap-[4px] pb-0.5 sm:h-11 sm:w-8 sm:gap-[5px]">
                  <span className="admin-eq-bar" style={{ height: "15px", animationDelay: "0s" }} />
                  <span className="admin-eq-bar" style={{ height: "25px", animationDelay: "0.18s" }} />
                  <span className="admin-eq-bar" style={{ height: "19px", animationDelay: "0.36s" }} />
                  <span className="admin-eq-bar" style={{ height: "27px", animationDelay: "0.52s" }} />
                </div>

                <CustomerGreeting
                  isArabic={isArabic}
                  userName={user.name || tr("Customer")}
                  breadcrumb={`${tr("Customer")} / ${tr(activeModule.label)}`}
                />
              </div>

              <div className="flex shrink-0 items-center gap-1.5 xl:hidden">
                <PortalUserMenu portal="customer" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap xl:justify-end">
              {/* Soft Tinted Quick Search Pill inside Header Card */}
              <div className="relative min-w-0 flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  value={navSearch}
                  onChange={(event) => setNavSearch(event.target.value)}
                  placeholder={tr("Quick search pages...")}
                  className="admin-topbar-input h-10 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-9 pe-4 text-xs font-medium text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] outline-none transition-[border-color,box-shadow] duration-150 focus:border-[var(--admin-accent-border)] sm:w-44 md:w-52 2xl:w-60"
                />
                {searchResults.length > 0 && (
                  <div className="admin-more-popover absolute start-0 top-full z-[90] mt-2 max-h-80 w-72 max-w-[calc(100vw-32px)] overflow-y-auto rounded-2xl p-1.5">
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
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Theme & Colors Popover -> links to /customer/color-presets */}
              <AdminThemePopover
                railEdge={railEdge}
                allowedRailSides={allowedRailSides}
                onChooseSidebarSide={chooseSidebarSide}
                animationsOn={animationsOn}
                onChooseAnimations={chooseAnimations}
                fxMode={fxMode}
                fx={fx}
                onChooseFxMode={chooseFxMode}
                presetsHref="/customer/color-presets"
              />

              {/* Live Refresh Data Button */}
              <button
                type="button"
                onClick={() => void handleRefreshData()}
                disabled={refreshing}
                title={tr("Refresh Data")}
                aria-label={tr("Refresh Data")}
                className="admin-btn inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)] disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              </button>

              {/* Shopping Cart Button */}
              <Link
                href="/cart"
                className="admin-btn relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)]"
                title={tr("Shopping Cart")}
                aria-label={tr("Shopping Cart")}
              >
                <ShoppingCart className="h-4 w-4" />
                {cartCount > 0 && (
                  <span className="admin-accent-badge absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-black leading-none ring-2 ring-[var(--admin-card)] tabular-nums">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                )}
              </Link>

              {/* Notifications Bell Button with Amber Count Pill */}
              <Link
                href="/customer/notifications"
                className="admin-btn relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[var(--admin-shadow)]"
                title={tr("Notifications")}
                aria-label={tr("Notifications")}
              >
                <Bell className="h-4 w-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--admin-warn)] px-1 text-[10px] font-black leading-none text-white ring-2 ring-[var(--admin-card)] tabular-nums">
                    {unreadNotifs > 99 ? "99+" : unreadNotifs}
                  </span>
                )}
              </Link>

              {/* Primary Accent CTA Pill */}
              <Link
                href="/"
                className="admin-btn admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr("Shop Now")}</span>
              </Link>

              <LanguageSwitcher variant="admin" />

              <div className="hidden shrink-0 xl:block">
                <PortalUserMenu portal="customer" />
              </div>
            </div>
          </div>
        </header>

        <main
          className={`flex-1 px-4 pt-3 pb-28 sm:px-6 md:pb-8 ${
            railEdge === "bottom" ? "lg:pb-10" : "lg:pb-8"
          }`}
        >
          <CustomerModuleTabs mod={activeModule} pathname={pathname} unreadNotifs={unreadNotifs} />
          <div key={pathname} className="admin-page-enter min-w-0">
            {children}
          </div>
        </main>
      </div>

      {/* ======================== MOBILE FLOATING BOTTOM BAR (<768px) ======================== */}
      <nav className="admin-bottom-bar fixed z-40 flex items-center rounded-[22px] md:hidden">
        {bottomItems.map((item) => {
          const active = item.id === activeModule.id;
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

      {/* ======================== MOBILE MORE DRAWER SHEET ======================== */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            data-no-modal-fx=""
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[95] flex items-end bg-black/55 backdrop-blur-xs md:hidden"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileOpen(false);
            }}
          >
            <motion.div
              initial={reduceMotion ? false : { y: "100%" }}
              animate={{ y: 0 }}
              exit={reduceMotion ? undefined : { y: "100%" }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="w-full max-h-[84dvh] overflow-y-auto rounded-t-3xl border-t border-[var(--admin-line)] bg-[var(--admin-card)] p-5 pb-8 text-[var(--admin-ink)] shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--admin-accent)] text-xs font-black text-[var(--admin-accent-ink)]">
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--admin-ink)]">{user.name}</p>
                    <p className="truncate text-[11px] text-[var(--admin-muted)]">{tr("Customer Account")}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label={tr("Close menu")}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--admin-line)] text-[var(--admin-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative mb-4">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  value={mobileSearch}
                  onChange={(e) => setMobileSearch(e.target.value)}
                  placeholder={menuSearchPlaceholder}
                  className="h-10 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-9 pe-4 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
                />
              </div>

              <div className="space-y-4">
                {filteredMobileModules.map((mod) => (
                  <div key={mod.id} className="space-y-1.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                      {tr(mod.label)}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {mod.tabs.map((tab) => {
                        const TabIcon = tab.icon;
                        const current = isCustomerTabActive(tab, pathname);
                        return (
                          <Link
                            key={tab.id}
                            href={tab.href}
                            onClick={() => setMobileOpen(false)}
                            className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-[0.97] ${
                              current
                                ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                                : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                            }`}
                          >
                            <TabIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{tr(tab.label)}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-[var(--admin-line)] pt-4">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-xs font-bold text-[var(--admin-ink)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{tr("Storefront")}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void handleLogout();
                  }}
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-bold text-rose-600"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{tr("Sign Out")}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shared Admin Motion Enhancer (GlobalCursor & GlobalSelectEnhancer are mounted once in root layout) */}
      <AdminCardStretchEffect />
    </div>
  );
}
