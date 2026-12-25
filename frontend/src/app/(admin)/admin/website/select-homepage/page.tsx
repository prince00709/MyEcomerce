"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Eye, LayoutTemplate, Sparkles, X } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { WebsiteSaveBar } from "@/components/admin/website/WebsiteSetupPrimitives";
import {
  HomepageTemplatePreview,
  HomepageTemplateThumbnail,
  type PreviewDirection,
} from "@/components/admin/website/HomepageTemplatePreview";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

interface HomepageOption {
  id: string;
  name: string;
  name_ar: string;
  badge?: string;
  preview_image?: string;
  description: string;
  description_ar: string;
}

const FALLBACK_PREVIEW: Record<string, string> = {
  ecomercenext_default: "/images/homepage-templates/ecomercenext-default.svg",
  classic: "/images/homepage-templates/home-classic.svg",
  metro: "/images/homepage-templates/home-metro.svg",
  minima: "/images/homepage-templates/home-minima.svg",
  megamart: "/images/homepage-templates/home-megamart.svg",
  reclassic: "/images/homepage-templates/home-reclassic.svg",
};

export default function SelectHomepagePage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string>("ecomercenext_default");
  const [previewDir, setPreviewDir] = useState<PreviewDirection>("ltr");
  const [saving, setSaving] = useState(false);
  const [previewOption, setPreviewOption] = useState<HomepageOption | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-select-homepage"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            homepage_select: string;
            options: HomepageOption[];
          }>
        >("/admin/website/select-homepage")
      ).data.data,
  });

  useEffect(() => {
    if (data?.homepage_select) {
      setSelected(data.homepage_select);
    }
  }, [data]);

  const options = data?.options || [];
  const activeOption = options.find((o) => o.id === selected);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put("/admin/website/select-homepage", { homepage_select: selected });
      await queryClient.invalidateQueries({ queryKey: ["admin-website-select-homepage"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(isArabic ? "تم تحديث قالب الصفحة الرئيسية بنجاح" : "Homepage template updated successfully.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <AdminPageHeader
        title={isArabic ? "اختيار قالب الصفحة الرئيسية" : "Select Homepage"}
        subtitle={
          isArabic
            ? "اختر قالب الصفحة الرئيسية لمتجرك. مرر المؤشر على أي قالب لاستعراض الصفحة بالكامل أو اضغط عرض."
            : "Choose a storefront homepage template. Hover over any preview to scroll through the full page, or open Live Preview."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Global LTR / RTL Preview Switcher */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setPreviewDir("ltr")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  previewDir === "ltr"
                    ? "bg-[#E31824] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                LTR (English)
              </button>
              <button
                type="button"
                onClick={() => setPreviewDir("rtl")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  previewDir === "rtl"
                    ? "bg-[#E31824] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                RTL (العربية)
              </button>
            </div>

            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {isArabic ? "عرض المتجر الحالي" : "Open Live Storefront"}
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-[430px] animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {options.map((opt) => {
            const isSelected = selected === opt.id;

            return (
              <div
                key={opt.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelected(opt.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected(opt.id);
                  }
                }}
                className={`group flex flex-col rounded-2xl border-2 bg-white p-3 transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#E31824] ring-4 ring-red-500/15 shadow-lg"
                    : "border-slate-200 hover:border-slate-300 hover:shadow-md"
                }`}
              >
                {/* Full-page rich screenshot preview viewport */}
                <div className="relative h-[340px] w-full overflow-hidden rounded-xl border border-slate-200/90 bg-slate-100">
                  <HomepageTemplateThumbnail
                    template={opt.id}
                    direction={previewDir}
                    previewImage={opt.preview_image}
                    alt={isArabic ? opt.name_ar : opt.name}
                  />

                  {/* Top badges */}
                  <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between">
                    {opt.badge ? (
                      <span className="rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-xs">
                        {opt.badge}
                      </span>
                    ) : (
                      <span />
                    )}
                    {isSelected && (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E31824] text-white shadow">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  {/* Subtle bottom hint */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent px-3 pb-2.5 pt-8 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                    <p className="text-[11px] font-semibold text-white">
                      {isArabic ? "معاينة كاملة للصفحة عند التمرير" : "Scrolling full-page layout preview..."}
                    </p>
                  </div>
                </div>

                {/* Card footer */}
                <div className="mt-3.5 flex flex-1 flex-col justify-between gap-3 px-1">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {isArabic ? opt.name_ar : opt.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {isArabic ? opt.description_ar : opt.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={`/?preview_homepage=${opt.id}`}
                      target="_blank"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {isArabic ? "معاينة حية" : "Live"}
                    </Link>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewOption(opt);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E31824] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#B9121C] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {isArabic ? "عرض كامل" : "View"}
                    </button>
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
        label={isArabic ? "حفظ وتفعيل القالب" : "Save Homepage Template"}
        hint={
          activeOption
            ? isArabic
              ? `القالب المحدد حالياً: ${activeOption.name_ar}`
              : `Selected template: ${activeOption.name}`
            : undefined
        }
      />

      {/* Full-Page Scrollable Lightbox Modal */}
      {previewOption && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOption(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {isArabic ? previewOption.name_ar : previewOption.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isArabic ? previewOption.description_ar : previewOption.description}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/?preview_homepage=${previewOption.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {isArabic ? "معاينة حية بالبيانات" : "Open Live Preview"}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(previewOption.id);
                    setPreviewOption(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#E31824] px-4 py-2 text-xs font-bold text-white hover:bg-[#B9121C] cursor-pointer"
                >
                  <LayoutTemplate className="h-3.5 w-3.5" />
                  {isArabic ? "اختيار هذا القالب" : "Select Template"}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOption(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
              <HomepageTemplatePreview
                template={previewOption.id}
                direction={previewDir}
                onDirectionChange={setPreviewDir}
                previewImage={previewOption.preview_image}
                isArabic={isArabic}
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Sparkles className="h-3.5 w-3.5 text-[#E31824]" />
                {isArabic
                  ? "يعرض هذا القالب منتجات وأقسام وماركات إيكوميرس نكست الحقيقية ديناميكياً."
                  : "Renders your live ecomerceNext products, categories, vehicle finder, and B2B modules dynamically."}
              </span>
              <span className="font-mono text-[11px] text-slate-400">template: {previewOption.id}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
