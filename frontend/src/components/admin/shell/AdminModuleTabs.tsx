"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  pillIsCurrent,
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

export function AdminModuleTabs({
  context,
  pathname,
  search,
  isArabic,
}: {
  context: ResolvedNavContext;
  pathname: string;
  search: string;
  isArabic: boolean;
}) {
  const { module, main, pill: activePill } = context;
  const qc = useQueryClient();

  const prefetchHref = (href: string) => {
    try {
      const url = new URL(href, window.location.origin);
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

  // Dashboard has no module tab strip
  if (module.id === "dashboard") return null;

  const hasMultipleMains = module.mains.length > 1;
  const allPills = main.children || [];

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
  const tabRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; top: number; width: number; height: number; visible: boolean }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
  });

  const activeRow1Id = row1Items.find((i) => i.active)?.id || "";

  useLayoutEffect(() => {
    const measure = () => {
      const bar = barRef.current;
      const node = tabRefs.current[activeRow1Id];
      if (!bar || !node) {
        setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const barRect = bar.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      const left = nodeRect.left - barRect.left + bar.scrollLeft;
      const top = nodeRect.top - barRect.top + bar.scrollTop;
      const width = nodeRect.width;
      const height = nodeRect.height;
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
    measure();
    const ro = new ResizeObserver(measure);
    if (barRef.current) ro.observe(barRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeRow1Id, row1Items, isArabic, pathname, search]);

  // Row 1 shows every primary tab directly (no "More" overflow menu).
  const row1Primary = row1Items;

  // Row 2: secondary tabs rendered with the shared pill SubTabs component
  const subTabItems: SubTabItem[] = useMemo(
    () =>
      allPills.map((p: AdminNavPill) => ({
        id: p.id,
        label: p.label,
        href: p.href,
        badge: p.badge,
        active: pillIsCurrent(p, pathname, search) || p.id === activePill?.id,
      })),
    [allPills, pathname, search, activePill]
  );
  const activeSubTabId = subTabItems.find((i) => i.active)?.id ?? null;

  return (
    <div className="admin-module-tabs mb-5 flex flex-col gap-2.5 print:hidden" role="navigation" aria-label={module.label}>
      {/* Row 1: Floating dark rounded bar with sliding accent indicator */}
      <div className="flex flex-wrap items-center gap-2">
        <div ref={barRef} className="admin-floating-tabbar relative inline-flex max-w-full flex-wrap items-center gap-1 rounded-[22px] p-1.5">
          {indicator.visible && (
            <div
              className="admin-floating-indicator pointer-events-none absolute rounded-[16px]"
              style={{
                left: 0,
                top: indicator.top,
                width: indicator.width,
                height: indicator.height,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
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

      {/* Row 2: Secondary tabs (underline style, horizontally scrollable) */}
      {showRow2 && (
        <SubTabs items={subTabItems} activeId={activeSubTabId} ariaLabel={module.label} />
      )}
    </div>
  );
}
