"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { AdminPageHeader, AdminQueryError, AdminStatusPill } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";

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
  const { data: reviews = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: async () => (await apiClient.get<ApiResponse<AdminReview[]>>("/admin/reviews")).data.data || [],
  });

  const toggle = async (id: number) => {
    try {
      const r = await apiClient.post(`/admin/reviews/${id}/toggle`);
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={6} cols={5} />;
  if (isError) {
    return (
      <AdminQueryError
        title="Could not load reviews"
        message={getApiErrorMessage(error, "The review list did not load. Retry to fetch the current reviews.")}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title="Product reviews"
        subtitle="Publish or hide customer reviews before they appear on the storefront."
        badge={reviews.length}
      />
      <div className="overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--admin-line)] text-xs text-[var(--admin-muted)]">
              <th className="p-3.5 text-start">Product</th>
              <th className="p-3.5 text-start">Customer</th>
              <th className="p-3.5 text-start">Rating</th>
              <th className="p-3.5 text-start">Comment</th>
              <th className="p-3.5 text-start">Status</th>
              <th className="p-3.5 text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            {reviews.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-xs text-[var(--admin-muted)]">
                  No product reviews yet.
                </td>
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
                      {r.status ? "Published" : "Hidden"}
                    </AdminStatusPill>
                  </td>
                  <td className="p-3.5 text-end">
                    <button
                      type="button"
                      onClick={() => void toggle(r.id)}
                      className="inline-flex h-8 items-center rounded-lg border border-[var(--admin-line)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
                    >
                      {r.status ? "Hide" : "Publish"}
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
