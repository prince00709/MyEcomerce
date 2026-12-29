"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Check,
  FolderTree,
  GitBranch,
  Info,
  Percent,
  RotateCcw,
  Search,
  Store,
  X,
} from "lucide-react";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { baseCurrencySymbol } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

type DiscountType = "percent" | "amount";

interface CategoryDiscountRow {
  id: number;
  name: string;
  parent_id: number;
  parent_name: string | null;
  digital: boolean;
  icon: string | null;
  inhouse_products_count: number;
  seller_products_count: number;
  seller_discount_enabled: boolean;
  apply_to_seller_products: boolean;
  apply_to_subcategories: boolean;
  discount: number;
  discount_type: DiscountType;
  discount_start_date: string | null;
  discount_end_date: string | null;
  wholesale_discount: number;
  wholesale_discount_type: DiscountType;
  wholesale_discount_start_date: string | null;
  wholesale_discount_end_date: string | null;
}

interface RowDraft {
  discount: string;
  discount_type: DiscountType;
  start_date: string;
  end_date: string;
  wholesale_discount: string;
  wholesale_discount_type: DiscountType;
  wholesale_start_date: string;
  wholesale_end_date: string;
  apply_to_seller_products: boolean;
  apply_to_subcategories: boolean;
}

function makeDraft(row: CategoryDiscountRow): RowDraft {
  return {
    discount: String(row.discount ?? 0),
    discount_type: row.discount_type === "amount" ? "amount" : "percent",
    start_date: row.discount_start_date || "",
    end_date: row.discount_end_date || "",
    wholesale_discount: String(row.wholesale_discount ?? 0),
    wholesale_discount_type: row.wholesale_discount_type === "amount" ? "amount" : "percent",
    wholesale_start_date: row.wholesale_discount_start_date || "",
    wholesale_end_date: row.wholesale_discount_end_date || "",
    apply_to_seller_products: Boolean(row.apply_to_seller_products ?? row.seller_discount_enabled),
    apply_to_subcategories: row.apply_to_subcategories !== false,
  };
}

export default function AdminCategoryDiscountsPage() {
  const qc = useQueryClient();
  const sym = baseCurrencySymbol();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<number, RowDraft>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["admin-category-discounts", search, discountedOnly, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<CategoryDiscountRow[]>>("/admin/categories/discounts", {
          params: {
            search: search || undefined,
            discounted_only: discountedOnly ? 1 : undefined,
            page,
            per_page: 15,
          },
        })
      ).data,
  });

  const items = useMemo(() => data?.data || [], [data?.data]);
  const meta = data?.meta;

  useEffect(() => {
    const next: Record<number, RowDraft> = {};
    for (const row of items) {
      next[row.id] = makeDraft(row);
    }
    setDrafts(next);
  }, [items]);

  const applyMutation = useMutation({
    mutationFn: async ({ row, draft }: { row: CategoryDiscountRow; draft: RowDraft }) =>
      apiClient.post("/admin/categories/discounts", {
        category_id: row.id,
        discount: Number(draft.discount) || 0,
        discount_type: draft.discount_type,
        start_date: draft.start_date || null,
        end_date: draft.end_date || null,
        wholesale_discount: Number(draft.wholesale_discount) || 0,
        wholesale_discount_type: draft.wholesale_discount_type,
        wholesale_start_date: draft.wholesale_start_date || null,
        wholesale_end_date: draft.wholesale_end_date || null,
        apply_to_seller_products: draft.apply_to_seller_products,
        seller_product_discount: draft.apply_to_seller_products,
        apply_to_subcategories: draft.apply_to_subcategories,
      }),
    onSuccess: (_, vars) => {
      void notifySuccess(
        tr("Saved retail & wholesale category discounts for \"{name}\"", {
          name: vars.row.name,
        })
      );
      qc.invalidateQueries({ queryKey: ["admin-category-discounts"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to save category discount"))),
  });

  const stats = useMemo(() => {
    const activeRetail = items.filter((r) => r.discount > 0).length;
    const activeWholesale = items.filter((r) => r.wholesale_discount > 0).length;
    const inhouse = items.reduce((sum, r) => sum + r.inhouse_products_count, 0);
    const seller = items.reduce((sum, r) => sum + r.seller_products_count, 0);
    return {
      total: meta?.total ?? items.length,
      activeRetail,
      activeWholesale,
      inhouse,
      seller,
    };
  }, [items, meta?.total]);

  const updateDraft = (row: CategoryDiscountRow, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [row.id]: { ...(prev[row.id] || makeDraft(row)), ...patch },
    }));
  };

  const handleSaveRow = async (row: CategoryDiscountRow, draft: RowDraft) => {
    const retailVal = Number(draft.discount);
    const wsVal = Number(draft.wholesale_discount);

    if (Number.isNaN(retailVal) || retailVal < 0 || (draft.discount_type === "percent" && retailVal > 100)) {
      await notifyError(
        draft.discount_type === "percent"
          ? tr("Retail percent discount must be between 0 and 100%")
          : tr("Retail discount amount must be 0 or greater"),
        tr("Invalid retail discount")
      );
      return;
    }

    if (Number.isNaN(wsVal) || wsVal < 0 || (draft.wholesale_discount_type === "percent" && wsVal > 100)) {
      await notifyError(
        draft.wholesale_discount_type === "percent"
          ? tr("Wholesale percent discount must be between 0 and 100%")
          : tr("Wholesale discount amount must be 0 or greater"),
        tr("Invalid wholesale discount")
      );
      return;
    }

    if (draft.start_date && draft.end_date && new Date(draft.end_date) < new Date(draft.start_date)) {
      await notifyError(tr("Retail end date must be after start date."));
      return;
    }
    if (
      draft.wholesale_start_date &&
      draft.wholesale_end_date &&
      new Date(draft.wholesale_end_date) < new Date(draft.wholesale_start_date)
    ) {
      await notifyError(tr("Wholesale end date must be after start date."));
      return;
    }

    const ok = await confirmAction({
      title: tr("Save category discounts for \"{name}\"?", { name: row.name }),
      text: tr("Retail: {r} · Wholesale: {w}. Individual product discounts will not be overwritten.", {
        r: `${draft.discount || 0}${draft.discount_type === "percent" ? "%" : ""}`,
        w: `${draft.wholesale_discount || 0}${draft.wholesale_discount_type === "percent" ? "%" : ""}`,
      }),
      confirmButtonText: tr("Save Discount"),
      icon: "question",
    });
    if (!ok) return;

    applyMutation.mutate({ row, draft });
  };

  const handleClearRow = async (row: CategoryDiscountRow) => {
    const ok = await confirmAction({
      title: tr("Clear category discounts for \"{name}\"?", { name: row.name }),
      text: tr(
        "Resets both retail and wholesale category discounts to 0. Individual product discounts remain untouched."
      ),
      confirmButtonText: tr("Clear"),
      icon: "question",
    });
    if (!ok) return;
    const cleared: RowDraft = {
      ...(drafts[row.id] || makeDraft(row)),
      discount: "0",
      start_date: "",
      end_date: "",
      wholesale_discount: "0",
      wholesale_start_date: "",
      wholesale_end_date: "",
    };
    setDrafts((prev) => ({ ...prev, [row.id]: cleared }));
    applyMutation.mutate({ row, draft: cleared });
  };

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={tr("Category Based Product Discount")}
        subtitle={tr(
          "Configure separate Retail and Wholesale category discounts with date windows, subcategory inheritance, and seller scope"
        )}
        badge={tr("{total} categories", { total: stats.total })}
        actions={
          <Link
            href="/admin/categories"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tr("Back to Categories")}
          </Link>
        }
      />

      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-xs text-sky-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <p className="leading-relaxed">
          <strong className="font-bold">{tr("Non-destructive & non-stacking pricing")}:</strong>{" "}
          {tr(
            "Saving a category discount does NOT overwrite individual product discounts. Storefront, cart, checkout, and POS resolve item discounts strictly in order: Active Flash Deal (> 0) > Product Discount > Category Discount (Retail for retail lines, Wholesale for matched wholesale-tier lines)."
          )}
        </p>
      </div>

      <StatStrip
        items={[
          { label: tr("Total Categories"), value: stats.total, hint: tr("Available for category rules") },
          {
            label: tr("Active Retail Rules (Page)"),
            value: stats.activeRetail,
            tone: stats.activeRetail > 0 ? "success" : "default",
            hint: tr("Retail discount > 0"),
          },
          {
            label: tr("Active Wholesale Rules (Page)"),
            value: stats.activeWholesale,
            tone: stats.activeWholesale > 0 ? "success" : "default",
            hint: tr("Wholesale discount > 0"),
          },
          {
            label: tr("In-House / Seller (Page)"),
            value: `${stats.inhouse} / ${stats.seller}`,
            hint: tr("Products on current page"),
          },
        ]}
      />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDiscountedOnly(false);
              setPage(1);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              !discountedOnly ? "bg-slate-900 text-white" : "bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tr("All Categories")}
          </button>
          <button
            type="button"
            onClick={() => {
              setDiscountedOnly(true);
              setPage(1);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              discountedOnly ? "bg-slate-900 text-white" : "bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tr("Active Discounts Only")}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput.trim());
            setPage(1);
          }}
          className="relative min-w-[230px] flex-1 sm:max-w-[280px]"
        >
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (e.target.value === "") {
                setSearch("");
                setPage(1);
              }
            }}
            placeholder={tr("Type category name & Enter...")}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-8 pe-7 text-xs font-medium text-slate-900 focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setPage(1);
              }}
              className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center">
          <Percent className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-800">{tr("No categories found")}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="w-10 px-3 py-3.5 text-center">#</th>
                  <th className="min-w-[190px] px-3 py-3.5 text-start">{tr("Category & Scope")}</th>
                  <th className="min-w-[270px] px-3 py-3.5 text-start">{tr("Retail Discount")}</th>
                  <th className="min-w-[270px] px-3 py-3.5 text-start">{tr("Wholesale Discount")}</th>
                  <th className="w-[120px] px-3 py-3.5 text-end">{tr("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row, idx) => {
                  const rowNum = (meta ? (meta.current_page - 1) * meta.per_page : 0) + idx + 1;
                  const draft = drafts[row.id] || makeDraft(row);
                  const hasAnyDiscount = row.discount > 0 || row.wholesale_discount > 0;

                  return (
                    <tr key={row.id} className="align-top transition-colors hover:bg-slate-50/75">
                      <td className="px-3 py-4 text-center font-mono text-[11px] text-slate-400 tabular-nums">
                        {rowNum}
                      </td>

                      {/* Category + Scope Toggles */}
                      <td className="px-3 py-3.5">
                        <div className="flex items-start gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200/80">
                            {row.icon ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={row.icon} alt={row.name} className="h-full w-full object-contain p-0.5" />
                            ) : (
                              <FolderTree className="h-4 w-4 text-slate-300" />
                            )}
                          </div>
                          <div className="min-w-0 space-y-1.5">
                            <div>
                              <div className="text-[13px] font-semibold text-slate-900">{row.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {row.parent_name
                                  ? tr("Parent: {parent_name}", { parent_name: row.parent_name })
                                  : tr("Root Category")}{" "}
                                · {row.inhouse_products_count} {tr("in-house")} · {row.seller_products_count}{" "}
                                {tr("seller")}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(row, {
                                    apply_to_subcategories: !draft.apply_to_subcategories,
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                                  draft.apply_to_subcategories
                                    ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                    : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                                }`}
                                title={tr("Apply to child subcategories when they have no closer rule")}
                              >
                                <GitBranch className="h-2.5 w-2.5" />
                                {draft.apply_to_subcategories ? tr("Subcategories: On") : tr("Subcategories: Off")}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(row, {
                                    apply_to_seller_products: !draft.apply_to_seller_products,
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                                  draft.apply_to_seller_products
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                                }`}
                                title={tr("Include seller products without their own seller override")}
                              >
                                <Store className="h-2.5 w-2.5" />
                                {draft.apply_to_seller_products ? (
                                  <>
                                    <Check className="h-2.5 w-2.5" />
                                    {tr("Sellers: On")}
                                  </>
                                ) : (
                                  tr("Sellers: Off")
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Retail Discount */}
                      <td className="px-3 py-3.5">
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={draft.discount_type === "percent" ? 100 : undefined}
                              step="0.01"
                              value={draft.discount}
                              onChange={(e) => updateDraft(row, { discount: e.target.value })}
                              aria-label={tr("Retail discount value")}
                              className="h-8 w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold tabular-nums text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                            />
                            <select
                              value={draft.discount_type}
                              onChange={(e) =>
                                updateDraft(row, { discount_type: e.target.value as DiscountType })
                              }
                              aria-label={tr("Retail discount type")}
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                            >
                              <option value="percent">%</option>
                              <option value="amount">{sym}</option>
                            </select>
                            {row.discount > 0 && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                {tr("Active")}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <div className="relative">
                              <Calendar className="pointer-events-none absolute start-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                              <input
                                type="datetime-local"
                                value={draft.start_date}
                                onChange={(e) => updateDraft(row, { start_date: e.target.value })}
                                aria-label={tr("Retail start date")}
                                className="h-7 rounded-lg border border-slate-200 bg-white ps-6 pe-1.5 text-[10.5px] font-medium text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                              />
                            </div>
                            <span className="text-[10px] font-bold text-slate-400">→</span>
                            <input
                              type="datetime-local"
                              value={draft.end_date}
                              onChange={(e) => updateDraft(row, { end_date: e.target.value })}
                              aria-label={tr("Retail end date")}
                              className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-medium text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                            />
                          </div>
                        </div>
                      </td>

                      {/* Wholesale Discount */}
                      <td className="px-3 py-3.5">
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={draft.wholesale_discount_type === "percent" ? 100 : undefined}
                              step="0.01"
                              value={draft.wholesale_discount}
                              onChange={(e) => updateDraft(row, { wholesale_discount: e.target.value })}
                              aria-label={tr("Wholesale discount value")}
                              className="h-8 w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold tabular-nums text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                            />
                            <select
                              value={draft.wholesale_discount_type}
                              onChange={(e) =>
                                updateDraft(row, {
                                  wholesale_discount_type: e.target.value as DiscountType,
                                })
                              }
                              aria-label={tr("Wholesale discount type")}
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                            >
                              <option value="percent">%</option>
                              <option value="amount">{sym}</option>
                            </select>
                            {row.wholesale_discount > 0 && (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                {tr("Wholesale")}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <div className="relative">
                              <Calendar className="pointer-events-none absolute start-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                              <input
                                type="datetime-local"
                                value={draft.wholesale_start_date}
                                onChange={(e) =>
                                  updateDraft(row, { wholesale_start_date: e.target.value })
                                }
                                aria-label={tr("Wholesale start date")}
                                className="h-7 rounded-lg border border-slate-200 bg-white ps-6 pe-1.5 text-[10.5px] font-medium text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                              />
                            </div>
                            <span className="text-[10px] font-bold text-slate-400">→</span>
                            <input
                              type="datetime-local"
                              value={draft.wholesale_end_date}
                              onChange={(e) =>
                                updateDraft(row, { wholesale_end_date: e.target.value })
                              }
                              aria-label={tr("Wholesale end date")}
                              className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-medium text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                            />
                          </div>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-3.5 text-end">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={applyMutation.isPending}
                            onClick={() => void handleSaveRow(row, draft)}
                            className="inline-flex h-8 items-center justify-center rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[var(--sg-red)] disabled:opacity-50 cursor-pointer"
                          >
                            {tr("Save")}
                          </button>
                          {hasAnyDiscount && (
                            <button
                              type="button"
                              disabled={applyMutation.isPending}
                              onClick={() => void handleClearRow(row)}
                              title={tr("Reset retail & wholesale discounts to 0")}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {meta && meta.last_page > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs">
          <span className="text-slate-500 tabular-nums">
            {tr("Page")}{" "}
            <strong className="text-slate-800">{meta.current_page}</strong> of{" "}
            <strong className="text-slate-800">{meta.last_page}</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              {tr("Prev")}
            </button>
            <button
              type="button"
              disabled={page >= meta.last_page}
              onClick={() => setPage((p) => p + 1)}
              className="h-8 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              {tr("Next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
