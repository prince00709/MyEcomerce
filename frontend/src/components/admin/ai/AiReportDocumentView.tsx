"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Lightbulb,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Printer,
  Search,
  Send,
  Sparkles,
  Table2,
  TrendingUp,
  User as UserIcon,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button, Input } from "@/components/ui/primitives";
import { baseCurrencySymbol } from "@/lib/currency";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifySuccess, notifyError } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { AiGeneratedReportRecord, AiReportColumnMeta } from "@/types/ai";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface AiReportDocumentViewProps {
  report: AiGeneratedReportRecord;
  standalone?: boolean;
  onFollowUpResult?: (newReport: AiGeneratedReportRecord) => void;
  onBookmarkToggled?: (isSaved: boolean) => void;
}

const CHART_COLORS = ["#E31824", "#0E1015", "#2563EB", "#059669", "#D97706", "#7C3AED"];

function formatCellValue(value: unknown, type?: AiReportColumnMeta["type"]): string {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "currency" && typeof value === "number") {
    return `${baseCurrencySymbol()} ${value.toLocaleString(intlLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (type === "percentage" && typeof value === "number") {
    return `${value.toLocaleString(intlLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }
  if (type === "integer" && typeof value === "number") {
    return Math.round(value).toLocaleString(intlLocale());
  }
  if (type === "number" && typeof value === "number") {
    return value.toLocaleString(intlLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (type === "boolean") {
    return value ? "Yes" : "No";
  }
  return String(value);
}

function renderStatusBadgeIfApplicable(value: unknown, colKey: string) {
  if (typeof value !== "string") return null;
  const k = colKey.toLowerCase();
  if (!k.includes("status") && !k.includes("role") && !k.includes("severity")) return null;
  const v = value.toLowerCase().trim();
  if (["paid", "completed", "delivered", "active", "approved", "verified", "assistant"].includes(v)) {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold capitalize text-emerald-700 ring-1 ring-emerald-200">
        {value.replace(/_/g, " ")}
      </span>
    );
  }
  if (["pending", "unpaid", "processing", "warning", "partial"].includes(v)) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold capitalize text-amber-800 ring-1 ring-amber-200">
        {value.replace(/_/g, " ")}
      </span>
    );
  }
  if (["failed", "cancelled", "rejected", "critical", "out_of_stock"].includes(v)) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold capitalize text-red-700 ring-1 ring-red-200">
        {value.replace(/_/g, " ")}
      </span>
    );
  }
  return null;
}

export function AiReportDocumentView({
  report,
  standalone = false,
  onFollowUpResult,
  onBookmarkToggled,
}: AiReportDocumentViewProps) {
  const { bootstrap } = useApp();

  const [tableSearch, setTableSearch] = useState("");
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [chartType, setChartType] = useState<"bar" | "line" | "area" | "pie">(
    report.chart_config?.type || "bar"
  );
  const [printScope, setPrintScope] = useState<"full" | "table">("full");
  const [isSaved, setIsSaved] = useState(Boolean(report.is_saved));
  const [bookmarkLoading, setBookmarkLoading] = useState(false);

  // Exports & PDF Preview Modal
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfPreviewScope, setPdfPreviewScope] = useState<"full" | "table">("full");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [excelLoading, setExcelLoading] = useState(false);

  // Save as Template modal
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateName, setTemplateName] = useState(report.title || "");
  const [templateDesc, setTemplateDesc] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Follow-up refinement
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [refining, setRefining] = useState(false);

  // Dynamic Company Profile from platform bootstrap settings
  const company = useMemo(() => {
    const site = bootstrap?.site;
    const footer = (bootstrap as unknown as { website_footer?: { cr_number?: string; vat_number?: string } })
      ?.website_footer;
    return {
      name: site?.name || "ecomerceNext",
      motto: site?.motto || "Genuine Auto Parts Across Saudi Arabia",
      logoWhite: site?.logo_white || site?.logo || null,
      logoDark: site?.logo || null,
      phone: site?.contact_phone || "+966 11 510 8420",
      email: site?.contact_email || "sales@ecomercenext.com",
      address: site?.contact_address || "Riyadh, Kingdom of Saudi Arabia",
      crNumber: footer?.cr_number || "",
      vatNumber: footer?.vat_number || "",
    };
  }, [bootstrap]);

  const columns = useMemo(() => report.columns || [], [report.columns]);
  const rawRows = useMemo(() => report.data_rows || [], [report.data_rows]);

  const filteredAndSortedRows = useMemo(() => {
    let list = [...rawRows];
    const q = tableSearch.trim().toLowerCase();
    if (q) {
      list = list.filter((row) =>
        Object.values(row).some((val) => String(val ?? "").toLowerCase().includes(q))
      );
    }
    if (sortCol) {
      list.sort((a, b) => {
        const va = a[sortCol];
        const vb = b[sortCol];
        if (typeof va === "number" && typeof vb === "number") {
          return sortDir === "asc" ? va - vb : vb - va;
        }
        return sortDir === "asc"
          ? String(va ?? "").localeCompare(String(vb ?? ""))
          : String(vb ?? "").localeCompare(String(va ?? ""));
      });
    }
    return list;
  }, [rawRows, tableSearch, sortCol, sortDir]);

  // Dynamic numeric/currency totals row for the table footer
  const columnTotals = useMemo(() => {
    const totals: Record<string, { type: AiReportColumnMeta["type"]; sum: number }> = {};
    for (const col of columns) {
      if (
        (col.type === "currency" || col.type === "integer" || col.type === "number") &&
        col.key !== "id" &&
        !col.key.endsWith("_id")
      ) {
        let sum = 0;
        let count = 0;
        for (const r of filteredAndSortedRows) {
          const val = r[col.key];
          if (typeof val === "number" && Number.isFinite(val)) {
            sum += val;
            count++;
          }
        }
        if (count > 0) {
          totals[col.key] = { type: col.type, sum };
        }
      }
    }
    return totals;
  }, [columns, filteredAndSortedRows]);

  const hasTotals = Object.keys(columnTotals).length > 0;

  const toggleSort = (colKey: string) => {
    if (sortCol === colKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(colKey);
      setSortDir("desc");
    }
  };

  const handlePrint = (scope: "full" | "table") => {
    setPrintScope(scope);
    // Allow React state to commit data-print-scope before triggering print dialog
    setTimeout(() => {
      window.print();
    }, 30);
  };

  const handlePdfAction = async (disposition: "inline" | "attachment", scope: "full" | "table" = "full") => {
    setPdfLoading(true);
    try {
      const res = await apiClient.get(
        `/admin/ai/reports/${report.uuid}/export/pdf?disposition=${disposition}&scope=${scope}`,
        { responseType: "blob" }
      );
      const blob = new Blob([res.data], { type: "application/pdf" });
      const blobUrl = URL.createObjectURL(blob);

      if (disposition === "inline") {
        if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
        setPdfPreviewScope(scope);
        setPdfPreviewUrl(blobUrl);
      } else {
        const a = document.createElement("a");
        a.href = blobUrl;
        const suffix = scope === "table" ? "-table" : "";
        a.download = `${(report.title || "ecomercenext-report").toLowerCase().replace(/[^a-z0-9]+/g, "-")}${suffix}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        notifySuccess(tr("Executive PDF downloaded"));
      }
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Failed to generate PDF")));
    } finally {
      setPdfLoading(false);
    }
  };

  const handleExcelDownload = async () => {
    setExcelLoading(true);
    try {
      const res = await apiClient.get(`/admin/ai/reports/${report.uuid}/export/excel`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `${(report.title || "ecomercenext-report").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      notifySuccess(tr("Multi-sheet Excel workbook downloaded"));
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Failed to export Excel")));
    } finally {
      setExcelLoading(false);
    }
  };

  const handleToggleBookmark = async () => {
    setBookmarkLoading(true);
    try {
      const res = await apiClient.patch<{ data: { is_saved: boolean } }>(
        `/admin/ai/reports/${report.uuid}/bookmark`
      );
      const next = Boolean(res.data?.data?.is_saved);
      setIsSaved(next);
      onBookmarkToggled?.(next);
      notifySuccess(next ? tr("Saved to bookmarks") : tr("Removed from bookmarks"));
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Could not update bookmark")));
    } finally {
      setBookmarkLoading(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateName.trim()) {
      notifyError(tr("Please enter a template name"));
      return;
    }
    setSavingTemplate(true);
    try {
      await apiClient.post("/admin/ai/reports/templates", {
        name: templateName.trim(),
        description: templateDesc.trim() || null,
        category: report.category || "General",
        prompt: report.original_prompt,
        filters: report.applied_filters || {},
        report_uuid: report.uuid,
        is_public: true,
      });
      notifySuccess(tr("Saved as reusable report template"));
      setShowTemplateModal(false);
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Failed to save template")));
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (followUpPrompt.trim().length < 3) {
      notifyError(tr("Enter a refinement instruction (e.g. 'Only show paid orders' or 'Top 10 by revenue')"));
      return;
    }
    setRefining(true);
    try {
      const res = await apiClient.post<{ data: { report: AiGeneratedReportRecord } }>(
        `/admin/ai/reports/${report.uuid}/follow-up`,
        { prompt: followUpPrompt.trim() }
      );
      const nextReport = res.data?.data?.report;
      if (nextReport) {
        setFollowUpPrompt("");
        notifySuccess(tr("Refined report generated"));
        onFollowUpResult?.(nextReport);
      }
    } catch (err) {
      notifyError(getApiErrorMessage(err, tr("Follow-up refinement failed")));
    } finally {
      setRefining(false);
    }
  };

  const chart = report.chart_config;
  const insights = report.ai_insights;
  const totalTokens = report.token_usage?.total_tokens || 0;

  return (
    <div className="space-y-4">
      {/* Executive Print Stylesheet (supports both Full Report and Table-Only print with dynamic company header) */}
      <style>{`
        @media print {
          @page { size: A4; margin: 11mm; }
          body { background: #ffffff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          aside, nav, header[data-admin-header], .no-print { display: none !important; }
          .ai-report-sheet { box-shadow: none !important; border: none !important; border-radius: 0 !important; margin: 0 !important; }
          .ai-report-card-avoid-break { break-inside: avoid; page-break-inside: avoid; }
          .ai-report-sheet[data-print-scope="table"] .print-hide-on-table-only { display: none !important; }
          .ai-report-sheet table thead { display: table-header-group; }
          .ai-report-sheet table tfoot { display: table-footer-group; }
          .ai-report-sheet table tr { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {/* Action Toolbar (Hidden in Print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E2E5EC] bg-white px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant={report.ai_mode === "ai" ? "success" : "warning"}>
            {report.ai_mode === "ai" ? tr("AI Verified") : tr("Fallback Engine")}
          </Badge>
          {report.provider_slug && (
            <span className="rounded-md bg-[#F5F6F8] px-2 py-1 font-mono text-[11px] text-[#3F444E]">
              {report.provider_slug} / {report.model_identifier}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[#666D7A]">
            <Clock className="h-3.5 w-3.5" />
            {report.execution_duration_ms} ms
          </span>
          {totalTokens > 0 && (
            <span className="text-[#666D7A]">• {totalTokens.toLocaleString(intlLocale())} tokens</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => handlePrint("full")}
            data-testid="btn-print-report"
          >
            <Printer className="me-1.5 h-3.5 w-3.5" /> {tr("Print")}</Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handlePrint("table")}
            data-testid="btn-print-table"
            title={tr("Print company letterhead + data table only")}
          >
            <Table2 className="me-1.5 h-3.5 w-3.5" /> {tr("Print Table")}</Button>
          <Button
            size="sm"
            variant="primary"
            loading={pdfLoading}
            onClick={() => handlePdfAction("inline", "full")}
            data-testid="btn-pdf-view"
          >
            <Eye className="me-1.5 h-3.5 w-3.5" /> {tr("PDF View")}</Button>
          <Button
            size="sm"
            variant="outline"
            loading={pdfLoading}
            onClick={() => handlePdfAction("attachment", "full")}
            data-testid="btn-pdf-download"
          >
            <Download className="me-1.5 h-3.5 w-3.5" /> {tr("PDF Download")}</Button>
          <Button
            size="sm"
            variant="outline"
            loading={excelLoading}
            onClick={handleExcelDownload}
            data-testid="btn-excel-export"
          >
            <FileSpreadsheet className="me-1.5 h-3.5 w-3.5 text-emerald-700" /> {tr("Excel")}</Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTemplateName(report.title || "");
              setShowTemplateModal(true);
            }}
          >
            <FileText className="me-1.5 h-3.5 w-3.5" /> {tr("Save Template")}</Button>
          <Button
            size="sm"
            variant="outline"
            loading={bookmarkLoading}
            onClick={handleToggleBookmark}
            title={isSaved ? tr("Remove bookmark") : tr("Bookmark report")}
          >
            {isSaved ? (
              <BookmarkCheck className="h-3.5 w-3.5 text-[#E31824]" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </Button>
          {!standalone && (
            <Link href={`/admin/ai/reports/${report.uuid}`}>
              <Button size="sm" variant="outline">
                <ExternalLink className="me-1.5 h-3.5 w-3.5" /> {tr("Full View")}</Button>
            </Link>
          )}
        </div>
      </div>

      {/* Main Branded Executive Document Sheet */}
      <article
        data-testid="ai-report-document"
        data-print-scope={printScope}
        className="ai-report-sheet overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white shadow-md"
      >
        {/* Dynamic Company Executive Letterhead (Always visible in Screen, Full Print, and Table-Only Print) */}
        <header
          data-testid="report-company-letterhead"
          className="relative overflow-hidden border-b-4 border-[#E31824] bg-gradient-to-br from-[#0B0D12] via-[#131722] to-[#1A1F2E] px-6 py-6 text-white"
        >
          <div className="pointer-events-none absolute -end-20 -top-20 h-56 w-56 rounded-full bg-[#E31824]/15 blur-3xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-5">
            {/* Left: Dynamic Company Logo + Brand Name & Motto */}
            <div className="flex items-start gap-4">
              {company.logoWhite ? (
                <div className="flex h-14 items-center rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15 backdrop-blur-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={company.logoWhite}
                    alt={company.name}
                    className="max-h-10 w-auto max-w-[160px] object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E31824] text-white shadow-sm">
                  <Building2 className="h-6 w-6" />
                </div>
              )}

              <div>
                <div className="text-lg font-extrabold tracking-tight text-white">
                  {company.name}
                </div>
                <p className="mt-0.5 text-xs text-slate-300">{company.motto}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
                  {company.address && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[#E31824]" />
                      {company.address}
                    </span>
                  )}
                  {company.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3 w-3 text-[#E31824]" />
                      {company.phone}
                    </span>
                  )}
                  {company.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3 w-3 text-[#E31824]" />
                      {company.email}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Official Document Badge & Tax/Ref Details */}
            <div className="text-start sm:text-end">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E31824] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-xs">
                <Sparkles className="h-3 w-3" />
                {printScope === "table" ? tr("Data Table Report") : tr("Official Executive Report")}
              </span>
              <div className="mt-2 space-y-0.5 text-[11px] text-slate-300">
                <div>
                  {tr("Report Ref:")}{" "}
                  <strong className="font-mono text-white">
                    {report.uuid.slice(0, 8).toUpperCase()}
                  </strong>
                </div>
                <div>{tr("Generated:")}{" "}{new Date(report.created_at).toLocaleString(intlLocale())}</div>
                {(company.crNumber || company.vatNumber) && (
                  <div className="text-[10px] text-slate-400">
                    {company.crNumber && <span>{tr("CR:")}{" "}{company.crNumber}</span>}
                    {company.crNumber && company.vatNumber && <span> • </span>}
                    {company.vatNumber && <span>{tr("VAT:")}{" "}{company.vatNumber}</span>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Report Title & Structured Metadata Strip */}
        <div className="border-b border-[#E2E5EC] bg-gradient-to-r from-[#F8F9FB] to-white px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">{report.category || tr("General")}</Badge>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3F444E] ring-1 ring-[#E2E5EC]">
                  <Calendar className="h-3 w-3 text-[#E31824]" />
                  {report.date_range_label || tr("All Time")}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3F444E] ring-1 ring-[#E2E5EC]">
                  <Layers className="h-3 w-3 text-[#E31824]" />
                  {report.row_count.toLocaleString(intlLocale())} {tr("Records")}</span>
                {report.user?.name && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3F444E] ring-1 ring-[#E2E5EC]">
                    <UserIcon className="h-3 w-3 text-[#E31824]" />
                    {report.user.name}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#0E1015]">
                {report.title || tr("Generated Business Report")}
              </h1>
            </div>
          </div>

          <div className="mt-3 rounded-xl border-s-4 border-[#E31824] bg-white px-4 py-2.5 text-xs text-[#3F444E] shadow-2xs ring-1 ring-[#E2E5EC]">
            <strong className="text-[#111111]">{tr("Report Query:")}</strong> {report.original_prompt}
          </div>

          {report.limitation_warning?.message && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <div className="font-bold">
                  {report.limitation_warning.title || tr("Deterministic Fallback Active")}
                </div>
                <p className="mt-0.5">{report.limitation_warning.message}</p>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6 p-6">
          {/* KPI Summary Cards (Hidden when Print Table Only) */}
          {report.summary_cards && report.summary_cards.length > 0 && (
            <section className="ai-report-card-avoid-break print-hide-on-table-only">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#666D7A]">
                  {tr("Key Performance Indicators")}</h2>
                <span className="text-[11px] text-[#9198A6]">{tr("Calculated from verified rows")}</span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {report.summary_cards.map((card, i) => (
                  <div
                    key={i}
                    className="group relative overflow-hidden rounded-2xl border border-[#E2E5EC] bg-gradient-to-b from-white to-[#F8F9FB] p-4 shadow-2xs transition-all hover:border-[#CBD1DC] hover:shadow-sm"
                  >
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#E31824] to-[#0E1015]" />
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[#666D7A]">
                      {card.label}
                    </div>
                    <div className="mt-2 font-mono text-2xl font-extrabold tracking-tight text-[#0E1015] tabular-nums">
                      {card.value}
                    </div>
                    {card.sublabel && (
                      <div className="mt-1 text-[11px] text-[#666D7A]">{card.sublabel}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Interactive Recharts Visualization (Hidden when Print Table Only) */}
          {chart && Array.isArray(chart.data) && chart.data.length > 0 && (
            <section className="ai-report-card-avoid-break print-hide-on-table-only rounded-2xl border border-[#E2E5EC] bg-white p-5 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0E1015] text-white">
                    <BarChart3 className="h-3.5 w-3.5 text-[#E31824]" />
                  </div>
                  <div>
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                      {tr("Visual Analytics Breakdown")}</h2>
                    <p className="text-[11px] text-[#666D7A]">{tr("Grouped by")}{" "}{chart.x_label}</p>
                  </div>
                </div>
                <div className="no-print flex rounded-xl border border-[#E2E5EC] bg-[#F8F9FB] p-0.5 text-[11px]">
                  {(["bar", "line", "area", "pie"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setChartType(t)}
                      className={`rounded-lg px-3 py-1 font-semibold capitalize transition-colors ${
                        chartType === t
                          ? "bg-[#0E1015] text-white shadow-2xs"
                          : "text-[#666D7A] hover:text-[#111111]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartType === "line" ? (
                    <LineChart data={chart.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EC" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      {chart.series.map((s, idx) => (
                        <Line
                          key={s.key}
                          type="monotone"
                          dataKey={s.key}
                          name={s.label}
                          stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                          strokeWidth={2.5}
                          dot={{ r: 3.5 }}
                        />
                      ))}
                    </LineChart>
                  ) : chartType === "area" ? (
                    <AreaChart data={chart.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EC" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      {chart.series.map((s, idx) => (
                        <Area
                          key={s.key}
                          type="monotone"
                          dataKey={s.key}
                          name={s.label}
                          stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          fillOpacity={0.18}
                        />
                      ))}
                    </AreaChart>
                  ) : chartType === "pie" ? (
                    <PieChart>
                      <Tooltip />
                      <Legend />
                      <Pie
                        data={chart.data}
                        dataKey={chart.series[0]?.key}
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={95}
                        label
                      >
                        {chart.data.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                    </PieChart>
                  ) : (
                    <BarChart data={chart.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EC" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      {chart.series.map((s, idx) => (
                        <Bar
                          key={s.key}
                          dataKey={s.key}
                          name={s.label}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          radius={[6, 6, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Executive AI Insights (Hidden when Print Table Only) */}
          {insights && (
            <section className="ai-report-card-avoid-break print-hide-on-table-only rounded-2xl border border-[#E2E5EC] bg-gradient-to-br from-[#F8F9FB] via-white to-[#F8F9FB] p-5 shadow-2xs">
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E31824] text-white">
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                  {tr("Executive AI Insights")}</h2>
              </div>

              <div className="rounded-xl border border-[#E2E5EC] bg-white p-4 text-sm font-medium leading-relaxed text-[#111111] shadow-2xs">
                {insights.summary}
              </div>

              <div className="mt-4 grid gap-3.5 md:grid-cols-3">
                {insights.observations?.length > 0 && (
                  <div className="rounded-xl border border-[#E2E5EC] bg-white p-4">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#0E1015]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {tr("Key Observations")}</div>
                    <ul className="space-y-1.5 text-xs text-[#3F444E]">
                      {insights.observations.map((item, i) => (
                        <li key={i} className="leading-relaxed">
                          • {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {insights.trends?.length > 0 && (
                  <div className="rounded-xl border border-[#E2E5EC] bg-white p-4">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#0E1015]">
                      <TrendingUp className="h-3.5 w-3.5 text-blue-600" />
                      {tr("Detected Trends")}</div>
                    <ul className="space-y-1.5 text-xs text-[#3F444E]">
                      {insights.trends.map((item, i) => (
                        <li key={i} className="leading-relaxed">
                          • {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {insights.recommendations?.length > 0 && (
                  <div className="rounded-xl border border-[#E2E5EC] bg-white p-4">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#0E1015]">
                      <Lightbulb className="h-3.5 w-3.5 text-[#E31824]" />
                      {tr("Recommendations")}</div>
                    <ul className="space-y-1.5 text-xs text-[#3F444E]">
                      {insights.recommendations.map((item, i) => (
                        <li key={i} className="leading-relaxed">
                          • {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Verified Report Data Table with Inline Print Table & Table PDF Controls */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0E1015] text-white">
                  <Table2 className="h-3.5 w-3.5 text-[#E31824]" />
                </div>
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#111111]">
                    {tr("Verified Report Data (")}{filteredAndSortedRows.length.toLocaleString(intlLocale())} of{" "}
                    {rawRows.length.toLocaleString(intlLocale())} {tr("Rows)")}</h2>
                </div>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9198A6]" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder={tr("Filter rows in table...")}
                    className="h-8 w-full rounded-lg border border-[#CBD1DC] bg-[#F8F9FB] pe-3 ps-8 text-xs text-[#111111] outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handlePrint("table")}
                  data-testid="btn-print-table-inline"
                >
                  <Printer className="me-1.5 h-3.5 w-3.5" /> {tr("Print This Table")}</Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={pdfLoading}
                  onClick={() => handlePdfAction("inline", "table")}
                  data-testid="btn-table-pdf"
                >
                  <FileText className="me-1.5 h-3.5 w-3.5 text-[#E31824]" /> {tr("Table PDF")}</Button>
              </div>
            </div>

            {filteredAndSortedRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD1DC] p-10 text-center text-xs text-[#666D7A]">
                {tr("No records match the current filters.")}</div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#E2E5EC] shadow-2xs">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="bg-[#0E1015] text-white">
                      <th className="w-10 px-3 py-3 text-start text-[11px] font-bold uppercase tracking-wider">
                        #
                      </th>
                      {columns.map((col) => {
                        const isNum =
                          col.type === "currency" ||
                          col.type === "integer" ||
                          col.type === "number" ||
                          col.type === "percentage";
                        return (
                          <th
                            key={col.key}
                            onClick={() => toggleSort(col.key)}
                            className={`cursor-pointer select-none px-3 py-3 text-[11px] font-bold uppercase tracking-wider hover:bg-white/10 ${
                              isNum ? "text-end" : "text-start"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              {col.label}
                              <ArrowUpDown className="no-print h-3 w-3 opacity-60" />
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E5EC]">
                    {filteredAndSortedRows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className={`transition-colors hover:bg-red-50/30 ${
                          rIdx % 2 === 0 ? "bg-white" : "bg-[#F8F9FB]"
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[#666D7A] tabular-nums">
                          {rIdx + 1}
                        </td>
                        {columns.map((col) => {
                          const isNum =
                            col.type === "currency" ||
                            col.type === "integer" ||
                            col.type === "number" ||
                            col.type === "percentage";
                          const rawVal = row[col.key];
                          const statusBadge = !isNum
                            ? renderStatusBadgeIfApplicable(rawVal, col.key)
                            : null;
                          return (
                            <td
                              key={col.key}
                              className={`px-3 py-2.5 text-[#181A1F] ${
                                isNum
                                  ? "text-end font-mono font-semibold tabular-nums"
                                  : "text-start"
                              }`}
                            >
                              {statusBadge || formatCellValue(rawVal, col.type)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  {hasTotals && (
                    <tfoot>
                      <tr className="border-t-2 border-[#0E1015] bg-[#EEF1F6] font-extrabold text-[#0E1015]">
                        <td className="px-3 py-2.5 text-[11px]">Σ</td>
                        {columns.map((col, idx) => {
                          const tot = columnTotals[col.key];
                          if (tot) {
                            return (
                              <td
                                key={col.key}
                                className="px-3 py-2.5 text-end font-mono tabular-nums"
                              >
                                {formatCellValue(tot.sum, tot.type)}
                              </td>
                            );
                          }
                          return (
                            <td key={col.key} className="px-3 py-2.5 text-start text-[11px]">
                              {idx === 0
                                ? tr("Totals ({filteredAndSortedRows} rows)", { filteredAndSortedRows: filteredAndSortedRows.length.toLocaleString(intlLocale()) })
                                : ""}
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </section>

          {/* Official Executive Document Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E5EC] pt-4 text-[11px] text-[#666D7A]">
            <div>
              <strong className="text-[#111111]">{company.name}</strong> • {company.address} •{" "}
              {company.phone} • {company.email}
            </div>
            <div className="font-mono">
              {tr("Ref:")}{" "}{report.uuid.slice(0, 8).toUpperCase()} {tr("• Verified Live Data")}</div>
          </footer>
        </div>
      </article>

      {/* Conversational Follow-up Refinement Bar (Hidden in Print) */}
      <form
        onSubmit={handleFollowUp}
        className="no-print flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E5EC] bg-white p-3.5 shadow-xs"
      >
        <div className="flex min-w-[240px] flex-1 items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-[#E31824]" />
          <input
            type="text"
            value={followUpPrompt}
            onChange={(e) => setFollowUpPrompt(e.target.value)}
            placeholder={tr("Refine this report (e.g. \"Only include paid orders\", \"Group by city\", \"Limit to top 15\")...")}
            className="h-9 w-full rounded-lg border border-[#CBD1DC] bg-[#F8F9FB] px-3 text-xs text-[#111111] outline-none focus:border-[#111111] focus:bg-white"
          />
        </div>
        <Button type="submit" size="sm" loading={refining}>
          <Send className="me-1.5 h-3.5 w-3.5" /> {tr("Refine Report")}</Button>
      </form>

      {/* Inline PDF Preview Modal */}
      {pdfPreviewUrl && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E5EC] bg-[#0E1015] px-4 py-3 text-white">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Eye className="h-4 w-4 text-[#E31824]" />
                <span>
                  {pdfPreviewScope === "table" ? tr("Table PDF Preview") : tr("Executive PDF Preview")} —{" "}
                  {report.title}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handlePdfAction("attachment", pdfPreviewScope)}
                >
                  <Download className="me-1.5 h-3.5 w-3.5" /> {tr("Download PDF")}</Button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(pdfPreviewUrl);
                    setPdfPreviewUrl(null);
                  }}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              src={pdfPreviewUrl}
              title={tr("Executive PDF Preview")}
              className="h-full w-full flex-1 bg-slate-100"
            />
          </div>
        </div>
      )}

      {/* Save as Template Modal */}
      {showTemplateModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveTemplate}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#111111]">{tr("Save as Reusable Report Template")}</h3>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="rounded-lg p-1 text-[#666D7A] hover:bg-[#F5F6F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <Input
              label={tr("Template Name")}
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder={tr("e.g. Monthly Revenue by Payment Status")}
              required
            />
            <Input
              label={tr("Short Description (optional)")}
              value={templateDesc}
              onChange={(e) => setTemplateDesc(e.target.value)}
              placeholder={tr("Executive monthly breakdown for finance team")}
            />
            <div className="rounded-xl bg-[#F8F9FB] p-3 text-[11px] text-[#3F444E]">
              <strong>{tr("Saved Prompt:")}</strong> {report.original_prompt}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setShowTemplateModal(false)}>
                {tr("Cancel")}</Button>
              <Button type="submit" size="sm" loading={savingTemplate}>
                {savingTemplate ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : tr("Save Template")}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
