"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { baseCurrencySymbol } from "@/lib/currency";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Button, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { flattenCategoryTree, type CategoryTreeNode, type FqBoughtProduct } from "./types";
import { tr } from "@/lib/i18n";

interface FrequentlyBoughtSelectorProps {
  scope: "admin" | "seller";
  selectionType: "product" | "category";
  selectedProducts: FqBoughtProduct[];
  selectedCategoryId: string;
  categories: CategoryTreeNode[];
  onChange: (patch: {
    frequently_bought_selection_type?: "product" | "category";
    fq_bought_products?: FqBoughtProduct[];
    fq_bought_product_category_id?: string;
  }) => void;
}

export function FrequentlyBoughtSelector({
  scope,
  selectionType,
  selectedProducts,
  selectedCategoryId,
  categories,
  onChange,
}: FrequentlyBoughtSelectorProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<FqBoughtProduct[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [modalOpen]);

  const flatCats = flattenCategoryTree(categories);

  const { data: searchResults = [], isLoading } = useQuery({
    queryKey: ["fq-bought-search", scope, search],
    enabled: modalOpen,
    queryFn: async () => {
      const endpoint = scope === "admin" ? "/admin/products" : "/seller/products";
      const res = await apiClient.get<ApiResponse<FqBoughtProduct[]>>(endpoint, {
        params: { search: search || undefined, per_page: 24 },
      });
      return res.data.data || [];
    },
  });

  const openModal = () => {
    setPicked(selectedProducts);
    setModalOpen(true);
  };

  const toggleProduct = (prod: FqBoughtProduct) => {
    const exists = picked.some((p) => p.id === prod.id);
    setPicked(exists ? picked.filter((p) => p.id !== prod.id) : [...picked, prod]);
  };

  const confirmModal = () => {
    onChange({ fq_bought_products: picked });
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-6">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-800">
          <input
            type="radio"
            name="frequently_bought_selection_type"
            checked={selectionType === "product"}
            onChange={() => onChange({ frequently_bought_selection_type: "product" })}
            className="h-4 w-4 accent-[var(--sg-red)]"
          />
          {tr("Select Product")}</label>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-800">
          <input
            type="radio"
            name="frequently_bought_selection_type"
            checked={selectionType === "category"}
            onChange={() => onChange({ frequently_bought_selection_type: "category" })}
            className="h-4 w-4 accent-[var(--sg-red)]"
          />
          {tr("Select Category")}</label>
      </div>

      <div className="rounded-xl border border-[var(--sg-border)] bg-white p-4">
        {selectionType === "product" ? (
          <div className="space-y-3">
            {selectedProducts.length > 0 && (
              <div className="divide-y divide-[var(--sg-border)] rounded-lg border border-[var(--sg-border)]">
                {selectedProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {p.thumbnail ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={p.thumbnail}
                          alt={p.name}
                          className="h-9 w-9 rounded-md border border-[var(--sg-border)] object-contain"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-400">
                          IMG
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-800">{p.name}</div>
                        <div className="text-[11px] text-slate-500">{baseCurrencySymbol()} {Number(p.unit_price || 0).toFixed(2)}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          fq_bought_products: selectedProducts.filter((x) => x.id !== p.id),
                        })
                      }
                      className="rounded-md p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={openModal}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 py-3 text-xs font-semibold text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" /> {tr("Add More")}</button>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-12 md:items-center">
            <label className="text-xs font-semibold text-slate-700 md:col-span-2">{tr("Category")}</label>
            <div className="md:col-span-10">
              <Select
                value={selectedCategoryId}
                onChange={(e) => onChange({ fq_bought_product_category_id: e.target.value })}
              >
                <option value="">{tr("Select a Category")}</option>
                {flatCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}
      </div>

      {modalOpen && mounted && (
        createPortal(
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr("Add Frequently Bought Products")}
            className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-5 py-3.5">
              <h3 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Add Frequently Bought Products")}</h3>
              <button
                type="button"
                aria-label={tr("Close")}
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[var(--sg-border)] px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Search by product name or OEM number...")}
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {isLoading ? (
                <div className="flex items-center justify-center py-10 text-xs text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {tr("Loading products...")}</div>
              ) : searchResults.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">{tr("No products found.")}</p>
              ) : (
                <div className="divide-y divide-[var(--sg-border)] rounded-xl border border-[var(--sg-border)]">
                  {searchResults.map((prod) => {
                    const checked = picked.some((p) => p.id === prod.id);
                    return (
                      <label
                        key={prod.id}
                        className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProduct(prod)}
                            className="h-4 w-4 rounded accent-[var(--sg-red)]"
                          />
                          {prod.thumbnail ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={prod.thumbnail}
                              alt={prod.name}
                              className="h-9 w-9 rounded-md border border-[var(--sg-border)] object-contain"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-[10px] text-slate-400">
                              IMG
                            </div>
                          )}
                          <span className="truncate font-semibold text-slate-800">{prod.name}</span>
                        </div>
                        <span className="shrink-0 font-bold text-slate-600">
                          {baseCurrencySymbol()} {Number(prod.unit_price || 0).toFixed(2)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--sg-border)] px-5 py-3">
              <span className="text-xs font-medium text-slate-500">{picked.length} selected</span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                  {tr("Cancel")}</Button>
                <Button type="button" size="sm" onClick={confirmModal}>
                  {tr("Add Products")}</Button>
              </div>
            </div>
          </div>
        </div>,
        (document.querySelector(".admin-portal") as HTMLElement | null) || document.body
        )
      )}
    </div>
  );
}
