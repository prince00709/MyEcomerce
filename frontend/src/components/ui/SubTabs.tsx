"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export interface SubTabItem {
  id: string;
  label: string;
  href?: string;
  icon?: React.ReactNode;
  badge?: number;
  active?: boolean;
  /** Draw a thin divider before this tab (starts a new group). */
  groupStart?: boolean;
}

interface SubTabsProps {
  items: SubTabItem[];
  /** Id of the active tab. When omitted, each item's `active` flag is used. */
  activeId?: string | null;
  /** Called when a tab is clicked (useful with button tabs and `onChange`). */
  onChange?: (id: string) => void;
  ariaLabel?: string;
  className?: string;
  onLinkClick?: (event: React.MouseEvent<HTMLAnchorElement>, item: SubTabItem) => void;
  onLinkPrefetch?: (item: SubTabItem) => void;
}

/**
 * Secondary tab bar with a GPU-accelerated sliding active indicator.
 * Supports mouse-wheel horizontal scroll, click-drag scroll, and overflow arrows.
 */
export function SubTabs({ items, activeId, onChange, ariaLabel, className, onLinkClick, onLinkPrefetch }: SubTabsProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ active: false, startX: 0, startScroll: 0, moved: false });
  const hasMeasuredRef = useRef(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [indicator, setIndicator] = useState<{ left: number; width: number; height: number; top: number; ready: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    height: 0,
    top: 0,
    ready: false,
    animate: false,
  });

  const isActive = (item: SubTabItem) =>
    activeId !== undefined && activeId !== null ? item.id === activeId : Boolean(item.active);

  const activeKey = activeId ?? items.find((i) => i.active)?.id ?? "";

  const measureIndicator = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const activeNode = list.querySelector<HTMLElement>('[data-subtab-active="true"]');
    if (!activeNode) {
      setIndicator((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const nextLeft = activeNode.offsetLeft;
    const nextTop = activeNode.offsetTop;
    const nextWidth = activeNode.offsetWidth;
    const nextHeight = activeNode.offsetHeight;
    const shouldAnimate = hasMeasuredRef.current;
    hasMeasuredRef.current = true;
    setIndicator((prev) => {
      if (
        prev.ready &&
        prev.left === nextLeft &&
        prev.top === nextTop &&
        prev.width === nextWidth &&
        prev.height === nextHeight &&
        prev.animate === shouldAnimate
      ) {
        return prev;
      }
      return {
        left: nextLeft,
        top: nextTop,
        width: nextWidth,
        height: nextHeight,
        ready: true,
        animate: shouldAnimate,
      };
    });
  }, []);

  const syncScrollEdges = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxScroll = scroller.scrollWidth - scroller.clientWidth;
    if (maxScroll <= 2) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const left = Math.abs(scroller.scrollLeft);
    setCanScrollLeft(left > 4);
    setCanScrollRight(left < maxScroll - 4);
  }, []);

  useLayoutEffect(() => {
    measureIndicator();
  }, [activeKey, items, measureIndicator]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const reveal = () => {
      measureIndicator();
      const node = scroller.querySelector<HTMLElement>('[data-subtab-active="true"]');
      if (node) {
        const view = scroller.getBoundingClientRect();
        const tab = node.getBoundingClientRect();
        if (tab.left < view.left + 8) {
          scroller.scrollBy({ left: tab.left - view.left - 16, behavior: "smooth" });
        } else if (tab.right > view.right - 8) {
          scroller.scrollBy({ left: tab.right - view.right + 16, behavior: "smooth" });
        }
      }
      syncScrollEdges();
    };
    const frame = window.requestAnimationFrame(reveal);
    return () => window.cancelAnimationFrame(frame);
  }, [activeKey, items, syncScrollEdges, measureIndicator]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const onWheel = (e: WheelEvent) => {
      if (scroller.scrollWidth <= scroller.clientWidth + 1) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta === 0) return;
      e.preventDefault();
      scroller.scrollLeft += delta;
      syncScrollEdges();
    };

    const onScroll = () => syncScrollEdges();
    const onResize = () => {
      syncScrollEdges();
      measureIndicator();
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(scroller);
    if (listRef.current) ro?.observe(listRef.current);

    scroller.addEventListener("wheel", onWheel, { passive: false });
    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    syncScrollEdges();

    return () => {
      ro?.disconnect();
      scroller.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [items, syncScrollEdges, measureIndicator]);

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const scroller = scrollerRef.current;
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 1) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startScroll: scroller.scrollLeft,
      moved: false,
    };
  };

  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      setDragging(true);
    }
    if (drag.moved) {
      e.preventDefault();
      scroller.scrollLeft = drag.startScroll - dx;
      syncScrollEdges();
    }
  };

  const endDrag = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    if (dragRef.current.moved) {
      setDragging(false);
      window.setTimeout(() => {
        dragRef.current.moved = false;
      }, 0);
    }
  };

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const scrollByStep = (direction: -1 | 1) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const step = Math.max(220, Math.round(scroller.clientWidth * 0.55));
    scroller.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    const nodes = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []);
    if (nodes.length === 0) return;
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    const isRtl = typeof document !== "undefined" && document.documentElement.dir === "rtl";
    let next = current < 0 ? 0 : current;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = nodes.length - 1;
    else if (e.key === "ArrowRight") next = (next + (isRtl ? -1 : 1) + nodes.length) % nodes.length;
    else if (e.key === "ArrowLeft") next = (next + (isRtl ? 1 : -1) + nodes.length) % nodes.length;
    e.preventDefault();
    nodes[next]?.focus();
  };

  return (
    <div className={cn("relative flex items-center gap-1.5", className)}>
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          aria-label={tr("Scroll tabs left")}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-sm transition hover:border-[var(--admin-accent-strong)] active:scale-95 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}

      <div
        ref={scrollerRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onClickCapture={onClickCapture}
        className={cn(
          "min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          dragging ? "cursor-grabbing select-none" : ""
        )}
      >
        <div
          ref={listRef}
          role="tablist"
          aria-label={ariaLabel}
          aria-orientation="horizontal"
          onKeyDown={onKeyDown}
          className="relative flex min-w-max items-center gap-1.5 py-0.5"
        >
          {indicator.ready && (
            <span
              aria-hidden
              className={cn(
                "admin-subtab-indicator pointer-events-none absolute left-0 top-0 z-[1] rounded-full",
                !indicator.animate && "is-instant"
              )}
              style={{
                width: `${indicator.width}px`,
                height: `${indicator.height}px`,
                transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
              }}
            />
          )}

          {items.map((item) => {
            const active = isActive(item);
            const divider = item.groupStart ? (
              <span aria-hidden className="mx-2.5 h-6 w-[2px] shrink-0 rounded-full bg-[var(--admin-muted)]/40" />
            ) : null;
            const tabClass = cn(
              "admin-subtab-btn relative z-[2] inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold leading-none outline-none shadow-2xs cursor-pointer",
              "focus-visible:ring-2 focus-visible:ring-[var(--admin-accent-strong)]/50",
              active
                ? indicator.ready
                  ? "is-active border-transparent bg-transparent text-[var(--admin-accent-ink)]"
                  : "is-active border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
            );
            const content = (
              <>
                {item.icon && <span className="flex shrink-0 items-center">{item.icon}</span>}
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                      active
                        ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink,#fff)]"
                        : "bg-[var(--admin-line)] text-[var(--admin-muted)]"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            );

            const tab = item.href ? (
              <Link
                key={item.id}
                href={item.href}
                draggable={false}
                role="tab"
                aria-selected={active}
                aria-current={active ? "page" : undefined}
                tabIndex={active ? 0 : -1}
                data-subtab-active={active ? "true" : undefined}
                onClick={(event) => {
                  onLinkClick?.(event, item);
                  onChange?.(item.id);
                }}
                onMouseEnter={() => onLinkPrefetch?.(item)}
                onFocus={() => onLinkPrefetch?.(item)}
                className={tabClass}
              >
                {content}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                data-subtab-active={active ? "true" : undefined}
                onClick={() => onChange?.(item.id)}
                className={tabClass}
              >
                {content}
              </button>
            );
            return (
              <React.Fragment key={item.id}>
                {divider}
                {tab}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          aria-label={tr("Scroll tabs right")}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-sm transition hover:border-[var(--admin-accent-strong)] active:scale-95 cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
