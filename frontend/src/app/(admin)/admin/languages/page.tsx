"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Input } from "@/components/ui/primitives";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";

interface LangRow {
  id: number;
  name: string;
  code: string;
  rtl: number;
  status: number;
}

export default function AdminLanguagesPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [rtl, setRtl] = useState(false);

  const { data: languages = [], isLoading } = useQuery({
    queryKey: ["admin-languages"],
    queryFn: async () => (await apiClient.get<ApiResponse<LangRow[]>>("/admin/languages")).data.data || [],
  });

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Languages & RTL Configuration"
        subtitle="Configure storefront and admin locales and RTL direction."
        badge={languages.length}
      />

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiClient.post("/admin/languages", { name, code, rtl });
            setName("");
            setCode("");
            setRtl(false);
            notify.success("Language added.");
            qc.invalidateQueries({ queryKey: ["admin-languages"] });
          } catch (err) {
            notify.error(getApiErrorMessage(err));
          }
        }}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--sg-border)] bg-white p-5"
      >
        <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Language Name" className="flex-1" />
        <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="ISO Code (e.g. fr)" className="w-32" />
        <label className="inline-flex items-center gap-1.5 text-xs font-bold">
          <input type="checkbox" checked={rtl} onChange={(e) => setRtl(e.target.checked)} /> RTL
        </label>
        <Button type="submit" size="sm">Add Language</Button>
      </form>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white divide-y divide-[var(--sg-border)]">
        {languages.map((l) => (
          <div key={l.id} className="flex items-center justify-between p-4 text-sm">
            <div>
              <span className="font-bold">{l.name}</span>
              <span className="ms-2 font-mono text-xs text-[var(--sg-muted)]">({l.code})</span>
              {l.rtl ? <Badge className="ms-2">RTL</Badge> : null}
            </div>
            <Button
              size="sm"
              variant={l.status ? "primary" : "outline"}
              onClick={async () => {
                await apiClient.post(`/admin/languages/${l.id}/toggle`);
                notify.success("Language status updated.");
                qc.invalidateQueries({ queryKey: ["admin-languages"] });
              }}
            >
              {l.status ? "Enabled" : "Disabled"}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
