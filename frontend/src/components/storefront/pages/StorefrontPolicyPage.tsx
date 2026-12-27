"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  Link2,
  Printer,
  Scale,
  ShieldCheck,
  Store,
} from "lucide-react";
import { sanitizeCmsHtml } from "@/lib/sanitize-html";
import { tr } from "@/lib/i18n";

export interface StorefrontCmsPageData {
  id?: number;
  type?: string;
  slug: string;
  title: string;
  content: string;
  meta_title?: string;
  meta_description?: string;
  updated_at?: string | null;
}

interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

const RELATED_POLICIES = [
  { slug: "return-policy", label: "Return Policy", group: "Customer" },
  { slug: "support-policy", label: "Support Policy", group: "Customer" },
  { slug: "privacy-policy", label: "Privacy Policy", group: "Legal" },
  { slug: "terms", label: "Terms & Conditions", group: "Legal" },
  { slug: "seller-policy", label: "Seller Policy", group: "Seller" },
  { slug: "seller-legal-notice", label: "Seller Legal Notice", group: "Seller" },
  { slug: "seller-withdrawal-policy", label: "Seller Right of Withdrawal", group: "Seller" },
  { slug: "seller-terms-and-conditions", label: "Seller Terms & Conditions", group: "Seller" },
];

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

function enhancePolicyHtml(sanitizedHtml: string): {
  html: string;
  headings: TocHeading[];
  wordCount: number;
} {
  if (!sanitizedHtml) return { html: "", headings: [], wordCount: 0 };

  const headings: TocHeading[] = [];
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

function policyCategoryMeta(slug: string): {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  if (slug.startsWith("seller")) {
    return { label: tr("Seller Governance"), icon: Store };
  }
  if (slug === "privacy-policy" || slug === "terms") {
    return { label: tr("Legal & Privacy"), icon: Scale };
  }
  return { label: tr("Customer Policy"), icon: ShieldCheck };
}

export function StorefrontPolicyPage({ page }: { page: StorefrontCmsPageData }) {
  const [copied, setCopied] = useState(false);
  const [activeId, setActiveId] = useState<string>("");

  const cleanHtml = useMemo(() => sanitizeCmsHtml(page.content), [page.content]);
  const { html, headings, wordCount } = useMemo(() => enhancePolicyHtml(cleanHtml), [cleanHtml]);

  const isDraft = useMemo(
    () => /\[DRAFT|\[Insert/i.test(page.content || ""),
    [page.content]
  );

  const readingMinutes = Math.max(1, Math.ceil(wordCount / 210));
  const category = policyCategoryMeta(page.slug);
  const CategoryIcon = category.icon;

  const formattedDate = useMemo(() => {
    if (!page.updated_at) return null;
    const d = new Date(page.updated_at);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }, [page.updated_at]);

  useEffect(() => {
    if (headings.length === 0 || typeof window === "undefined") return;
    setActiveId(headings[0].id);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length > 0) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-18% 0px -68% 0px", threshold: 0.1 }
    );

    headings.forEach((h) => {
      const el = document.getElementById(h.id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [headings]);

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // non-blocking
    }
  };

  const related = RELATED_POLICIES.filter((p) => p.slug !== page.slug);

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900">
      {/* Clean Editorial Header Band */}
      <div className="border-b border-slate-200/90 bg-white">
        <div className="sg-container max-w-6xl py-10 sm:py-14">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
            <Link href="/" className="transition hover:text-slate-950">
              {tr("Home")}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <span className="text-slate-400">{category.label}</span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <span className="font-semibold text-slate-800">{page.title}</span>
          </nav>

          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700">
                <CategoryIcon className="h-3.5 w-3.5 text-slate-900" />
                <span>{category.label}</span>
              </div>

              <h1 className="text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                {page.title}
              </h1>

              {page.meta_description && (
                <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
                  {page.meta_description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium text-slate-500">
                {formattedDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {tr("Updated {date}", { date: formattedDate })}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                  {tr("{min} min read", { min: readingMinutes })}
                </span>
              </div>
            </div>

            {/* Utility Actions */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:border-slate-900 hover:text-slate-950 active:scale-[0.97] cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>{copied ? tr("Link Copied") : tr("Copy Link")}</span>
              </button>
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:border-slate-900 hover:text-slate-950 active:scale-[0.97] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{tr("Print")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Reading Layout */}
      <div className="sg-container max-w-6xl py-10 sm:py-12">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Primary Reading Surface (Optimal 65–75ch Measure) */}
          <article className="lg:col-span-8">
            {isDraft && (
              <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-300/80 bg-amber-50 px-5 py-4 text-amber-950">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="space-y-1 text-xs leading-relaxed">
                  <p className="font-extrabold">
                    {tr("Draft Policy Template — Customization Required")}
                  </p>
                  <p className="text-amber-900/85">
                    {tr("This page currently displays a draft policy structure containing placeholder fields. Store administrators can review and replace all bracketed placeholders in Admin → Website Setup → Pages.")}
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-10">
              {html ? (
                <div
                  className="prose prose-slate max-w-[70ch] prose-headings:scroll-mt-28 prose-headings:font-black prose-headings:tracking-tight prose-headings:text-slate-950 prose-h2:mt-9 prose-h2:mb-3 prose-h2:border-b prose-h2:border-slate-100 prose-h2:pb-2.5 prose-h2:text-xl prose-h3:mt-6 prose-h3:text-base prose-p:leading-[1.75] prose-p:text-slate-700 prose-li:leading-[1.7] prose-li:text-slate-700 prose-a:font-semibold prose-a:text-indigo-600 prose-a:no-underline hover:prose-a:underline prose-strong:text-slate-950"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              ) : (
                <div className="py-12 text-center">
                  <FileText className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-3 text-sm font-bold text-slate-700">
                    {tr("This policy document has not been published yet.")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {tr("Please check back soon or contact our support team for assistance.")}
                  </p>
                </div>
              )}
            </div>

            {/* Need Help CTA */}
            <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 sm:flex-row sm:items-center print:hidden">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
                  <HelpCircle className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-slate-950">
                    {tr("Have questions about this policy?")}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {tr("Our customer care and seller support team is here to clarify any terms.")}
                  </p>
                </div>
              </div>
              <Link
                href="/contact-us"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-extrabold text-white transition hover:bg-slate-800 active:scale-[0.97]"
              >
                <span>{tr("Contact Support")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </article>

          {/* Right Sticky Rail: Table of Contents + Related Policies */}
          <aside className="space-y-6 lg:col-span-4 print:hidden">
            {headings.length > 0 && (
              <div className="sticky top-28 space-y-6">
                <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
                  <p className="mb-3 text-xs font-black tracking-tight text-slate-950">
                    {tr("On This Page")}
                  </p>
                  <nav aria-label={tr("Table of contents")} className="space-y-1">
                    {headings.map((h) => {
                      const isActive = activeId === h.id;
                      return (
                        <a
                          key={h.id}
                          href={`#${h.id}`}
                          className={`block rounded-lg px-2.5 py-1.5 text-xs transition ${
                            h.level === 3 ? "ps-5" : ""
                          } ${
                            isActive
                              ? "bg-slate-950 font-bold text-white"
                              : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                          }`}
                        >
                          {h.text}
                        </a>
                      );
                    })}
                  </nav>
                </div>

                <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
                  <p className="mb-3 text-xs font-black tracking-tight text-slate-950">
                    {tr("Marketplace Policies")}
                  </p>
                  <ul className="space-y-1">
                    {related.map((item) => (
                      <li key={item.slug}>
                        <Link
                          href={`/${item.slug}`}
                          className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                        >
                          <span>{tr(item.label)}</span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {headings.length === 0 && (
              <div className="sticky top-28 rounded-2xl border border-slate-200/90 bg-white p-5">
                <p className="mb-3 text-xs font-black tracking-tight text-slate-950">
                  {tr("Marketplace Policies")}
                </p>
                <ul className="space-y-1">
                  {related.map((item) => (
                    <li key={item.slug}>
                      <Link
                        href={`/${item.slug}`}
                        className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                      >
                        <span>{tr(item.label)}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
