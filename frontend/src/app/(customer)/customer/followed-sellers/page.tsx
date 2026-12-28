"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Search, Star, Store, UserMinus } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ProductGridSkeleton } from "@/components/skeletons";
import { EmptyState, Input } from "@/components/ui/primitives";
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
  const [search, setSearch] = useState("");

  const { data: shops = [], isLoading } = useQuery({
    queryKey: ["customer-followed-sellers"],
    queryFn: async () => (await apiClient.get<ApiResponse<FollowedShop[]>>("/customer/followed-sellers")).data.data || [],
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shops.filter((s) => !q || s.name.toLowerCase().includes(q));
  }, [shops, search]);

  const handleUnfollow = async (shop: FollowedShop) => {
    const ok = await confirmAction({
      title: tr("Unfollow {name}?", { name: shop.name }),
      confirmButtonText: tr("Unfollow"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await apiClient.post(`/customer/followed-sellers/${shop.id}/toggle`);
      await notifySuccess(r.data.message || tr("Unfollowed seller"));
      qc.invalidateQueries({ queryKey: ["customer-followed-sellers"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <ProductGridSkeleton count={4} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Followed Sellers")}
        subtitle={tr("Stay up to date with new drops and deals from your favorite verified shops.")}
        badge={`${shops.length} ${tr("Shops")}`}
        actions={
          <Link href="/sellers" className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black">
            <Store className="h-3.5 w-3.5" /> {tr("Browse All Sellers")}
          </Link>
        }
      />

      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search followed sellers...")}
            className="border-[var(--admin-line)] bg-[var(--admin-raised)] ps-9 text-[var(--admin-ink)]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState
            icon={<Store className="h-10 w-10" />}
            title={tr("You are not following any sellers yet")}
            action={
              <Link href="/sellers" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Explore Verified Vendors")}
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <div key={s.id} className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                  {s.logo ? (
                    <img src={s.logo} alt={s.name} className="h-full w-full object-contain" />
                  ) : (
                    <Store className="h-5 w-5 text-[var(--admin-muted)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <Link href={`/shop/${s.slug}`} className="block truncate text-sm font-black text-[var(--admin-ink)] hover:underline">
                    {s.name}
                  </Link>
                  <p className="truncate text-xs text-[var(--admin-muted)]">{s.address || tr("Verified Storefront")}</p>
                  {Number(s.rating || 0) > 0 && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-amber-500">
                      <Star className="h-3 w-3 fill-current" /> {Number(s.rating).toFixed(1)}
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2 border-t border-[var(--admin-line)] pt-3">
                <Link
                  href={`/shop/${s.slug}`}
                  className="admin-accent-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black"
                >
                  {tr("Visit Shop")} <ExternalLink className="h-3 w-3" />
                </Link>
                <button
                  type="button"
                  onClick={() => handleUnfollow(s)}
                  className="rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-2 text-[var(--admin-danger)] cursor-pointer"
                  title={tr("Unfollow")}
                >
                  <UserMinus className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
