"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BookOpen, Calendar, Check, Clock, Printer, Share2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notifySuccess } from "@/lib/alert";
import { ErrorState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface BlogDetailPayload {
  blog: {
    id: number;
    title: string;
    slug: string;
    banner?: string | null;
    description?: string;
    short_description?: string;
    tags?: string[];
    reading_time_mins?: number;
    category?: { id: number; name: string; slug: string } | null;
    created_at: string;
  };
  recent: Array<{
    id: number;
    title: string;
    slug: string;
    banner?: string | null;
    short_description?: string;
    category?: { id: number; name: string; slug: string } | null;
    created_at: string;
  }>;
}

export default function BlogDetailPage() {
  const params = useParams<{ slug: string }>();
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (h > 0) setProgress(Math.min(100, Math.max(0, (window.scrollY / h) * 100)));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["blog-detail", params.slug],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<BlogDetailPayload>>(`/blogs/${params.slug}`);
      return r.data.data;
    },
  });

  if (isLoading) {
    return (
      <div className="sg-container max-w-4xl py-12">
        <div className="h-96 animate-pulse rounded-3xl bg-slate-200/70" />
      </div>
    );
  }
  if (isError || !data?.blog) {
    return (
      <div className="sg-container py-12">
        <ErrorState message={tr("Article not found.")} />
      </div>
    );
  }

  const { blog, recent = [] } = data;

  return (
    <div className="min-h-screen bg-[var(--sg-surface)] pb-16">
      {/* Reading Progress Hairline */}
      <div className="fixed inset-x-0 top-0 z-50 h-1 bg-transparent">
        <div
          className="h-full bg-gradient-to-r from-indigo-600 via-violet-600 to-rose-500 transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>

      <article className="sg-container max-w-4xl py-8 sm:py-12 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/blogs"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            {tr("Back to Journal")}
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                setCopied(true);
                void notifySuccess(tr("Article link copied!"));
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
              {copied ? tr("Copied") : tr("Copy Link")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              {tr("Print")}
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
          {blog.banner && (
            <div className="relative aspect-[16/8] w-full overflow-hidden bg-slate-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={blog.banner} alt={blog.title} className="h-full w-full object-cover" />
            </div>
          )}

          <div className="p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
              {blog.category?.name && (
                <span className="rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-black uppercase text-indigo-700">
                  {blog.category.name}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                {blog.created_at ? new Date(blog.created_at).toLocaleDateString() : ""}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {blog.reading_time_mins || 3} {tr("min read")}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-black leading-tight tracking-tight text-slate-950 sm:text-4xl">
              {blog.title}
            </h1>

            {blog.short_description && (
              <p className="mt-4 rounded-2xl border-s-4 border-indigo-500 bg-indigo-50/50 p-4 text-sm font-medium leading-relaxed text-slate-700">
                {blog.short_description}
              </p>
            )}

            <div
              className="prose prose-slate mt-8 max-w-none prose-headings:font-black prose-a:text-indigo-600"
              dangerouslySetInnerHTML={{ __html: blog.description || blog.short_description || "" }}
            />

            {blog.tags && blog.tags.length > 0 && (
              <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-5">
                {blog.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Related Stories */}
        {recent.length > 0 && (
          <section className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-950">{tr("More Stories You Might Like")}</h2>
              <Link href="/blogs" className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline">
                {tr("All Articles")} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {recent.slice(0, 4).map((r) => (
                <Link
                  key={r.id}
                  href={`/blogs/${r.slug}`}
                  data-sg-follow="1"
                  className="sg-follow group flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-indigo-300 hover:shadow-md"
                >
                  <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {r.banner ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={r.banner} alt={r.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-400">
                        <BookOpen className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {r.category?.name && (
                      <div className="text-[10px] font-black uppercase text-indigo-600">{r.category.name}</div>
                    )}
                    <div className="line-clamp-2 text-xs font-extrabold text-slate-900 group-hover:text-indigo-600">
                      {r.title}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  );
}
