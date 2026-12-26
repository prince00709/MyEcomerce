"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { LiquidModalShell } from "@/components/admin/modal/LiquidModalShell";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const OPEN_SPRING = { type: "spring" as const, stiffness: 280, damping: 32, mass: 0.92 };
const CLOSE_SPRING = { type: "spring" as const, stiffness: 340, damping: 36, mass: 0.88 };
const DRAWER_OPEN_SPRING = { type: "spring" as const, stiffness: 260, damping: 34, mass: 0.95 };
const DRAWER_CLOSE_SPRING = { type: "spring" as const, stiffness: 300, damping: 36, mass: 0.9 };

let lockCount = 0;
let savedOverflow = "";
let savedPadding = "";
const closeStack: Array<() => void> = [];

type OriginBox = {
  x: number;
  y: number;
  scale: number;
  opacity: number;
};

type OriginModalProps = {
  open: boolean;
  origin: HTMLElement | null;
  onClose: () => void;
  labelledBy?: string;
  variant?: "center" | "right";
  children: React.ReactNode;
};

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function originVisible(origin: HTMLElement | null) {
  if (!origin || !origin.isConnected) return false;
  const rect = origin.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  return rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
}

function measureOrigin(panel: DOMRect, origin: HTMLElement | null, variant: "center" | "right"): OriginBox {
  if (variant === "right") {
    const rtl = document.documentElement.dir === "rtl";
    const travel = panel.width + 36;
    return { x: rtl ? -travel : travel, y: 0, scale: 1, opacity: 1 };
  }
  if (!originVisible(origin) || !origin) {
    return { x: 0, y: 0, scale: 0.96, opacity: 0 };
  }
  const rect = origin.getBoundingClientRect();
  const scale = Math.min(0.46, Math.max(0.16, Math.max(rect.width, rect.height) / Math.max(panel.width, panel.height, 1)));
  return {
    x: rect.left + rect.width / 2 - (panel.left + panel.width / 2),
    y: rect.top + rect.height / 2 - (panel.top + panel.height / 2),
    scale,
    opacity: 0.35,
  };
}

function focusables(root: HTMLElement) {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.hasAttribute("disabled") && el.tabIndex !== -1 && el.offsetParent !== null);
}

export function OriginModal({
  open,
  origin,
  onClose,
  labelledBy,
  variant = "center",
  children,
}: OriginModalProps) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"opening" | "open" | "closing">("opening");
  const [from, setFrom] = useState<OriginBox>({ x: 0, y: 16, scale: 0.92, opacity: 0 });
  const [ready, setReady] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelNode, setPanelNode] = useState<HTMLDivElement | null>(null);
  const originRef = useRef<HTMLElement | null>(origin);
  const closeRef = useRef(onClose);
  const phaseRef = useRef(phase);
  const restoreFocus = useRef<HTMLElement | null>(null);

  closeRef.current = onClose;
  phaseRef.current = phase;
  if (origin) originRef.current = origin;

  useEffect(() => {
    setHost(document.querySelector<HTMLElement>(".admin-portal") || document.body);
  }, []);

  useEffect(() => {
    if (open) {
      restoreFocus.current = originRef.current;
      setMounted(true);
      setReady(false);
      setPhase("opening");
      return;
    }
    if (mounted && phaseRef.current !== "closing") setPhase("closing");
  }, [open, mounted]);

  useLayoutEffect(() => {
    if (!mounted || !panelNode) return;
    if (ready && phase !== "closing") return;
    const rect = panelNode.getBoundingClientRect();
    if (prefersReducedMotion()) {
      setFrom({ x: 0, y: 0, scale: 1, opacity: 0 });
    } else {
      setFrom(measureOrigin(rect, originRef.current, variant));
    }
    if (!ready) setReady(true);
  }, [mounted, panelNode, phase, ready, variant]);

  useEffect(() => {
    if (!mounted) return;
    const body = document.body;
    if (lockCount === 0) {
      savedOverflow = body.style.overflow;
      savedPadding = body.style.paddingRight;
      const gap = window.innerWidth - document.documentElement.clientWidth;
      body.style.overflow = "hidden";
      if (gap > 0) body.style.paddingRight = `${gap}px`;
    }
    lockCount += 1;

    const closeTop = () => {
      if (phaseRef.current === "open") closeRef.current();
    };
    closeStack.push(closeTop);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (closeStack[closeStack.length - 1] !== closeTop) return;
        event.preventDefault();
        closeTop();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const items = focusables(panelRef.current);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    const focusTimer = window.setTimeout(() => {
      const first = panelRef.current ? focusables(panelRef.current)[0] : null;
      first?.focus();
    }, 40);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      const index = closeStack.lastIndexOf(closeTop);
      if (index >= 0) closeStack.splice(index, 1);
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        body.style.overflow = savedOverflow;
        body.style.paddingRight = savedPadding;
      }
      restoreFocus.current?.focus?.();
    };
  }, [mounted]);

  if (!mounted || !host) return null;

  const reduced = typeof window !== "undefined" && prefersReducedMotion();
  const target = phase === "closing" ? from : { x: 0, y: 0, scale: 1, opacity: 1 };
  const motionTransition = reduced
    ? { duration: 0.18, ease: EASE }
    : variant === "right"
      ? phase === "closing"
        ? DRAWER_CLOSE_SPRING
        : DRAWER_OPEN_SPRING
      : phase === "closing"
        ? CLOSE_SPRING
        : OPEN_SPRING;

  const requestClose = () => {
    if (phaseRef.current !== "open") return;
    closeRef.current();
  };

  return createPortal(
    <div
      data-admin-modal=""
      data-no-modal-fx=""
      className={`fixed inset-0 z-[90] flex ${variant === "right" ? "justify-end" : "items-center justify-center p-4"}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <motion.div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[6px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: phase === "closing" ? 0 : 1 }}
        transition={reduced ? { duration: 0.18, ease: EASE } : { duration: phase === "closing" ? 0.28 : 0.36, ease: EASE }}
      />
      <motion.div
        key={ready ? "ready" : "measure"}
        ref={(node) => {
          panelRef.current = node;
          setPanelNode(node);
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`relative z-10 overflow-visible ${variant === "right" ? "h-full w-full max-w-md" : "w-full max-w-lg"}`}
        initial={ready ? from : false}
        animate={ready ? target : { opacity: 0 }}
        transition={ready ? motionTransition : { duration: 0 }}
        style={{ transformOrigin: "center center", visibility: ready ? "visible" : "hidden" }}
        onAnimationComplete={() => {
          if (!ready) return;
          if (phaseRef.current === "opening") setPhase("open");
          if (phaseRef.current === "closing") {
            setMounted(false);
            setReady(false);
          }
        }}
      >
        <motion.div
          className="h-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: phase === "closing" ? 0 : ready ? 1 : 0 }}
          transition={{
            duration: phase === "closing" ? 0.16 : 0.24,
            delay: phase === "opening" && !reduced && variant === "center" ? 0.06 : 0,
            ease: EASE,
          }}
        >
          <LiquidModalShell active={phase === "open"} variant={variant}>
            {children}
          </LiquidModalShell>
        </motion.div>
      </motion.div>
    </div>,
    host
  );
}
