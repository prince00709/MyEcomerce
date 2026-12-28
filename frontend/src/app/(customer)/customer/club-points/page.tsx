"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Coins } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface ClubPointEntry {
  id: number;
  points: number;
  convert_status: number;
  created_at: string;
}

export default function CustomerClubPointsPage() {
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [filter, setFilter] = useState<"all" | "available" | "redeemed">("all");

  const { data: points = [], isLoading } = useQuery({
    queryKey: ["customer-club-points"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<ClubPointEntry[]>>("/customer/club-points");
      return r.data.data || [];
    },
  });

  const availablePts = useMemo(
    () => points.filter((p) => !p.convert_status).reduce((sum, p) => sum + Number(p.points || 0), 0),
    [points]
  );
  const redeemedPts = useMemo(
    () => points.filter((p) => Boolean(p.convert_status)).reduce((sum, p) => sum + Number(p.points || 0), 0),
    [points]
  );

  const filtered = useMemo(() => {
    return points.filter((p) => {
      if (filter === "available") return !p.convert_status;
      if (filter === "redeemed") return Boolean(p.convert_status);
      return true;
    });
  }, [points, filter]);

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Club Points & Checkout Rewards")}
        subtitle={tr("Earn points on every order and redeem them directly as an instant discount at checkout.")}
        badge={`${availablePts} ${tr("Available pts")}`}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Available Points")}</p>
          <p className="mt-1 text-2xl font-black text-[var(--admin-success)]">{availablePts} {tr("pts")}</p>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Redeemed at Checkout")}</p>
          <p className="mt-1 text-2xl font-black text-[var(--admin-ink)]">{redeemedPts} {tr("pts")}</p>
        </div>
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Total Entries")}</p>
          <p className="mt-1 text-2xl font-black text-[var(--admin-ink)]">{points.length}</p>
        </div>
      </div>

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
          {(["all", "available", "redeemed"] as const).map((st) => (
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
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState icon={<Award className="h-10 w-10" />} title={tr("No club points earned yet")} />
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Reward Points")}</th>
                <th className="px-4 py-3 text-start">{tr("Status")}</th>
                <th className="px-4 py-3 text-end">{tr("Earned On")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-black text-[var(--admin-warning)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Coins className="h-3.5 w-3.5" /> {p.points} {tr("pts")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={p.convert_status ? "default" : "success"}>
                      {p.convert_status ? tr("Redeemed") : tr("Available for Checkout")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-end text-[var(--admin-muted)]">{p.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <div key={p.id} className="admin-card flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <div>
                <p className="text-base font-black text-[var(--admin-warning)]">{p.points} {tr("pts")}</p>
                <p className="text-[11px] text-[var(--admin-muted)]">{p.created_at}</p>
              </div>
              <Badge tone={p.convert_status ? "default" : "success"}>
                {p.convert_status ? tr("Redeemed") : tr("Available")}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
