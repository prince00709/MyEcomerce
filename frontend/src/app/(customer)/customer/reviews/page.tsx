"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Search, Star } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { EmptyState, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerReview {
  id: number;
  product_name?: string;
  product_slug?: string;
  rating: number;
  comment: string;
  created_at: string;
}

export default function CustomerReviewsPage() {
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("grid");
  const [search, setSearch] = useState("");

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["customer-reviews"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerReview[]>>("/customer/reviews");
      return r.data.data || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter(
      (r) => !q || (r.product_name || "").toLowerCase().includes(q) || (r.comment || "").toLowerCase().includes(q)
    );
  }, [reviews, search]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return "0.0";
    return (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1);
  }, [reviews]);

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("My Product Reviews")}
        subtitle={tr("Your published ratings and verified purchase feedback across the storefront.")}
        badge={`${reviews.length} ${tr("Reviews")} · ★ ${avgRating}`}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search reviews or product...")}
            className="border-[var(--admin-line)] bg-[var(--admin-raised)] ps-9 text-[var(--admin-ink)]"
          />
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState icon={<Star className="h-10 w-10" />} title={tr("You haven't reviewed any products yet")} />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((r) => (
            <div key={r.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/product/${r.product_slug || ""}`} className="text-sm font-black text-[var(--admin-ink)] hover:underline">
                  {r.product_name || tr("Product")}
                </Link>
                <div className="flex shrink-0 gap-0.5 text-amber-400">
                  {Array.from({ length: Math.min(5, Math.max(0, r.rating)) }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[var(--admin-ink)]">{r.comment}</p>
              <p className="mt-3 text-[10px] text-[var(--admin-muted)]">{r.created_at}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Product")}</th>
                <th className="px-4 py-3 text-start">{tr("Rating")}</th>
                <th className="px-4 py-3 text-start">{tr("Comment")}</th>
                <th className="px-4 py-3 text-end">{tr("Date")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">
                    <Link href={`/product/${r.product_slug || ""}`} className="hover:underline">
                      {r.product_name || tr("Product")}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-black text-amber-500">★ {r.rating} / 5</td>
                  <td className="px-4 py-3 text-[var(--admin-ink)]">{r.comment}</td>
                  <td className="px-4 py-3 text-end text-[var(--admin-muted)]">{r.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
