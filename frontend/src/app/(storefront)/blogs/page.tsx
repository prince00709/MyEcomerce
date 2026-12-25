"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { CategorySkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function BlogsPage() {
  const { isArabic } = useApp();
  const { data: blogs = [], isLoading } = useQuery({
    queryKey: ["blogs"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; title: string; slug: string; banner?: string; short_description?: string; category?: string; created_at: string }>>>("/blogs");
      return r.data.data || [];
    },
  });

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <h1 className="mb-2 text-2xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "المدونة وأدلة الصيانة" : "ecomerceNext Blog & Maintenance Guides"}
        </h1>
        <p className="mb-7 text-sm text-[var(--sg-muted)]">
          {isArabic ? "مقالات تقنية ونصائح اختيار قطع الغيار الأصلية." : "Technical tips, OEM guides, and fleet maintenance insights."}
        </p>

        {isLoading ? (
          <CategorySkeleton count={3} />
        ) : blogs.length === 0 ? (
          <EmptyState title={isArabic ? "لا توجد مقالات حالياً" : "No blog posts yet"} />
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {blogs.map((blog) => (
              <Link
                key={blog.id}
                href={`/blogs/${blog.slug}`}
                className="group overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white transition hover:border-[var(--sg-red)] hover:shadow-md"
              >
                <div className="aspect-[16/10] overflow-hidden bg-[var(--sg-surface)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={blog.banner || "http://localhost/ecommerceNext/public/assets/img/placeholder.jpg"}
                    alt={blog.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-5">
                  {blog.category && (
                    <span className="text-[11px] font-bold uppercase text-[var(--sg-red)]">{blog.category}</span>
                  )}
                  <h2 className="mt-1 text-base font-extrabold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)]">
                    {blog.title}
                  </h2>
                  {blog.short_description && (
                    <p className="mt-2 line-clamp-3 text-xs text-[var(--sg-muted)]">{blog.short_description}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
