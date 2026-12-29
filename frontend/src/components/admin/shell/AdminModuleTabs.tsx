"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isPlainTabClick, navigateAdminTab } from "@/lib/admin-tab-navigation";
import { prefetchAdminSettingsHref, scheduleSettingsWarmup } from "@/lib/admin-settings-prefetch";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  pillIsCurrent,
  subIsCurrent,
  type AdminNavMain,
  type AdminNavPill,
  type ResolvedNavContext,
} from "@/config/admin-nav-registry";
import { SubTabs, type SubTabItem } from "@/components/ui/SubTabs";

interface TopTabItem {
  id: string;
  href: string;
  label: string;
  icon?: React.ReactNode;
  badge?: number;
  active: boolean;
}

interface AdminModuleTabsProps {
  context: ResolvedNavContext;
  pathname: string;
  search: string;
  isArabic: boolean;
}

export function AdminModuleTabs(props: AdminModuleTabsProps) {
  // Dashboard has no module tab strip
  if (props.context.module.id === "dashboard") return null;

  return <AdminModuleTabsContent {...props} />;
}

function AdminModuleTabsContent({
  context,
  pathname,
  search,
  isArabic,
}: AdminModuleTabsProps) {
  const { module, main, pill: activePill } = context;
  const qc = useQueryClient();
  const router = useRouter();

  const prefetchHref = (href: string) => {
    try {
      const url = new URL(href, window.location.origin);
      if (module.id === "settings") {
        prefetchAdminSettingsHref(qc, router, href, pathname);
        return;
      }
      if (url.pathname !== pathname) {
        router.prefetch(href);
      }
      if (url.pathname === "/admin/products") {
        const addedBy = url.searchParams.get("added_by") || "";
        const wholesale = url.searchParams.get("wholesale") || "";
        void qc.prefetchQuery({
          queryKey: ["admin-products", "", addedBy, wholesale, "", "", "", undefined, undefined, undefined, 1, 24],
          queryFn: async () =>
            (
              await apiClient.get("/admin/products", {
                params: {
                  search: undefined,
                  added_by: addedBy || undefined,
                  wholesale: wholesale || undefined,
                  user_id: undefined,
                  category_id: undefined,
                  sort_by: undefined,
                  approved: undefined,
                  published: undefined,
                  stock_status: undefined,
                  page: 1,
                  per_page: 24,
                },
              })
            ).data,
          staleTime: 30_000,
        });
      }
      const wholesaleScopes: Record<string, { scope: string; addedBy?: string }> = {
        "/admin/wholesale-products/all": { scope: "all" },
        "/admin/wholesale-products/in-house": { scope: "in_house", addedBy: "admin" },
        "/admin/wholesale-products/seller": { scope: "seller", addedBy: "seller" },
      };
      const wholesale = wholesaleScopes[url.pathname];
      if (wholesale) {
        const params: Record<string, string | number> = { wholesale: 1, page: 1, per_page: 20 };
        if (wholesale.addedBy) params.added_by = wholesale.addedBy;
        void qc.prefetchQuery({
          queryKey: ["admin-wholesale-products", wholesale.scope, params],
          queryFn: async () => (await apiClient.get("/admin/products", { params })).data,
          staleTime: 30_000,
        });
      }
      if (url.pathname === "/admin/orders") {
        const p: Record<string, string | number> = { page: 1, per_page: 20 };
        const source = url.searchParams.get("source");
        if (source) p.source = source;
        const payment = url.searchParams.get("payment_status");
        if (payment) p.payment_status = payment;
        const delivery = url.searchParams.get("delivery_status");
        if (delivery) p.delivery_status = delivery;
        void qc.prefetchQuery({
          queryKey: ["admin-orders", p],
          queryFn: async () => (await apiClient.get("/admin/orders", { params: p })).data,
          staleTime: 20_000,
        });
      }
    } catch {
      // ignore malformed hrefs
    }
  };

  const hasMultipleMains = module.mains.length > 1;
  // Keep pills in their group order (group 1, 2, 3...). Same order for Row 1 and Row 2.
  const allPills = useMemo(
    () => [...(main.children || [])].sort((a, b) => (a.group ?? 0) - (b.group ?? 0)),
    [main],
  );

  // Row 1 (floating dark pill bar):
  // - If module has > 1 mains: Row 1 = mains; Row 2 = active main's pills (if > 1)
  // - If module has 1 main:
  //   - If <= 5 pills (e.g. Orders): Row 1 = those pills directly (no duplicate Row 2)
  //   - If > 5 pills (e.g. AI 13 pills, Sellers 10, Reports 8): Row 1 = first 4 primary pills (or active if outside), Row 2 = all pills in preset-shaded groups with "More" overflow
  const showRow2 = hasMultipleMains ? allPills.length > 1 : allPills.length > 5;

  const row1Items: TopTabItem[] = useMemo(() => {
    if (hasMultipleMains) {
      return module.mains.map((m: AdminNavMain) => ({
        id: m.id,
        href: m.href,
        label: m.label,
        icon: m.icon,
        badge: m.badge,
        active: m.id === main.id,
      }));
    }
    const primary = allPills.length <= 5 ? allPills : allPills.slice(0, 4);
    const hasActiveInPrimary = primary.some((p) => p.id === activePill?.id);
    return primary.map((p: AdminNavPill) => ({
      id: p.id,
      href: p.href,
      label: p.label,
      icon: module.icon,
      badge: p.badge,
      active: hasActiveInPrimary ? p.id === activePill?.id : false,
    }));
  }, [hasMultipleMains, module, main, allPills, activePill]);

  const barRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; top: number; width: number; height: number; visible: boolean }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
  });

  const locationKey = `${pathname}?${search}`;
  const [pending, setPending] = useState<{ id: string; row: 1 | 2 | 3; from: string } | null>(null);
  if (pending && pending.from !== locationKey) {
    setPending(null);
  }
  const pendingTab = pending && pending.from === locationKey ? pending : null;

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  const prefetchRef = useRef(prefetchHref);
  useEffect(() => {
    prefetchRef.current = prefetchHref;
  });

  const siblingHrefs = useMemo(() => {
    if (module.id === "settings") {
      const hrefs = [...allPills.map((p) => p.href), ...module.mains.map((m) => m.href)];
      return Array.from(new Set(hrefs)).join("|");
    }
    if (module.id !== "orders" && module.id !== "products") return "";
    const hrefs = [...module.mains.map((m) => m.href), ...allPills.map((p) => p.href)];
    return Array.from(
      new Set(
        hrefs.filter((href) => {
          const path = href.split("?")[0];
          return path === pathname && (path === "/admin/orders" || path === "/admin/products");
        })
      )
    ).join("|");
  }, [module, allPills, pathname]);

  useEffect(() => {
    if (!siblingHrefs) return;
    const current = `${window.location.pathname}${window.location.search}`;
    const list = siblingHrefs.split("|").filter((href) => href && href !== current);
    if (module.id === "settings") {
      return scheduleSettingsWarmup(qc, router, list, pathname);
    }
    const timer = window.setTimeout(() => {
      list.forEach((href) => prefetchRef.current(href));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [siblingHrefs, module.id, qc, router, pathname]);

  const handleTabClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    item: { id: string; href: string; active?: boolean },
    row: 1 | 2 | 3
  ) => {
    if (!isPlainTabClick(event)) return;
    prefetchHref(item.href);
    if (navigateAdminTab(event, item.href)) {
      setPending(null);
      return;
    }
    if (!item.active) {
      setPending({ id: item.id, row, from: locationKey });
    }
  };

  const displayedRow1Items = pendingTab
    ? row1Items.map((item) => ({
        ...item,
        active: pendingTab.row === 1 ? item.id === pendingTab.id : item.active,
      }))
    : row1Items;

  const activeRow1Id = displayedRow1Items.find((i) => i.active)?.id || "";

  useLayoutEffect(() => {
    let alive = true;
    let rafId = 0;
    const measure = () => {
      const bar = barRef.current;
      const node = tabRefs.current[activeRow1Id];
      if (!bar || !node) {
        setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      // Phase 1: batch all layout reads
      const barRect = bar.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      const scroller = scrollerRef.current;
      const view = scroller?.getBoundingClientRect() ?? null;

      const left = nodeRect.left - barRect.left;
      const top = nodeRect.top - barRect.top;
      const width = nodeRect.width;
      const height = nodeRect.height;

      // Phase 2: apply scroll write after reads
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
    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (alive) measure();
      });
    };
    measure();
    const ro = new ResizeObserver(scheduleMeasure);
    if (barRef.current) ro.observe(barRef.current);
    window.addEventListener("resize", scheduleMeasure, { passive: true });
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (alive) scheduleMeasure();
      });
    }
    return () => {
      alive = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, [activeRow1Id, row1Items, isArabic, pathname, search]);

  // Mouse wheel scrolls the single-line tab bar horizontally.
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

  // Row 1 shows every primary tab directly (no "More" overflow menu).
  const row1Primary = displayedRow1Items;

  // Row 2: secondary tabs rendered with the shared pill SubTabs component
  const subTabItems: SubTabItem[] = useMemo(
    () =>
      allPills.map((p: AdminNavPill, idx: number) => ({
        id: p.id,
        label: p.label,
        href: p.href,
        badge: p.badge,
        groupStart: idx > 0 && (p.group ?? 0) !== (allPills[idx - 1].group ?? 0),
        active:
          pendingTab?.row === 2
            ? p.id === pendingTab.id
            : p.id === activePill?.id,
      })),
    [allPills, activePill, pendingTab]
  );
  const activeSubTabId = subTabItems.find((i) => i.active)?.id ?? null;

  // Row 3: third-level views of the active pill (e.g. Catalog -> All / In House / Seller)
  const thirdRowItems: SubTabItem[] = useMemo(() => {
    const subs = activePill?.subs || [];
    const matched = subs.map((s) => subIsCurrent(s, pathname, search));
    const hasMatch = matched.some(Boolean);
    return subs.map((s, idx) => ({
      id: s.id,
      label: s.label,
      href: s.href,
      active:
        pendingTab?.row === 3
          ? s.id === pendingTab.id
          : hasMatch
          ? matched[idx]
          : idx === 0,
    }));
  }, [activePill, pathname, search, pendingTab]);

  return (
    <div className="admin-module-tabs mb-5 flex flex-col gap-2.5 print:hidden" role="navigation" aria-label={module.label}>
      {/* Row 1: Floating dark rounded bar with sliding accent indicator. Single line with horizontal scroll. */}
      <div className="flex min-w-0 max-w-full items-center gap-2">
        <div ref={scrollerRef} className="admin-module-tabs-scroller">
        <div ref={barRef} className="admin-floating-tabbar relative inline-flex w-max flex-nowrap items-center gap-1 rounded-[22px] p-1.5">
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
          {row1Primary.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              onMouseEnter={() => prefetchHref(item.href)}
              onFocus={() => prefetchHref(item.href)}
              onClick={(event) => handleTabClick(event, item, 1)}
              ref={(node) => {
                tabRefs.current[item.id] = node;
              }}
              aria-current={item.active ? "page" : undefined}
              className={`admin-floating-tab relative z-10 inline-flex items-center gap-2 rounded-[16px] px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                item.active ? "is-active" : ""
              }`}
            >
              {item.icon && <span className="admin-floating-tab-ico flex items-center">{item.icon}</span>}
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="admin-floating-tab-badge rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
        </div>
        </div>
      </div>

      {/* Row 2: Secondary tabs (underline style, horizontally scrollable) */}
      {showRow2 && (
        <SubTabs
          items={subTabItems}
          activeId={activeSubTabId}
          ariaLabel={module.label}
          onLinkClick={(event, item) => {
            if (item.href) handleTabClick(event, { ...item, href: item.href }, 2);
          }}
          onLinkPrefetch={(item) => {
            if (item.href) prefetchHref(item.href);
          }}
        />
      )}
      {thirdRowItems.length > 1 && (
        <div
          role="tablist"
          aria-label={activePill?.label || module.label}
          className="flex flex-wrap gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1"
        >
          {thirdRowItems.map((item) => {
            const tabClass = `inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              item.active
                ? "bg-slate-900 text-white"
                : "text-[var(--admin-ink)] hover:bg-slate-100 hover:text-slate-900"
            }`;
            const content = (
              <>
                {item.icon && <span className="flex shrink-0 items-center">{item.icon}</span>}
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      item.active ? "bg-white/20 text-white" : "bg-[var(--admin-line)] text-[var(--admin-muted)]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            );
            return item.href ? (
              <Link
                key={item.id}
                href={item.href}
                role="tab"
                aria-selected={item.active}
                aria-current={item.active ? "page" : undefined}
                tabIndex={item.active ? 0 : -1}
                onMouseEnter={() => prefetchHref(item.href!)}
                onFocus={() => prefetchHref(item.href!)}
                onClick={(event) => handleTabClick(event, { ...item, href: item.href! }, 3)}
                className={tabClass}
              >
                {content}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.active}
                tabIndex={item.active ? 0 : -1}
                className={tabClass}
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
