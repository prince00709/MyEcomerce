"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import {
  POPUP_DELAY_MS,
  readPopupDismissed,
  savePopupDismissed,
} from "@/lib/storefront-preferences";
import { tr } from "@/lib/i18n";

const BRAND_GRADIENT = "linear-gradient(135deg, var(--sg-red, #E31824) 0%, #ff7a45 100%)";

/**
 * Storefront welcome popup. Opens after a short delay when enabled by the admin,
 * can be closed with the button, Escape key or backdrop click, and remembers the
 * dismissal so it does not reopen on refresh or navigation.
 */
export function WelcomePopup() {
  const { bootstrap, isArabic } = useApp();
  const reduceMotion = useReducedMotion();
  const appearance = bootstrap?.website?.appearance;
  const enabled = Boolean(appearance?.show_website_popup);
  const title = (bootstrap?.localized_site?.website_popup_title || appearance?.website_popup_title || "").trim();
  const content = (bootstrap?.localized_site?.website_popup_content || appearance?.website_popup_content || "").trim();
  const hasContent = Boolean(title || content);

  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const dismiss = useCallback(() => {
    savePopupDismissed();
    setOpen(false);
    const previous = previousFocusRef.current;
    if (previous && typeof previous.focus === "function") {
      previous.focus();
    }
  }, []);

  useEffect(() => {
    if (!enabled || !hasContent) {
      setOpen(false);
      return;
    }
    if (readPopupDismissed()) return;

    const timer = window.setTimeout(() => {
      if (readPopupDismissed()) return;
      previousFocusRef.current =
        typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
      setOpen(true);
    }, POPUP_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [enabled, hasContent, title, content]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, dismiss]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="sg-welcome-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) dismiss();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sg-welcome-popup-title"
            aria-describedby={content ? "sg-welcome-popup-content" : undefined}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8, y: 34 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 18 }}
            transition={
              reduceMotion
                ? { duration: 0.15 }
                : { type: "spring", stiffness: 300, damping: 14, mass: 0.85 }
            }
            className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-white/60 bg-white shadow-[0_36px_90px_-24px_rgba(2,6,23,0.65)]"
          >
            <div
              className="relative flex h-32 items-center justify-center overflow-hidden"
              style={{
                background:
                  "radial-gradient(circle at 18% 18%, rgba(255,255,255,0.24), transparent 45%), linear-gradient(135deg, #111827 0%, var(--sg-red, #E31824) 100%)",
              }}
            >
              <span
                className="pointer-events-none absolute -left-8 -top-10 h-28 w-28 rounded-full bg-white/10"
                aria-hidden="true"
              />
              <span
                className="pointer-events-none absolute -bottom-12 right-6 h-32 w-32 rounded-full bg-white/10"
                aria-hidden="true"
              />
              <span
                className="pointer-events-none absolute right-16 top-5 h-3 w-3 rounded-full bg-amber-300/80"
                aria-hidden="true"
              />

              <motion.div
                animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white shadow-[0_18px_30px_-14px_rgba(0,0,0,0.55)] backdrop-blur-sm"
              >
                <Sparkles className="h-7 w-7" aria-hidden="true" />
              </motion.div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={dismiss}
                aria-label={tr("Close popup")}
                className="absolute end-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="px-6 pb-6 pt-5 text-center sm:px-7 sm:pb-7">
              <h2
                id="sg-welcome-popup-title"
                className="text-xl font-black leading-snug tracking-tight text-[var(--sg-black)] sm:text-2xl"
              >
                {title || (tr("Welcome"))}
              </h2>
              {content && (
                <p
                  id="sg-welcome-popup-content"
                  className="mx-auto mt-2.5 max-w-sm whitespace-pre-line text-sm leading-relaxed text-[var(--sg-ink-2)]"
                >
                  {content}
                </p>
              )}

              <button
                type="button"
                onClick={dismiss}
                className="group mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold text-white shadow-[0_16px_30px_-14px_var(--sg-red,#E31824)] transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 cursor-pointer"
                style={{ background: BRAND_GRADIENT }}
              >
                {tr("Got it")}
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
