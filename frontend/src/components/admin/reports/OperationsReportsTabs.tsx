"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, Search as SearchIcon } from "lucide-react";
import { StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient } from "@/lib/api-client";
import type { ApiResponse } from "@/types";
import {
  ExportCsvButton,
  IntervalTabs,
  ReportPagination,
  exportRowsToCsv,
  formatCompact,
  formatSar,
  type FiltersMeta,
  type PaginationMeta,
} from "./reportUtils";

/* -------------------------------------------------------------------------- */
/* 5. USER SEARCHES REPORT                                                    */
/* -------------------------------------------------------------------------- */

interface UserSearchesPayload {
  summary: {
    total_searches: number;
    unique_terms: number;
    top_term: string;
    top_term_count: number;
  };
  top_chart: Array<{ query: string; count: number }>;
  data: Array<{
    id: number;
    query: string;
    count: number;
    share_pct: number;
    matching_products: number;
    updated_at?: string | null;
  }>;
  meta: PaginationMeta;
}

export function UserSearchesReportTab() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-user-searches", search, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<UserSearchesPayload>>("/admin/reports/user-searches", {
          params: { search: search || undefined, page, per_page: 15 },
        })
      ).data.data,
  });

  const handleExport = () => {
    if (!data) return;
    exportRowsToCsv(
      "user-searches-report",
      ["Query", "Search Count", "Share (%)", "Matching Catalog Products", "Last Searched"],
      data.data.map((r) => [r.query, r.count, r.share_pct, r.matching_products, r.updated_at || ""]),
    );
  };

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total Searches", value: data?.summary.total_searches ?? 0, tone: "success" },
          { label: "Unique Search Terms", value: data?.summary.unique_terms ?? 0 },
          {
            label: "Top Search Term",
            value: data?.summary.top_term || "—",
            hint: `${data?.summary.top_term_count ?? 0} searches`,
          },
          {
            label: "Zero-Result Gaps (Page)",
            value: (data?.data || []).filter((r) => r.matching_products === 0).length,
            tone: (data?.data || []).some((r) => r.matching_products === 0) ? "warning" : "default",
            hint: "Terms with no matching parts",
          },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
        <div className="relative flex-1 min-w-[220px]">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter search keywords..."
            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
          />
        </div>
        <ExportCsvButton onClick={handleExport} disabled={!data?.data.length} />
      </div>

      {data && data.top_chart.length > 0 && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <h3 className="mb-3 text-sm font-black text-[var(--sg-black)]">Most Searched Spare Parts & Keywords</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={data.top_chart} layout="vertical" margin={{ top: 4, right: 20, left: 20, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="query" width={130} tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }} />
                <Bar dataKey="count" name="Searches" fill="#8F60EE" radius={[0, 6, 6, 0]} barSize={20} />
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
                <th className="px-3 py-2.5 text-start">#</th>
                <th className="px-3 py-2.5 text-start">Search Keyword</th>
                <th className="px-3 py-2.5 text-end">Number of Searches</th>
                <th className="px-3 py-2.5 text-end">Share</th>
                <th className="px-3 py-2.5 text-end">Catalog Matches</th>
                <th className="px-3 py-2.5 text-end">Last Searched</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    Loading user searches...
                  </td>
                </tr>
              ) : (data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    No user search history recorded yet.
                  </td>
                </tr>
              ) : (
                data!.data.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3 tabular-nums text-[var(--sg-muted)]">
                      {(data!.meta.current_page - 1) * data!.meta.per_page + idx + 1}
                    </td>
                    <td className="px-3 py-3 font-bold text-[var(--sg-black)]">{row.query}</td>
                    <td className="px-3 py-3 text-end font-mono font-black tabular-nums text-[var(--sg-black)]">
                      {row.count}
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums text-[var(--sg-muted)]">{row.share_pct}%</td>
                    <td className="px-3 py-3 text-end">
                      {row.matching_products === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700">
                          <AlertCircle className="h-3 w-3" />
                          0 matches (Gap)
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 tabular-nums">
                          {row.matching_products} parts
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums text-[var(--sg-muted)]">
                      {row.updated_at || "—"}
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
/* 6. COMMISSION HISTORY REPORT                                               */
/* -------------------------------------------------------------------------- */

interface CommissionHistoryPayload {
  summary: {
    total_records: number;
    total_admin_commission: number;
    total_admin_commission_formatted: string;
    total_seller_earning: number;
    total_seller_earning_formatted: string;
    effective_rate_pct: number;
  };
  data: Array<{
    id: number;
    order_id: number | null;
    order_code: string | null;
    seller_id: number | null;
    seller_name: string;
    shop_name?: string | null;
    admin_commission: number;
    admin_commission_formatted: string;
    seller_earning: number;
    seller_earning_formatted: string;
    created_at: string;
  }>;
  meta: PaginationMeta;
}

export function CommissionHistoryReportTab({ filters }: { filters?: FiltersMeta }) {
  const [sellerId, setSellerId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-commission", sellerId, dateFrom, dateTo, search, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<CommissionHistoryPayload>>("/admin/reports/commission-history", {
          params: {
            seller_id: sellerId || undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            search: search || undefined,
            page,
            per_page: 15,
          },
        })
      ).data.data,
  });

  const handleExport = () => {
    if (!data) return;
    exportRowsToCsv(
      "commission-history-report",
      ["Order Code", "Seller", "Shop", "Admin Commission (SAR)", "Seller Earning (SAR)", "Created At"],
      data.data.map((r) => [
        r.order_code || "Order Deleted",
        r.seller_name,
        r.shop_name || "",
        r.admin_commission,
        r.seller_earning,
        r.created_at,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total Admin Commission", value: data?.summary.total_admin_commission_formatted ?? "SAR 0.00", tone: "success" },
          { label: "Total Seller Earning", value: data?.summary.total_seller_earning_formatted ?? "SAR 0.00" },
          { label: "Effective Commission Rate", value: `${data?.summary.effective_rate_pct ?? 0}%` },
          { label: "Commission Records", value: data?.summary.total_records ?? 0 },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
        <div className="relative flex-1 min-w-[180px]">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order code..."
            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
          />
        </div>
        <select
          value={sellerId}
          onChange={(e) => {
            setSellerId(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="">All Sellers</option>
          {(filters?.sellers || []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} {s.shop_name ? `(${s.shop_name})` : ""}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        />
        <ExportCsvButton onClick={handleExport} disabled={!data?.data.length} />
      </div>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start">#</th>
                <th className="px-3 py-2.5 text-start">Order Code</th>
                <th className="px-3 py-2.5 text-start">Seller / Shop</th>
                <th className="px-3 py-2.5 text-end">Admin Commission</th>
                <th className="px-3 py-2.5 text-end">Seller Earning</th>
                <th className="px-3 py-2.5 text-end">Created At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    Loading commission history...
                  </td>
                </tr>
              ) : (data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    No commission history records found.
                  </td>
                </tr>
              ) : (
                data!.data.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3 tabular-nums text-[var(--sg-muted)]">
                      {(data!.meta.current_page - 1) * data!.meta.per_page + idx + 1}
                    </td>
                    <td className="px-3 py-3 font-mono font-extrabold">
                      {row.order_code && row.order_id ? (
                        <Link
                          href={`/admin/orders/${row.order_id}`}
                          className="text-[var(--sg-black)] hover:text-[var(--sg-red)] hover:underline"
                        >
                          {row.order_code}
                        </Link>
                      ) : (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] text-red-700">
                          Order Deleted
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[var(--sg-black)]">{row.seller_name}</div>
                      {row.shop_name && <div className="text-[10px] text-[var(--sg-muted)]">{row.shop_name}</div>}
                    </td>
                    <td className="px-3 py-3 text-end font-extrabold tabular-nums text-emerald-700">
                      {row.admin_commission_formatted}
                    </td>
                    <td className="px-3 py-3 text-end font-bold tabular-nums text-[var(--sg-black)]">
                      {row.seller_earning_formatted}
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums text-[var(--sg-muted)]">{row.created_at}</td>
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
/* 7. WALLET TRANSACTION REPORT                                               */
/* -------------------------------------------------------------------------- */

interface WalletHistoryPayload {
  summary: {
    total_txns: number;
    total_amount: number;
    total_amount_formatted: string;
    pending_count: number;
    unique_users: number;
  };
  wallet_users: Array<{ id: number; name: string }>;
  data: Array<{
    id: number;
    user_id: number | null;
    customer_name: string;
    customer_email: string;
    amount: number;
    amount_formatted: string;
    payment_method: string;
    offline_payment: boolean;
    approval: boolean;
    created_at: string;
  }>;
  meta: PaginationMeta;
}

export function WalletHistoryReportTab() {
  const [userId, setUserId] = useState("");
  const [approval, setApproval] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-wallet", userId, approval, dateFrom, dateTo, search, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<WalletHistoryPayload>>("/admin/reports/wallet-history", {
          params: {
            user_id: userId || undefined,
            approval: approval === "all" ? undefined : approval,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            search: search || undefined,
            page,
            per_page: 15,
          },
        })
      ).data.data,
  });

  const handleExport = () => {
    if (!data) return;
    exportRowsToCsv(
      "wallet-transactions-report",
      ["Customer", "Email", "Date", "Amount (SAR)", "Payment Method", "Approval"],
      data.data.map((r) => [
        r.customer_name,
        r.customer_email,
        r.created_at,
        r.amount,
        r.payment_method,
        r.offline_payment ? (r.approval ? "Approved" : "Pending") : "N/A",
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total Wallet Volume", value: data?.summary.total_amount_formatted ?? "SAR 0.00", tone: "success" },
          { label: "Transactions", value: data?.summary.total_txns ?? 0 },
          {
            label: "Pending Offline Approvals",
            value: data?.summary.pending_count ?? 0,
            tone: (data?.summary.pending_count ?? 0) > 0 ? "warning" : "default",
          },
          { label: "Active Wallet Users", value: data?.summary.unique_users ?? 0 },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs">
        <div className="relative flex-1 min-w-[180px]">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search customer or payment method..."
            className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs font-medium outline-none focus:border-[var(--sg-black)]"
          />
        </div>
        <select
          value={userId}
          onChange={(e) => {
            setUserId(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="">All Wallet Users</option>
          {(data?.wallet_users || []).map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select
          value={approval}
          onChange={(e) => {
            setApproval(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        >
          <option value="all">All Statuses</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending Offline</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-bold"
        />
        <ExportCsvButton onClick={handleExport} disabled={!data?.data.length} />
      </div>

      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start">#</th>
                <th className="px-3 py-2.5 text-start">Customer</th>
                <th className="px-3 py-2.5 text-start">Date</th>
                <th className="px-3 py-2.5 text-end">Amount</th>
                <th className="px-3 py-2.5 text-start">Payment Method</th>
                <th className="px-3 py-2.5 text-end">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    Loading wallet transactions...
                  </td>
                </tr>
              ) : (data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    No wallet transactions recorded yet.
                  </td>
                </tr>
              ) : (
                data!.data.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3 tabular-nums text-[var(--sg-muted)]">
                      {(data!.meta.current_page - 1) * data!.meta.per_page + idx + 1}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[var(--sg-black)]">{row.customer_name}</div>
                      {row.customer_email && <div className="text-[10px] text-[var(--sg-muted)]">{row.customer_email}</div>}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-[var(--sg-muted)]">{row.created_at}</td>
                    <td className="px-3 py-3 text-end font-black tabular-nums text-[var(--sg-black)]">
                      {row.amount_formatted}
                    </td>
                    <td className="px-3 py-3 font-semibold text-[var(--sg-ink)]">{row.payment_method}</td>
                    <td className="px-3 py-3 text-end">
                      {row.offline_payment ? (
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            row.approval ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {row.approval ? "Approved" : "Pending"}
                        </span>
                      ) : (
                        <span className="text-[var(--sg-muted)]">Auto / Online</span>
                      )}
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
/* 8. ORDERS, PAYMENT METHODS & CUSTOMER REVENUE ANALYTICS (EXTRA REPORT)     */
/* -------------------------------------------------------------------------- */

interface OrdersAnalyticsPayload {
  range: string;
  summary: {
    total_orders: number;
    valid_orders: number;
    cancelled_orders: number;
    paid_orders: number;
    gross_revenue: number;
    gross_revenue_formatted: string;
    aov: number;
    aov_formatted: string;
    paid_rate_pct: number;
    cancel_rate_pct: number;
    rfq_total: number;
    rfq_pending: number;
    b2b_accounts: number;
  };
  payment_methods: Array<{ method: string; raw_method: string; orders_count: number; total: number; formatted: string }>;
  delivery_statuses: Array<{ status: string; label: string; orders_count: number; total: number; formatted: string }>;
  top_customers: Array<{
    user_id: number;
    name: string;
    email: string;
    account_type: string;
    orders_count: number;
    total_spent: number;
    total_spent_formatted: string;
    avg_order: number;
    last_order_at: string;
  }>;
}

const PIE_COLORS = ["#1D82FA", "#10B981", "#F59E0B", "#8F60EE", "#F0416C", "#06B6D4"];
const STATUS_COLORS: Record<string, string> = {
  pending: "#F59E0B",
  confirmed: "#1D82FA",
  picked_up: "#8F60EE",
  on_the_way: "#06B6D4",
  delivered: "#10B981",
  cancelled: "#EF4444",
};

export function OrdersAnalyticsReportTab() {
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "12m" | "all">("all");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-report-orders-analytics", range],
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<OrdersAnalyticsPayload>>("/admin/reports/orders-analytics", {
          params: { range },
        })
      ).data.data,
  });

  const handleExportCustomers = () => {
    if (!data) return;
    exportRowsToCsv(
      `top-customers-report-${range}`,
      ["Customer", "Email", "Account Type", "Orders", "Total Spent (SAR)", "Avg Order (SAR)", "Last Order"],
      data.top_customers.map((c) => [
        c.name,
        c.email,
        c.account_type,
        c.orders_count,
        c.total_spent,
        c.avg_order,
        c.last_order_at,
      ]),
    );
  };

  if (isLoading || !data) {
    return <div className="h-80 animate-pulse rounded-2xl bg-white" />;
  }

  const s = data.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--sg-border)] bg-white px-5 py-3.5 shadow-2xs">
        <div className="text-xs font-bold text-[var(--sg-muted)]">
          Filter analytics window •{" "}
          <strong className="text-[var(--sg-black)]">
            {s.b2b_accounts} B2B accounts • {s.rfq_total} RFQs ({s.rfq_pending} pending)
          </strong>
        </div>
        <div className="flex items-center gap-2">
          <IntervalTabs
            value={range}
            onChange={setRange}
            options={[
              { value: "7d", label: "7D" },
              { value: "30d", label: "30D" },
              { value: "90d", label: "90D" },
              { value: "12m", label: "12M" },
              { value: "all", label: "All Time" },
            ]}
          />
          <ExportCsvButton onClick={handleExportCustomers} disabled={!data.top_customers.length} />
        </div>
      </div>

      <StatStrip
        items={[
          { label: "Gross Revenue", value: s.gross_revenue_formatted, hint: `${s.valid_orders} valid orders`, tone: "success" },
          { label: "Avg Order Value (AOV)", value: s.aov_formatted },
          { label: "Paid Conversion Rate", value: `${s.paid_rate_pct}%`, hint: `${s.paid_orders} of ${s.total_orders} paid`, tone: "success" },
          {
            label: "Cancellation Rate",
            value: `${s.cancel_rate_pct}%`,
            hint: `${s.cancelled_orders} cancelled`,
            tone: s.cancel_rate_pct > 15 ? "danger" : "default",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Payment Methods Breakdown */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <h3 className="mb-1 text-sm font-black text-[var(--sg-black)]">Revenue by Payment Method</h3>
          <p className="mb-4 text-xs text-[var(--sg-muted)]">Non-cancelled order volume split across gateways</p>
          {data.payment_methods.length === 0 ? (
            <p className="py-12 text-center text-xs text-[var(--sg-muted)]">No payment method data in this period.</p>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={data.payment_methods}
                      dataKey="total"
                      nameKey="method"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {data.payment_methods.map((entry, idx) => (
                        <Cell key={entry.raw_method} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }}
                      formatter={(v) => [formatSar(Number(v || 0)), "Revenue"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {data.payment_methods.map((m, idx) => (
                  <div key={m.raw_method} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="truncate font-semibold text-[var(--sg-ink)]">{m.method}</span>
                    </div>
                    <div className="text-end shrink-0 tabular-nums">
                      <div className="font-extrabold text-[var(--sg-black)]">{m.formatted}</div>
                      <div className="text-[10px] text-[var(--sg-muted)]">{m.orders_count} orders</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Delivery Status Breakdown */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
          <h3 className="mb-1 text-sm font-black text-[var(--sg-black)]">Orders by Fulfillment Status</h3>
          <p className="mb-4 text-xs text-[var(--sg-muted)]">Pipeline distribution & value</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={data.delivery_statuses} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tickFormatter={formatCompact} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EB", fontSize: 12 }} />
                <Bar dataKey="orders_count" name="Orders" radius={[6, 6, 0, 0]} maxBarSize={42}>
                  {data.delivery_statuses.map((entry) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "#111111"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Customers Table */}
      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-5 shadow-2xs">
        <h3 className="mb-3 text-sm font-black text-[var(--sg-black)]">Top Customers by Lifetime Spend</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--sg-muted)]">
              <tr>
                <th className="px-3 py-2.5 text-start">#</th>
                <th className="px-3 py-2.5 text-start">Customer</th>
                <th className="px-3 py-2.5 text-start">Type</th>
                <th className="px-3 py-2.5 text-end">Orders</th>
                <th className="px-3 py-2.5 text-end">Avg Order</th>
                <th className="px-3 py-2.5 text-end">Total Spent</th>
                <th className="px-3 py-2.5 text-end">Last Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sg-border)]">
              {data.top_customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--sg-muted)]">
                    No customer orders in this date range.
                  </td>
                </tr>
              ) : (
                data.top_customers.map((c, idx) => (
                  <tr key={c.user_id} className="hover:bg-[var(--sg-surface)]/70">
                    <td className="px-3 py-3 tabular-nums text-[var(--sg-muted)]">{idx + 1}</td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[var(--sg-black)]">{c.name}</div>
                      {c.email && <div className="text-[10px] text-[var(--sg-muted)]">{c.email}</div>}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold capitalize ${
                          c.account_type === "business"
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {c.account_type}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-end font-mono font-bold tabular-nums">{c.orders_count}</td>
                    <td className="px-3 py-3 text-end tabular-nums text-[var(--sg-muted)]">{formatSar(c.avg_order)}</td>
                    <td className="px-3 py-3 text-end font-black tabular-nums text-emerald-700">
                      {c.total_spent_formatted}
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums text-[var(--sg-muted)]">{c.last_order_at}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
