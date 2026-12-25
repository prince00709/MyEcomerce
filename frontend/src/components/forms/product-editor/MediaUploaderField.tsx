"use client";

import React, { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import type { UploadedFileItem } from "./types";

interface MediaUploaderFieldProps {
  label?: string;
  acceptType: "image" | "video" | "document";
  multiple?: boolean;
  files: UploadedFileItem[];
  helperText?: string;
  onChange: (files: UploadedFileItem[]) => void;
}

function AlloyWheelIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="20" stroke="currentColor" strokeWidth="4" />
      <circle cx="24" cy="24" r="13" stroke="currentColor" strokeWidth="2.2" strokeOpacity="0.45" />
      <circle cx="24" cy="24" r="5" fill="currentColor" />
      <path
        d="M24 6v13M24 29v13M6 24h13M29 24h13M11.3 11.3l9.2 9.2M27.5 27.5l9.2 9.2M36.7 11.3l-9.2 9.2M20.5 27.5l-9.2 9.2"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MediaUploaderField({
  acceptType,
  multiple = false,
  files,
  helperText,
  onChange,
}: MediaUploaderFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploadState, setUploadState] = useState<"idle" | "dragging" | "uploading" | "success">("idle");
  const [progress, setProgress] = useState(0);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<UploadedFileItem[]>([]);

  const acceptAttr =
    acceptType === "image"
      ? "image/*"
      : acceptType === "video"
        ? "video/mp4,video/webm,video/quicktime"
        : ".pdf,application/pdf";

  const typeLabel =
    acceptType === "image" ? "images" : acceptType === "video" ? "videos" : "PDF documents";

  const { data: libraryFiles = [], isLoading: loadingLibrary, refetch } = useQuery({
    queryKey: ["media-library", acceptType, search],
    enabled: libraryOpen,
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<UploadedFileItem[]>>("/uploads", {
        params: { type: acceptType, search: search || undefined, per_page: 36 },
      });
      return res.data.data || [];
    },
  });

  const uploadFiles = async (selected: File[]) => {
    if (selected.length === 0) return;
    const batch = multiple ? selected : [selected[0]];
    setUploadingCount(batch.length);
    setProgress(8);
    setUploadState("uploading");

    try {
      const uploaded: UploadedFileItem[] = [];
      for (let i = 0; i < batch.length; i++) {
        const file = batch[i];
        const fd = new FormData();
        fd.append("file", file);
        const res = await apiClient.post<ApiResponse<UploadedFileItem>>("/uploads", fd, {
          headers: { "Content-Type": "multipart/form-data" },
          onUploadProgress: (evt) => {
            if (!evt.total) return;
            const filePct = evt.loaded / evt.total;
            const overall = Math.round(((i + filePct) / batch.length) * 100);
            setProgress(Math.max(10, Math.min(99, overall)));
          },
        });
        if (res.data.data) {
          uploaded.push(res.data.data);
        }
      }
      if (uploaded.length > 0) {
        setProgress(100);
        setUploadState("success");
        onChange(multiple ? [...files, ...uploaded] : [uploaded[0]]);
        notify.success(`${uploaded.length} file(s) uploaded.`);
        if (libraryOpen) refetch();
        setTimeout(() => {
          setUploadState("idle");
          setProgress(0);
        }, 1200);
      } else {
        setUploadState("idle");
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err));
      setUploadState("idle");
      setProgress(0);
    } finally {
      setUploadingCount(0);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await uploadFiles(Array.from(e.target.files || []));
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setUploadState("idle");
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      await uploadFiles(dropped);
    }
  };

  const openLibrary = () => {
    setPicked(files);
    setLibraryOpen(true);
  };

  const togglePick = (item: UploadedFileItem) => {
    if (!multiple) {
      setPicked([item]);
      return;
    }
    const exists = picked.some((p) => p.id === item.id);
    setPicked(exists ? picked.filter((p) => p.id !== item.id) : [...picked, item]);
  };

  const confirmLibrary = () => {
    onChange(picked);
    setLibraryOpen(false);
  };

  const removeFile = (id: number) => {
    onChange(files.filter((f) => f.id !== id));
  };

  const isUploading = uploadState === "uploading";
  const isDragging = uploadState === "dragging";
  const isSuccess = uploadState === "success";

  return (
    <div className="space-y-2.5">
      {/* Animated Automotive Dropzone */}
      <motion.div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isUploading) setUploadState("dragging");
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (isDragging) setUploadState("idle");
        }}
        onDrop={handleDrop}
        animate={{
          scale: isDragging ? 1.01 : 1,
        }}
        transition={{ type: "spring", stiffness: 420, damping: 28 }}
        className={`relative overflow-hidden rounded-xl border-2 border-dashed transition-colors ${
          isDragging
            ? "border-[var(--sg-red)] bg-red-50/60"
            : isSuccess
              ? "border-emerald-400 bg-emerald-50/50"
              : isUploading
                ? "border-[var(--sg-red)]/60 bg-slate-50"
                : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50"
        }`}
      >
        {/* Live Progress Track */}
        <AnimatePresence>
          {(isUploading || isSuccess) && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-x-0 bottom-0 h-1 bg-slate-200"
            >
              <motion.div
                className={`h-full ${isSuccess ? "bg-emerald-500" : "bg-[var(--sg-red)]"}`}
                initial={{ width: "0%" }}
                animate={{ width: `${progress}%` }}
                transition={{ ease: "easeOut", duration: 0.25 }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          {/* Left: Animated Wheel / Status + Prompt */}
          <div
            onClick={() => !isUploading && inputRef.current?.click()}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5"
          >
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs ring-1 ring-slate-200/80">
              <AnimatePresence mode="wait">
                {isUploading ? (
                  <motion.div
                    key="uploading-wheel"
                    initial={{ y: -12, opacity: 0, scale: 0.8 }}
                    animate={{
                      y: [0, -7, 0],
                      rotate: [0, 360],
                      opacity: 1,
                      scale: 1,
                    }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{
                      y: { repeat: Infinity, duration: 0.65, ease: "easeInOut" },
                      rotate: { repeat: Infinity, duration: 0.9, ease: "linear" },
                    }}
                    className="text-[var(--sg-red)]"
                  >
                    <AlloyWheelIcon className="h-6 w-6" />
                  </motion.div>
                ) : isSuccess ? (
                  <motion.div
                    key="success-check"
                    initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.7, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 22 }}
                    className="text-emerald-600"
                  >
                    <CheckCircle2 className="h-6 w-6" />
                  </motion.div>
                ) : isDragging ? (
                  <motion.div
                    key="dragging-wheel"
                    animate={{ y: [0, -5, 0], rotate: [0, 18, -18, 0] }}
                    transition={{ repeat: Infinity, duration: 0.7 }}
                    className="text-[var(--sg-red)]"
                  >
                    <AlloyWheelIcon className="h-6 w-6" />
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle-wheel"
                    whileHover={{ rotate: 90, scale: 1.06 }}
                    transition={{ type: "spring", stiffness: 300, damping: 18 }}
                    className="text-slate-500"
                  >
                    <AlloyWheelIcon className="h-6 w-6" />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="min-w-0">
              {isUploading ? (
                <>
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span>Rolling {uploadingCount > 1 ? `${uploadingCount} files` : "file"} into storage...</span>
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-[var(--sg-red)] tabular-nums">
                      {progress}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">Please wait while we optimize and save your upload.</p>
                </>
              ) : isSuccess ? (
                <>
                  <div className="text-xs font-bold text-emerald-700">Upload complete!</div>
                  <p className="text-[11px] text-emerald-600/80">Your file is ready and attached to this product.</p>
                </>
              ) : isDragging ? (
                <>
                  <div className="text-xs font-bold text-[var(--sg-red)]">Drop {typeLabel} here to upload</div>
                  <p className="text-[11px] text-red-500/80">Release to start uploading immediately.</p>
                </>
              ) : (
                <>
                  <div className="text-xs font-bold text-slate-800">
                    Drag &amp; drop {typeLabel} here, or{" "}
                    <span className="text-[var(--sg-red)] underline decoration-red-300 underline-offset-2">
                      click to upload
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {files.length > 0
                      ? `${files.length} file${files.length === 1 ? "" : "s"} attached`
                      : multiple
                        ? `Supports multiple ${typeLabel}`
                        : `Select a single ${acceptType} file`}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Right: Browse Library Button */}
          <button
            type="button"
            disabled={isUploading}
            onClick={openLibrary}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--sg-border)] bg-white px-3 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
            Browse Library
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={acceptAttr}
          multiple={multiple}
          onChange={handleDirectUpload}
          className="hidden"
        />
      </motion.div>

      {/* Animated File Previews */}
      <AnimatePresence>
        {files.length > 0 && (
          <motion.div layout className="flex flex-wrap gap-2.5 pt-1">
            {files.map((file) => (
              <motion.div
                key={file.id}
                layout
                initial={{ opacity: 0, scale: 0.85, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: "spring", stiffness: 420, damping: 26 }}
                className="group relative flex w-24 flex-col overflow-hidden rounded-xl border border-[var(--sg-border)] bg-slate-50 shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => removeFile(file.id)}
                  className="absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white opacity-90 shadow-xs transition hover:scale-105 hover:bg-red-700 cursor-pointer"
                  title="Remove"
                >
                  <X className="h-3 w-3" />
                </button>
                <div className="flex h-20 items-center justify-center bg-white p-1">
                  {acceptType === "image" ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={file.url}
                      alt={file.file_original_name}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : acceptType === "video" ? (
                    <Film className="h-7 w-7 text-slate-400" />
                  ) : (
                    <FileText className="h-7 w-7 text-red-500" />
                  )}
                </div>
                <div className="truncate border-t border-[var(--sg-border)] px-1.5 py-1 text-[10px] font-medium text-slate-600">
                  {file.file_original_name}
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {helperText && <p className="text-[11px] leading-relaxed text-slate-500">{helperText}</p>}

      {/* Media Library Modal */}
      {libraryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--sg-border)] px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">Select {acceptType} from Library</h3>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--sg-border)] px-5 py-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search uploaded files..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => inputRef.current?.click()}
                disabled={isUploading}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload New
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {loadingLibrary ? (
                <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading files...
                </div>
              ) : libraryFiles.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-xs text-slate-400">
                  <ImageIcon className="mb-2 h-8 w-8 opacity-40" />
                  No {acceptType} files found. Click &ldquo;Upload New&rdquo; to add one.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                  {libraryFiles.map((item) => {
                    const isSelected = picked.some((p) => p.id === item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => togglePick(item)}
                        className={`relative flex flex-col overflow-hidden rounded-xl border text-left transition cursor-pointer ${
                          isSelected
                            ? "border-[var(--sg-red)] ring-2 ring-[var(--sg-red)]/20"
                            : "border-[var(--sg-border)] hover:border-slate-400"
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute right-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--sg-red)] text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                        <div className="flex h-20 items-center justify-center bg-slate-50 p-1.5">
                          {acceptType === "image" ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={item.url}
                              alt={item.file_original_name}
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : acceptType === "video" ? (
                            <Film className="h-6 w-6 text-slate-400" />
                          ) : (
                            <FileText className="h-6 w-6 text-red-500" />
                          )}
                        </div>
                        <div className="truncate border-t border-[var(--sg-border)] bg-white px-2 py-1 text-[10px] font-medium text-slate-600">
                          {item.file_original_name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--sg-border)] px-5 py-3">
              <span className="text-xs font-medium text-slate-500">{picked.length} selected</span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setLibraryOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={confirmLibrary}>
                  Add Files
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
