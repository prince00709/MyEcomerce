"use client";

import React, { useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { tr } from "@/lib/i18n";

export type AuthPreviewDirection = "ltr" | "rtl";

const AUTH_TEMPLATE_FILES: Record<string, string> = {
  boxed: "auth-boxed.png",
  free: "auth-free.png",
  focused: "auth-focused.png",
};

export function resolveAuthScreenshot(
  layout: string,
  direction: AuthPreviewDirection = "ltr"
): string {
  const file = AUTH_TEMPLATE_FILES[layout] || "auth-boxed.png";
  return `/images/auth-templates/${direction}/${file}?v=3`;
}

/**
 * Centered static full-page authentication layout screenshot rendered inside each
 * `/admin/website/auth-layout` card with smooth hover-to-scroll.
 */
export function AuthLayoutThumbnail({
  layout,
  direction = "ltr",
  alt,
}: {
  layout: string;
  direction?: AuthPreviewDirection;
  alt?: string;
}) {
  const primarySrc = resolveAuthScreenshot(layout, direction);
  const fallbackSrc = resolveAuthScreenshot(layout, "ltr");
  const [src, setSrc] = useState(primarySrc);

  React.useEffect(() => {
    setSrc(primarySrc);
  }, [primarySrc]);

  return (
    <div className="relative flex h-full w-full items-start justify-center overflow-hidden bg-slate-100 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt || tr("{layout} authentication layout preview ({direction})", { layout: layout, direction: direction.toUpperCase() })}
        loading="lazy"
        onError={() => {
          if (src !== fallbackSrc) setSrc(fallbackSrc);
        }}
        className="mx-auto block w-full h-auto object-top object-center transition-transform duration-[4500ms] ease-in-out group-hover:-translate-y-[45%]"
      />
    </div>
  );
}

/**
 * Full-page high-resolution authentication layout screenshot viewer rendered inside the View modal.
 * Includes dynamic LTR / RTL switcher and Fit Width / Full Width toggle.
 */
export function AuthLayoutPreview({
  layout,
  direction,
  onDirectionChange,
  isArabic,
}: {
  layout: string;
  direction: AuthPreviewDirection;
  onDirectionChange: (dir: AuthPreviewDirection) => void;
  isArabic: boolean;
}) {
  const [fullWidth, setFullWidth] = useState(false);
  const primarySrc = resolveAuthScreenshot(layout, direction);
  const fallbackSrc = resolveAuthScreenshot(layout, "ltr");
  const [src, setSrc] = useState(primarySrc);

  React.useEffect(() => {
    setSrc(primarySrc);
  }, [primarySrc]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2">
        <span className="text-xs font-bold text-slate-700">
          {tr("Full-Page Auth Preview — Includes live Storefront Header, Auth Layout & Footer")}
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
              {tr("LTR (EN)")}</button>
            <button
              type="button"
              onClick={() => onDirectionChange("rtl")}
              className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                direction === "rtl"
                  ? "bg-white text-[#E31824] shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {tr("RTL (AR)")}</button>
          </div>

          <button
            type="button"
            onClick={() => setFullWidth((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-slate-400 cursor-pointer"
          >
            {fullWidth ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{fullWidth ? tr("Fit Width") : tr("Full Width")}</span>
          </button>
        </div>
      </div>

      <div className="w-full overflow-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={tr("{layout} authentication layout full preview ({direction})", { layout: layout, direction: direction.toUpperCase() })}
          onError={() => {
            if (src !== fallbackSrc) setSrc(fallbackSrc);
          }}
          className={fullWidth ? "mx-auto block max-w-none" : "mx-auto block w-full h-auto"}
        />
      </div>
    </div>
  );
}
