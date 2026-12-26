"use client";

import React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Store, UserMinus } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface FollowedShop {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  rating: number;
  address: string | null;
}

export default function CustomerFollowedSellersPage() {
  const qc = useQueryClient();
  const { data: shops = [], isLoading } = useQuery({
    queryKey: ["customer-followed-sellers"],
    queryFn: async () => (await apiClient.get<ApiResponse<FollowedShop[]>>("/customer/followed-sellers")).data.data || [],
  });

  const handleUnfollow = async (id: number) => {
    try {
      const r = await apiClient.post(`/customer/followed-sellers/${id}/toggle`);
      notify.success(r.data.message);
      qc.invalidateQueries({ queryKey: ["customer-followed-sellers"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <ProductGridSkeleton count={4} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold">{tr("Followed Sellers (")}{shops.length})</h1>
        <Link href="/sellers"><Button size="sm" variant="outline">{tr("Browse All Sellers")}</Button></Link>
      </div>

      {shops.length === 0 ? (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-10 text-center">
          <Store className="mx-auto h-10 w-10 text-[var(--sg-muted)]" />
          <p className="mt-3 text-sm font-bold">{tr("You are not following any sellers yet.")}</p>
          <Link href="/sellers" className="mt-4 inline-block"><Button size="sm">{tr("Explore Verified Vendors")}</Button></Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shops.map((s) => (
            <div key={s.id} className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]">
                  {s.logo ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={s.logo} alt={s.name} className="h-full w-full object-contain" />
                  ) : (
                    <Store className="h-5 w-5 text-[var(--sg-red)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <Link href={`/shop/${s.slug}`} className="truncate font-extrabold text-sm hover:text-[var(--sg-red)] block">
                    {s.name}
                  </Link>
                  <p className="truncate text-xs text-[var(--sg-muted)]">{s.address || tr("Saudi Arabia")}</p>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Link href={`/shop/${s.slug}`} className="flex-1"><Button size="sm" variant="outline" className="w-full">{tr("Visit Shop")}</Button></Link>
                <Button size="sm" variant="ghost" onClick={() => handleUnfollow(s.id)}>
                  <UserMinus className="h-4 w-4 text-red-600" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
