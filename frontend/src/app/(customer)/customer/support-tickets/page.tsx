"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, LifeBuoy, Plus, Search } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, AdminWorkspaceModal, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SupportTicketRow {
  id: number;
  code: number;
  subject: string;
  status: string;
  created_at: string;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerSupportTicketsPage() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [filter, setFilter] = useState<"all" | "open" | "solved">("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["customer-tickets"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<SupportTicketRow[]>>("/customer/support-tickets");
      return r.data.data || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (q && !t.subject.toLowerCase().includes(q) && !String(t.code).includes(q)) return false;
      if (filter === "solved" && t.status !== "solved") return false;
      if (filter === "open" && t.status === "solved") return false;
      return true;
    });
  }, [tickets, search, filter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Submit support ticket?"),
      text: subject,
      confirmButtonText: tr("Create Ticket"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      const r = await apiClient.post("/customer/support-tickets", { subject, details });
      await notifySuccess(r.data.message || tr("Support ticket created"));
      setSubject("");
      setDetails("");
      setModalOpen(false);
      qc.invalidateQueries({ queryKey: ["customer-tickets"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Support Tickets")}
        subtitle={tr("Open a helpdesk ticket or follow up on existing customer support requests.")}
        badge={`${tickets.length} ${tr("Tickets")}`}
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
          >
            <Plus className="h-4 w-4" /> {tr("New Ticket")}
          </button>
        }
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search by subject or ticket #...")}
              className={`ps-9 ${fieldCls}`}
            />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
            {(["all", "open", "solved"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                  filter === st
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {tr(st)}
              </button>
            ))}
          </div>
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState icon={<LifeBuoy className="h-10 w-10" />} title={tr("No support tickets yet")} />
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Ticket")}</th>
                <th className="px-4 py-3 text-start">{tr("Subject")}</th>
                <th className="px-4 py-3 text-start">{tr("Status")}</th>
                <th className="px-4 py-3 text-start">{tr("Opened")}</th>
                <th className="px-4 py-3 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((t) => (
                <tr key={t.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3 font-mono font-black text-[var(--admin-ink)]">#{t.code}</td>
                  <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">{t.subject}</td>
                  <td className="px-4 py-3">
                    <Badge tone={t.status === "solved" ? "success" : "warning"}>{t.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-[var(--admin-muted)]">{t.created_at}</td>
                  <td className="px-4 py-3 text-end">
                    <Link
                      href={`/customer/support-tickets/${t.id}`}
                      className="admin-accent-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-black"
                    >
                      {tr("Open")} <ArrowRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((t) => (
            <Link
              key={t.id}
              href={`/customer/support-tickets/${t.id}`}
              className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:border-[var(--admin-accent-border)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-black text-[var(--admin-ink)]">#{t.code}</span>
                <Badge tone={t.status === "solved" ? "success" : "warning"}>{t.status}</Badge>
              </div>
              <p className="mt-2 text-sm font-black text-[var(--admin-ink)]">{t.subject}</p>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">{t.created_at}</p>
            </Link>
          ))}
        </div>
      )}

      <AdminWorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={tr("Create Support Ticket")}
        subtitle={tr("Our support team typically responds within a few hours.")}
        maxWidth="max-w-xl"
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
              form="support-ticket-form"
              disabled={submitting}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {submitting ? tr("Creating...") : tr("Create Ticket")}
            </button>
          </>
        }
      >
        <form id="support-ticket-form" onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Subject *")}</label>
            <Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tr("e.g. Question about my recent delivery")} className={fieldCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Details *")}</label>
            <Textarea required rows={4} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={tr("Describe your issue clearly...")} className={fieldCls} />
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
