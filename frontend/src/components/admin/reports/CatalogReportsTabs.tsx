"use client";

import React, { useState } from "react";
import { baseCurrencySymbol, baseCurrencyCode } from "@/lib/currency";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Heart, Search as SearchIcon, Star } from "lucide-react";
import { StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient } from "@/lib/api-client";
import type { ApiResponse } from "@/types";
import {
  ExportCsvButton,
  ReportPagination,
  exportRowsToCsv,
  formatCompact,
  formatSar,
  type FiltersMeta,
  type PaginationMeta,
} from "./reportUtils";
import { tr } from "@/lib/i18n";

/* -------------------------------------------------------------------------- */
/* 1. IN-HOUSE PRODUCT SALE REPORT                                            */
/* -------------------------------------------------------------------------- */

interface InhouseSalesPayload {
  summary: {
    total_products: number;
    total_units: number;
    est_revenue: number;
    est_revenue_formatted: string;
    avg_price: number;
    avg_price_formatted: string;
  };
  top_chart: Array<{ id: number; name: string; full_name: string; num_of_sale: number; est_revenue: number }>;
  data: Array<{
    id: number;
    name: string;
    oem_number?: string | null;
    category: string;
    brand: string;
    unit_price: number;
    unit_price_formatted: string;
    current_stock: number;
    num_of_sale: number;
    est_revenue: number;
    est_revenue_formatted: string;
    published: boolean;
  }>;
  meta: PaginationMeta;
}

export function InhouseSaleReportTab({ filters }: { filters?: FiltersMeta }) {
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("sales_desc");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-inhouse", categoryId, brandId, search, sort, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<InhouseSalesPayload>>("/admin/reports/inhouse-sales", {
          params: {
            category_id: categoryId || undefined,
            brand_id: brandId || undefined,
            search: search || undefined,
            sort,
            page,
            per_page: 15,
          },
        })
      ).data.data,
  });

  const handleExport = () => {
    if (!data) return;
    exportRowsToCsv(
      "inhouse-product-sale-report",
      [tr("Product ID"), tr("Product Name"), "OEM", tr("Category"), tr("Brand"), tr("Unit Price"), tr("Stock"), tr("Units Sold"), tr("Est. Revenue")],
      data.data.map((r) => [
        r.id,
        r.name,
        r.oem_number || "",
        r.category,
        r.brand,
        r.unit_price,
        r.current_stock,
        r.num_of_sale,
        r.est_revenue,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: tr("In-House Products"), value: data?.summary.total_products ?? 0 },
          { label: tr("Total Units Sold"), value: data?.summary.total_units ?? 0, tone: "success" },
          { label: tr("Est. Gross Revenue"), value: data?.summary.est_revenue_formatted ?? `${baseCurrencySymbol()} 0.00`, tone: "success" },
          { label: tr("Avg Unit Price"), value: data?.summary.avg_price_formatted ?? `${baseCurrencySymbol()} 0.00` },
        ]}
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
        <div className="relative flex-1 min-w-[200px]">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Search product name or OEM...")}
            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="">{tr("All Categories")}</option>
          {(filters?.categories || []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={brandId}
          onChange={(e) => {
            setBrandId(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="">{tr("All Brands")}</option>
          {(filters?.brands || []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="sales_desc">{tr("Most Sold")}</option>
          <option value="revenue_desc">{tr("Highest Revenue")}</option>
          <option value="price_desc">{tr("Highest Price")}</option>
          <option value="stock_asc">{tr("Lowest Stock")}</option>
        </select>
        <ExportCsvButton onClick={handleExport} disabled={!data?.data.length} />
      </div>

      {/* Visual Top 10 Chart */}
      {data && data.top_chart.length > 0 && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <h3 className="mb-3 text-sm font-black text-[var(--sg-black)]">{tr("Top In-House Products by Units Sold")}</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={data.top_chart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }}
                  formatter={(v, name) => [name === "est_revenue" ? formatSar(Number(v || 0)) : v, name === "est_revenue" ? "Est. Revenue" : "Units Sold"]}
                />
                <Bar dataKey="num_of_sale" name={tr("Units Sold")} fill="#1D82FA" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start">#</th>
                <th className="px-3 py-2.5 text-start">{tr("Product Name")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Category")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Brand")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Unit Price")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Stock")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Num of Sale")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Est. Revenue")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("Loading in-house sales...")}</td>
                </tr>
              ) : (data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("No matching in-house products found.")}</td>
                </tr>
              ) : (
                data!.data.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3 tabular-nums text-[var(--sg-muted)]">
                      {(data!.meta.current_page - 1) * data!.meta.per_page + idx + 1}
                    </td>
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/products/${row.id}`}
                        className="font-bold text-[var(--sg-black)] hover:text-[var(--sg-red)] hover:underline"
                      >
                        {row.name}
                      </Link>
                      {row.oem_number && (
                        <div className="font-mono text-[10px] text-[var(--sg-muted)]">{tr("OEM:")}{" "}{row.oem_number}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[var(--sg-ink)]">{row.category}</td>
                    <td className="px-3 py-3 text-[var(--sg-ink)]">{row.brand}</td>
                    <td className="px-3 py-3 text-end tabular-nums font-semibold">{row.unit_price_formatted}</td>
                    <td className="px-3 py-3 text-end tabular-nums">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          row.current_stock <= 0
                            ? "bg-red-50 text-red-700"
                            : row.current_stock <= 5
                              ? "bg-amber-50 text-amber-700"
                              : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {row.current_stock}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-end font-mono font-black tabular-nums text-[var(--sg-black)]">
                      {row.num_of_sale}
                    </td>
                    <td className="px-3 py-3 text-end font-extrabold tabular-nums text-emerald-700">
                      {row.est_revenue_formatted}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <ReportPagination meta={data?.meta} onPageChange={setPage} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. SELLER PRODUCT SALE REPORT                                              */
/* -------------------------------------------------------------------------- */

interface SellerSalesPayload {
  summary: {
    total_sellers: number;
    approved_sellers: number;
    total_units_sold: number;
    total_order_amount: number;
    total_order_amount_formatted: string;
  };
  top_chart: Array<{ name: string; order_amount: number; num_of_sale: number }>;
  data: Array<{
    id: number;
    user_id: number;
    seller_name: string;
    seller_email: string;
    shop_name: string;
    verification_status: boolean;
    rating: number;
    products_count: number;
    num_of_sale: number;
    orders_count: number;
    order_amount: number;
    order_amount_formatted: string;
    commission_paid: number;
    commission_paid_formatted: string;
  }>;
  meta: PaginationMeta;
}

export function SellerSaleReportTab() {
  const [verificationStatus, setVerificationStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("amount_desc");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-seller-sales", verificationStatus, search, sort, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<SellerSalesPayload>>("/admin/reports/seller-sales", {
          params: {
            verification_status: verificationStatus,
            search: search || undefined,
            sort,
            page,
            per_page: 15,
          },
        })
      ).data.data,
  });

  const handleExport = () => {
    if (!data) return;
    exportRowsToCsv(
      "seller-sale-report",
      [tr("Seller Name"), tr("Shop Name"), tr("Status"), tr("Products"), tr("Units Sold"), tr("Orders"), tr("Order Amount ({currency})", { currency: baseCurrencyCode() }), tr("Commission Paid ({currency})", { currency: baseCurrencyCode() })],
      data.data.map((r) => [
        r.seller_name,
        r.shop_name,
        r.verification_status ? "Approved" : "Pending",
        r.products_count,
        r.num_of_sale,
        r.orders_count,
        r.order_amount,
        r.commission_paid,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: tr("Total Sellers"), value: data?.summary.total_sellers ?? 0 },
          { label: tr("Approved Sellers"), value: data?.summary.approved_sellers ?? 0, tone: "success" },
          { label: tr("Seller Units Sold"), value: data?.summary.total_units_sold ?? 0 },
          { label: tr("Total Seller Order Amount"), value: data?.summary.total_order_amount_formatted ?? `${baseCurrencySymbol()} 0.00`, tone: "success" },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
        <div className="relative flex-1 min-w-[200px]">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Search seller or shop name...")}
            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
          />
        </div>
        <select
          value={verificationStatus}
          onChange={(e) => {
            setVerificationStatus(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="all">{tr("All Verification Status")}</option>
          <option value="1">{tr("Approved")}</option>
          <option value="0">{tr("Non Approved")}</option>
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="amount_desc">{tr("Highest Order Amount")}</option>
          <option value="units_desc">{tr("Most Units Sold")}</option>
          <option value="products_desc">{tr("Most Products")}</option>
        </select>
        <ExportCsvButton onClick={handleExport} disabled={!data?.data.length} />
      </div>

      {data && data.top_chart.length > 0 && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <h3 className="mb-3 text-sm font-black text-[var(--sg-black)]">{tr("Top Sellers by Order Amount ({currency})", { currency: baseCurrencyCode() })}</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={data.top_chart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }}
                  formatter={(v) => [formatSar(Number(v || 0)), "Order Amount"]}
                />
                <Bar dataKey="order_amount" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start">{tr("Seller Name")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Shop Name")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Status")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Products")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Units Sold")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Order Amount")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Commission")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Rating")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("Loading seller sales...")}</td>
                </tr>
              ) : (data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("No sellers matched your filter.")}</td>
                </tr>
              ) : (
                data!.data.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/sellers/${row.id}`}
                        className="font-bold text-[var(--sg-black)] hover:text-[var(--sg-red)] hover:underline"
                      >
                        {row.seller_name}
                      </Link>
                      {row.seller_email && <div className="text-[10px] text-[var(--sg-muted)]">{row.seller_email}</div>}
                    </td>
                    <td className="px-3 py-3 font-semibold text-[var(--sg-ink)]">{row.shop_name}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          row.verification_status ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {row.verification_status ? tr("Approved") : tr("Pending")}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums font-semibold">{row.products_count}</td>
                    <td className="px-3 py-3 text-end font-mono font-extrabold tabular-nums">{row.num_of_sale}</td>
                    <td className="px-3 py-3 text-end font-black tabular-nums text-[var(--sg-black)]">
                      {row.order_amount_formatted}
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums text-[var(--sg-muted)]">
                      {row.commission_paid_formatted}
                    </td>
                    <td className="px-3 py-3 text-end">
                      <span className="inline-flex items-center gap-1 font-bold tabular-nums text-amber-600">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {row.rating.toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <ReportPagination meta={data?.meta} onPageChange={setPage} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. PRODUCTS STOCK REPORT                                                   */
/* -------------------------------------------------------------------------- */

interface StockReportPayload {
  summary: {
    total_skus: number;
    total_units: number;
    out_of_stock: number;
    low_stock: number;
    healthy_stock: number;
    inventory_value: number;
    inventory_value_formatted: string;
  };
  data: Array<{
    id: number;
    name: string;
    oem_number?: string | null;
    category: string;
    brand: string;
    added_by: string;
    variants_count: number;
    unit_price: number;
    unit_price_formatted: string;
    stock: number;
    inventory_value: number;
    inventory_value_formatted: string;
    status: "out" | "low" | "healthy";
  }>;
  meta: PaginationMeta;
}

export function StockReportTab({ filters }: { filters?: FiltersMeta }) {
  const [categoryId, setCategoryId] = useState("");
  const [stockLevel, setStockLevel] = useState("all");
  const [source, setSource] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("stock_asc");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-stock", categoryId, stockLevel, source, search, sort, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<StockReportPayload>>("/admin/reports/stock", {
          params: {
            category_id: categoryId || undefined,
            stock_level: stockLevel === "all" ? undefined : stockLevel,
            source: source === "all" ? undefined : source,
            search: search || undefined,
            sort,
            page,
            per_page: 15,
          },
        })
      ).data.data,
  });

  const handleExport = () => {
    if (!data) return;
    exportRowsToCsv(
      "products-stock-report",
      [tr("Product ID"), tr("Product Name"), "OEM", tr("Category"), tr("Source"), tr("Unit Price"), tr("Stock"), tr("Inventory Value"), tr("Status")],
      data.data.map((r) => [
        r.id,
        r.name,
        r.oem_number || "",
        r.category,
        r.added_by,
        r.unit_price,
        r.stock,
        r.inventory_value,
        r.status,
      ]),
    );
  };

  const s = data?.summary;
  const totalSkus = Math.max(s?.total_skus || 0, 1);

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: tr("Total SKUs"), value: s?.total_skus ?? 0, hint: tr("{total_units} total units", { total_units: s?.total_units ?? 0 }) },
          { label: tr("Out of Stock"), value: s?.out_of_stock ?? 0, tone: (s?.out_of_stock ?? 0) > 0 ? "danger" : "default" },
          { label: tr("Low Stock (1–5)"), value: s?.low_stock ?? 0, tone: (s?.low_stock ?? 0) > 0 ? "warning" : "default" },
          { label: tr("Est. Inventory Value"), value: s?.inventory_value_formatted ?? `${baseCurrencySymbol()} 0.00`, tone: "success" },
        ]}
      />

      {/* Stock Health Progress Bar */}
      {s && s.total_skus > 0 && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="text-[var(--sg-black)]">{tr("Catalog Inventory Health")}</span>
            <div className="flex items-center gap-4 text-[11px] tabular-nums">
              <span className="text-emerald-700">{tr("Healthy:")}{" "}{s.healthy_stock}</span>
              <span className="text-amber-600">{tr("Low:")}{" "}{s.low_stock}</span>
              <span className="text-red-600">{tr("Out:")}{" "}{s.out_of_stock}</span>
            </div>
          </div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="bg-emerald-500" style={{ width: `${(s.healthy_stock / totalSkus) * 100}%` }} />
            <div className="bg-amber-400" style={{ width: `${(s.low_stock / totalSkus) * 100}%` }} />
            <div className="bg-red-500" style={{ width: `${(s.out_of_stock / totalSkus) * 100}%` }} />
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
        <div className="relative flex-1 min-w-[200px]">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Search product or OEM...")}
            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="">{tr("All Categories")}</option>
          {(filters?.categories || []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={stockLevel}
          onChange={(e) => {
            setStockLevel(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="all">{tr("All Stock Levels")}</option>
          <option value="out">{tr("Out of Stock (0)")}</option>
          <option value="low">{tr("Low Stock (1–5)")}</option>
          <option value="healthy">Healthy (&gt;5)</option>
        </select>
        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="all">{tr("All Sources")}</option>
          <option value="admin">{tr("In-House")}</option>
          <option value="seller">{tr("Seller")}</option>
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="stock_asc">{tr("Lowest Stock First")}</option>
          <option value="stock_desc">{tr("Highest Stock First")}</option>
          <option value="value_desc">{tr("Highest Inventory Value")}</option>
          <option value="newest">{tr("Newest Added")}</option>
        </select>
        <ExportCsvButton onClick={handleExport} disabled={!data?.data.length} />
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start">{tr("Product Name")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Category")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Source")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Unit Price")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Stock")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Inventory Value")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Health")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("Loading stock report...")}</td>
                </tr>
              ) : (data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("No products matched your stock filter.")}</td>
                </tr>
              ) : (
                data!.data.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/products/${row.id}`}
                        className="font-bold text-[var(--sg-black)] hover:text-[var(--sg-red)] hover:underline"
                      >
                        {row.name}
                      </Link>
                      {row.oem_number && (
                        <div className="font-mono text-[10px] text-[var(--sg-muted)]">{tr("OEM:")}{" "}{row.oem_number}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[var(--sg-ink)]">{row.category}</td>
                    <td className="px-3 py-3 capitalize text-[var(--sg-muted)]">
                      {row.added_by === "admin" ? tr("In-House") : tr("Seller")}
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums">{row.unit_price_formatted}</td>
                    <td className="px-3 py-3 text-end font-mono font-black tabular-nums text-[var(--sg-black)]">
                      {row.stock}
                    </td>
                    <td className="px-3 py-3 text-end font-semibold tabular-nums">{row.inventory_value_formatted}</td>
                    <td className="px-3 py-3 text-end">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          row.status === "out"
                            ? "bg-red-50 text-red-700"
                            : row.status === "low"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {row.status === "out" ? tr("Out of Stock") : row.status === "low" ? tr("Low Stock") : tr("Healthy")}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <ReportPagination meta={data?.meta} onPageChange={setPage} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. PRODUCTS WISHLIST REPORT                                                */
/* -------------------------------------------------------------------------- */

interface WishlistReportPayload {
  summary: {
    total_wishes: number;
    unique_products: number;
    potential_revenue: number;
    potential_revenue_formatted: string;
  };
  top_chart: Array<{ id: number; name: string; wishes: number; sales: number }>;
  data: Array<{
    id: number;
    name: string;
    oem_number?: string | null;
    category: string;
    brand: string;
    unit_price: number;
    unit_price_formatted: string;
    stock: number;
    wishlists_count: number;
    num_of_sale: number;
    potential_value: number;
    potential_value_formatted: string;
  }>;
  meta: PaginationMeta;
}

export function WishlistReportTab({ filters }: { filters?: FiltersMeta }) {
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [onlyWishlisted, setOnlyWishlisted] = useState(false);
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-wishlist", categoryId, search, onlyWishlisted, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<WishlistReportPayload>>("/admin/reports/wishlist", {
          params: {
            category_id: categoryId || undefined,
            search: search || undefined,
            only_wishlisted: onlyWishlisted ? 1 : undefined,
            page,
            per_page: 15,
          },
        })
      ).data.data,
  });

  const handleExport = () => {
    if (!data) return;
    exportRowsToCsv(
      "products-wishlist-report",
      [tr("Product ID"), tr("Product Name"), tr("Category"), tr("Brand"), tr("Unit Price"), tr("Stock"), tr("Wishlist Count"), tr("Units Sold"), tr("Potential Value")],
      data.data.map((r) => [
        r.id,
        r.name,
        r.category,
        r.brand,
        r.unit_price,
        r.stock,
        r.wishlists_count,
        r.num_of_sale,
        r.potential_value,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: tr("Total Wishlist Saves"), value: data?.summary.total_wishes ?? 0, tone: "danger" },
          { label: tr("Wishlisted Products"), value: data?.summary.unique_products ?? 0 },
          { label: tr("Conversion Potential"), value: data?.summary.potential_revenue_formatted ?? `${baseCurrencySymbol()} 0.00`, tone: "success" },
          { label: tr("Showing Catalog Items"), value: data?.meta.total ?? 0 },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
        <div className="relative flex-1 min-w-[200px]">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Search product name or OEM...")}
            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="">{tr("All Categories")}</option>
          {(filters?.categories || []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={onlyWishlisted}
            onChange={(e) => {
              setOnlyWishlisted(e.target.checked);
              setPage(1);
            }}
            className="accent-[var(--sg-red)]"
          />
          <span>{tr("Only Wishlisted")}</span>
        </label>
        <ExportCsvButton onClick={handleExport} disabled={!data?.data.length} />
      </div>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start">{tr("Product Name")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Category")}</th>
                <th className="px-3 py-2.5 text-start">{tr("Brand")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Price")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Stock")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Number of Wish")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Units Sold")}</th>
                <th className="px-3 py-2.5 text-end">{tr("Potential Value")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("Loading wishlist report...")}</td>
                </tr>
              ) : (data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    {tr("No wishlist records found.")}</td>
                </tr>
              ) : (
                data!.data.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/products/${row.id}`}
                        className="font-bold text-[var(--sg-black)] hover:text-[var(--sg-red)] hover:underline"
                      >
                        {row.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-[var(--sg-ink)]">{row.category}</td>
                    <td className="px-3 py-3 text-[var(--sg-ink)]">{row.brand}</td>
                    <td className="px-3 py-3 text-end tabular-nums">{row.unit_price_formatted}</td>
                    <td className="px-3 py-3 text-end tabular-nums">{row.stock}</td>
                    <td className="px-3 py-3 text-end">
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-rose-700 tabular-nums">
                        <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
                        {row.wishlists_count}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums font-semibold">{row.num_of_sale}</td>
                    <td className="px-3 py-3 text-end tabular-nums font-extrabold text-[var(--sg-black)]">
                      {row.potential_value_formatted}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <ReportPagination meta={data?.meta} onPageChange={setPage} />
      </div>
    </div>
  );
}
