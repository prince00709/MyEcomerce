"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  AreaChart as AreaChartIcon,
  ArrowUpRight,
  Award,
  BarChart3,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Layers,
  Package,
  PieChart as PieChartIcon,
  Plus,
  Radar as RadarIcon,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { DashboardHeroMotionScene } from "@/components/admin/DashboardHeroMotionScene";
import { adminMotionEnabled, subscribeAdminFrame } from "@/lib/admin-motion-loop";
import { notify } from "@/lib/toast";
import type { ApiResponse } from "@/types";
import { currentLocale, formatLocaleDate, intlLocale, localizeDigits, tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";
import { baseCurrencySymbol } from "@/lib/currency";

interface AdminOverview {
  kpis: {
    total_revenue: number;
    total_revenue_formatted: string;
    today_revenue?: number;
    today_revenue_formatted?: string;
    today_orders?: number;
    monthly_revenue?: number;
    monthly_revenue_formatted?: string;
    avg_order_value?: number;
    avg_order_value_formatted?: string;
    total_orders: number;
    paid_orders?: number;
    pending_orders: number;
    delivered_orders?: number;
    total_customers: number;
    new_customers_30d?: number;
    returning_customers?: number;
    total_sellers: number;
    verified_sellers?: number;
    pending_sellers: number;
    total_products: number;
    active_products?: number;
    pending_products: number;
    wholesale_count?: number;
    out_of_stock_count?: number;
    low_stock_count?: number;
    total_categories: number;
    total_brands: number;
    approved_b2b?: number;
    pending_b2b: number;
    pending_rfqs: number;
    quoted_rfqs?: number;
    pending_withdrawals: number;
    pending_reviews?: number;
    pending_refunds?: number;
    active_coupons?: number;
  };
  revenue_chart: Array<{ month: string; revenue: number; orders: number; customers: number }>;
  order_statuses: Array<{ status: string; total: number }>;
  payment_breakdown?: Array<{ name: string; total: number; amount: number; amount_formatted?: string }>;
  channel_breakdown?: Array<{ name: string; total: number }>;
  top_sellers?: Array<{ id: number; name: string; orders: number; revenue: number; revenue_formatted: string }>;
  top_categories?: Array<{ id: number; name: string; products: number; units: number; sales: number }>;
  top_brands?: Array<{ id: number; name: string; products: number; units: number }>;
  top_products?: Array<{ id: number; name: string; units: number; stock: number; revenue: number; revenue_formatted: string }>;
  top_customers?: Array<{ id: number; name: string; email: string; account_type: string; orders: number; spent: number; spent_formatted: string }>;
  inventory_watchlist?: Array<{ id: number; name: string; category: string; stock: number; price_formatted: string }>;
  recent_orders: Array<{
    id: number;
    code: string;
    customer_name: string;
    date: string;
    grand_total: number;
    grand_total_formatted: string;
    payment_type?: string;
    payment_status: string;
    delivery_status: string;
  }>;
}

/* ========================= RICH MODERN E-COMMERCE DEMO DATASET ========================= */
const DEMO_REVENUE_12M = [
  { month: "Jan", revenue: 64200, orders: 68, customers: 41 },
  { month: "Feb", revenue: 78500, orders: 84, customers: 52 },
  { month: "Mar", revenue: 73900, orders: 77, customers: 48 },
  { month: "Apr", revenue: 96400, orders: 102, customers: 64 },
  { month: "May", revenue: 112800, orders: 118, customers: 74 },
  { month: "Jun", revenue: 105400, orders: 112, customers: 69 },
  { month: "Jul", revenue: 129600, orders: 138, customers: 85 },
  { month: "Aug", revenue: 141200, orders: 149, customers: 94 },
  { month: "Sep", revenue: 134800, orders: 142, customers: 89 },
  { month: "Oct", revenue: 162400, orders: 174, customers: 108 },
  { month: "Nov", revenue: 189500, orders: 204, customers: 126 },
  { month: "Dec", revenue: 224800, orders: 242, customers: 148 },
];

const DEMO_ORDER_STATUSES = [
  { status: "delivered", total: 158 },
  { status: "on_the_way", total: 36 },
  { status: "confirmed", total: 28 },
  { status: "pending", total: 19 },
  { status: "cancelled", total: 9 },
];

const DEMO_PAYMENT_BREAKDOWN = [
  { name: "cash_on_delivery", total: 112, amount: 468000, amount_formatted: "৳468,000" },
  { name: "bkash", total: 64, amount: 289400, amount_formatted: "৳289,400" },
  { name: "sslcommerz", total: 42, amount: 312500, amount_formatted: "৳312,500" },
  { name: "nagad", total: 22, amount: 118200, amount_formatted: "৳118,200" },
  { name: "stripe", total: 10, amount: 94600, amount_formatted: "৳94,600" },
];

const DEMO_CHANNEL_BREAKDOWN = [
  { name: "Marketplace Sellers", total: 148 },
  { name: "In-House Store", total: 74 },
  { name: "B2B / Wholesale", total: 28 },
];

const DEMO_TOP_SELLERS = [
  { id: 1, name: "TechNova Official", orders: 64, revenue: 418500, revenue_formatted: "৳418,500" },
  { id: 2, name: "Urban Thread Studio", orders: 52, revenue: 294200, revenue_formatted: "৳294,200" },
  { id: 3, name: "Nordic Home Living", orders: 41, revenue: 238900, revenue_formatted: "৳238,900" },
  { id: 4, name: "Glow Botanicals", orders: 36, revenue: 184600, revenue_formatted: "৳184,600" },
  { id: 5, name: "Pulse Wearables", orders: 29, revenue: 156800, revenue_formatted: "৳156,800" },
  { id: 6, name: "Metro Lifestyle Co.", orders: 22, revenue: 112400, revenue_formatted: "৳112,400" },
];

const DEMO_TOP_CATEGORIES = [
  { id: 1, name: "Electronics", products: 62, units: 412, sales: 482000 },
  { id: 2, name: "Fashion", products: 88, units: 638, sales: 394000 },
  { id: 3, name: "Home & Living", products: 54, units: 289, sales: 318000 },
  { id: 4, name: "Beauty & Care", products: 46, units: 518, sales: 264000 },
  { id: 5, name: "Smartphones", products: 28, units: 144, sales: 245000 },
  { id: 6, name: "Wearables", products: 31, units: 215, sales: 189000 },
];

const DEMO_TOP_BRANDS = [
  { id: 1, name: "Sony", products: 26, units: 194 },
  { id: 2, name: "Apple", products: 19, units: 168 },
  { id: 3, name: "Samsung", products: 32, units: 210 },
  { id: 4, name: "Nike", products: 41, units: 248 },
  { id: 5, name: "Dyson", products: 14, units: 96 },
  { id: 6, name: "Adidas", products: 35, units: 204 },
];

const DEMO_TOP_PRODUCTS = [
  { id: 1, name: "Sony WH-1000XM5 Wireless ANC Headphones", units: 84, stock: 24, revenue: 285600, revenue_formatted: "৳285,600" },
  { id: 2, name: "Apple Watch Series 10 Titanium GPS 46mm", units: 48, stock: 12, revenue: 239400, revenue_formatted: "৳239,400" },
  { id: 3, name: "Minimalist Ceramic Pour-Over Coffee Set", units: 142, stock: 38, revenue: 168200, revenue_formatted: "৳168,200" },
  { id: 4, name: "Nike Air Max Pulse Lifestyle Sneakers", units: 96, stock: 19, revenue: 152800, revenue_formatted: "৳152,800" },
  { id: 5, name: "Smart Ultrasonic Aroma Diffuser Pro", units: 118, stock: 31, revenue: 114900, revenue_formatted: "৳114,900" },
];

const DEMO_TOP_CUSTOMERS = [
  { id: 1, name: "Tanvir Ahmed", email: "tanvir@dhakaretail.com", account_type: "business", orders: 18, spent: 184500, spent_formatted: "৳184,500" },
  { id: 2, name: "Nusrat Jahan", email: "nusrat.j@outlook.com", account_type: "retail", orders: 14, spent: 112400, spent_formatted: "৳112,400" },
  { id: 3, name: "Apex Retail Supply", email: "orders@apexsupply.io", account_type: "business", orders: 11, spent: 96800, spent_formatted: "৳96,800" },
  { id: 4, name: "Farhan Karim", email: "farhan.k@gmail.com", account_type: "retail", orders: 9, spent: 68200, spent_formatted: "৳68,200" },
  { id: 5, name: "Sadia Rahman", email: "sadia.rahman@mail.com", account_type: "retail", orders: 7, spent: 54900, spent_formatted: "৳54,900" },
];

const DEMO_INVENTORY_WATCHLIST = [
  { id: 101, name: "Bose QuietComfort Ultra Earbuds — Black", category: "Audio", stock: 0, price_formatted: "৳28,900" },
  { id: 102, name: "Linen Oversized Resort Shirt — Sand M", category: "Fashion", stock: 2, price_formatted: "৳3,450" },
  { id: 103, name: "Keychron Q1 Pro Wireless Mechanical Keyboard", category: "Electronics", stock: 3, price_formatted: "৳18,500" },
  { id: 104, name: "Dyson Airwrap Multi-Styler Complete", category: "Beauty & Care", stock: 4, price_formatted: "৳59,900" },
  { id: 105, name: "Minimalist Matte Desk Lamp with Qi Charger", category: "Home & Living", stock: 5, price_formatted: "৳4,950" },
];

const DEMO_RECENT_ORDERS = [
  { id: 901, code: "EC-2026-4819", customer_name: "Tanvir Ahmed — Dhaka", date: "2026-12-28 09:42", grand_total: 18450, grand_total_formatted: "৳18,450", payment_type: "bkash", payment_status: "paid", delivery_status: "confirmed" },
  { id: 902, code: "EC-2026-4818", customer_name: "Nusrat Jahan — Chattogram", date: "2026-12-28 08:15", grand_total: 6290, grand_total_formatted: "৳6,290", payment_type: "sslcommerz", payment_status: "paid", delivery_status: "on_the_way" },
  { id: 903, code: "EC-2026-4817", customer_name: "Apex Retail Supply — Sylhet", date: "2026-12-27 18:30", grand_total: 42600, grand_total_formatted: "৳42,600", payment_type: "bank_transfer", payment_status: "paid", delivery_status: "delivered" },
  { id: 904, code: "EC-2026-4816", customer_name: "Farhan Karim — Dhaka", date: "2026-12-27 15:18", grand_total: 4180, grand_total_formatted: "৳4,180", payment_type: "cash_on_delivery", payment_status: "unpaid", delivery_status: "pending" },
  { id: 905, code: "EC-2026-4815", customer_name: "Sadia Rahman — Rajshahi", date: "2026-12-26 11:05", grand_total: 24720, grand_total_formatted: "৳24,720", payment_type: "nagad", payment_status: "paid", delivery_status: "delivered" },
  { id: 906, code: "EC-2026-4814", customer_name: "Mahmud Hasan — Khulna", date: "2026-12-25 16:40", grand_total: 9350, grand_total_formatted: "৳9,350", payment_type: "cash_on_delivery", payment_status: "unpaid", delivery_status: "cancelled" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dashboardMonth(value: unknown): string {
  const text = String(value ?? "");
  if (currentLocale() === "en") return text;
  const match = /^([A-Za-z]{3})(?:\s+(\d{4}))?$/.exec(text);
  if (!match || !MONTHS.includes(match[1])) return tr(text);
  const date = new Date(Number(match[2] || 2026), MONTHS.indexOf(match[1]), 1);
  return formatLocaleDate(date, match[2] ? { month: "short", year: "numeric" } : { month: "short" });
}
function dashboardCompact(value: number, alwaysThousands = false): string {
  if (currentLocale() === "en") {
    return alwaysThousands || value >= 1000 ? `${Math.round(value / 1000)}k` : String(value);
  }
  return new Intl.NumberFormat(intlLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

const DONUT_COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6", "#06B6D4", "#EF4444"];
const STATUS_COLORS: Record<string, string> = {
  delivered: "#10B981",
  on_the_way: "#3B82F6",
  confirmed: "#8B5CF6",
  picked_up: "#06B6D4",
  pending: "#F59E0B",
  cancelled: "#EF4444",
};

const statusPill = (status: string) => {
  switch (status) {
    case "delivered":
    case "paid":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "on_the_way":
    case "confirmed":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
    case "cancelled":
    case "unpaid":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
    default:
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
};

function AnimatedValue({ value }: { value: string | number }) {
  const reduceMotion = useReducedMotion();
  const raw = String(value);
  const numeric = typeof value === "number" ? value : Number(raw.replace(/[^0-9.]/g, ""));
  const canAnimate = Number.isFinite(numeric);
  const isMoney = /৳|BDT|\$|USD/i.test(raw);
  const sym = baseCurrencySymbol();
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = spanRef.current;
    if (!node) return;
    if (!canAnimate || reduceMotion || !adminMotionEnabled()) {
      node.textContent = String(localizeDigits(value));
      return;
    }
    const locale = intlLocale();
    const start = performance.now();
    const formatFrame = (n: number) =>
      isMoney ? `${sym}${n.toLocaleString(locale, { maximumFractionDigits: 0 })}` : Math.round(n).toLocaleString(locale);
    node.textContent = formatFrame(0);
    return subscribeAdminFrame((_dt, now) => {
      const t = Math.min(1, (now - start) / 520);
      if (t >= 1) {
        node.textContent = String(localizeDigits(value));
        return false;
      }
      const eased = 1 - Math.pow(1 - t, 3);
      node.textContent = formatFrame(numeric * eased);
      return true;
    });
  }, [canAnimate, isMoney, numeric, reduceMotion, sym, value]);

  if (!canAnimate) return <>{localizeDigits(value)}</>;
  return <span ref={spanRef}>{localizeDigits(value)}</span>;
}

export default function AdminDashboardPage() {
  const { user } = useApp();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLDivElement>(null);

  const [range, setRange] = useState<"6m" | "12m">("12m");
  const [demoOverride, setDemoOverride] = useState<"auto" | "demo" | "live">("auto");
  const [distTab, setDistTab] = useState<"status" | "payment" | "channel">("status");
  const [perfTab, setPerfTab] = useState<"sellers" | "categories">("sellers");
  const [radarTab, setRadarTab] = useState<"brands" | "categories">("brands");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [chartsAnimate, setChartsAnimate] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("admin_dashboard_data_mode");
      if (saved === "live" || saved === "demo") setDemoOverride(saved);
    } catch {
      // ignore
    }
  }, []);

  const switchMode = (next: "live" | "demo") => {
    setDemoOverride(next);
    try {
      window.localStorage.setItem("admin_dashboard_data_mode", next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (reduceMotion) {
      setChartsAnimate(false);
      return;
    }
    const timer = window.setTimeout(() => setChartsAnimate(false), 1400);
    return () => window.clearTimeout(timer);
  }, [reduceMotion]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await apiClient.get<ApiResponse<AdminOverview>>("/admin/dashboard")).data.data,
  });

  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        el.classList.toggle("admin-hero-paused", !(entries[0]?.isIntersecting ?? true));
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.classList.remove("admin-hero-paused");
    };
  }, [isLoading]);

  const liveHasChartData = useMemo(() => {
    const revSum = (data?.revenue_chart || []).reduce((s, r) => s + Number(r.revenue || 0), 0);
    const ordSum = (data?.order_statuses || []).reduce((s, r) => s + Number(r.total || 0), 0);
    return revSum > 0 || ordSum > 0;
  }, [data]);

  const useDemo = demoOverride === "demo" || (demoOverride === "auto" && !liveHasChartData);
  const chartAnim = !reduceMotion && chartsAnimate;

  const revenueSeries = useMemo(() => {
    const base = useDemo ? DEMO_REVENUE_12M : data?.revenue_chart || [];
    return range === "6m" ? base.slice(-6) : base;
  }, [useDemo, range, data?.revenue_chart]);

  const orderStatuses = useMemo(
    () => (useDemo ? DEMO_ORDER_STATUSES : data?.order_statuses || []),
    [useDemo, data?.order_statuses]
  );

  const paymentBreakdown = useMemo(
    () => (useDemo ? DEMO_PAYMENT_BREAKDOWN : data?.payment_breakdown || []),
    [useDemo, data?.payment_breakdown]
  );

  const channelBreakdown = useMemo(
    () => (useDemo ? DEMO_CHANNEL_BREAKDOWN : data?.channel_breakdown || []),
    [useDemo, data?.channel_breakdown]
  );

  const topSellers = useMemo(
    () => (useDemo ? DEMO_TOP_SELLERS : data?.top_sellers || []),
    [useDemo, data?.top_sellers]
  );

  const topCategories = useMemo(
    () => (useDemo ? DEMO_TOP_CATEGORIES : data?.top_categories || []),
    [useDemo, data?.top_categories]
  );

  const topBrands = useMemo(
    () => (useDemo ? DEMO_TOP_BRANDS : data?.top_brands || []),
    [useDemo, data?.top_brands]
  );

  const topProducts = useMemo(
    () => (useDemo ? DEMO_TOP_PRODUCTS : data?.top_products || []),
    [useDemo, data?.top_products]
  );

  const topCustomers = useMemo(
    () => (useDemo ? DEMO_TOP_CUSTOMERS : data?.top_customers || []),
    [useDemo, data?.top_customers]
  );

  const inventoryWatchlist = useMemo(
    () => (useDemo ? DEMO_INVENTORY_WATCHLIST : data?.inventory_watchlist || []),
    [useDemo, data?.inventory_watchlist]
  );

  const allOrders = useMemo(
    () => (useDemo ? DEMO_RECENT_ORDERS : data?.recent_orders || []),
    [useDemo, data?.recent_orders]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return allOrders.filter((o) => {
      if (orderStatusFilter !== "all" && o.delivery_status !== orderStatusFilter) return false;
      if (!q) return true;
      return o.code.toLowerCase().includes(q) || o.customer_name.toLowerCase().includes(q);
    });
  }, [allOrders, orderSearch, orderStatusFilter]);

  const activeDonutData = useMemo(() => {
    if (distTab === "status") {
      return orderStatuses.map((r) => ({
        key: r.status,
        label: formatStatusLabel(r.status),
        value: r.total,
        color: STATUS_COLORS[r.status] || "#6366F1",
        href: `/admin/orders?delivery_status=${encodeURIComponent(r.status)}`,
      }));
    }
    if (distTab === "payment") {
      return paymentBreakdown.map((r, i) => ({
        key: r.name,
        label: formatStatusLabel(r.name),
        value: r.total,
        color: DONUT_COLORS[i % DONUT_COLORS.length],
        href: "/admin/orders",
      }));
    }
    return channelBreakdown.map((r, i) => ({
      key: r.name,
      label: tr(r.name),
      value: r.total,
      color: DONUT_COLORS[i % DONUT_COLORS.length],
      href: "/admin/orders",
    }));
  }, [distTab, orderStatuses, paymentBreakdown, channelBreakdown]);

  const radarData = useMemo(() => {
    if (radarTab === "brands") {
      return topBrands.map((b) => ({ subject: b.name, metric: Math.max(b.units, b.products * 4) }));
    }
    return topCategories.map((c) => ({ subject: c.name, metric: Math.max(c.units, c.products * 3) }));
  }, [radarTab, topBrands, topCategories]);

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-[22px] bg-[var(--admin-card)]" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-[18px] bg-[var(--admin-card)]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded-[22px] bg-[var(--admin-card)] lg:col-span-8" />
          <div className="h-80 animate-pulse rounded-[22px] bg-[var(--admin-card)] lg:col-span-4" />
        </div>
      </div>
    );
  }

  const k = data.kpis;
  const sym = baseCurrencySymbol();
  const totalChartRevenue = revenueSeries.reduce((s, r) => s + Number(r.revenue || 0), 0);
  const totalChartOrders = revenueSeries.reduce((s, r) => s + Number(r.orders || 0), 0);
  const donutTotal = activeDonutData.reduce((s, d) => s + d.value, 0);
  const topDonutPct = donutTotal > 0 ? Math.round(((activeDonutData[0]?.value ?? 0) / donutTotal) * 100) : 0;

  const displayRevenue = useDemo ? `${sym}${totalChartRevenue.toLocaleString(intlLocale())}` : k.total_revenue_formatted;
  const displayTodayRev = useDemo ? `${sym}42,850` : (k.today_revenue_formatted || `${sym}0`);
  const displayAvgOrder = useDemo ? `${sym}6,120` : (k.avg_order_value_formatted || `${sym}0`);
  const displayOrders = useDemo ? totalChartOrders : k.total_orders;
  const displayDelivered = useDemo ? 158 : (k.delivered_orders ?? 0);
  const displayPending = useDemo ? 19 : k.pending_orders;
  const displayCustomers = useDemo ? 1482 : k.total_customers;
  const displayB2B = useDemo ? 38 : (k.approved_b2b ?? 0);
  const displayProducts = useDemo ? 348 : k.total_products;
  const displayActiveSkus = useDemo ? 319 : (k.active_products ?? k.total_products);

  const exportOrdersCsv = () => {
    const header = ["Order Code", "Customer", "Date", "Total", "Payment", "Delivery"];
    const rows = filteredOrders.map((o) => [
      o.code,
      `"${o.customer_name.replace(/"/g, '""')}"`,
      o.date,
      `"${o.grand_total_formatted}"`,
      o.payment_status,
      o.delivery_status,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dashboard-orders-${useDemo ? "demo" : "live"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify.success(tr("Dashboard orders exported to CSV"));
  };

  const tooltipStyle = {
    borderRadius: 14,
    border: "1px solid var(--admin-line)",
    fontSize: 12,
    background: "var(--admin-card)",
    color: "inherit",
    boxShadow: "0 14px 32px rgba(15, 17, 23, 0.16)",
  };

  const microPulseItems = [
    {
      label: tr("Active Sellers"),
      value: `${useDemo ? 18 : (k.verified_sellers ?? 0)} / ${useDemo ? 24 : k.total_sellers}`,
      hint: tr("Verified / Total"),
      href: "/admin/sellers",
    },
    {
      label: tr("Pending Sellers"),
      value: useDemo ? 6 : k.pending_sellers,
      hint: tr("Awaiting review"),
      href: "/admin/sellers?tab=applied",
    },
    {
      label: tr("Open RFQs"),
      value: useDemo ? 14 : k.pending_rfqs,
      hint: tr("Wholesale quotes"),
      href: "/admin/ecomercenext/b2b?tab=rfqs",
    },
    {
      label: tr("Refund Queue"),
      value: useDemo ? 4 : (k.pending_refunds ?? 0),
      hint: tr("Needs resolution"),
      href: "/admin/orders",
    },
    {
      label: tr("Categories / Brands"),
      value: `${useDemo ? 48 : k.total_categories} / ${useDemo ? 32 : k.total_brands}`,
      hint: tr("Catalog taxonomy"),
      href: "/admin/categories",
    },
    {
      label: tr("Stock Alerts"),
      value: useDemo ? 11 : (k.out_of_stock_count ?? 0) + (k.low_stock_count ?? 0),
      hint: tr("Low / Out of stock"),
      href: "/admin/reports?tab=stock",
    },
  ];

  const actionQueueItems = [
    { label: tr("Pending Orders"), count: useDemo ? 19 : k.pending_orders, href: "/admin/orders?delivery_status=pending", icon: ShoppingBag },
    { label: tr("B2B Buyer Approvals"), count: useDemo ? 5 : k.pending_b2b, href: "/admin/ecomercenext/b2b", icon: ShieldCheck },
    { label: tr("Pending RFQ Quotes"), count: useDemo ? 14 : k.pending_rfqs, href: "/admin/ecomercenext/b2b?tab=rfqs", icon: FileSpreadsheet },
    { label: tr("Pending Product Reviews"), count: useDemo ? 8 : (k.pending_reviews ?? 0), href: "/admin/reviews", icon: Star },
    { label: tr("Seller Verifications"), count: useDemo ? 6 : k.pending_sellers, href: "/admin/sellers?tab=applied", icon: Store },
    { label: tr("Withdrawal Requests"), count: useDemo ? 3 : k.pending_withdrawals, href: "/admin/sellers?tab=payout-requests", icon: Wallet },
  ];

  const maxProdRev = Math.max(1, ...topProducts.map((p) => p.revenue || p.units || 1));
  const maxSellerRev = Math.max(1, ...topSellers.map((s) => s.revenue || 1));
  const maxCustSpent = Math.max(1, ...topCustomers.map((c) => c.spent || 1));

  return (
    <div className="space-y-5">
      {/* ======================== ROW 0: TELEMETRY STATUS & TIME-WINDOW ACTION BAR ======================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] p-1 text-[11px] font-bold shadow-xs">
            <button
              type="button"
              onClick={() => switchMode("live")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 transition ${
                !useDemo
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {tr("Live Data")}
            </button>
            <button
              type="button"
              onClick={() => switchMode("demo")}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${
                useDemo
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {tr("Demo Preview")}
            </button>
          </div>
          <span className="hidden text-xs font-medium text-[var(--admin-muted)] md:inline">
            {useDemo
              ? tr("Showing rich demo telemetry across {count} orders", { count: totalChartOrders })
              : tr("Connected to live MySQL store telemetry • {count} orders", { count: k.total_orders })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5 text-[11px] font-bold">
            {(["6m", "12m"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setRange(opt)}
                className={`cursor-pointer rounded-full px-3 py-1 transition ${
                  range === opt
                    ? "bg-[var(--admin-dark)] text-white"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {opt.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportOrdersCsv}
            className="admin-btn inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{tr("Export CSV")}</span>
          </button>
          <Link
            href="/admin/products/create"
            className="admin-btn admin-accent-btn inline-flex h-8 items-center gap-1 rounded-full px-3.5 text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr("Add Product")}</span>
          </Link>
        </div>
      </div>

      {/* ======================== ROW 1: 4 EXECUTIVE PRIMARY KPI CARDS (Hero Dark Card #1) ======================== */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Dark Executive GMV Hero Card */}
        <Link
          href="/admin/reports?tab=earnings"
          className="admin-card-dark group relative overflow-hidden rounded-[22px] border border-white/10 bg-[#14161D] p-5 text-white shadow-lg transition hover:-translate-y-0.5"
        >
          <div
            className="pointer-events-none absolute -end-10 -top-10 h-32 w-32 rounded-full opacity-25 blur-2xl"
            style={{ backgroundColor: "var(--admin-accent)" }}
          />
          <div className="relative flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/65">
              {tr("Gross Revenue (GMV)")}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-[var(--admin-accent)]">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="relative mt-2.5 text-2xl font-black tracking-tight tabular-nums sm:text-3xl">
            <AnimatedValue value={displayRevenue} />
          </div>
          <div className="relative mt-2 flex flex-wrap items-center gap-2 text-[11px] text-white/70">
            <span>{tr("Avg")} {localizeDigits(displayAvgOrder)}</span>
            <span aria-hidden="true">•</span>
            <span>{tr("Today")} {localizeDigits(displayTodayRev)}</span>
            <span className="ms-auto rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
              +18.4%
            </span>
          </div>
        </Link>

        {/* Card 2: Total Orders */}
        <Link
          href="/admin/orders"
          className="admin-card group flex flex-col justify-between rounded-[22px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
              {tr("Total Orders")}
            </span>
            <span className="admin-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-black tracking-tight text-[var(--admin-ink)] tabular-nums sm:text-3xl">
            <AnimatedValue value={displayOrders} />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
            <span>
              {localizeDigits(displayDelivered)} {tr("delivered")} • {localizeDigits(displayPending)} {tr("pending")}
            </span>
            <span className="rounded-full bg-[var(--admin-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-accent-strong)]">
              +12.8%
            </span>
          </div>
        </Link>

        {/* Card 3: Customers & B2B */}
        <Link
          href="/admin/customers"
          className="admin-card group flex flex-col justify-between rounded-[22px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
              {tr("Customers & B2B")}
            </span>
            <span className="admin-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-black tracking-tight text-[var(--admin-ink)] tabular-nums sm:text-3xl">
            <AnimatedValue value={displayCustomers} />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
            <span>
              {localizeDigits(displayB2B)} {tr("approved B2B")} • +{localizeDigits(useDemo ? 64 : (k.new_customers_30d ?? 0))} {tr("new")}
            </span>
          </div>
        </Link>

        {/* Card 4: Catalog & Active SKUs */}
        <Link
          href="/admin/products"
          className="admin-card group flex flex-col justify-between rounded-[22px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
              {tr("Catalog & Products")}
            </span>
            <span className="admin-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-black tracking-tight text-[var(--admin-ink)] tabular-nums sm:text-3xl">
            <AnimatedValue value={displayProducts} />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
            <span>
              {localizeDigits(displayActiveSkus)} {tr("active SKUs")} • {localizeDigits(useDemo ? 32 : k.total_brands)} {tr("brands")}
            </span>
          </div>
        </Link>
      </div>

      {/* ======================== ROW 2: 6-TILE OPERATIONAL PULSE STRIP ======================== */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {microPulseItems.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="admin-card group flex flex-col justify-between rounded-[18px] border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 transition hover:border-[var(--admin-accent-border)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-bold text-[var(--admin-muted)]">{item.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-40 transition group-hover:opacity-100" />
            </div>
            <div className="mt-1.5 text-lg font-black text-[var(--admin-ink)] tabular-nums">
              {localizeDigits(item.value)}
            </div>
            <span className="text-[10px] font-medium text-[var(--admin-muted)]">{item.hint}</span>
          </Link>
        ))}
      </div>

      {/* ======================== SIGNATURE ANIMATED MOTION SCENE BANNER ======================== */}
      <motion.div
        ref={heroRef}
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="admin-card-dark relative overflow-hidden rounded-[24px] p-5 pb-20 md:px-6 md:pt-5 md:pb-20"
      >
        <div aria-hidden="true" className="admin-hero-grid pointer-events-none absolute inset-0 opacity-55" />
        <div
          aria-hidden="true"
          className="admin-hero-orb-1 pointer-events-none absolute -end-24 -top-28 h-72 w-72 rounded-full"
          style={{ background: "radial-gradient(circle, var(--admin-accent) 0%, color-mix(in srgb, var(--admin-accent) 50%, transparent) 38%, transparent 70%)" }}
        />
        <div
          aria-hidden="true"
          className="admin-hero-orb-2 pointer-events-none absolute -bottom-28 start-1/4 h-64 w-64 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(99,102,241,0.85) 0%, rgba(99,102,241,0.4) 38%, transparent 70%)" }}
        />

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/90">
              <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--admin-accent)" }} />
              <span>{tr("Marketplace Operations Pulse")}</span>
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">
              {tr("Welcome back, {Admin}", { Admin: user?.name || "Super Admin" })}
            </h2>
            <p className="mt-1 max-w-xl text-xs text-white/75 sm:text-sm">
              {tr("Real-time fulfillment velocity, multi-vendor revenue telemetry, inventory alerts, and direct order control.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/admin/orders" className="admin-btn admin-accent-btn rounded-full px-4 py-2 text-xs font-extrabold">
              {tr("Manage Orders")}
            </Link>
            <Link href="/admin/marketing?tab=flash-deals" className="admin-btn rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15">
              {tr("Flash Deals")}
            </Link>
            <Link href="/admin/reports?tab=earnings" className="admin-btn rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15">
              {tr("Full Reports")}
            </Link>
          </div>
        </div>

        <DashboardHeroMotionScene />
      </motion.div>

      {/* ======================== ROW 3: REVENUE VELOCITY (8) + TABBED DISTRIBUTION DONUT (4) ======================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="admin-card p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <AreaChartIcon className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Revenue & Order Velocity")}</h2>
              </div>
              <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
                {tr("Total: {sym}{rev} across {orders} orders", {
                  sym,
                  rev: totalChartRevenue.toLocaleString(intlLocale()),
                  orders: totalChartOrders,
                })}
              </p>
            </div>
            <Link href="/admin/reports?tab=earnings" className="admin-arrow" aria-label={tr("Full reports")}>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={`${useDemo}-${range}-${currentLocale()}`} data={revenueSeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminRevVelocityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--admin-accent)" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="var(--admin-accent)" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis dataKey="month" tickFormatter={dashboardMonth} tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="rev" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} tickFormatter={(v) => dashboardCompact(v)} />
                <YAxis yAxisId="ord" orientation="right" tickFormatter={(v) => localizeDigits(v)} tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={dashboardMonth}
                  formatter={(value, name) => {
                    const num = Number(value || 0);
                    return String(name).toLowerCase().includes("revenue")
                      ? [`${sym}${num.toLocaleString(intlLocale())}`, String(name)]
                      : [num.toLocaleString(intlLocale()), String(name)];
                  }}
                />
                <Bar yAxisId="ord" dataKey="orders" name={tr("Orders")} fill="var(--admin-dark)" fillOpacity={0.18} radius={[8, 8, 0, 0]} maxBarSize={24} isAnimationActive={chartAnim} />
                <Area yAxisId="rev" type="monotone" dataKey="revenue" name={tr("Revenue")} stroke="var(--admin-accent)" strokeWidth={3} fill="url(#adminRevVelocityGrad)" activeDot={{ r: 6, fill: "var(--admin-accent)", stroke: "var(--admin-dark)", strokeWidth: 2 }} isAnimationActive={chartAnim} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Tabbed Distribution Progress Donut */}
        <div className="admin-card flex flex-col justify-between p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <PieChartIcon className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Distribution Progress")}</h2>
              </div>
              <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{tr("Interactive breakdown by dimension")}</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1 text-[11px] font-bold">
            {(
              [
                ["status", tr("Status")],
                ["payment", tr("Payment")],
                ["channel", tr("Channel")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDistTab(key)}
                className={`cursor-pointer rounded-full py-1 transition ${
                  distTab === key ? "bg-[var(--admin-dark)] text-white shadow-xs" : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative my-2 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart key={`${distTab}-${useDemo}`}>
                <Pie data={activeDonutData} dataKey="value" nameKey="label" cx="50%" cy="50%" innerRadius={54} outerRadius={78} paddingAngle={3} isAnimationActive={chartAnim}>
                  {activeDonutData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} stroke="transparent" />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-black text-[var(--admin-ink)] tabular-nums">{localizeDigits(topDonutPct)}%</span>
              <span className="max-w-[96px] truncate text-[10px] font-semibold text-[var(--admin-muted)]">
                {activeDonutData[0]?.label || tr("Orders")}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {activeDonutData.slice(0, 6).map((row) => (
              <Link
                key={row.key}
                href={row.href}
                className="flex items-center justify-between gap-1.5 rounded-xl border border-[var(--admin-line)] px-2.5 py-1.5 text-[11px] transition hover:border-[var(--admin-accent-border)]"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                  <span className="truncate font-medium text-[var(--admin-ink)]">{row.label}</span>
                </span>
                <span className="shrink-0 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(row.value)}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* ======================== ROW 4: PERFORMANCE BAR (7) + BRAND/CATEGORY RADAR (5) ======================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="admin-card p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h2 className="text-base font-bold text-[var(--admin-ink)]">
                  {perfTab === "sellers" ? tr("Top Sellers Performance") : tr("Top Categories Performance")}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{tr("Revenue leadership across marketplace contributors")}</p>
            </div>
            <div className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPerfTab("sellers")}
                className={`cursor-pointer rounded-full px-3 py-1 transition ${
                  perfTab === "sellers" ? "bg-[var(--admin-dark)] text-white" : "text-[var(--admin-muted)]"
                }`}
              >
                {tr("Top Sellers")}
              </button>
              <button
                type="button"
                onClick={() => setPerfTab("categories")}
                className={`cursor-pointer rounded-full px-3 py-1 transition ${
                  perfTab === "categories" ? "bg-[var(--admin-dark)] text-white" : "text-[var(--admin-muted)]"
                }`}
              >
                {tr("Categories")}
              </button>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                key={`${perfTab}-${useDemo}`}
                data={
                  perfTab === "sellers"
                    ? topSellers.map((s) => ({ name: s.name, value: s.revenue }))
                    : topCategories.map((c) => ({ name: c.name, value: c.sales }))
                }
                margin={{ top: 8, right: 12, left: -6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} tickFormatter={(v) => dashboardCompact(v, true)} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v) => [`${sym}${Number(v || 0).toLocaleString(intlLocale())}`, tr("Revenue")]}
                />
                <Bar dataKey="value" radius={[10, 10, 0, 0]} maxBarSize={36} isAnimationActive={chartAnim}>
                  {(perfTab === "sellers" ? topSellers : topCategories).map((entry, idx) => (
                    <Cell key={entry.name} fill={idx === 0 ? "var(--admin-accent)" : "var(--admin-dark)"} fillOpacity={idx === 0 ? 1 : Math.max(0.32, 0.9 - idx * 0.12)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Brand & Category Radar Footprint */}
        <div className="admin-card p-5 lg:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <RadarIcon className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Brand & Category Footprint")}</h2>
              </div>
              <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{tr("Catalog depth & sales share distribution")}</p>
            </div>
            <div className="inline-flex rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setRadarTab("brands")}
                className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                  radarTab === "brands" ? "bg-[var(--admin-dark)] text-white" : "text-[var(--admin-muted)]"
                }`}
              >
                {tr("Brands")}
              </button>
              <button
                type="button"
                onClick={() => setRadarTab("categories")}
                className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                  radarTab === "categories" ? "bg-[var(--admin-dark)] text-white" : "text-[var(--admin-muted)]"
                }`}
              >
                {tr("Categories")}
              </button>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart key={`${radarTab}-${useDemo}`} data={radarData} cx="50%" cy="50%" outerRadius="72%">
                <PolarGrid stroke="var(--admin-line)" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Radar name={tr("Volume")} dataKey="metric" stroke="var(--admin-accent-strong)" strokeWidth={2} fill="var(--admin-accent)" fillOpacity={0.38} isAnimationActive={chartAnim} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ======================== ROW 5: 3-COLUMN LEADERBOARDS WITH PROGRESS BARS ======================== */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Top Selling Products */}
        <div className="admin-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <div>
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Top Selling Products")}</h2>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Highest revenue catalog items")}</p>
              </div>
            </div>
            <Link href="/admin/products" className="admin-arrow">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3.5">
            {topProducts.map((p, idx) => {
              const pct = Math.max(8, Math.round(((p.revenue || p.units || 1) / maxProdRev) * 100));
              return (
                <div key={p.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--admin-bg)] font-mono text-[10px] font-black text-[var(--admin-ink)]">
                        #{idx + 1}
                      </span>
                      <span className="truncate font-semibold text-[var(--admin-ink)]">{p.name}</span>
                    </span>
                    <span className="shrink-0 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(p.revenue_formatted)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--admin-bg)]">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: idx === 0 ? "var(--admin-accent)" : "var(--admin-dark)" }} />
                    </div>
                    <span className="shrink-0 text-[10px] font-medium text-[var(--admin-muted)] tabular-nums">
                      {localizeDigits(p.units)} {tr("sold")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Sellers & Shops */}
        <div className="admin-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <div>
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Top Sellers & Shops")}</h2>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Leading vendor storefronts by GMV")}</p>
              </div>
            </div>
            <Link href="/admin/sellers" className="admin-arrow">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3.5">
            {topSellers.slice(0, 5).map((s, idx) => {
              const pct = Math.max(8, Math.round((s.revenue / maxSellerRev) * 100));
              return (
                <div key={s.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--admin-accent-soft)] text-[10px] font-black text-[var(--admin-accent-strong)]">
                        {s.name.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="truncate font-semibold text-[var(--admin-ink)]">{s.name}</span>
                    </span>
                    <span className="shrink-0 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(s.revenue_formatted)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--admin-bg)]">
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%`, opacity: Math.max(0.35, 1 - idx * 0.14) }} />
                    </div>
                    <span className="shrink-0 text-[10px] font-medium text-[var(--admin-muted)] tabular-nums">
                      {localizeDigits(s.orders)} {tr("orders")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Customers & B2B */}
        <div className="admin-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <div>
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Top Customers & B2B")}</h2>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Highest spending buyers")}</p>
              </div>
            </div>
            <Link href="/admin/customers" className="admin-arrow">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3.5">
            {topCustomers.map((c) => {
              const pct = Math.max(10, Math.round((c.spent / maxCustSpent) * 100));
              return (
                <div key={c.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--admin-dark)] text-[10px] font-black text-[var(--admin-accent)]">
                        {c.name.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="min-w-0 truncate">
                        <span className="block truncate font-semibold text-[var(--admin-ink)]">{c.name}</span>
                      </span>
                    </span>
                    <span className="shrink-0 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(c.spent_formatted)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--admin-bg)]">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--admin-accent)" }} />
                    </div>
                    <span className="shrink-0 text-[10px] font-medium text-[var(--admin-muted)] tabular-nums">
                      {localizeDigits(c.orders)} {tr("orders")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ======================== ROW 6: ACTION REQUIRED QUEUE (7) + INVENTORY WATCHLIST (5) ======================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="admin-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Action Required Queue")}</h2>
              <p className="text-xs text-[var(--admin-muted)]">{tr("Items waiting for admin approval or fulfillment triage")}</p>
            </div>
            <Layers className="h-4 w-4 text-[var(--admin-muted)]" />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {actionQueueItems.map((q) => {
              const Icon = q.icon;
              return (
                <Link
                  key={q.label}
                  href={q.href}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 px-4 py-3 transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-xs">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate text-xs font-bold text-[var(--admin-ink)]">{q.label}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums ${
                      q.count > 0 ? "bg-amber-500/15 text-amber-600" : "bg-emerald-500/15 text-emerald-600"
                    }`}
                  >
                    {localizeDigits(q.count)}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Inventory Watchlist */}
        <div className="admin-card p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Inventory Watchlist")}</h2>
              </div>
              <p className="text-xs text-[var(--admin-muted)]">{tr("Low-stock and out-of-stock SKUs")}</p>
            </div>
            <Link href="/admin/reports?tab=stock" className="admin-arrow">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-2">
            {inventoryWatchlist.length === 0 ? (
              <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-6 text-center text-xs text-[var(--admin-muted)]">
                {tr("All products are well stocked.")}
              </div>
            ) : (
              inventoryWatchlist.map((item) => (
                <Link
                  key={item.id}
                  href={useDemo ? "/admin/products" : `/admin/products/${item.id}/edit`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3.5 py-2.5 transition hover:border-[var(--admin-accent-border)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--admin-ink)]">{item.name}</p>
                    <p className="text-[10px] text-[var(--admin-muted)]">
                      {item.category} • {localizeDigits(item.price_formatted)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black tabular-nums ${
                      item.stock <= 0 ? "bg-rose-500/15 text-rose-600" : "bg-amber-500/15 text-amber-600"
                    }`}
                  >
                    {item.stock <= 0 ? tr("Out") : `${localizeDigits(item.stock)} ${tr("left")}`}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ======================== ROW 7: FILTERABLE & SEARCHABLE RECENT ORDERS TABLE ======================== */}
      <div className="admin-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--admin-line)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--admin-accent-strong)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Recent Orders")}</h2>
              <p className="text-xs text-[var(--admin-muted)]">
                {tr("Filter by order code, customer, or delivery status")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={tr("Search order or customer...")}
                className="h-8 w-48 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px] font-bold">
              {["all", "pending", "confirmed", "on_the_way", "delivered", "cancelled"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                    orderStatusFilter === st
                      ? "bg-[var(--admin-dark)] text-white"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {st === "all" ? tr("All") : formatStatusLabel(st)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={exportOrdersCsv}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tr("CSV")}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-line)] text-[10px] uppercase tracking-wider text-[var(--admin-muted)]">
                <th className="px-5 py-3 text-start font-bold">{tr("Order Code")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Customer")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Date")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Total")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Payment")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Delivery")}</th>
                <th className="px-5 py-3 text-end font-bold">{tr("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[var(--admin-muted)]">
                    {tr("No orders match your filter.")}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="cursor-pointer transition hover:bg-[var(--admin-bg)]/60"
                    onClick={() => router.push(useDemo ? "/admin/orders" : `/admin/orders/${order.id}`)}
                  >
                    <td className="px-5 py-3.5 font-mono font-bold text-[var(--admin-ink)]">{order.code}</td>
                    <td className="px-5 py-3.5 font-medium text-[var(--admin-ink)]">{order.customer_name}</td>
                    <td className="px-5 py-3.5 text-[var(--admin-muted)] tabular-nums">
                      {localizeDigits(useDemo || currentLocale() === "en" ? order.date : formatLocaleDate(order.date))}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(order.grand_total_formatted)}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize ${statusPill(order.payment_status)}`}>
                        {formatStatusLabel(order.payment_status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize ${statusPill(order.delivery_status)}`}>
                        {formatStatusLabel(order.delivery_status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-end" onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={useDemo ? "/admin/orders" : `/admin/orders/${order.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                      >
                        <Eye className="h-3 w-3" /> {tr("View")}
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
