"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Input } from "@/components/ui/primitives";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";

interface AdminUpload {
  id: number;
  name: string;
  extension: string;
  size: number;
  url: string;
  created_at: string;
}

export default function AdminUploadsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);

  const { data: files = [], isLoading } = useQuery({
    queryKey: ["admin-uploads", search],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<AdminUpload[]>>(`/admin/uploads?search=${encodeURIComponent(search)}`)).data.data || [],
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await apiClient.post("/uploads", fd, { headers: { "Content-Type": "multipart/form-data" } });
      notify.success("File uploaded.");
      qc.invalidateQueries({ queryKey: ["admin-uploads"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Global Media Library"
        subtitle="Browse, search, upload, and delete storefront media files."
        badge={files.length}
        actions={
          <div className="flex items-center gap-2">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter files..." className="h-9 w-56 text-xs" />
            <label className="admin-accent-btn inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold">
              <Upload className="h-4 w-4" />
              <span>{uploading ? "Uploading..." : "Upload"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
            </label>
          </div>
        }
      />

      {isLoading ? (
        <ProductGridSkeleton count={8} />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-6">
          {files.map((f) => (
            <div key={f.id} className="overflow-hidden rounded-xl border border-[var(--sg-border)] bg-white p-2.5">
              <div className="aspect-square overflow-hidden rounded-lg bg-[var(--sg-surface)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.name} className="h-full w-full object-contain" />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1 text-[11px]">
                <span className="truncate font-semibold">{f.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.delete(`/admin/uploads/${f.id}`);
                    notify.success("File removed.");
                    qc.invalidateQueries({ queryKey: ["admin-uploads"] });
                  }}
                  className="text-red-600 cursor-pointer"
                >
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
