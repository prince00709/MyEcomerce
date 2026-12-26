"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Input, Textarea } from "@/components/ui/primitives";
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

export default function SellerSupportTicketsPage() {
  const qc = useQueryClient();
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["seller-tickets"],
    queryFn: async () => (await apiClient.get<ApiResponse<SellerTicket[]>>("/seller/support-tickets")).data.data || [],
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const r = await apiClient.post("/seller/support-tickets", { subject, details });
      notify.success(r.data.message);
      setSubject("");
      setDetails("");
      qc.invalidateQueries({ queryKey: ["seller-tickets"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <LifeBuoy className="h-5 w-5 text-[var(--sg-red)]" />
        <h1 className="text-xl font-extrabold">{tr("Seller Support Desk")}</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-5">
          <h2 className="text-sm font-extrabold">{tr("Open Support Ticket")}</h2>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Subject")}</label>
            <Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tr("Payout question, listing issue, etc.")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{tr("Details")}</label>
            <Textarea required rows={4} value={details} onChange={(e) => setDetails(e.target.value)} />
          </div>
          <Button type="submit" disabled={submitting} className="w-full">{submitting ? tr("Sending...") : tr("Submit Ticket")}</Button>
        </form>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-7 space-y-3">
          <h2 className="text-sm font-extrabold">{tr("My Tickets (")}{tickets.length})</h2>
          {tickets.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--sg-muted)]">{tr("No support tickets submitted yet.")}</p>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="rounded-xl border border-[var(--sg-border)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold">#{t.code} — {t.subject}</span>
                  <Badge tone={t.status === "solved" ? "success" : "warning"}>{t.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--sg-muted)]">{t.details}</p>
                <div className="mt-2 text-[11px] text-[var(--sg-muted)]">{t.created_at} • {t.replies_count} replies</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
