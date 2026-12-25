"use client";

import React, { useEffect, useRef, useState } from "react";

export type ScrollRevealVariant =
  | "fade-up"
  | "slide-left"
  | "slide-right"
  | "zoom-in"
  | "flip-up"
  | "blur-rise"
  | "clip-reveal";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  /** Distinct entrance style per section */
  variant?: ScrollRevealVariant;
  /** Optional stagger delay in ms */
  delayMs?: number;
  /** Transition duration in ms (default: 720) */
  durationMs?: number;
}

function getHiddenStyles(variant: ScrollRevealVariant): React.CSSProperties {
  switch (variant) {
    case "slide-left":
      return {
        opacity: 0,
        transform: "translate3d(68px, 0, 0) scale(0.98)",
      };
    case "slide-right":
      return {
        opacity: 0,
        transform: "translate3d(-68px, 0, 0) scale(0.98)",
      };
    case "zoom-in":
      return {
        opacity: 0,
        transform: "translate3d(0, 36px, 0) scale(0.90)",
      };
    case "flip-up":
      return {
        opacity: 0,
        transform: "perspective(1100px) rotateX(12deg) translate3d(0, 52px, 0) scale(0.96)",
        transformOrigin: "center top",
      };
    case "blur-rise":
      return {
        opacity: 0,
        transform: "translate3d(0, 48px, 0) scale(0.97)",
        filter: "blur(8px)",
      };
    case "clip-reveal":
      return {
        opacity: 0,
        transform: "translate3d(0, 32px, 0)",
        clipPath: "inset(0 0 18% 0 round 16px)",
      };
    case "fade-up":
    default:
      return {
        opacity: 0,
        transform: "translate3d(0, 56px, 0) scale(0.97)",
      };
  }
}

function getVisibleStyles(variant: ScrollRevealVariant): React.CSSProperties {
  const base: React.CSSProperties = {
    opacity: 1,
    transform:
      variant === "flip-up"
        ? "perspective(1100px) rotateX(0deg) translate3d(0, 0, 0) scale(1)"
        : "translate3d(0, 0, 0) scale(1)",
  };
  if (variant === "blur-rise") {
    base.filter = "blur(0px)";
  }
  if (variant === "clip-reveal") {
    base.clipPath = "inset(0 0 0% 0 round 0px)";
  }
  return base;
}

/**
 * Distinct per-section scroll animations following Emil Kowalski's motion craft:
 * - GPU-composited transforms & opacity (with optional blur/clip-path)
 * - Uses `--sg-ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`)
 * - Plays once on scroll entry, never blocks interaction, and respects `prefers-reduced-motion`
 */
export function ScrollReveal({
  children,
  className = "",
  variant = "fade-up",
  delayMs = 0,
  durationMs = 740,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) {
      setReducedMotion(true);
      setVisible(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        rootMargin: "0px 0px -75px 0px",
        threshold: 0.08,
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const stateStyle = visible ? getVisibleStyles(variant) : getHiddenStyles(variant);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        ...stateStyle,
        transition: `opacity ${durationMs}ms var(--sg-ease-out) ${delayMs}ms, transform ${durationMs}ms var(--sg-ease-out) ${delayMs}ms, filter ${durationMs}ms var(--sg-ease-out) ${delayMs}ms, clip-path ${durationMs}ms var(--sg-ease-out) ${delayMs}ms`,
        willChange: visible ? "auto" : "transform, opacity",
      }}
    >
      {children}
    </div>
  );
}
