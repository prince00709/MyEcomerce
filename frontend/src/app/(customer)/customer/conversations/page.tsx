"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerConversationsPage() {
  const { isArabic } = useApp();
  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ["customer-conversations"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; title: string; created_at: string }>>>("/customer/conversations");
      return r.data.data || [];
    },
  });

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
        {isArabic ? "المحادثات مع البائعين" : "Seller Conversations"}
      </h1>
      {conversations.length === 0 ? (
        <EmptyState icon={<MessageSquare className="h-10 w-10" />} title={isArabic ? "لا توجد محادثات حالياً" : "No conversations yet"} />
      ) : (
        <div className="space-y-3">
          {conversations.map((c) => (
            <div key={c.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="font-bold text-[var(--sg-ink)]">{c.title}</div>
              <div className="mt-1 text-xs text-[var(--sg-muted)]">{c.created_at}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
