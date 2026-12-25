"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Award } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerClubPointsPage() {
  const { isArabic } = useApp();
  const { data: points = [], isLoading } = useQuery({
    queryKey: ["customer-club-points"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; points: number; convert_status: number; created_at: string }>>>("/customer/club-points");
      return r.data.data || [];
    },
  });

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
        {isArabic ? "نقاط الولاء والمكافآت" : "Club Points & Rewards"}
      </h1>
      {points.length === 0 ? (
        <EmptyState icon={<Award className="h-10 w-10" />} title={isArabic ? "لا توجد نقاط ولاء بعد" : "No club points earned yet"} />
      ) : (
        <div className="space-y-3">
          {points.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="font-bold">{p.points} pts</div>
              <span className="text-xs text-[var(--sg-muted)]">{p.convert_status ? "Converted" : "Available"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
