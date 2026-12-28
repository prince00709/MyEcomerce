"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageSquare, Send, Store, User } from "lucide-react";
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
  is_mine?: boolean;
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
      (
        await apiClient.get<
          ApiResponse<{ title?: string; messages?: ConvMessage[] } | ConvMessage[]>
        >(`/customer/conversations/${params.id}/messages`)
      ).data.data,
  });

  const messages: ConvMessage[] = Array.isArray(data) ? data : data?.messages || [];
  const title = (!Array.isArray(data) && data?.title) || tr("Conversation #{id}", { id: params.id });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      await apiClient.post(`/customer/conversations/${params.id}/messages`, {
        message: message.trim(),
      });
      setMessage("");
      await notifySuccess(tr("Message sent"));
      qc.invalidateQueries({ queryKey: ["customer-conv", params.id] });
      qc.invalidateQueries({ queryKey: ["customer-conversations"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={2} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={title}
        subtitle={tr("Direct seller conversation thread")}
        badge={`${messages.length} ${tr("Messages")}`}
        actions={
          <Link
            href="/customer/conversations"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to Inbox")}
          </Link>
        }
      />

      <div className="admin-card space-y-3.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 min-h-[320px]">
        {messages.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--admin-muted)]">
            <MessageSquare className="mx-auto mb-2 h-8 w-8 opacity-40" />
            {tr("No messages yet. Start the conversation below.")}
          </div>
        ) : (
          messages.map((m) => {
            const isMine =
              typeof m.is_mine === "boolean"
                ? m.is_mine
                : Boolean(user && Number(m.user_id) === Number(user.id));
            return (
              <div key={m.id} className={`flex gap-2.5 ${isMine ? "justify-end" : "justify-start"}`}>
                {!isMine && (
                  <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]">
                    <Store className="h-4 w-4" />
                  </span>
                )}
                <div
                  className={`max-w-[82%] rounded-2xl border p-3.5 text-xs ${
                    isMine
                      ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                      : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[10px] font-bold text-[var(--admin-muted)]">
                    <span className="text-[var(--admin-ink)]">
                      {m.user_name || (isMine ? tr("You") : tr("Seller"))}
                    </span>
                    <span>{m.created_at ? new Date(m.created_at).toLocaleString() : ""}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{m.message}</p>
                </div>
                {isMine && (
                  <span className="admin-accent-badge mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="admin-card flex flex-col gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <Textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={tr("Write a reply to the seller...")}
            className="border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)]"
          />
          <p className="mt-1 text-end text-[10px] text-[var(--admin-muted)]">
            {message.length} / 2000
          </p>
        </div>
        <button
          type="submit"
          disabled={sending || !message.trim()}
          className="admin-accent-btn inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-5 text-xs font-black cursor-pointer active:scale-[0.98] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" /> {sending ? tr("Sending...") : tr("Send")}
        </button>
      </form>
    </div>
  );
}
