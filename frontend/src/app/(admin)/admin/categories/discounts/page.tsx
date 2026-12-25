"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  FolderTree,
  Loader2,
  Percent,
  Search,
  Store,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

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
  discount: number;
  discount_start_date: string | null;
  discount_end_date: string | null;
}

interface RowDraft {
  discount: string;
  start_date: string;
  end_date: string;
  seller_product_discount: boolean;
}

export default function AdminCategoryDiscountsPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<number, RowDraft>>({});
  const [confirmRow, setConfirmRow] = useState<CategoryDiscountRow | null>(null);
  const [sellerSwitchConfirm, setSellerSwitchConfirm] = useState<{
    row: CategoryDiscountRow;
    nextVal: boolean;
  } | null>(null);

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
      next[row.id] = {
        discount: String(row.discount ?? 0),
        start_date: row.discount_start_date || "",
        end_date: row.discount_end_date || "",
        seller_product_discount: Boolean(row.seller_discount_enabled),
      };
    }
    setDrafts(next);
  }, [items]);

  const applyMutation = useMutation({
    mutationFn: async ({ row, draft }: { row: CategoryDiscountRow; draft: RowDraft }) =>
      apiClient.post("/admin/categories/discounts", {
        category_id: row.id,
        discount: Number(draft.discount) || 0,
        start_date: draft.start_date || null,
        end_date: draft.end_date || null,
        seller_product_discount: draft.seller_product_discount,
      }),
    onSuccess: (_, vars) => {
      toast.success(
        isArabic
          ? `تم تطبيق خصم ${vars.draft.discount}% على قسم ${vars.row.name}`
          : `Applied ${vars.draft.discount}% discount to "${vars.row.name}"`
      );
      setConfirmRow(null);
      qc.invalidateQueries({ queryKey: ["admin-category-discounts"] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Failed to apply discount")),
  });

  const stats = useMemo(() => {
    const active = items.filter((r) => r.discount > 0).length;
    const inhouse = items.reduce((sum, r) => sum + r.inhouse_products_count, 0);
    const seller = items.reduce((sum, r) => sum + r.seller_products_count, 0);
    return {
      total: meta?.total ?? items.length,
      active,
      inhouse,
      seller,
    };
  }, [items, meta?.total]);

  const updateDraft = (id: number, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { discount: "0", start_date: "", end_date: "", seller_product_discount: false }), ...patch },
    }));
  };

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={isArabic ? "خصم المنتجات حسب القسم" : "Category Based Product Discount"}
        subtitle={
          isArabic
            ? "تطبيق خصومات بنسبة مئوية على جميع منتجات القسم مع تحديد فترة زمنية وخيار شمول منتجات الموردين"
            : "Set percentage discounts across all products in a category with optional date ranges and seller product inclusion"
        }
        badge={`${stats.total} categories`}
        actions={
          <Link
            href="/admin/categories"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isArabic ? "العودة للأقسام" : "Back to Categories"}
          </Link>
        }
      />

      <StatStrip
        items={[
          { label: "Total Categories", value: stats.total, hint: "Available for bulk discounts" },
          { label: "Active Discounts (Page)", value: stats.active, tone: stats.active > 0 ? "success" : "default", hint: "Discount > 0%" },
          { label: "In-House Parts (Page)", value: stats.inhouse, hint: "Admin catalog products" },
          { label: "Seller Parts (Page)", value: stats.seller, hint: "Third-party vendor products" },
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
            All Categories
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
            Active Discounts Only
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
            placeholder="Type category name & Enter..."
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
            <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center">
          <Percent className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-800">No categories found</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="w-10 px-4 py-3.5 text-center">#</th>
                  <th className="min-w-[200px] px-3 py-3.5 text-start">Category</th>
                  <th className="px-3 py-3.5 text-center">In-House</th>
                  <th className="min-w-[140px] px-3 py-3.5 text-center">Seller Products?</th>
                  <th className="min-w-[130px] px-3 py-3.5 text-start">Present Discount</th>
                  <th className="min-w-[300px] px-3 py-3.5 text-start">Discount Date Range</th>
                  <th className="w-[100px] px-4 py-3.5 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row, idx) => {
                  const rowNum = (meta ? (meta.current_page - 1) * meta.per_page : 0) + idx + 1;
                  const draft = drafts[row.id] || {
                    discount: String(row.discount ?? 0),
                    start_date: row.discount_start_date || "",
                    end_date: row.discount_end_date || "",
                    seller_product_discount: row.seller_discount_enabled,
                  };
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-slate-50/75">
                      <td className="px-4 py-3.5 text-center font-mono text-[11px] text-slate-400 tabular-nums">
                        {rowNum}
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200/80">
                            {row.icon ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={row.icon} alt={row.name} className="h-full w-full object-contain p-0.5" />
                            ) : (
                              <FolderTree className="h-4 w-4 text-slate-300" />
                            )}
                          </div>
                          <div>
                            <div className="text-[13px] font-semibold text-slate-900">{row.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {row.parent_name ? `Parent: ${row.parent_name}` : "Root Category"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-slate-100 px-2.5 py-0.5 font-bold tabular-nums text-slate-700">
                          {row.inhouse_products_count}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        <div className="inline-flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-slate-600">
                            <Store className="h-3 w-3 text-slate-400" />
                            {row.seller_products_count}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSellerSwitchConfirm({
                                row,
                                nextVal: !draft.seller_product_discount,
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold transition cursor-pointer ${
                              draft.seller_product_discount
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                            }`}
                          >
                            {draft.seller_product_discount ? (
                              <>
                                <Check className="h-2.5 w-2.5" />
                                Included
                              </>
                            ) : (
                              "Excluded"
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="relative w-28">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            value={draft.discount}
                            onChange={(e) => updateDraft(row.id, { discount: e.target.value })}
                            className="h-9 w-full rounded-xl border border-slate-200 bg-white ps-3 pe-7 text-xs font-bold tabular-nums text-slate-900 focus:border-[var(--sg-red)] focus:outline-none"
                          />
                          <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-slate-400">
                            %
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="relative">
                            <Calendar className="pointer-events-none absolute start-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                            <input
                              type="datetime-local"
                              value={draft.start_date}
                              onChange={(e) => updateDraft(row.id, { start_date: e.target.value })}
                              className="h-9 rounded-xl border border-slate-200 bg-white ps-7 pe-2 text-[11px] font-medium text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                            />
                          </div>
                          <span className="text-[10px] font-bold text-slate-400">to</span>
                          <input
                            type="datetime-local"
                            value={draft.end_date}
                            onChange={(e) => updateDraft(row.id, { end_date: e.target.value })}
                            className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 focus:border-[var(--sg-red)] focus:outline-none"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-end">
                        <button
                          type="button"
                          onClick={() => {
                            const val = Number(draft.discount);
                            if (Number.isNaN(val) || val < 0 || val > 100) {
                              toast.error("Discount must be between 0 and 100%");
                              return;
                            }
                            setConfirmRow(row);
                          }}
                          className="inline-flex h-8 items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-bold text-white shadow-2xs transition hover:bg-[var(--sg-red)] cursor-pointer"
                        >
                          Set
                        </button>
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
            Page <strong className="text-slate-800">{meta.current_page}</strong> of{" "}
            <strong className="text-slate-800">{meta.last_page}</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= meta.last_page}
              onClick={() => setPage((p) => p + 1)}
              className="h-8 rounded-lg border border-slate-200 px-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Confirm Discount Application Modal */}
      {confirmRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-extrabold text-slate-900">Apply Category Discount?</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Setting <strong>{drafts[confirmRow.id]?.discount || 0}%</strong> discount on{" "}
              <strong>{confirmRow.name}</strong> will update all{" "}
              {drafts[confirmRow.id]?.seller_product_discount
                ? "in-house and seller products"
                : "in-house products"}{" "}
              in this category. You can still override individual product discounts later.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmRow(null)}
                className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={applyMutation.isPending}
                onClick={() =>
                  applyMutation.mutate({
                    row: confirmRow,
                    draft: drafts[confirmRow.id],
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--sg-red)] px-5 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {applyMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm &amp; Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Seller Product Inclusion Switch */}
      {sellerSwitchConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <Store className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-extrabold text-slate-900">
              {sellerSwitchConfirm.nextVal ? "Include Seller Products?" : "Exclude Seller Products?"}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {sellerSwitchConfirm.nextVal
                ? `Turning this on will apply the same discount to all seller products in "${sellerSwitchConfirm.row.name}" when you click Set.`
                : `Turning this off will skip seller products when applying the discount (already discounted seller products are not automatically reverted).`}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSellerSwitchConfirm(null)}
                className="h-9 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateDraft(sellerSwitchConfirm.row.id, {
                    seller_product_discount: sellerSwitchConfirm.nextVal,
                  });
                  setSellerSwitchConfirm(null);
                }}
                className="h-9 rounded-xl bg-slate-900 px-5 text-xs font-extrabold text-white hover:opacity-90 cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
