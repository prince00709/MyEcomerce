"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ExternalLink, LogOut, Search, X } from "lucide-react";
import {
  pillIsCurrent,
  type AdminNavModule,
  type ResolvedNavContext,
} from "@/config/admin-nav-registry";
import { hrefIsCurrent } from "@/config/admin-nav-matching";
import { tr } from "@/lib/i18n";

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
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startY: number; startTime: number; deltaY: number } | null>(null);
  const pushedHistory = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const accordionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [selectedModule, query, open]);

  useEffect(() => {
    if (!selectedModule) return;
    const timer = window.setTimeout(() => {
      accordionRef.current?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [selectedModule, reduceMotion]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedModule(null);
      dragRef.current = null;
      if (sheetRef.current) {
        sheetRef.current.style.removeProperty("transform");
        sheetRef.current.style.removeProperty("transition");
      }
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
        rows.push({ href: mod.href, label: mod.label, parent: tr("Module"), badge: mod.badge });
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

  return (
    <div className="admin-more-layer fixed inset-0 z-[100] md:hidden">
      <button
        type="button"
        className="admin-more-backdrop absolute inset-0"
        aria-label={tr("Close menu")}
        onClick={closeFromUi}
      />
      <div
        ref={sheetRef}
        className="admin-more-sheet absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col"
        style={reduceMotion ? { transition: "none" } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={tr("More")}
      >
        <div
          className="admin-more-handle"
          onTouchStart={(event) => {
            const y = event.touches[0]?.clientY;
            if (y == null) return;
            dragRef.current = { startY: y, startTime: performance.now(), deltaY: 0 };
            if (sheetRef.current) sheetRef.current.style.transition = "none";
          }}
          onTouchMove={(event) => {
            const drag = dragRef.current;
            if (!drag) return;
            const y = event.touches[0]?.clientY ?? drag.startY;
            const next = Math.max(0, y - drag.startY);
            drag.deltaY = next;
            if (sheetRef.current) {
              sheetRef.current.style.transform = next > 0 ? `translate3d(0, ${next}px, 0)` : "";
            }
          }}
          onTouchEnd={() => {
            const drag = dragRef.current;
            dragRef.current = null;
            if (!drag) return;
            const elapsed = Math.max(1, performance.now() - drag.startTime);
            const velocity = drag.deltaY / elapsed;
            if (drag.deltaY > 72 || (drag.deltaY > 20 && velocity > 0.11)) {
              closeFromUi();
            } else if (sheetRef.current) {
              sheetRef.current.style.transition = reduceMotion ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
              sheetRef.current.style.transform = "";
            }
          }}
        >
          <span />
        </div>
        <div className="admin-more-top">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 text-base font-semibold">
              {searching ? tr("Search results") : tr("Modules")}
            </div>
            <button
              type="button"
              className="admin-more-icon-btn"
              onClick={closeFromUi}
              aria-label={tr("Close")}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <label className="admin-more-search">
            <Search className="h-4 w-4 shrink-0" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tr("Search all admin pages...")}
              aria-label={tr("Search all admin pages")}
            />
          </label>
        </div>
        <div ref={bodyRef} className="admin-more-body">
          {searching ? (
            <div className="admin-more-list">
              {results.length === 0 && (
                <div className="admin-more-empty">{tr("No matching pages")}</div>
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
            <div className="admin-more-accordion-wrap">
              {/* Module tiles (8 modules + AI + Storefront + Sign out) */}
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
                    const expanded = selectedModule?.id === mod.id;
                    return (
                      <div
                        key={mod.id}
                        className={`admin-more-tile-wrap relative flex ${current ? "is-current" : ""}`}
                      >
                        <Link
                          href={mod.href}
                          className={`admin-more-tile ${current ? "is-current" : ""}`}
                          onClick={closeForNavigation}
                        >
                          {tile}
                        </Link>
                        <button
                          type="button"
                          className={`admin-more-expand ${expanded ? "is-open" : ""}`}
                          aria-label={`${mod.label} submenu`}
                          aria-expanded={expanded}
                          onClick={() => setSelectedModule(expanded ? null : mod)}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                  <Link href="/" className="admin-more-tile" onClick={closeForNavigation}>
                    <span className="admin-more-tile-icon">
                      <ExternalLink className="h-5 w-5" />
                    </span>
                    <span className="admin-more-tile-label">{tr("Storefront")}</span>
                  </Link>
                  <button type="button" className="admin-more-tile" onClick={onSignOut}>
                    <span className="admin-more-tile-icon">
                      <LogOut className="h-5 w-5" />
                    </span>
                    <span className="admin-more-tile-label">{tr("Sign out")}</span>
                  </button>
              </div>
              {selectedModule && selectedModule.mains.some((m) => m.children.length > 0) && (
                <div ref={accordionRef} className="admin-more-accordion">
                  {selectedModule.mains.map((main) => (
                    <div key={main.id} className="admin-more-accordion-group">
                      {selectedModule.mains.length > 1 && (
                        <div className="admin-more-accordion-title">{main.label}</div>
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
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
