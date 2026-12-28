"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MessageSquare, Search } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { EmptyState, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerConversation {
  id: number;
  title: string;
  created_at: string;
}

export default function CustomerConversationsPage() {
  const [search, setSearch] = useState("");
  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ["customer-conversations"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerConversation[]>>("/customer/conversations");
      return r.data.data || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => !q || c.title.toLowerCase().includes(q));
  }, [conversations, search]);

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Seller Conversations")}
        subtitle={tr("Direct message threads with verified storefront sellers.")}
        badge={`${conversations.length} ${tr("Threads")}`}
      />

      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search conversations...")}
            className="border-[var(--admin-line)] bg-[var(--admin-raised)] ps-9 text-[var(--admin-ink)]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState icon={<MessageSquare className="h-10 w-10" />} title={tr("No conversations yet")} />
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((c) => (
            <Link
              key={c.id}
              href={`/customer/conversations/${c.id}`}
              className="admin-card flex items-center justify-between gap-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)]/40"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="admin-accent-badge flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-[var(--admin-ink)]">{c.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{c.created_at}</p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[var(--admin-ink)]">
                {tr("Open")} <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
