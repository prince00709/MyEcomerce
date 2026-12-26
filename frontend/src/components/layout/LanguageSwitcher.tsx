"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, Globe, Loader2 } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { htmlLanguage, languageName, normalizeLocale } from "@/lib/i18n";
import styles from "./LanguageSwitcher.module.css";

const fallbackLanguages = [
  { id: 1, code: "bd", name: "বাংলা", rtl: false },
  { id: 2, code: "en", name: "English", rtl: false },
  { id: 3, code: "sa", name: "العربية", rtl: true },
];

const EXIT_MS = 120;

interface MenuLayout {
  style: CSSProperties;
  rtl: boolean;
  placement: "top" | "bottom";
}

interface MenuState {
  path: string;
  closing: boolean;
}

export function LanguageSwitcher({
  className = "",
  variant = "default",
}: {
  className?: string;
  variant?: "default" | "dark" | "admin";
}) {
  const { bootstrap, locale, switchLocale, isSwitchingLocale, t } = useApp();
  const pathname = usePathname();
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const keyboardOpenRef = useRef(false);
  const lastLayoutRef = useRef("");
  const [menuState, setMenuState] = useState<MenuState | null>(null);
  const [layout, setLayout] = useState<MenuLayout | null>(null);
  const [pendingLocale, setPendingLocale] = useState<string | null>(null);

  const open = menuState !== null && menuState.path === pathname && !menuState.closing;
  const rendered = menuState !== null && menuState.path === pathname;

  const languages = bootstrap?.languages?.length ? bootstrap.languages : fallbackLanguages;
  const order = ["bd", "en", "sa"];
  const sorted = [...languages].sort((a, b) => {
    const ai = order.indexOf(normalizeLocale(a.code));
    const bi = order.indexOf(normalizeLocale(b.code));
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  const currentLocale = normalizeLocale(locale);
  const current = sorted.find((language) => normalizeLocale(language.code) === currentLocale);
  const pendingName = isSwitchingLocale && pendingLocale ? languageName(pendingLocale) : null;
  const currentName = pendingName || languageName(locale, current?.name);

  const tone =
    variant === "dark"
      ? "border-white/20 bg-transparent text-white h-7"
      : variant === "admin"
        ? "admin-btn border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] h-11"
        : "border-[var(--sg-border,#e2e8f0)] bg-white text-slate-800 h-9";

  const close = (restoreFocus = false) => {
    lastLayoutRef.current = "";
    setMenuState((state) => {
      if (!state || state.path !== pathname) return null;
      if (state.closing) return state;
      return { ...state, closing: true };
    });
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  };

  const show = (fromKeyboard = false) => {
    if (isSwitchingLocale) return;
    keyboardOpenRef.current = fromKeyboard;
    lastLayoutRef.current = "";
    setMenuState({ path: pathname, closing: false });
  };

  const navigationKey = `${pathname}|${locale}|${isSwitchingLocale}`;
  const [previousNavigationKey, setPreviousNavigationKey] = useState(navigationKey);
  if (previousNavigationKey !== navigationKey) {
    setPreviousNavigationKey(navigationKey);
    setMenuState(null);
    setLayout(null);
    lastLayoutRef.current = "";
  }

  // Keep the menu mounted briefly while the close animation plays.
  useEffect(() => {
    if (!menuState?.closing) return;
    const timer = window.setTimeout(() => {
      setMenuState((state) => (state?.closing ? null : state));
      lastLayoutRef.current = "";
      setLayout(null);
    }, EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [menuState?.closing]);

  // Drop the optimistic label as soon as the switch settles.
  useEffect(() => {
    if (!isSwitchingLocale) setPendingLocale(null);
  }, [isSwitchingLocale]);

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;

    const update = () => {
      const rect = trigger.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || rect.bottom < 0 || rect.top > window.innerHeight) {
        lastLayoutRef.current = "";
        setMenuState(null);
        setLayout(null);
        return;
      }

      const margin = 8;
      const gap = 6;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.innerHeight;
      const computed = getComputedStyle(trigger);
      const rtl = computed.direction === "rtl";
      const width = Math.min(Math.max(rect.width, 168), vw - margin * 2);

      // Align with the outer edge of the pill, keeping the menu inside the viewport.
      const alignRight = rect.left + rect.width / 2 > vw / 2;
      const preferredLeft = alignRight ? rect.right - width : rect.left;
      const left = Math.max(margin, Math.min(preferredLeft, vw - width - margin));

      const below = vh - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      const desiredHeight = menu.scrollHeight + 2;
      const openAbove = below < desiredHeight && above > below;
      const maxHeight = Math.max(0, openAbove ? above : below);
      const height = Math.min(desiredHeight, maxHeight);
      const top = openAbove ? Math.max(margin, rect.top - gap - height) : rect.bottom + gap;

      const admin = trigger.closest<HTMLElement>(".admin-portal");
      const night = admin?.dataset.adminMode === "night";
      const accent = admin ? computed.getPropertyValue("--admin-accent").trim() : "";
      const accentInk = admin ? computed.getPropertyValue("--admin-accent-ink").trim() : "";

      const signature = [top, left, width, maxHeight, rtl, night, accent, accentInk].join("|");
      if (signature === lastLayoutRef.current) return;
      lastLayoutRef.current = signature;

      const style = {
        top,
        left,
        width,
        maxHeight,
        fontFamily: computed.fontFamily,
        "--language-menu-bg": night ? "#191c25" : "#ffffff",
        "--language-menu-ink": night ? "#f2f3f5" : "#1e293b",
        "--language-menu-border": night ? "rgba(255,255,255,0.14)" : "#e2e8f0",
        "--language-menu-hover": night ? "rgba(255,255,255,0.08)" : "#f1f5f9",
        "--language-menu-selected": admin && accent ? accent : "#fff1f2",
        "--language-menu-selected-ink": admin && accent ? accentInk || "#17171c" : "#b9121c",
      } as CSSProperties;

      setLayout({ style, rtl, placement: openAbove ? "top" : "bottom" });
    };

    update();
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menu.contains(event.target)) return;
      schedule();
    };
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const positioned = layout !== null;
  useLayoutEffect(() => {
    if (!open || !positioned || !keyboardOpenRef.current) return;
    keyboardOpenRef.current = false;
    const menu = menuRef.current;
    if (!menu) return;
    const target =
      menu.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]') ||
      menu.querySelector<HTMLButtonElement>('[role="option"]');
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest" });
  }, [open, positioned]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      lastLayoutRef.current = "";
      setMenuState((state) => (state && !state.closing ? { ...state, closing: true } : state));
    };
    document.addEventListener("pointerdown", onOutside, true);
    document.addEventListener("focusin", onOutside, true);
    return () => {
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("focusin", onOutside, true);
    };
  }, [open]);

  const focusOption = (edge?: "first" | "last") => {
    const menu = menuRef.current;
    if (!menu) return;
    const options = Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    if (!options.length) return;
    const target =
      edge === "first"
        ? options[0]
        : edge === "last"
          ? options[options.length - 1]
          : options.find((option) => option.getAttribute("aria-selected") === "true") || options[0];
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest" });
  };

  const choose = (code: string) => {
    if (isSwitchingLocale || !open) return;
    close(true);
    if (code === currentLocale) return;
    // Show the target language right away while the request runs.
    setPendingLocale(code);
    void switchLocale(code);
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const options = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') || []);
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (event.key === "ArrowDown") next = (index + 1) % options.length;
    else if (event.key === "ArrowUp") next = (index - 1 + options.length) % options.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    } else if (event.key === "Tab") {
      close(true);
      return;
    }
    if (next >= 0 && options[next]) {
      event.preventDefault();
      options[next].focus({ preventScroll: true });
      options[next].scrollIntoView({ block: "nearest" });
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${t("Select language")}: ${currentName}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-busy={isSwitchingLocale || undefined}
        aria-disabled={isSwitchingLocale || undefined}
        aria-controls={open ? id : undefined}
        onClick={() => {
          if (isSwitchingLocale) return;
          if (open) close();
          else show(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (isSwitchingLocale) return;
            if (open) focusOption(event.key === "ArrowDown" ? "first" : "last");
            else show(true);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            close(true);
          }
        }}
        className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-slate-400 aria-disabled:cursor-wait ${tone} ${className}`}
      >
        {isSwitchingLocale ? (
          <Loader2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : (
          <Globe aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="min-w-0 flex-1 truncate text-start">{currentName}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {rendered &&
        createPortal(
          <div
            ref={menuRef}
            id={id}
            role="listbox"
            aria-label={t("Select language")}
            dir={layout?.rtl ? "rtl" : "ltr"}
            className={styles.menu}
            data-language-switcher-menu=""
            data-ready={layout ? "true" : "false"}
            data-closing={menuState?.closing ? "true" : "false"}
            data-placement={layout?.placement || "bottom"}
            style={layout?.style}
            onKeyDown={onMenuKeyDown}
          >
            {sorted.map((language) => {
              const code = normalizeLocale(language.code);
              const selected = code === currentLocale;
              return (
                <button
                  key={language.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  data-language={code}
                  className={styles.option}
                  onClick={() => choose(code)}
                >
                  <span lang={htmlLanguage(language.code)}>{languageName(language.code, language.name)}</span>
                  {selected && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
