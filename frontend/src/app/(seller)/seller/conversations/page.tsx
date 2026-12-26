"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Send } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerConv {
  id: number;
  title: string;
  counterpart: string;
  messages_count: number;
  last_message: string | null;
  updated_at: string;
}

export default function SellerConversationsPage() {
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<number | null>(null);
  const [reply, setReply] = useState("");

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ["seller-conversations"],
    queryFn: async () => (await apiClient.get<ApiResponse<SellerConv[]>>("/seller/conversations")).data.data || [],
  });

  const { data: thread } = useQuery({
    queryKey: ["seller-conv-thread", activeId],
    enabled: activeId !== null,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ title: string; messages: Array<{ id: number; user_name: string; message: string; created_at: string }> }>>(`/seller/conversations/${activeId}/messages`)).data.data,
  });

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !reply.trim()) return;
    try {
      await apiClient.post(`/seller/conversations/${activeId}/messages`, { message: reply });
      setReply("");
      notify.success(tr("Reply sent."));
      qc.invalidateQueries({ queryKey: ["seller-conv-thread", activeId] });
      qc.invalidateQueries({ queryKey: ["seller-conversations"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={3} />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold">{tr("Customer Conversations")}</h1>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-2 rounded-2xl border border-[var(--sg-border)] bg-white p-4 lg:col-span-5">
          {conversations.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--sg-muted)]">
              <MessageSquare className="mx-auto mb-2 h-8 w-8" />
              {tr("No customer conversations yet.")}</div>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`w-full rounded-xl border p-3 text-start transition cursor-pointer ${
                  activeId === c.id ? "border-[var(--sg-red)] bg-red-50/40" : "border-[var(--sg-border)] hover:bg-[var(--sg-surface)]"
                }`}
              >
                <div className="flex justify-between text-xs font-extrabold">
                  <span className="truncate">{c.title}</span>
                  <span className="text-[10px] text-[var(--sg-muted)]">{c.messages_count}</span>
                </div>
                <div className="mt-1 truncate text-xs text-[var(--sg-muted)]">{c.counterpart}: {c.last_message}</div>
              </button>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 lg:col-span-7">
          {!activeId ? (
            <p className="py-16 text-center text-xs text-[var(--sg-muted)]">{tr("Select a conversation on the left to view messages and reply.")}</p>
          ) : (
            <div className="space-y-4">
              <h2 className="border-b border-[var(--sg-border)] pb-3 text-sm font-extrabold">{thread?.title}</h2>
              <div className="max-h-80 space-y-2.5 overflow-y-auto">
                {(thread?.messages || []).map((m) => (
                  <div key={m.id} className="rounded-xl bg-[var(--sg-surface)] p-3 text-xs">
                    <div className="flex justify-between font-bold text-[var(--sg-muted)]">
                      <span>{m.user_name}</span>
                      <span>{m.created_at}</span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--sg-ink)]">{m.message}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={sendMessage} className="flex gap-2">
                <Textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={tr("Type your reply...")} className="flex-1" />
                <Button type="submit"><Send className="h-4 w-4" /></Button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
