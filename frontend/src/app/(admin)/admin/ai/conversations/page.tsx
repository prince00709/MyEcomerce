"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Clock,
  Download,
  ExternalLink,
  FileBarChart2,
  MessageSquareText,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  User as UserIcon,
  Wrench,
} from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AiFormattedMessage, stripMarkdownToPlainText } from "@/components/ai/AiFormattedMessage";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { Badge, Button, ErrorState } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import type { AdminAiConversationDetail, AdminAiConversationSummary } from "@/types/ai";

interface ConversationsListPayload {
  conversations: AdminAiConversationSummary[];
  kpis: {
    total_conversations: number;
    registered_conversations: number;
    guest_conversations: number;
    total_messages: number;
    user_messages: number;
    assistant_replies: number;
    safety_alerts: number;
    total_tokens: number;
    avg_latency_ms: number;
  };
  filters: {
    entry_sources: string[];
    languages: string[];
    providers: string[];
  };
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export default function AdminAiConversationsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [userType, setUserType] = useState("all");
  const [language, setLanguage] = useState("all");
  const [entrySource, setEntrySource] = useState("all");
  const [providerSlug, setProviderSlug] = useState("all");
  const [safetyOnly, setSafetyOnly] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const queryParams = useMemo(() => {
    const qs = new URLSearchParams({
      per_page: "20",
      page: String(page),
    });
    if (search.trim()) qs.set("q", search.trim());
    if (userType !== "all") qs.set("user_type", userType);
    if (language !== "all") qs.set("language", language);
    if (entrySource !== "all") qs.set("entry_source", entrySource);
    if (providerSlug !== "all") qs.set("provider_slug", providerSlug);
    if (safetyOnly) qs.set("safety_only", "1");
    if (dateFrom) qs.set("date_from", dateFrom);
    if (dateTo) qs.set("date_to", dateTo);
    return qs.toString();
  }, [search, userType, language, entrySource, providerSlug, safetyOnly, dateFrom, dateTo, page]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-conversations", queryParams],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<ConversationsListPayload>>(`/admin/ai/conversations?${queryParams}`))
        .data.data,
  });

  const conversations = data?.conversations || [];
  const activeUuid = selectedUuid || conversations[0]?.uuid || null;

  const {
    data: detail,
    isLoading: loadingDetail,
    isError: detailError,
  } = useQuery({
    queryKey: ["admin-ai-conversation-detail", activeUuid],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<AdminAiConversationDetail>>(`/admin/ai/conversations/${activeUuid}`))
        .data.data,
    enabled: Boolean(activeUuid),
  });

  const deleteMutation = useMutation({
    mutationFn: async (uuid: string) => apiClient.delete(`/admin/ai/conversations/${uuid}`),
    onSuccess: (_res, deletedUuid) => {
      notify.success("Conversation removed from history");
      if (selectedUuid === deletedUuid) setSelectedUuid(null);
      queryClient.invalidateQueries({ queryKey: ["admin-ai-conversations"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, "Failed to delete conversation")),
  });

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const res = await apiClient.get(`/admin/ai/conversations/export?${queryParams}`, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ecomercenext-ai-conversations-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      notify.success("Conversation Q&A CSV exported");
    } catch (err) {
      notify.error(getApiErrorMessage(err, "CSV export failed"));
    } finally {
      setExportingCsv(false);
    }
  };

  const kpis = data?.kpis;
  const facets = data?.filters;
  const meta = data?.meta;

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <AdminPageHeader
          title={isArabic ? "سجل محادثات المساعد الذكي" : "AI Assistant Conversation Chat History"}
          subtitle={
            isArabic
              ? "استعرض جميع محادثات العملاء والزوار مع المساعد الذكي والردود الكاملة والتوصيات وتنبيهات السلامة."
              : "Inspect every customer and guest AI Assistant chat and full assistant reply, with grounded parts, safety flags, telemetry, and CSV export."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/admin/reports?tab=ai_conversations">
                <Button size="sm" variant="outline">
                  <FileBarChart2 className="me-1.5 h-3.5 w-3.5" /> Q&amp;A Report View
                </Button>
              </Link>
              <Button size="sm" variant="primary" loading={exportingCsv} onClick={handleExportCsv}>
                <Download className="me-1.5 h-3.5 w-3.5" /> Export Q&amp;A CSV
              </Button>
            </div>
          }
        />

        <AiAdminNavBar />
      </div>

      {/* KPI Strip */}
      {kpis && (
        <div className="print:hidden grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#666D7A]">Conversations</div>
            <div className="mt-1 text-xl font-extrabold text-[#111111]">
              {kpis.total_conversations.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[10px] text-[#666D7A]">
              {kpis.registered_conversations} users • {kpis.guest_conversations} guests
            </div>
          </div>
          <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#666D7A]">User Chats</div>
            <div className="mt-1 text-xl font-extrabold text-[#111111]">
              {kpis.user_messages.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[10px] text-[#666D7A]">Total questions asked</div>
          </div>
          <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#666D7A]">AI Replies</div>
            <div className="mt-1 text-xl font-extrabold text-emerald-700">
              {kpis.assistant_replies.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[10px] text-[#666D7A]">Assistant responses</div>
          </div>
          <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#666D7A]">Safety Alerts</div>
            <div className="mt-1 text-xl font-extrabold text-[#E31824]">
              {kpis.safety_alerts.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[10px] text-[#666D7A]">Critical/warning flags</div>
          </div>
          <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#666D7A]">Total Tokens</div>
            <div className="mt-1 text-xl font-extrabold text-[#111111]">
              {kpis.total_tokens.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[10px] text-[#666D7A]">Input + Output</div>
          </div>
          <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-[#666D7A]">Avg Latency</div>
            <div className="mt-1 text-xl font-extrabold text-[#111111]">
              {kpis.avg_latency_ms.toLocaleString()} ms
            </div>
            <div className="mt-0.5 text-[10px] text-[#666D7A]">Per assistant reply</div>
          </div>
        </div>
      )}

      {/* Dynamic Search & Filters Toolbar */}
      <div className="print:hidden flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E5EC] bg-white p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9198A6]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search chat text, AI reply, customer name, email, or UUID..."
            className="h-9 w-full rounded-lg border border-[#CBD1DC] bg-[#F8F9FB] pe-3 ps-8 text-xs text-[#111111] outline-none focus:border-[#111111] focus:bg-white"
          />
        </div>

        <select
          value={userType}
          onChange={(e) => {
            setUserType(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
        >
          <option value="all">All Users</option>
          <option value="registered">Registered Users</option>
          <option value="guest">Guest Visitors</option>
        </select>

        <select
          value={language}
          onChange={(e) => {
            setLanguage(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
        >
          <option value="all">All Languages</option>
          {(facets?.languages || ["en", "ar", "bn"]).map((lang) => (
            <option key={lang} value={lang}>
              {lang.toUpperCase()}
            </option>
          ))}
        </select>

        <select
          value={entrySource}
          onChange={(e) => {
            setEntrySource(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
        >
          <option value="all">All Sources</option>
          {(facets?.entry_sources || []).map((src) => (
            <option key={src} value={src}>
              {src}
            </option>
          ))}
        </select>

        <select
          value={providerSlug}
          onChange={(e) => {
            setProviderSlug(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2.5 text-xs"
        >
          <option value="all">All Providers</option>
          {(facets?.providers || []).map((prov) => (
            <option key={prov} value={prov}>
              {prov}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2 text-xs"
          title="From Date"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-[#CBD1DC] bg-white px-2 text-xs"
          title="To Date"
        />

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E5EC] bg-[#F8F9FB] px-2.5 py-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={safetyOnly}
            onChange={(e) => {
              setSafetyOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#E31824]"
          />
          <span>Safety Flagged</span>
        </label>
      </div>

      {/* Master-Detail Workspace */}
      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : isError ? (
        <ErrorState title="Failed to load AI conversations" onRetry={() => refetch()} />
      ) : conversations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBD1DC] bg-white p-12 text-center text-xs text-[#666D7A]">
          No AI Assistant conversations match your current filters.
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-12">
          {/* Left: Conversation List */}
          <div className="print:hidden space-y-2.5 xl:col-span-5">
            <div className="max-h-[720px] space-y-2 overflow-y-auto pe-1">
              {conversations.map((conv) => {
                const selected = conv.uuid === activeUuid;
                return (
                  <button
                    key={conv.uuid}
                    type="button"
                    data-testid={`conv-item-${conv.uuid}`}
                    onClick={() => setSelectedUuid(conv.uuid)}
                    className={`w-full rounded-2xl border p-3.5 text-start transition-all ${
                      selected
                        ? "border-[#0E1015] bg-[#0E1015] text-white shadow-sm"
                        : "border-[#E2E5EC] bg-white text-[#111111] hover:border-[#111111]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold">{conv.title}</span>
                          {conv.safety_triggered && (
                            <Badge variant="danger">
                              <ShieldAlert className="me-0.5 inline h-2.5 w-2.5" /> Safety
                            </Badge>
                          )}
                        </div>
                        <div
                          className={`mt-1 flex flex-wrap items-center gap-1.5 text-[11px] ${
                            selected ? "text-slate-300" : "text-[#666D7A]"
                          }`}
                        >
                          <span className="font-semibold">
                            {conv.user ? conv.user.name : "Guest Visitor"}
                          </span>
                          <span>•</span>
                          <span className="uppercase">{conv.language}</span>
                          <span>•</span>
                          <span>{conv.entry_source}</span>
                          <span>•</span>
                          <span>{conv.message_count} msgs</span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[10px] ${
                          selected ? "text-slate-400" : "text-[#9198A6]"
                        }`}
                      >
                        {conv.last_message_at
                          ? new Date(conv.last_message_at).toLocaleDateString()
                          : new Date(conv.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    {conv.last_user_message && (
                      <div
                        className={`mt-2 line-clamp-1 rounded-lg px-2 py-1 text-[11px] ${
                          selected ? "bg-white/10 text-slate-100" : "bg-[#F8F9FB] text-[#3F444E]"
                        }`}
                      >
                        <strong className="me-1">Chat:</strong>
                        {conv.last_user_message}
                      </div>
                    )}
                    {conv.last_assistant_reply && (
                      <div
                        className={`mt-1 line-clamp-1 rounded-lg px-2 py-1 text-[11px] ${
                          selected ? "bg-emerald-500/20 text-emerald-100" : "bg-emerald-50/60 text-emerald-950"
                        }`}
                      >
                        <strong className="me-1">Reply:</strong>
                        {stripMarkdownToPlainText(conv.last_assistant_reply)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {meta && meta.last_page > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-[#E2E5EC] bg-white px-3 py-2 text-xs">
                <span className="text-[#666D7A]">
                  Page {meta.current_page} / {meta.last_page} ({meta.total})
                </span>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= meta.last_page}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Chat & Reply Thread Inspector */}
          <div className="xl:col-span-7">
            <div
              data-testid="conv-thread-inspector"
              className="overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white shadow-xs"
            >
              {loadingDetail ? (
                <div className="p-6">
                  <TableSkeleton rows={5} cols={2} />
                </div>
              ) : detailError || !detail ? (
                <div className="p-10 text-center text-xs text-[#666D7A]">
                  Select a conversation on the left to inspect every chat message and AI reply.
                </div>
              ) : (
                <>
                  {/* Thread Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E5EC] bg-[#0E1015] p-4 text-white">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <MessageSquareText className="h-4 w-4 text-[#E31824]" />
                        <h2 className="text-sm font-extrabold">{detail.conversation.title}</h2>
                        <Badge variant="default">{detail.conversation.language.toUpperCase()}</Badge>
                        <Badge variant="default">{detail.conversation.entry_source}</Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                        <span>
                          User:{" "}
                          <strong className="text-white">
                            {detail.conversation.user
                              ? `${detail.conversation.user.name} (${detail.conversation.user.email})`
                              : "Guest Visitor"}
                          </strong>
                        </span>
                        {detail.conversation.context_json?.vehicle?.label && (
                          <span>Vehicle: {detail.conversation.context_json.vehicle.label}</span>
                        )}
                        <span>Tokens: {detail.conversation.total_tokens.toLocaleString()}</span>
                        <span>Avg Latency: {detail.conversation.avg_latency_ms} ms</span>
                      </div>
                    </div>

                    <div className="print:hidden flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => window.print()}>
                        <Printer className="me-1 h-3.5 w-3.5" /> Print
                      </Button>
                      <Link href={`/admin/ai/conversations/${detail.conversation.uuid}`}>
                        <Button size="sm" variant="outline">
                          <ExternalLink className="me-1 h-3.5 w-3.5" /> Full View
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => deleteMutation.mutate(detail.conversation.uuid)}
                        title="Delete conversation"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </div>
                  </div>

                  {/* Chronological User Chats & AI Replies */}
                  <div className="max-h-[620px] space-y-4 overflow-y-auto bg-[#F8F9FB] p-4">
                    {detail.messages.map((msg) => {
                      const isUser = msg.role === "user";
                      const productsCount = msg.structured_payload_json?.products?.length || 0;
                      const garagesCount = msg.structured_payload_json?.garages?.length || 0;
                      const scopeStatus = msg.structured_payload_json?.scope_status;
                      const safetyTriggered = Boolean(msg.safety_payload_json?.triggered);

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                        >
                          <div
                            className={`max-w-[90%] rounded-2xl border p-3.5 text-xs shadow-2xs ${
                              isUser
                                ? "border-[#181A1F] bg-[#181A1F] text-white"
                                : "border-[#E2E5EC] bg-white text-[#111111]"
                            }`}
                          >
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                              <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wide">
                                {isUser ? (
                                  <>
                                    <UserIcon className="h-3 w-3 text-[#E31824]" /> User Chat
                                  </>
                                ) : (
                                  <>
                                    <Bot className="h-3 w-3 text-[#E31824]" /> AI Assistant Reply
                                  </>
                                )}
                              </span>
                              <span className={isUser ? "text-slate-300" : "text-[#666D7A]"}>
                                {new Date(msg.created_at).toLocaleString()}
                              </span>
                            </div>

                            {isUser ? (
                              <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                            ) : (
                              <AiFormattedMessage content={msg.content} />
                            )}

                            {/* Assistant Grounding, Safety & Telemetry Badges */}
                            {!isUser && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#F0F2F6] pt-2 text-[10px]">
                                {safetyTriggered && (
                                  <Badge variant="danger">
                                    <ShieldAlert className="me-0.5 inline h-2.5 w-2.5" />
                                    Safety: {msg.safety_payload_json?.severity || "warning"}
                                  </Badge>
                                )}
                                {scopeStatus && scopeStatus !== "in_scope" && (
                                  <Badge variant="warning">Scope: {scopeStatus}</Badge>
                                )}
                                {productsCount > 0 && (
                                  <Badge variant="success">{productsCount} Grounded Parts</Badge>
                                )}
                                {garagesCount > 0 && (
                                  <Badge variant="default">
                                    <Wrench className="me-0.5 inline h-2.5 w-2.5" />
                                    {garagesCount} Garages
                                  </Badge>
                                )}
                                {msg.provider_slug && (
                                  <span className="rounded bg-[#F5F6F8] px-1.5 py-0.5 font-mono text-[#3F444E]">
                                    {msg.provider_slug} / {msg.model_identifier}
                                  </span>
                                )}
                                {((msg.input_tokens || 0) + (msg.output_tokens || 0)) > 0 && (
                                  <span className="text-[#666D7A]">
                                    {((msg.input_tokens || 0) + (msg.output_tokens || 0)).toLocaleString()} tok
                                  </span>
                                )}
                                {(msg.latency_ms || 0) > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-[#666D7A]">
                                    <Clock className="h-2.5 w-2.5" /> {msg.latency_ms}ms
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
