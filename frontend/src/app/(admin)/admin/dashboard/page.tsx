"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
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
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Clock,
  FileSpreadsheet,
  Package,
  PieChart as PieChartIcon,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { DashboardHeroMotionScene } from "@/components/admin/DashboardHeroMotionScene";
import { adminMotionEnabled, subscribeAdminFrame } from "@/lib/admin-motion-loop";
import type { ApiResponse } from "@/types";
import { tr, localizeDigits, formatLocaleDate } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";
import { intlLocale, currentLocale } from "@/lib/i18n";

interface AdminOverview {
  kpis: {
    total_revenue: number;
    total_revenue_formatted: string;
    today_revenue_formatted?: string;
    today_orders?: number;
    monthly_revenue_formatted?: string;
    total_orders: number;
    paid_orders?: number;
    pending_orders: number;
    delivered_orders?: number;
    total_customers: number;
    new_customers_30d?: number;
    returning_customers?: number;
    total_sellers: number;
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
  };
  revenue_chart: Array<{ month: string; revenue: number; orders: number; customers: number }>;
  order_statuses: Array<{ status: string; total: number }>;
  recent_orders: Array<{
    id: number;
    code: string;
    customer_name: string;
    date: string;
    grand_total: number;
    grand_total_formatted: string;
    payment_status: string;
    delivery_status: string;
  }>;
}

const DEMO_REVENUE_12M = [
  { month: "Jan", revenue: 42800, orders: 64, customers: 38 },
  { month: "Feb", revenue: 51200, orders: 78, customers: 46 },
  { month: "Mar", revenue: 48600, orders: 71, customers: 42 },
  { month: "Apr", revenue: 63400, orders: 96, customers: 58 },
  { month: "May", revenue: 71900, orders: 108, customers: 67 },
  { month: "Jun", revenue: 68500, orders: 102, customers: 63 },
  { month: "Jul", revenue: 84200, orders: 129, customers: 79 },
  { month: "Aug", revenue: 91600, orders: 141, customers: 88 },
  { month: "Sep", revenue: 87400, orders: 134, customers: 82 },
  { month: "Oct", revenue: 104800, orders: 162, customers: 97 },
  { month: "Nov", revenue: 118500, orders: 184, customers: 112 },
  { month: "Dec", revenue: 136400, orders: 214, customers: 129 },
];

const DEMO_ORDER_STATUSES = [
  { status: "delivered", total: 142 },
  { status: "on_the_way", total: 34 },
  { status: "confirmed", total: 26 },
  { status: "pending", total: 18 },
  { status: "cancelled", total: 9 },
];

const DEMO_CATEGORY_SALES = [
  { get name() { return tr("Electronics"); }, sales: 482000, units: 412 },
  { get name() { return tr("Fashion"); }, sales: 394000, units: 638 },
  { get name() { return tr("Home & Living"); }, sales: 318000, units: 289 },
  { get name() { return tr("Beauty & Care"); }, sales: 264000, units: 518 },
  { get name() { return tr("Smartphones"); }, sales: 245000, units: 144 },
  { get name() { return tr("Sports & Fitness"); }, sales: 189000, units: 315 },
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
function dashboardDay(value: unknown): string {
  const text = String(value ?? "");
  if (currentLocale() === "en") return text;
  const index = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(text);
  return index < 0 ? tr(text) : formatLocaleDate(new Date(2026, 11, 20 + index), { weekday: "short" });
}
function dashboardCompact(value: number, alwaysThousands = false): string {
  if (currentLocale() === "en") {
    return alwaysThousands || value >= 1000 ? `${Math.round(value / 1000)}k` : String(value);
  }
  return new Intl.NumberFormat(intlLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

const DEMO_WEEKLY_PULSE = [
  { day: "Sat", visits: 1240, quotes: 24 },
  { day: "Sun", visits: 1680, quotes: 38 },
  { day: "Mon", visits: 2140, quotes: 52 },
  { day: "Tue", visits: 1960, quotes: 47 },
  { day: "Wed", visits: 2480, quotes: 64 },
  { day: "Thu", visits: 2790, quotes: 71 },
  { day: "Fri", visits: 1520, quotes: 31 },
];

const DEMO_RECENT_ORDERS = [
  {
    id: 901,
    code: "MH-2026-4819",
    customer_name: "Tanvir Ahmed — Dhaka",
    get date() { return tr("Today, 09:42 AM"); },
    grand_total: 18450,
    grand_total_formatted: "৳18,450",
    payment_status: "paid",
    delivery_status: "confirmed",
  },
  {
    id: 902,
    code: "MH-2026-4818",
    customer_name: "Nusrat Jahan — Chattogram",
    get date() { return tr("Today, 08:15 AM"); },
    grand_total: 6290,
    grand_total_formatted: "৳6,290",
    payment_status: "paid",
    delivery_status: "on_the_way",
  },
  {
    id: 903,
    code: "MH-2026-4817",
    customer_name: "Apex Retail Supply — Sylhet",
    get date() { return tr("Yesterday, 06:30 PM"); },
    grand_total: 42600,
    grand_total_formatted: "৳42,600",
    payment_status: "paid",
    delivery_status: "delivered",
  },
  {
    id: 904,
    code: "MH-2026-4816",
    customer_name: "Farhan Karim — Dhaka",
    get date() { return tr("Yesterday, 03:18 PM"); },
    grand_total: 4180,
    grand_total_formatted: "৳4,180",
    payment_status: "unpaid",
    delivery_status: "pending",
  },
  {
    id: 905,
    code: "MH-2026-4815",
    customer_name: "Liam Chen — International (USD)",
    get date() { return tr("23 Dec, 11:05 AM"); },
    grand_total: 24720,
    grand_total_formatted: "৳24,720",
    payment_status: "paid",
    delivery_status: "delivered",
  },
];

const STATUS_COLORS: Record<string, string> = {
  delivered: "#22C55E",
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
      isMoney ? `৳${n.toLocaleString(locale, { maximumFractionDigits: 0 })}` : Math.round(n).toLocaleString(locale);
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
  }, [canAnimate, isMoney, numeric, reduceMotion, value]);

  if (!canAnimate) return <>{localizeDigits(value)}</>;
  return <span ref={spanRef}>{localizeDigits(value)}</span>;
}

function AnimatedHeroMetric({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  reduceMotion,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  reduceMotion: boolean | null;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);

  const formatVal = (v: number) =>
    `${prefix}${
      decimals > 0 ? localizeDigits(v.toFixed(decimals)) : Math.round(v).toLocaleString(intlLocale())
    }${suffix}`;

  useEffect(() => {
    const node = spanRef.current;
    if (!node) return;
    if (reduceMotion || !adminMotionEnabled()) {
      node.textContent = formatVal(value);
      return;
    }
    const duration = 680;
    const startTs = performance.now();
    node.textContent = formatVal(0);
    return subscribeAdminFrame((_dt, now) => {
      const t = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      node.textContent = formatVal(value * eased);
      return t < 1;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, prefix, suffix, decimals, reduceMotion]);

  return (
    <span ref={spanRef} className="tabular-nums">
      {formatVal(value)}
    </span>
  );
}

export default function AdminDashboardPage() {
  const { user } = useApp();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLDivElement>(null);

  const [range, setRange] = useState<"6m" | "12m">("12m");
  const [demoOverride, setDemoOverride] = useState<"auto" | "demo" | "live">("auto");
  // Charts animate on first paint only. Later data/range changes snap in.
  const [chartsAnimate, setChartsAnimate] = useState(true);
  useEffect(() => {
    if (reduceMotion) {
      setChartsAnimate(false);
      return;
    }
    const timer = window.setTimeout(() => setChartsAnimate(false), 1500);
    return () => window.clearTimeout(timer);
  }, [reduceMotion]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await apiClient.get<ApiResponse<AdminOverview>>("/admin/dashboard")).data.data,
  });

  // Pause all hero banner ambient animations when scrolled offscreen via direct classList toggle (0 React re-renders).
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        el.classList.toggle("admin-hero-paused", !visible);
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.classList.remove("admin-hero-paused");
    };
  }, [isLoading]);

  const chartAnim = !reduceMotion && chartsAnimate;
  const categorySales = useMemo(() => DEMO_CATEGORY_SALES.map((category) => ({ ...category })), []);

  const liveHasChartData = useMemo(() => {
    const revSum = (data?.revenue_chart || []).reduce((s, r) => s + Number(r.revenue || 0), 0);
    const ordSum = (data?.order_statuses || []).reduce((s, r) => s + Number(r.total || 0), 0);
    return revSum > 0 || ordSum > 0;
  }, [data]);

  const useDemo =
    demoOverride === "demo" || (demoOverride === "auto" && !liveHasChartData);

  const revenueSeries = useMemo(() => {
    if (useDemo) {
      return range === "6m" ? DEMO_REVENUE_12M.slice(-6) : DEMO_REVENUE_12M;
    }
    return data?.revenue_chart || [];
  }, [useDemo, range, data]);

  const orderStatuses = useMemo(() => {
    if (useDemo) return DEMO_ORDER_STATUSES;
    return data?.order_statuses || [];
  }, [useDemo, data]);

  const recentOrders = useMemo(() => {
    if (useDemo) return DEMO_RECENT_ORDERS;
    return data?.recent_orders || [];
  }, [useDemo, data]);

  if (isLoading || !data) {
    return (
      <div className="space-y-5">
        <div className="h-44 animate-pulse rounded-[20px] bg-[#17171C]" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <div className="h-80 animate-pulse rounded-[20px] bg-[var(--admin-card)] lg:col-span-3" />
          <div className="h-80 animate-pulse rounded-[20px] bg-[var(--admin-card)] lg:col-span-2" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[20px] bg-[var(--admin-card)]" />
          ))}
        </div>
      </div>
    );
  }

  const k = data.kpis;
  const statusTotal = orderStatuses.reduce((sum, row) => sum + row.total, 0);
  const totalChartRevenue = revenueSeries.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
  const totalChartOrders = revenueSeries.reduce((sum, row) => sum + Number(row.orders || 0), 0);

  const todayLabel = new Date().toLocaleDateString((currentLocale() === "en" ? "en-GB" : intlLocale()), {
    timeZone: "Asia/Dhaka",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const attentionItems = [
    {
      label: tr("Orders waiting"),
      value: useDemo && k.pending_orders === 0 ? 18 : k.pending_orders,
      hint: tr("Open orders and start processing"),
      href: "/admin/orders",
      icon: ShoppingBag,
      tone: "text-amber-600 bg-amber-500/12",
    },
    {
      label: tr("Products to approve"),
      value: useDemo && k.pending_products === 0 ? 7 : k.pending_products,
      hint: tr("Review newly submitted products"),
      href: "/admin/products",
      icon: Package,
      tone: "text-sky-600 bg-sky-500/12",
    },
    {
      label: tr("Sellers to approve"),
      value: k.pending_sellers,
      hint: tr("Review seller applications"),
      href: "/admin/sellers?tab=applied",
      icon: Store,
      tone: "text-violet-600 bg-violet-500/12",
    },
    {
      label: tr("Open quote requests"),
      value: useDemo && k.pending_rfqs === 0 ? 12 : k.pending_rfqs,
      hint: tr("{quoted_rfqs} already quoted", { quoted_rfqs: useDemo ? 29 : k.quoted_rfqs ?? 0 }),
      href: "/admin/ecomercenext/b2b?tab=rfqs",
      icon: FileSpreadsheet,
      tone: "text-emerald-600 bg-emerald-500/12",
    },
  ];

  const overviewItems = [
    {
      label: tr("Today's sales"),
      value: useDemo && !liveHasChartData ? "৳84,820" : k.today_revenue_formatted ?? "৳0",
      delta: "+18.4%",
      hint: tr("{today_orders} orders today", { today_orders: useDemo && !liveHasChartData ? 23 : k.today_orders ?? 0 }),
      href: "/admin/orders",
    },
    {
      label: tr("This month's sales"),
      value: useDemo && !liveHasChartData ? "৳1,364,000" : k.monthly_revenue_formatted ?? k.total_revenue_formatted,
      delta: "+15.1%",
      hint: tr("Current calendar month"),
      href: "/admin/reports?tab=earnings",
    },
    {
      label: tr("All orders"),
      value: useDemo && k.total_orders === 0 ? 229 : k.total_orders,
      delta: "+12.8%",
      hint: tr("{delivered_orders} delivered", { delivered_orders: useDemo && k.total_orders === 0 ? 142 : k.delivered_orders ?? 0 }),
      href: "/admin/orders",
    },
    {
      label: tr("Customers"),
      value: k.total_customers,
      delta: `+${k.new_customers_30d ?? 0}`,
      hint: tr("{new_customers_30d} new in last 30 days", { new_customers_30d: k.new_customers_30d ?? 0 }),
      href: "/admin/customers",
    },
    {
      label: tr("Products"),
      value: k.total_products,
      delta: tr("{count} brands", { count: k.total_brands }),
      hint: tr("{total_products} active • {total_categories} categories", { total_products: k.active_products ?? k.total_products, total_categories: k.total_categories }),
      href: "/admin/products",
    },
    {
      label: tr("Wholesale products"),
      value: k.wholesale_count ?? 0,
      delta: tr("{count} sellers", { count: k.total_sellers }),
      hint: tr("{total_sellers} registered sellers", { total_sellers: k.total_sellers }),
      href: "/admin/products?wholesale=1",
    },
    {
      label: tr("Stock alerts"),
      value: (k.out_of_stock_count ?? 0) + (k.low_stock_count ?? 0),
      delta: tr("{count} out of stock", { count: k.out_of_stock_count ?? 0 }),
      hint: tr("{out_of_stock_count} out of stock • {low_stock_count} low", { out_of_stock_count: k.out_of_stock_count ?? 0, low_stock_count: k.low_stock_count ?? 0 }),
      href: "/admin/reports?tab=stock",
    },
    {
      label: tr("Payout requests"),
      value: k.pending_withdrawals,
      delta: k.pending_withdrawals > 0 ? tr("Action") : tr("No pending requests"),
      hint: tr("Seller payout queue"),
      href: "/admin/sellers?tab=payout-requests",
    },
  ];

  const tooltipStyle = {
    borderRadius: 14,
    border: "1px solid var(--admin-line)",
    fontSize: 12,
    background: "var(--admin-card)",
    color: "inherit",
    boxShadow: "0 12px 30px rgba(15, 17, 23, 0.16)",
  };

  const liveOrders = Number(k.total_orders || totalChartOrders || 0);
  const liveRevenue = Number(k.total_revenue || totalChartRevenue || 0);
  const liveDelivered = Math.max(0, liveOrders - Number(k.pending_orders || 0));
  const heroConversion = useDemo ? 4.8 : Number((liveOrders > 0 ? Math.min(14.5, (liveDelivered / Math.max(1, liveOrders)) * 6.5) : 0).toFixed(1));
  const heroAvgOrder = useDemo ? 3640 : (liveOrders > 0 ? Math.round(liveRevenue / liveOrders) : 0);
  const heroOnTime = useDemo ? 96.4 : Number((liveOrders > 0 ? Math.min(99.8, (liveDelivered / Math.max(1, liveOrders)) * 100) : 0).toFixed(1));

  return (
    <div className="space-y-6">
      {/* LIVE ANIMATED HERO BANNER */}
      <motion.div
        ref={heroRef}
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="admin-card-dark relative overflow-hidden p-5 pb-20 md:p-6 md:pb-20"
      >
        {/* GPU-composited live aurora mesh orbs, dot-grid & light sheen */}
        <div aria-hidden="true" className="admin-hero-grid pointer-events-none absolute inset-0 opacity-60" />
        <div
          aria-hidden="true"
          className="admin-hero-orb-1 pointer-events-none absolute -end-24 -top-28 h-80 w-80 rounded-full"
          style={{ background: "radial-gradient(circle, var(--admin-accent) 0%, color-mix(in srgb, var(--admin-accent) 55%, transparent) 38%, transparent 70%)" }}
        />
        <div
          aria-hidden="true"
          className="admin-hero-orb-2 pointer-events-none absolute -bottom-32 start-1/4 h-72 w-72 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(99,102,241,0.95) 0%, rgba(99,102,241,0.5) 38%, transparent 70%)" }}
        />
        <div
          aria-hidden="true"
          className="admin-hero-orb-3 pointer-events-none absolute -top-20 start-1/2 h-60 w-60 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(6,182,212,0.9) 0%, rgba(6,182,212,0.45) 38%, transparent 70%)" }}
        />
        <div
          aria-hidden="true"
          className="admin-hero-sheen pointer-events-none absolute inset-y-0 start-0 w-1/3"
          style={{
            background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%)",
          }}
        />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/14 px-3 py-1 text-[11px] font-semibold text-white/90"
            >
              <span className="admin-live-dot" aria-hidden="true" />
              <Sparkles className="admin-hero-sparkle h-3.5 w-3.5" style={{ color: "var(--admin-accent)" }} />
              <span>{todayLabel}</span>
            </motion.div>
            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl"
            >
              {tr("Welcome back, {Admin}", { Admin: user?.name || "Super Admin" })}
            </motion.h1>
            <motion.p
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15 }}
              className="mt-1.5 max-w-xl text-sm text-white/75"
            >
              {tr("Executive pulse across revenue performance, fulfillment velocity, top marketplace categories, and wholesale demand.")}
            </motion.p>
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.2 }}
              className="mt-4 flex flex-wrap gap-2"
            >
              <Link
                href="/admin/products/create"
                className="admin-btn admin-accent-btn rounded-full px-4 py-2 text-xs font-bold transition-transform hover:-translate-y-0.5"
              >
                {tr("+ Add Product")}
              </Link>
              <Link
                href="/admin/orders"
                className="admin-btn rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/15"
              >
                {tr("View Orders")}
              </Link>
              <Link
                href="/admin/ecomercenext/b2b?tab=rfqs"
                className="admin-btn rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/15"
              >
                {tr("Quote Requests")}
              </Link>
              <Link
                href="/admin/reports?tab=earnings"
                className="admin-btn rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/15"
              >
                {tr("Full Reports")}
              </Link>
            </motion.div>
          </div>

          {/* Right: Spring Live vs Demo toggle + live count-up mini highlights */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.16 }}
            className="flex flex-col items-start gap-3 lg:items-end"
          >
            <div className="relative inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/14 p-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setDemoOverride("demo")}
                className={`relative z-10 cursor-pointer rounded-full px-3 py-1 transition-colors ${
                  useDemo ? "font-bold text-[var(--admin-accent-ink)]" : "text-white/75 hover:text-white"
                }`}
              >
                {useDemo && (
                  <motion.span
                    layoutId="hero-mode-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--admin-accent)] shadow-sm"
                  />
                )}
                {tr("Demo Preview")}
              </button>
              <button
                type="button"
                onClick={() => setDemoOverride("live")}
                className={`relative z-10 cursor-pointer rounded-full px-3 py-1 transition-colors ${
                  !useDemo ? "font-bold text-[var(--admin-accent-ink)]" : "text-white/75 hover:text-white"
                }`}
              >
                {!useDemo && (
                  <motion.span
                    layoutId="hero-mode-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--admin-accent)] shadow-sm"
                  />
                )}
                {tr("Live Data")}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-start">
              <div className="admin-hero-kpi-card rounded-2xl bg-white/12 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-white/55">
                  {tr("Conversion")}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  <AnimatedHeroMetric value={heroConversion} suffix="%" decimals={1} reduceMotion={reduceMotion} />
                </div>
              </div>
              <div
                className="admin-hero-kpi-card rounded-2xl bg-white/12 px-3 py-2"
                style={{ ["--kpi-delay" as string]: "1.2s" }}
              >
                <div className="text-[10px] uppercase tracking-wider text-white/55">
                  {tr("Avg Order")}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  <AnimatedHeroMetric value={heroAvgOrder} prefix="৳" reduceMotion={reduceMotion} />
                </div>
              </div>
              <div
                className="admin-hero-kpi-card rounded-2xl bg-white/12 px-3 py-2"
                style={{ ["--kpi-delay" as string]: "2.4s" }}
              >
                <div className="text-[10px] uppercase tracking-wider text-white/55">
                  {tr("On-Time")}
                </div>
                <div className="mt-0.5 text-sm font-bold text-emerald-300">
                  <AnimatedHeroMetric value={heroOnTime} suffix="%" decimals={1} reduceMotion={reduceMotion} />
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Bottom Animated Scene (Delivery Truck Skyline & Live Pulse Wave) */}
        <DashboardHeroMotionScene />
      </motion.div>

      {/* PRIMARY ANALYTICS ROW: Revenue & Orders Composed Chart + Order Lifecycle Donut */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div
          className="admin-card cursor-pointer p-5 lg:col-span-8"
          onClick={() => router.push("/admin/reports?tab=earnings")}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 opacity-70" />
                <h2 className="text-base font-bold">
                  {tr("Revenue & Orders Performance (BDT)")}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {tr("Total: ৳{totalChartRevenue} across {totalChartOrders} orders", { totalChartRevenue: totalChartRevenue.toLocaleString(intlLocale()), totalChartOrders: totalChartOrders })}
              </p>
            </div>
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <div className="inline-flex rounded-full border border-[var(--admin-line)] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setRange("6m")}
                  className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                    range === "6m"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] font-bold"
                      : "opacity-65 hover:opacity-100"
                  }`}
                >
                  {currentLocale() === "en" ? "6M" : tr("6 months")}
                </button>
                <button
                  type="button"
                  onClick={() => setRange("12m")}
                  className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                    range === "12m"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] font-bold"
                      : "opacity-65 hover:opacity-100"
                  }`}
                >
                  {currentLocale() === "en" ? "12M" : tr("12 months")}
                </button>
              </div>
              <Link href="/admin/reports?tab=earnings" className="admin-arrow" aria-label={tr("Full reports")}>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
          <div className="h-72 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={currentLocale()}
                data={revenueSeries}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                onClick={() => router.push("/admin/reports?tab=earnings")}
              >
                <defs>
                  <linearGradient id="dashRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--admin-accent)" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="var(--admin-accent)" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickFormatter={dashboardMonth}
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="rev"
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => dashboardCompact(v)}
                />
                <YAxis
                  yAxisId="ord"
                  tickFormatter={(v) => localizeDigits(v)}
                  orientation="right"
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={dashboardMonth}
                  formatter={(value, name) => {
                    const num = Number(value || 0);
                    if (String(name).toLowerCase().includes("revenue") || String(name) === tr("Revenue (BDT)") || String(name).includes("الإيرادات")) {
                      return [`৳${num.toLocaleString(intlLocale())}`, String(name)];
                    }
                    return [`${num.toLocaleString(intlLocale())}`, String(name)];
                  }}
                />
                <Bar
                  yAxisId="ord"
                  dataKey="orders"
                  name={tr("Orders")}
                  fill="var(--admin-dark)"
                  fillOpacity={0.18}
                  radius={[8, 8, 0, 0]}
                  maxBarSize={26}
                  cursor="pointer"
                  isAnimationActive={chartAnim}
                />
                <Area
                  yAxisId="rev"
                  type="monotone"
                  dataKey="revenue"
                  name={tr("Revenue (BDT)")}
                  stroke="var(--admin-accent)"
                  strokeWidth={3}
                  fill="url(#dashRevGrad)"
                  cursor="pointer"
                  activeDot={{ r: 6, fill: "var(--admin-accent)", stroke: "var(--admin-dark)", strokeWidth: 2, cursor: "pointer" }}
                  isAnimationActive={chartAnim}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ORDER LIFECYCLE DONUT */}
        <div
          className="admin-card cursor-pointer p-5 lg:col-span-4"
          onClick={() => router.push("/admin/orders")}
        >
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <PieChartIcon className="h-4 w-4 opacity-70" />
                <h2 className="text-base font-bold">
                  {tr("Order Lifecycle")}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {tr("{statusTotal} orders in pipeline · click any status", { statusTotal: statusTotal })}
              </p>
            </div>
            <Link href="/admin/orders" className="admin-arrow cursor-pointer" aria-label={tr("Manage orders")}>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="relative h-52 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart key={currentLocale()}>
                <Pie
                  data={orderStatuses}
                  dataKey="total"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                  cursor="pointer"
                  isAnimationActive={chartAnim}
                  onClick={(_, index) => {
                    const st = orderStatuses[index]?.status;
                    if (st) {
                      router.push(`/admin/orders?delivery_status=${encodeURIComponent(st)}`);
                    }
                  }}
                >
                  {orderStatuses.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_COLORS[entry.status] || "var(--admin-accent)"}
                      stroke="transparent"
                      cursor="pointer"
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, name) => {
                    const num = Number(value || 0);
                    const pct = statusTotal > 0 ? Math.round((num / statusTotal) * 100) : 0;
                    return [tr("{total} orders ({pct}%)", { total: num, pct }), formatStatusLabel(String(name))];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-extrabold tabular-nums">{localizeDigits(statusTotal)}</span>
              <span className="text-[11px] opacity-60">{tr("Orders")}</span>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {orderStatuses.map((row) => {
              const pct = statusTotal > 0 ? Math.round((row.total / statusTotal) * 100) : 0;
              return (
                <Link
                  key={row.status}
                  href={`/admin/orders?delivery_status=${encodeURIComponent(row.status)}`}
                  onClick={(e) => e.stopPropagation()}
                  title={tr("{g}: {total} orders ({pct}%)", { g: formatStatusLabel(row.status), total: row.total, pct: pct })}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-line)] px-2.5 py-1.5 text-[11px] transition hover:border-[var(--admin-accent)] hover:bg-[var(--admin-accent-soft)]"
                >
                  <span className="flex items-center gap-1.5 truncate capitalize">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: STATUS_COLORS[row.status] || "var(--admin-accent)" }}
                    />
                    <span className="truncate">{formatStatusLabel(row.status)}</span>
                  </span>
                  <span className="font-bold tabular-nums opacity-85">
                    {localizeDigits(row.total)} · {localizeDigits(pct)}%
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECONDARY ANALYTICS ROW: Top Categories Bar + Weekly Visits & B2B Quotes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div
          className="admin-card cursor-pointer p-5 lg:col-span-6"
          onClick={() => router.push("/admin/categories")}
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 opacity-70" />
                <h2 className="text-base font-bold">
                  {tr("Top Marketplace Categories (BDT)")}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {tr("Click any category bar to inspect products")}
              </p>
            </div>
            <Link href="/admin/categories" className="admin-arrow cursor-pointer" aria-label={tr("Categories")}>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="h-64 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart key={currentLocale()}
                data={categorySales}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
                onClick={(state) => {
                  const catName = state?.activeLabel ? String(state.activeLabel) : "";
                  router.push(catName ? `/admin/products?search=${encodeURIComponent(catName)}` : "/admin/categories");
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => dashboardCompact(v, true)}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, _name, item) => {
                    const num = Number(value || 0);
                    const units = (item?.payload as { units?: number } | undefined)?.units ?? 0;
                    return [tr("৳{amount} ({units} units sold)", { amount: num.toLocaleString(intlLocale()), units }), tr("Sales")];
                  }}
                />
                <Bar
                  dataKey="sales"
                  name={tr("Sales (BDT)")}
                  radius={[0, 10, 10, 0]}
                  barSize={20}
                  cursor="pointer"
                  isAnimationActive={chartAnim}
                >
                  {categorySales.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={idx === 0 ? "var(--admin-accent)" : "var(--admin-dark)"}
                      fillOpacity={idx === 0 ? 1 : Math.max(0.28, 0.85 - idx * 0.12)}
                      cursor="pointer"
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div
          className="admin-card cursor-pointer p-5 lg:col-span-6"
          onClick={() => router.push("/admin/reports?tab=earnings")}
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 opacity-70" />
                <h2 className="text-base font-bold">
                  {tr("Weekly Storefront Visits & B2B Quotes")}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {tr("Sat–Fri storefront traffic vs wholesale RFQ volume")}
              </p>
            </div>
            <Link href="/admin/ecomercenext/b2b?tab=rfqs" className="admin-arrow cursor-pointer" aria-label={tr("B2B RFQs")}>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="h-64 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart key={currentLocale()}
                data={DEMO_WEEKLY_PULSE}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                onClick={() => router.push("/admin/reports?tab=earnings")}
              >
                <defs>
                  <linearGradient id="dashVisitGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="dashQuoteGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--admin-accent)" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="var(--admin-accent)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis
                  dataKey="day"
                  tickFormatter={dashboardDay}
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="v"
                  tickFormatter={(v) => localizeDigits(v)}
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="q"
                  tickFormatter={(v) => localizeDigits(v)}
                  orientation="right"
                  tick={{ fontSize: 11, fill: "var(--admin-muted)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={dashboardDay}
                  formatter={(value, name) => [Number(value || 0).toLocaleString(intlLocale()), String(name)]}
                />
                <Area
                  yAxisId="v"
                  type="monotone"
                  dataKey="visits"
                  name={tr("Storefront Visits")}
                  stroke="#3B82F6"
                  strokeWidth={2.5}
                  fill="url(#dashVisitGrad)"
                  cursor="pointer"
                  activeDot={{ r: 5, cursor: "pointer" }}
                  isAnimationActive={chartAnim}
                />
                <Area
                  yAxisId="q"
                  type="monotone"
                  dataKey="quotes"
                  name={tr("B2B Quotes")}
                  stroke="var(--admin-accent)"
                  strokeWidth={2.5}
                  fill="url(#dashQuoteGrad)"
                  cursor="pointer"
                  activeDot={{ r: 5, cursor: "pointer" }}
                  isAnimationActive={chartAnim}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* NEEDS YOUR ATTENTION */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">
              {tr("Needs your attention")}
            </h2>
            <p className="text-xs opacity-65">
              {tr("Actionable queues waiting for review.")}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {attentionItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                className="admin-card flex items-start justify-between gap-3 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-xl ${item.tone}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-semibold opacity-80">{item.label}</span>
                  </div>
                  <div className="mt-2.5 text-2xl font-extrabold tabular-nums">
                    <AnimatedValue value={item.value} />
                  </div>
                  <div className="mt-1 text-[11px] opacity-60">{item.hint}</div>
                </div>
                <span className="admin-arrow">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* STORE OVERVIEW */}
      <section>
        <div className="mb-3">
          <h2 className="text-base font-bold">
            {tr("Store overview")}
          </h2>
          <p className="text-xs opacity-65">
            {tr("Core commercial, catalog, and customer metrics.")}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {overviewItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="admin-card flex items-start justify-between gap-3 p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold opacity-75">{item.label}</span>
                  <span className="rounded-full bg-[var(--admin-accent-soft)] px-2 py-0.5 text-[10px] font-bold">
                    {localizeDigits(item.delta)}
                  </span>
                </div>
                <div className="mt-2 text-2xl font-extrabold tabular-nums">
                  <AnimatedValue value={item.value} />
                </div>
                <div className="mt-1 text-[11px] opacity-60">{item.hint}</div>
              </div>
              <span className="admin-arrow">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* RECENT ORDERS */}
      <div className="admin-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 opacity-70" />
            <div>
              <h2 className="text-base font-bold">
                {tr("Recent Orders")}
              </h2>
              <p className="text-xs opacity-60">
                {useDemo
                  ? tr("Preview of latest wholesale & retail orders")
                  : tr("Latest live orders placed on MarketHub")}
              </p>
            </div>
          </div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-accent-soft)] px-3 py-1.5 text-xs font-bold transition hover:opacity-90"
          >
            <span>{tr("All Orders")}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-line)] text-[11px] uppercase tracking-wider opacity-60">
                <th className="px-5 py-3 text-start font-semibold">{tr("Order")}</th>
                <th className="px-5 py-3 text-start font-semibold">{tr("Customer")}</th>
                <th className="px-5 py-3 text-start font-semibold">{tr("Date")}</th>
                <th className="px-5 py-3 text-start font-semibold">{tr("Total")}</th>
                <th className="px-5 py-3 text-start font-semibold">{tr("Payment")}</th>
                <th className="px-5 py-3 text-start font-semibold">{tr("Fulfillment")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs opacity-60">
                    {tr("No orders placed yet.")}
                  </td>
                </tr>
              ) : (
                recentOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="cursor-pointer transition"
                    onClick={() => router.push(useDemo ? "/admin/orders" : `/admin/orders/${order.id}`)}
                  >
                    <td className="px-5 py-3.5 font-mono font-bold">{order.code}</td>
                    <td className="px-5 py-3.5 font-medium">
                      <span className="inline-flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 opacity-50" />
                        {order.customer_name}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 opacity-70">{localizeDigits(useDemo || currentLocale() === "en" ? order.date : formatLocaleDate(order.date))}</td>
                    <td className="px-5 py-3.5 font-bold tabular-nums">{localizeDigits(order.grand_total_formatted)}</td>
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
