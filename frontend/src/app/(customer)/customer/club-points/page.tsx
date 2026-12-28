"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, Coins, Crown, ShoppingBag, Sparkles } from "lucide-react";
import { baseCurrencySymbol } from "@/lib/currency";
import { apiClient } from "@/lib/api-client";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface ClubPointEntry {
  id: number;
  points: number;
  convert_status: number;
  order_id?: number;
  order?: { code?: string };
  created_at: string;
}

const TIERS = [
  { name: "Bronze", min: 0, max: 500 },
  { name: "Silver", min: 500, max: 1500 },
  { name: "Gold", min: 1500, max: 5000 },
  { name: "Platinum", min: 5000, max: 10000 },
];

export default function CustomerClubPointsPage() {
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [filter, setFilter] = useState<"all" | "available" | "redeemed">("all");
  const [simPoints, setSimPoints] = useState(100);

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
  const lifetimePts = availablePts + redeemedPts;

  const tierInfo = useMemo(() => {
    const current =
      [...TIERS].reverse().find((t) => lifetimePts >= t.min) || TIERS[0];
    const nextIdx = TIERS.findIndex((t) => t.name === current.name) + 1;
    const nextTier = TIERS[nextIdx] || null;
    const progress = nextTier
      ? Math.min(100, Math.round(((lifetimePts - current.min) / (nextTier.min - current.min)) * 100))
      : 100;
    const needed = nextTier ? Math.max(0, nextTier.min - lifetimePts) : 0;
    return { current, nextTier, progress, needed };
  }, [lifetimePts]);

  const filtered = useMemo(() => {
    return points.filter((p) => {
      if (filter === "available") return !p.convert_status;
      if (filter === "redeemed") return Boolean(p.convert_status);
      return true;
    });
  }, [points, filter]);

  // 10 points = 1 unit checkout discount preview
  const estAvailableDiscount = (availablePts / 10).toFixed(2);
  const estSimDiscount = (simPoints / 10).toFixed(2);

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Club Points & Checkout Rewards")}
        subtitle={tr("Earn loyalty points on every verified order and apply them as an instant discount at checkout.")}
        badge={`${availablePts} ${tr("Available pts")}`}
        actions={
          <Link
            href="/cart"
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black active:scale-[0.98]"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> {tr("Redeem at Checkout")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      {/* Tier Progress + Interactive Checkout Discount Estimator */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="admin-card relative overflow-hidden rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="admin-accent-badge inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider">
                <Crown className="h-3.5 w-3.5" /> {tierInfo.current.name} {tr("Member")}
              </span>
              <h2 className="mt-2.5 text-2xl font-black tabular-nums text-[var(--admin-ink)]">
                {availablePts.toLocaleString()} {tr("Points Available")}
              </h2>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">
                {tr("Worth approximately {sym}{val} in instant checkout savings (10 pts = {sym}1).", {
                  sym: baseCurrencySymbol(),
                  val: estAvailableDiscount,
                })}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 text-center">
              <p className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Lifetime")}</p>
              <p className="text-lg font-black tabular-nums text-[var(--admin-ink)]">
                {lifetimePts.toLocaleString()} {tr("pts")}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[var(--admin-ink)]">{tierInfo.current.name}</span>
              <span className="text-[var(--admin-muted)]">
                {tierInfo.nextTier
                  ? tr("{needed} pts to unlock {tier}", {
                      needed: tierInfo.needed.toLocaleString(),
                      tier: tierInfo.nextTier.name,
                    })
                  : tr("Top Loyalty Tier Unlocked!")}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[var(--admin-card)]">
              <div
                className="h-full rounded-full bg-[var(--admin-accent)] transition-all duration-500"
                style={{ width: `${tierInfo.progress}%` }}
              />
            </div>
          </div>
        </div>

        <div className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                {tr("Checkout Savings Calculator")}
              </span>
              <Sparkles className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-xs font-bold text-[var(--admin-muted)]">
                {simPoints.toLocaleString()} {tr("points")}
              </span>
              <span className="text-2xl font-black tabular-nums text-emerald-600">
                {baseCurrencySymbol()}
                {estSimDiscount} {tr("OFF")}
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={Math.max(1000, availablePts || 1000)}
              step={10}
              value={simPoints}
              onChange={(e) => setSimPoints(Number(e.target.value))}
              className="mt-3 w-full accent-[var(--admin-accent)] cursor-pointer"
            />
          </div>
          <p className="mt-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-2.5 text-[11px] text-[var(--admin-muted)]">
            {tr("Points apply directly at checkout as an instant discount — no wallet transfer required.")}
          </p>
        </div>
      </div>

      <StatStrip
        items={[
          { label: tr("Available Points"), value: `${availablePts} pts`, tone: "success" },
          { label: tr("Checkout Value"), value: `${baseCurrencySymbol()}${estAvailableDiscount}` },
          { label: tr("Redeemed Points"), value: `${redeemedPts} pts` },
          { label: tr("Ledger Entries"), value: points.length },
        ]}
      />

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
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Award className="h-10 w-10" />}
            title={tr("No club points earned yet")}
            description={tr("Complete storefront purchases to automatically collect loyalty reward points.")}
            action={
              <Link href="/search" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Start Shopping")}
              </Link>
            }
          />
        </div>
      ) : viewMode === "table" ? (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Reward Points")}</th>
                <th className="px-4 py-3 text-start">{tr("Order Reference")}</th>
                <th className="px-4 py-3 text-start">{tr("Status")}</th>
                <th className="px-4 py-3 text-end">{tr("Earned On")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((p) => (
                <tr key={p.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3 font-black text-amber-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Coins className="h-3.5 w-3.5" /> +{p.points} {tr("pts")}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[var(--admin-ink)]">
                    {p.order?.code ? (
                      <Link href={`/customer/orders/${p.order_id}`} className="hover:underline">
                        {p.order.code}
                      </Link>
                    ) : (
                      `#${p.id}`
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={p.convert_status ? "default" : "success"}>
                      {p.convert_status ? tr("Redeemed") : tr("Available for Checkout")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-end text-[var(--admin-muted)]">
                    {p.created_at ? new Date(p.created_at).toLocaleDateString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="admin-card flex items-center justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4"
            >
              <div>
                <p className="text-base font-black text-amber-500">
                  +{p.points} {tr("pts")}
                </p>
                <p className="text-[11px] text-[var(--admin-muted)]">
                  {p.created_at ? new Date(p.created_at).toLocaleDateString() : ""}
                </p>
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
