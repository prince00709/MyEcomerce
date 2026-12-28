"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Box,
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  LifeBuoy,
  Package,
  PieChart as PieChartIcon,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { DashboardHeroMotionScene } from "@/components/admin/DashboardHeroMotionScene";
import { AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { SellerDashboardSkeleton } from "@/components/skeletons";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import { notifyError, notifySuccess } from "@/lib/alert";
import { baseCurrencySymbol } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { currentLocale, formatLocaleDate, formatLocaleNumber, localizeDigits, tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

interface SellerDashboardPayload {
  counters: {
    total_products: number;
    active_products: number;
    pending_products: number;
    draft_products?: number;
    low_stock_count?: number;
    out_of_stock_count?: number;
    total_orders: number;
    pending_orders: number;
    completed_orders: number;
    cancelled_orders?: number;
    paid_orders?: number;
    total_sales: number;
    total_sales_formatted: string;
    today_sales?: number;
    today_sales_formatted?: string;
    monthly_sales?: number;
    monthly_sales_formatted?: string;
    avg_order_value?: number;
    avg_order_value_formatted?: string;
    available_earnings: number;
    available_earnings_formatted: string;
    pending_withdrawals: number;
    pending_withdrawals_formatted: string;
    pending_withdrawals_count?: number;
    unanswered_queries?: number;
    open_tickets?: number;
    unread_notifications?: number;
    followers_count?: number;
    active_coupons?: number;
  };
  stats: {
    products_count: number;
    orders_count: number;
    pending_orders: number;
    total_sales_formatted: string;
    balance_formatted: string;
    rating: number;
  };
  revenue_chart?: Array<{ month: string; short_month?: string; revenue: number; orders: number }>;
  sales_chart: Array<{ day: string; total: number; orders?: number }>;
  order_statuses?: Array<{ status: string; total: number }>;
  payment_breakdown?: Array<{ name: string; total: number; amount: number; amount_formatted: string }>;
  recent_orders: Array<{
    id: number;
    code: string;
    customer_name?: string;
    date: string;
    items_count?: number;
    grand_total?: number;
    grand_total_formatted: string;
    payment_type?: string;
    payment_status?: string;
    delivery_status: string;
  }>;
  top_products?: Array<{
    id: number;
    name: string;
    slug?: string;
    category?: string;
    thumbnail?: string | null;
    num_of_sale: number;
    unit_price_formatted: string;
    revenue?: number;
    revenue_formatted?: string;
    current_stock: number;
  }>;
  inventory_watchlist?: Array<{
    id: number;
    name: string;
    category: string;
    stock: number;
    price_formatted: string;
  }>;
  shop?: {
    id: number;
    name: string;
    slug: string;
    logo?: string | null;
    verification_status: boolean;
    rating: number;
    followers_count?: number;
    commission_percentage?: number;
    bank_configured?: boolean;
  } | null;
}

const DEMO_DATA: SellerDashboardPayload = {
  counters: {
    total_products: 84,
    active_products: 76,
    pending_products: 3,
    draft_products: 5,
    low_stock_count: 6,
    out_of_stock_count: 2,
    total_orders: 318,
    pending_orders: 14,
    completed_orders: 286,
    cancelled_orders: 18,
    paid_orders: 294,
    total_sales: 842650,
    total_sales_formatted: "৳842,650.00",
    today_sales: 18420,
    today_sales_formatted: "৳18,420.00",
    monthly_sales: 194800,
    monthly_sales_formatted: "৳194,800.00",
    avg_order_value: 2808.83,
    avg_order_value_formatted: "৳2,808.83",
    available_earnings: 64280,
    available_earnings_formatted: "৳64,280.00",
    pending_withdrawals: 15000,
    pending_withdrawals_formatted: "৳15,000.00",
    pending_withdrawals_count: 1,
    unanswered_queries: 4,
    open_tickets: 1,
    unread_notifications: 5,
    followers_count: 1240,
    active_coupons: 4,
  },
  stats: {
    products_count: 84,
    orders_count: 318,
    pending_orders: 14,
    total_sales_formatted: "৳842,650.00",
    balance_formatted: "৳64,280.00",
    rating: 4.9,
  },
  revenue_chart: [
    { month: "Jan", short_month: "Jan", revenue: 38400, orders: 16 },
    { month: "Feb", short_month: "Feb", revenue: 46200, orders: 19 },
    { month: "Mar", short_month: "Mar", revenue: 51900, orders: 22 },
    { month: "Apr", short_month: "Apr", revenue: 58400, orders: 24 },
    { month: "May", short_month: "May", revenue: 64800, orders: 27 },
    { month: "Jun", short_month: "Jun", revenue: 61200, orders: 25 },
    { month: "Jul", short_month: "Jul", revenue: 74500, orders: 30 },
    { month: "Aug", short_month: "Aug", revenue: 81200, orders: 33 },
    { month: "Sep", short_month: "Sep", revenue: 78900, orders: 31 },
    { month: "Oct", short_month: "Oct", revenue: 92400, orders: 37 },
    { month: "Nov", short_month: "Nov", revenue: 108600, orders: 42 },
    { month: "Dec", short_month: "Dec", revenue: 126150, orders: 49 },
  ],
  sales_chart: [],
  order_statuses: [
    { status: "delivered", total: 286 },
    { status: "on_the_way", total: 8 },
    { status: "confirmed", total: 4 },
    { status: "pending", total: 2 },
    { status: "cancelled", total: 18 },
  ],
  payment_breakdown: [
    { name: "cash_on_delivery", total: 142, amount: 368400, amount_formatted: "৳368,400" },
    { name: "bkash", total: 96, amount: 244800, amount_formatted: "৳244,800" },
    { name: "sslcommerz", total: 54, amount: 158250, amount_formatted: "৳158,250" },
    { name: "nagad", total: 26, amount: 71200, amount_formatted: "৳71,200" },
  ],
  top_products: [
    { id: 1, name: "Noise-Cancelling Wireless Headphones Pro", category: "Audio", num_of_sale: 94, unit_price_formatted: "৳4,450", revenue: 418300, revenue_formatted: "৳418,300", current_stock: 28 },
    { id: 2, name: "Smart Fitness Watch AMOLED Series 9", category: "Wearables", num_of_sale: 68, unit_price_formatted: "৳3,890", revenue: 264520, revenue_formatted: "৳264,520", current_stock: 19 },
    { id: 3, name: "Minimalist Ceramic Pour-Over Coffee Set", category: "Home & Living", num_of_sale: 52, unit_price_formatted: "৳2,150", revenue: 111800, revenue_formatted: "৳111,800", current_stock: 14 },
    { id: 4, name: "65W GaN Fast Travel Charger 3-Port", category: "Accessories", num_of_sale: 45, unit_price_formatted: "৳1,680", revenue: 75600, revenue_formatted: "৳75,600", current_stock: 4 },
  ],
  inventory_watchlist: [
    { id: 4, name: "65W GaN Fast Travel Charger 3-Port", category: "Accessories", stock: 4, price_formatted: "৳1,680" },
    { id: 5, name: "Organic Linen Oversized Shirt (Sand)", category: "Fashion", stock: 2, price_formatted: "৳1,950" },
    { id: 6, name: "Portable Espresso Maker Travel Kit", category: "Kitchen", stock: 0, price_formatted: "৳5,200" },
  ],
  recent_orders: [
    { id: 101, code: "20261228-9014", customer_name: "Nadia Karim", date: "2026-12-28", items_count: 3, grand_total: 8920, grand_total_formatted: "৳8,920.00", payment_type: "bkash", payment_status: "paid", delivery_status: "pending" },
    { id: 102, code: "20261228-8841", customer_name: "Tariq Rahman", date: "2026-12-28", items_count: 1, grand_total: 4450, grand_total_formatted: "৳4,450.00", payment_type: "sslcommerz", payment_status: "paid", delivery_status: "confirmed" },
    { id: 103, code: "20261227-7732", customer_name: "Farhana Islam", date: "2026-12-27", items_count: 2, grand_total: 6040, grand_total_formatted: "৳6,040.00", payment_type: "cash_on_delivery", payment_status: "unpaid", delivery_status: "on_the_way" },
    { id: 104, code: "20261227-7610", customer_name: "Arif Hossain", date: "2026-12-27", items_count: 2, grand_total: 3890, grand_total_formatted: "৳3,890.00", payment_type: "nagad", payment_status: "paid", delivery_status: "delivered" },
    { id: 105, code: "20261226-7108", customer_name: "Sadia Afrin", date: "2026-12-26", items_count: 4, grand_total: 12450, grand_total_formatted: "৳12,450.00", payment_type: "bkash", payment_status: "paid", delivery_status: "delivered" },
  ],
  shop: {
    id: 1,
    name: "NovaCraft Official Store",
    slug: "novacraft-official",
    verification_status: true,
    rating: 4.9,
    followers_count: 1240,
    commission_percentage: 8,
    bank_configured: true,
  },
};

const PIE_COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6", "#EF4444", "#06B6D4"];

export default function SellerDashboardPage() {
  const [dataMode, setDataMode] = useState<"live" | "demo">("live");
  const [chartWindow, setChartWindow] = useState<"6m" | "12m">("12m");
  const [distTab, setDistTab] = useState<"status" | "payment">("status");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");

  const { data: liveData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["seller-dashboard"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerDashboardPayload>>("/seller/dashboard")).data.data,
  });

  const active = dataMode === "demo" ? DEMO_DATA : liveData;

  const chartSeries = useMemo(() => {
    if (!active) return [];
    const base =
      active.revenue_chart && active.revenue_chart.length > 0
        ? active.revenue_chart
        : (active.sales_chart || []).map((s) => ({
            month: s.day,
            short_month: s.day,
            revenue: s.total,
            orders: s.orders || 0,
          }));
    return chartWindow === "6m" ? base.slice(-6) : base;
  }, [active, chartWindow]);

  const distributionData = useMemo(() => {
    if (!active) return [];
    if (distTab === "payment") {
      return (active.payment_breakdown || []).map((p) => ({
        name: formatStatusLabel(p.name),
        value: p.total,
        sub: p.amount_formatted,
      }));
    }
    return (active.order_statuses || []).map((s) => ({
      name: formatStatusLabel(s.status),
      value: s.total,
      sub: `${s.total} ${tr("orders")}`,
    }));
  }, [active, distTab]);

  const filteredOrders = useMemo(() => {
    const rows = active?.recent_orders || [];
    const q = orderSearch.trim().toLowerCase();
    return rows.filter((o) => {
      if (orderStatusFilter !== "all" && o.delivery_status !== orderStatusFilter) return false;
      if (!q) return true;
      return `${o.code} ${o.customer_name || ""} ${o.delivery_status} ${o.payment_status || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [active?.recent_orders, orderSearch, orderStatusFilter]);

  if (dataMode === "live" && isLoading) return <SellerDashboardSkeleton />;
  if (dataMode === "live" && (isError || !liveData)) {
    return (
      <AdminQueryError
        title={tr("Seller dashboard unavailable")}
        message={getApiErrorMessage(error, tr("Could not load your shop analytics right now."))}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!active) return <SellerDashboardSkeleton />;

  const c = active.counters;
  const shop = active.shop;
  const topProducts = active.top_products || [];
  const maxSales = Math.max(1, ...topProducts.map((p) => p.num_of_sale || 1));
  const watchlist = active.inventory_watchlist || [];
  const totalDistCount = distributionData.reduce((s, d) => s + d.value, 0);

  const handleExportOrdersCsv = () => {
    if (filteredOrders.length === 0) return void notifyError(tr("No orders to export."));
    downloadCsv(
      `seller-recent-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      [tr("Order Code"), tr("Customer"), tr("Date"), tr("Total"), tr("Payment"), tr("Delivery")],
      filteredOrders.map((o) => [
        `#${o.code}`,
        o.customer_name || "Guest",
        o.date,
        o.grand_total_formatted,
        formatStatusLabel(o.payment_status || "unpaid"),
        formatStatusLabel(o.delivery_status),
      ])
    );
    void notifySuccess(tr("Orders CSV downloaded"));
  };

  const handlePrintOrders = () => {
    if (filteredOrders.length === 0) return void notifyError(tr("No orders to print."));
    printTableReport({
      title: `${shop?.name || tr("Seller")} — ${tr("Recent Shop Orders")}`,
      subtitle: dataMode === "demo" ? tr("Demo Snapshot") : tr("Live Store Telemetry"),
      kpis: [
        { label: tr("Total Sales"), value: c.total_sales_formatted },
        { label: tr("Total Orders"), value: c.total_orders },
        { label: tr("Available Balance"), value: c.available_earnings_formatted },
        { label: tr("Shop Rating"), value: `${active.stats.rating.toFixed(1)} ★` },
      ],
      headers: [tr("Order"), tr("Customer"), tr("Date"), tr("Total"), tr("Payment"), tr("Delivery")],
      rows: filteredOrders.map((o) => [
        `#${o.code}`,
        o.customer_name || "Guest",
        o.date,
        o.grand_total_formatted,
        formatStatusLabel(o.payment_status || "unpaid"),
        formatStatusLabel(o.delivery_status),
      ]),
    });
  };

  return (
    <div className="space-y-5 pb-14">
      {/* ================= TOP TELEMETRY BAR (LIVE / DEMO + QUICK ACTIONS) ================= */}
      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-bold text-emerald-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            {dataMode === "demo" ? tr("Demo Preview Mode") : tr("Live Shop Telemetry")}
          </span>
          {shop && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-1 font-bold text-[var(--admin-ink)]">
              <Store className="h-3.5 w-3.5 text-[var(--admin-accent-strong)]" />
              {shop.name}
              {shop.verification_status ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
              )}
            </span>
          )}
          {c.avg_order_value_formatted && (
            <span className="hidden text-[var(--admin-muted)] md:inline">
              {tr("Avg Order:")} <strong className="text-[var(--admin-ink)] tabular-nums">{localizeDigits(c.avg_order_value_formatted)}</strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live vs Demo Switch */}
          <div className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setDataMode("live")}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${
                dataMode === "live"
                  ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {tr("Live Data")}
            </button>
            <button
              type="button"
              onClick={() => setDataMode("demo")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 transition ${
                dataMode === "demo"
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              <Sparkles className="h-3 w-3" /> {tr("Demo")}
            </button>
          </div>

          <Link
            href="/seller/pos"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)]"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> {tr("POS")}
          </Link>
          <Link
            href="/seller/earnings"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)]"
          >
            <Wallet className="h-3.5 w-3.5" /> {tr("Payouts")}
          </Link>
          <Link
            href="/seller/products/create"
            className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-full px-3.5 text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" /> {tr("New Product")}
          </Link>
        </div>
      </div>

      {/* ================= PRIMARY 4 EXECUTIVE KPI CARDS (DARK HERO + 3 CARDS) ================= */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Dark Hero Revenue Card matching Admin Dashboard */}
        <div className="admin-card-dark relative overflow-hidden rounded-[26px] border border-white/10 p-5 shadow-lg">
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-65">{tr("Total Shop Revenue")}</p>
              <p className="mt-2 text-2xl font-black tracking-tight tabular-nums sm:text-3xl">
                {localizeDigits(c.total_sales_formatted || `${baseCurrencySymbol()} 0.00`)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] opacity-75">
                <span>{tr("Today:")} <strong>{localizeDigits(c.today_sales_formatted || `${baseCurrencySymbol()} 0`)}</strong></span>
                <span>•</span>
                <span>{tr("Month:")} <strong>{localizeDigits(c.monthly_sales_formatted || `${baseCurrencySymbol()} 0`)}</strong></span>
              </div>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]">
              <TrendingUp className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 opacity-85">
            <DashboardHeroMotionScene accent="var(--admin-accent)" />
          </div>
        </div>

        {/* Orders KPI */}
        <Link href="/seller/orders" className="admin-card group flex flex-col justify-between rounded-[26px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:border-[var(--admin-accent-border)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Shop Orders")}</p>
              <p className="mt-2 text-3xl font-black text-[var(--admin-ink)] tabular-nums">
                {formatLocaleNumber(c.total_orders)}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
              <Package className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[var(--admin-line)] pt-3 text-[11px] text-[var(--admin-muted)]">
            <span>{c.completed_orders} {tr("delivered")} · <strong className="text-amber-600">{c.pending_orders} {tr("active")}</strong></span>
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </Link>

        {/* Available Earnings KPI */}
        <Link href="/seller/earnings" className="admin-card group flex flex-col justify-between rounded-[26px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:border-[var(--admin-accent-border)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Available Earnings")}</p>
              <p className="mt-2 text-2xl font-black text-[var(--admin-ink)] tabular-nums sm:text-3xl">
                {localizeDigits(c.available_earnings_formatted || `${baseCurrencySymbol()} 0.00`)}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[var(--admin-line)] pt-3 text-[11px] text-[var(--admin-muted)]">
            <span>{tr("Pending payout:")} <strong className="text-[var(--admin-ink)]">{localizeDigits(c.pending_withdrawals_formatted)}</strong></span>
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </Link>

        {/* Catalog & Shop Rating KPI */}
        <Link href="/seller/products" className="admin-card group flex flex-col justify-between rounded-[26px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:border-[var(--admin-accent-border)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Catalog & Rating")}</p>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="text-3xl font-black text-[var(--admin-ink)] tabular-nums">
                  {formatLocaleNumber(c.total_products)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-extrabold text-amber-600">
                  <Star className="h-3 w-3 fill-current" /> {active.stats.rating.toFixed(1)}
                </span>
              </div>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
              <Box className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[var(--admin-line)] pt-3 text-[11px] text-[var(--admin-muted)]">
            <span>{c.active_products} {tr("live")} · {c.followers_count ?? 0} {tr("followers")}</span>
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </Link>
      </div>

      {/* ================= 6 SECONDARY OPERATIONAL STRIP CARDS ================= */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: tr("Pending Orders"), value: c.pending_orders, href: "/seller/orders", icon: Package, tone: c.pending_orders > 0 ? "text-amber-600" : "text-emerald-600" },
          { label: tr("Low / Out Stock"), value: (c.low_stock_count || 0) + (c.out_of_stock_count || 0), href: "/seller/products", icon: AlertTriangle, tone: ((c.low_stock_count || 0) + (c.out_of_stock_count || 0)) > 0 ? "text-rose-600" : "text-emerald-600" },
          { label: tr("Unanswered Q&A"), value: c.unanswered_queries || 0, href: "/seller/queries", icon: HelpCircle, tone: (c.unanswered_queries || 0) > 0 ? "text-amber-600" : "text-[var(--admin-ink)]" },
          { label: tr("Open Tickets"), value: c.open_tickets || 0, href: "/seller/support-tickets", icon: LifeBuoy, tone: "text-[var(--admin-ink)]" },
          { label: tr("Active Coupons"), value: c.active_coupons || 0, href: "/seller/coupons", icon: Tag, tone: "text-[var(--admin-ink)]" },
          { label: tr("Shop Followers"), value: c.followers_count || 0, href: "/seller/reviews", icon: Users, tone: "text-[var(--admin-ink)]" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 transition hover:border-[var(--admin-accent-border)]"
            >
              <div className="flex items-center justify-between text-[var(--admin-muted)]">
                <span className="truncate text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
                <Icon className="h-3.5 w-3.5 shrink-0" />
              </div>
              <p className={`mt-1.5 text-xl font-black tabular-nums ${item.tone}`}>
                {formatLocaleNumber(item.value)}
              </p>
            </Link>
          );
        })}
      </div>

      {/* ================= REVENUE VELOCITY + DISTRIBUTION CHARTS ================= */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="admin-card rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-black text-[var(--admin-ink)]">
                <BarChart3 className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                {tr("Revenue & Order Velocity")}
              </h2>
              <p className="text-[11px] text-[var(--admin-muted)]">
                {tr("Monthly gross shop sales alongside order volume")}
              </p>
            </div>
            <div className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px] font-bold">
              {(["6m", "12m"] as const).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => setChartWindow(win)}
                  className={`cursor-pointer rounded-full px-3 py-1 transition ${
                    chartWindow === win
                      ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {win === "6m" ? tr("6 Months") : tr("12 Months")}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={`${currentLocale()}-${chartWindow}-${dataMode}`} data={chartSeries}>
                <defs>
                  <linearGradient id="sellerRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--admin-accent)" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="var(--admin-accent)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis dataKey="short_month" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => formatLocaleNumber(v)} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--admin-dark)",
                    color: "var(--admin-dark-ink)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "14px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="revenue"
                  name={tr("Revenue")}
                  stroke="var(--admin-ink)"
                  strokeWidth={2.5}
                  fill="url(#sellerRevGrad)"
                />
                <Bar
                  yAxisId="right"
                  dataKey="orders"
                  name={tr("Orders")}
                  fill="var(--admin-accent)"
                  radius={[6, 6, 0, 0]}
                  barSize={14}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Distribution Donut */}
        <div className="admin-card flex flex-col justify-between rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-[var(--admin-ink)]">
              <PieChartIcon className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              {tr("Distribution")}
            </h2>
            <div className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setDistTab("status")}
                className={`cursor-pointer rounded-full px-2.5 py-1 ${distTab === "status" ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]" : "text-[var(--admin-muted)]"}`}
              >
                {tr("Orders")}
              </button>
              <button
                type="button"
                onClick={() => setDistTab("payment")}
                className={`cursor-pointer rounded-full px-2.5 py-1 ${distTab === "payment" ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]" : "text-[var(--admin-muted)]"}`}
              >
                {tr("Payments")}
              </button>
            </div>
          </div>

          {distributionData.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-12 text-xs text-[var(--admin-muted)]">
              {tr("No order breakdown data yet.")}
            </div>
          ) : (
            <>
              <div className="relative h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distributionData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {distributionData.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-black text-[var(--admin-ink)] tabular-nums">{totalDistCount}</span>
                  <span className="text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Total")}</span>
                </div>
              </div>
              <div className="mt-2 space-y-1.5">
                {distributionData.slice(0, 5).map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 truncate text-[var(--admin-ink)]">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                      <span className="truncate font-semibold">{item.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--admin-muted)] tabular-nums">
                      {item.sub}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ================= TOP PRODUCTS + INVENTORY WATCHLIST + ACTION QUEUE ================= */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Top Selling Products */}
        <div className="admin-card rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:col-span-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Top Selling Products")}</h2>
            <Link href="/seller/products" className="text-xs font-bold text-[var(--admin-accent-strong)] hover:underline">
              {tr("All Products →")}
            </Link>
          </div>
          {topProducts.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--admin-muted)]">{tr("Publish products to track top performers.")}</p>
          ) : (
            <div className="space-y-3">
              {topProducts.map((p) => {
                const pct = Math.max(8, Math.round(((p.num_of_sale || 0) / maxSales) * 100));
                return (
                  <Link
                    key={p.id}
                    href={`/seller/products/${p.id}/edit`}
                    className="block rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 transition hover:border-[var(--admin-accent-border)]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[var(--admin-ink)]">{p.name}</p>
                        <p className="text-[10px] text-[var(--admin-muted)]">
                          {p.category || tr("General")} · {p.num_of_sale} {tr("sold")} · {tr("Stock:")} {p.current_stock}
                        </p>
                      </div>
                      <span className="shrink-0 font-extrabold text-[var(--admin-ink)] tabular-nums">
                        {p.revenue_formatted || p.unit_price_formatted}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--admin-line)]">
                      <div className="h-full rounded-full bg-[var(--admin-accent)]" style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Action Required Queue */}
        <div className="admin-card rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:col-span-4 space-y-3">
          <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Action Required")}</h2>
          <div className="space-y-2">
            {[
              { label: tr("Orders to Fulfill"), count: c.pending_orders, href: "/seller/orders", tone: c.pending_orders > 0 ? "bg-amber-500/15 text-amber-600" : "bg-emerald-500/15 text-emerald-600" },
              { label: tr("Unanswered Product Q&A"), count: c.unanswered_queries || 0, href: "/seller/queries", tone: (c.unanswered_queries || 0) > 0 ? "bg-amber-500/15 text-amber-600" : "bg-emerald-500/15 text-emerald-600" },
              { label: tr("Pending Admin Approval"), count: c.pending_products, href: "/seller/products", tone: c.pending_products > 0 ? "bg-sky-500/15 text-sky-600" : "bg-emerald-500/15 text-emerald-600" },
              { label: tr("Open Support Tickets"), count: c.open_tickets || 0, href: "/seller/support-tickets", tone: (c.open_tickets || 0) > 0 ? "bg-amber-500/15 text-amber-600" : "bg-emerald-500/15 text-emerald-600" },
              { label: tr("Unread Notifications"), count: c.unread_notifications || 0, href: "/seller/notifications", tone: (c.unread_notifications || 0) > 0 ? "bg-rose-500/15 text-rose-600" : "bg-emerald-500/15 text-emerald-600" },
              {
                label: shop?.verification_status ? tr("Shop KYC Verified") : tr("Complete Shop Verification"),
                count: shop?.verification_status ? 0 : 1,
                href: "/seller/verification",
                tone: shop?.verification_status ? "bg-emerald-500/15 text-emerald-600" : "bg-rose-500/15 text-rose-600",
                statusLabel: shop?.verification_status ? tr("OK") : tr("Action"),
              },
            ].map((row) => (
              <Link
                key={row.label}
                href={row.href}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3.5 py-2.5 text-xs font-semibold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)]"
              >
                <span className="truncate">{row.label}</span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black tabular-nums ${row.tone}`}>
                  {"statusLabel" in row && row.statusLabel ? row.statusLabel : row.count}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Inventory Watchlist */}
        <div className="admin-card rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-[var(--admin-ink)]">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              {tr("Inventory Watchlist")}
            </h2>
          </div>
          {watchlist.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--admin-line)] py-10 text-center">
              <CheckCircle2 className="h-7 w-7 text-emerald-500" />
              <p className="mt-2 text-xs font-bold text-[var(--admin-ink)]">{tr("Stock levels healthy")}</p>
              <p className="text-[11px] text-[var(--admin-muted)]">{tr("No low or out-of-stock SKUs.")}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {watchlist.map((item) => (
                <Link
                  key={item.id}
                  href={`/seller/products/${item.id}/edit`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3 text-xs transition hover:border-amber-500/40"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[var(--admin-ink)]">{item.name}</p>
                    <p className="text-[10px] text-[var(--admin-muted)]">{item.category} · {item.price_formatted}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${item.stock <= 0 ? "bg-rose-500/15 text-rose-600" : "bg-amber-500/15 text-amber-600"}`}>
                    {item.stock <= 0 ? tr("Out") : `${item.stock} left`}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ================= RECENT SHOP ORDERS TABLE ================= */}
      <div className="admin-card overflow-hidden rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] p-4 sm:px-5">
          <div>
            <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Recent Shop Orders")}</h2>
            <p className="text-[11px] text-[var(--admin-muted)]">{tr("Filter latest orders, export CSV, or jump straight into fulfillment")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={tr("Filter code or buyer...")}
                className="h-8 w-44 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
            </div>
            <div className="flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px] font-bold">
              {["all", "pending", "confirmed", "delivered"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`cursor-pointer rounded-full px-2.5 py-1 capitalize ${
                    orderStatusFilter === st
                      ? "bg-[var(--admin-dark)] text-[var(--admin-dark-ink)]"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {st === "all" ? tr("All") : formatStatusLabel(st)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handlePrintOrders}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)]"
            >
              <Printer className="h-3.5 w-3.5" /> {tr("Print")}
            </button>
            <button
              type="button"
              onClick={handleExportOrdersCsv}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)]"
            >
              <Download className="h-3.5 w-3.5" /> {tr("CSV")}
            </button>
            <Link href="/seller/orders" className="text-xs font-bold text-[var(--admin-accent-strong)] hover:underline">
              {tr("View All")} →
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/55 text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                <th className="px-5 py-3 text-start">{tr("Order Code")}</th>
                <th className="px-5 py-3 text-start">{tr("Customer")}</th>
                <th className="px-5 py-3 text-start">{tr("Date")}</th>
                <th className="px-5 py-3 text-start">{tr("Total")}</th>
                <th className="px-5 py-3 text-start">{tr("Payment")}</th>
                <th className="px-5 py-3 text-start">{tr("Delivery")}</th>
                <th className="px-5 py-3 text-end">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-xs text-[var(--admin-muted)]">
                    {tr("No shop orders match your filter.")}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => (
                  <tr key={ord.id} className="transition hover:bg-[var(--admin-bg)]/45">
                    <td className="px-5 py-3.5 font-mono font-bold text-[var(--admin-ink)]">#{ord.code}</td>
                    <td className="px-5 py-3.5 font-semibold text-[var(--admin-ink)]">{ord.customer_name || tr("Customer")}</td>
                    <td className="px-5 py-3.5 text-[var(--admin-muted)] tabular-nums">{formatLocaleDate(ord.date)}</td>
                    <td className="px-5 py-3.5 font-extrabold text-[var(--admin-ink)] tabular-nums">{localizeDigits(ord.grand_total_formatted)}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${ord.payment_status === "paid" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                        {formatStatusLabel(ord.payment_status || "unpaid")}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[var(--admin-ink)]">
                        {formatStatusLabel(ord.delivery_status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      <Link
                        href={dataMode === "demo" ? "/seller/orders" : `/seller/orders/${ord.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                      >
                        {tr("Manage")} <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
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
