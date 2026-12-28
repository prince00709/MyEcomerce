"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ExternalLink,
  Eye,
  LayoutGrid,
  LayoutTemplate,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { WebsiteSaveBar } from "@/components/admin/website/WebsiteSetupPrimitives";
import {
  HomepageTemplatePreview,
  HomepageTemplateThumbnail,
  type PreviewDirection,
} from "@/components/admin/website/HomepageTemplatePreview";
import { getHomepageLayoutSpec } from "@/config/homepage-layouts";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr, localizePair } from "@/lib/i18n";

interface HomepageOption {
  id: string;
  name: string;
  name_ar: string;
  badge?: string;
  preview_image?: string;
  description: string;
  description_ar: string;
}

export default function SelectHomepagePage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string>("metro");
  const [savedTemplate, setSavedTemplate] = useState<string>("metro");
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
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (data?.homepage_select) {
      setSelected(data.homepage_select);
      setSavedTemplate(data.homepage_select);
    }
  }, [data]);

  useEffect(() => {
    if (!previewOption) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewOption(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewOption]);

  const options = data?.options || [];
  const activeOption = options.find((o) => o.id === selected);
  const savedSpec = getHomepageLayoutSpec(savedTemplate);
  const isDirty = selected !== savedTemplate;

  const handleSave = async (overrideId?: string) => {
    const targetId = overrideId || selected;
    const targetOption = options.find((o) => o.id === targetId);
    const ok = await confirmAction({
      title: tr("Apply \"{name}\" as storefront homepage?", {
        name: targetOption?.name || targetId,
      }),
      text: tr("Your live storefront homepage and connected Homepage Settings / Sections will immediately update to this layout."),
      confirmButtonText: tr("Apply layout"),
      icon: "question",
    });
    if (!ok) return;

    setSaving(true);
    try {
      await apiClient.put("/admin/website/select-homepage", { homepage_select: targetId });
      setSelected(targetId);
      setSavedTemplate(targetId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-website-select-homepage"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-website-homepage-settings"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-ecomercenext-homepage"] }),
        queryClient.invalidateQueries({ queryKey: ["bootstrap"] }),
        queryClient.invalidateQueries({ queryKey: ["homepage"] }),
      ]);
      await notifySuccess(
        tr("Homepage layout applied"),
        tr("{name} is now live on the storefront.", { name: targetOption?.name || targetId })
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={tr("Select Homepage")}
        subtitle={tr(
          "Choose a storefront homepage layout. Every card renders a live storefront preview and connects directly to Homepage Settings and Homepage Sections."
        )}
        badge={savedSpec.name}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDir("ltr")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  previewDir === "ltr"
                    ? "admin-accent-btn shadow-2xs"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {tr("LTR (EN)")}
              </button>
              <button
                type="button"
                onClick={() => setPreviewDir("rtl")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  previewDir === "rtl"
                    ? "admin-accent-btn shadow-2xs"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                RTL (العربية)
              </button>
            </div>

            <Link
              href="/admin/website/select-homepage?tab=settings"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {tr("Layout Settings")}
            </Link>
            <Link
              href="/admin/website/select-homepage?tab=sections"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)]"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {tr("Sections")}
            </Link>
            <Link
              href="/"
              target="_blank"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition active:scale-[0.97]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Open Storefront")}
            </Link>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Active Homepage"), value: savedSpec.name.split("—")[0].trim(), tone: "success" },
          { label: tr("Available Templates"), value: options.length || 8 },
          { label: tr("Connected Sections"), value: `${savedSpec.supportedSections.length} sections` },
          { label: tr("Preview Mode"), value: previewDir.toUpperCase() },
        ]}
      />

      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-[430px] animate-pulse rounded-2xl bg-[var(--admin-line)]/50" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {options.map((opt) => {
            const isSelected = selected === opt.id;
            const isLive = savedTemplate === opt.id;
            const spec = getHomepageLayoutSpec(opt.id);
            const title = localizePair(
              opt.name,
              opt.name_ar,
              (opt as unknown as Record<string, unknown>)?.["name_bd"]
            );
            const desc = localizePair(
              opt.description,
              opt.description_ar,
              (opt as unknown as Record<string, unknown>)?.["description_bd"]
            );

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
                className={`admin-card group flex flex-col overflow-hidden rounded-2xl border-2 bg-[var(--admin-card)] p-3 shadow-[var(--admin-shadow)] transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? "border-[var(--admin-accent-strong)] shadow-lg"
                    : "border-[var(--admin-line)] hover:border-[var(--admin-ink)]/30 hover:shadow-md"
                }`}
              >
                {/* Live Scaled Viewport */}
                <div className="relative h-[300px] w-full overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                  <HomepageTemplateThumbnail
                    template={opt.id}
                    direction={previewDir}
                    alt={title}
                  />

                  <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                      {opt.badge || spec.badge}
                    </span>
                    {isLive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                        <Check className="h-3 w-3" />
                        {tr("Live")}
                      </span>
                    ) : isSelected ? (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--admin-accent-strong)] text-white shadow">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Details */}
                <div className="mt-3.5 flex flex-1 flex-col justify-between gap-3 px-1">
                  <div>
                    <h3 className="text-sm font-black text-[var(--admin-ink)]">{title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--admin-muted)]">{desc}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {spec.highlights.slice(0, 2).map((h) => (
                        <span
                          key={h}
                          className="rounded-md bg-[var(--admin-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--admin-muted)]"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 border-t border-[var(--admin-line)] pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewOption(opt);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {tr("View")}
                      </button>
                      <Link
                        href={`/?preview_homepage=${opt.id}`}
                        target="_blank"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {tr("Live")}
                      </Link>
                    </div>

                    <button
                      type="button"
                      disabled={saving || isLive}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSave(opt.id);
                      }}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer disabled:cursor-default ${
                        isLive
                          ? "bg-emerald-500/12 text-emerald-700"
                          : "admin-accent-btn"
                      }`}
                    >
                      {isLive ? tr("Active") : tr("Apply")}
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
        dirty={isDirty}
        onSave={() => void handleSave()}
        onReset={async () => {
          const ok = await confirmAction({
            title: tr("Discard selected homepage layout?"),
            text: tr("Selection will revert to the currently live layout."),
            confirmButtonText: tr("Yes, Discard"),
            danger: true,
          });
          if (!ok) return;
          setSelected(savedTemplate);
        }}
        label={tr("Apply Selected Layout")}
        hint={
          activeOption
            ? tr("Selected layout: {name}", { name: activeOption.name })
            : undefined
        }
      />

      {previewOption && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOption(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] px-6 py-4">
              <div>
                <h3 className="text-base font-black text-[var(--admin-ink)]">
                  {localizePair(
                    previewOption.name,
                    previewOption.name_ar,
                    (previewOption as unknown as Record<string, unknown>)?.["name_bd"]
                  )}
                </h3>
                <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
                  {localizePair(
                    previewOption.description,
                    previewOption.description_ar,
                    (previewOption as unknown as Record<string, unknown>)?.["description_bd"]
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/?preview_homepage=${previewOption.id}`}
                  target="_blank"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-ink)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {tr("Open Full Tab")}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    const id = previewOption.id;
                    setPreviewOption(null);
                    void handleSave(id);
                  }}
                  className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold cursor-pointer active:scale-[0.97]"
                >
                  <LayoutTemplate className="h-3.5 w-3.5" />
                  {tr("Apply Layout")}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOption(null)}
                  className="rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-[var(--admin-bg)] p-4 sm:p-5">
              <HomepageTemplatePreview
                template={previewOption.id}
                direction={previewDir}
                onDirectionChange={setPreviewDir}
                isArabic={isArabic}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
