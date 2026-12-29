"use client";

import React, { useState } from "react";
import { baseCurrencyCode } from "@/lib/currency";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Clipboard,
  Code2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Loader2,
  Package,
  RefreshCw,
} from "lucide-react";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface MetaFeedRow {
  id: string;
  title: string;
  availability: string;
  condition: string;
  price: string;
  sale_price: string;
  link: string;
  image_link: string;
  brand: string;
  mpn: string;
  product_type: string;
  quantity_to_sell_on_facebook: number;
  status: string;
}

interface MetaCatalogSummary {
  total_in_stock_items: number;
  total_all_items: number;
  out_of_stock_excluded: number;
  currency: string;
  published_only: boolean;
  public_csv_url: string;
  public_xml_url: string;
  preview: MetaFeedRow[];
}

export default function AdminMetaCatalogPage() {
  const { isArabic } = useApp();
  const [publishedOnly, setPublishedOnly] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<"csv" | "xml" | null>(null);

  const { data: summary, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["admin-meta-catalog-summary", publishedOnly],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<MetaCatalogSummary>>("/admin/meta-catalog/summary", {
          params: { published_only: publishedOnly ? 1 : 0 },
        })
      ).data.data,
  });

  const copyUrl = (url: string, label: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrl(url);
    void notifySuccess(tr("Copied {label} URL", { label: label }));
    setTimeout(() => setCopiedUrl((prev) => (prev === url ? null : prev)), 1500);
  };

  const handleRefresh = async () => {
    await refetch();
    void notifySuccess(tr("Feed summary refreshed"));
  };

  const downloadFeed = async (format: "csv" | "xml") => {
    const ok = await confirmAction({
      title: tr("Download {format} feed?", { format: format.toUpperCase() }),
      text: publishedOnly
        ? tr("Only published, approved and in-stock products will be included.")
        : tr("All products, including drafts and out-of-stock items, will be included."),
      confirmButtonText: tr("Download"),
      icon: "question",
    });
    if (!ok) return;
    setDownloadingFormat(format);
    try {
      const res = await apiClient.get(`/admin/meta-catalog/download/${format}`, {
        params: { published_only: publishedOnly ? 1 : 0 },
        responseType: "blob",
      });
      const blob = new Blob([res.data], {
        type: format === "csv" ? "text/csv;charset=utf-8;" : "application/xml;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ecomercenext_meta_catalog.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      void notifySuccess(tr("Meta Catalog {format} downloaded", { format: format.toUpperCase() }));
    } catch (err) {
      void notifyError(
        getApiErrorMessage(err, tr("Failed to download {format} feed", { format: format.toUpperCase() })),
        tr("Download failed")
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={tr("Meta Product Catalog Feed")}
        subtitle={
          tr("Export and sync your spare parts catalog with Facebook & Instagram Commerce Manager via live CSV and XML feeds")
        }
        badge={summary ? tr("{total_in_stock_items} active items", { total_in_stock_items: summary.total_in_stock_items }) : undefined}
        actions={
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isFetching}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            {tr("Refresh Feed")}</button>
        }
      />

      <StatStrip
        items={[
          {
            label: tr("In-Stock Feed Items"),
            value: summary?.total_in_stock_items ?? 0,
            tone: "success",
            hint: tr("Included in Meta feed"),
          },
          {
            label: tr("Total Catalog Rows"),
            value: summary?.total_all_items ?? 0,
            hint: tr("Including expanded variants"),
          },
          {
            label: tr("Out-of-Stock Excluded"),
            value: summary?.out_of_stock_excluded ?? 0,
            tone: (summary?.out_of_stock_excluded ?? 0) > 0 ? "warning" : "default",
            hint: tr("Filtered out automatically"),
          },
          {
            label: tr("Feed Currency"),
            value: summary?.currency ?? baseCurrencyCode(),
            hint: tr("ISO currency code"),
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Manual Download Controls */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs lg:col-span-5">
          <h2 className="text-sm font-extrabold text-slate-900">{tr("Admin Feed Export")}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {tr("Download a snapshot of your Meta catalog in CSV or Google/Meta RSS XML format.")}</p>

          <label className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs cursor-pointer">
            <div>
              <div className="font-bold text-slate-800">{tr("Published & Approved Only")}</div>
              <div className="text-[11px] text-slate-500">{tr("Exclude draft or unapproved products from download")}</div>
            </div>
            <input
              type="checkbox"
              checked={publishedOnly}
              onChange={(e) => setPublishedOnly(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--sg-red)]"
            />
          </label>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => void downloadFeed("csv")}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-[var(--sg-red)] disabled:opacity-50 cursor-pointer"
            >
              {downloadingFormat === "csv" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              {tr("Download CSV")}</button>
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => void downloadFeed("xml")}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-extrabold text-slate-800 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {downloadingFormat === "xml" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Code2 className="h-4 w-4" />
              )}
              {tr("Download XML")}</button>
          </div>
        </div>

        {/* Public Scheduled Feed URLs */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs lg:col-span-7">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm font-extrabold text-slate-900">{tr("Public Scheduled Feed URLs")}</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {tr("Paste either URL into Meta Commerce Manager → Data Sources → Scheduled Feed. Public feeds always include only approved, published, and in-stock products.")}</p>

          <div className="mt-4 space-y-3">
            {[
              { label: tr("Public CSV Feed URL"), url: summary?.public_csv_url || "" },
              { label: tr("Public XML Feed URL"), url: summary?.public_xml_url || "" },
            ].map((feed) => (
              <div key={feed.label}>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">{feed.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={feed.url}
                    className="h-9 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[11px] text-slate-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!feed.url}
                    onClick={() => copyUrl(feed.url, feed.label)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedUrl === feed.url ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Clipboard className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    {tr("Copy")}</button>
                  {feed.url && (
                    <a
                      href={feed.url}
                      target="_blank"
                      rel="noreferrer"
                      title={tr("Open live feed")}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Preview Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">{tr("Live Feed Preview")}</h3>
            <p className="text-[11px] text-slate-500">
              {tr("Showing first")}{" "}{summary?.preview.length ?? 0} {tr("eligible items exactly as Meta Commerce Manager receives them.")}</p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-emerald-700">
            {tr("Schema: Meta / Google RSS 2.0")}</span>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : !summary?.preview.length ? (
          <div className="py-12 text-center text-xs text-slate-400">
            <Package className="mx-auto mb-2 h-8 w-8 opacity-40" />
            {tr("No eligible in-stock products found for the Meta catalog feed.")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 text-start">{tr("Feed ID")}</th>
                  <th className="min-w-[240px] px-3 py-3 text-start">{tr("Item")}</th>
                  <th className="px-3 py-3 text-start">{tr("Brand / MPN")}</th>
                  <th className="px-3 py-3 text-start">{tr("Category")}</th>
                  <th className="px-3 py-3 text-start">{tr("Price")}</th>
                  <th className="px-3 py-3 text-center">{tr("Qty")}</th>
                  <th className="px-4 py-3 text-end">{tr("Availability")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.preview.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/75">
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-slate-500">{item.id}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200/80">
                          {item.image_link ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={item.image_link} alt={item.title} className="h-full w-full object-contain p-0.5" />
                          ) : null}
                        </div>
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noreferrer"
                          className="line-clamp-1 max-w-[260px] font-semibold text-slate-900 hover:text-[var(--sg-red)]"
                        >
                          {item.title}
                        </a>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-800">{item.brand}</div>
                      {item.mpn && <div className="font-mono text-[10px] text-slate-400">{item.mpn}</div>}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{item.product_type || "—"}</td>
                    <td className="px-3 py-3 tabular-nums">
                      <div className="font-bold text-slate-900">{item.sale_price || item.price}</div>
                      {item.sale_price && (
                        <div className="text-[10px] text-slate-400 line-through">{item.price}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-700">
                      {item.quantity_to_sell_on_facebook}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        {item.availability}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
