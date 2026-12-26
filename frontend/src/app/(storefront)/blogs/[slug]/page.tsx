"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { ErrorState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function BlogDetailPage() {
  const params = useParams<{ slug: string }>();
  const { data: blog, isLoading, isError } = useQuery({
    queryKey: ["blog-detail", params.slug],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<{ title: string; banner?: string; description?: string; short_description?: string; created_at: string }>
      >(`/blogs/${params.slug}`);
      return r.data.data;
    },
  });

  if (isLoading) return <div className="sg-container py-10 h-96 animate-pulse" />;
  if (isError || !blog) return <div className="sg-container py-10"><ErrorState message={tr("Article not found.")} /></div>;

  return (
    <article className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container max-w-3xl">
        <div className="overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white">
          {blog.banner && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={blog.banner} alt={blog.title} className="max-h-96 w-full object-cover" />
          )}
          <div className="p-6 sm:p-8">
            <h1 className="text-2xl font-extrabold text-[var(--sg-black)] sm:text-3xl">{blog.title}</h1>
            <div
              className="prose prose-sm mt-6 max-w-none text-[var(--sg-ink-2)]"
              dangerouslySetInnerHTML={{ __html: blog.description || blog.short_description || "" }}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
