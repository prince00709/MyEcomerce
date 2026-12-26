"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { ErrorState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function DynamicCmsPage() {
  const params = useParams<{ slug: string }>();
  const { data: page, isLoading, isError } = useQuery({
    queryKey: ["cms-page", params.slug],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<{ title: string; content: string; slug: string }>>(
        `/pages/${params.slug}`
      );
      return r.data.data;
    },
  });

  if (isLoading) return <div className="sg-container py-12 h-80 animate-pulse" />;
  if (isError || !page) {
    return (
      <div className="sg-container py-12">
        <ErrorState title={tr("Page Not Found")} message={tr("We could not find a page for \"{slug}\".", { slug: params.slug })} />
      </div>
    );
  }

  return (
    <div className="bg-[var(--sg-surface)] py-12">
      <div className="sg-container max-w-4xl">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-7 sm:p-10">
          <h1 className="mb-6 border-b border-[var(--sg-border)] pb-4 text-2xl font-extrabold text-[var(--sg-black)] sm:text-3xl">
            {page.title}
          </h1>
          <div
            className="prose prose-sm max-w-none text-[var(--sg-ink-2)] leading-relaxed"
            dangerouslySetInnerHTML={{ __html: page.content || "" }}
          />
        </div>
      </div>
    </div>
  );
}
