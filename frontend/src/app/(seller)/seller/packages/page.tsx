"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Crown, Loader2, Sparkles } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { TableSkeleton } from "@/components/skeletons";
import { baseCurrencySymbol } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface SellerPackageRow {
  id: number;
  name: string;
  amount: number;
  product_upload_limit: number;
  duration: number;
}

interface SellerPackagesPayload {
  addon_activated: boolean;
  packages: SellerPackageRow[];
  current_package_id?: number | null;
  product_upload_limit?: number;
  current_products_count?: number;
  package_invalid_at?: string | null;
  commission_percentage?: number;
}

export default function SellerPackagesPage() {
  const [requestingId, setRequestingId] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["seller-packages"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerPackagesPayload>>("/seller/packages")).data.data,
  });

  const handleRequestUpgrade = async (pkg: SellerPackageRow) => {
    const ok = await confirmAction({
      title: tr("Request upgrade to {name}?", { name: pkg.name }),
      text: `${pkg.amount} ${baseCurrencySymbol()} · ${pkg.product_upload_limit} ${tr("products")} · ${pkg.duration} ${tr("days")}`,
      confirmButtonText: tr("Send Upgrade Request"),
      icon: "question",
    });
    if (!ok) return;
    setRequestingId(pkg.id);
    try {
      await apiClient.post("/seller/support-tickets", {
        subject: `Plan Upgrade Request: ${pkg.name}`,
        details: `Requesting activation of seller package "${pkg.name}" (${pkg.amount} ${baseCurrencySymbol()}, up to ${pkg.product_upload_limit} products for ${pkg.duration} days).`,
      });
      await notifySuccess(tr("Upgrade request submitted to Marketplace Support."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setRequestingId(null);
    }
  };

  if (isLoading) return <TableSkeleton rows={4} cols={3} />;

  const limit = data?.product_upload_limit || 0;
  const used = data?.current_products_count || 0;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Seller Subscription Plans")}
        subtitle={tr("Review your current selling tier, product upload quota, and commission rate.")}
        badge={data?.addon_activated ? tr("Subscriptions Active") : tr("Standard Commission Plan")}
      />

      <StatStrip
        animate
        items={[
          { label: tr("Active Listings"), value: used },
          { label: tr("Upload Quota"), value: limit > 0 ? limit : tr("Unlimited"), tone: "success" },
          { label: tr("Shop Commission"), value: `${data?.commission_percentage ?? 0}%` },
          { label: tr("Plan Expiry"), value: data?.package_invalid_at || tr("No Expiry") },
        ]}
      />

      {/* Current Usage Card */}
      <div className="admin-card rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]">
              <Crown className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-[var(--admin-ink)]">
                {data?.addon_activated ? tr("Subscription Quota Usage") : tr("Standard Marketplace Plan")}
              </h2>
              <p className="text-xs text-[var(--admin-muted)]">
                {limit > 0
                  ? tr("You have published {used} of {limit} allowed products.", { used, limit })
                  : tr("Your seller account currently has unlimited standard catalog uploads.")}
              </p>
            </div>
          </div>
          {limit > 0 && <span className="font-mono text-xs font-black text-[var(--admin-ink)]">{pct}%</span>}
        </div>
        {limit > 0 && (
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--admin-bg)]">
            <div className="h-full rounded-full bg-[var(--admin-accent)] transition-all" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      {!data?.packages?.length ? (
        <div className="admin-card rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] p-12 text-center space-y-2">
          <Sparkles className="mx-auto h-9 w-9 text-[var(--admin-accent-strong)]" />
          <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Unlimited Standard Commission Plan Active")}</h3>
          <p className="mx-auto max-w-md text-xs text-[var(--admin-muted)]">
            {tr("No paid subscription tiers are required right now. You can upload and sell products directly under the standard marketplace commission schedule.")}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.packages.map((pkg) => {
            const isCurrent = data.current_package_id === pkg.id;
            return (
              <div
                key={pkg.id}
                className={`admin-card flex flex-col justify-between rounded-[24px] border p-6 space-y-5 ${
                  isCurrent
                    ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/30"
                    : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-black text-[var(--admin-ink)]">{pkg.name}</h3>
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" /> {tr("Active")}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-3xl font-black text-[var(--admin-ink)] tabular-nums">
                    {pkg.amount} <span className="text-base font-bold text-[var(--admin-muted)]">{baseCurrencySymbol()}</span>
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-[var(--admin-muted)]">
                    <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {tr("Up to {n} product listings", { n: pkg.product_upload_limit })}</li>
                    <li className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {tr("Valid for {n} days", { n: pkg.duration })}</li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || requestingId === pkg.id}
                  onClick={() => void handleRequestUpgrade(pkg)}
                  className="admin-accent-btn inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold disabled:opacity-45"
                >
                  {requestingId === pkg.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isCurrent ? tr("Current Plan") : tr("Request Upgrade")}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
