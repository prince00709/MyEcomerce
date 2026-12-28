"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageSquare, Search, Send, User } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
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

interface ThreadData {
  id: number;
  title: string;
  messages: Array<{ id: number; user_id: number; user_name: string; message: string; created_at: string }>;
}

export default function SellerConversationsPage() {
  const { user } = useApp();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ["seller-conversations"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerConv[]>>("/seller/conversations")).data.data || [],
  });

  const { data: thread, isLoading: threadLoading } = useQuery({
    queryKey: ["seller-conv-thread", activeId],
    enabled: activeId !== null,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<ThreadData>>(`/seller/conversations/${activeId}/messages`)).data.data,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.title} ${c.counterpart} ${c.last_message || ""}`.toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const activeConv = conversations.find((c) => c.id === activeId) || null;

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !reply.trim()) return;
    const ok = await confirmAction({
      title: tr("Send reply to {name}?", { name: activeConv?.counterpart || tr("Customer") }),
      confirmButtonText: tr("Send Message"),
      icon: "question",
    });
    if (!ok) return;

    setSending(true);
    try {
      await apiClient.post(`/seller/conversations/${activeId}/messages`, { message: reply.trim() });
      setReply("");
      qc.invalidateQueries({ queryKey: ["seller-conv-thread", activeId] });
      qc.invalidateQueries({ queryKey: ["seller-conversations"] });
      await notifySuccess(tr("Reply sent."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={3} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Customer Inbox")}
        subtitle={tr("Respond to direct shopper inquiries about products, delivery timelines, and custom orders.")}
        badge={`${conversations.length} ${tr("threads")}`}
      />

      <StatStrip
        animate
        items={[
          { label: tr("Conversations"), value: conversations.length },
          { label: tr("Total Messages"), value: conversations.reduce((s, c) => s + c.messages_count, 0) },
        ]}
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: THREAD LIST */}
        <div className="admin-card flex flex-col rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 lg:col-span-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search buyer or topic...")}
              className="h-9 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
          </div>

          <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--admin-muted)]">
                <MessageSquare className="mx-auto mb-2 h-8 w-8 opacity-45" />
                {tr("No customer conversations yet.")}
              </div>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`w-full cursor-pointer rounded-2xl border p-3.5 text-start transition ${
                    activeId === c.id
                      ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/50"
                      : "border-[var(--admin-line)] bg-[var(--admin-bg)]/50 hover:border-[var(--admin-accent-border)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold text-[var(--admin-ink)]">{c.title}</span>
                    <span className="shrink-0 rounded-full bg-[var(--admin-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                      {c.messages_count}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[var(--admin-muted)]">
                    <User className="h-3 w-3" /> {c.counterpart}
                  </p>
                  {c.last_message && (
                    <p className="mt-1 line-clamp-1 text-[11px] text-[var(--admin-muted)]">{c.last_message}</p>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* RIGHT: CHAT PANE */}
        <div className="admin-card flex min-h-[480px] flex-col justify-between rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:col-span-8">
          {!activeId ? (
            <div className="my-auto py-16 text-center">
              <MessageSquare className="mx-auto h-10 w-10 text-[var(--admin-muted)] opacity-45" />
              <p className="mt-2.5 text-sm font-bold text-[var(--admin-ink)]">{tr("Select a conversation")}</p>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">{tr("Choose a buyer message on the left to view the full thread and reply.")}</p>
            </div>
          ) : threadLoading ? (
            <div className="my-auto py-16 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-[var(--admin-muted)]" />
            </div>
          ) : (
            <>
              <div className="border-b border-[var(--admin-line)] pb-3.5">
                <h2 className="text-sm font-black text-[var(--admin-ink)]">{thread?.title}</h2>
                <p className="text-[11px] text-[var(--admin-muted)]">{activeConv?.counterpart} · {activeConv?.updated_at}</p>
              </div>

              <div className="my-4 max-h-[360px] flex-1 space-y-2.5 overflow-y-auto pr-1">
                {(thread?.messages || []).map((m) => {
                  const mine = user && m.user_id === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-3 text-xs ${
                          mine
                            ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                            : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 text-[10px] font-bold opacity-70">
                          <span>{m.user_name}</span>
                          <span>{m.created_at}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap leading-relaxed">{m.message}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-[var(--admin-line)] pt-3.5">
                <textarea
                  rows={2}
                  required
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder={tr("Write your reply to the customer...")}
                  className="flex-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
                />
                <button
                  type="submit"
                  disabled={sending || !reply.trim()}
                  className="admin-accent-btn inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-45"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {tr("Send")}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
