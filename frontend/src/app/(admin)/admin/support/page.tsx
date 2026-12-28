"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  LifeBuoy,
  Mail,
  MessageSquare,
  Phone,
  Printer,
  RotateCcw,
  Search,
  Send,
  Trash2,
  User,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import { AdminPageHeader, AdminQueryError, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminWorkspaceModal } from "@/components/admin/AdminWorkspaceModal";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import {
  downloadCsv,
  parseRowDate,
  printTableReport,
} from "@/lib/export-print";

interface TicketRow {
  id: number;
  code: string;
  user_id?: number;
  user_name: string;
  user_email?: string;
  subject: string;
  details: string;
  status: string;
  replies_count: number;
  replies?: Array<{ id: number; user_name: string; user_type?: string; reply: string; created_at: string }>;
  created_at: string;
}

interface ConversationRow {
  id: number;
  title: string;
  sender: string;
  sender_email?: string;
  receiver: string;
  messages_count: number;
  last_message?: string;
  messages?: Array<{ id: number; user_id: number; user_name: string; user_type?: string; message: string; created_at: string }>;
  created_at: string;
}

interface QueryRow {
  id: number;
  product_id?: number;
  product_name: string;
  product_slug?: string;
  customer_name: string;
  customer_email?: string;
  question: string;
  reply: string | null;
  created_at: string;
}

interface ContactRow {
  id: number;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  content: string;
  reply?: string | null;
  created_at: string;
}

interface SupportPayload {
  tickets: TicketRow[];
  conversations: ConversationRow[];
  queries: QueryRow[];
  contacts: ContactRow[];
}

type SupportTab = "tickets" | "conversations" | "queries" | "contacts";

export default function AdminSupportPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const activeTab: SupportTab =
    rawTab === "conversations" || rawTab === "queries" || rawTab === "contacts" ? rawTab : "tickets";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateWindow, setDateWindow] = useState<"all" | "7d" | "30d">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "activity_desc">("newest");

  // Active modals
  const [activeTicket, setActiveTicket] = useState<TicketRow | null>(null);
  const [ticketReplyText, setTicketReplyText] = useState("");
  const [ticketStatus, setTicketStatus] = useState<"pending" | "open" | "solved">("solved");

  const [activeConv, setActiveConv] = useState<ConversationRow | null>(null);
  const [convReplyText, setConvReplyText] = useState("");

  const [activeQuery, setActiveQuery] = useState<QueryRow | null>(null);
  const [queryReplyText, setQueryReplyText] = useState("");

  const [activeContact, setActiveContact] = useState<ContactRow | null>(null);
  const [contactReplyText, setContactReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-support"],
    queryFn: async () => (await apiClient.get<ApiResponse<SupportPayload>>("/admin/support")).data.data,
  });

  const tickets = data?.tickets || [];
  const conversations = data?.conversations || [];
  const queries = data?.queries || [];
  const contacts = data?.contacts || [];

  const matchesDateWindow = (raw?: string | null) => {
    if (dateWindow === "all") return true;
    const d = parseRowDate(raw);
    if (!d) return false;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - (dateWindow === "7d" ? 7 : 30));
    return d >= cutoff;
  };

  const sortByDateOrActivity = <T extends { created_at: string }>(
    list: T[],
    getActivity?: (item: T) => number
  ) => {
    if (sortOrder === "activity_desc" && getActivity) {
      return [...list].sort((a, b) => getActivity(b) - getActivity(a));
    }
    return [...list].sort((a, b) => {
      const ta = parseRowDate(a.created_at)?.getTime() || 0;
      const tb = parseRowDate(b.created_at)?.getTime() || 0;
      return sortOrder === "oldest" ? ta - tb : tb - ta;
    });
  };

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tickets.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!matchesDateWindow(t.created_at)) return false;
      if (!q) return true;
      return `${t.code} ${t.subject} ${t.user_name} ${t.details}`.toLowerCase().includes(q);
    });
    return sortByDateOrActivity(list, (t) => t.replies_count);
  }, [tickets, search, statusFilter, dateWindow, sortOrder]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = conversations.filter((c) => {
      if (!matchesDateWindow(c.created_at)) return false;
      return !q || `${c.title} ${c.sender} ${c.receiver} ${c.last_message || ""}`.toLowerCase().includes(q);
    });
    return sortByDateOrActivity(list, (c) => c.messages_count);
  }, [conversations, search, dateWindow, sortOrder]);

  const filteredQueries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = queries.filter((item) => {
      if (statusFilter === "answered" && !item.reply) return false;
      if (statusFilter === "unanswered" && item.reply) return false;
      if (!matchesDateWindow(item.created_at)) return false;
      if (!q) return true;
      return `${item.product_name} ${item.customer_name} ${item.question}`.toLowerCase().includes(q);
    });
    return sortByDateOrActivity(list, (item) => (item.reply ? 1 : 0));
  }, [queries, search, statusFilter, dateWindow, sortOrder]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = contacts.filter((c) => {
      if (statusFilter === "replied" && !c.reply) return false;
      if (statusFilter === "unreplied" && c.reply) return false;
      if (!matchesDateWindow(c.created_at)) return false;
      if (!q) return true;
      return `${c.name} ${c.email} ${c.subject} ${c.content}`.toLowerCase().includes(q);
    });
    return sortByDateOrActivity(list, (c) => (c.reply ? 1 : 0));
  }, [contacts, search, statusFilter, dateWindow, sortOrder]);

  const hasActiveFilters = Boolean(
    search.trim() || statusFilter !== "all" || dateWindow !== "all" || sortOrder !== "newest"
  );

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setDateWindow("all");
    setSortOrder("newest");
  };

  const handleExportActiveCsv = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    if (activeTab === "tickets") {
      if (filteredTickets.length === 0) return void notifyError(tr("No tickets to export."));
      downloadCsv(
        `support-tickets-${dateStamp}.csv`,
        [tr("Code"), tr("Subject"), tr("Customer"), tr("Email"), tr("Status"), tr("Replies"), tr("Created")],
        filteredTickets.map((t) => [`#${t.code}`, t.subject, t.user_name, t.user_email || "", t.status, t.replies_count, t.created_at])
      );
    } else if (activeTab === "conversations") {
      if (filteredConversations.length === 0) return void notifyError(tr("No conversations to export."));
      downloadCsv(
        `product-conversations-${dateStamp}.csv`,
        [tr("Title"), tr("Sender"), tr("Receiver"), tr("Messages"), tr("Last Message"), tr("Date")],
        filteredConversations.map((c) => [c.title, c.sender, c.receiver, c.messages_count, c.last_message || "", c.created_at])
      );
    } else if (activeTab === "queries") {
      if (filteredQueries.length === 0) return void notifyError(tr("No queries to export."));
      downloadCsv(
        `product-queries-${dateStamp}.csv`,
        [tr("Product"), tr("Customer"), tr("Question"), tr("Answer"), tr("Status"), tr("Date")],
        filteredQueries.map((q) => [q.product_name, q.customer_name, q.question, q.reply || "", q.reply ? "Answered" : "Pending", q.created_at])
      );
    } else {
      if (filteredContacts.length === 0) return void notifyError(tr("No contact inquiries to export."));
      downloadCsv(
        `contact-inquiries-${dateStamp}.csv`,
        [tr("Name"), tr("Email"), tr("Phone"), tr("Subject"), tr("Message"), tr("Reply"), tr("Date")],
        filteredContacts.map((c) => [c.name, c.email, c.phone || "", c.subject, c.content, c.reply || "", c.created_at])
      );
    }
    void notifySuccess(tr("CSV report downloaded"));
  };

  const handlePrintActiveTab = () => {
    if (activeTab === "tickets") {
      if (filteredTickets.length === 0) return void notifyError(tr("No tickets to print."));
      printTableReport({
        title: tr("Support Tickets Report"),
        subtitle: tr("Customer ticket queue, resolution statuses, and reply counts"),
        landscape: true,
        kpis: [
          { label: tr("Tickets Shown"), value: filteredTickets.length },
          { label: tr("Open / Pending"), value: filteredTickets.filter((t) => t.status !== "solved").length },
          { label: tr("Solved"), value: filteredTickets.filter((t) => t.status === "solved").length },
          { label: tr("Total Replies"), value: filteredTickets.reduce((s, t) => s + t.replies_count, 0) },
        ],
        headers: [tr("Ticket #"), tr("Subject"), tr("Customer"), tr("Replies"), tr("Status"), tr("Opened")],
        rows: filteredTickets.map((t) => [`#${t.code}`, t.subject, t.user_name, t.replies_count, t.status, t.created_at]),
      });
    } else if (activeTab === "conversations") {
      if (filteredConversations.length === 0) return void notifyError(tr("No conversations to print."));
      printTableReport({
        title: tr("Product Conversations Report"),
        subtitle: tr("Direct customer-to-store conversation threads"),
        landscape: true,
        headers: [tr("Subject"), tr("Sender"), tr("Receiver"), tr("Messages"), tr("Last Message"), tr("Date")],
        rows: filteredConversations.map((c) => [c.title, c.sender, c.receiver, c.messages_count, c.last_message || "—", c.created_at]),
      });
    } else if (activeTab === "queries") {
      if (filteredQueries.length === 0) return void notifyError(tr("No queries to print."));
      printTableReport({
        title: tr("Product Queries (Q&A) Report"),
        subtitle: tr("Shopper product questions and published answers"),
        landscape: true,
        headers: [tr("Product"), tr("Customer"), tr("Question"), tr("Answer"), tr("Date")],
        rows: filteredQueries.map((q) => [q.product_name, q.customer_name, q.question, q.reply || tr("Pending"), q.created_at]),
      });
    } else {
      if (filteredContacts.length === 0) return void notifyError(tr("No contacts to print."));
      printTableReport({
        title: tr("Contact Inquiries Report"),
        subtitle: tr("Storefront contact form submissions and response status"),
        landscape: true,
        headers: [tr("Visitor"), tr("Email / Phone"), tr("Subject"), tr("Message"), tr("Status"), tr("Date")],
        rows: filteredContacts.map((c) => [
          c.name,
          [c.email, c.phone].filter(Boolean).join(" · "),
          c.subject,
          c.content,
          c.reply ? tr("Replied") : tr("Pending"),
          c.created_at,
        ]),
      });
    }
  };

  const switchTab = (tab: SupportTab) => {
    setSearch("");
    setStatusFilter("all");
    setDateWindow("all");
    setSortOrder("newest");
    router.push(`/admin/support?tab=${tab}`);
  };

  const handleSendTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !ticketReplyText.trim()) return;
    const ok = await confirmAction({
      title: tr("Send ticket reply?"),
      text: tr("Ticket #{code} will be updated to {status}.", { code: activeTicket.code, status: ticketStatus }),
      confirmButtonText: tr("Send Reply"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await apiClient.post(`/admin/support/tickets/${activeTicket.id}/reply`, {
        reply: ticketReplyText.trim(),
        status: ticketStatus,
      });
      setTicketReplyText("");
      setActiveTicket(null);
      qc.invalidateQueries({ queryKey: ["admin-support"] });
      await notifySuccess(tr("Reply posted to ticket"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendConvReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !convReplyText.trim()) return;
    const ok = await confirmAction({
      title: tr("Send message to {name}?", { name: activeConv.sender }),
      confirmButtonText: tr("Send Message"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await apiClient.post(`/admin/support/conversations/${activeConv.id}/reply`, { message: convReplyText.trim() });
      setConvReplyText("");
      setActiveConv(null);
      qc.invalidateQueries({ queryKey: ["admin-support"] });
      await notifySuccess(tr("Message sent"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendQueryReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuery || !queryReplyText.trim()) return;
    const ok = await confirmAction({
      title: tr("Publish product Q&A answer?"),
      text: activeQuery.product_name,
      confirmButtonText: tr("Publish Answer"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await apiClient.post(`/admin/support/queries/${activeQuery.id}/reply`, { reply: queryReplyText.trim() });
      setQueryReplyText("");
      setActiveQuery(null);
      qc.invalidateQueries({ queryKey: ["admin-support"] });
      await notifySuccess(tr("Answer published"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendContactReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContact || !contactReplyText.trim()) return;
    const ok = await confirmAction({
      title: tr("Save reply for {name}?", { name: activeContact.name }),
      confirmButtonText: tr("Save Reply"),
      icon: "question",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await apiClient.post(`/admin/support/contacts/${activeContact.id}/reply`, { reply: contactReplyText.trim() });
      setContactReplyText("");
      setActiveContact(null);
      qc.invalidateQueries({ queryKey: ["admin-support"] });
      await notifySuccess(tr("Contact reply recorded"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteItem = async (kind: SupportTab, id: number, label: string) => {
    const ok = await confirmAction({
      title: tr("Delete {label}?", { label }),
      text: tr("This record will be permanently removed."),
      confirmButtonText: tr("Yes, Delete"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/support/${kind}/${id}`);
      qc.invalidateQueries({ queryKey: ["admin-support"] });
      await notifySuccess(tr("Deleted successfully"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={6} cols={4} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load support desk")}
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={
          activeTab === "tickets"
            ? tr("Support Tickets")
            : activeTab === "conversations"
              ? tr("Product Conversations")
              : activeTab === "queries"
                ? tr("Product Queries (Q&A)")
                : tr("Contact Inquiries")
        }
        subtitle={tr("Unified customer communication desk with live thread replies and instant triage.")}
        badge={`${tickets.length + conversations.length + queries.length + contacts.length} ${tr("total")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintActiveTab}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] active:scale-[0.98]"
            >
              <Printer className="h-3.5 w-3.5" /> {tr("Print")}
            </button>
            <button
              type="button"
              onClick={handleExportActiveCsv}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] active:scale-[0.98]"
            >
              <Download className="h-3.5 w-3.5" /> {tr("Export CSV")}
            </button>
          </div>
        }
      />

      <StatStrip
        animate
        items={[
          { label: tr("Support Tickets"), value: tickets.length, tone: tickets.some((t) => t.status !== "solved") ? "warning" : "success" },
          { label: tr("Conversations"), value: conversations.length },
          { label: tr("Product Queries"), value: queries.length, tone: queries.some((q) => !q.reply) ? "warning" : "success" },
          { label: tr("Contact Messages"), value: contacts.length },
        ]}
      />

      {/* Filter & Search Bar */}
      <div className="admin-card flex flex-col gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "tickets" as const, label: `${tr("Tickets")} (${tickets.length})`, icon: LifeBuoy },
              { id: "conversations" as const, label: `${tr("Conversations")} (${conversations.length})`, icon: MessageSquare },
              { id: "queries" as const, label: `${tr("Product Queries")} (${queries.length})`, icon: HelpCircle },
              { id: "contacts" as const, label: `${tr("Contacts")} (${contacts.length})`, icon: Mail },
            ]
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                activeTab === id
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                  : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search messages...")}
              className="h-9 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
          </div>

          {activeTab === "tickets" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none"
            >
              <option value="all">{tr("All Statuses")}</option>
              <option value="pending">{tr("Pending")}</option>
              <option value="open">{tr("Open")}</option>
              <option value="solved">{tr("Solved")}</option>
            </select>
          )}
          {activeTab === "queries" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none"
            >
              <option value="all">{tr("All Queries")}</option>
              <option value="unanswered">{tr("Unanswered")}</option>
              <option value="answered">{tr("Answered")}</option>
            </select>
          )}
          {activeTab === "contacts" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none"
            >
              <option value="all">{tr("All Inquiries")}</option>
              <option value="unreplied">{tr("Needs Reply")}</option>
              <option value="replied">{tr("Replied")}</option>
            </select>
          )}

          <select
            value={dateWindow}
            onChange={(e) => setDateWindow(e.target.value as "all" | "7d" | "30d")}
            className="h-9 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none"
          >
            <option value="all">{tr("All Time")}</option>
            <option value="7d">{tr("Last 7 Days")}</option>
            <option value="30d">{tr("Last 30 Days")}</option>
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest" | "activity_desc")}
            className="h-9 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none"
          >
            <option value="newest">{tr("Newest First")}</option>
            <option value="oldest">{tr("Oldest First")}</option>
            <option value="activity_desc">{tr("Most Active")}</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-muted)] transition hover:text-[var(--admin-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> {tr("Reset")}
            </button>
          )}
        </div>
      </div>

      {/* ======================== TAB 1: TICKETS ======================== */}
      {activeTab === "tickets" && (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredTickets.length === 0 ? (
            <div className="admin-card col-span-full rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12 text-center text-xs text-[var(--admin-muted)]">
              {tr("No support tickets match your filter.")}
            </div>
          ) : (
            filteredTickets.map((t) => (
              <div key={t.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-[var(--admin-accent-strong)]">#{t.code}</span>
                      <h3 className="text-sm font-bold text-[var(--admin-ink)]">{t.subject}</h3>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${t.status === "solved" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                      {t.status}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs leading-relaxed text-[var(--admin-muted)]">{t.details}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3 text-[11px] text-[var(--admin-muted)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--admin-ink)]">
                    <User className="h-3.5 w-3.5 text-[var(--admin-muted)]" /> {t.user_name} · {t.replies_count} {tr("replies")}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTicket(t);
                        setTicketReplyText("");
                        setTicketStatus(t.status === "solved" ? "solved" : "solved");
                      }}
                      className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                    >
                      <Send className="h-3 w-3" /> {tr("Open & Reply")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem("tickets", t.id, `Ticket #${t.code}`)}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ======================== TAB 2: PRODUCT CONVERSATIONS ======================== */}
      {activeTab === "conversations" && (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredConversations.length === 0 ? (
            <div className="admin-card col-span-full rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12 text-center text-xs text-[var(--admin-muted)]">
              {tr("No product conversations found.")}
            </div>
          ) : (
            filteredConversations.map((c) => (
              <div key={c.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--admin-ink)]">{c.title}</h3>
                    <span className="shrink-0 rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--admin-accent-strong)]">
                      {c.messages_count} {tr("msgs")}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--admin-muted)]">
                    <strong>{c.sender}</strong> → <strong>{c.receiver}</strong> · {c.created_at}
                  </p>
                  {c.last_message && <p className="line-clamp-2 rounded-xl bg-[var(--admin-bg)]/60 p-2.5 text-xs text-[var(--admin-ink)]">{c.last_message}</p>}
                </div>
                <div className="flex items-center justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConv(c);
                      setConvReplyText("");
                    }}
                    className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                  >
                    <MessageSquare className="h-3 w-3" /> {tr("Open Thread")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteItem("conversations", c.id, c.title)}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ======================== TAB 3: PRODUCT QUERIES ======================== */}
      {activeTab === "queries" && (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredQueries.length === 0 ? (
            <div className="admin-card col-span-full rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12 text-center text-xs text-[var(--admin-muted)]">
              {tr("No product questions found.")}
            </div>
          ) : (
            filteredQueries.map((q) => (
              <div key={q.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--admin-ink)]">{q.product_name}</p>
                      <p className="text-[11px] text-[var(--admin-muted)]">{q.customer_name} · {q.created_at}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${q.reply ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                      {q.reply ? tr("Answered") : tr("Pending")}
                    </span>
                  </div>
                  <p className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-xs font-semibold text-[var(--admin-ink)]">
                    Q: {q.question}
                  </p>
                  {q.reply && (
                    <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-700">
                      A: {q.reply}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
                  {q.product_slug ? (
                    <Link href={`/product/${q.product_slug}`} target="_blank" className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--admin-accent-strong)] hover:underline">
                      <ExternalLink className="h-3 w-3" /> {tr("View Product")}
                    </Link>
                  ) : <span />}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveQuery(q);
                        setQueryReplyText(q.reply || "");
                      }}
                      className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                    >
                      <Send className="h-3 w-3" /> {q.reply ? tr("Edit Answer") : tr("Answer")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem("queries", q.id, tr("Product Query"))}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ======================== TAB 4: CONTACTS ======================== */}
      {activeTab === "contacts" && (
        <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/60 text-[10px] font-black uppercase text-[var(--admin-muted)]">
                  <th className="px-5 py-3.5 text-start">{tr("Visitor")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Subject & Message")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Date")}</th>
                  <th className="px-5 py-3.5 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3.5 text-end">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {filteredContacts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-xs text-[var(--admin-muted)]">
                      {tr("No contact inquiries received yet.")}
                    </td>
                  </tr>
                ) : (
                  filteredContacts.map((ct) => (
                    <tr key={ct.id} className="hover:bg-[var(--admin-bg)]/45">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[var(--admin-ink)]">{ct.name}</p>
                        <p className="text-[11px] text-[var(--admin-muted)]">{ct.email}</p>
                        {ct.phone && <p className="font-mono text-[10px] text-[var(--admin-muted)]">{ct.phone}</p>}
                      </td>
                      <td className="max-w-md px-5 py-3.5">
                        <p className="font-bold text-[var(--admin-ink)]">{ct.subject}</p>
                        <p className="line-clamp-2 text-[11px] text-[var(--admin-muted)]">{ct.content}</p>
                      </td>
                      <td className="px-5 py-3.5 text-[var(--admin-muted)] tabular-nums">{ct.created_at}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${ct.reply ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                          {ct.reply ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {ct.reply ? tr("Replied") : tr("Pending")}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveContact(ct);
                              setContactReplyText(ct.reply || "");
                            }}
                            className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                          >
                            <Mail className="h-3 w-3" /> {ct.reply ? tr("View / Edit") : tr("Reply")}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteItem("contacts", ct.id, ct.subject)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-600 hover:text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================== MODALS ======================== */}
      <AdminWorkspaceModal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title={activeTicket ? `#${activeTicket.code} — ${activeTicket.subject}` : ""}
        subtitle={activeTicket ? `${activeTicket.user_name} (${activeTicket.user_email || ""}) · ${activeTicket.created_at}` : ""}
        badge={activeTicket?.status}
        maxWidth="max-w-2xl"
      >
        {activeTicket && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-4 text-xs leading-relaxed text-[var(--admin-ink)]">
              <p className="mb-1 text-[10px] font-black uppercase text-[var(--admin-muted)]">{tr("Customer Request")}</p>
              <p className="whitespace-pre-wrap">{activeTicket.details}</p>
            </div>

            {activeTicket.replies && activeTicket.replies.length > 0 && (
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {activeTicket.replies.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3 text-xs">
                    <div className="flex justify-between text-[10px] font-bold text-[var(--admin-muted)]">
                      <span className="text-[var(--admin-ink)]">{r.user_name}</span>
                      <span>{r.created_at}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[var(--admin-ink)]">{r.reply}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSendTicketReply} className="space-y-3 border-t border-[var(--admin-line)] pt-3">
              <textarea
                rows={3}
                value={ticketReplyText}
                onChange={(e) => setTicketReplyText(e.target.value)}
                required
                placeholder={tr("Write your support reply...")}
                className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={ticketStatus}
                  onChange={(e) => setTicketStatus(e.target.value as "pending" | "open" | "solved")}
                  className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)]"
                >
                  <option value="solved">{tr("Mark as Solved")}</option>
                  <option value="open">{tr("Keep Open")}</option>
                  <option value="pending">{tr("Pending")}</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" /> {tr("Send Reply")}
                </button>
              </div>
            </form>
          </div>
        )}
      </AdminWorkspaceModal>

      <AdminWorkspaceModal
        open={Boolean(activeConv)}
        onClose={() => setActiveConv(null)}
        title={activeConv?.title || ""}
        subtitle={activeConv ? `${activeConv.sender} ↔ ${activeConv.receiver}` : ""}
        maxWidth="max-w-2xl"
      >
        {activeConv && (
          <div className="space-y-4">
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {(activeConv.messages || []).map((m) => (
                <div key={m.id} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3 text-xs">
                  <div className="flex justify-between text-[10px] font-bold text-[var(--admin-muted)]">
                    <span className="text-[var(--admin-ink)]">{m.user_name}</span>
                    <span>{m.created_at}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--admin-ink)]">{m.message}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendConvReply} className="flex gap-2 border-t border-[var(--admin-line)] pt-3">
              <input
                value={convReplyText}
                onChange={(e) => setConvReplyText(e.target.value)}
                required
                placeholder={tr("Write a reply message...")}
                className="h-10 flex-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
              >
                <Send className="h-3.5 w-3.5" /> {tr("Send")}
              </button>
            </form>
          </div>
        )}
      </AdminWorkspaceModal>

      <AdminWorkspaceModal
        open={Boolean(activeQuery)}
        onClose={() => setActiveQuery(null)}
        title={activeQuery?.product_name || tr("Product Query")}
        subtitle={activeQuery ? `${activeQuery.customer_name} · ${activeQuery.created_at}` : ""}
        maxWidth="max-w-xl"
      >
        {activeQuery && (
          <form onSubmit={handleSendQueryReply} className="space-y-4">
            <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3.5 text-xs font-semibold text-[var(--admin-ink)]">
              Q: {activeQuery.question}
            </div>
            <textarea
              rows={4}
              value={queryReplyText}
              onChange={(e) => setQueryReplyText(e.target.value)}
              required
              placeholder={tr("Write a helpful answer for shoppers...")}
              className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
            <div className="flex justify-end">
              <button type="submit" disabled={submitting} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold">
                <Send className="h-3.5 w-3.5" /> {tr("Publish Answer")}
              </button>
            </div>
          </form>
        )}
      </AdminWorkspaceModal>

      <AdminWorkspaceModal
        open={Boolean(activeContact)}
        onClose={() => setActiveContact(null)}
        title={activeContact?.subject || tr("Contact Inquiry")}
        subtitle={activeContact ? `${activeContact.name} (${activeContact.email})` : ""}
        maxWidth="max-w-xl"
      >
        {activeContact && (
          <form onSubmit={handleSendContactReply} className="space-y-4">
            <div className="space-y-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-4 text-xs">
              {activeContact.phone && (
                <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--admin-muted)]">
                  <Phone className="h-3.5 w-3.5" /> {activeContact.phone}
                </p>
              )}
              <p className="whitespace-pre-wrap leading-relaxed text-[var(--admin-ink)]">{activeContact.content}</p>
            </div>
            <textarea
              rows={4}
              value={contactReplyText}
              onChange={(e) => setContactReplyText(e.target.value)}
              required
              placeholder={tr("Record your reply or resolution note...")}
              className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
            <div className="flex justify-end">
              <button type="submit" disabled={submitting} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold">
                <Send className="h-3.5 w-3.5" /> {tr("Save Reply")}
              </button>
            </div>
          </form>
        )}
      </AdminWorkspaceModal>
    </div>
  );
}
