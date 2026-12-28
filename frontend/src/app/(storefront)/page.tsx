import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { serverFetchApi } from "@/lib/server-api";
import { buildPageMetadata, globalSeoFromBootstrap, stripHtml } from "@/lib/seo";
import { HomepageRenderer } from "@/components/storefront/HomepageRenderer";
import type { BootstrapData, HomepageSectionEntry } from "@/types";

interface HomepageSeoPayload {
  title?: string | null;
  description?: string | null;
  keywords?: string | null;
  image?: string | null;
}

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("sg_locale")?.value;
  const fetchOpts = {
    locale: localeCookie,
    noStore: Boolean(localeCookie),
    revalidate: 60,
  };
  const [homepageData, bootstrap] = await Promise.all([
    serverFetchApi<{ sections: HomepageSectionEntry[]; seo?: HomepageSeoPayload }>("/homepage", fetchOpts),
    serverFetchApi<BootstrapData>("/bootstrap", fetchOpts),
  ]);
  const global = globalSeoFromBootstrap(bootstrap);
  const seo = homepageData?.seo;
  return buildPageMetadata(
    {
      title: seo?.title || global.title,
      description: stripHtml(seo?.description) || global.description,
      keywords: seo?.keywords || global.keywords,
      image: seo?.image || global.image,
      path: "/",
    },
    global
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ preview_homepage?: string; embed?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const previewHomepage = resolvedSearchParams?.preview_homepage;
  const isEmbeddedPreview = resolvedSearchParams?.embed === "1";
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("sg_locale")?.value;
  const currencyCookie = cookieStore.get("sg_currency")?.value;
  const fetchOpts = {
    locale: localeCookie,
    currency: currencyCookie,
    noStore: Boolean(localeCookie || currencyCookie),
    revalidate: 60,
  };

  const [homepageData, bootstrap] = await Promise.all([
    serverFetchApi<{ sections: HomepageSectionEntry[] }>("/homepage", fetchOpts),
    serverFetchApi<BootstrapData>("/bootstrap", fetchOpts),
  ]);

  const initialLocale = bootstrap?.locale?.code || localeCookie || "sa";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const orgSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: bootstrap?.site?.name || "ecomerceNext",
    url: siteUrl,
    logo: bootstrap?.site?.logo,
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: bootstrap?.site?.contact_phone || "+880 1700-000000",
        contactType: "customer service",
        availableLanguage: ["English", "Bengali", "Arabic"],
      },
    ],
  };

  const webSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: bootstrap?.site?.name || "ecomerceNext",
    url: siteUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/search?keyword={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webSchema) }}
      />
      <HomepageRenderer
        initialSections={homepageData?.sections || []}
        initialLocale={initialLocale}
        initialHomepageSelect={bootstrap?.website?.homepage_select || "ecomercenext_default"}
        previewHomepage={previewHomepage}
        isEmbeddedPreview={isEmbeddedPreview}
      />
    </>
  );
}
