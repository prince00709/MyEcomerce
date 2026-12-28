"use client";

import React from "react";
import { ArrowRight, Eye, Flame, LayoutGrid, Sparkles, Star, Tag } from "lucide-react";
import { tr } from "@/lib/i18n";

export interface CatalogMetaCategory {
  id: number;
  name: string;
  slug: string;
  parent_id: number;
  level: number;
  featured: boolean;
  image?: string | null;
}

export interface CatalogMetaBrand {
  id: number;
  name: string;
  slug: string;
  logo?: string | null;
  top: boolean;
}

export interface CatalogMetaProduct {
  id: number;
  name: string;
  slug: string;
  price: number;
  price_formatted: string;
  category_id: number;
  featured: boolean;
  image?: string | null;
}

export interface CategoryShowcaseEntry {
  category_id: number;
  design_style: "editorial_split" | "gradient_banner" | "bento_spotlight";
  accent_color: string;
  banner_image: string;
  tagline: string;
  product_limit: number;
  selected_product_ids: number[];
}

export interface SectionPreviewProps {
  sectionKey: string;
  title: string;
  subtitle?: string;
  badge?: string;
  cardStyle?: string;
  layoutStyle?: string;
  columns?: number;
  bgTone?: string;
  ctaLabel?: string;
  bannerImage?: string;
  selectedIds?: number[];
  categoryShowcases?: CategoryShowcaseEntry[];
  catalogMeta?: {
    categories: CatalogMetaCategory[];
    brands: CatalogMetaBrand[];
    products: CatalogMetaProduct[];
  };
}

/** Compact visual thumbnail shown on each section row in the list */
export function SectionMiniThumb({
  sectionKey,
  bgTone,
  enabled,
}: {
  sectionKey: string;
  bgTone?: string;
  enabled: boolean;
}) {
  const isDark = bgTone === "dark" || sectionKey === "hero" || sectionKey === "b2b_cta";
  const accentMap: Record<string, string> = {
    hero: "from-slate-900 via-indigo-900 to-violet-900",
    categories: "from-amber-400 to-orange-500",
    category_product_showcase: "from-indigo-600 via-fuchsia-600 to-rose-500",
    featured_products: "from-violet-600 to-indigo-600",
    best_selling: "from-emerald-500 to-teal-600",
    new_arrivals: "from-sky-500 to-blue-600",
    wholesale_deals: "from-rose-500 to-red-600",
    parts_manufacturers: "from-slate-700 to-slate-900",
    testimonials: "from-amber-500 to-yellow-500",
    partners: "from-cyan-500 to-teal-500",
    newsletter: "from-indigo-600 to-slate-900",
  };
  const grad = accentMap[sectionKey] || "from-slate-600 to-slate-800";

  return (
    <div
      className={`relative flex h-11 w-16 shrink-0 flex-col justify-between overflow-hidden rounded-xl border p-1.5 transition ${
        enabled ? "border-slate-200 shadow-2xs" : "border-slate-200 opacity-45 grayscale"
      } ${isDark ? "bg-slate-900" : "bg-white"}`}
      title={sectionKey}
    >
      <div className={`h-2 w-full rounded-sm bg-gradient-to-r ${grad}`} />
      <div className="grid grid-cols-3 gap-1">
        <span className={`h-3.5 rounded-xs ${isDark ? "bg-white/20" : "bg-slate-100"}`} />
        <span className={`h-3.5 rounded-xs ${isDark ? "bg-white/15" : "bg-slate-200/80"}`} />
        <span className={`h-3.5 rounded-xs ${isDark ? "bg-white/20" : "bg-slate-100"}`} />
      </div>
    </div>
  );
}

/** Live interactive preview rendered inside the section editor */
export function SectionLivePreview({
  sectionKey,
  title,
  subtitle,
  badge,
  cardStyle = "elevated",
  layoutStyle = "grid",
  columns = 4,
  bgTone = "default",
  ctaLabel,
  bannerImage,
  selectedIds = [],
  categoryShowcases = [],
  catalogMeta,
}: SectionPreviewProps) {
  const isDark = bgTone === "dark" || cardStyle === "dark_studio";
  const isSoft = bgTone === "soft_tint";
  const isGradient = bgTone === "gradient";

  const wrapperCls = isDark
    ? "bg-slate-950 text-white border-slate-800"
    : isGradient
    ? "bg-gradient-to-br from-indigo-50 via-white to-rose-50 text-slate-900 border-indigo-200/80"
    : isSoft
    ? "bg-slate-50 text-slate-900 border-slate-200"
    : "bg-white text-slate-900 border-slate-200";

  const cardCls =
    cardStyle === "glass"
      ? "bg-white/75 backdrop-blur-md border-white/60 shadow-sm"
      : cardStyle === "minimal"
      ? isDark
        ? "bg-transparent border-slate-800"
        : "bg-transparent border-slate-200"
      : cardStyle === "dark_studio"
      ? "bg-slate-900 border-slate-800 text-white"
      : isDark
      ? "bg-slate-900 border-slate-800 text-white shadow-sm"
      : "bg-white border-slate-200/90 shadow-xs";

  const previewCols = Math.min(4, Math.max(2, columns || 4));
  const gridColsCls =
    previewCols === 2
      ? "grid-cols-2"
      : previewCols === 3
      ? "grid-cols-3"
      : "grid-cols-2 sm:grid-cols-4";

  const products = catalogMeta?.products || [];
  const categories = catalogMeta?.categories || [];
  const brands = catalogMeta?.brands || [];

  const resolvedProducts =
    selectedIds.length > 0
      ? selectedIds
          .map((id) => products.find((p) => p.id === id))
          .filter((p): p is CatalogMetaProduct => Boolean(p))
      : products.slice(0, previewCols);

  const resolvedCategories =
    selectedIds.length > 0
      ? selectedIds
          .map((id) => categories.find((c) => c.id === id))
          .filter((c): c is CatalogMetaCategory => Boolean(c))
      : categories.slice(0, 4);

  const resolvedBrands =
    selectedIds.length > 0
      ? selectedIds
          .map((id) => brands.find((b) => b.id === id))
          .filter((b): b is CatalogMetaBrand => Boolean(b))
      : brands.slice(0, 6);

  return (
    <div className="overflow-hidden rounded-2xl border border-indigo-200/80 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-indigo-100 bg-gradient-to-r from-indigo-50/90 via-violet-50/60 to-white px-4 py-2">
        <div className="flex items-center gap-2 text-[11px] font-extrabold text-indigo-900">
          <Eye className="h-3.5 w-3.5 text-indigo-600" />
          <span>{tr("Live Section Preview")}</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 border border-indigo-100">
            {layoutStyle} · {cardStyle.replace("_", " ")} · {columns} cols
          </span>
        </div>
        <span className="text-[10px] font-semibold text-indigo-500">{tr("Updates as you edit")}</span>
      </div>

      <div className={`p-4 border-t ${wrapperCls}`}>
        {/* Section Header Preview */}
        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            {badge && (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-indigo-500">
                <Sparkles className="h-2.5 w-2.5" />
                {badge}
              </span>
            )}
            <h4 className="text-sm font-black tracking-tight">{title || sectionKey}</h4>
            {subtitle && (
              <p className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>{subtitle}</p>
            )}
          </div>
          {ctaLabel && (
            <span className="inline-flex items-center gap-1 rounded-full border border-current/20 px-2.5 py-1 text-[10px] font-bold">
              {ctaLabel} <ArrowRight className="h-3 w-3" />
            </span>
          )}
        </div>

        {/* Optional Banner Strip */}
        {bannerImage && (
          <div className="mb-3 overflow-hidden rounded-xl border border-black/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={bannerImage} alt="" className="h-20 w-full object-cover" />
          </div>
        )}

        {/* Section-specific live preview body */}
        {sectionKey === "category_product_showcase" ? (
          <div className="space-y-3">
            {(categoryShowcases.length > 0
              ? categoryShowcases
              : categories.slice(0, 2).map((c, idx) => ({
                  category_id: c.id,
                  design_style: idx % 2 === 0 ? ("editorial_split" as const) : ("gradient_banner" as const),
                  accent_color: idx % 2 === 0 ? "#4F46E5" : "#E11D48",
                  banner_image: "",
                  tagline: "",
                  product_limit: 4,
                  selected_product_ids: [],
                }))
            ).map((sc, idx) => {
              const cat = categories.find((c) => c.id === sc.category_id);
              const catProducts =
                sc.selected_product_ids.length > 0
                  ? sc.selected_product_ids
                      .map((id) => products.find((p) => p.id === id))
                      .filter((p): p is CatalogMetaProduct => Boolean(p))
                      .slice(0, 3)
                  : products.filter((p) => p.category_id === sc.category_id).slice(0, 3);
              const fallbackProds = catProducts.length > 0 ? catProducts : products.slice(0, 3);

              return (
                <div
                  key={`${sc.category_id}-${idx}`}
                  className="overflow-hidden rounded-xl border border-slate-200/80 bg-white text-slate-900 shadow-2xs"
                >
                  <div
                    className="flex items-center justify-between px-3.5 py-2.5 text-white"
                    style={{
                      background: `linear-gradient(135deg, ${sc.accent_color || "#4F46E5"}, #0f172a)`,
                    }}
                  >
                    <div>
                      <div className="text-[9px] font-black uppercase tracking-widest text-white/75">
                        {sc.design_style.replace("_", " ")} · #{idx + 1}
                      </div>
                      <div className="text-xs font-black">{cat?.name || `Category #${sc.category_id}`}</div>
                      {sc.tagline && <div className="text-[10px] text-white/80">{sc.tagline}</div>}
                    </div>
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                      {sc.product_limit} {tr("products")}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 p-2.5">
                    {fallbackProds.map((p) => (
                      <div key={p.id} className="rounded-lg border border-slate-100 bg-slate-50/70 p-1.5">
                        <div className="h-12 w-full overflow-hidden rounded-md bg-white">
                          {p.image ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={p.image} alt={p.name} className="h-full w-full object-contain p-0.5" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[9px] text-slate-400">
                              IMG
                            </div>
                          )}
                        </div>
                        <div className="mt-1 truncate text-[10px] font-bold text-slate-800">{p.name}</div>
                        <div className="text-[9.5px] font-black" style={{ color: sc.accent_color || "#4F46E5" }}>
                          {p.price_formatted}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : sectionKey === "categories" ? (
          <div className={`grid gap-2 ${gridColsCls}`}>
            {resolvedCategories.slice(0, 4).map((cat) => (
              <div key={cat.id} className={`flex items-center gap-2 rounded-xl border p-2 ${cardCls}`}>
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {cat.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={cat.image} alt={cat.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-400">
                      <LayoutGrid className="h-4 w-4" />
                    </div>
                  )}
                </div>
                <span className="truncate text-[11px] font-bold">{cat.name}</span>
              </div>
            ))}
          </div>
        ) : sectionKey === "parts_manufacturers" ? (
          <div className="flex flex-wrap items-center gap-2">
            {resolvedBrands.slice(0, 6).map((b) => (
              <div key={b.id} className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold ${cardCls}`}>
                {b.logo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={b.logo} alt={b.name} className="h-4 w-4 object-contain" />
                ) : (
                  <Tag className="h-3 w-3 opacity-60" />
                )}
                <span>{b.name}</span>
              </div>
            ))}
          </div>
        ) : ["featured_products", "best_selling", "new_arrivals", "wholesale_deals"].includes(sectionKey) ? (
          <div className={`grid gap-2.5 ${gridColsCls}`}>
            {resolvedProducts.slice(0, previewCols).map((p) => (
              <div key={p.id} className={`overflow-hidden rounded-xl border p-2 ${cardCls}`}>
                <div className="relative h-16 w-full overflow-hidden rounded-lg bg-slate-100/80">
                  {p.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={p.image} alt={p.name} className="h-full w-full object-contain p-1" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
                      Product
                    </div>
                  )}
                  {sectionKey === "wholesale_deals" && (
                    <span className="absolute start-1 top-1 inline-flex items-center gap-0.5 rounded bg-rose-600 px-1 py-0.5 text-[8px] font-black text-white">
                      <Flame className="h-2 w-2" /> DEAL
                    </span>
                  )}
                </div>
                <div className="mt-1.5 truncate text-[10.5px] font-bold">{p.name}</div>
                <div className="text-[10px] font-black text-emerald-600">{p.price_formatted}</div>
              </div>
            ))}
          </div>
        ) : sectionKey === "testimonials" ? (
          <div className="grid grid-cols-2 gap-2.5">
            {[1, 2].map((i) => (
              <div key={i} className={`rounded-xl border p-2.5 ${cardCls}`}>
                <div className="flex gap-0.5 text-amber-400">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className="h-2.5 w-2.5 fill-current" />
                  ))}
                </div>
                <p className="mt-1 text-[10px] opacity-75">
                  {tr("Verified customer review preview card styled with your active section theme.")}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className={`rounded-xl border p-3 text-[11px] opacity-80 ${cardCls}`}>
            {tr("Dynamic storefront band — inherits your active layout, typography, and motion settings.")}
          </div>
        )}
      </div>
    </div>
  );
}
