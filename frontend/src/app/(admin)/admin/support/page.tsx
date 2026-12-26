"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, Send } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Input } from "@/components/ui/primitives";
import { AdminPageHeader, AdminQueryError, StatStrip } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SupportPayload {
  tickets: Array<{ id: number; code: string; user_name: string; subject: string; details: string; status: string; replies_count: number; created_at: string }>;
  conversations: Array<{ id: number; title: string; sender: string; receiver: string; messages_count: number; created_at: string }>;
  queries: Array<{ id: number; product_name: string; customer_name: string; question: string; reply: string | null; created_at: string }>;
}

export default function AdminSupportPage() {
  const qc = useQueryClient();
  const [ticketReplies, setTicketReplies] = useState<Record<number, string>>({});
  const [queryReplies, setQueryReplies] = useState<Record<number, string>>({});

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-support"],
    queryFn: async () => (await apiClient.get<ApiResponse<SupportPayload>>("/admin/support")).data.data,
  });

  if (isLoading) return <TableSkeleton rows={6} cols={4} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load support")}
        message={getApiErrorMessage(error, tr("Support tickets did not load. Retry to fetch the current queue."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tr("Support Tickets, Conversations & Product Q&A")}
        subtitle={tr("Respond to customer tickets and product questions.")}
        badge={(data?.tickets?.length || 0) + (data?.queries?.length || 0)}
      />
      <StatStrip
        animate
        items={[
          { label: tr("Support Tickets"), value: data?.tickets?.length || 0 },
          { label: tr("Conversations"), value: data?.conversations?.length || 0 },
          { label: tr("Product Queries"), value: data?.queries?.length || 0 },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
          <h2 className="text-sm font-extrabold">{tr("Support Tickets (")}{data?.tickets?.length || 0})</h2>
          {!data?.tickets?.length ? (
            <p className="text-xs text-[var(--sg-muted)]">{tr("No support tickets.")}</p>
          ) : (
            data.tickets.map((t) => (
              <div key={t.id} className="rounded-xl border border-[var(--sg-border)] p-4 space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span>#{t.code} — {t.subject} ({t.user_name})</span>
                  <Badge tone={t.status === "solved" ? "success" : "warning"}>{t.status}</Badge>
                </div>
                <p className="text-xs text-[var(--sg-muted)]">{t.details}</p>
                <div className="flex gap-2 pt-1">
                  <Input
                    value={ticketReplies[t.id] || ""}
                    onChange={(e) => setTicketReplies((p) => ({ ...p, [t.id]: e.target.value }))}
                    placeholder={tr("Reply to ticket...")}
                    className="h-8 text-xs"
                  />
                  <Button
                    size="sm"
                    onClick={async () => {
                      if (!ticketReplies[t.id]?.trim()) return;
                      try {
                        await apiClient.post(`/admin/support/tickets/${t.id}/reply`, { reply: ticketReplies[t.id], status: "solved" });
                        setTicketReplies((p) => ({ ...p, [t.id]: "" }));
                        notify.success(tr("Ticket replied & marked solved."));
                        qc.invalidateQueries({ queryKey: ["admin-support"] });
                      } catch (err) {
                        notify.error(getApiErrorMessage(err));
                      }
                    }}
                  >
                    <Send className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
          <h2 className="text-sm font-extrabold">{tr("Product Queries (")}{data?.queries?.length || 0})</h2>
          {!data?.queries?.length ? (
            <p className="text-xs text-[var(--sg-muted)]">{tr("No product questions yet.")}</p>
          ) : (
            data.queries.map((q) => (
              <div key={q.id} className="rounded-xl border border-[var(--sg-border)] p-4 space-y-2 text-xs">
                <div className="font-bold">{q.product_name} — <span className="text-[var(--sg-muted)]">{q.customer_name}</span></div>
                <p className="font-semibold">Q: {q.question}</p>
                {q.reply && <p className="text-emerald-700">A: {q.reply}</p>}
                <div className="flex gap-2">
                  <Input
                    value={queryReplies[q.id] || ""}
                    onChange={(e) => setQueryReplies((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder={tr("Answer question...")}
                    className="h-8 text-xs"
                  />
                  <Button
                    size="sm"
                    onClick={async () => {
                      if (!queryReplies[q.id]?.trim()) return;
                      await apiClient.post(`/admin/support/queries/${q.id}/reply`, { reply: queryReplies[q.id] });
                      setQueryReplies((p) => ({ ...p, [q.id]: "" }));
                      notify.success(tr("Answer published."));
                      qc.invalidateQueries({ queryKey: ["admin-support"] });
                    }}
                  >
                    {tr("Reply")}</Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
