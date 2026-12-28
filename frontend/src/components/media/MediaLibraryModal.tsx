"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Image as ImageIcon, Loader2, Search, Upload, X } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export interface MediaLibraryFile {
  id: number;
  url: string;
  name: string;
  extension?: string;
  type?: string;
  size?: number;
}

interface MediaLibraryModalProps {
  open: boolean;
  multiple?: boolean;
  acceptType?: "image" | "video" | "document";
  selected?: MediaLibraryFile[];
  title?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (files: MediaLibraryFile[]) => void;
}

function normalizeFile(row: Record<string, unknown>): MediaLibraryFile | null {
  const id = Number(row.id);
  const url = String(row.url || "");
  if (!id || !url) return null;
  return {
    id,
    url,
    name: String(row.name || row.file_original_name || `File ${id}`),
    extension: row.extension ? String(row.extension) : undefined,
    type: row.type ? String(row.type) : undefined,
    size: Number(row.size || row.file_size || 0) || undefined,
  };
}

export async function fetchMediaLibrary(search = "", type: "image" | "video" | "document" = "image") {
  const res = await apiClient.get<ApiResponse<Record<string, unknown>[]>>("/uploads", {
    params: { type, search: search || undefined, all: 1 },
  });
  const rows = Array.isArray(res.data.data) ? res.data.data : [];
  return rows.map(normalizeFile).filter((file): file is MediaLibraryFile => Boolean(file));
}

export function MediaLibraryModal({
  open,
  multiple = false,
  acceptType = "image",
  selected = [],
  title,
  confirmLabel,
  onClose,
  onConfirm,
}: MediaLibraryModalProps) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<MediaLibraryFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    setPicked(selected);
    setSearch("");
    setUploadError("");
    // Reset only when the dialog opens so parent re-renders do not clear the current pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const { data: files = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["media-library", acceptType, search],
    enabled: open,
    queryFn: () => fetchMediaLibrary(search, acceptType),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const acceptAttr =
    acceptType === "image"
      ? "image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
      : acceptType === "video"
        ? "video/mp4,video/webm,video/quicktime"
        : ".pdf,application/pdf";

  const heading = title || (acceptType === "image" ? "Select image" : `Select ${acceptType}`);

  const togglePick = (file: MediaLibraryFile) => {
    if (!multiple) {
      setPicked([file]);
      return;
    }
    setPicked((prev) => (prev.some((item) => item.id === file.id) ? prev.filter((item) => item.id !== file.id) : [...prev, file]));
  };

  const handleUpload = async (list: FileList | null) => {
    const chosen = Array.from(list || []);
    if (chosen.length === 0) return;
    const batch = multiple ? chosen : [chosen[0]];
    setUploading(true);
    setUploadError("");
    try {
      const uploaded: MediaLibraryFile[] = [];
      for (const file of batch) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await apiClient.post<ApiResponse<Record<string, unknown>>>("/uploads", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const normalized = res.data.data ? normalizeFile(res.data.data) : null;
        if (normalized) uploaded.push(normalized);
      }
      await queryClient.invalidateQueries({ queryKey: ["media-library"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-uploads"] });
      await queryClient.invalidateQueries({ queryKey: ["seller-uploads"] });
      await refetch();
      if (uploaded.length > 0) {
        setPicked((prev) => (multiple ? [...prev.filter((item) => !uploaded.some((file) => file.id === item.id)), ...uploaded] : [uploaded[0]]));
      }
    } catch (err) {
      setUploadError(getApiErrorMessage(err, tr("Upload failed.")));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const host = useMemo(() => {
    if (!mounted || typeof document === "undefined") return null;
    return document.querySelector(".admin-portal") || document.body;
  }, [mounted]);

  if (!open || !host) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      data-media-library=""
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="media-library-title"
        className="relative flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-[var(--admin-line,#e2e8f0)] bg-[var(--admin-card,#ffffff)] text-[var(--admin-ink,#0f172a)] shadow-2xl"
      >
        <div
          data-modal-clipper=""
          className="relative z-10 flex min-h-0 max-h-[88vh] w-full flex-1 flex-col overflow-hidden rounded-2xl"
        >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 id="media-library-title" className="text-sm font-extrabold">
              {heading}
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--admin-muted,#64748b)]">
              {tr("Choose an uploaded")}{" "}{acceptType}{tr(", or upload a new one and select it.")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label={tr("Close image library")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3">
          <label className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search uploaded images...")}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 text-xs outline-none focus:border-slate-400"
            />
          </label>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {uploading ? tr("Uploading...") : tr("Upload New")}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={acceptAttr}
            multiple={multiple}
            className="hidden"
            onChange={(e) => void handleUpload(e.target.files)}
          />
        </div>

        {uploadError && <p className="px-5 pt-3 text-xs font-semibold text-red-600">{uploadError}</p>}

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-xs text-slate-500">
              <Loader2 className="me-2 h-4 w-4 animate-spin" /> {tr("Loading uploaded images...")}</div>
          ) : isError ? (
            <div className="py-12 text-center text-xs font-semibold text-red-600">
              {getApiErrorMessage(error, tr("Could not load uploaded images."))}
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-xs text-slate-400">
              <ImageIcon className="mb-2 h-8 w-8 opacity-40" />
              {tr("No uploaded images yet. Use Upload New to add one.")}</div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {files.map((file) => {
                const isSelected = picked.some((item) => item.id === file.id);
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => togglePick(file)}
                    className={`relative flex flex-col overflow-hidden rounded-xl border text-left transition cursor-pointer ${
                      isSelected ? "border-slate-950 ring-2 ring-slate-950/15" : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute end-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950 text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <span className="flex h-24 items-center justify-center bg-slate-50 p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={file.url} alt={file.name} className="max-h-full max-w-full object-contain" />
                    </span>
                    <span className="truncate border-t border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600">
                      {file.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
          <span className="text-xs font-medium text-slate-500">
            {files.length} image{files.length === 1 ? "" : "s"} · {picked.length} selected
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {tr("Cancel")}</button>
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => onConfirm(picked)}
              className="h-9 rounded-lg bg-slate-950 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              {confirmLabel || (multiple ? tr("Use selected") : tr("Use image"))}
            </button>
          </div>
        </div>
        </div>
      </div>
    </div>,
    host
  );
}
