import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { serverFetchApi } from "@/lib/server-api";
import { HomepageRenderer } from "@/components/storefront/HomepageRenderer";
import type { BootstrapData, HomepageSectionEntry } from "@/types";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
    languages: {
      "ar-SA": "/",
      en: "/",
    },
  },
};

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
        telephone: bootstrap?.site?.contact_phone || "+966 11 510 8420",
        contactType: "sales",
        areaServed: "SA",
        availableLanguage: ["Arabic", "English"],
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
