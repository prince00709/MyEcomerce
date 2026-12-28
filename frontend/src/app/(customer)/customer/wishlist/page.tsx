"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  Heart,
  Scale,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { baseCurrencySymbol } from "@/lib/currency";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { AdminViewSwitcher, type WorkspaceViewMode } from "@/components/admin/AdminWorkspaceModal";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";
import { tr } from "@/lib/i18n";

type RawWishlistEntry =
  | ProductCardItem
  | { wishlist_id?: number; id?: number; product?: ProductCardItem | null };

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerWishlistPage() {
  const qc = useQueryClient();
  const addItem = useCartStore((s) => s.addItem);
  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);

  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("grid");
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "in_stock" | "on_sale">("all");
  const [sortBy, setSortBy] = useState<"default" | "price_asc" | "price_desc">("default");
  const [bulkAdding, setBulkAdding] = useState(false);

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

  const stats = useMemo(() => {
    const inStock = products.filter((p) => p.in_stock).length;
    const onSale = products.filter((p) => p.has_discount).length;
    const totalVal = products.reduce((sum, p) => sum + Number(p.price || 0), 0);
    return { inStock, onSale, totalVal };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !(p.brand?.name || "").toLowerCase().includes(q)) {
        return false;
      }
      if (stockFilter === "in_stock" && !p.in_stock) return false;
      if (stockFilter === "on_sale" && !p.has_discount) return false;
      return true;
    });
    if (sortBy === "price_asc") return [...list].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    if (sortBy === "price_desc") return [...list].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    return list;
  }, [products, search, stockFilter, sortBy]);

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

  const handleAddToCart = async (product: ProductCardItem) => {
    const ok = await addItem(product.id, 1, "", false);
    if (ok) {
      await notifySuccess(tr("Added {name} to your cart", { name: product.name }));
    }
  };

  const handleAddAllToCart = async () => {
    const available = filtered.filter((p) => p.in_stock);
    if (available.length === 0) {
      await notifyError(tr("No in-stock products available to add."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Add {count} items to cart?", { count: available.length }),
      text: tr("All in-stock saved products in your current list will be added to your cart."),
      confirmButtonText: tr("Add All to Cart"),
      icon: "question",
    });
    if (!ok) return;
    setBulkAdding(true);
    let added = 0;
    try {
      for (const p of available) {
        const res = await addItem(p.id, 1, "", false);
        if (res) added++;
      }
      await notifySuccess(tr("Added {count} products to your cart", { count: added }));
    } finally {
      setBulkAdding(false);
    }
  };

  if (isLoading) return <ProductGridSkeleton count={4} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Saved Wishlist")}
        subtitle={tr("Track price drops, stock status, and move your favorite items straight to cart.")}
        badge={`${products.length} ${tr("Saved")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {stats.inStock > 0 && (
              <button
                type="button"
                disabled={bulkAdding}
                onClick={handleAddAllToCart}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.98] disabled:opacity-50"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                {bulkAdding ? tr("Adding...") : tr("Add All In-Stock")}
              </button>
            )}
            <Link
              href="/search"
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black active:scale-[0.98]"
            >
              <ShoppingBag className="h-3.5 w-3.5" /> {tr("Explore Catalog")}
            </Link>
          </div>
        }
      />

      <StatStrip
        items={[
          { label: tr("Total Saved"), value: products.length },
          { label: tr("Ready In Stock"), value: stats.inStock, tone: "success" },
          { label: tr("On Sale Now"), value: stats.onSale, tone: stats.onSale > 0 ? "warning" : "default" },
          {
            label: tr("Wishlist Value"),
            value: `${baseCurrencySymbol()}${stats.totalVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
          },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search saved products or brand...")}
              className={`ps-9 ${fieldCls}`}
            />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
            {(
              [
                { id: "all", label: tr("All") },
                { id: "in_stock", label: tr("In Stock") },
                { id: "on_sale", label: tr("On Sale") },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStockFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  stockFilter === tab.id
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "default" | "price_asc" | "price_desc")}
            className={`h-9 w-auto min-w-[140px] text-xs font-bold ${fieldCls}`}
          >
            <option value="default">{tr("Recently Saved")}</option>
            <option value="price_asc">{tr("Price: Low to High")}</option>
            <option value="price_desc">{tr("Price: High to Low")}</option>
          </Select>
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Heart className="h-10 w-10" />}
            title={products.length === 0 ? tr("Your wishlist is empty") : tr("No matching saved products")}
            description={tr("Tap the heart icon on any product in the storefront to bookmark it here.")}
            action={
              <Link href="/search" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Browse Products")}
              </Link>
            }
          />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => {
            const inCompare = compareIds.includes(p.id);
            return (
              <div
                key={p.id}
                className="admin-card group flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] transition hover:border-[var(--admin-accent-border)]"
              >
                <div>
                  <div className="relative aspect-[4/3] overflow-hidden bg-[var(--admin-bg)] p-4">
                    <Link href={`/product/${p.slug}`} className="block h-full w-full">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.thumbnail || "/placeholder.svg"}
                        alt={p.name}
                        className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                      />
                    </Link>
                    <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
                      {p.has_discount && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white shadow-xs">
                          <Sparkles className="h-2.5 w-2.5" /> {tr("Sale")}
                        </span>
                      )}
                      <Badge tone={p.in_stock ? "success" : "danger"}>
                        {p.in_stock ? tr("In Stock") : tr("Out of Stock")}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(p)}
                      title={tr("Remove from wishlist")}
                      aria-label={tr("Remove {name}", { name: p.name })}
                      className="absolute end-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] text-[var(--admin-danger)] transition hover:scale-105 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5 p-4">
                    {p.brand?.name && (
                      <p className="text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                        {p.brand.name}
                      </p>
                    )}
                    <Link
                      href={`/product/${p.slug}`}
                      className="line-clamp-2 text-sm font-black text-[var(--admin-ink)] hover:underline"
                    >
                      {p.name}
                    </Link>
                    <div className="flex items-baseline gap-2 pt-1">
                      <span className="text-base font-black tabular-nums text-[var(--admin-ink)]">
                        {p.price_formatted}
                      </span>
                      {p.has_discount && p.old_price_formatted && (
                        <span className="text-xs line-through tabular-nums text-[var(--admin-muted)]">
                          {p.old_price_formatted}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 border-t border-[var(--admin-line)] p-3.5">
                  <button
                    type="button"
                    disabled={!p.in_stock}
                    onClick={() => handleAddToCart(p)}
                    className="admin-accent-btn inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-black cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    {p.in_stock ? tr("Add to Cart") : tr("Unavailable")}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCompare(p.id)}
                    title={inCompare ? tr("In Compare List") : tr("Compare Product")}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer ${
                      inCompare
                        ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                        : "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    {inCompare ? <CheckCircle2 className="h-4 w-4" /> : <Scale className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Product")}</th>
                <th className="px-4 py-3 text-start">{tr("Stock")}</th>
                <th className="px-4 py-3 text-start">{tr("Price")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((p) => (
                <tr key={p.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {p.thumbnail && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.thumbnail}
                          alt={p.name}
                          className="h-11 w-11 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] object-contain p-1"
                        />
                      )}
                      <div>
                        <Link href={`/product/${p.slug}`} className="font-black text-[var(--admin-ink)] hover:underline">
                          {p.name}
                        </Link>
                        {p.brand?.name && (
                          <p className="text-[10px] text-[var(--admin-muted)]">{p.brand.name}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={p.in_stock ? "success" : "danger"}>
                      {p.in_stock ? tr("In Stock") : tr("Out of Stock")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-black tabular-nums text-[var(--admin-ink)]">
                    {p.price_formatted}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!p.in_stock}
                        onClick={() => handleAddToCart(p)}
                        className="admin-accent-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer disabled:opacity-45"
                      >
                        <ShoppingCart className="h-3 w-3" /> {tr("Add")}
                      </button>
                      <Link
                        href={`/product/${p.slug}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-ink)]"
                      >
                        {tr("View")} <ExternalLink className="h-3 w-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleRemove(p)}
                        className="rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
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
