"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import { AdminPageHeader, AdminQueryError, AdminStatusPill } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface AdminReview {
  id: number;
  product_name: string;
  customer_name: string;
  rating: number;
  comment: string;
  status: boolean;
  created_at: string;
}

export default function AdminReviewsPage() {
  const qc = useQueryClient();
  const [pendingId, setPendingId] = useState<number | null>(null);
  const { data: reviews = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: async () => (await apiClient.get<ApiResponse<AdminReview[]>>("/admin/reviews")).data.data || [],
  });

  const toggle = async (review: AdminReview) => {
    const nextPublished = !review.status;
    const ok = await confirmAction({
      title: nextPublished ? tr("Publish this review?") : tr("Hide this review?"),
      text: tr("{customer} — {product} ({rating}★)", {
        customer: review.customer_name,
        product: review.product_name,
        rating: review.rating,
      }),
      confirmButtonText: nextPublished ? tr("Publish Review") : tr("Hide Review"),
      icon: "question",
    });
    if (!ok) return;
    setPendingId(review.id);
    try {
      const r = await apiClient.post(`/admin/reviews/${review.id}/toggle`);
      await notifySuccess(r.data.message || (nextPublished ? tr("Review published.") : tr("Review hidden.")));
      qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setPendingId(null);
    }
  };

  if (isLoading) return <TableSkeleton rows={6} cols={5} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load reviews")}
        message={getApiErrorMessage(error, tr("The review list did not load. Retry to fetch the current reviews."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title={tr("Product reviews")}
        subtitle={tr("Publish or hide customer reviews before they appear on the storefront.")}
        badge={reviews.length}
      />
      <div className="overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--admin-line)] text-xs text-[var(--admin-muted)]">
              <th className="p-3.5 text-start">{tr("Product")}</th>
              <th className="p-3.5 text-start">{tr("Customer")}</th>
              <th className="p-3.5 text-start">{tr("Rating")}</th>
              <th className="p-3.5 text-start">{tr("Comment")}</th>
              <th className="p-3.5 text-start">{tr("Status")}</th>
              <th className="p-3.5 text-end">{tr("Action")}</th>
            </tr>
          </thead>
          <tbody>
            {reviews.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-xs text-[var(--admin-muted)]">
                  {tr("No product reviews yet.")}</td>
              </tr>
            ) : (
              reviews.map((r) => (
                <tr key={r.id} className="border-b border-[var(--admin-line)]">
                  <td className="p-3.5 font-bold text-[var(--admin-ink)]">{r.product_name}</td>
                  <td className="p-3.5 text-xs text-[var(--admin-ink)]">{r.customer_name}</td>
                  <td className="p-3.5 font-bold text-[var(--admin-warning)]">{r.rating} ★</td>
                  <td className="max-w-xs truncate p-3.5 text-xs text-[var(--admin-muted)]">{r.comment}</td>
                  <td className="p-3.5">
                    <AdminStatusPill tone={r.status ? "success" : "warning"}>
                      {r.status ? tr("Published") : tr("Hidden")}
                    </AdminStatusPill>
                  </td>
                  <td className="p-3.5 text-end">
                    <button
                      type="button"
                      disabled={pendingId === r.id}
                      onClick={() => void toggle(r)}
                      className="inline-flex h-8 items-center rounded-lg border border-[var(--admin-line)] px-3 text-xs font-semibold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)] hover:bg-[var(--admin-accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      {pendingId === r.id ? tr("Saving...") : r.status ? tr("Hide") : tr("Publish")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
