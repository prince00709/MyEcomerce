"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface TicketDetail {
  id: number;
  code: string;
  subject: string;
  details: string;
  status: string;
  created_at: string;
  replies: Array<{ id: number; user_name: string; reply: string; created_at: string }>;
}

export default function CustomerSupportTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  const { data: ticket, isLoading } = useQuery({
    queryKey: ["customer-ticket", params.id],
    queryFn: async () => (await apiClient.get<ApiResponse<TicketDetail>>(`/customer/support-tickets/${params.id}`)).data.data,
  });

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setSending(true);
    try {
      await apiClient.post(`/customer/support-tickets/${params.id}/reply`, { reply });
      setReply("");
      notify.success(tr("Reply added to support ticket."));
      qc.invalidateQueries({ queryKey: ["customer-ticket", params.id] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={2} />;
  if (!ticket) return <p className="text-sm text-[var(--sg-muted)]">{tr("Ticket not found.")}</p>;

  return (
    <div className="space-y-5 max-w-3xl">
      <Link href="/customer/support-tickets" className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-red)]">
        <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to Support Tickets")}</Link>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-extrabold">#{ticket.code} — {ticket.subject}</h1>
          <Badge tone={ticket.status === "solved" ? "success" : "warning"}>{ticket.status}</Badge>
        </div>
        <p className="mt-3 text-sm text-[var(--sg-ink)] whitespace-pre-wrap">{ticket.details}</p>
        <div className="mt-2 text-[11px] text-[var(--sg-muted)]">{tr("Opened")}{" "}{ticket.created_at}</div>
      </div>

      <div className="space-y-3">
        {ticket.replies.map((r) => (
          <div key={r.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-4">
            <div className="flex justify-between text-xs font-bold text-[var(--sg-muted)]">
              <span>{r.user_name}</span>
              <span>{r.created_at}</span>
            </div>
            <p className="mt-2 text-sm text-[var(--sg-ink)]">{r.reply}</p>
          </div>
        ))}
      </div>

      <form onSubmit={handleReply} className="space-y-3 rounded-2xl border border-[var(--sg-border)] bg-white p-5">
        <Textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={tr("Write a follow-up reply...")} required />
        <Button type="submit" disabled={sending}>
          <Send className="h-4 w-4" />
          <span>{sending ? tr("Sending...") : tr("Post Reply")}</span>
        </Button>
      </form>
    </div>
  );
}
