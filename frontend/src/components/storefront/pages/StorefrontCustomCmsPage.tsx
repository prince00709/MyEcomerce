"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, FileText, Link2, Printer } from "lucide-react";
import { sanitizeCmsHtml } from "@/lib/sanitize-html";
import { enhanceCmsHtml, type StorefrontCmsPageData } from "./StorefrontPolicyPage";
import { StorefrontCmsShell } from "./StorefrontCmsShell";
import { tr } from "@/lib/i18n";

export function StorefrontCustomCmsPage({ page }: { page: StorefrontCmsPageData }) {
  const [copied, setCopied] = useState(false);
  const [activeId, setActiveId] = useState<string>("");

  const cleanHtml = useMemo(() => sanitizeCmsHtml(page.content), [page.content]);
  const { html, headings, wordCount } = useMemo(() => enhanceCmsHtml(cleanHtml), [cleanHtml]);
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));

  const formattedDate = useMemo(() => {
    if (!page.updated_at) return null;
    const d = new Date(page.updated_at);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }, [page.updated_at]);

  useEffect(() => {
    if (headings.length === 0) return;
    setActiveId(headings[0].id);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target.id) setActiveId(visible.target.id);
      },
      { rootMargin: "-18% 0px -65% 0px", threshold: 0.05 }
    );
    headings.forEach((h) => {
      const el = document.getElementById(h.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [headings]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <StorefrontCmsShell
      slug={page.slug}
      title={page.title}
      subtitle={page.meta_description}
      updatedLabel={formattedDate ? tr("Updated {date}", { date: formattedDate }) : null}
      readingTimeLabel={wordCount > 40 ? tr("{min} min read", { min: readingMinutes }) : null}
      bannerUrl={page.style_config?.banner_url}
      customHeaderColor={page.style_config?.header_color}
      animationsEnabled={page.style_config?.animations_enabled !== false}
      headings={headings}
      activeHeadingId={activeId}
      onSelectHeading={setActiveId}
      containerWidth={page.style_config?.layout_width || (headings.length > 0 ? "standard" : "narrow")}
      headerActions={
        <>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-white/25 active:scale-[0.97] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            <span>{copied ? tr("Link Copied") : tr("Copy Link")}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-slate-900 shadow-xs transition hover:bg-white/90 active:scale-[0.97] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{tr("Print")}</span>
          </button>
        </>
      }
    >
      <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:p-10">
        {html ? (
          <div className="cms-prose max-w-[70ch]" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-14 text-center">
            <FileText className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-bold text-slate-700">{tr("No content published yet")}</p>
          </div>
        )}
      </article>

      <div className="mt-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 transition hover:text-slate-950"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {tr("Back to Storefront")}
        </Link>
      </div>
    </StorefrontCmsShell>
  );
}
