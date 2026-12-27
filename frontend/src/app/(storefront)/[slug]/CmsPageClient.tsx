"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { ErrorState } from "@/components/ui/primitives";
import {
  StorefrontPolicyPage,
  type StorefrontCmsPageData,
} from "@/components/storefront/pages/StorefrontPolicyPage";
import { StorefrontContactPage } from "@/components/storefront/pages/StorefrontContactPage";
import { StorefrontCustomCmsPage } from "@/components/storefront/pages/StorefrontCustomCmsPage";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

const POLICY_SLUGS = new Set([
  "seller-policy",
  "return-policy",
  "support-policy",
  "terms",
  "privacy-policy",
  "seller-legal-notice",
  "seller-withdrawal-policy",
  "seller-terms-and-conditions",
]);

export default function DynamicCmsPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params.slug || "");

  const { data: page, isLoading, isError } = useQuery({
    queryKey: ["cms-page", slug],
    staleTime: 60_000,
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<StorefrontCmsPageData>>(
        `/pages/${encodeURIComponent(slug)}`
      );
      return r.data.data;
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] py-12">
        <div className="sg-container max-w-5xl space-y-5">
          <div className="h-10 w-64 animate-pulse rounded-2xl bg-slate-200/80" />
          <div className="h-96 w-full animate-pulse rounded-3xl bg-white shadow-2xs" />
        </div>
      </div>
    );
  }

  if (isError || !page) {
    return (
      <div className="sg-container py-12">
        <ErrorState
          title={tr("Page Not Found")}
          message={tr('We could not find a page for "{slug}".', { slug })}
        />
      </div>
    );
  }

  if (slug === "contact-us" || page.type === "contact_us_page") {
    return <StorefrontContactPage cmsPage={page} />;
  }

  if (POLICY_SLUGS.has(slug) || (page.type && page.type !== "custom_page")) {
    return <StorefrontPolicyPage page={page} />;
  }

  return <StorefrontCustomCmsPage page={page} />;
}
