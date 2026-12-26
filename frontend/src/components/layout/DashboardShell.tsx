"use client";

import React, { useEffect, useMemo, useState } from "react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  LogOut,
  Menu,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { tr } from "@/lib/i18n";

export interface DashboardNavSubItem {
  href: string;
  label: string;
  badge?: string | number;
}

export interface DashboardNavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  badgeTone?: "default" | "danger" | "warning";
  children?: DashboardNavSubItem[];
}

export interface DashboardNavGroup {
  title: string;
  items: DashboardNavItem[];
}

interface DashboardShellProps {
  portalTitle: string;
  portalSubtitle: string;
  allowedRoles: string[];
  navItems?: DashboardNavItem[];
  navGroups?: DashboardNavGroup[];
  showNavSearch?: boolean;
  quickAction?: React.ReactNode;
  children: React.ReactNode;
}

function translateBreadcrumb(value: string) {
  if (!value) return value;
  const direct = tr(value);
  if (direct !== value) return direct;
  const titled = value.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  const translated = tr(titled);
  if (translated !== titled) return translated;
  const sentence = value.charAt(0).toUpperCase() + value.slice(1);
  const sentenceTranslation = tr(sentence);
  return sentenceTranslation !== sentence ? sentenceTranslation : value;
}

function stripQuery(href: string) {
  return href.split("?")[0];
}

export function DashboardShell({
  portalTitle,
  portalSubtitle,
  allowedRoles,
  navItems = [],
  navGroups,
  showNavSearch = false,
  quickAction,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading: isBootstrapping, isArabic, switchLocale, logout } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isBootstrapping) return;
    if (!user) {
      const portal = pathname.startsWith("/admin")
        ? "admin"
        : pathname.startsWith("/seller")
          ? "seller"
          : "customer";
      router.replace(`/login?portal=${portal}&redirect=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!allowedRoles.includes(user.user_type)) {
      if (user.user_type === "admin" || user.user_type === "staff") {
        router.replace("/admin/dashboard");
      } else if (user.user_type === "seller") {
        router.replace("/seller/dashboard");
      } else {
        router.replace("/customer/dashboard");
      }
    }
  }, [user, isBootstrapping, allowedRoles, router, pathname]);

  const rawGroups: DashboardNavGroup[] = useMemo(
    () => (navGroups && navGroups.length > 0 ? navGroups : [{ title: "", items: navItems }]),
    [navGroups, navItems]
  );

  // Auto-expand any parent menu whose child matches current pathname
  useEffect(() => {
    const next: Record<string, boolean> = {};
    for (const g of rawGroups) {
      for (const item of g.items) {
        if (item.children?.some((c) => pathname === stripQuery(c.href) || pathname.startsWith(`${stripQuery(c.href)}/`))) {
          next[item.label] = true;
        }
      }
    }
    if (Object.keys(next).length > 0) {
      setOpenMenus((prev) => ({ ...prev, ...next }));
    }
  }, [pathname, rawGroups]);

  const effectiveGroups: DashboardNavGroup[] = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return rawGroups;
    return rawGroups
      .map((g) => ({
        ...g,
        items: g.items
          .map((it) => {
            const parentMatch = it.label.toLowerCase().includes(q) || it.href.toLowerCase().includes(q);
            const matchingChildren = it.children?.filter(
              (c) => c.label.toLowerCase().includes(q) || c.href.toLowerCase().includes(q)
            );
            if (parentMatch) return it;
            if (matchingChildren && matchingChildren.length > 0) {
              return { ...it, children: matchingChildren };
            }
            return null;
          })
          .filter(Boolean) as DashboardNavItem[],
      }))
      .filter((g) => g.items.length > 0);
  }, [rawGroups, navSearch]);

  const breadcrumbs = useMemo(() => {
    const parts = pathname.split("/").filter(Boolean);
    return parts.map((p, idx) => {
      const prev = parts[idx - 1];
      if (prev === "orders" && (p.length > 24 || p.startsWith("eyJ") || /^\d+$/.test(p))) {
        return "Order Details";
      }
      if (p.length > 36) {
        return "Details";
      }
      return p.replace(/-/g, " ");
    });
  }, [pathname]);

  if (isBootstrapping || !user || !allowedRoles.includes(user.user_type)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--sg-surface)]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--sg-red)] border-t-transparent" />
      </div>
    );
  }

  const toggleMenu = (label: string) => {
    setOpenMenus((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const renderItem = (item: DashboardNavItem) => {
    const hasChildren = Boolean(item.children && item.children.length > 0);
    const baseHref = stripQuery(item.href);
    const selfActive = !hasChildren && (pathname === baseHref || (baseHref !== "/" && pathname.startsWith(`${baseHref}/`)));
    const childActive = hasChildren && item.children!.some((c) => pathname === stripQuery(c.href));
    const isExpanded = Boolean(navSearch.trim()) || Boolean(openMenus[item.label]);

    const badgeClass =
      item.badgeTone === "danger"
        ? "bg-[var(--sg-red)] text-white"
        : item.badgeTone === "warning"
          ? "bg-amber-400/20 text-amber-300"
          : "bg-white/15 text-white";

    if (hasChildren) {
      return (
        <div key={item.label} className="space-y-0.5">
          <button
            type="button"
            onClick={() => toggleMenu(item.label)}
            className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
              childActive
                ? "border border-[var(--sg-red)]/40 bg-gradient-to-r from-[var(--sg-red)]/25 to-transparent text-white"
                : "text-white/75 hover:bg-white/5 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  childActive ? "bg-[var(--sg-red)] text-white shadow-xs" : "bg-white/5 text-white/70"
                }`}
              >
                {item.icon}
              </span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!collapsed && (
              <span className="flex items-center gap-1.5 shrink-0">
                {item.badge !== undefined && Number(item.badge) > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${badgeClass}`}>
                    {item.badge}
                  </span>
                )}
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 text-white/50" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-white/40" />
                )}
              </span>
            )}
          </button>

          {!collapsed && isExpanded && (
            <div className="ms-5 space-y-0.5 border-s border-white/10 ps-3 py-1">
              {item.children!.map((sub) => {
                const subBase = stripQuery(sub.href);
                const subActive = pathname === subBase && !sub.href.includes("?");
                return (
                  <Link
                    key={sub.href + sub.label}
                    href={sub.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      subActive
                        ? "bg-white/10 text-white font-bold"
                        : "text-white/65 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span className="truncate">{sub.label}</span>
                    {sub.badge !== undefined && Number(sub.badge) > 0 && (
                      <span className="rounded-full bg-[var(--sg-red)] px-1.5 py-0.5 text-[9px] font-extrabold text-white tabular-nums">
                        {sub.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return (
      <Link
        key={item.href + item.label}
        href={item.href}
        onClick={() => setSidebarOpen(false)}
        className={`flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
          selfActive
            ? "border border-[var(--sg-red)]/50 bg-gradient-to-r from-[var(--sg-red)]/30 via-[var(--sg-red)]/15 to-transparent text-white shadow-xs"
            : "text-white/75 hover:bg-white/5 hover:text-white"
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              selfActive ? "bg-[var(--sg-red)] text-white shadow-xs" : "bg-white/5 text-white/70"
            }`}
          >
            {item.icon}
          </span>
          {!collapsed && <span className="truncate">{item.label}</span>}
        </span>
        {!collapsed && item.badge !== undefined && Number(item.badge) > 0 && (
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${badgeClass}`}>
            {item.badge}
          </span>
        )}
      </Link>
    );
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#0E1015] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        {!collapsed ? (
          <Link href="/" className="text-lg font-black tracking-tight text-white">
            SPARE<span className="text-[var(--sg-red)]">GATE</span>
          </Link>
        ) : (
          <Link href="/" className="mx-auto text-lg font-black text-[var(--sg-red)]">
            S
          </Link>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/70 hover:text-white lg:inline-flex cursor-pointer"
          title={collapsed ? tr("Expand sidebar") : tr("Collapse sidebar")}
        >
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>
      </div>

      {showNavSearch && !collapsed && (
        <div className="border-b border-white/10 px-3 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder={tr("Search in menu")}
              className="h-9 w-full rounded-xl border border-white/10 bg-white/[0.04] ps-8 pe-3 text-xs text-white placeholder:text-white/40 focus:border-[var(--sg-red)] focus:outline-none"
            />
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {effectiveGroups.map((group, idx) => (
          <div key={group.title || idx} className="space-y-1">
            {group.title && !collapsed && (
              <div className="px-2.5 pt-2 pb-1 text-[10px] font-extrabold uppercase tracking-widest text-white/35">
                {group.title}
              </div>
            )}
            {group.items.map(renderItem)}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-2.5 space-y-1">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold text-white/70 hover:bg-white/5 hover:text-white"
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          {!collapsed && <span>{tr("View Storefront")}</span>}
        </Link>
        <button
          type="button"
          onClick={async () => {
            await logout();
            router.push("/");
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold text-red-400 hover:bg-red-500/15 cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>{tr("Sign Out")}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F6F8]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-e border-black/10 lg:block sticky top-0 h-screen transition-all duration-200 ${
          collapsed ? "w-[70px]" : "w-64"
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 h-full w-72 shadow-2xl">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute end-3 top-3 rounded-lg bg-white/10 p-1.5 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--sg-border)] bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[var(--sg-border)] p-2 text-[var(--sg-ink)] lg:hidden"
              aria-label={tr("Open menu")}
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="hidden items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--sg-muted)] sm:flex">
                <span>{tr("Home")}</span>
                {breadcrumbs.slice(1).map((b, i) => (
                  <React.Fragment key={i}>
                    <ChevronRight className="h-3 w-3 opacity-50" />
                    <span className="capitalize">{translateBreadcrumb(b)}</span>
                  </React.Fragment>
                ))}
              </div>
              <div className="truncate text-sm font-black text-[var(--sg-black)] capitalize">
                {translateBreadcrumb(breadcrumbs[breadcrumbs.length - 1] || portalSubtitle)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {quickAction}
            <LanguageSwitcher />
            <div className="hidden items-center gap-2 rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1.5 sm:flex">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111111] text-[10px] font-black text-white">
                {(user.name || "A").slice(0, 2).toUpperCase()}
              </div>
              <div className="text-xs leading-tight">
                <div className="font-bold text-[var(--sg-black)]">{user.name}</div>
                <div className="text-[10px] font-semibold capitalize text-[var(--sg-muted)]">{translateBreadcrumb(user.user_type.replace(/_/g, " "))}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7">{children}</main>
      </div>
    </div>
  );
}
