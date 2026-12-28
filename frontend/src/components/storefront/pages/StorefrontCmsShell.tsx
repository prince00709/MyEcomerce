"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
} from "lucide-react";
import { prefersReducedMotion, subscribeAdminFrame } from "@/lib/admin-motion-loop";
import { resolveCmsPageTheme, type CmsPageTheme } from "./cms-page-themes";
import { StorefrontCardStretchEffect } from "./StorefrontCardStretchEffect";
import { tr } from "@/lib/i18n";

export interface CmsTocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface CmsPageStyleConfig {
  header_color?: string | null;
  banner_url?: string | null;
  layout_width?: "narrow" | "standard" | "wide";
  animations_enabled?: boolean;
}

interface StorefrontCmsShellProps {
  slug: string;
  title: string;
  subtitle?: string | null;
  updatedLabel?: string | null;
  readingTimeLabel?: string | null;
  bannerUrl?: string | null;
  customHeaderColor?: string | null;
  animationsEnabled?: boolean;
  headerActions?: React.ReactNode;
  headings?: CmsTocHeading[];
  activeHeadingId?: string;
  onSelectHeading?: (id: string) => void;
  sidebarExtra?: React.ReactNode;
  containerWidth?: "narrow" | "standard" | "wide";
  isPreview?: boolean;
  children: React.ReactNode;
}

const WIDTH_CLASS: Record<"narrow" | "standard" | "wide", string> = {
  narrow: "max-w-4xl",
  standard: "max-w-6xl",
  wide: "max-w-7xl",
};

/**
 * Shared public CMS layout (Phases 2 & 3):
 * - Refined modern editorial header with subtle ambient mesh lighting & sleek scalloped edge
 * - GPU-composited reading progress bar (scaleX, zero layout recalc)
 * - Off-screen-paused header parallax via shared rAF loop (zero scroll hijacking)
 * - Section reveal Observer on cards/blocks (long reading text blocks stay stationary)
 * - Mouse-follow card stretch on desktop (.cms-card-interactive) + tap scale on touch
 * - Sticky desktop Table of Contents + mobile dropdown TOC
 */
export function StorefrontCmsShell({
  slug,
  title,
  subtitle,
  updatedLabel,
  readingTimeLabel,
  bannerUrl,
  customHeaderColor,
  animationsEnabled = true,
  headerActions,
  headings = [],
  activeHeadingId = "",
  onSelectHeading,
  sidebarExtra,
  containerWidth = "standard",
  isPreview = false,
  children,
}: StorefrontCmsShellProps) {
  const theme: CmsPageTheme = resolveCmsPageTheme(slug, customHeaderColor);
  const BadgeIcon = theme.icon;
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const parallaxRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const hasSidebar = headings.length > 0 || Boolean(sidebarExtra);
  const currentHeadingText =
    headings.find((h) => h.id === activeHeadingId)?.text || headings[0]?.text || tr("Jump to section");

  // Single shared rAF scroll handler: reading progress bar + subtle header parallax (paused when idle/off-screen)
  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const reduced = prefersReducedMotion() || !animationsEnabled;

    let unsubscribe: (() => void) | null = null;
    const update = () => {
      unsubscribe = null;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, scrollY / docHeight));

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      if (!reduced && headerRef.current && parallaxRef.current) {
        const headerHeight = headerRef.current.offsetHeight;
        if (scrollY <= headerHeight + 80) {
          const offset = Math.min(36, scrollY * 0.16);
          parallaxRef.current.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
        }
      }
      return false;
    };

    const schedule = () => {
      if (unsubscribe) return;
      unsubscribe = subscribeAdminFrame(update);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (unsubscribe) unsubscribe();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [animationsEnabled, isPreview]);

  // Scroll-triggered reveal observer for all cards, sidebar blocks, and major content sections
  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const root = rootRef.current;
    if (!root) return;

    const candidates = Array.from(
      root.querySelectorAll<HTMLElement>(
        [
          ".cms-reveal-item",
          ".cms-card-interactive",
          "article",
          "aside > div",
          ".cms-prose > h2",
          ".cms-prose > blockquote",
          ".cms-prose > details",
          ".cms-prose > table",
          ".cms-prose > [data-cms-block]",
        ].join(", ")
      )
    );
    if (candidates.length === 0) return;

    const reduced = !animationsEnabled || prefersReducedMotion() || typeof IntersectionObserver === "undefined";
    if (reduced) {
      candidates.forEach((el) => {
        el.classList.add("cms-reveal-item", "is-revealed");
      });
      return;
    }

    const vh = window.innerHeight || 900;
    const toObserve: HTMLElement[] = [];
    let aboveFoldIdx = 0;

    candidates.forEach((el) => {
      el.classList.add("cms-reveal-item");
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.94) {
        // Non-uniform subtle entrance for above-the-fold cards
        const delays = [0, 35, 65, 90, 110];
        const delay = delays[Math.min(aboveFoldIdx, delays.length - 1)];
        aboveFoldIdx += 1;
        el.style.transitionDelay = `${delay}ms`;
        window.requestAnimationFrame(() => {
          el.classList.add("is-revealed");
          window.setTimeout(() => {
            el.style.removeProperty("transition-delay");
          }, 360);
        });
      } else {
        toObserve.push(el);
      }
    });

    if (toObserve.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.04 }
    );
    toObserve.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [animationsEnabled, isPreview, slug]);

  const handleTocClick = (id: string) => {
    onSelectHeading?.(id);
    setMobileTocOpen(false);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }
  };

  const scallopPatternId = `cms-scallop-${slug.replace(/[^a-z0-9]/gi, "") || "page"}-${isPreview ? "prev" : "live"}`;

  return (
    <div
      ref={rootRef}
      className="cms-public-page min-h-screen bg-[#FAF8F5] text-slate-900"
      data-cms-motion={animationsEnabled ? "on" : "off"}
      style={
        {
          "--cms-accent": theme.accent,
          "--cms-accent-deep": theme.accentDeep,
          "--cms-accent-soft": theme.accentSoft,
          "--cms-accent-border": theme.accentBorder,
        } as React.CSSProperties
      }
    >
      {/* Top GPU-Composited Reading Progress Bar */}
      {!isPreview && (
        <div
          aria-hidden
          className="cms-no-print pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] bg-transparent"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left rtl:origin-right"
            style={{
              background: `linear-gradient(90deg, ${theme.accent}, ${theme.accentDeep})`,
              transform: "scaleX(0)",
            }}
          />
        </div>
      )}

      {/* Refined Modern Editorial Header with Subtle Scalloped Bottom Edge */}
      <header
        ref={headerRef}
        className="relative overflow-hidden text-white"
        style={{ background: theme.headerGradient }}
      >
        {/* Parallax Ambient Backdrop Layer */}
        <div ref={parallaxRef} aria-hidden className="pointer-events-none absolute -inset-y-10 inset-x-0">
          {bannerUrl ? (
            <div
              className="absolute inset-0 bg-cover bg-center opacity-22 mix-blend-luminosity"
              style={{ backgroundImage: `url(${bannerUrl})` }}
            />
          ) : null}
          {/* Soft architectural radial light blooms (replaces retro stripes) */}
          <div
            className="absolute -top-24 start-[8%] h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{ background: "radial-gradient(circle, rgba(255,255,255,0.55) 0%, transparent 70%)" }}
          />
          <div
            className="absolute -bottom-20 end-[6%] h-80 w-80 rounded-full opacity-25 blur-3xl"
            style={{ background: "radial-gradient(circle, rgba(255,255,255,0.4) 0%, transparent 72%)" }}
          />
          {/* Subtle architectural dot grid & geometric ring accent */}
          <div className="cms-header-mesh absolute inset-0 opacity-60" />
          <svg
            viewBox="0 0 400 400"
            className="absolute -end-16 -top-12 hidden h-80 w-80 text-white/[0.08] lg:block"
            fill="none"
          >
            <circle cx="200" cy="200" r="150" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="200" cy="200" r="105" stroke="currentColor" strokeWidth="1.2" strokeDasharray="6 8" />
            <circle cx="200" cy="200" r="58" stroke="currentColor" strokeWidth="1" />
          </svg>
        </div>

        {/* Crisp top hairline & soft bottom depth gradient */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/20"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/20"
        />

        <div className={`sg-container relative z-10 ${WIDTH_CLASS[containerWidth]} pt-9 pb-14 sm:pt-12 sm:pb-16`}>
          {/* Breadcrumb */}
          <nav
            aria-label={tr("Breadcrumb")}
            className="mb-4 flex flex-wrap items-center gap-1.5 text-xs font-medium text-white/75"
          >
            <Link href="/" className="transition hover:text-white">
              {tr("Home")}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-white/45 rtl:rotate-180" />
            <span className="font-semibold text-white">{title}</span>
          </nav>

          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/12 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/95 backdrop-blur-md">
                <BadgeIcon className="h-3.5 w-3.5" />
                {tr(theme.badgeLabel)}
              </span>

              <h1 className="cms-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
                {title}
              </h1>

              {subtitle ? (
                <p className="max-w-2xl text-sm leading-relaxed text-white/88 sm:text-[15px]">
                  {subtitle}
                </p>
              ) : null}

              {(updatedLabel || readingTimeLabel) && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs font-semibold text-white/90">
                  {updatedLabel ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/15 px-3 py-1 backdrop-blur-xs">
                      <Clock className="h-3.5 w-3.5 text-white/80" />
                      {updatedLabel}
                    </span>
                  ) : null}
                  {readingTimeLabel ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/15 px-3 py-1 backdrop-blur-xs">
                      <BookOpen className="h-3.5 w-3.5 text-white/80" />
                      {readingTimeLabel}
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            {headerActions ? (
              <div className="cms-no-print flex flex-wrap items-center gap-2">{headerActions}</div>
            ) : null}
          </div>
        </div>

        {/* Sleek Architectural Scalloped Market-Awning Bottom Edge */}
        <div aria-hidden className="pointer-events-none relative z-10 -mb-px w-full overflow-hidden leading-none">
          <svg
            viewBox="0 0 1440 24"
            preserveAspectRatio="none"
            className="block h-4 w-full sm:h-5"
          >
            <defs>
              <pattern
                id={scallopPatternId}
                width="60"
                height="24"
                patternUnits="userSpaceOnUse"
              >
                <path d="M0 24 L0 8 Q30 24 60 8 L60 24 Z" fill="#FAF8F5" />
              </pattern>
            </defs>
            <rect width="1440" height="24" fill={`url(#${scallopPatternId})`} />
          </svg>
        </div>
      </header>

      {/* Main Content Area */}
      <div className={`sg-container ${WIDTH_CLASS[containerWidth]} py-8 sm:py-12`}>
        {/* Mobile & Tablet Sticky Dropdown Table of Contents */}
        {headings.length > 0 && (
          <div className="cms-no-print sticky top-3 z-20 mb-6 lg:hidden">
            <div
              className="overflow-hidden rounded-2xl border bg-white/95 shadow-sm backdrop-blur-md"
              style={{ borderColor: "var(--cms-accent-border)" }}
            >
              <button
                type="button"
                aria-expanded={mobileTocOpen}
                onClick={() => setMobileTocOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start text-xs font-bold text-slate-900 transition active:scale-[0.99] cursor-pointer"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0" style={{ color: "var(--cms-accent)" }} />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {tr("On this page")}:
                  </span>
                  <span className="truncate font-bold text-slate-900">{currentHeadingText}</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    mobileTocOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {mobileTocOpen && (
                <nav
                  aria-label={tr("Table of contents")}
                  className="max-h-72 space-y-1 overflow-y-auto border-t border-slate-100 px-3 py-2.5"
                >
                  {headings.map((h) => {
                    const isActive = activeHeadingId === h.id;
                    return (
                      <a
                        key={h.id}
                        href={`#${h.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          handleTocClick(h.id);
                        }}
                        className={`block rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          h.level === 3 ? "ps-6 text-[11px]" : ""
                        }`}
                        style={
                          isActive
                            ? { background: "var(--cms-accent-soft)", color: "var(--cms-accent-deep)" }
                            : { color: "#475569" }
                        }
                      >
                        {h.text}
                      </a>
                    );
                  })}
                </nav>
              )}
            </div>
          </div>
        )}

        {/* Grid: White Reading Surface + Optional Desktop Sticky Sidebar */}
        <div className={hasSidebar ? "grid items-start gap-8 lg:grid-cols-12" : ""}>
          <div className={hasSidebar ? "lg:col-span-8" : ""}>{children}</div>

          {hasSidebar && (
            <aside className="cms-no-print space-y-5 lg:sticky lg:top-24 lg:col-span-4">
              {headings.length > 0 && (
                <div className="cms-reveal-item hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)] lg:block">
                  <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-lg"
                      style={{ background: "var(--cms-accent-soft)", color: "var(--cms-accent-deep)" }}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="cms-heading text-sm font-extrabold text-slate-900">
                      {tr("Table of Contents")}
                    </h2>
                  </div>

                  <nav aria-label={tr("Table of contents")} className="space-y-1">
                    {headings.map((h) => {
                      const isActive = activeHeadingId === h.id;
                      return (
                        <a
                          key={h.id}
                          href={`#${h.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            handleTocClick(h.id);
                          }}
                          className={`group flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors duration-150 ${
                            h.level === 3 ? "ps-6 text-[11px]" : ""
                          }`}
                          style={
                            isActive
                              ? {
                                  background: "var(--cms-accent-soft)",
                                  color: "var(--cms-accent-deep)",
                                  boxShadow: "inset 3px 0 0 var(--cms-accent)",
                                }
                              : { color: "#475569" }
                          }
                        >
                          <span className="leading-snug">{h.text}</span>
                        </a>
                      );
                    })}
                  </nav>
                </div>
              )}

              {sidebarExtra}
            </aside>
          )}
        </div>
      </div>

      {!isPreview && <StorefrontCardStretchEffect enabled={animationsEnabled} />}
    </div>
  );
}
