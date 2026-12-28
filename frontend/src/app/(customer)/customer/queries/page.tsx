"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  MessageCircleQuestion,
  Search,
  ShoppingBag,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerProductQuery {
  id: number;
  product_name?: string | null;
  product_slug?: string | null;
  question: string;
  reply?: string | null;
  created_at?: string;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerProductQueriesPage() {
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("grid");
  const [filter, setFilter] = useState<"all" | "answered" | "pending">("all");
  const [search, setSearch] = useState("");

  const { data: queries = [], isLoading } = useQuery({
    queryKey: ["customer-product-queries"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerProductQuery[]>>("/customer/queries");
      return r.data.data || [];
    },
  });

  const answeredCount = queries.filter((q) => Boolean(q.reply?.trim())).length;
  const pendingCount = queries.length - answeredCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queries.filter((item) => {
      const isAnswered = Boolean(item.reply?.trim());
      if (filter === "answered" && !isAnswered) return false;
      if (filter === "pending" && isAnswered) return false;
      if (
        q &&
        !(item.product_name || "").toLowerCase().includes(q) &&
        !item.question.toLowerCase().includes(q) &&
        !(item.reply || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [queries, filter, search]);

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Product Q&A")}
        subtitle={tr("Track every pre-purchase product question you asked and view seller or store replies.")}
        badge={`${queries.length} ${tr("Questions")}`}
        actions={
          <Link
            href="/search"
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black active:scale-[0.98]"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> {tr("Browse Products")}
          </Link>
        }
      />

      <StatStrip
        items={[
          { label: tr("Total Questions"), value: queries.length },
          { label: tr("Answered"), value: answeredCount, tone: "success" },
          {
            label: tr("Awaiting Reply"),
            value: pendingCount,
            tone: pendingCount > 0 ? "warning" : "default",
          },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search questions, answers, or product...")}
              className={`ps-9 ${fieldCls}`}
            />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
            {(["all", "answered", "pending"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                  filter === st
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {tr(st)}
              </button>
            ))}
          </div>
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<HelpCircle className="h-10 w-10" />}
            title={tr("No product questions yet")}
            description={tr("Ask a question on any product detail page and track official replies right here.")}
            action={
              <Link href="/search" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Explore Storefront")}
              </Link>
            }
          />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const answered = Boolean(item.reply?.trim());
            return (
              <div
                key={item.id}
                className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={item.product_slug ? `/product/${item.product_slug}` : "/search"}
                      className="inline-flex items-center gap-1.5 text-sm font-black text-[var(--admin-ink)] hover:underline"
                    >
                      <MessageCircleQuestion className="h-4 w-4 shrink-0 text-[var(--admin-muted)]" />
                      <span className="line-clamp-1">{item.product_name || tr("Storefront Product")}</span>
                    </Link>
                    <Badge tone={answered ? "success" : "warning"}>
                      {answered ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> {tr("Answered")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {tr("Pending")}
                        </span>
                      )}
                    </Badge>
                  </div>

                  <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                      {tr("Your Question")}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--admin-ink)]">
                      {item.question}
                    </p>
                  </div>

                  {answered ? (
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600">
                        {tr("Official Reply")}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--admin-ink)]">
                        {item.reply}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] italic text-[var(--admin-muted)]">
                      {tr("Waiting for the seller or store specialist to answer...")}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--admin-line)] pt-3 text-[10px] text-[var(--admin-muted)]">
                  <span>{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</span>
                  {item.product_slug && (
                    <Link
                      href={`/product/${item.product_slug}`}
                      className="inline-flex items-center gap-1 font-bold text-[var(--admin-ink)] hover:underline"
                    >
                      {tr("View Product")} <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Product")}</th>
                <th className="px-4 py-3 text-start">{tr("Question")}</th>
                <th className="px-4 py-3 text-start">{tr("Reply")}</th>
                <th className="px-4 py-3 text-end">{tr("Status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((item) => {
                const answered = Boolean(item.reply?.trim());
                return (
                  <tr key={item.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                    <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">
                      <Link
                        href={item.product_slug ? `/product/${item.product_slug}` : "/search"}
                        className="hover:underline"
                      >
                        {item.product_name || tr("Product")}
                      </Link>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[var(--admin-ink)]">{item.question}</td>
                    <td className="max-w-xs px-4 py-3 text-[var(--admin-muted)]">
                      {item.reply || tr("Awaiting response")}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <Badge tone={answered ? "success" : "warning"}>
                        {answered ? tr("Answered") : tr("Pending")}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
