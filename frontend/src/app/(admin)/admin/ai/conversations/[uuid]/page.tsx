"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bot, Clock, Printer, ShieldAlert, User as UserIcon } from "lucide-react";
import { AiAdminNavBar } from "@/components/admin/ai/AiAdminNavBar";
import { AiFormattedMessage } from "@/components/ai/AiFormattedMessage";
import { Badge, Button, ErrorState } from "@/components/ui/primitives";
import { TableSkeleton } from "@/components/skeletons";
import { apiClient } from "@/lib/api-client";
import type { ApiResponse } from "@/types";
import type { AdminAiConversationDetail } from "@/types/ai";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

export default function AdminAiConversationDetailPage() {
  const params = useParams();
  const uuid = String(params?.uuid || "");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-ai-conversation-detail-page", uuid],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<AdminAiConversationDetail>>(`/admin/ai/conversations/${uuid}`))
        .data.data,
    enabled: Boolean(uuid),
  });

  return (
    <div className="space-y-5">
      <div className="print:hidden space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link href="/admin/ai/conversations">
              <Button size="sm" variant="outline">
                <ArrowLeft className="me-1.5 h-3.5 w-3.5" /> {tr("Back to Chat History")}</Button>
            </Link>
            <Link href="/admin/reports?tab=ai_conversations">
              <Button size="sm" variant="outline">{tr("AI Chats Report")}</Button>
            </Link>
          </div>
          <Button size="sm" variant="primary" onClick={() => window.print()}>
            <Printer className="me-1.5 h-3.5 w-3.5" /> {tr("Print Transcript")}</Button>
        </div>
        <AiAdminNavBar />
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} cols={3} />
      ) : isError || !data ? (
        <ErrorState title={tr("Conversation not found")} onRetry={() => refetch()} />
      ) : (
        <article className="overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white shadow-sm">
          {/* Branded Transcript Header */}
          <header className="border-b border-[#E2E5EC] bg-[#0E1015] p-6 text-white">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-[#E31824]">
                  {tr("ecomerceNext AI Assistant Transcript")}</div>
                <h1 className="mt-1 text-xl font-extrabold">{data.conversation.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                  <span>
                    {tr("Participant:")}{" "}
                    <strong className="text-white">
                      {data.conversation.user
                        ? `${data.conversation.user.name} (${data.conversation.user.email})`
                        : tr("Guest Visitor")}
                    </strong>
                  </span>
                  <span>{tr("UUID:")}{" "}{data.conversation.uuid}</span>
                  <span>{tr("Language:")}{" "}{data.conversation.language.toUpperCase()}</span>
                  <span>{tr("Source:")}{" "}{data.conversation.entry_source}</span>
                </div>
              </div>
              <div className="text-end text-xs text-slate-300">
                <div>{tr("Messages:")}{" "}{data.messages.length}</div>
                <div>{tr("Total Tokens:")}{" "}{data.conversation.total_tokens.toLocaleString(intlLocale())}</div>
                <div>{tr("Avg Latency:")}{" "}{data.conversation.avg_latency_ms} ms</div>
              </div>
            </div>
          </header>

          {/* Messages */}
          <div className="space-y-4 p-6">
            {data.messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`rounded-2xl border p-4 text-xs ${
                    isUser
                      ? "border-[#CBD1DC] bg-[#F8F9FB]"
                      : "border-emerald-200 bg-emerald-50/30"
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold uppercase text-[#111111]">
                      {isUser ? (
                        <>
                          <UserIcon className="h-3.5 w-3.5 text-[#E31824]" /> {tr("User Chat")}</>
                      ) : (
                        <>
                          <Bot className="h-3.5 w-3.5 text-emerald-700" /> {tr("AI Assistant Reply")}</>
                      )}
                    </span>
                    <span className="text-[11px] text-[#666D7A]">
                      {new Date(msg.created_at).toLocaleString(intlLocale())}
                    </span>
                  </div>

                  {isUser ? (
                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#181A1F]">
                      {msg.content}
                    </div>
                  ) : (
                    <AiFormattedMessage content={msg.content} />
                  )}

                  {!isUser && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E2E5EC] pt-2 text-[11px] text-[#666D7A]">
                      {msg.safety_payload_json?.triggered && (
                        <Badge variant="danger">
                          <ShieldAlert className="me-1 inline h-3 w-3" />
                          {tr("Safety Triggered (")}{msg.safety_payload_json.severity})
                        </Badge>
                      )}
                      {msg.provider_slug && (
                        <span className="font-mono">
                          {msg.provider_slug} / {msg.model_identifier}
                        </span>
                      )}
                      <span>
                        {tr("Tokens:")}{" "}{((msg.input_tokens || 0) + (msg.output_tokens || 0)).toLocaleString(intlLocale())}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {msg.latency_ms || 0} ms
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </article>
      )}
    </div>
  );
}
