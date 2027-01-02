"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { setBaseCurrency } from "@/lib/currency";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { ToastContainer } from "react-toastify";
import { SkeletonTheme } from "react-loading-skeleton";
import { apiClient } from "@/lib/api-client";
import { bindUploadQueryClient } from "@/lib/upload-cache";
import { baseColorVars } from "@/lib/colors";
import { notify } from "@/lib/toast";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import type { ApiResponse, BootstrapData, UserProfile } from "@/types";
import { useRouter } from "next/navigation";
import {
  htmlLanguage,
  languageName,
  normalizeLocale,
  resolveTranslation,
  setTranslationState,
  tr,
  type TranslateFunction,
  type TranslationState,
} from "@/lib/i18n";

interface AppContextValue {
  bootstrap: BootstrapData | null;
  user: UserProfile | null;
  isLoading: boolean;
  isLoggingOut: boolean;
  isArabic: boolean;
  dir: "rtl" | "ltr";
  t: TranslateFunction;
  locale: string;
  isSwitchingLocale: boolean;
  switchLocale: (code: string) => Promise<void>;
  switchCurrency: (code: string) => Promise<void>;
  logout: (redirectTo?: string) => Promise<void>;
  stopImpersonation: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  isFeatureEnabled: (featureKey: string) => boolean;
  isModuleEnabled: (moduleKey: string) => boolean;
  isAiEnabled: boolean;
  isAiFeatureEnabled: (featureKey: string) => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

const translationStates = new WeakMap<BootstrapData, TranslationState>();
const emptyTranslationState: TranslationState = {
  locale: "en",
  defaultLocale: "en",
  overrides: {},
  legacy: {},
};

function stateFromBootstrap(bootstrap: BootstrapData | null | undefined): TranslationState {
  if (!bootstrap) return emptyTranslationState;
  let state = translationStates.get(bootstrap);
  if (!state) {
    state = {
      locale: normalizeLocale(bootstrap.locale?.code || bootstrap.default_language || "en"),
      defaultLocale: normalizeLocale(bootstrap.default_language || "en"),
      overrides: bootstrap.translation_overrides || {},
      legacy: bootstrap.translations || {},
    };
    translationStates.set(bootstrap, state);
  }
  return state;
}

function readSavedLocale(): string | null {
  try {
    return window.localStorage.getItem("sg_locale");
  } catch {
    return null;
  }
}

function persistLocale(code: string | null) {
  try {
    if (code) window.localStorage.setItem("sg_locale", code);
    else window.localStorage.removeItem("sg_locale");
  } catch {
    // The cookie still preserves the preference when storage is unavailable.
  }
  if (code) setClientCookie("sg_locale", code);
  else document.cookie = "sg_locale=; path=/; max-age=0; SameSite=Lax";
}

function setClientCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
}

function BootstrapProviderInner({
  initialBootstrap,
  children,
}: {
  initialBootstrap: BootstrapData | null;
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const switchingRef = React.useRef(false);
  const [isSwitchingLocale, setIsSwitchingLocale] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const fetchCart = useCartStore((s) => s.fetchCart);
  const setInitialCounts = useAppStore((s) => s.setInitialCounts);
  const setIsAdminAccount = useAppStore((s) => s.setIsAdminAccount);

  const hasInitialUser = Boolean(initialBootstrap?.user);

  const {
    data: bootstrap = initialBootstrap,
    isLoading: isQueryLoading,
    isFetchedAfterMount,
    error: bootstrapError,
  } = useQuery<BootstrapData | null>({
    queryKey: ["bootstrap"],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<BootstrapData>>("/bootstrap");
      return res.data.success ? res.data.data : null;
    },
    initialData: hasInitialUser ? initialBootstrap ?? undefined : undefined,
    placeholderData: !hasInitialUser ? initialBootstrap ?? undefined : undefined,
    staleTime: 60_000,
    refetchOnMount: hasInitialUser ? false : "always",
  });

  const maintenanceError = bootstrapError as
    | { response?: { status?: number; data?: { status?: string; message?: string } }; status?: number }
    | null;
  const isMaintenance = Boolean(
    maintenanceError &&
      (maintenanceError.response?.status === 503 ||
        maintenanceError.status === 503 ||
        maintenanceError.response?.data?.status === "maintenance")
  );
  const maintenanceMessage =
    maintenanceError?.response?.data?.message || tr("We are Under Maintenance");

  // Keep the client-side base currency label in sync with the bootstrap payload.
  useEffect(() => {
    setBaseCurrency(bootstrap?.site?.base_currency_code, bootstrap?.site?.base_currency_symbol);
  }, [bootstrap?.site?.base_currency_code, bootstrap?.site?.base_currency_symbol]);

  // Apply the admin General Configuration base_color to the storefront brand CSS variables.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const vars = baseColorVars(bootstrap?.site?.base_color, bootstrap?.site?.base_hov_color);
    for (const [name, value] of Object.entries(vars)) {
      document.documentElement.style.setProperty(name, value);
    }
  }, [bootstrap?.site?.base_color, bootstrap?.site?.base_hov_color]);

  // Apply the website page background color saved from Admin -> Theme & Colors.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const applyPageBg = (raw: unknown) => {
      const value = typeof raw === "string" ? raw.trim() : "";
      const clean = /^#[0-9A-Fa-f]{6}$/.test(value) ? value.toUpperCase() : "";
      const root = document.documentElement;
      if (clean) root.style.setProperty("--sg-page-bg", clean);
      else root.style.removeProperty("--sg-page-bg");
    };
    applyPageBg(bootstrap?.site?.page_bg_color);
    const onPageBg = (event: Event) => applyPageBg((event as CustomEvent).detail);
    window.addEventListener("site-page-bg", onPageBg);
    return () => window.removeEventListener("site-page-bg", onPageBg);
  }, [bootstrap?.site?.page_bg_color]);

  // Never treat an unauthenticated SSR placeholder as resolved auth until client /bootstrap completes
  const isLoading = isQueryLoading || (!hasInitialUser && !isFetchedAfterMount);

  // Ensure client localStorage preference always stays synced with cookie + hydrated bootstrap
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedLocale = readSavedLocale();
    const savedCurrency = window.localStorage.getItem("sg_currency");
    let needsRefresh = false;

    if (savedLocale) {
      const normalized = normalizeLocale(savedLocale);
      persistLocale(normalized);
      if (initialBootstrap?.locale?.code && initialBootstrap.locale.code !== normalized) {
        needsRefresh = true;
      }
    }
    if (savedCurrency) {
      setClientCookie("sg_currency", savedCurrency);
      if (initialBootstrap?.currency?.code && initialBootstrap.currency.code !== savedCurrency) {
        needsRefresh = true;
      }
    }
    if (needsRefresh) {
      queryClient.invalidateQueries();
    }
  }, [initialBootstrap?.locale?.code, initialBootstrap?.currency?.code, queryClient]);

  const translationState = stateFromBootstrap(bootstrap);
  setTranslationState(translationState);
  const locale = translationState.locale;

  const isArabic = useMemo(() => {
    if (!bootstrap?.locale) return false;
    const code = normalizeLocale(bootstrap.locale.code);
    if (code === "bd" || code === "en") return false;
    return code === "sa" || bootstrap.locale.rtl;
  }, [bootstrap?.locale]);

  const dir: "rtl" | "ltr" = isArabic ? "rtl" : "ltr";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dir = dir;
      document.documentElement.lang = htmlLanguage(locale);
    }
  }, [dir, locale]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  useEffect(() => {
    const isAdmin = Boolean(bootstrap?.user && ["admin", "staff"].includes(bootstrap.user.user_type));
    setIsAdminAccount(isAdmin);
    if (bootstrap) {
      setInitialCounts(
        bootstrap.counts.compare_ids || [],
        isAdmin ? 0 : (bootstrap.counts.wishlist || 0)
      );
    }
  }, [bootstrap, setInitialCounts, setIsAdminAccount]);

  const t = useCallback<TranslateFunction>(
    (key, options) => resolveTranslation(translationState, key, options),
    [translationState]
  );

  const refreshBootstrap = useCallback(async () => {
    await queryClient.refetchQueries({ queryKey: ["bootstrap"], type: "active" });
    await fetchCart();
  }, [queryClient, fetchCart]);

  const switchLocale = useCallback(
    async (code: string) => {
      if (typeof window === "undefined" || switchingRef.current) return;
      const target = normalizeLocale(code);
      const previousSaved = readSavedLocale();
      const previousCookie = document.cookie
        .split("; ")
        .find((part) => part.startsWith("sg_locale="))
        ?.split("=")[1];
      const previous = queryClient.getQueryData<BootstrapData | null>(["bootstrap"]) ?? initialBootstrap;

      switchingRef.current = true;
      setIsSwitchingLocale(true);
      try {
        await queryClient.cancelQueries({ queryKey: ["bootstrap"] });
        const response = await apiClient.post<ApiResponse<{ code: string }>>(
          "/locale",
          { locale: target },
          { silentError: true, headers: { "X-App-Language": target } } as object
        );
        if (!response.data.success) {
          throw new Error(response.data.message || "Could not change language.");
        }
        const selected = normalizeLocale(response.data.data?.code || target);
        persistLocale(selected);

        const refreshed = await apiClient.get<ApiResponse<BootstrapData>>("/bootstrap", {
          headers: { "X-App-Language": selected },
          silentError: true,
        } as object);
        if (!refreshed.data.success || !refreshed.data.data) {
          throw new Error(tr("Could not load the selected language."));
        }
        const next = refreshed.data.data;
        if (normalizeLocale(next.locale?.code) !== selected) {
          throw new Error(tr("Could not load the selected language."));
        }
        setTranslationState(stateFromBootstrap(next));
        queryClient.setQueryData(["bootstrap"], next);
        document.documentElement.lang = htmlLanguage(selected);
        document.documentElement.dir = selected === "sa" ? "rtl" : selected === "en" || selected === "bd" ? "ltr" : next.locale.rtl ? "rtl" : "ltr";

        await queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] !== "bootstrap",
        });
        await fetchCart();
        router.refresh();

        const message =
          selected === "bd"
            ? "ভাষা পরিবর্তন করে বাংলা করা হয়েছে"
            : selected === "sa"
              ? "تم تغيير اللغة إلى العربية"
              : selected === "en"
                ? "Language switched to English"
                : tr("Language switched to {language}", { language: languageName(selected) });
        notify.dismiss();
        notify.success(message);
      } catch {
        const rollback = previousSaved ? normalizeLocale(previousSaved) : null;
        persistLocale(rollback);
        if (previousCookie) {
          document.cookie = `sg_locale=${previousCookie}; path=/; max-age=31536000; SameSite=Lax`;
        } else {
          document.cookie = "sg_locale=; path=/; max-age=0; SameSite=Lax";
        }
        if (previous) {
          queryClient.setQueryData(["bootstrap"], previous);
          setTranslationState(stateFromBootstrap(previous));
          document.documentElement.lang = htmlLanguage(previous.locale?.code);
          document.documentElement.dir = previous.locale?.rtl ? "rtl" : "ltr";
          void apiClient
            .post(
              "/locale",
              { locale: previous.locale?.code || "en" },
              { silentError: true, headers: { "X-App-Language": previous.locale?.code || "en" } } as object
            )
            .catch(() => undefined);
        }
        void queryClient.invalidateQueries();
        notify.error(tr("Could not change language. Please try again."));
      } finally {
        switchingRef.current = false;
        setIsSwitchingLocale(false);
      }
    },
    [queryClient, fetchCart, initialBootstrap, router]
  );

  const switchCurrency = useCallback(
    async (code: string) => {
      if (typeof window !== "undefined") {
        window.localStorage.setItem("sg_currency", code);
        setClientCookie("sg_currency", code);
      }
      await apiClient.post("/currency", { code });
      await queryClient.invalidateQueries();
      await fetchCart();
      notify.success(tr("Currency switched to {code}", { code: code }));
    },
    [queryClient, fetchCart]
  );

  const logout = useCallback(async (redirectTo?: string) => {
    setIsLoggingOut(true);
    try {
      await apiClient.post("/auth/logout");
    } catch {
      // proceed with client logout cleanup even if session already expired
    }
    queryClient.setQueryData<BootstrapData | null>(["bootstrap"], (prev) =>
      prev ? { ...prev, user: null, impersonation: { active: false } } : prev
    );
    await queryClient.invalidateQueries();
    await fetchCart();
    notify.info(tr("Signed out successfully"));
    if (redirectTo) {
      router.replace(redirectTo);
    }
    window.setTimeout(() => setIsLoggingOut(false), 1200);
  }, [queryClient, fetchCart, router]);

  const hasPermission = useCallback(
    (perm: string) => {
      const u = bootstrap?.user;
      if (!u) return false;
      if (u.is_super_admin || u.user_type === "admin") return true;
      return u.permissions.includes(perm);
    },
    [bootstrap?.user]
  );

  const isModuleEnabled = useCallback(
    (moduleKey: string) => {
      const mods = bootstrap?.modules;
      if (!mods) return true;
      if (Object.prototype.hasOwnProperty.call(mods, moduleKey)) {
        return Boolean(mods[moduleKey]);
      }
      return true;
    },
    [bootstrap?.modules]
  );

  const isFeatureEnabled = useCallback(
    (featureKey: string) => {
      if (bootstrap?.modules && Object.prototype.hasOwnProperty.call(bootstrap.modules, featureKey)) {
        if (!bootstrap.modules[featureKey]) return false;
      }
      const mp = (bootstrap as BootstrapData & { marketplace?: { features?: Record<string, boolean> } } | null)?.marketplace?.features;
      if (mp && featureKey in mp) return Boolean(mp[featureKey]);
      const ff = bootstrap?.feature_flags as Record<string, boolean> | undefined;
      if (ff && featureKey in ff) return Boolean(ff[featureKey]);
      return true;
    },
    [bootstrap]
  );

  const isAiEnabled = Boolean(
    isModuleEnabled("ai") &&
    isModuleEnabled("ai.assistant") &&
    bootstrap?.ai?.enabled &&
    bootstrap?.ai?.has_active_provider
  );

  const isAiFeatureEnabled = useCallback(
    (featureKey: string) => {
      if (!isModuleEnabled("ai") || !bootstrap?.ai?.enabled) return false;
      const featureToModule: Record<string, string> = {
        ai_shopping_assistant: "ai.assistant",
        ai_parts_assistant: "ai.assistant",
        ai_product_identification: "ai.visual_search",
        ai_product_compatibility: "ai.compatibility",
        ai_vehicle_compatibility: "ai.compatibility",
        ai_product_comparison: "ai.comparison",
        ai_voice_assistant: "ai.voice",
        ai_multilingual_assistant: "ai.multilingual",
        ai_report_generator: "ai.reports",
      };
      const moduleKey = featureToModule[featureKey];
      if (moduleKey && !isModuleEnabled(moduleKey)) return false;
      const features = bootstrap.ai.features;
      if (!features || !(featureKey in features)) return false;
      return Boolean(features[featureKey]);
    },
    [bootstrap?.ai, isModuleEnabled]
  );

  const [returningAdmin, setReturningAdmin] = useState(false);

  const stopImpersonation = useCallback(async () => {
    setReturningAdmin(true);
    try {
      const res = await apiClient.post("/auth/stop-impersonation");
      notify.success(res.data?.message || tr("Returned to Admin Portal"));
      await queryClient.cancelQueries();
      queryClient.clear();
      window.location.assign(res.data?.data?.redirect || "/admin/customers");
    } catch {
      notify.error(tr("Failed to return to Admin Portal"));
      setReturningAdmin(false);
    }
  }, [queryClient]);

  const value = useMemo<AppContextValue>(
    () => ({
      bootstrap: bootstrap ?? null,
      user: bootstrap?.user ?? null,
      isLoading,
      isLoggingOut,
      isArabic,
      dir,
      t,
      locale,
      isSwitchingLocale,
      switchLocale,
      switchCurrency,
      logout,
      stopImpersonation,
      refreshBootstrap,
      hasPermission,
      isFeatureEnabled,
      isModuleEnabled,
      isAiEnabled,
      isAiFeatureEnabled,
    }),
    [bootstrap, isLoading, isLoggingOut, isArabic, dir, t, locale, isSwitchingLocale, switchLocale, switchCurrency, logout, stopImpersonation, refreshBootstrap, hasPermission, isFeatureEnabled, isModuleEnabled, isAiEnabled, isAiFeatureEnabled]
  );

  const impersonating = Boolean(bootstrap?.impersonation?.active && bootstrap?.user);
  const impersonationBarRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!impersonating) {
      root.style.setProperty("--impersonation-bar-h", "0px");
      root.removeAttribute("data-impersonating");
      return;
    }
    root.setAttribute("data-impersonating", "true");
    const node = impersonationBarRef.current;
    const syncHeight = () => {
      const h = node ? Math.ceil(node.getBoundingClientRect().height) : 44;
      root.style.setProperty("--impersonation-bar-h", `${h}px`);
    };
    syncHeight();
    const ro = node ? new ResizeObserver(syncHeight) : null;
    if (node && ro) ro.observe(node);
    window.addEventListener("resize", syncHeight, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", syncHeight);
      root.style.setProperty("--impersonation-bar-h", "0px");
      root.removeAttribute("data-impersonating");
    };
  }, [impersonating]);

  if (isMaintenance && typeof window !== "undefined") {
    const currentPath = window.location.pathname || "/";
    const isStaffPath = currentPath.startsWith("/admin") || currentPath.startsWith("/login");
    if (!isStaffPath) {
      return (
        <AppContext.Provider value={value}>
          <div className="flex min-h-screen items-center justify-center bg-[var(--sg-surface)] px-4">
            <div className="w-full max-w-md rounded-2xl border border-[var(--sg-border)] bg-white p-8 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--sg-red-soft)] text-[var(--sg-red)]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-7 w-7">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                </svg>
              </div>
              <h1 className="text-xl font-extrabold text-[var(--sg-black)]">{maintenanceMessage}</h1>
              <p className="mt-2 text-sm text-[var(--sg-muted)]">
                {tr("We are performing scheduled maintenance. Please check back shortly.")}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-[var(--sg-red)] px-5 text-sm font-bold text-white transition hover:bg-[var(--sg-red-dark)]"
              >
                {tr("Retry")}
              </button>
            </div>
          </div>
        </AppContext.Provider>
      );
    }
  }

  return (
    <AppContext.Provider value={value}>
      <SkeletonTheme baseColor="#ECEEF2" highlightColor="#F8F9FB">
        {impersonating && (
          <div
            ref={impersonationBarRef}
            className="sticky top-0 z-[70] flex flex-wrap items-center justify-between gap-2 bg-slate-950 px-4 py-2 text-xs text-white shadow-md"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-amber-400" />
              <span className="font-semibold">
                {bootstrap?.user?.user_type === "seller"
                  ? tr("Impersonating Seller:")
                  : tr("Impersonating Customer:")}{" "}
                <strong className="text-amber-300">
                  {bootstrap?.user?.shop?.name || bootstrap?.user?.name}
                </strong>{" "}
                <span className="hidden text-slate-400 sm:inline">
                  ({bootstrap?.user?.email})
                </span>
              </span>
            </div>
            <button
              type="button"
              disabled={returningAdmin}
              onClick={stopImpersonation}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-[11px] font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60 cursor-pointer"
            >
              {returningAdmin
                ? tr("Returning...")
                : tr("Return to Admin Portal")}
            </button>
          </div>
        )}
        {children}
        <ToastContainer
          position={isArabic ? "bottom-left" : "bottom-right"}
          rtl={isArabic}
          autoClose={3500}
          newestOnTop
          theme="light"
        />
      </SkeletonTheme>
    </AppContext.Provider>
  );
}

export function AppProviders({
  initialBootstrap,
  children,
}: {
  initialBootstrap: BootstrapData | null;
  children: React.ReactNode;
}) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 45_000,
          retry: 1,
          refetchOnWindowFocus: false,
        },
      },
    });
    bindUploadQueryClient(client);
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <BootstrapProviderInner initialBootstrap={initialBootstrap}>
        {children}
      </BootstrapProviderInner>
    </QueryClientProvider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProviders");
  }
  return ctx;
}
