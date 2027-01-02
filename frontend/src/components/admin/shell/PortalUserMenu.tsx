"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Palette,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  User,
} from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { confirmAction, notifySuccess } from "@/lib/alert";
import { languageName, normalizeLocale, tr } from "@/lib/i18n";

interface PortalUserMenuProps {
  portal: "admin" | "customer" | "seller";
}

interface MenuLinkItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  external?: boolean;
}

export const PortalUserMenu = React.memo(function PortalUserMenu({ portal }: PortalUserMenuProps) {
  const { user, locale, bootstrap, switchLocale, isSwitchingLocale, logout } = useApp();
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; alignRight: boolean } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const margin = 12;
      const width = Math.min(284, Math.max(236, vw - margin * 2));
      const alignRight = rect.left + rect.width / 2 > vw / 2;
      const idealLeft = alignRight ? rect.right - width : rect.left;
      const left = Math.max(margin, Math.min(idealLeft, vw - width - margin));
      const top = Math.min(Math.max(margin, rect.bottom + 8), Math.max(margin, vh - 360));
      setPos({ top, left, width, alignRight });
    };
    place();
    window.addEventListener("resize", place, { passive: true });
    window.addEventListener("scroll", place, { passive: true, capture: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const initials =
    (user.name || (portal === "admin" ? "AD" : portal === "seller" ? "SL" : "CU"))
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || (portal === "admin" ? "AD" : portal === "seller" ? "SL" : "CU");

  const roleLabel =
    portal === "admin"
      ? user.user_type === "staff"
        ? tr("Staff")
        : tr("Admin")
      : portal === "seller"
        ? tr("Seller")
        : tr("Customer");

  // Compute next language for 1-click inline switcher pill
  const fallbackLangs = [
    { code: "en", name: "English" },
    { code: "bd", name: "বাংলা" },
    { code: "sa", name: "العربية" },
  ];
  const availableLangs = bootstrap?.languages?.length ? bootstrap.languages : fallbackLangs;
  const currentCode = normalizeLocale(locale);
  const currentIdx = availableLangs.findIndex((l) => normalizeLocale(l.code) === currentCode);
  const nextLang = availableLangs[(currentIdx + 1 + availableLangs.length) % availableLangs.length] || fallbackLangs[0];
  const nextLangCode = normalizeLocale(nextLang.code);
  const nextLangLabel = languageName(nextLangCode, nextLang.name);

  const items: MenuLinkItem[] =
    portal === "admin"
      ? [
          { id: "dashboard", label: tr("Dashboard"), href: "/admin/dashboard", icon: LayoutDashboard },
          { id: "security", label: tr("Security & 2FA"), href: "/admin/security", icon: ShieldCheck },
          { id: "profile", label: tr("My Profile & Account"), href: "/admin/staff", icon: User },
          { id: "settings", label: tr("Settings"), href: "/admin/settings", icon: Settings },
          { id: "addons", label: tr("Modules & Addons"), href: "/admin/addons", icon: SlidersHorizontal },
          { id: "presets", label: tr("Color Presets"), href: "/admin/color-presets", icon: Palette },
          { id: "storefront", label: tr("View Live Storefront"), href: "/", icon: ExternalLink },
        ]
      : portal === "seller"
        ? [
            { id: "dashboard", label: tr("Seller Dashboard"), href: "/seller/dashboard", icon: LayoutDashboard },
            { id: "settings", label: tr("Shop Settings"), href: "/seller/settings", icon: Settings },
            { id: "profile", label: tr("Profile & Payout Bank"), href: "/seller/profile", icon: User },
            { id: "orders", label: tr("Shop Orders"), href: "/seller/orders", icon: Package },
            { id: "presets", label: tr("Color Presets"), href: "/seller/color-presets", icon: Palette },
            { id: "storefront", label: tr("View Live Storefront"), href: "/", icon: ExternalLink },
          ]
        : [
            { id: "dashboard", label: tr("Dashboard"), href: "/customer/dashboard", icon: LayoutDashboard },
            { id: "profile", label: tr("My Profile & Account"), href: "/customer/profile", icon: User },
            { id: "orders", label: tr("My Orders"), href: "/customer/orders", icon: Package },
            { id: "addresses", label: tr("Saved Addresses"), href: "/customer/addresses", icon: MapPin },
            { id: "presets", label: tr("Color Presets"), href: "/customer/color-presets", icon: Palette },
            { id: "storefront", label: tr("View Live Storefront"), href: "/", icon: ExternalLink },
          ];

  const handleSignOut = async () => {
    setOpen(false);
    const ok = await confirmAction({
      title: tr("Sign out of your account?"),
      text:
        portal === "admin"
          ? tr("You will be signed out of the admin session.")
          : portal === "seller"
            ? tr("You will be signed out of the Seller Center.")
            : tr("You can sign back in anytime to view your orders and rewards."),
      confirmButtonText: tr("Sign Out"),
      icon: "question",
    });
    if (!ok) return;
    await logout(portal === "admin" ? "/" : "/login");
  };

  const portalHost =
    typeof document !== "undefined"
      ? ((document.querySelector(".admin-portal") as HTMLElement | null) || document.body)
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={tr("Account menu")}
        className={`admin-btn inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border bg-[var(--admin-card)] ps-1.5 pe-2.5 text-start transition-[border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] ${
          open
            ? "border-[var(--admin-ink)] ring-2 ring-[var(--admin-ink)]/10"
            : "border-[var(--admin-line)] hover:border-[var(--admin-ink)]/40"
        }`}
      >
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-black tracking-tight"
          style={{
            backgroundColor: "var(--admin-dark)",
            color: "var(--admin-accent)",
          }}
        >
          {initials}
        </span>
        <span className="hidden min-w-0 max-w-[132px] flex-col leading-tight sm:flex">
          <span className="truncate text-xs font-bold text-[var(--admin-ink)]">{user.name}</span>
          <span className="truncate text-[10px] font-medium text-[var(--admin-muted)]">{roleLabel}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-[var(--admin-muted)] transition-transform duration-150 ease-out ${
            open ? "rotate-180 text-[var(--admin-ink)]" : ""
          }`}
        />
      </button>

      {open &&
        portalHost &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            className="admin-user-menu-panel fixed z-[92] overflow-hidden rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-[0_24px_54px_-12px_rgba(15,23,42,0.22)]"
            style={
              pos
                ? {
                    top: pos.top,
                    left: pos.left,
                    width: pos.width,
                    transformOrigin: pos.alignRight ? "top right" : "top left",
                    animation: "adminModalIn 160ms cubic-bezier(0.23, 1, 0.32, 1) both",
                  }
                : { visibility: "hidden" }
            }
          >
            {/* Profile Identity Header */}
            <div className="flex items-center gap-3.5 px-4 pt-4 pb-3.5">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-black shadow-xs"
                style={{
                  backgroundColor: "var(--admin-dark)",
                  color: "var(--admin-accent)",
                }}
              >
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-extrabold leading-snug text-[var(--admin-ink)]">
                  {user.name}
                </p>
                {user.email && (
                  <p className="truncate text-xs font-medium text-[var(--admin-muted)]">{user.email}</p>
                )}
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600">
                  <ShieldCheck className="h-3 w-3 shrink-0" />
                  <span>{roleLabel}</span>
                </span>
              </div>
            </div>

            {/* Primary Navigation Links */}
            <div className="border-t border-[var(--admin-line)] p-2 space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors duration-150 active:scale-[0.98] ${
                      active
                        ? "bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                        : "text-[var(--admin-ink)] hover:bg-[var(--admin-bg)]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        active
                          ? "text-[var(--admin-accent-strong)]"
                          : "text-[var(--admin-muted)] group-hover:text-[var(--admin-ink)]"
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  </Link>
                );
              })}

              {/* Inline Language Quick-Switch Row */}
              <button
                type="button"
                role="menuitem"
                disabled={isSwitchingLocale}
                onClick={() => {
                  setOpen(false);
                  void switchLocale(nextLangCode);
                }}
                className="group flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-start text-[13px] font-semibold text-[var(--admin-ink)] transition-colors duration-150 hover:bg-[var(--admin-bg)] active:scale-[0.98] disabled:opacity-60"
              >
                <Globe className="h-4 w-4 shrink-0 text-[var(--admin-muted)] group-hover:text-[var(--admin-ink)]" />
                <span className="min-w-0 flex-1 truncate">{tr("Language")}</span>
                <span className="shrink-0 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--admin-ink)]">
                  {nextLangLabel}
                </span>
              </button>
            </div>

            {/* Sign Out Footer */}
            <div className="border-t border-[var(--admin-line)] p-2">
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleSignOut()}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-start text-[13px] font-bold text-rose-600 transition-colors duration-150 hover:bg-rose-500/10 active:scale-[0.98]"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{tr("Sign Out")}</span>
              </button>
            </div>
          </div>,
          portalHost
        )}
    </>
  );
});
