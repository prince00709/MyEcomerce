"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Image as ImageIcon, Info, Search, Trash2, Upload } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { ProductGridSkeleton } from "@/components/skeletons";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface AdminUpload {
  id: number;
  name: string;
  extension: string;
  size: number;
  url: string;
  created_at: string;
}

function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminUploadsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [brokenIds, setBrokenIds] = useState<Record<number, true>>({});

  const { data: files = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-uploads", search],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<AdminUpload[]>>(
          `/admin/uploads?all=1&type=image&search=${encodeURIComponent(search)}`
        )
      ).data.data || [],
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });

  const visibleFiles = useMemo(() => files.filter((f) => Boolean(f.url && f.url.trim())), [files]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await confirmAction({
      title: tr("Upload \"{name}\"?", { name: file.name }),
      text: tr("{size} image will be added to the global media library.", { size: formatBytes(file.size) }),
      confirmButtonText: tr("Upload image"),
      icon: "question",
    });
    if (!ok) {
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiClient.post("/uploads", fd, { headers: { "Content-Type": "multipart/form-data" } });
      await notifySuccess(tr("Image uploaded successfully."));
      qc.invalidateQueries({ queryKey: ["admin-uploads"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = async (f: AdminUpload) => {
    const ok = await confirmAction({
      title: tr("Delete \"{name}\"?", { name: f.name }),
      text: tr("This image will be permanently removed from the media library. This cannot be undone."),
      confirmButtonText: tr("Delete image"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/uploads/${f.id}`);
      await notifySuccess(tr("File removed from media library."));
      qc.invalidateQueries({ queryKey: ["admin-uploads"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      await notifySuccess(tr("Image URL copied to clipboard."));
    } catch {
      await notifyError(tr("Could not copy URL."));
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title={tr("Global Media Library")}
        subtitle={tr("Every uploaded image stays in this library for reuse across the admin.")}
        badge={visibleFiles.length}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative block w-56">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Filter files...")}
                aria-label={tr("Filter media files")}
                className="h-10 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-3 text-xs text-[var(--admin-ink)] outline-none"
              />
            </label>
            <label className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-bold">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? tr("Uploading...") : tr("Upload Image")}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
            </label>
          </div>
        }
      />

      {isError ? (
        <AdminQueryError
          title={tr("Could not load media library")}
          message={getApiErrorMessage(error, tr("Please try again."))}
          onRetry={() => void refetch()}
        />
      ) : isLoading ? (
        <ProductGridSkeleton count={8} />
      ) : visibleFiles.length === 0 ? (
        <div className="admin-card admin-follow rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] px-6 py-14 text-center">
          <ImageIcon className="mx-auto h-7 w-7 text-[var(--admin-muted)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--admin-ink)]">{tr("No uploaded images found")}</h3>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">
            {tr("Every uploaded image appears here. Upload a new image to get started.")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {visibleFiles.map((f) => (
            <div
              key={f.id}
              className="admin-card admin-follow group flex flex-col overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2.5 shadow-[var(--admin-shadow)]"
            >
              <div className="aspect-square overflow-hidden rounded-xl bg-[var(--admin-bg)]">
                {brokenIds[f.id] ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center text-[10px] font-semibold text-[var(--admin-muted)]">
                    <ImageIcon className="h-5 w-5" />
                    {tr("Preview unavailable")}</div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={f.url}
                    alt={f.name}
                    loading="lazy"
                    onError={() => setBrokenIds((prev) => (prev[f.id] ? prev : { ...prev, [f.id]: true }))}
                    className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                )}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[var(--admin-ink)]" title={f.name}>
                    {f.name}
                  </div>
                  <div className="text-[10px] text-[var(--admin-muted)]">
                    {(f.extension || "img").toUpperCase()} • {formatBytes(f.size)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    title={tr("Copy image URL")}
                    aria-label={tr("Copy URL for {name}", { name: f.name })}
                    onClick={() => void handleCopy(f.url)}
                    className="admin-action admin-action-copy"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={tr("Delete image")}
                    aria-label={tr("Delete {name}", { name: f.name })}
                    onClick={() => void handleDelete(f)}
                    className="admin-action admin-action-delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-[var(--admin-shadow)]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
            <Info className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Configuration Guidelines")}</h2>
            <p className="text-xs text-[var(--admin-muted)]">{tr("Keep your storefront media library fast, clean, and reliable.")}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Complete Library")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Every uploaded image stays visible here, including files whose preview cannot load.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Recommended Formats")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Upload compressed WebP, PNG, or JPG images under 1 MB for optimal storefront load times.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Quick URL Reuse")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Use the copy button on any card to grab its public URL for banners, categories, or blog posts.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Safe Deletion")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Confirm before deleting files that may still be linked to active products or homepage banners.")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
