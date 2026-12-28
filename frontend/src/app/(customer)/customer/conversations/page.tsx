"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Clock, MessageSquare, Plus, Search, Send, Store } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { EmptyState, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerConversation {
  id: number;
  title: string;
  other_party?: string | null;
  last_message?: string | null;
  updated_at?: string;
  created_at?: string;
}

interface FollowedShopOption {
  id: number;
  user_id?: number;
  name: string;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerConversationsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [receiverId, setReceiverId] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ["customer-conversations"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerConversation[]>>("/customer/conversations");
      return r.data.data || [];
    },
  });

  const { data: followedShops = [] } = useQuery({
    queryKey: ["customer-followed-sellers"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<FollowedShopOption[]>>("/customer/followed-sellers")).data.data || [],
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter(
      (c) =>
        !q ||
        c.title.toLowerCase().includes(q) ||
        (c.other_party || "").toLowerCase().includes(q) ||
        (c.last_message || "").toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const uniqueParties = useMemo(
    () => new Set(conversations.map((c) => c.other_party).filter(Boolean)).size,
    [conversations]
  );

  const handleStartConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiverId) {
      await notifyError(tr("Please choose a seller to message."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Start new seller conversation?"),
      text: title,
      confirmButtonText: tr("Send Message"),
      icon: "question",
    });
    if (!ok) return;
    setSending(true);
    try {
      const r = await apiClient.post<ApiResponse<{ id?: number }>>("/customer/conversations", {
        receiver_id: Number(receiverId),
        title: title.trim(),
        message: message.trim(),
      });
      await notifySuccess(tr("Conversation started"));
      setModalOpen(false);
      setTitle("");
      setMessage("");
      setReceiverId("");
      qc.invalidateQueries({ queryKey: ["customer-conversations"] });
      if (r.data?.data?.id) {
        router.push(`/customer/conversations/${r.data.data.id}`);
      }
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} />;

  const shopsWithUser = followedShops.filter((s) => Boolean(s.user_id));

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Seller Inbox")}
        subtitle={tr("Direct pre-sale and order conversations with verified storefront sellers.")}
        badge={`${conversations.length} ${tr("Threads")}`}
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black cursor-pointer active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> {tr("New Message")}
          </button>
        }
      />

      <StatStrip
        items={[
          { label: tr("Total Threads"), value: conversations.length },
          { label: tr("Active Sellers"), value: uniqueParties, tone: "success" },
          { label: tr("Followed Shops Ready"), value: shopsWithUser.length },
        ]}
      />

      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search by subject, seller name, or message preview...")}
            className={`ps-9 ${fieldCls}`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<MessageSquare className="h-10 w-10" />}
            title={tr("No seller conversations yet")}
            description={tr("Start a message thread with any followed seller or directly from a product page.")}
            action={
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> {tr("Message a Seller")}
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const initials = (c.other_party || c.title || "S").slice(0, 2).toUpperCase();
            const ts = c.updated_at || c.created_at;
            return (
              <Link
                key={c.id}
                href={`/customer/conversations/${c.id}`}
                className="admin-card group flex items-center justify-between gap-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)]/35"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="admin-accent-badge flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-black">
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-black text-[var(--admin-ink)]">{c.title}</p>
                      {c.other_party && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                          <Store className="h-2.5 w-2.5" /> {c.other_party}
                        </span>
                      )}
                    </div>
                    {c.last_message && (
                      <p className="mt-1 truncate text-xs text-[var(--admin-muted)]">
                        {c.last_message}
                      </p>
                    )}
                    {ts && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-[var(--admin-muted)]">
                        <Clock className="h-3 w-3" /> {new Date(ts).toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-1.5 text-xs font-bold text-[var(--admin-ink)] transition group-hover:border-[var(--admin-accent-border)]">
                  {tr("Open")} <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      )}

      <AdminWorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={tr("Start Seller Conversation")}
        subtitle={tr("Message one of your followed shops directly.")}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="new-conv-form"
              disabled={sending || shopsWithUser.length === 0}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" /> {sending ? tr("Sending...") : tr("Send Message")}
            </button>
          </>
        }
      >
        {shopsWithUser.length === 0 ? (
          <div className="space-y-3 py-6 text-center text-xs text-[var(--admin-muted)]">
            <Store className="mx-auto h-9 w-9 opacity-45" />
            <p className="font-bold text-[var(--admin-ink)]">
              {tr("Follow a shop first to start a direct chat from here.")}
            </p>
            <Link href="/sellers" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
              {tr("Browse Sellers")}
            </Link>
          </div>
        ) : (
          <form id="new-conv-form" onSubmit={handleStartConversation} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Select Seller *")}
              </label>
              <Select
                required
                value={receiverId}
                onChange={(e) => setReceiverId(e.target.value)}
                className={fieldCls}
              >
                <option value="">{tr("Choose a followed shop...")}</option>
                {shopsWithUser.map((s) => (
                  <option key={s.id} value={String(s.user_id)}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Subject *")}</label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tr("e.g. Question about sizing or express delivery")}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Message *")}</label>
              <Textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={tr("Write your message to the seller...")}
                className={fieldCls}
              />
            </div>
          </form>
        )}
      </AdminWorkspaceModal>
    </div>
  );
}
