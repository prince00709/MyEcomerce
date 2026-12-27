"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Clock } from "lucide-react";
import { sanitizeCmsHtml } from "@/lib/sanitize-html";
import type { StorefrontCmsPageData } from "./StorefrontPolicyPage";
import { tr } from "@/lib/i18n";

export function StorefrontCustomCmsPage({ page }: { page: StorefrontCmsPageData }) {
  const cleanHtml = useMemo(() => sanitizeCmsHtml(page.content), [page.content]);
  const formattedDate = useMemo(() => {
    if (!page.updated_at) return null;
    const d = new Date(page.updated_at);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }, [page.updated_at]);

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900">
      <div className="border-b border-slate-200/90 bg-white">
        <div className="sg-container max-w-4xl py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Link href="/" className="transition hover:text-slate-950">
              {tr("Home")}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <span className="font-semibold text-slate-800">{page.title}</span>
          </nav>

          <h1 className="text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
            {page.title}
          </h1>

          {page.meta_description && (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
              {page.meta_description}
            </p>
          )}

          {formattedDate && (
            <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {tr("Updated {date}", { date: formattedDate })}
            </p>
          )}
        </div>
      </div>

      <div className="sg-container max-w-4xl py-10 sm:py-12">
        <article className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-10">
          <div
            className="prose prose-slate max-w-[70ch] prose-headings:font-black prose-headings:tracking-tight prose-headings:text-slate-950 prose-p:leading-[1.75] prose-p:text-slate-700 prose-a:font-semibold prose-a:text-indigo-600"
            dangerouslySetInnerHTML={{ __html: cleanHtml }}
          />
        </article>

        <div className="mt-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 transition hover:text-slate-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tr("Back to Storefront")}
          </Link>
        </div>
      </div>
    </div>
  );
}
