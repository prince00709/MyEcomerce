import type { MouseEvent } from "react";

const SHALLOW_PATHS = new Set([
  "/admin/orders",
  "/admin/products",
  "/admin/wholesale-products/all",
  "/admin/wholesale-products/in-house",
  "/admin/wholesale-products/seller",
  "/admin/settings",
  "/admin/payments",
  "/admin/shipping",
  "/admin/staff",
  "/admin/addons",
  "/admin/marketing",
  "/admin/reports",
  "/admin/sellers",
  "/admin/support",
  "/admin/blogs",
  "/admin/ecomercenext/b2b",
]);

export function isPlainTabClick(event: MouseEvent<HTMLAnchorElement>) {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const target = event.currentTarget.getAttribute("target");
  if (target && target !== "_self") return false;
  return !event.currentTarget.hasAttribute("download");
}

/** Programmatically update query-string tab on the current shallow admin path without a server navigation. */
export function pushShallowAdminHref(href: string): boolean {
  if (typeof window === "undefined") return false;
  const url = new URL(href, window.location.origin);
  if (
    url.origin !== window.location.origin ||
    url.pathname !== window.location.pathname ||
    !SHALLOW_PATHS.has(url.pathname)
  ) {
    return false;
  }
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.pushState(null, "", next);
  }
  return true;
}

/** Update filter/section tabs on the current page without a server navigation. */
export function navigateAdminTab(event: MouseEvent<HTMLAnchorElement>, href: string): boolean {
  if (!isPlainTabClick(event)) return false;
  const url = new URL(href, window.location.origin);
  if (
    url.origin !== window.location.origin ||
    url.pathname !== window.location.pathname ||
    !SHALLOW_PATHS.has(url.pathname)
  ) {
    return false;
  }

  event.preventDefault();
  pushShallowAdminHref(href);
  return true;
}
