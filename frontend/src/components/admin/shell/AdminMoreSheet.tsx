"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, LogOut, Search, X } from "lucide-react";
import {
  pillIsCurrent,
  type AdminNavModule,
  type ResolvedNavContext,
} from "@/config/admin-nav-registry";
import { hrefIsCurrent } from "@/config/admin-nav-matching";

export { hrefIsCurrent };

export function AdminMoreSheet({
  open,
  onClose,
  registry,
  activeContext,
  pathname,
  search,
  isArabic,
  reduceMotion,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  registry: AdminNavModule[];
  activeContext: ResolvedNavContext;
  pathname: string;
  search: string;
  isArabic: boolean;
  reduceMotion: boolean | null;
  onSignOut: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedModule, setSelectedModule] = useState<AdminNavModule | null>(null);
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  const pushedHistory = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [selectedModule, query, open]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedModule(null);
      setDragY(0);
      return;
    }
    const previousOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    if (!window.history.state?.adminMoreSheet) window.history.pushState({ adminMoreSheet: true }, "");
    pushedHistory.current = true;
    const onPop = () => {
      pushedHistory.current = false;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeFromUi();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const closeFromUi = () => {
    if (pushedHistory.current && window.history.state?.adminMoreSheet) {
      pushedHistory.current = false;
      window.history.replaceState({ ...window.history.state, adminMoreSheet: false }, "");
    }
    onClose();
  };

  const closeForNavigation = () => {
    if (pushedHistory.current && window.history.state?.adminMoreSheet) {
      pushedHistory.current = false;
      window.history.replaceState({}, "");
    }
    onClose();
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const rows: Array<{ href: string; label: string; parent: string; badge?: number }> = [];
    registry.forEach((mod) => {
      if (mod.label.toLowerCase().includes(q)) {
        rows.push({ href: mod.href, label: mod.label, parent: isArabic ? "الوحدة" : "Module", badge: mod.badge });
      }
      mod.mains.forEach((main) => {
        if (main.label.toLowerCase().includes(q) && main.label !== mod.label) {
          rows.push({ href: main.href, label: main.label, parent: mod.label, badge: main.badge });
        }
        main.children.forEach((child) => {
          if (child.label.toLowerCase().includes(q) || child.href.toLowerCase().includes(q)) {
            rows.push({
              href: child.href,
              label: child.label,
              parent: mod.mains.length > 1 ? `${mod.label} · ${main.label}` : mod.label,
              badge: child.badge,
            });
          }
        });
      });
    });
    return rows;
  }, [registry, query, isArabic]);

  if (!open) return null;

  const searching = query.trim().length > 0;
  const BackIcon = isArabic ? ChevronRight : ChevronLeft;

  return (
    <div className="admin-more-layer fixed inset-0 z-[100] lg:hidden">
      <button
        type="button"
        className="admin-more-backdrop absolute inset-0"
        aria-label={isArabic ? "إغلاق" : "Close menu"}
        onClick={closeFromUi}
      />
      <div
        className="admin-more-sheet absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col"
        style={{
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragY || reduceMotion ? "none" : undefined,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={isArabic ? "المزيد" : "More"}
      >
        <div
          className="admin-more-handle"
          onTouchStart={(event) => {
            dragStart.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(event) => {
            if (dragStart.current == null) return;
            const next = Math.max(0, (event.touches[0]?.clientY ?? dragStart.current) - dragStart.current);
            setDragY(next);
          }}
          onTouchEnd={() => {
            if (dragY > 72) closeFromUi();
            else setDragY(0);
            dragStart.current = null;
          }}
        >
          <span />
        </div>
        <div className="admin-more-top">
          <div className="flex items-center gap-2">
            {selectedModule && !searching ? (
              <button
                type="button"
                className="admin-more-icon-btn"
                onClick={() => setSelectedModule(null)}
                aria-label={isArabic ? "رجوع" : "Back"}
              >
                <BackIcon className="h-5 w-5" />
              </button>
            ) : null}
            <div className="min-w-0 flex-1 text-base font-semibold">
              {searching
                ? isArabic
                  ? "نتائج البحث"
                  : "Search results"
                : selectedModule
                  ? selectedModule.label
                  : isArabic
                    ? "الوحدات"
                    : "Modules"}
            </div>
            <button
              type="button"
              className="admin-more-icon-btn"
              onClick={closeFromUi}
              aria-label={isArabic ? "إغلاق" : "Close"}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <label className="admin-more-search">
            <Search className="h-4 w-4 shrink-0" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={isArabic ? "ابحث في جميع الصفحات..." : "Search all admin pages..."}
              aria-label={isArabic ? "ابحث في جميع الصفحات" : "Search all admin pages"}
            />
          </label>
        </div>
        <div ref={bodyRef} className="admin-more-body">
          {searching ? (
            <div className="admin-more-list">
              {results.length === 0 && (
                <div className="admin-more-empty">{isArabic ? "لا توجد نتائج" : "No matching pages"}</div>
              )}
              {results.map((row) => (
                <Link
                  key={`${row.parent}-${row.href}-${row.label}`}
                  href={row.href}
                  className={`admin-more-row ${hrefIsCurrent(row.href, pathname, search) ? "is-current" : ""}`}
                  onClick={closeForNavigation}
                >
                  <span>
                    <span className="block font-semibold">{row.label}</span>
                    <span className="admin-more-parent">{row.parent}</span>
                  </span>
                  {row.badge ? <span className="admin-more-badge">{row.badge}</span> : null}
                </Link>
              ))}
            </div>
          ) : (
            <div
              className={`admin-more-track ${selectedModule ? "is-sub" : ""} ${reduceMotion ? "is-still" : ""}`}
            >
              {/* Pane 1: Module tiles (8 modules + AI + Storefront + Sign out) */}
              <div className="admin-more-pane">
                <div className="admin-more-grid">
                  {registry.map((mod) => {
                    const current = activeContext.module.id === mod.id;
                    const hasSubpages = mod.mains.some((m) => m.children.length > 0);
                    const tile = (
                      <>
                        <span className="admin-more-tile-icon relative">
                          {mod.icon}
                          {mod.badge && mod.badge > 0 ? (
                            <span className="absolute -end-1 -top-1 rounded-full bg-[var(--admin-warn)] px-1 text-[9px] font-bold text-white">
                              {mod.badge}
                            </span>
                          ) : null}
                        </span>
                        <span className="admin-more-tile-label">{mod.label}</span>
                      </>
                    );
                    if (!hasSubpages) {
                      return (
                        <Link
                          key={mod.id}
                          href={mod.href}
                          className={`admin-more-tile ${current ? "is-current" : ""}`}
                          onClick={closeForNavigation}
                        >
                          {tile}
                        </Link>
                      );
                    }
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className={`admin-more-tile ${current ? "is-current" : ""}`}
                        onClick={() => setSelectedModule(mod)}
                      >
                        {tile}
                      </button>
                    );
                  })}
                  <Link href="/" className="admin-more-tile" onClick={closeForNavigation}>
                    <span className="admin-more-tile-icon">
                      <ExternalLink className="h-5 w-5" />
                    </span>
                    <span className="admin-more-tile-label">{isArabic ? "المتجر" : "Storefront"}</span>
                  </Link>
                  <button type="button" className="admin-more-tile" onClick={onSignOut}>
                    <span className="admin-more-tile-icon">
                      <LogOut className="h-5 w-5" />
                    </span>
                    <span className="admin-more-tile-label">{isArabic ? "خروج" : "Sign out"}</span>
                  </button>
                </div>
              </div>

              {/* Pane 2: Selected module's mains & pages */}
              <div className="admin-more-pane">
                <div className="admin-more-list">
                  {selectedModule?.mains.map((main) => (
                    <div key={main.id} className="mb-3">
                      {selectedModule.mains.length > 1 && (
                        <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider opacity-60">
                          {main.label}
                        </div>
                      )}
                      {main.children.map((child) => (
                        <Link
                          key={child.id}
                          href={child.href}
                          className={`admin-more-row ${pillIsCurrent(child, pathname, search) ? "is-current" : ""}`}
                          onClick={closeForNavigation}
                        >
                          <span className="font-semibold">{child.label}</span>
                          {child.badge ? <span className="admin-more-badge">{child.badge}</span> : null}
                        </Link>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
