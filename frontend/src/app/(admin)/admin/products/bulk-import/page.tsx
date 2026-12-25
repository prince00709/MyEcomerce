"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clipboard,
  Download,
  FileSpreadsheet,
  FolderTree,
  Loader2,
  Search,
  Tag,
  Upload,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

interface BulkMeta {
  categories: Array<{ id: number; name: string; parent_id: number; level: number }>;
  brands: Array<{ id: number; name: string }>;
  total_products: number;
}

interface ImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

function BasketballIcon({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#F97316" stroke="#1E293B" strokeWidth="2.5" />
      <path d="M3 24h42" stroke="#1E293B" strokeWidth="2.2" />
      <path d="M24 3v42" stroke="#1E293B" strokeWidth="2.2" />
      <path d="M10.5 8.5c6 6.5 6 24.5 0 31" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M37.5 8.5c-6 6.5-6 24.5 0 31" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export default function AdminBulkImportPage() {
  const { isArabic } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadDone, setUploadDone] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [lookupTab, setLookupTab] = useState<"categories" | "brands">("categories");
  const [lookupSearch, setLookupSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: meta } = useQuery({
    queryKey: ["admin-bulk-import-meta"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<BulkMeta>>("/admin/products/bulk-import/meta")).data.data,
    staleTime: 60_000,
  });

  const downloadFile = async (endpoint: string, filename: string) => {
    try {
      const res = await apiClient.get(endpoint, { responseType: "blob" });
      const contentType = typeof res.headers["content-type"] === "string" ? res.headers["content-type"] : "text/csv";
      const blob = new Blob([res.data], { type: contentType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Download failed"));
    }
  };

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      setUploadProgress(8);
      setUploadDone(false);
      const fd = new FormData();
      fd.append("bulk_file", file);
      const res = await apiClient.post<ApiResponse<ImportResult>>("/admin/products/bulk-import", fd, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (ev) => {
          if (ev.total) {
            const pct = Math.min(95, Math.round((ev.loaded / ev.total) * 100));
            setUploadProgress(pct);
          }
        },
      });
      setUploadProgress(100);
      return res.data;
    },
    onSuccess: (res) => {
      if (res.data) setResult(res.data);
      setUploadDone(true);
      toast.success(res.message || "Bulk import completed");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setTimeout(() => {
        setUploadDone(false);
        setUploadProgress(0);
      }, 2400);
    },
    onError: (err) => {
      setUploadProgress(0);
      setUploadDone(false);
      toast.error(getApiErrorMessage(err, "Bulk import failed"));
    },
  });

  const filteredLookup = useMemo(() => {
    const q = lookupSearch.trim().toLowerCase();
    const list = lookupTab === "categories" ? meta?.categories || [] : meta?.brands || [];
    if (!q) return list.slice(0, 40);
    return list.filter((item) => item.name.toLowerCase().includes(q) || String(item.id) === q).slice(0, 40);
  }, [lookupTab, lookupSearch, meta]);

  const copyId = (id: number) => {
    const text = String(id);
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(`${lookupTab}-${id}`);
    toast.info(`Copied ID ${id}`, { autoClose: 1200 });
    setTimeout(() => setCopiedId(null), 1200);
  };

  const handleFile = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setResult(null);
  };

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={isArabic ? "استيراد المنتجات الجماعي" : "Product Bulk Import"}
        subtitle={
          isArabic
            ? "رفع عشرات أو مئات قطع الغيار دفعة واحدة باستخدام ملف CSV أو Excel"
            : "Import spare parts in bulk using CSV or Excel spreadsheets with automatic stock, SKU, OEM, and category mapping"
        }
        badge={meta ? `${meta.total_products} existing parts` : undefined}
        actions={
          <Link
            href="/admin/products/bulk-export"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Go to Bulk Export
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Steps + Uploader */}
        <div className="space-y-5 lg:col-span-7">
          {/* Step 1 */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-700">
                  Step 1
                </span>
                <h2 className="mt-1.5 text-sm font-extrabold text-slate-900">
                  Download &amp; Fill the Skeleton Template
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadFile("/admin/products/bulk-import/template", "ecomercenext_product_bulk_template.csv")
                }
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white transition hover:bg-[var(--sg-red)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV Template
              </button>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
              <li>1. Download the skeleton CSV file which includes a pre-filled Toyota spare part example row.</li>
              <li>
                2. Required columns: <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">name</code>{" "}
                and <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">unit_price</code>.
                Optional: <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">category_id</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">brand_id</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">current_stock</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">sku</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">oem_number</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">part_type</code>.
              </li>
              <li>3. Category and Brand values must be numerical IDs — download or search them on the right.</li>
            </ul>
          </div>

          {/* Step 2: Upload Dropzone */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
              Step 2
            </span>
            <h2 className="mt-1.5 text-sm font-extrabold text-slate-900">Upload Product File (.csv / .xlsx)</h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFile(e.dataTransfer.files?.[0] || null);
              }}
              onClick={() => !uploadMutation.isPending && fileInputRef.current?.click()}
              className={`relative mt-4 flex flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed px-6 py-10 text-center transition cursor-pointer ${
                dragging
                  ? "border-orange-500 bg-orange-50/70 shadow-inner"
                  : uploadMutation.isPending
                  ? "border-orange-400 bg-orange-50/40"
                  : uploadDone
                  ? "border-emerald-400 bg-emerald-50/50"
                  : "border-slate-200 bg-slate-50/60 hover:border-orange-300 hover:bg-orange-50/20"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
                className="hidden"
              />

              <AnimatePresence mode="wait">
                {uploadMutation.isPending ? (
                  <motion.div
                    key="uploading"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex flex-col items-center"
                  >
                    <motion.div
                      animate={{
                        y: [0, -18, 0],
                        rotate: [0, 360],
                      }}
                      transition={{
                        y: { duration: 0.55, repeat: Infinity, ease: "easeInOut" },
                        rotate: { duration: 0.9, repeat: Infinity, ease: "linear" },
                      }}
                    >
                      <BasketballIcon className="h-12 w-12 drop-shadow-md" />
                    </motion.div>
                    <motion.div
                      animate={{ scaleX: [1, 0.55, 1], opacity: [0.35, 0.15, 0.35] }}
                      transition={{ duration: 0.55, repeat: Infinity, ease: "easeInOut" }}
                      className="mt-1 h-2 w-10 rounded-full bg-slate-900/30 blur-[2px]"
                    />
                    <p className="mt-3 text-xs font-extrabold text-orange-700">
                      Uploading &amp; Importing Products… {uploadProgress}%
                    </p>
                    <div className="mt-2 h-2 w-56 overflow-hidden rounded-full bg-orange-100">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-orange-500 to-[var(--sg-red)]"
                        initial={{ width: 0 }}
                        animate={{ width: `${uploadProgress}%` }}
                        transition={{ ease: "easeOut", duration: 0.25 }}
                      />
                    </div>
                  </motion.div>
                ) : uploadDone ? (
                  <motion.div
                    key="done"
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: "spring", stiffness: 320, damping: 18 }}
                    className="flex flex-col items-center"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md">
                      <Check className="h-6 w-6 stroke-[3]" />
                    </div>
                    <p className="mt-3 text-xs font-extrabold text-emerald-700">
                      Swish! Import Complete
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center"
                  >
                    <motion.div
                      animate={dragging ? { y: [0, -14, 0], rotate: [0, 180, 360] } : { y: [0, -4, 0] }}
                      transition={
                        dragging
                          ? { duration: 0.5, repeat: Infinity, ease: "easeInOut" }
                          : { duration: 2.2, repeat: Infinity, ease: "easeInOut" }
                      }
                    >
                      <BasketballIcon className="h-11 w-11 drop-shadow-sm" />
                    </motion.div>
                    <div className="mt-1 h-1.5 w-8 rounded-full bg-slate-900/15 blur-[1.5px]" />
                    <p className="mt-3 text-xs font-bold text-slate-800">
                      {dragging
                        ? "Drop your spreadsheet into the hoop!"
                        : "Drag & drop your CSV or Excel file here, or "}
                      {!dragging && <span className="text-[var(--sg-red)]">browse</span>}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">Supports .csv, .xlsx, .xls up to 20 MB</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {selectedFile && (
              <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="truncate font-bold text-slate-800">{selectedFile.name}</div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={!selectedFile || uploadMutation.isPending}
                onClick={() => selectedFile && uploadMutation.mutate(selectedFile)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {uploadMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Importing Products...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Start Bulk Import
                  </>
                )}
              </button>
            </div>

            {/* Import Result Summary */}
            {result && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {result.imported} Imported
                  </span>
                  {result.skipped > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 font-extrabold text-amber-800">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {result.skipped} Skipped
                    </span>
                  )}
                  <Link
                    href="/admin/products"
                    className="ms-auto font-bold text-[var(--sg-red)] hover:underline"
                  >
                    View in All Products →
                  </Link>
                </div>
                {result.errors.length > 0 && (
                  <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50/60 p-3 text-[11px] text-rose-700">
                    {result.errors.map((err, i) => (
                      <li key={i}>• {err}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Reference Downloads + Live Searchable ID Lookup */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-extrabold text-slate-900">Category &amp; Brand ID Reference</h3>
            <p className="mt-1 text-xs text-slate-500">
              Download reference CSVs or click any ID below to copy it into your spreadsheet.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    "/admin/products/bulk-import/reference/categories",
                    "ecomercenext_categories_reference.csv"
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <FolderTree className="h-3.5 w-3.5 text-sky-600" />
                Download Categories CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile("/admin/products/bulk-import/reference/brands", "ecomercenext_brands_reference.csv")
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-violet-600" />
                Download Brands CSV
              </button>
            </div>

            {/* Interactive Lookup */}
            <div className="mt-4 flex items-center gap-1.5 border-b border-slate-100 pb-2.5">
              <button
                type="button"
                onClick={() => setLookupTab("categories")}
                className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                  lookupTab === "categories" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                Categories ({meta?.categories.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setLookupTab("brands")}
                className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                  lookupTab === "brands" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                Brands ({meta?.brands.length ?? 0})
              </button>
            </div>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={lookupSearch}
                onChange={(e) => setLookupSearch(e.target.value)}
                placeholder={`Search ${lookupTab}...`}
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 ps-8 pe-3 text-xs focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-2.5 max-h-[340px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200/80">
              {filteredLookup.map((item) => {
                const key = `${lookupTab}-${item.id}`;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50"
                  >
                    <span className="truncate font-medium text-slate-800">{item.name}</span>
                    <button
                      type="button"
                      onClick={() => copyId(item.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedId === key ? (
                        <Check className="h-2.5 w-2.5 text-emerald-600" />
                      ) : (
                        <Clipboard className="h-2.5 w-2.5 text-slate-400" />
                      )}
                      ID: {item.id}
                    </button>
                  </div>
                );
              })}
              {filteredLookup.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">No matches found</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
