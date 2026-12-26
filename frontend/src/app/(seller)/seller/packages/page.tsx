"use client";

import React from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import { useQuery } from "@tanstack/react-query";
import { Crown } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { TableSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

export default function SellerPackagesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["seller-packages"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ addon_activated: boolean; packages: Array<{ id: number; name: string; amount: number; product_upload_limit: number; duration: number }> }>>("/seller/packages")).data.data,
  });

  if (isLoading) return <TableSkeleton rows={4} cols={3} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-extrabold">
          <Crown className="h-5 w-5 text-[var(--sg-red)]" /> {tr("Seller Subscription Packages")}</h1>
        <Badge tone={data?.addon_activated ? "success" : "warning"}>
          {data?.addon_activated ? tr("Subscription Addon Active") : tr("Addon Inactive (Unlimited Standard Plan)")}
        </Badge>
      </div>

      {!data?.packages?.length ? (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-10 text-center text-sm text-[var(--sg-muted)]">
          {tr("No paid seller subscription packages are configured. Your seller account currently operates on the standard marketplace commission plan.")}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.packages.map((pkg) => (
            <div key={pkg.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
              <div className="text-base font-black">{pkg.name}</div>
              <div className="mt-2 text-2xl font-black text-[var(--sg-red)]">{pkg.amount} {baseCurrencySymbol()}</div>
              <div className="mt-2 text-xs text-[var(--sg-muted)]">
                {tr("Up to")}{" "}{pkg.product_upload_limit} {tr("products •")}{" "}{pkg.duration} days
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
