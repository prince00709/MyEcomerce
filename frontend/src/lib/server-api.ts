import type { ApiResponse } from "@/types";

const LARAVEL_ORIGIN = (process.env.LARAVEL_BACKEND_URL || "http://localhost/ecommerceNext").replace(/\/+$/, "");

export async function serverFetchApi<T>(
  path: string,
  options?: {
    revalidate?: number;
    locale?: string;
    currency?: string;
    cookie?: string;
    noStore?: boolean;
  }
): Promise<T | null> {
  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    };
    if (options?.locale) {
      headers["X-App-Language"] = options.locale;
    }
    if (options?.currency) {
      headers["X-App-Currency"] = options.currency;
    }
    if (options?.cookie) {
      const siteOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
      headers["Cookie"] = options.cookie;
      headers["Referer"] = `${siteOrigin}/`;
      headers["Origin"] = siteOrigin;
    }

    const fetchInit: RequestInit & { next?: { revalidate?: number } } = { headers };
    if (options?.noStore || options?.cookie) {
      fetchInit.cache = "no-store";
    } else {
      fetchInit.next = { revalidate: options?.revalidate ?? 60 };
    }

    const res = await fetch(`${LARAVEL_ORIGIN}/api/v1${path}`, fetchInit);

    if (!res.ok) return null;
    const json = (await res.json()) as ApiResponse<T>;
    return json.success ? json.data : null;
  } catch {
    return null;
  }
}
