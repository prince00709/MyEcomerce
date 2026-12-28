"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageSquare, Send } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface ConvMessage {
  id: number;
  user_id: number;
  user_name?: string;
  message: string;
  created_at: string;
}

export default function CustomerConversationDetailPage() {
  const params = useParams<{ id: string }>();
  const { user } = useApp();
  const qc = useQueryClient();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-conv", params.id],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ title?: string; messages?: ConvMessage[] } | ConvMessage[]>>(`/customer/conversations/${params.id}/messages`)).data.data,
  });

  const messages: ConvMessage[] = Array.isArray(data) ? data : data?.messages || [];
  const title = (!Array.isArray(data) && data?.title) || tr("Conversation #{id}", { id: params.id });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      await apiClient.post(`/customer/conversations/${params.id}/messages`, { message });
      setMessage("");
      await notifySuccess(tr("Message sent"));
      qc.invalidateQueries({ queryKey: ["customer-conv", params.id] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={2} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={title}
        subtitle={tr("Direct seller conversation thread")}
        badge={`${messages.length} ${tr("Messages")}`}
        actions={
          <Link
            href="/customer/conversations"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-2 text-xs font-bold text-[var(--admin-ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {tr("All Conversations")}
          </Link>
        }
      />

      <div className="admin-card space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
        {messages.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--admin-muted)]">
            <MessageSquare className="mx-auto mb-2 h-8 w-8 opacity-40" />
            {tr("No messages yet. Start the conversation below.")}
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user && Number(m.user_id) === Number(user.id);
            return (
              <div key={m.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[82%] rounded-2xl border p-3.5 text-xs ${
                    isMine
                      ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                      : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[10px] font-bold text-[var(--admin-muted)]">
                    <span>{m.user_name || (isMine ? tr("You") : tr("Seller"))}</span>
                    <span>{m.created_at}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{m.message}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="admin-card flex flex-col gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:flex-row sm:items-end"
      >
        <Textarea
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={tr("Write your message...")}
          className="flex-1 border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)]"
        />
        <button
          type="submit"
          disabled={sending}
          className="admin-accent-btn inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-5 text-xs font-black cursor-pointer disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" /> {sending ? tr("Sending...") : tr("Send")}
        </button>
      </form>
    </div>
  );
}
