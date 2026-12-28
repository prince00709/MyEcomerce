"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerTicket {
  id: number;
  code: string;
  subject: string;
  details: string;
  status: string;
  replies_count: number;
  created_at: string;
}

interface SellerTicketDetail extends SellerTicket {
  replies: Array<{
    id: number;
    user_id: number;
    user_name: string;
    user_type?: string;
    reply: string;
    created_at: string;
  }>;
}

export default function SellerSupportTicketsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [category, setCategory] = useState("Payout & Billing");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["seller-tickets"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerTicket[]>>("/seller/support-tickets")).data.data || [],
  });

  const { data: ticketDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["seller-ticket-detail", activeId],
    enabled: activeId !== null,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerTicketDetail>>(`/seller/support-tickets/${activeId}`)).data.data,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return `${t.code} ${t.subject} ${t.details}`.toLowerCase().includes(q);
    });
  }, [tickets, search, statusFilter]);

  const openCount = tickets.filter((t) => t.status !== "solved").length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !details.trim()) return;
    const fullSubject = `[${category}] ${subject.trim()}`;
    const ok = await confirmAction({
      title: tr("Submit support ticket?"),
      text: fullSubject,
      confirmButtonText: tr("Open Ticket"),
      icon: "question",
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      const r = await apiClient.post("/seller/support-tickets", {
        subject: fullSubject,
        details: details.trim(),
      });
      setCreateOpen(false);
      setSubject("");
      setDetails("");
      qc.invalidateQueries({ queryKey: ["seller-tickets"] });
      qc.invalidateQueries({ queryKey: ["seller-nav-kpis"] });
      await notifySuccess(r.data?.message || tr("Support ticket created."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !replyText.trim()) return;
    const ok = await confirmAction({
      title: tr("Send reply on ticket #{code}?", { code: ticketDetail?.code || "" }),
      confirmButtonText: tr("Send Reply"),
      icon: "question",
    });
    if (!ok) return;

    setReplying(true);
    try {
      await apiClient.post(`/seller/support-tickets/${activeId}/reply`, { reply: replyText.trim() });
      setReplyText("");
      qc.invalidateQueries({ queryKey: ["seller-ticket-detail", activeId] });
      qc.invalidateQueries({ queryKey: ["seller-tickets"] });
      await notifySuccess(tr("Reply posted to support thread."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setReplying(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Seller Support Desk")}
        subtitle={tr("Open priority tickets with marketplace operations and track live support replies.")}
        badge={`${openCount} ${tr("open")}`}
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
          >
            <Plus className="h-4 w-4" /> {tr("Open New Ticket")}
          </button>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Total Tickets"), value: tickets.length },
          { label: tr("Open / Pending"), value: openCount, tone: openCount > 0 ? "warning" : "success" },
          { label: tr("Solved"), value: tickets.length - openCount, tone: "success" },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: tr("All Tickets") },
              { id: "pending", label: tr("Pending") },
              { id: "open", label: tr("Open") },
              { id: "solved", label: tr("Solved") },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                statusFilter === pill.id
                  ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                  : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search ticket # or subject...")}
            className="h-9 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] py-14 text-center">
          <LifeBuoy className="mx-auto h-10 w-10 text-[var(--admin-muted)] opacity-45" />
          <p className="mt-2.5 text-sm font-bold text-[var(--admin-ink)]">{tr("No support tickets found")}</p>
          <button type="button" onClick={() => setCreateOpen(true)} className="admin-accent-btn mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold">
            <Plus className="h-4 w-4" /> {tr("Open Support Ticket")}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((t) => (
            <div key={t.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-bold text-[var(--admin-accent-strong)]">#{t.code}</span>
                    <h3 className="text-sm font-bold text-[var(--admin-ink)]">{t.subject}</h3>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${t.status === "solved" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                    {t.status === "solved" ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    {t.status}
                  </span>
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--admin-muted)]">{t.details}</p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3 text-[11px] text-[var(--admin-muted)]">
                <span>{t.created_at} · {t.replies_count} {tr("replies")}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveId(t.id);
                    setReplyText("");
                  }}
                  className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3.5 text-[11px] font-extrabold"
                >
                  <MessageSquare className="h-3 w-3" /> {tr("View Thread & Reply")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE TICKET MODAL */}
      <AdminWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tr("Open New Support Ticket")}
        subtitle={tr("Our seller operations team typically responds within 24 hours.")}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Topic Category")}</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-semibold text-[var(--admin-ink)]">
              <option value="Payout & Billing">{tr("Payout & Billing")}</option>
              <option value="Product Approval">{tr("Product Approval / Listing")}</option>
              <option value="Order & Shipping">{tr("Order & Shipping")}</option>
              <option value="Shop Verification">{tr("Shop Verification & KYC")}</option>
              <option value="Plan Upgrade">{tr("Seller Plan Upgrade")}</option>
              <option value="Technical Support">{tr("Technical Support")}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Subject")} *</label>
            <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tr("Short summary of your request...")} className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Detailed Description")} *</label>
            <textarea required rows={5} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={tr("Include order codes, product IDs, or payout reference numbers...")} className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="h-10 cursor-pointer rounded-xl border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]">
              {tr("Cancel")}
            </button>
            <button type="submit" disabled={submitting} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              {tr("Submit Ticket")}
            </button>
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* TICKET THREAD & REPLY MODAL */}
      <AdminWorkspaceModal
        open={activeId !== null}
        onClose={() => setActiveId(null)}
        title={ticketDetail ? `#${ticketDetail.code} — ${ticketDetail.subject}` : tr("Support Ticket Thread")}
        subtitle={ticketDetail ? `${ticketDetail.created_at} · ${ticketDetail.status.toUpperCase()}` : ""}
        badge={ticketDetail?.status}
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <div className="py-12 text-center"><Loader2 className="mx-auto h-7 w-7 animate-spin text-[var(--admin-muted)]" /></div>
        ) : ticketDetail ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-4 text-xs">
              <p className="mb-1 text-[10px] font-black uppercase text-[var(--admin-muted)]">{tr("Original Request")}</p>
              <p className="whitespace-pre-wrap leading-relaxed text-[var(--admin-ink)]">{ticketDetail.details}</p>
            </div>

            {ticketDetail.replies.length > 0 && (
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {ticketDetail.replies.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-3 text-xs ${
                      r.user_type === "admin" || r.user_type === "staff"
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/40"
                        : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                    }`}
                  >
                    <div className="flex justify-between text-[10px] font-bold text-[var(--admin-muted)]">
                      <span className="text-[var(--admin-ink)]">{r.user_name}</span>
                      <span>{r.created_at}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[var(--admin-ink)]">{r.reply}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleReply} className="space-y-3 border-t border-[var(--admin-line)] pt-3">
              <textarea
                rows={3}
                required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={tr("Write a follow-up message to support...")}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
              <div className="flex justify-end">
                <button type="submit" disabled={replying} className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold">
                  {replying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {tr("Send Follow-up")}
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </AdminWorkspaceModal>
    </div>
  );
}
