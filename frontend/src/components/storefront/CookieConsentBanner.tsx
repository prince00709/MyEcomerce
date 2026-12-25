"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Cookie, Lock, Settings2, X } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import {
  readCookieConsent,
  saveCookieConsent,
  type CookieConsentRecord,
} from "@/lib/storefront-preferences";

const DEFAULT_TEXT =
  "We use cookies to improve your browsing experience, measure traffic, and show relevant offers.";

const BRAND_GRADIENT = "linear-gradient(135deg, var(--sg-red, #E31824) 0%, #ff7a45 100%)";

function ConsentOption({
  title,
  description,
  checked,
  locked = false,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  locked?: boolean;
  onChange?: (next: boolean) => void;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition ${
        checked
          ? "border-[var(--sg-red)]/25 bg-white shadow-[0_10px_24px_-20px_rgba(227,24,36,0.7)]"
          : "border-[var(--sg-border)] bg-white/70"
      }`}
    >
      <div className="min-w-0">
        <p className="text-xs font-extrabold text-[var(--sg-black)]">{title}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--sg-muted)]">{description}</p>
      </div>
      {locked ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--sg-surface)] px-2 py-1 text-[10px] font-bold text-[var(--sg-muted)]">
          <Lock className="h-3 w-3" aria-hidden="true" />
        </span>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={title}
          onClick={() => onChange?.(!checked)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
            checked ? "" : "bg-slate-300"
          }`}
          style={checked ? { background: BRAND_GRADIENT } : undefined}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${
              checked ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      )}
    </div>
  );
}

/**
 * Storefront cookie consent banner with Accept All / Reject Non-Essential /
 * Manage Preferences. Consent is persisted in localStorage with a version and
 * timestamp so the banner returns when the version changes or consent expires.
 */
export function CookieConsentBanner() {
  const { bootstrap, isArabic } = useApp();
  const reduceMotion = useReducedMotion();
  const appearance = bootstrap?.website?.appearance;
  const enabled = Boolean(appearance?.show_cookies_agreement);
  const message = (appearance?.cookies_agreement_text || "").trim() || DEFAULT_TEXT;

  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [marketing, setMarketing] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (!enabled) {
      setVisible(false);
      return;
    }
    const saved = readCookieConsent();
    if (saved) {
      setAnalytics(saved.categories.analytics);
      setMarketing(saved.categories.marketing);
      setVisible(false);
    } else {
      setVisible(true);
    }
  }, [mounted, enabled]);

  const persist = useCallback(
    (
      status: CookieConsentRecord["status"],
      categories: { analytics: boolean; marketing: boolean }
    ) => {
      saveCookieConsent(status, categories);
      setShowPreferences(false);
      setVisible(false);
    },
    []
  );

  const open = mounted && enabled && visible;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="sg-cookie-banner"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] p-3 sm:p-4"
          role="region"
          aria-label={isArabic ? "موافقة الكوكيز" : "Cookie consent"}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 70, scale: 0.92 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 50, scale: 0.94 }}
            transition={
              reduceMotion
                ? { duration: 0.15 }
                : { type: "spring", stiffness: 300, damping: 15, mass: 0.9 }
            }
            className="pointer-events-auto relative mx-auto w-full max-w-3xl overflow-hidden rounded-[26px] border border-white/70 bg-white/95 shadow-[0_30px_80px_-24px_rgba(15,23,42,0.55)] ring-1 ring-black/5 backdrop-blur-xl"
          >
            <div
              className="h-1.5 w-full"
              style={{ background: "linear-gradient(90deg, var(--sg-red, #E31824), #fb7185, #fbbf24)" }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full opacity-50 blur-3xl"
              style={{ background: "var(--sg-red-soft, rgba(227,24,36,0.14))" }}
              aria-hidden="true"
            />

            <div className="relative p-4 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <span
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-[0_14px_26px_-10px_var(--sg-red,#E31824)]"
                    style={{ background: BRAND_GRADIENT }}
                  >
                    <motion.span
                      animate={reduceMotion ? undefined : { y: [0, -3.5, 0], rotate: [0, -6, 6, 0] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                      className="inline-flex"
                    >
                      <Cookie className="h-5 w-5" aria-hidden="true" />
                    </motion.span>
                  </span>

                  <div className="min-w-0">
                    <span className="inline-flex items-center rounded-full bg-[var(--sg-red-soft)] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-red)]">
                      {isArabic ? "الخصوصية" : "Privacy settings"}
                    </span>
                    <p className="mt-1.5 text-base font-black leading-snug text-[var(--sg-black)] sm:text-lg">
                      {isArabic ? "نستخدم ملفات تعريف الارتباط" : "We value your privacy"}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--sg-ink-2)] sm:text-[13px]">{message}</p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-2 sm:w-52">
                  <button
                    type="button"
                    onClick={() => persist("accepted", { analytics: true, marketing: true })}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold text-white shadow-[0_14px_26px_-12px_var(--sg-red,#E31824)] transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 cursor-pointer"
                    style={{ background: BRAND_GRADIENT }}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {isArabic ? "قبول الكل" : "Accept All"}
                  </button>
                  <button
                    type="button"
                    onClick={() => persist("rejected", { analytics: false, marketing: false })}
                    className="inline-flex h-11 items-center justify-center rounded-xl border border-[var(--sg-border-strong)] bg-white px-4 text-xs font-extrabold text-[var(--sg-ink)] transition hover:-translate-y-0.5 hover:bg-[var(--sg-surface)] cursor-pointer"
                  >
                    {isArabic ? "رفض غير الضروري" : "Reject Non-Essential"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreferences((v) => !v)}
                    aria-expanded={showPreferences}
                    aria-controls="sg-cookie-preferences"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[var(--sg-ink-2)] transition hover:bg-[var(--sg-surface)] cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {isArabic ? "التفضيلات" : "Manage Preferences"}
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {showPreferences && (
                  <motion.div
                    key="sg-cookie-preferences"
                    id="sg-cookie-preferences"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0.01 : 0.28, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="mt-4 grid gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-[var(--sg-surface)] p-3 sm:grid-cols-3">
                      <ConsentOption
                        title={isArabic ? "ضرورية" : "Necessary"}
                        description={
                          isArabic
                            ? "مطلوبة دائماً لعمل الموقع."
                            : "Always on for cart, login and security."
                        }
                        checked
                        locked
                      />
                      <ConsentOption
                        title={isArabic ? "التحليلات" : "Analytics"}
                        description={
                          isArabic
                            ? "يساعدنا على قياس أداء المتجر."
                            : "Helps us measure storefront usage."
                        }
                        checked={analytics}
                        onChange={setAnalytics}
                      />
                      <ConsentOption
                        title={isArabic ? "التسويق" : "Marketing"}
                        description={
                          isArabic ? "لعرض عروض وإعلانات مناسبة." : "Used for relevant offers and ads."
                        }
                        checked={marketing}
                        onChange={setMarketing}
                      />

                      <div className="flex items-center justify-end gap-2 pt-1 sm:col-span-3">
                        <button
                          type="button"
                          onClick={() => setShowPreferences(false)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--sg-border-strong)] bg-white px-3.5 text-xs font-bold text-[var(--sg-ink)] transition hover:bg-[var(--sg-surface)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          {isArabic ? "إلغاء" : "Cancel"}
                        </button>
                        <button
                          type="button"
                          onClick={() => persist("custom", { analytics, marketing })}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-white shadow-[0_12px_24px_-12px_var(--sg-red,#E31824)] transition hover:-translate-y-0.5 hover:brightness-110 cursor-pointer"
                          style={{ background: BRAND_GRADIENT }}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {isArabic ? "حفظ التفضيلات" : "Save Preferences"}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
