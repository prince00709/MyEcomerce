"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { Button, EmptyState, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerQueriesPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const [replies, setReplies] = useState<Record<number, string>>({});

  const { data: queries = [] } = useQuery({
    queryKey: ["seller-queries"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Array<{ id: number; question: string; reply?: string; product?: { name: string } }>>>("/seller/queries")).data.data || [],
  });

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold">{tr("Product Questions")}</h1>
      {queries.length === 0 ? (
        <EmptyState title={tr("No product questions yet")} />
      ) : (
        <div className="space-y-3">
          {queries.map((q) => (
            <div key={q.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 space-y-3">
              <div className="text-xs font-bold text-[var(--sg-red)]">{q.product?.name}</div>
              <div className="text-sm font-bold">{q.question}</div>
              {q.reply ? (
                <div className="rounded-lg bg-[var(--sg-surface)] p-3 text-xs">
                  <strong>{tr("Reply:")}</strong> {q.reply}
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    value={replies[q.id] || ""}
                    onChange={(e) => setReplies((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder={tr("Type answer...")}
                  />
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        const r = await apiClient.post(`/seller/queries/${q.id}/reply`, { reply: replies[q.id] });
                        notify.success(r.data.message);
                        qc.invalidateQueries({ queryKey: ["seller-queries"] });
                      } catch (err) {
                        notify.error(getApiErrorMessage(err));
                      }
                    }}
                  >
                    {tr("Reply")}</Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
