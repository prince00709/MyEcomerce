"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet, FileText, Loader2, Upload } from "lucide-react";
import { toast } from "react-toastify";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CategoryOption {
  id: number;
  name: string;
  children?: CategoryOption[];
}

function flattenCategories(nodes: CategoryOption[], depth = 0): Array<{ id: number; label: string }> {
  const out: Array<{ id: number; label: string }> = [];
  for (const n of nodes) {
    out.push({ id: n.id, label: `${depth > 0 ? "— ".repeat(depth) : ""}${n.name}` });
    if (n.children?.length) out.push(...flattenCategories(n.children, depth + 1));
  }
  return out;
}

export default function AdminBulkExportPage() {
  const { isArabic } = useApp();

  const [categoryId, setCategoryId] = useState("");
  const [addedBy, setAddedBy] = useState("");
  const [published, setPublished] = useState("");
  const [stockStatus, setStockStatus] = useState("");
  const [format, setFormat] = useState<"csv" | "xlsx">("csv");
  const [downloading, setDownloading] = useState(false);

  const { data: categoriesRes = [] } = useQuery({
    queryKey: ["admin-export-categories"],
    queryFn: async () => (await apiClient.get<ApiResponse<CategoryOption[]>>("/categories")).data.data || [],
    staleTime: 120_000,
  });

  const flatCategories = useMemo(() => flattenCategories(categoriesRes), [categoriesRes]);

  const filterParams = useMemo(
    () => ({
      category_id: categoryId || undefined,
      added_by: addedBy || undefined,
      published: published || undefined,
      stock_status: stockStatus || undefined,
    }),
    [categoryId, addedBy, published, stockStatus]
  );

  const { data: countRes, isLoading: countLoading } = useQuery({
    queryKey: ["admin-bulk-export-count", filterParams],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ count: number }>>("/admin/products/bulk-export/count", { params: filterParams }))
        .data.data,
  });

  const handleExport = async () => {
    setDownloading(true);
    try {
      const res = await apiClient.get("/admin/products/bulk-export", {
        params: { ...filterParams, format },
        responseType: "blob",
      });
      const fallbackType =
        format === "xlsx"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "text/csv;charset=utf-8;";
      const contentType = typeof res.headers["content-type"] === "string" ? res.headers["content-type"] : fallbackType;
      const blob = new Blob([res.data], { type: contentType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ecomercenext_products_${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(tr("Exported {count} product(s) as {format}", { count: countRes?.count ?? 0, format: format.toUpperCase() }));
    } catch (err) {
      toast.error(getApiErrorMessage(err, tr("Export failed")));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={tr("Product Bulk Export")}
        subtitle={
          tr("Export your full or filtered spare parts catalog as CSV or Excel (.xlsx) for backup, ERP sync, or bulk editing")
        }
        actions={
          <Link
            href="/admin/products/bulk-import"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {tr("Go to Bulk Import")}</Link>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs lg:col-span-8">
          <h2 className="text-sm font-extrabold text-slate-900">{tr("Export Filters")}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {tr("Leave all filters on default to export the entire catalog.")}</p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">{tr("Category")}</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
              >
                <option value="">{tr("All Categories")}</option>
                {flatCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">{tr("Product Source")}</label>
              <select
                value={addedBy}
                onChange={(e) => setAddedBy(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
              >
                <option value="">{tr("All Sources (Admin + Sellers)")}</option>
                <option value="admin">{tr("In-House Only")}</option>
                <option value="seller">{tr("Seller Products Only")}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">{tr("Publish Status")}</label>
              <select
                value={published}
                onChange={(e) => setPublished(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
              >
                <option value="">{tr("All Statuses")}</option>
                <option value="1">{tr("Published Only")}</option>
                <option value="0">{tr("Drafts / Unpublished Only")}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">{tr("Inventory Status")}</label>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[var(--sg-red)] focus:outline-none"
              >
                <option value="">{tr("All Stock Levels")}</option>
                <option value="in_stock">In Stock (&gt; 0)</option>
                <option value="low">{tr("Low Stock (≤ 5)")}</option>
                <option value="out">{tr("Out of Stock (0)")}</option>
              </select>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <label className="mb-2 block text-xs font-bold text-slate-700">{tr("Export File Format")}</label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFormat("csv")}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-start transition cursor-pointer ${
                  format === "csv"
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                <FileText className="h-5 w-5 shrink-0" />
                <div>
                  <div className="text-xs font-extrabold">{tr("CSV Spreadsheet (.csv)")}</div>
                  <div className={`text-[11px] ${format === "csv" ? "text-slate-300" : "text-slate-400"}`}>
                    {tr("Includes OEM, SKU, category, brand, stock, price & flags")}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFormat("xlsx")}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-start transition cursor-pointer ${
                  format === "xlsx"
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                <FileSpreadsheet className="h-5 w-5 shrink-0" />
                <div>
                  <div className="text-xs font-extrabold">{tr("Microsoft Excel (.xlsx)")}</div>
                  <div className={`text-[11px] ${format === "xlsx" ? "text-slate-300" : "text-slate-400"}`}>
                    {tr("Native Excel workbook for direct editing")}</div>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Right Summary Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs lg:col-span-4 flex flex-col justify-between">
          <div>
            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
              {tr("Export Summary")}</span>
            <div className="mt-4 text-4xl font-black tabular-nums text-slate-900">
              {countLoading ? "…" : (countRes?.count ?? 0)}
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-500">
              {tr("matching products ready to export")}</div>

            <div className="mt-5 space-y-2 rounded-xl bg-slate-50 p-3.5 text-[11px] text-slate-600">
              <div className="flex justify-between">
                <span>{tr("Format")}</span>
                <strong className="uppercase text-slate-900">{format}</strong>
              </div>
              <div className="flex justify-between">
                <span>{tr("Source")}</span>
                <strong className="text-slate-900">{addedBy || tr("All")}</strong>
              </div>
              <div className="flex justify-between">
                <span>{tr("Status")}</span>
                <strong className="text-slate-900">
                  {published === "1" ? tr("Published") : published === "0" ? tr("Drafts") : tr("All")}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>{tr("Stock")}</span>
                <strong className="text-slate-900">{stockStatus || tr("All")}</strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={downloading || (countRes?.count ?? 0) === 0}
            onClick={handleExport}
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            {downloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {tr("Generating")}{" "}{format.toUpperCase()}...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                {tr("Download")}{" "}{format.toUpperCase()} {tr("File")}</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
