"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button } from "@/components/ui/primitives";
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
  const { data: reviews = [], isLoading } = useQuery({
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

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 text-xl font-extrabold">
        <Star className="h-5 w-5 text-[var(--sg-red)]" /> Product Reviews Moderation ({reviews.length})
      </h1>
      <div className="overflow-x-auto rounded-2xl border border-[var(--sg-border)] bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-xs text-[var(--sg-muted)]">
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
              <tr><td colSpan={6} className="p-8 text-center text-xs text-[var(--sg-muted)]">No product reviews yet.</td></tr>
            ) : (
              reviews.map((r) => (
                <tr key={r.id} className="border-b border-[var(--sg-border)]">
                  <td className="p-3.5 font-bold">{r.product_name}</td>
                  <td className="p-3.5 text-xs">{r.customer_name}</td>
                  <td className="p-3.5 font-bold text-amber-600">{r.rating} ★</td>
                  <td className="p-3.5 max-w-xs truncate text-xs">{r.comment}</td>
                  <td className="p-3.5"><Badge tone={r.status ? "success" : "warning"}>{r.status ? "Published" : "Hidden"}</Badge></td>
                  <td className="p-3.5 text-end">
                    <Button size="sm" variant="outline" onClick={() => toggle(r.id)}>
                      {r.status ? "Hide" : "Publish"}
                    </Button>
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
