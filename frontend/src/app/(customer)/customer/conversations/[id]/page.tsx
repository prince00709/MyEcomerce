"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Textarea } from "@/components/ui/primitives";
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
  const qc = useQueryClient();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["customer-conv", params.id],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ title?: string; messages?: ConvMessage[] } | ConvMessage[]>>(`/customer/conversations/${params.id}/messages`)).data.data,
  });

  const messages: ConvMessage[] = Array.isArray(data) ? data : data?.messages || [];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      await apiClient.post(`/customer/conversations/${params.id}/messages`, { message });
      setMessage("");
      notify.success(tr("Message sent."));
      qc.invalidateQueries({ queryKey: ["customer-conv", params.id] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={2} />;

  return (
    <div className="space-y-5 max-w-3xl">
      <Link href="/customer/conversations" className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-red)]">
        <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to Conversations")}</Link>
      <h1 className="text-xl font-extrabold">{(!Array.isArray(data) && data?.title) || tr("Conversation #{id}", { id: params.id })}</h1>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 space-y-3">
        {messages.length === 0 ? (
          <p className="text-xs text-[var(--sg-muted)]">{tr("No messages yet.")}</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="rounded-xl bg-[var(--sg-surface)] p-3.5">
              <div className="flex justify-between text-[11px] font-bold text-[var(--sg-muted)]">
                <span>{m.user_name || tr("Participant")}</span>
                <span>{m.created_at}</span>
              </div>
              <p className="mt-1 text-sm text-[var(--sg-ink)]">{m.message}</p>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <Textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={tr("Type your message...")} className="flex-1" />
        <Button type="submit" disabled={sending}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
