"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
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
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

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
      void notifySuccess(tr("Download started"), filename);
    } catch (err) {
      void notifyError(getApiErrorMessage(err, tr("Download failed")), tr("Download failed"));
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
      if (res.data && res.data.imported === 0 && res.data.skipped > 0) {
        void notifyError(
          res.message || tr("No products were imported. Review the row errors below."),
          tr("No products imported")
        );
      } else {
        void notifySuccess(
          res.message || tr("Bulk import completed"),
          res.data
            ? tr("{imported} imported, {skipped} skipped", {
                imported: res.data.imported,
                skipped: res.data.skipped,
              })
            : undefined
        );
      }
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
      void notifyError(getApiErrorMessage(err, tr("Bulk import failed")), tr("Bulk import failed"));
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
    void notifySuccess(tr("Copied ID {id}", { id: id }));
    setTimeout(() => setCopiedId(null), 1200);
  };

  const handleFile = (file: File | null) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["csv", "xlsx", "xls"].includes(ext)) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      void notifyError(
        tr("Unsupported file type. Please choose a .csv, .xlsx or .xls file."),
        tr("Invalid file")
      );
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      void notifyError(tr("File is too large. Maximum allowed size is 20 MB."), tr("File too large"));
      return;
    }
    setSelectedFile(file);
    setResult(null);
  };

  const handleStartImport = async () => {
    if (!selectedFile) return;
    const ok = await confirmAction({
      title: tr("Start bulk import?"),
      text: tr(
        "Import products from \"{name}\"? Rows with errors will be skipped and listed in the result.",
        { name: selectedFile.name }
      ),
      confirmButtonText: tr("Start Import"),
      icon: "question",
    });
    if (ok) uploadMutation.mutate(selectedFile);
  };

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={tr("Product Bulk Import")}
        subtitle={
          tr("Import spare parts in bulk using CSV or Excel spreadsheets with automatic stock, SKU, OEM, and category mapping")
        }
        badge={meta ? tr("{total_products} existing parts", { total_products: meta.total_products }) : undefined}
        actions={
          <Link
            href="/admin/products/bulk-export"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            {tr("Go to Bulk Export")}</Link>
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
                  {tr("Step 1")}</span>
                <h2 className="mt-1.5 text-sm font-extrabold text-slate-900">
                  {tr("Download & Fill the Skeleton Template")}</h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadFile("/admin/products/bulk-import/template", "ecomercenext_product_bulk_template.csv")
                }
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white transition hover:bg-[var(--sg-red)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {tr("Download CSV Template")}</button>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
              <li>{tr("1. Download the skeleton CSV file which includes a pre-filled Toyota spare part example row.")}</li>
              <li>
                {tr("2. Required columns:")}{" "}<code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">name</code>{" "}
                and <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">unit_price</code>.
                Optional: <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">category_id</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">brand_id</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">current_stock</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">sku</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">oem_number</code>,{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">part_type</code>.
              </li>
              <li>{tr("3. Category and Brand values must be numerical IDs — download or search them on the right.")}</li>
            </ul>
          </div>

          {/* Step 2: Upload Dropzone */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
              {tr("Step 2")}</span>
            <h2 className="mt-1.5 text-sm font-extrabold text-slate-900">{tr("Upload Product File (.csv / .xlsx)")}</h2>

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
                      {tr("Uploading & Importing Products…")}{" "}{uploadProgress}%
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
                      {tr("Swish! Import Complete")}</p>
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
                        ? tr("Drop your spreadsheet into the hoop!")
                        : tr("Drag & drop your CSV or Excel file here, or ")}
                      {!dragging && <span className="text-[var(--sg-red)]">browse</span>}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">{tr("Supports .csv, .xlsx, .xls up to 20 MB")}</p>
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
                onClick={() => void handleStartImport()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {uploadMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {tr("Importing Products...")}</>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    {tr("Start Bulk Import")}</>
                )}
              </button>
            </div>

            {/* Import Result Summary */}
            {result && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {result.imported} {tr("Imported")}</span>
                  {result.skipped > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 font-extrabold text-amber-800">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {result.skipped} {tr("Skipped")}</span>
                  )}
                  <Link
                    href="/admin/products"
                    className="ms-auto font-bold text-[var(--sg-red)] hover:underline"
                  >
                    {tr("View in All Products →")}</Link>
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

        {/* Right: Instructions + Reference Downloads + Live Searchable ID Lookup */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-5 shadow-2xs">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <BookOpen className="h-4 w-4 text-sky-600" />
              {tr("Import Instructions")}
            </h3>
            <ol className="mt-3 list-decimal space-y-2 ps-4 text-xs leading-relaxed text-slate-600">
              <li>{tr("Download the CSV template and open it in Excel or Google Sheets. Keep the header row unchanged.")}</li>
              <li>
                {tr("Required columns: name and unit_price. Every product you add needs a name and a numeric price. Optional category_id defaults to the first top-level category when empty.")}
              </li>
              <li>
                {tr("Optional columns: description, category_id, multi_categories, brand_id, unit, current_stock, sku, oem_number, part_type, tags, est_shipping_days, meta_title, meta_description, thumbnail_img, photos, video_provider, video_link, slug.")}
              </li>
              <li>{tr("Use numeric IDs for category_id, brand_id and multi_categories. Download the reference CSVs below or copy IDs from the lookup list. If category_id is empty, the product is assigned to the default top category.")}</li>
              <li>{tr("Save the file as CSV (UTF-8) or Excel (.xlsx / .xls). Maximum file size is 20 MB.")}</li>
              <li>{tr("Select the file, click Start Bulk Import, then review the Imported and Skipped summary. Fix any listed row errors and upload again.")}</li>
            </ol>
            <div className="mt-3 rounded-xl border border-sky-200/70 bg-white/70 p-3 text-[11px] leading-relaxed text-slate-600">
              <strong className="text-slate-800">{tr("Good to know:")}</strong>{" "}
              {tr("Imported rows are created as new in-house products. Existing products are not updated. Images accept an upload ID or a public image URL. Remove the sample row before uploading your own data if you do not need it.")}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-extrabold text-slate-900">{tr("Category & Brand ID Reference")}</h3>
            <p className="mt-1 text-xs text-slate-500">
              {tr("Download reference CSVs or click any ID below to copy it into your spreadsheet.")}</p>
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
                {tr("Download Categories CSV")}</button>
              <button
                type="button"
                onClick={() =>
                  downloadFile("/admin/products/bulk-import/reference/brands", "ecomercenext_brands_reference.csv")
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-violet-600" />
                {tr("Download Brands CSV")}</button>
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
                {tr("Categories (")}{meta?.categories.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setLookupTab("brands")}
                className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                  lookupTab === "brands" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {tr("Brands (")}{meta?.brands.length ?? 0})
              </button>
            </div>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={lookupSearch}
                onChange={(e) => setLookupSearch(e.target.value)}
                placeholder={tr("Search {lookupTab}...", { lookupTab: lookupTab })}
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
                      {tr("ID:")}{" "}{item.id}
                    </button>
                  </div>
                );
              })}
              {filteredLookup.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">{tr("No matches found")}</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
