"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Calendar, Clock, Search, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { CategorySkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface StorefrontBlogItem {
  id: number;
  title: string;
  slug: string;
  banner?: string | null;
  short_description?: string;
  tags?: string[];
  is_featured?: boolean;
  reading_time_mins?: number;
  category?: { id: number; name: string; slug: string } | string | null;
  created_at: string;
}

function getCategoryName(cat: StorefrontBlogItem["category"]): string {
  if (!cat) return "";
  return typeof cat === "string" ? cat : cat.name;
}

export default function BlogsPage() {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("");

  const { data: blogs = [], isLoading } = useQuery({
    queryKey: ["blogs"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<StorefrontBlogItem[]>>("/blogs");
      return r.data.data || [];
    },
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const b of blogs) {
      const name = getCategoryName(b.category);
      if (name) set.add(name);
    }
    return Array.from(set);
  }, [blogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blogs.filter((b) => {
      const cName = getCategoryName(b.category);
      if (activeCategory && cName !== activeCategory) return false;
      if (q && !b.title.toLowerCase().includes(q) && !(b.short_description || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [blogs, search, activeCategory]);

  const featuredPost = !search && !activeCategory ? filtered[0] : null;
  const gridPosts = featuredPost ? filtered.slice(1) : filtered;

  return (
    <div className="min-h-screen bg-[var(--sg-surface)] pb-16">
      {/* Magazine Hero Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 py-12 text-white sm:py-16">
        <div className="pointer-events-none absolute -end-16 -top-16 h-64 w-64 rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="sg-container relative">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11px] font-black uppercase tracking-widest text-indigo-200 backdrop-blur-xs">
                <BookOpen className="h-3.5 w-3.5" />
                {tr("Editorial Journal & Guides")}
              </span>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
                {tr("Stories, Buying Guides & Style Notes")}
              </h1>
              <p className="text-sm text-slate-300 sm:text-base">
                {tr("Curated product reviews, seasonal lookbooks, and smart shopping insights from our editorial team.")}
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search articles & guides...")}
                className="h-11 w-full rounded-2xl border border-white/15 bg-white/10 ps-10 pe-4 text-xs font-semibold text-white placeholder:text-slate-400 backdrop-blur-xs focus:border-white focus:outline-none"
              />
            </div>
          </div>

          {/* Category Pills */}
          {categories.length > 0 && (
            <div className="mt-7 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory("")}
                className={`rounded-full px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                  activeCategory === "" ? "bg-white text-slate-950 shadow-sm" : "bg-white/10 text-white/85 hover:bg-white/20"
                }`}
              >
                {tr("All Stories")} ({blogs.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`rounded-full px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                    activeCategory === cat ? "bg-white text-slate-950 shadow-sm" : "bg-white/10 text-white/85 hover:bg-white/20"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="sg-container mt-10 space-y-10">
        {isLoading ? (
          <CategorySkeleton count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState title={tr("No articles found")} description={tr("Try another search keyword or category.")} />
        ) : (
          <>
            {/* Featured Lead Story */}
            {featuredPost && (
              <Link
                href={`/blogs/${featuredPost.slug}`}
                data-sg-follow="1"
                className="sg-follow group grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:border-indigo-300 hover:shadow-xl lg:grid-cols-12"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-slate-900 lg:col-span-7 lg:aspect-auto">
                  {featuredPost.banner ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={featuredPost.banner}
                      alt={featuredPost.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full min-h-[260px] items-center justify-center bg-gradient-to-br from-indigo-600 to-slate-900 text-white/60">
                      <Sparkles className="h-12 w-12" />
                    </div>
                  )}
                </div>
                <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="rounded-full bg-indigo-100 px-3 py-1 text-indigo-700 uppercase">
                        {getCategoryName(featuredPost.category) || tr("Featured")}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="h-3.5 w-3.5" /> {featuredPost.reading_time_mins || 3} {tr("min read")}
                      </span>
                    </div>
                    <h2 className="text-2xl font-black leading-tight text-slate-950 transition-colors group-hover:text-indigo-600">
                      {featuredPost.title}
                    </h2>
                    {featuredPost.short_description && (
                      <p className="line-clamp-3 text-sm leading-relaxed text-slate-600">
                        {featuredPost.short_description}
                      </p>
                    )}
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
                      <Calendar className="h-3.5 w-3.5" />
                      {featuredPost.created_at ? new Date(featuredPost.created_at).toLocaleDateString() : ""}
                    </span>
                    <span className="inline-flex items-center gap-1 font-black text-indigo-600">
                      {tr("Read Article")} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                    </span>
                  </div>
                </div>
              </Link>
            )}

            {/* Editorial Articles Grid */}
            {gridPosts.length > 0 && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {gridPosts.map((blog) => (
                  <Link
                    key={blog.id}
                    href={`/blogs/${blog.slug}`}
                    data-sg-follow="1"
                    className="sg-follow group flex flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xs transition hover:border-indigo-300 hover:shadow-lg"
                  >
                    <div className="aspect-[16/10] overflow-hidden bg-slate-100">
                      {blog.banner ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={blog.banner}
                          alt={blog.title}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-gradient-to-br from-slate-800 to-indigo-900 text-white/50">
                          <BookOpen className="h-8 w-8" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="uppercase tracking-wider text-indigo-600">
                            {getCategoryName(blog.category) || tr("Journal")}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Clock className="h-3 w-3" /> {blog.reading_time_mins || 2} {tr("min")}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-black leading-snug text-slate-950 transition-colors group-hover:text-indigo-600">
                          {blog.title}
                        </h3>
                        {blog.short_description && (
                          <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600">
                            {blog.short_description}
                          </p>
                        )}
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] font-bold text-slate-500">
                        <span>{blog.created_at ? new Date(blog.created_at).toLocaleDateString() : ""}</span>
                        <span className="inline-flex items-center gap-1 text-slate-900 group-hover:text-indigo-600">
                          {tr("Read")} <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
