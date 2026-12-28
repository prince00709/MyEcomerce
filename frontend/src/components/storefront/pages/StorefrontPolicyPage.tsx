"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  HelpCircle,
  Link2,
  Printer,
} from "lucide-react";
import { sanitizeCmsHtml } from "@/lib/sanitize-html";
import { tr } from "@/lib/i18n";
import { RELATED_CMS_POLICIES } from "./cms-page-themes";
import {
  StorefrontCmsShell,
  type CmsPageStyleConfig,
  type CmsTocHeading,
} from "./StorefrontCmsShell";

export interface StorefrontCmsPageData {
  id?: number;
  type?: string;
  slug: string;
  title: string;
  content: string;
  meta_title?: string;
  meta_description?: string;
  meta_image?: string | null;
  style_config?: CmsPageStyleConfig | null;
  updated_at?: string | null;
}

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff\u0980-\u09ff\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 48);
  return base ? `${base}-${idx}` : `section-${idx}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ");
}

export function enhanceCmsHtml(sanitizedHtml: string): {
  html: string;
  headings: CmsTocHeading[];
  wordCount: number;
} {
  if (!sanitizedHtml) return { html: "", headings: [], wordCount: 0 };

  const headings: CmsTocHeading[] = [];
  let idx = 0;
  const html = sanitizedHtml.replace(
    /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (match, levelStr: string, attrs: string, inner: string) => {
      const plain = decodeHtmlEntities(inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      if (!plain) return match;
      idx += 1;
      const id = slugifyHeading(plain, idx);
      headings.push({
        id,
        text: plain,
        level: levelStr === "3" ? 3 : 2,
      });
      const cleanAttrs = attrs.replace(/\sid\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
      return `<h${levelStr}${cleanAttrs} id="${id}" class="scroll-mt-28">${inner}</h${levelStr}>`;
    }
  );

  const plainBody = sanitizedHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const wordCount = plainBody ? plainBody.split(" ").length : 0;

  return { html, headings, wordCount };
}

export function StorefrontPolicyPage({ page }: { page: StorefrontCmsPageData }) {
  const [copied, setCopied] = useState(false);
  const [activeId, setActiveId] = useState<string>("");

  const cleanHtml = useMemo(() => sanitizeCmsHtml(page.content), [page.content]);
  const { html, headings, wordCount } = useMemo(() => enhanceCmsHtml(cleanHtml), [cleanHtml]);
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));
  const isDraftTemplate = useMemo(
    () => /\[DRAFT|\[Insert\s/i.test(page.content || ""),
    [page.content]
  );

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
        if (visible?.target.id) {
          setActiveId(visible.target.id);
        }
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
      // Clipboard unavailable in insecure context
    }
  };

  const relatedLinks = RELATED_CMS_POLICIES.filter((p) => p.slug !== page.slug);

  return (
    <StorefrontCmsShell
      slug={page.slug}
      title={page.title}
      subtitle={page.meta_description}
      updatedLabel={formattedDate ? tr("Updated {date}", { date: formattedDate }) : null}
      readingTimeLabel={tr("{min} min read", { min: readingMinutes })}
      bannerUrl={page.style_config?.banner_url}
      customHeaderColor={page.style_config?.header_color}
      containerWidth={page.style_config?.layout_width || "standard"}
      animationsEnabled={page.style_config?.animations_enabled !== false}
      headings={headings}
      activeHeadingId={activeId}
      onSelectHeading={setActiveId}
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
      sidebarExtra={
        <>
          {/* Related Policies Directory */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <h2 className="cms-heading mb-3 text-sm font-extrabold text-slate-900">
              {tr("Store Policies & Legal")}
            </h2>
            <div className="space-y-1">
              {relatedLinks.map((item) => (
                <Link
                  key={item.slug}
                  href={`/${item.slug}`}
                  className="group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-950"
                >
                  <span className="truncate">{tr(item.label)}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-700 rtl:rotate-180" />
                </Link>
              ))}
            </div>
          </div>

          {/* Need Help Card */}
          <div
            className="rounded-3xl border p-5"
            style={{
              background: "var(--cms-accent-soft)",
              borderColor: "var(--cms-accent-border)",
            }}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                style={{ background: "var(--cms-accent)" }}
              >
                <HelpCircle className="h-4 w-4" />
              </span>
              <div>
                <h3 className="cms-heading text-sm font-extrabold text-slate-900">
                  {tr("Need clarification?")}
                </h3>
                <p className="text-xs text-slate-600">{tr("Our support team is ready to help.")}</p>
              </div>
            </div>
            <Link
              href="/contact-us"
              className="mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110 active:scale-[0.98]"
              style={{ background: "var(--cms-accent)" }}
            >
              <span>{tr("Contact Support")}</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>
        </>
      }
    >
      {/* White Reading Surface */}
      <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:p-10">
        {isDraftTemplate && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">{tr("Draft Policy Notice")}</p>
              <p className="mt-0.5 text-amber-900/90">
                {tr("This document contains placeholder draft text. Store administrators can customize it anytime from Admin → Website Setup → Pages.")}
              </p>
            </div>
          </div>
        )}

        {html ? (
          <div className="cms-prose max-w-[70ch]" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-14 text-center">
            <FileText className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-bold text-slate-700">{tr("Content coming soon")}</p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {tr("This policy page has been created and is awaiting its published details.")}
            </p>
          </div>
        )}
      </article>
    </StorefrontCmsShell>
  );
}
