"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Eye,
  Image as ImageIcon,
  Loader2,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { ProductGridSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface UploadFile {
  id: number;
  name?: string;
  file_original_name?: string;
  url: string;
  extension?: string;
  size?: number;
  type?: string;
  created_at?: string;
}

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SellerUploadsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [previewFile, setPreviewFile] = useState<UploadFile | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const { data: files = [], isLoading } = useQuery({
    queryKey: ["seller-uploads"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<UploadFile[]>>("/uploads?all=1&type=image")).data.data || [],
    staleTime: 0,
    refetchOnMount: "always",
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) =>
      `${f.name || ""} ${f.file_original_name || ""} ${f.extension || ""} #${f.id}`.toLowerCase().includes(q)
    );
  }, [files, search]);

  const totalSize = useMemo(() => files.reduce((s, f) => s + (f.size || 0), 0), [files]);

  const uploadBatch = async (fileList: FileList | File[]) => {
    const list = Array.from(fileList);
    if (list.length === 0) return;
    setUploading(true);
    let uploaded = 0;
    try {
      for (const file of list) {
        const fd = new FormData();
        fd.append("file", file);
        await apiClient.post("/uploads", fd, { headers: { "Content-Type": "multipart/form-data" } });
        uploaded++;
      }
      qc.invalidateQueries({ queryKey: ["seller-uploads"] });
      await notifySuccess(tr("Uploaded {count} file(s) to your media library.", { count: uploaded }));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (f: UploadFile) => {
    const ok = await confirmAction({
      title: tr("Delete this media file?"),
      text: f.file_original_name || f.name || `#${f.id}`,
      confirmButtonText: tr("Delete File"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/uploads/${f.id}`);
      if (previewFile?.id === f.id) setPreviewFile(null);
      setSelectedIds((prev) => prev.filter((id) => id !== f.id));
      qc.invalidateQueries({ queryKey: ["seller-uploads"] });
      await notifySuccess(tr("File deleted."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const ok = await confirmAction({
      title: tr("Delete {count} selected file(s)?", { count: selectedIds.length }),
      text: tr("Deleted images can no longer load on product pages referencing them."),
      confirmButtonText: tr("Delete Selected"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      for (const id of selectedIds) {
        await apiClient.delete(`/uploads/${id}`);
      }
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ["seller-uploads"] });
      await notifySuccess(tr("Selected media files deleted."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const copyUrl = async (f: UploadFile) => {
    try {
      await navigator.clipboard.writeText(f.url);
      setCopiedId(f.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === f.id ? null : prev)), 1800);
      await notifySuccess(tr("Direct image URL copied"));
    } catch {
      await notifyError(tr("Could not copy URL"));
    }
  };

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Media Library")}
        subtitle={tr("Upload product photos, shop banners, and KYC documents with instant drag-and-drop.")}
        badge={`${files.length} ${tr("files")}`}
        actions={
          <label className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-xs">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>{uploading ? tr("Uploading...") : tr("Upload Files")}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void uploadBatch(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Files"), value: files.length },
          { label: tr("Library Size"), value: formatBytes(totalSize) },
          { label: tr("Selected"), value: selectedIds.length, tone: selectedIds.length > 0 ? "warning" : "default" },
        ]}
      />

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) void uploadBatch(e.dataTransfer.files);
        }}
        className={`admin-card flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragging
            ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/50"
            : "border-[var(--admin-line)] bg-[var(--admin-card)]"
        }`}
      >
        <Upload className="h-7 w-7 text-[var(--admin-accent-strong)]" />
        <p className="mt-2 text-xs font-bold text-[var(--admin-ink)]">
          {tr("Drag & drop one or multiple images here, or use the Upload Files button")}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
          {tr("Supports PNG, JPG, WEBP — automatically available across Product Editor and Shop Settings.")}
        </p>
      </div>

      {/* Search & Bulk Actions */}
      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search file name or ID...")}
            className="h-9 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-9 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
          />
        </div>

        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelectedIds((prev) =>
                  prev.length === filtered.length ? [] : filtered.map((f) => f.id)
                )
              }
              className="cursor-pointer rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 py-1.5 text-xs font-bold text-[var(--admin-ink)]"
            >
              {selectedIds.length === filtered.length ? tr("Deselect All") : tr("Select All")}
            </button>
          )}
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => void handleBulkDelete()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Trash2 className="h-3.5 w-3.5" /> {tr("Delete")} ({selectedIds.length})
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <ProductGridSkeleton count={8} />
      ) : filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] py-14 text-center">
          <ImageIcon className="mx-auto h-10 w-10 text-[var(--admin-muted)] opacity-45" />
          <p className="mt-2.5 text-sm font-bold text-[var(--admin-ink)]">{tr("No media files found")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {filtered.map((f) => {
            const checked = selectedIds.includes(f.id);
            return (
              <div
                key={f.id}
                className={`admin-card group relative overflow-hidden rounded-2xl border p-2.5 transition ${
                  checked
                    ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/30"
                    : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                }`}
              >
                <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--admin-bg)]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked ? [...prev, f.id] : prev.filter((id) => id !== f.id)
                      )
                    }
                    className="absolute start-2 top-2 z-10 h-4 w-4 rounded accent-[var(--admin-accent)]"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={f.url}
                    alt={f.name || tr("Upload")}
                    onClick={() => setPreviewFile(f)}
                    className="h-full w-full cursor-pointer object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </div>
                <div className="mt-2 space-y-1.5">
                  <p className="truncate text-[11px] font-bold text-[var(--admin-ink)]">
                    {f.file_original_name || f.name || `#${f.id}`}
                  </p>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] text-[var(--admin-muted)] tabular-nums">
                      {formatBytes(f.size)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewFile(f)}
                        title={tr("Preview")}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyUrl(f)}
                        title={tr("Copy URL")}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                      >
                        {copiedId === f.id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(f)}
                        title={tr("Delete")}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AdminWorkspaceModal
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        title={previewFile?.file_original_name || previewFile?.name || tr("File Preview")}
        subtitle={previewFile ? `ID #${previewFile.id} · ${formatBytes(previewFile.size)}` : ""}
        maxWidth="max-w-2xl"
        footer={
          previewFile ? (
            <div className="flex w-full items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void copyUrl(previewFile)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
              >
                <Copy className="h-3.5 w-3.5" /> {tr("Copy Direct URL")}
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(previewFile)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white"
              >
                <Trash2 className="h-3.5 w-3.5" /> {tr("Delete File")}
              </button>
            </div>
          ) : null
        }
      >
        {previewFile && (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewFile.url} alt={previewFile.name || ""} className="mx-auto max-h-[55vh] rounded-xl object-contain" />
            </div>
            <input
              readOnly
              value={previewFile.url}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 font-mono text-[11px] text-[var(--admin-muted)]"
            />
          </div>
        )}
      </AdminWorkspaceModal>
    </div>
  );
}
