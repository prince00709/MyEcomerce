"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { ToastContainer } from "react-toastify";
import { SkeletonTheme } from "react-loading-skeleton";
import { apiClient } from "@/lib/api-client";
import { bindUploadQueryClient } from "@/lib/upload-cache";
import { notify } from "@/lib/toast";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import type { ApiResponse, BootstrapData, UserProfile } from "@/types";

interface AppContextValue {
  bootstrap: BootstrapData | null;
  user: UserProfile | null;
  isLoading: boolean;
  isArabic: boolean;
  dir: "rtl" | "ltr";
  t: (key: string, fallbackAr?: string) => string;
  switchLocale: (code: string) => Promise<void>;
  switchCurrency: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  stopImpersonation: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  isFeatureEnabled: (featureKey: string) => boolean;
  isAiEnabled: boolean;
  isAiFeatureEnabled: (featureKey: string) => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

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
  const fetchCart = useCartStore((s) => s.fetchCart);
  const setInitialCounts = useAppStore((s) => s.setInitialCounts);

  const hasInitialUser = Boolean(initialBootstrap?.user);

  const {
    data: bootstrap = initialBootstrap,
    isLoading: isQueryLoading,
    isFetchedAfterMount,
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

  // Never treat an unauthenticated SSR placeholder as resolved auth until client /bootstrap completes
  const isLoading = isQueryLoading || (!hasInitialUser && !isFetchedAfterMount);

  // Ensure client localStorage preference always stays synced with cookie + hydrated bootstrap
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedLocale = window.localStorage.getItem("sg_locale");
    const savedCurrency = window.localStorage.getItem("sg_currency");
    let needsRefresh = false;

    if (savedLocale) {
      setClientCookie("sg_locale", savedLocale);
      if (initialBootstrap?.locale?.code && initialBootstrap.locale.code !== savedLocale) {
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

  const isArabic = useMemo(() => {
    if (!bootstrap?.locale) return true;
    return bootstrap.locale.rtl || bootstrap.locale.code === "sa" || bootstrap.locale.code.startsWith("ar");
  }, [bootstrap?.locale]);

  const dir: "rtl" | "ltr" = isArabic ? "rtl" : "ltr";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dir = dir;
      document.documentElement.lang = isArabic ? "ar" : bootstrap?.locale?.code || "en";
    }
  }, [dir, isArabic, bootstrap?.locale?.code]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  useEffect(() => {
    if (bootstrap) {
      setInitialCounts(
        bootstrap.counts.compare_ids || [],
        bootstrap.counts.wishlist || 0,
        bootstrap.selected_vehicle || null
      );
    }
  }, [bootstrap, setInitialCounts]);

  const t = useCallback(
    (key: string, fallbackAr?: string) => {
      const dict = bootstrap?.translations;
      const slugKey = key.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
      if (dict) {
        if (dict[slugKey]) return dict[slugKey];
        if (dict[key]) return dict[key];
      }
      if (isArabic && fallbackAr) return fallbackAr;
      return key;
    },
    [bootstrap?.translations, isArabic]
  );

  const refreshBootstrap = useCallback(async () => {
    await queryClient.refetchQueries({ queryKey: ["bootstrap"], type: "active" });
    await fetchCart();
  }, [queryClient, fetchCart]);

  const switchLocale = useCallback(
    async (code: string) => {
      if (typeof window !== "undefined") {
        window.localStorage.setItem("sg_locale", code);
        setClientCookie("sg_locale", code);
      }
      await apiClient.post("/locale", { locale: code });
      await queryClient.invalidateQueries();
      await fetchCart();
      notify.success(code === "sa" ? "تم تغيير اللغة إلى العربية" : "Language switched to English");
    },
    [queryClient, fetchCart]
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
      notify.success(`Currency switched to ${code}`);
    },
    [queryClient, fetchCart]
  );

  const logout = useCallback(async () => {
    await apiClient.post("/auth/logout");
    queryClient.setQueryData<BootstrapData | null>(["bootstrap"], (prev) =>
      prev ? { ...prev, user: null } : prev
    );
    await queryClient.invalidateQueries();
    await fetchCart();
    notify.info(isArabic ? "تم تسجيل الخروج بنجاح" : "Signed out successfully");
  }, [queryClient, fetchCart, isArabic]);

  const hasPermission = useCallback(
    (perm: string) => {
      const u = bootstrap?.user;
      if (!u) return false;
      if (u.is_super_admin || u.user_type === "admin") return true;
      return u.permissions.includes(perm);
    },
    [bootstrap?.user]
  );

  const isFeatureEnabled = useCallback(
    (featureKey: string) => {
      const mp = (bootstrap as BootstrapData & { marketplace?: { features?: Record<string, boolean> } } | null)?.marketplace?.features;
      if (mp && featureKey in mp) return Boolean(mp[featureKey]);
      const ff = bootstrap?.feature_flags as Record<string, boolean> | undefined;
      if (ff && featureKey in ff) return Boolean(ff[featureKey]);
      return true;
    },
    [bootstrap]
  );

  const isAiEnabled = Boolean(bootstrap?.ai?.enabled && bootstrap?.ai?.has_active_provider);

  const isAiFeatureEnabled = useCallback(
    (featureKey: string) => {
      if (!bootstrap?.ai?.enabled) return false;
      const features = bootstrap.ai.features;
      if (!features || !(featureKey in features)) return false;
      return Boolean(features[featureKey]);
    },
    [bootstrap?.ai]
  );

  const [returningAdmin, setReturningAdmin] = useState(false);

  const stopImpersonation = useCallback(async () => {
    setReturningAdmin(true);
    try {
      const res = await apiClient.post("/auth/stop-impersonation");
      notify.success(res.data?.message || "Returned to Admin Portal");
      await queryClient.cancelQueries();
      queryClient.clear();
      window.location.assign(res.data?.data?.redirect || "/admin/customers");
    } catch {
      notify.error("Failed to return to Admin Portal");
      setReturningAdmin(false);
    }
  }, [queryClient]);

  const value = useMemo<AppContextValue>(
    () => ({
      bootstrap: bootstrap ?? null,
      user: bootstrap?.user ?? null,
      isLoading,
      isArabic,
      dir,
      t,
      switchLocale,
      switchCurrency,
      logout,
      stopImpersonation,
      refreshBootstrap,
      hasPermission,
      isFeatureEnabled,
      isAiEnabled,
      isAiFeatureEnabled,
    }),
    [bootstrap, isLoading, isArabic, dir, t, switchLocale, switchCurrency, logout, stopImpersonation, refreshBootstrap, hasPermission, isFeatureEnabled, isAiEnabled, isAiFeatureEnabled]
  );

  const impersonating = Boolean(bootstrap?.impersonation?.active && bootstrap?.user);

  return (
    <AppContext.Provider value={value}>
      <SkeletonTheme baseColor="#ECEEF2" highlightColor="#F8F9FB">
        {impersonating && (
          <div className="sticky top-0 z-[60] flex flex-wrap items-center justify-between gap-2 bg-slate-950 px-4 py-2 text-xs text-white shadow-md">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-amber-400" />
              <span className="font-semibold">
                {bootstrap?.user?.user_type === "seller"
                  ? isArabic
                    ? "أنت تتصفح الآن بحساب المورد:"
                    : "Impersonating Seller:"
                  : isArabic
                  ? "أنت تتصفح الآن بحساب العميل:"
                  : "Impersonating Customer:"}{" "}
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
                ? "Returning..."
                : isArabic
                ? "العودة إلى لوحة الإدارة"
                : "Return to Admin Portal"}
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
