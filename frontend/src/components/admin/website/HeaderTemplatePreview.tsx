"use client";

import React, { useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

export type HeaderPreviewDirection = "ltr" | "rtl";

const HEADER_FILES: Record<string, string> = {
  classic: "header-classic.png",
  compact: "header-compact.png",
  mega_bar: "header-mega-bar.png",
  split_search: "header-split-search.png",
  centered_brand: "header-centered-brand.png",
  glass_floating: "header-glass-floating.png",
  napa_pro: "header-napa-pro.png",
};

export function resolveHeaderScreenshot(
  headerId: string,
  direction: HeaderPreviewDirection = "ltr",
  fallbackPreviewImage?: string
): string {
  const file = HEADER_FILES[headerId];
  if (file) {
    return `/images/header-templates/${direction}/${file}?v=3`;
  }
  if (fallbackPreviewImage && fallbackPreviewImage.endsWith(".png")) {
    return `${fallbackPreviewImage}?v=2`;
  }
  return `/images/header-templates/${direction}/header-classic.png?v=2`;
}

export function HeaderTemplateThumbnail({
  headerId,
  direction = "ltr",
  previewImage,
  alt,
}: {
  headerId: string;
  direction?: HeaderPreviewDirection;
  previewImage?: string;
  alt?: string;
}) {
  const primarySrc = resolveHeaderScreenshot(headerId, direction, previewImage);
  const [src, setSrc] = useState(primarySrc);

  React.useEffect(() => {
    setSrc(primarySrc);
  }, [primarySrc]);

  return (
    <div className="relative flex h-full w-full items-start justify-center overflow-hidden bg-slate-100 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt || `${headerId} header layout preview (${direction.toUpperCase()})`}
        loading="lazy"
        className="mx-auto block w-full h-auto object-top object-center transition-transform duration-500 ease-out group-hover:scale-[1.02]"
      />
    </div>
  );
}

export function HeaderTemplatePreview({
  headerId,
  direction,
  onDirectionChange,
  previewImage,
  isArabic,
}: {
  headerId: string;
  direction: HeaderPreviewDirection;
  onDirectionChange: (dir: HeaderPreviewDirection) => void;
  previewImage?: string;
  isArabic: boolean;
}) {
  const [fullWidth, setFullWidth] = useState(false);
  const primarySrc = resolveHeaderScreenshot(headerId, direction, previewImage);
  const [src, setSrc] = useState(primarySrc);

  React.useEffect(() => {
    setSrc(primarySrc);
  }, [primarySrc]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2">
        <span className="text-xs font-bold text-slate-700">
          {isArabic
            ? "صورة معاينة حقيقية لتخطيط الهيدر في المتجر"
            : "Real Storefront Header Preview — Inspect topbar, search, logo & navigation"}
        </span>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => onDirectionChange("ltr")}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                direction === "ltr"
                  ? "bg-white text-[#E31824] shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              LTR (EN)
            </button>
            <button
              type="button"
              onClick={() => onDirectionChange("rtl")}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                direction === "rtl"
                  ? "bg-white text-[#E31824] shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              RTL (AR)
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFullWidth((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {fullWidth ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {fullWidth
              ? isArabic
                ? "ملاءمة العرض"
                : "Fit Width"
              : isArabic
              ? "تكبير كامل"
              : "Full Width"}
          </button>
        </div>
      </div>

      <div
        className={`mx-auto w-full ${
          fullWidth ? "max-w-full" : "max-w-[960px]"
        } overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xl transition-all duration-200`}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-100 px-3.5 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <div className="ml-2 flex-1 rounded-md bg-white px-3 py-0.5 text-center font-mono text-[10px] text-slate-500 truncate">
            {`${headerId} • ${direction.toUpperCase()} Header Preview`}
          </div>
        </div>

        <div className="flex justify-center bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`${headerId} header layout preview (${direction.toUpperCase()})`}
            className="mx-auto block w-full h-auto object-center"
          />
        </div>
      </div>
    </div>
  );
}
