"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Eye, Sliders, X } from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { WebsiteSaveBar } from "@/components/admin/website/WebsiteSetupPrimitives";
import {
  HeaderTemplatePreview,
  HeaderTemplateThumbnail,
  type HeaderPreviewDirection,
} from "@/components/admin/website/HeaderTemplatePreview";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr, localizePair } from "@/lib/i18n";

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
  const [savedHeader, setSavedHeader] = useState<string>("classic");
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
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (data?.header_element) {
      const normalized = data.header_element === "1" ? "classic" : data.header_element;
      setSelected(normalized);
      setSavedHeader(normalized);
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
  const savedOption = options.find((o) => o.id === savedHeader);
  const isDirty = selected !== savedHeader;

  const handleSave = async (overrideId?: string) => {
    const targetId = overrideId || selected;
    const targetOpt = options.find((o) => o.id === targetId);
    const ok = await confirmAction({
      title: tr("Apply \"{name}\" as storefront header?", {
        name: targetOpt?.name || targetId,
      }),
      text: tr("The active storefront navigation header will switch to this layout immediately."),
      confirmButtonText: tr("Apply header"),
      icon: "question",
    });
    if (!ok) return;

    setSaving(true);
    try {
      await apiClient.put("/admin/website/select-header", { header_element: targetId });
      setSelected(targetId);
      setSavedHeader(targetId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-website-select-header"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-website-header"] }),
        queryClient.invalidateQueries({ queryKey: ["bootstrap"] }),
      ]);
      await notifySuccess(
        tr("Header layout applied"),
        tr("{name} is now live on the storefront.", { name: targetOpt?.name || targetId })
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
        title={tr("Select Header")}
        subtitle={tr(
          "Pick a storefront header layout with real interactive component previews in LTR and RTL."
        )}
        badge={savedOption?.name || savedHeader}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5">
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
                {tr("RTL (AR)")}
              </button>
            </div>

            <Link
              href="/admin/website/header"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)]"
            >
              <Sliders className="h-3.5 w-3.5" />
              {tr("Header Settings")}
            </Link>
            <Link
              href={`/?preview_header=${selected}`}
              target="_blank"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition active:scale-[0.97]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Live Preview")}
            </Link>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Active Header"), value: savedOption?.name.split("—")[0].trim() || savedHeader, tone: "success" },
          { label: tr("Available Layouts"), value: options.length || 7 },
          { label: tr("Direction Preview"), value: previewDir.toUpperCase() },
        ]}
      />

      {isLoading ? (
        <div className="grid gap-5 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-72 animate-pulse rounded-2xl bg-[var(--admin-line)]/50" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {options.map((opt) => {
            const isSelected = selected === opt.id;
            const isLive = savedHeader === opt.id;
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
                className={`admin-card group relative flex flex-col overflow-hidden rounded-2xl border-2 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? "border-[var(--admin-accent-strong)] shadow-lg"
                    : "border-[var(--admin-line)] hover:border-[var(--admin-ink)]/30 hover:shadow-md"
                }`}
              >
                <div className="relative w-full overflow-hidden border-b border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                  <div className="w-full overflow-hidden rounded-xl border border-[var(--admin-line)] bg-white shadow-xs">
                    <HeaderTemplateThumbnail
                      headerId={opt.id}
                      direction={previewDir}
                      alt={title}
                    />
                  </div>

                  <div className="pointer-events-none absolute inset-x-4 top-4 flex items-center justify-between gap-2">
                    {isLive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                        <Check className="h-3 w-3" />
                        {tr("Active")}
                      </span>
                    ) : isSelected ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-accent-strong)] px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                        <Check className="h-3 w-3" />
                        {tr("Selected")}
                      </span>
                    ) : (
                      <span />
                    )}

                    {opt.badge && (
                      <span className="rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                        {opt.badge}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-sm font-black text-[var(--admin-ink)]">{title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">{desc}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewOption(opt);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {tr("View")}
                      </button>

                      <Link
                        href={`/?preview_header=${opt.id}`}
                        target="_blank"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {tr("Open Live")}
                      </Link>
                    </div>

                    <button
                      type="button"
                      disabled={saving || isLive}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSave(opt.id);
                      }}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg px-3.5 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer disabled:cursor-default ${
                        isLive
                          ? "bg-emerald-500/12 text-emerald-700"
                          : "admin-accent-btn"
                      }`}
                    >
                      {isLive ? tr("Applied") : tr("Apply")}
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
            title: tr("Discard selected header style?"),
            text: tr("Selection will revert to the currently live header layout."),
            confirmButtonText: tr("Yes, Discard"),
            danger: true,
          });
          if (!ok) return;
          setSelected(savedHeader);
        }}
        label={tr("Save Header Layout")}
        hint={
          activeOption
            ? tr("Selected header: {name}", { name: activeOption.name })
            : tr("Selected header: {selected}", { selected })
        }
      />

      {previewOption && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOption(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] px-5 py-4">
              <div>
                <h3 className="text-base font-black text-[var(--admin-ink)]">
                  {localizePair(
                    previewOption.name,
                    previewOption.name_ar,
                    (previewOption as unknown as Record<string, unknown>)?.["name_bd"]
                  )}
                </h3>
                <p className="text-xs text-[var(--admin-muted)]">
                  {localizePair(
                    previewOption.description,
                    previewOption.description_ar,
                    (previewOption as unknown as Record<string, unknown>)?.["description_bd"]
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/?preview_header=${previewOption.id}`}
                  target="_blank"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {tr("Open Live Preview")}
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
                  <Check className="h-3.5 w-3.5" />
                  {tr("Apply Header")}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOption(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--admin-line)] text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto bg-[var(--admin-bg)] p-5">
              <HeaderTemplatePreview
                headerId={previewOption.id}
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
