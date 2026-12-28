import type { QueryClient } from "@tanstack/react-query";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { apiClient } from "@/lib/api-client";

const SETTINGS_STALE_MS = 60_000;
const prefetchedRoutes = new Set<string>();

type PrefetchSpec = {
  queryKey: readonly unknown[];
  endpoint: string;
  extract?: (raw: unknown) => unknown;
};

const extractData = (raw: unknown) => {
  if (raw && typeof raw === "object" && "data" in raw) {
    return (raw as { data: unknown }).data;
  }
  return raw;
};

function specsForUrl(url: URL): PrefetchSpec[] {
  const path = url.pathname;
  const tab = url.searchParams.get("tab") || "";

  if (path === "/admin/languages") {
    return [
      {
        queryKey: ["admin-languages"],
        endpoint: "/admin/languages",
        extract: (r) => (extractData(r) as unknown[]) || [],
      },
      {
        queryKey: ["admin-settings-languages"],
        endpoint: "/admin/settings",
        extract: extractData,
      },
    ];
  }

  if (path === "/admin/settings" || path === "/admin/color-presets") {
    const specs: PrefetchSpec[] = [
      { queryKey: ["admin-settings"], endpoint: "/admin/settings", extract: extractData },
    ];
    if (tab === "database-migrations") {
      specs.push({
        queryKey: ["admin-database-migrations"],
        endpoint: "/admin/system/migrations",
        extract: extractData,
      });
    }
    return specs;
  }

  if (path === "/admin/payments") {
    return [{ queryKey: ["admin-payments"], endpoint: "/admin/payments", extract: extractData }];
  }

  if (path === "/admin/shipping") {
    const specs: PrefetchSpec[] = [
      { queryKey: ["admin-shipping"], endpoint: "/admin/shipping", extract: extractData },
    ];
    if (tab === "locations") {
      specs.push({
        queryKey: ["admin-shipping-locations-summary"],
        endpoint: "/admin/shipping/locations/summary",
        extract: extractData,
      });
    }
    return specs;
  }

  if (path === "/admin/staff") {
    return [{ queryKey: ["admin-staff"], endpoint: "/admin/staff", extract: extractData }];
  }

  if (path === "/admin/uploads") {
    return [
      {
        queryKey: ["admin-uploads", ""],
        endpoint: "/admin/uploads?all=1&type=image&search=",
        extract: (r) => (extractData(r) as unknown[]) || [],
      },
    ];
  }

  if (path === "/admin/addons") {
    return [{ queryKey: ["admin-addons"], endpoint: "/admin/addons", extract: extractData }];
  }

  // Website Setup Suite (all 10 pages)
  const websiteMap: Record<string, PrefetchSpec[]> = {
    "/admin/website/select-homepage": [
      { queryKey: ["admin-website-select-homepage"], endpoint: "/admin/website/select-homepage", extract: extractData },
      { queryKey: ["admin-ecomercenext-homepage"], endpoint: "/admin/ecomercenext/homepage", extract: extractData },
      { queryKey: ["admin-website-homepage-settings"], endpoint: "/admin/website/homepage-settings", extract: extractData },
    ],
    "/admin/website/select-header": [
      { queryKey: ["admin-website-select-header"], endpoint: "/admin/website/select-header", extract: extractData },
      { queryKey: ["admin-website-header"], endpoint: "/admin/website/header", extract: extractData },
      { queryKey: ["admin-website-header-menu"], endpoint: "/admin/website/header-menu", extract: extractData },
    ],
    "/admin/ecomercenext/homepage": [
      { queryKey: ["admin-ecomercenext-homepage"], endpoint: "/admin/ecomercenext/homepage", extract: extractData },
      { queryKey: ["admin-website-select-homepage"], endpoint: "/admin/website/select-homepage", extract: extractData },
      { queryKey: ["admin-website-homepage-settings"], endpoint: "/admin/website/homepage-settings", extract: extractData },
    ],
    "/admin/website/homepage-settings": [
      { queryKey: ["admin-website-homepage-settings"], endpoint: "/admin/website/homepage-settings", extract: extractData },
      { queryKey: ["admin-website-select-homepage"], endpoint: "/admin/website/select-homepage", extract: extractData },
      { queryKey: ["admin-ecomercenext-homepage"], endpoint: "/admin/ecomercenext/homepage", extract: extractData },
    ],
    "/admin/website/auth-layout": [
      { queryKey: ["admin-website-auth-layout"], endpoint: "/admin/website/auth-layout", extract: extractData },
    ],
    "/admin/website/header": [
      { queryKey: ["admin-website-header"], endpoint: "/admin/website/header", extract: extractData },
      { queryKey: ["admin-website-select-header"], endpoint: "/admin/website/select-header", extract: extractData },
      { queryKey: ["admin-website-header-menu"], endpoint: "/admin/website/header-menu", extract: extractData },
    ],
    "/admin/website/header-menu": [
      { queryKey: ["admin-website-header-menu"], endpoint: "/admin/website/header-menu", extract: extractData },
      { queryKey: ["admin-website-header"], endpoint: "/admin/website/header", extract: extractData },
      { queryKey: ["admin-website-select-header"], endpoint: "/admin/website/select-header", extract: extractData },
    ],
    "/admin/website/footer": [
      { queryKey: ["admin-website-footer"], endpoint: "/admin/website/footer", extract: extractData },
    ],
    "/admin/website/pages": [
      { queryKey: ["admin-website-pages"], endpoint: "/admin/website/pages", extract: extractData },
    ],
    "/admin/website/appearance": [
      { queryKey: ["admin-website-appearance"], endpoint: "/admin/website/appearance", extract: extractData },
    ],
  };

  return websiteMap[path] || [];
}

/** Prefetch both Next.js route bundle and TanStack Query payload for a Settings-module tab. */
export function prefetchAdminSettingsHref(
  qc: QueryClient,
  router: AppRouterInstance,
  href: string,
  currentPathname: string
): void {
  try {
    const url = new URL(href, window.location.origin);
    if (url.pathname !== currentPathname && !prefetchedRoutes.has(url.pathname)) {
      prefetchedRoutes.add(url.pathname);
      router.prefetch(url.pathname);
    }

    for (const spec of specsForUrl(url)) {
      const existing = qc.getQueryState(spec.queryKey);
      if (existing && existing.dataUpdatedAt > 0 && Date.now() - existing.dataUpdatedAt < SETTINGS_STALE_MS) {
        continue;
      }
      void qc.prefetchQuery({
        queryKey: spec.queryKey,
        queryFn: async () => {
          const res = await apiClient.get(spec.endpoint);
          return spec.extract ? spec.extract(res.data) : res.data;
        },
        staleTime: SETTINGS_STALE_MS,
      });
    }
  } catch {
    // ignore malformed hrefs
  }
}

/** Warm sibling Settings routes/queries smoothly in idle time without blocking the main thread. */
export function scheduleSettingsWarmup(
  qc: QueryClient,
  router: AppRouterInstance,
  hrefs: string[],
  currentPathname: string
): () => void {
  const unique = Array.from(new Set(hrefs)).slice(0, 14);
  let cancelled = false;
  let index = 0;
  let timer: number | null = null;

  const step = () => {
    if (cancelled || index >= unique.length) return;
    // Prefetch 2 items per idle slice to keep network & CPU smooth
    for (let k = 0; k < 2 && index < unique.length; k++, index++) {
      prefetchAdminSettingsHref(qc, router, unique[index], currentPathname);
    }
    if (!cancelled && index < unique.length) {
      timer = window.setTimeout(step, 180);
    }
  };

  timer = window.setTimeout(step, 260);
  return () => {
    cancelled = true;
    if (timer !== null) window.clearTimeout(timer);
  };
}
