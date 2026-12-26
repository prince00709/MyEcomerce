"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Eye, Sliders, Sparkles, X } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { WebsiteSaveBar } from "@/components/admin/website/WebsiteSetupPrimitives";
import {
  HeaderTemplatePreview,
  HeaderTemplateThumbnail,
  type HeaderPreviewDirection,
} from "@/components/admin/website/HeaderTemplatePreview";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { localizePair } from "@/lib/i18n";

interface HeaderOption {
  id: string;
  name: string;
  name_ar: string;
  badge?: string;
  preview_image?: string;
  description: string;
  description_ar: string;
}

export default function SelectHeaderPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string>("classic");
  const [previewDir, setPreviewDir] = useState<HeaderPreviewDirection>("ltr");
  const [saving, setSaving] = useState(false);
  const [previewOption, setPreviewOption] = useState<HeaderOption | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-select-header"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            header_element: string;
            options: HeaderOption[];
          }>
        >("/admin/website/select-header")
      ).data.data,
  });

  useEffect(() => {
    if (data?.header_element) {
      setSelected(data.header_element);
    }
  }, [data]);

  const options = data?.options || [];
  const activeOption = options.find((o) => o.id === selected);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put("/admin/website/select-header", { header_element: selected });
      await queryClient.invalidateQueries({ queryKey: ["admin-website-select-header"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-website-header"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(tr("Header layout updated successfully."));
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <AdminPageHeader
        title={tr("Select Header")}
        subtitle={
          tr("Choose a storefront header layout. Preview each design in LTR (English) or RTL (Arabic), or open a live preview.")
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* LTR / RTL Direction Toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => setPreviewDir("ltr")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  previewDir === "ltr"
                    ? "bg-[#E31824] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tr("LTR (EN)")}</button>
              <button
                type="button"
                onClick={() => setPreviewDir("rtl")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  previewDir === "rtl"
                    ? "bg-[#E31824] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tr("RTL (AR)")}</button>
            </div>

            <Link
              href="/admin/website/header"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Sliders className="h-3.5 w-3.5" />
              {tr("Header Settings")}
            </Link>
            <Link
              href={`/?preview_header=${selected}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Live Preview")}
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div className="grid gap-6 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-72 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {options.map((opt) => {
            const isSelected = selected === opt.id;
            const title = localizePair(opt.name, opt.name_ar, (opt as unknown as Record<string, unknown> | null | undefined)?.["name_bd"]);
            const desc = localizePair(opt.description, opt.description_ar, (opt as unknown as Record<string, unknown> | null | undefined)?.["description_bd"]);

            return (
              <div
                key={opt.id}
                onClick={() => setSelected(opt.id)}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#E31824] shadow-lg shadow-red-600/10"
                    : "border-slate-200 hover:border-slate-300 hover:shadow-md"
                }`}
              >
                {/* Header-Only Screenshot Preview */}
                <div className="relative flex min-h-[168px] w-full items-center justify-center overflow-hidden border-b border-slate-100 bg-slate-100/80 p-3">
                  <div className="w-full overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm">
                    <HeaderTemplateThumbnail
                      headerId={opt.id}
                      direction={previewDir}
                      previewImage={opt.preview_image}
                      alt={title}
                    />
                  </div>

                  {isSelected && (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#E31824] px-3 py-1 text-[11px] font-extrabold text-white shadow-sm">
                      <Check className="h-3.5 w-3.5" />
                      {tr("Selected")}
                    </span>
                  )}

                  {opt.badge && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-extrabold text-slate-800 shadow-xs backdrop-blur-xs">
                      <Sparkles className="h-3 w-3 text-[#E31824]" />
                      {opt.badge}
                    </span>
                  )}
                </div>

                {/* Card Footer */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewOption(opt);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {tr("View")}
                    </button>

                    <Link
                      href={`/?preview_header=${opt.id}`}
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {tr("Open Live")}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <WebsiteSaveBar
        saving={saving}
        onSave={handleSave}
        label={tr("Save Header Layout")}
        hint={
          activeOption
            ? tr("Selected header: {name}", { name: activeOption.name })
            : tr("Selected header: {selected}", { selected: selected })
        }
      />

      {/* Full Preview Modal */}
      {previewOption && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOption(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {localizePair(previewOption.name, previewOption.name_ar, (previewOption as unknown as Record<string, unknown> | null | undefined)?.["name_bd"])}
                </h3>
                <p className="text-xs text-slate-500">
                  {localizePair(previewOption.description, previewOption.description_ar, (previewOption as unknown as Record<string, unknown> | null | undefined)?.["description_bd"])}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/?preview_header=${previewOption.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#E31824] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#B9121C]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {tr("Open Live Preview")}
                </Link>
                <button
                  type="button"
                  onClick={() => setPreviewOption(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-5">
              <HeaderTemplatePreview
                headerId={previewOption.id}
                direction={previewDir}
                onDirectionChange={setPreviewDir}
                previewImage={previewOption.preview_image}
                isArabic={isArabic}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
