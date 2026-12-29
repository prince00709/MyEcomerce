"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Gift, Layers, ShoppingCart, Sparkles } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { Button, EmptyState, ErrorState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface BundleSlotStock {
  id: number;
  variant: string;
  label: string;
  sku: string | null;
  price: number;
  price_formatted: string;
  available_qty: number | null;
  in_stock: boolean;
  image: string | null;
}

interface BundleSlotItem {
  slot_item_id: number;
  product_id: number;
  name: string;
  slug: string;
  thumbnail: string;
  pinned_stock_id: number | null;
  unit_price: number;
  unit_price_formatted: string;
  in_stock: boolean;
  stocks: BundleSlotStock[];
}

interface BundleSlot {
  id: number;
  name: string;
  min_qty: number;
  max_qty: number;
  is_required: boolean;
  allow_duplicates: boolean;
  discount_type: string;
  discount_value: number;
  is_free: boolean;
  items: BundleSlotItem[];
}

interface SelectionEntry {
  slot_id: number;
  product_id: number;
  product_stock_id?: number;
  variation?: string;
  qty: number;
}

interface LivePricing {
  bundle_total: number;
  bundle_total_formatted: string;
  standalone_total: number;
  standalone_total_formatted: string;
  real_savings: number;
  real_savings_formatted: string;
  savings_pct: number;
  in_stock: boolean;
}

export default function BundleOrderPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { isFeatureEnabled } = useApp();
  const fetchCart = useCartStore((s) => s.fetchCart);
  const enabled = isFeatureEnabled("products.groups");

  const [selections, setSelections] = useState<SelectionEntry[]>([]);
  const [livePrice, setLivePrice] = useState<LivePricing | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["storefront-bundle-detail", params.slug],
    enabled: enabled && Boolean(params.slug),
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            bundle: {
              id: number;
              name: string;
              slug: string;
              thumbnail: string;
              description: string;
              pricing_mode: string;
              in_stock: boolean;
            };
            slots: BundleSlot[];
            default_preview: LivePricing & { default_selections?: SelectionEntry[] };
          }>
        >(`/bundles/${params.slug}`)
      ).data.data,
  });

  useEffect(() => {
    if (!data) return;
    setSelections(data.default_preview?.default_selections || []);
    setLivePrice(data.default_preview || null);
    setPriceError(null);
  }, [data]);

  // Live pricing recalculation whenever slot selections change
  useEffect(() => {
    if (!data?.bundle || selections.length === 0) return;
    let cancelled = false;
    apiClient
      .post<ApiResponse<LivePricing>>(`/bundles/${data.bundle.slug}/price`, { selections })
      .then((res) => {
        if (!cancelled && res.data.success) {
          setLivePrice(res.data.data);
          setPriceError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPriceError(getApiErrorMessage(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [data?.bundle, selections]);

  const selectionBySlot = useMemo(() => {
    const map = new Map<number, SelectionEntry[]>();
    for (const s of selections) {
      map.set(s.slot_id, [...(map.get(s.slot_id) || []), s]);
    }
    return map;
  }, [selections]);

  const toggleProductInSlot = (slot: BundleSlot, item: BundleSlotItem) => {
    const defaultStock =
      (item.pinned_stock_id ? item.stocks.find((s) => s.id === item.pinned_stock_id) : null) ||
      item.stocks.find((s) => s.in_stock) ||
      item.stocks[0];

    setSelections((prev) => {
      const slotEntries = prev.filter((x) => x.slot_id === slot.id);
      const others = prev.filter((x) => x.slot_id !== slot.id);
      const existing = slotEntries.find((x) => x.product_id === item.product_id);

      // Single-item slot: replace directly
      if (slot.max_qty === 1) {
        if (existing && !slot.is_required) {
          return others;
        }
        return [
          ...others,
          {
            slot_id: slot.id,
            product_id: item.product_id,
            product_stock_id: defaultStock?.id,
            variation: defaultStock?.variant ?? "",
            qty: 1,
          },
        ];
      }

      // Multi-item slot
      if (existing && !slot.allow_duplicates) {
        return [...others, ...slotEntries.filter((x) => x.product_id !== item.product_id)];
      }
      const totalInSlot = slotEntries.reduce((sum, x) => sum + x.qty, 0);
      if (totalInSlot >= slot.max_qty) {
        notify.info(tr("Maximum {max} item(s) allowed in {name}", { max: slot.max_qty, name: slot.name }));
        return prev;
      }
      if (existing && slot.allow_duplicates) {
        return [
          ...others,
          ...slotEntries.map((x) => (x.product_id === item.product_id ? { ...x, qty: x.qty + 1 } : x)),
        ];
      }
      return [
        ...others,
        ...slotEntries,
        {
          slot_id: slot.id,
          product_id: item.product_id,
          product_stock_id: defaultStock?.id,
          variation: defaultStock?.variant ?? "",
          qty: 1,
        },
      ];
    });
  };

  const updateSlotItemVariant = (slotId: number, productId: number, stock: BundleSlotStock) => {
    setSelections((prev) =>
      prev.map((x) =>
        x.slot_id === slotId && x.product_id === productId
          ? { ...x, product_stock_id: stock.id, variation: stock.variant }
          : x,
      ),
    );
  };

  const handleAddBundle = async (buyNow = false) => {
    if (!data?.bundle) return;
    setAdding(true);
    try {
      const res = await apiClient.post("/cart/bundles", {
        bundle_id: data.bundle.id,
        selections,
      });
      await fetchCart();
      notify.success(res.data.message || tr("Bundle added to cart"));
      if (buyNow) router.push("/checkout");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  if (!enabled) {
    return (
      <div className="sg-container py-16">
        <EmptyState
          title={tr("Bundles Unavailable")}
          description={tr("Group product bundles are currently disabled.")}
          action={<Link href="/search"><Button>{tr("Browse Products")}</Button></Link>}
        />
      </div>
    );
  }

  if (isLoading) {
    return <div className="sg-container py-16 text-center text-sm text-[var(--sg-muted)]">{tr("Loading bundle...")}</div>;
  }

  if (isError || !data) {
    return (
      <div className="sg-container py-10">
        <ErrorState title={tr("Bundle Not Found")} message={tr("This bundle is unavailable.")} onRetry={() => refetch()} />
      </div>
    );
  }

  const { bundle, slots } = data;
  const canOrder = Boolean(livePrice && livePrice.in_stock && !priceError && selections.length > 0);

  return (
    <div className="bg-[var(--sg-surface)] py-8 pb-16">
      <div className="sg-container space-y-6">
        <Link href="/bundles" className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-red)]">
          <ArrowLeft className="h-3.5 w-3.5" /> {tr("All Bundles")}
        </Link>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Bundle Header + Slot Builder */}
          <div className="lg:col-span-8 space-y-6">
            <div className="overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white p-5">
              <div className="flex flex-col gap-5 sm:flex-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={bundle.thumbnail}
                  alt={bundle.name}
                  className="h-40 w-full rounded-xl object-cover sm:w-52 shrink-0"
                />
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sg-red)]/10 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--sg-red)]">
                    <Layers className="h-3 w-3" /> {slots.length} {tr("Slots")}
                  </span>
                  <h1 className="text-2xl font-extrabold text-[var(--sg-black)]">{bundle.name}</h1>
                  {bundle.description && (
                    <p className="text-sm text-[var(--sg-muted)] leading-relaxed">{bundle.description}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Slot Cards */}
            {slots.map((slot, sIdx) => {
              const picked = selectionBySlot.get(slot.id) || [];
              const pickedQty = picked.reduce((sum, x) => sum + x.qty, 0);
              return (
                <div key={slot.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sg-border)] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--sg-red)] text-xs font-extrabold text-white">
                        {sIdx + 1}
                      </span>
                      <h2 className="text-base font-extrabold text-[var(--sg-black)]">{slot.name}</h2>
                      {slot.is_free && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                          <Gift className="h-3 w-3" /> {tr("FREE")}
                        </span>
                      )}
                      {slot.is_required ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {tr("Required")}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                          {tr("Optional")}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-[var(--sg-muted)]">
                      {tr("Selected {picked} / {range}", {
                        picked: pickedQty,
                        range: slot.min_qty === slot.max_qty ? String(slot.max_qty) : `${slot.min_qty}–${slot.max_qty}`,
                      })}
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {slot.items.map((item) => {
                      const entry = picked.find((x) => x.product_id === item.product_id);
                      const isSelected = Boolean(entry);
                      return (
                        <div
                          key={item.slot_item_id}
                          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
                            isSelected
                              ? "border-[var(--sg-red)] bg-[var(--sg-red)]/5 ring-1 ring-[var(--sg-red)]/30"
                              : "border-[var(--sg-border)] bg-white hover:border-[var(--sg-red)]/50"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={!item.in_stock}
                            onClick={() => toggleProductInSlot(slot, item)}
                            className="flex items-start gap-3 text-start cursor-pointer disabled:opacity-50"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.thumbnail}
                              alt={item.name}
                              className="h-14 w-14 shrink-0 rounded-lg border border-[var(--sg-border)] object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="line-clamp-2 text-xs font-extrabold text-[var(--sg-black)]">
                                  {item.name}
                                </p>
                                {isSelected && (
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--sg-red)] text-white">
                                    <Check className="h-3 w-3" />
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-xs">
                                {slot.is_free ? (
                                  <span className="font-extrabold text-emerald-700">{tr("Free Gift")}</span>
                                ) : (
                                  <span className="font-bold text-[var(--sg-ink)]">{item.unit_price_formatted}</span>
                                )}
                                {!item.in_stock && (
                                  <span className="text-[10px] font-bold text-rose-600">{tr("Out of Stock")}</span>
                                )}
                                {entry && entry.qty > 1 && (
                                  <span className="rounded bg-[var(--sg-red)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                    × {entry.qty}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {isSelected && item.stocks.length > 1 && !item.pinned_stock_id && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[var(--sg-border)] pt-2">
                              {item.stocks.map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  disabled={!st.in_stock}
                                  onClick={() => updateSlotItemVariant(slot.id, item.product_id, st)}
                                  className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold cursor-pointer disabled:opacity-40 ${
                                    entry?.product_stock_id === st.id
                                      ? "border-[var(--sg-red)] bg-[var(--sg-red)] text-white"
                                      : "border-[var(--sg-border)] bg-white text-[var(--sg-ink)]"
                                  }`}
                                >
                                  {st.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Sticky Summary & Order CTA */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
              <h2 className="text-base font-extrabold text-[var(--sg-black)]">{tr("Your Bundle Summary")}</h2>

              {priceError && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                  {priceError}
                </div>
              )}

              {livePrice && (
                <div className="space-y-2 border-t border-[var(--sg-border)] pt-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-bold text-[var(--sg-muted)]">{tr("Bundle Total")}</span>
                    <span className="text-2xl font-extrabold text-[var(--sg-red)]">
                      {livePrice.bundle_total_formatted}
                    </span>
                  </div>
                  {livePrice.real_savings > 0 && (
                    <>
                      <div className="flex justify-between text-xs text-[var(--sg-muted)]">
                        <span>{tr("If bought separately")}</span>
                        <span className="line-through">{livePrice.standalone_total_formatted}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-700">
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="h-3.5 w-3.5" /> {tr("Real Savings")}
                        </span>
                        <span>
                          {livePrice.real_savings_formatted} ({livePrice.savings_pct}%)
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="space-y-2 pt-2">
                <Button
                  type="button"
                  size="lg"
                  disabled={!canOrder || adding}
                  onClick={() => void handleAddBundle(false)}
                  className="w-full"
                >
                  <ShoppingCart className="h-4 w-4" />
                  {adding ? tr("Adding...") : tr("Add Bundle to Cart")}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  disabled={!canOrder || adding}
                  onClick={() => void handleAddBundle(true)}
                  className="w-full"
                >
                  {tr("Buy Bundle Now")}
                </Button>
              </div>
              <p className="text-[11px] text-[var(--sg-muted)]">
                {tr("Coupons do not apply to bundle lines. Each selected item's stock is verified and reserved cleanly.")}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
