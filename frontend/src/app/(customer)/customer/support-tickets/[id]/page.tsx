"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Headphones, Send, User } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface TicketDetail {
  id: number;
  code: string;
  subject: string;
  details: string;
  status: string;
  created_at: string;
  replies: Array<{ id: number; user_id?: number; user_name: string; reply: string; created_at: string }>;
}

export default function CustomerSupportTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const { user } = useApp();
  const qc = useQueryClient();
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  const { data: ticket, isLoading } = useQuery({
    queryKey: ["customer-ticket", params.id],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<TicketDetail>>(`/customer/support-tickets/${params.id}`)).data
        .data,
  });

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    const ok = await confirmAction({
      title: tr("Post reply to ticket #{code}?", { code: ticket?.code || params.id }),
      confirmButtonText: tr("Send Reply"),
      icon: "question",
    });
    if (!ok) return;
    setSending(true);
    try {
      await apiClient.post(`/customer/support-tickets/${params.id}/reply`, { reply: reply.trim() });
      setReply("");
      await notifySuccess(tr("Reply added to support ticket"));
      qc.invalidateQueries({ queryKey: ["customer-ticket", params.id] });
      qc.invalidateQueries({ queryKey: ["customer-tickets"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={2} />;
  if (!ticket) return <p className="text-sm text-[var(--admin-muted)]">{tr("Ticket not found.")}</p>;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={`#${ticket.code} — ${ticket.subject}`}
        subtitle={`${tr("Opened")} ${ticket.created_at}`}
        badge={ticket.status}
        actions={
          <Link
            href="/customer/support-tickets"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {tr("All Tickets")}
          </Link>
        }
      />

      <div className="admin-card rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/50 p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
            {tr("Original Request")}
          </span>
          <Badge tone={ticket.status === "solved" ? "success" : "warning"}>{ticket.status}</Badge>
        </div>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--admin-ink)]">
          {ticket.details}
        </p>
      </div>

      <div className="space-y-3">
        {ticket.replies.map((r) => {
          const isMe =
            (r.user_id && user && Number(r.user_id) === Number(user.id)) ||
            (user?.name && r.user_name === user.name);
          return (
            <div
              key={r.id}
              className={`admin-card rounded-2xl border p-4 ${
                isMe
                  ? "border-[var(--admin-line)] bg-[var(--admin-card)]"
                  : "border-emerald-500/25 bg-emerald-500/5"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--admin-muted)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--admin-ink)]">
                  {isMe ? (
                    <User className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
                  ) : (
                    <Headphones className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  {r.user_name}
                  {!isMe && <Badge tone="success">{tr("Support")}</Badge>}
                </span>
                <span>{r.created_at}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--admin-ink)]">
                {r.reply}
              </p>
            </div>
          );
        })}
      </div>

      <form
        onSubmit={handleReply}
        className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5"
      >
        <label className="block text-xs font-black text-[var(--admin-ink)]">
          {tr("Add a Follow-Up Reply")}
        </label>
        <Textarea
          rows={3}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder={tr("Write your follow-up message...")}
          required
          className="border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)]"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending || !reply.trim()}
            className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black cursor-pointer active:scale-[0.98] disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" /> {sending ? tr("Sending...") : tr("Post Reply")}
          </button>
        </div>
      </form>
    </div>
  );
}
