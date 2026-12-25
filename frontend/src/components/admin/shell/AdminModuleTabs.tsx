"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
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
  const [indicator, setIndicator] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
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
      const width = nodeRect.width;
      setIndicator((prev) =>
        Math.abs(prev.left - left) < 0.5 && Math.abs(prev.width - width) < 0.5 && prev.visible
          ? prev
          : { left, width, visible: true }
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

  // Row 1 overflow (keeps the primary bar unchanged)
  const [row1MoreOpen, setRow1MoreOpen] = useState(false);
  const row1MoreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setRow1MoreOpen(false);
  }, [pathname, search]);
  useEffect(() => {
    if (!row1MoreOpen) return;
    const onDown = (e: PointerEvent) => {
      if (row1MoreRef.current && !row1MoreRef.current.contains(e.target as Node)) {
        setRow1MoreOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [row1MoreOpen]);

  const row1Primary = row1Items.length > 5 ? row1Items.slice(0, 5) : row1Items;
  const row1Overflow = row1Items.length > 5 ? row1Items.slice(5) : [];
  const row1OverflowActive = row1Overflow.some((i) => i.active);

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
              className="admin-floating-indicator pointer-events-none absolute top-1.5 bottom-1.5 rounded-[16px]"
              style={{
                left: 0,
                width: indicator.width,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
              }}
              aria-hidden
            />
          )}
          {row1Primary.map((item) => (
            <Link
              key={item.id}
              href={item.href}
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
          {row1Overflow.length > 0 && (
            <div ref={row1MoreRef} className="relative z-20">
              <button
                type="button"
                onClick={() => setRow1MoreOpen((o) => !o)}
                aria-expanded={row1MoreOpen}
                className={`admin-floating-tab inline-flex items-center gap-1.5 rounded-[16px] px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  row1OverflowActive ? "is-active" : ""
                }`}
              >
                <span>{isArabic ? "المزيد" : "More"}</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${row1MoreOpen ? "rotate-180" : ""}`} />
              </button>
              {row1MoreOpen && (
                <div className="admin-more-popover absolute end-0 top-full z-[85] mt-2 min-w-52 rounded-2xl p-1.5">
                  {row1Overflow.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setRow1MoreOpen(false)}
                      className={`admin-more-popover-item flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                        item.active ? "is-active" : ""
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="rounded-full bg-[var(--admin-warn)] px-2 py-0.5 text-[10px] font-bold text-white">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Secondary tabs (underline style, horizontally scrollable) */}
      {showRow2 && (
        <SubTabs items={subTabItems} activeId={activeSubTabId} ariaLabel={module.label} />
      )}
    </div>
  );
}
