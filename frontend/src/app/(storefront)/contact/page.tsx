"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { StorefrontContactPage } from "@/components/storefront/pages/StorefrontContactPage";
import type { StorefrontCmsPageData } from "@/components/storefront/pages/StorefrontPolicyPage";
import type { ApiResponse } from "@/types";

export default function ContactPage() {
  const { data: cmsPage } = useQuery({
    queryKey: ["cms-page", "contact-us"],
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiClient.get<ApiResponse<StorefrontCmsPageData>>("/pages/contact-us");
        return res.data.data;
      } catch {
        return null;
      }
    },
  });

  return <StorefrontContactPage cmsPage={cmsPage} />;
}
