"use client";

import React, { useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

export type PreviewDirection = "ltr" | "rtl";

const TEMPLATE_FILES: Record<string, string> = {
  ecomercenext_default: "ecomercenext-default.png",
  ecomercenext_motion: "ecomercenext-motion.png",
  napa_pro: "napa-pro.png",
  classic: "home-classic.png",
  metro: "home-metro.png",
  minima: "home-minima.png",
  megamart: "home-megamart.png",
  reclassic: "home-reclassic.png",
};

export function resolveTemplateScreenshot(
  template: string,
  direction: PreviewDirection = "ltr",
  fallbackPreviewImage?: string
): string {
  const file = TEMPLATE_FILES[template];
  if (file) {
    return `/images/homepage-templates/${direction}/${file}?v=3`;
  }
  if (fallbackPreviewImage && fallbackPreviewImage.endsWith(".png")) {
    return `${fallbackPreviewImage}?v=2`;
  }
  return `/images/homepage-templates/${direction}/ecomercenext-default.png?v=2`;
}

/**
 * Centered static full-page website screenshot rendered inside each
 * `/admin/website/select-homepage` card with smooth hover-to-scroll.
 */
export function HomepageTemplateThumbnail({
  template,
  direction = "ltr",
  previewImage,
  alt,
}: {
  template: string;
  direction?: PreviewDirection;
  previewImage?: string;
  alt?: string;
}) {
  const primarySrc = resolveTemplateScreenshot(template, direction, previewImage);
  const fallbackSrc = `/images/homepage-templates/${TEMPLATE_FILES[template] || "ecomercenext-default.png"}`;
  const [src, setSrc] = useState(primarySrc);

  React.useEffect(() => {
    setSrc(primarySrc);
  }, [primarySrc]);

  return (
    <div className="relative flex h-full w-full items-start justify-center overflow-hidden bg-slate-100 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt || `${template} homepage template preview (${direction.toUpperCase()})`}
        loading="lazy"
        onError={() => {
          if (src !== fallbackSrc) setSrc(fallbackSrc);
        }}
        className="mx-auto block w-full h-auto object-top object-center transition-transform duration-[5500ms] ease-in-out group-hover:-translate-y-[65%]"
      />
    </div>
  );
}

/**
 * Centered full-page high-resolution static screenshot viewer rendered inside the View modal.
 * Includes dynamic LTR / RTL switcher and Fit Width / Full Width toggle.
 */
export function HomepageTemplatePreview({
  template,
  direction,
  onDirectionChange,
  previewImage,
  isArabic,
}: {
  template: string;
  direction: PreviewDirection;
  onDirectionChange: (dir: PreviewDirection) => void;
  previewImage?: string;
  isArabic: boolean;
}) {
  const [fullWidth, setFullWidth] = useState(false);
  const primarySrc = resolveTemplateScreenshot(template, direction, previewImage);
  const fallbackSrc = `/images/homepage-templates/${TEMPLATE_FILES[template] || "ecomercenext-default.png"}`;
  const [src, setSrc] = useState(primarySrc);

  React.useEffect(() => {
    setSrc(primarySrc);
  }, [primarySrc]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2">
        <span className="text-xs font-bold text-slate-700">
          {isArabic
            ? "صورة معاينة كاملة وثابتة للقالب (جميع أقسام الصفحة الرئيسية)"
            : "Full-Page Template Preview — Scroll to inspect all homepage sections"}
        </span>

        <div className="flex items-center gap-2">
          {/* LTR / RTL Switcher */}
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

          {/* Fit / Full Width Toggle */}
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

      {/* Centered Browser Frame */}
      <div
        className={`mx-auto w-full ${
          fullWidth ? "max-w-full" : "max-w-[920px]"
        } overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xl transition-all duration-200`}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-100 px-3.5 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <div className="ml-2 flex-1 rounded-md bg-white px-3 py-0.5 text-center font-mono text-[10px] text-slate-500 truncate">
            {`${template} • ${direction.toUpperCase()} Preview`}
          </div>
        </div>

        <div className="flex justify-center bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`${template} full-page template preview (${direction.toUpperCase()})`}
            onError={() => {
              if (src !== fallbackSrc) setSrc(fallbackSrc);
            }}
            className="mx-auto block w-full h-auto object-center"
          />
        </div>
      </div>
    </div>
  );
}
