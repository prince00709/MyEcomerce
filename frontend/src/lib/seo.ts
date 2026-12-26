import type { Metadata } from "next";
import type { BootstrapData } from "@/types";
import { tr } from "@/lib/i18n";

export const SITE_FALLBACK = {
  name: "ecomerceNext",
  get title() { return tr("ecomerceNext | Multi-Vendor Online Marketplace"); },
  get description() { return tr("Shop Electronics, Fashion, Home & Living, Beauty, and Sports from verified sellers across Bangladesh and worldwide."); },
};

export interface GlobalSeo {
  siteName: string;
  title: string;
  description: string;
  keywords: string[];
  image?: string;
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Resolve relative asset paths into absolute URLs that social crawlers can fetch. */
export function toAbsoluteUrl(value?: string | null): string | undefined {
  const v = (value || "").trim();
  if (!v) return undefined;
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("//")) return `https:${v}`;
  const base = getSiteUrl();
  return `${base}${v.startsWith("/") ? "" : "/"}${v}`;
}

export function parseKeywords(value?: string | string[] | null): string[] {
  if (Array.isArray(value)) return value.map((k) => k.trim()).filter(Boolean);
  return (value || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

export function stripHtml(value?: string | null): string {
  return (value || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function trimText(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export function globalSeoFromBootstrap(bootstrap: BootstrapData | null | undefined): GlobalSeo {
  const site = bootstrap?.site;
  const image = toAbsoluteUrl(site?.meta_image);
  return {
    siteName: (site?.name || "").trim() || SITE_FALLBACK.name,
    title: (site?.meta_title || "").trim() || SITE_FALLBACK.title,
    description: (site?.meta_description || "").trim() || SITE_FALLBACK.description,
    keywords: parseKeywords(site?.meta_keywords),
    image,
  };
}

export interface PageSeoInput {
  title?: string | null;
  description?: string | null;
  keywords?: string | string[] | null;
  image?: string | null;
  /** Route path, e.g. "/product/foo". Used for canonical and og:url. */
  path?: string | null;
  /** When true and no page data exists, ask crawlers not to index the page. */
  noindex?: boolean;
  type?: "website" | "article";
}

/**
 * Build a complete metadata object for a storefront page.
 * Priority: page-specific value -> global SEO setting -> application default.
 */
export function buildPageMetadata(input: PageSeoInput, global: GlobalSeo): Metadata {
  const siteUrl = getSiteUrl();
  const path = input.path ? (input.path.startsWith("/") ? input.path : `/${input.path}`) : "";
  const canonical = path ? `${siteUrl}${path}` : undefined;

  const title = (input.title || "").trim() || global.title;
  const rawDescription = stripHtml(input.description);
  const description = rawDescription ? trimText(rawDescription, 320) : global.description;
  const pageKeywords = parseKeywords(input.keywords);
  const keywords = pageKeywords.length ? pageKeywords : global.keywords;
  const image = toAbsoluteUrl(input.image) || global.image;

  return {
    title: { absolute: title },
    description,
    ...(keywords.length ? { keywords } : {}),
    ...(canonical ? { alternates: { canonical } } : {}),
    robots: input.noindex ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: {
      type: input.type === "article" ? "article" : "website",
      siteName: global.siteName,
      title,
      description,
      ...(canonical ? { url: canonical } : {}),
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

/** Global metadata used by the root layout (inherited by pages without their own metadata). */
export function buildRootMetadata(global: GlobalSeo): Metadata {
  const siteUrl = getSiteUrl();
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: global.title,
      template: `%s | ${global.siteName}`,
    },
    description: global.description,
    ...(global.keywords.length ? { keywords: global.keywords } : {}),
    applicationName: global.siteName,
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName: global.siteName,
      title: global.title,
      description: global.description,
      url: `${siteUrl}/`,
      ...(global.image ? { images: [{ url: global.image }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: global.title,
      description: global.description,
      ...(global.image ? { images: [global.image] } : {}),
    },
  };
}
