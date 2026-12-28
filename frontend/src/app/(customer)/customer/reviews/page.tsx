"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Edit3, ExternalLink, Search, Star } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerReview {
  id: number;
  product_id: number;
  product_name?: string;
  product_slug?: string;
  thumbnail?: string | null;
  rating: number;
  comment: string;
  status?: boolean;
  created_at: string;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerReviewsPage() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("grid");
  const [search, setSearch] = useState("");
  const [starFilter, setStarFilter] = useState<number>(0);

  const [editing, setEditing] = useState<CustomerReview | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["customer-reviews"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerReview[]>>("/customer/reviews");
      return r.data.data || [];
    },
  });

  const distribution = useMemo(() => {
    const counts = [5, 4, 3, 2, 1].map((s) => ({
      star: s,
      count: reviews.filter((r) => Number(r.rating) === s).length,
    }));
    const avg =
      reviews.length > 0
        ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
        : "0.0";
    return { counts, avg };
  }, [reviews]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (starFilter > 0 && Number(r.rating) !== starFilter) return false;
      if (
        q &&
        !(r.product_name || "").toLowerCase().includes(q) &&
        !(r.comment || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reviews, search, starFilter]);

  const openEdit = (r: CustomerReview) => {
    setEditing(r);
    setEditRating(Math.min(5, Math.max(1, Number(r.rating) || 5)));
    setEditComment(r.comment || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const ok = await confirmAction({
      title: tr("Update your product review?"),
      text: `${editing.product_name || tr("Product")} · ${editRating}★`,
      confirmButtonText: tr("Save Review"),
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const r = await apiClient.post("/customer/reviews", {
        product_id: editing.product_id,
        rating: editRating,
        comment: editComment.trim(),
      });
      await notifySuccess(r.data.message || tr("Review updated successfully"));
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["customer-reviews"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("My Product Reviews")}
        subtitle={tr("Manage your ratings and verified purchase feedback across the storefront.")}
        badge={`${reviews.length} ${tr("Reviews")} · ★ ${distribution.avg}`}
      />

      {/* Rating Breakdown Card */}
      <div className="admin-card grid gap-6 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 md:grid-cols-12">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-5 text-center md:col-span-4">
          <span className="text-[10px] font-black uppercase tracking-widest text-[var(--admin-muted)]">
            {tr("Your Average Rating")}
          </span>
          <span className="mt-1 text-4xl font-black tabular-nums text-[var(--admin-ink)]">
            {distribution.avg}
          </span>
          <div className="mt-2 flex items-center gap-1 text-amber-400">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`h-4 w-4 ${
                  n <= Math.round(Number(distribution.avg)) ? "fill-current" : "opacity-30"
                }`}
              />
            ))}
          </div>
          <span className="mt-1.5 text-[11px] font-bold text-[var(--admin-muted)]">
            {tr("Across {count} verified reviews", { count: reviews.length })}
          </span>
        </div>

        <div className="flex flex-col justify-center space-y-2 md:col-span-8">
          {distribution.counts.map((row) => {
            const pct = reviews.length > 0 ? Math.round((row.count / reviews.length) * 100) : 0;
            const active = starFilter === row.star;
            return (
              <button
                key={row.star}
                type="button"
                onClick={() => setStarFilter(active ? 0 : row.star)}
                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-xs transition cursor-pointer ${
                  active ? "bg-[var(--admin-accent-soft)]" : "hover:bg-[var(--admin-bg)]"
                }`}
              >
                <span className="w-12 text-start font-black text-[var(--admin-ink)]">
                  {row.star} ★
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--admin-bg)]">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-14 text-end font-mono text-[11px] font-bold text-[var(--admin-muted)]">
                  {row.count} ({pct}%)
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search reviews or product...")}
              className={`ps-9 ${fieldCls}`}
            />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
            {[0, 5, 4, 3, 2, 1].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStarFilter(s)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  starFilter === s
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {s === 0 ? tr("All") : `${s}★`}
              </button>
            ))}
          </div>
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Star className="h-10 w-10" />}
            title={tr("No product reviews found")}
            description={tr("After purchasing products, share your review directly on the product page.")}
          />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:border-[var(--admin-accent-border)]"
            >
              <div>
                <div className="flex items-start gap-3">
                  {r.thumbnail && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={r.thumbnail}
                      alt={r.product_name || ""}
                      className="h-12 w-12 shrink-0 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] object-contain p-1"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/product/${r.product_slug || ""}`}
                      className="line-clamp-1 text-sm font-black text-[var(--admin-ink)] hover:underline"
                    >
                      {r.product_name || tr("Product")}
                    </Link>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="flex gap-0.5 text-amber-400">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${i <= r.rating ? "fill-current" : "opacity-25"}`}
                          />
                        ))}
                      </div>
                      <Badge tone={r.status !== false ? "success" : "warning"}>
                        <CheckCircle2 className="me-1 h-2.5 w-2.5" />
                        {r.status !== false ? tr("Published") : tr("Under Review")}
                      </Badge>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[var(--admin-ink)]">{r.comment}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--admin-line)] pt-3">
                <span className="text-[10px] text-[var(--admin-muted)]">
                  {r.created_at ? new Date(r.created_at).toLocaleDateString() : ""}
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)] cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" /> {tr("Edit")}
                  </button>
                  {r.product_slug && (
                    <Link
                      href={`/product/${r.product_slug}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)]"
                    >
                      <ExternalLink className="h-3 w-3" /> {tr("Product")}
                    </Link>
                  )}
                </div>
              </div>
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
                <th className="px-4 py-3 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((r) => (
                <tr key={r.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">
                    <Link href={`/product/${r.product_slug || ""}`} className="hover:underline">
                      {r.product_name || tr("Product")}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-black text-amber-500">★ {r.rating} / 5</td>
                  <td className="max-w-md px-4 py-3 text-[var(--admin-ink)]">{r.comment}</td>
                  <td className="px-4 py-3 text-end">
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" /> {tr("Edit")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminWorkspaceModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={tr("Edit Product Review")}
        subtitle={editing?.product_name || tr("Update your rating and written review")}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="edit-review-form"
              disabled={saving}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              {saving ? tr("Saving...") : tr("Update Review")}
            </button>
          </>
        }
      >
        <form id="edit-review-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Your Star Rating")}
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setEditRating(star)}
                  className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] p-2 transition hover:scale-110 cursor-pointer"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= editRating ? "fill-amber-400 text-amber-400" : "text-[var(--admin-muted)]"
                    }`}
                  />
                </button>
              ))}
              <span className="ms-2 text-xs font-black text-[var(--admin-ink)]">{editRating} / 5</span>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Your Review Comment *")}
            </label>
            <Textarea
              required
              minLength={3}
              rows={4}
              value={editComment}
              onChange={(e) => setEditComment(e.target.value)}
              className={fieldCls}
            />
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
