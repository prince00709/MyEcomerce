"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  Loader2,
  Printer,
  Search,
  Send,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerQueryRow {
  id: number;
  product_name: string;
  product_slug?: string | null;
  customer_name: string;
  question: string;
  reply?: string | null;
  created_at: string;
}

export default function SellerQueriesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "unanswered" | "answered">("all");
  const [activeQuery, setActiveQuery] = useState<SellerQueryRow | null>(null);
  const [replyText, setReplyText] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: queries = [], isLoading } = useQuery({
    queryKey: ["seller-queries"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerQueryRow[]>>("/seller/queries")).data.data || [],
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queries.filter((item) => {
      if (filter === "unanswered" && item.reply) return false;
      if (filter === "answered" && !item.reply) return false;
      if (!q) return true;
      return `${item.product_name} ${item.customer_name} ${item.question} ${item.reply || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [queries, search, filter]);

  const unanswered = queries.filter((q) => !q.reply).length;

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuery || !replyText.trim()) return;
    const ok = await confirmAction({
      title: activeQuery.reply ? tr("Update product Q&A answer?") : tr("Publish product Q&A answer?"),
      text: activeQuery.product_name,
      confirmButtonText: tr("Publish Answer"),
      icon: "question",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const r = await apiClient.post(`/seller/queries/${activeQuery.id}/reply`, { reply: replyText.trim() });
      setActiveQuery(null);
      setReplyText("");
      qc.invalidateQueries({ queryKey: ["seller-queries"] });
      qc.invalidateQueries({ queryKey: ["seller-nav-kpis"] });
      await notifySuccess(r.data?.message || tr("Answer published."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (!filtered.length) return void notifyError(tr("No queries to export."));
    downloadCsv(
      `seller-product-qa-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Product"), tr("Customer"), tr("Question"), tr("Answer"), tr("Date")],
      filtered.map((q) => [q.product_name, q.customer_name, q.question, q.reply || "", q.created_at])
    );
    void notifySuccess(tr("Product Q&A CSV downloaded"));
  };

  const handlePrint = () => {
    if (!filtered.length) return void notifyError(tr("No queries to print."));
    printTableReport({
      title: tr("Product Questions & Answers Report"),
      headers: [tr("Product"), tr("Customer"), tr("Question"), tr("Answer"), tr("Date")],
      rows: filtered.map((q) => [q.product_name, q.customer_name, q.question, q.reply || tr("Pending"), q.created_at]),
    });
  };

  if (isLoading) return <TableSkeleton rows={5} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Product Questions (Q&A)")}
        subtitle={tr("Answer shopper questions directly on your product pages to boost buyer confidence.")}
        badge={`${unanswered} ${tr("pending")}`}
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Printer className="h-3.5 w-3.5" /> {tr("Print")}
            </button>
            <button type="button" onClick={handleExportCsv} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)]">
              <Download className="h-3.5 w-3.5" /> {tr("CSV")}
            </button>
          </div>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Questions"), value: queries.length },
          { label: tr("Awaiting Answer"), value: unanswered, tone: unanswered > 0 ? "warning" : "success" },
          { label: tr("Answered"), value: queries.length - unanswered, tone: "success" },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `${tr("All")} (${queries.length})` },
              { id: "unanswered", label: `${tr("Unanswered")} (${unanswered})` },
              { id: "answered", label: `${tr("Answered")} (${queries.length - unanswered})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === pill.id
                  ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                  : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search questions or products...")}
            className="h-9 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] py-14 text-center">
          <HelpCircle className="mx-auto h-10 w-10 text-[var(--admin-muted)] opacity-45" />
          <p className="mt-2.5 text-sm font-bold text-[var(--admin-ink)]">{tr("No product questions found")}</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((q) => (
            <div key={q.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--admin-ink)]">{q.product_name}</p>
                    <p className="text-[11px] text-[var(--admin-muted)]">{q.customer_name} · {q.created_at}</p>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${q.reply ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                    {q.reply ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    {q.reply ? tr("Answered") : tr("Pending")}
                  </span>
                </div>
                <p className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3 text-xs font-semibold text-[var(--admin-ink)]">
                  Q: {q.question}
                </p>
                {q.reply && (
                  <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-700">
                    A: {q.reply}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
                {q.product_slug ? (
                  <Link href={`/product/${q.product_slug}`} target="_blank" className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--admin-accent-strong)] hover:underline">
                    <ExternalLink className="h-3 w-3" /> {tr("View Product")}
                  </Link>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuery(q);
                    setReplyText(q.reply || "");
                  }}
                  className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3.5 text-[11px] font-extrabold"
                >
                  <Send className="h-3 w-3" /> {q.reply ? tr("Edit Answer") : tr("Answer Question")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AdminWorkspaceModal
        open={Boolean(activeQuery)}
        onClose={() => setActiveQuery(null)}
        title={activeQuery?.product_name || tr("Answer Product Question")}
        subtitle={activeQuery ? `${activeQuery.customer_name} · ${activeQuery.created_at}` : ""}
        maxWidth="max-w-xl"
      >
        {activeQuery && (
          <form onSubmit={handleSaveReply} className="space-y-4">
            <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5 text-xs font-semibold text-[var(--admin-ink)]">
              Q: {activeQuery.question}
            </div>
            <textarea
              rows={4}
              required
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={tr("Write a clear, helpful answer for shoppers...")}
              className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveQuery(null)} className="h-10 cursor-pointer rounded-xl border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]">
                {tr("Cancel")}
              </button>
              <button type="submit" disabled={saving} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                {tr("Publish Answer")}
              </button>
            </div>
          </form>
        )}
      </AdminWorkspaceModal>
    </div>
  );
}
