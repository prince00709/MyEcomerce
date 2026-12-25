"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, Plus } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { Button, EmptyState, Input, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerSupportTicketsPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const [openForm, setOpenForm] = useState(false);
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["customer-tickets"],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<Array<{ id: number; code: number; subject: string; status: string; created_at: string }>>
      >("/customer/support-tickets");
      return r.data.data || [];
    },
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post("/customer/support-tickets", { subject, details });
      notify.success(r.data.message);
      setSubject("");
      setDetails("");
      setOpenForm(false);
      qc.invalidateQueries({ queryKey: ["customer-tickets"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "تذاكر الدعم الفني" : "Support Tickets"}
        </h1>
        <Button size="sm" onClick={() => setOpenForm((v) => !v)}>
          <Plus className="h-4 w-4" />
          {isArabic ? "تذكرة جديدة" : "New Ticket"}
        </Button>
      </div>

      {openForm && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "الموضوع *" : "Subject *"}</label>
            <Input required value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{isArabic ? "التفاصيل *" : "Details *"}</label>
            <Textarea required rows={4} value={details} onChange={(e) => setDetails(e.target.value)} />
          </div>
          <Button type="submit">{isArabic ? "إرسال التذكرة" : "Create Ticket"}</Button>
        </form>
      )}

      {tickets.length === 0 ? (
        <EmptyState icon={<LifeBuoy className="h-10 w-10" />} title={isArabic ? "لا توجد تذاكر دعم" : "No support tickets yet"} />
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div>
                <div className="font-bold text-[var(--sg-ink)]">#{t.code} — {t.subject}</div>
                <div className="text-xs text-[var(--sg-muted)]">{t.created_at}</div>
              </div>
              <span className="rounded-full bg-[var(--sg-surface)] px-3 py-1 text-xs font-bold uppercase">{t.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
