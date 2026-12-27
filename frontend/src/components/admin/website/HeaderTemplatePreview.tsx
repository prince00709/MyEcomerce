"use client";

import React from "react";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { tr } from "@/lib/i18n";

export type HeaderPreviewDirection = "ltr" | "rtl";

/**
 * Renders the real interactive StorefrontHeader component scaled cleanly inside
 * Select Header cards so previews always reflect the real polished headers.
 */
export function HeaderTemplateThumbnail({
  headerId,
  direction = "ltr",
}: {
  headerId: string;
  direction?: HeaderPreviewDirection;
  previewImage?: string;
  alt?: string;
}) {
  return (
    <div
      dir={direction}
      className="relative h-[142px] w-full overflow-hidden bg-slate-50 select-none"
    >
      <div
        className="pointer-events-none origin-top-left"
        style={{
          width: "1280px",
          transform: "scale(0.42)",
        }}
      >
        <StorefrontHeader
          previewOverride={{
            header_element: headerId,
            preview_mode: true,
          }}
        />
      </div>
    </div>
  );
}

/**
 * Full-width real StorefrontHeader inspection modal body with LTR/RTL direction toggle.
 */
export function HeaderTemplatePreview({
  headerId,
  direction,
  onDirectionChange,
}: {
  headerId: string;
  direction: HeaderPreviewDirection;
  onDirectionChange: (dir: HeaderPreviewDirection) => void;
  previewImage?: string;
  isArabic?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-2.5">
        <span className="text-xs font-bold text-[var(--admin-ink)]">
          {tr("Live Storefront Header Preview — Inspect topbar, search, logo & category bar")}
        </span>

        <div className="inline-flex rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5">
          <button
            type="button"
            onClick={() => onDirectionChange("ltr")}
            className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
              direction === "ltr"
                ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
            }`}
          >
            {tr("LTR (EN)")}
          </button>
          <button
            type="button"
            onClick={() => onDirectionChange("rtl")}
            className={`rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
              direction === "rtl"
                ? "bg-[var(--admin-card)] text-[var(--admin-accent-strong)] shadow-2xs"
                : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
            }`}
          >
            {tr("RTL (AR)")}
          </button>
        </div>
      </div>

      <div
        dir={direction}
        className="overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-white shadow-sm"
      >
        <div className="pointer-events-none min-w-[1180px] select-none">
          <StorefrontHeader
            previewOverride={{
              header_element: headerId,
              preview_mode: true,
            }}
          />
        </div>
      </div>
    </div>
  );
}
