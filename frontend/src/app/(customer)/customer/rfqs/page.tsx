"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, Plus } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { Button, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerRfqsPage() {
  const { isArabic } = useApp();
  const { data: rfqs = [], isLoading } = useQuery({
    queryKey: ["customer-rfqs"],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<
          Array<{
            id: number;
            reference_code: string;
            company_name: string;
            status: string;
            quoted_total?: number;
            admin_notes?: string;
            created_at: string;
            items?: Array<{ id: number; part_name: string; quantity: number }>;
          }>
        >
      >("/customer/rfqs");
      return r.data.data || [];
    },
  });

  if (isLoading) return <TableSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "طلبات عروض الأسعار RFQ" : "My Requests for Quotation (RFQs)"}
        </h1>
        <Link href="/rfq">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            {isArabic ? "طلب عرض سعر جديد" : "New RFQ"}
          </Button>
        </Link>
      </div>

      {rfqs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-10 w-10" />}
          title={isArabic ? "لم ترسل أي طلبات تسعير بعد" : "No RFQs submitted yet"}
          action={
            <Link href="/rfq">
              <Button>{isArabic ? "اطلب تسعيرة جملة" : "Submit First RFQ"}</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {rfqs.map((rfq) => (
            <div key={rfq.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-sm font-extrabold text-[var(--sg-black)]">
                    {rfq.reference_code}
                  </span>
                  <span className="ms-2 text-xs text-[var(--sg-muted)]">{rfq.company_name}</span>
                </div>
                <span className="rounded-full bg-[var(--sg-surface)] px-3 py-1 text-xs font-bold uppercase">
                  {rfq.status}
                </span>
              </div>
              {rfq.quoted_total && (
                <div className="mt-2 text-sm font-extrabold text-emerald-700">
                  {isArabic ? "السعر المعروض:" : "Quoted Total:"} {rfq.quoted_total} SAR
                </div>
              )}
              {rfq.admin_notes && <p className="mt-1 text-xs text-[var(--sg-muted)]">{rfq.admin_notes}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
