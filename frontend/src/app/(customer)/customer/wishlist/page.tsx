"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Heart, Search, ShoppingBag, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductGridSkeleton } from "@/components/skeletons";
import { EmptyState, Input } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

type RawWishlistEntry =
  | ProductCardItem
  | { wishlist_id?: number; id?: number; product?: ProductCardItem | null };

export default function CustomerWishlistPage() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("grid");
  const [search, setSearch] = useState("");

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["customer-wishlists"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<RawWishlistEntry[]>>("/customer/wishlists");
      const raw = Array.isArray(r.data.data) ? r.data.data : [];
      return raw
        .map((entry) =>
          entry && "product" in entry && entry.product
            ? entry.product
            : (entry as ProductCardItem)
        )
        .filter((p): p is ProductCardItem => Boolean(p && typeof p.id === "number"));
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [products, search]);

  const handleRemove = async (product: ProductCardItem) => {
    const ok = await confirmAction({
      title: tr("Remove from wishlist?"),
      text: product.name,
      confirmButtonText: tr("Remove"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.post("/customer/wishlists/toggle", { product_id: product.id });
      await notifySuccess(tr("Removed from wishlist"));
      qc.invalidateQueries({ queryKey: ["customer-wishlists"] });
      qc.invalidateQueries({ queryKey: ["customer-dashboard"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <ProductGridSkeleton count={4} />;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Saved Wishlist")}
        subtitle={tr("Your favorite products saved for quick checkout anytime.")}
        badge={`${products.length} ${tr("Saved")}`}
        actions={
          <Link href="/search" className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black">
            <ShoppingBag className="h-3.5 w-3.5" /> {tr("Browse Catalog")}
          </Link>
        }
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search saved products...")}
            className="border-[var(--admin-line)] bg-[var(--admin-raised)] ps-9 text-[var(--admin-ink)]"
          />
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10">
          <EmptyState
            icon={<Heart className="h-10 w-10" />}
            title={tr("Your wishlist is empty")}
            action={
              <Link href="/search" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Browse Products")}
              </Link>
            }
          />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((product) => (
            <div key={product.id} className="relative">
              <EcomerceNextProductCard product={product} />
              <button
                type="button"
                onClick={() => handleRemove(product)}
                className="absolute end-3 bottom-16 z-10 rounded-full border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] shadow cursor-pointer"
                title={tr("Remove")}
                aria-label={tr("Remove {name}", { name: product.name })}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Product")}</th>
                <th className="px-4 py-3 text-start">{tr("Price")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {p.thumbnail && (
                        <img src={p.thumbnail} alt={p.name} className="h-10 w-10 rounded-xl border border-[var(--admin-line)] object-cover" />
                      )}
                      <Link href={`/product/${p.slug}`} className="font-bold text-[var(--admin-ink)] hover:underline">
                        {p.name}
                      </Link>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-black text-[var(--admin-ink)]">{p.price_formatted}</td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/product/${p.slug}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)]"
                      >
                        {tr("View")} <ExternalLink className="h-3 w-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleRemove(p)}
                        className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
