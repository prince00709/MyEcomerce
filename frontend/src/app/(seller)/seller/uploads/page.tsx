"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Upload } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { ProductGridSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface UploadFile {
  id: number;
  name?: string;
  file_original_name?: string;
  url: string;
  size?: number;
}

export default function SellerUploadsPage() {
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);

  const { data: files = [], isLoading } = useQuery({
    queryKey: ["seller-uploads"],
    queryFn: async () => (await apiClient.get<ApiResponse<UploadFile[]>>("/uploads?all=1&type=image")).data.data || [],
    staleTime: 0,
    refetchOnMount: "always",
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiClient.post("/uploads", fd, { headers: { "Content-Type": "multipart/form-data" } });
      notify.success(tr("File uploaded to your media library."));
      qc.invalidateQueries({ queryKey: ["seller-uploads"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiClient.delete(`/uploads/${id}`);
      notify.success(tr("File deleted."));
      qc.invalidateQueries({ queryKey: ["seller-uploads"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold">{tr("Uploaded Media Files (")}{files.length})</h1>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--sg-red)] px-4 py-2 text-xs font-extrabold text-white hover:opacity-90">
          <Upload className="h-4 w-4" />
          <span>{uploading ? tr("Uploading...") : tr("Upload New File")}</span>
          <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
        </label>
      </div>

      {isLoading ? (
        <ProductGridSkeleton count={8} />
      ) : files.length === 0 ? (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-10 text-center text-sm text-[var(--sg-muted)]">
          {tr("No media files uploaded yet.")}</div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {files.map((f) => (
            <div key={f.id} className="overflow-hidden rounded-xl border border-[var(--sg-border)] bg-white p-2.5">
              <div className="aspect-square overflow-hidden rounded-lg bg-[var(--sg-surface)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.name || tr("Upload")} className="h-full w-full object-contain" />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-bold">{f.name || f.file_original_name || `#${f.id}`}</span>
                <button type="button" onClick={() => handleDelete(f.id)} className="text-red-600 hover:opacity-75 cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
