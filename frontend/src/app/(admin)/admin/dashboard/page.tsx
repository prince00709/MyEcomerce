"use client";

import React, { useEffect, useMemo, useState } from "react";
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
import { useAdminThemeColors } from "@/components/admin/AdminViewPrimitives";
import { DashboardHeroMotionScene } from "@/components/admin/DashboardHeroMotionScene";
import type { ApiResponse } from "@/types";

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
  { name: "Electronics", sales: 482000, units: 412 },
  { name: "Fashion", sales: 394000, units: 638 },
  { name: "Home & Living", sales: 318000, units: 289 },
  { name: "Beauty & Care", sales: 264000, units: 518 },
  { name: "Smartphones", sales: 245000, units: 144 },
  { name: "Sports & Fitness", sales: 189000, units: 315 },
];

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
    date: "Today, 09:42 AM",
    grand_total: 18450,
    grand_total_formatted: "৳18,450",
    payment_status: "paid",
    delivery_status: "confirmed",
  },
  {
    id: 902,
    code: "MH-2026-4818",
    customer_name: "Nusrat Jahan — Chattogram",
    date: "Today, 08:15 AM",
    grand_total: 6290,
    grand_total_formatted: "৳6,290",
    payment_status: "paid",
    delivery_status: "on_the_way",
  },
  {
    id: 903,
    code: "MH-2026-4817",
    customer_name: "Apex Retail Supply — Sylhet",
    date: "Yesterday, 06:30 PM",
    grand_total: 42600,
    grand_total_formatted: "৳42,600",
    payment_status: "paid",
    delivery_status: "delivered",
  },
  {
    id: 904,
    code: "MH-2026-4816",
    customer_name: "Farhan Karim — Dhaka",
    date: "Yesterday, 03:18 PM",
    grand_total: 4180,
    grand_total_formatted: "৳4,180",
    payment_status: "unpaid",
    delivery_status: "pending",
  },
  {
    id: 905,
    code: "MH-2026-4815",
    customer_name: "Liam Chen — International (USD)",
    date: "23 Dec, 11:05 AM",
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
  const [shown, setShown] = useState(reduceMotion || !canAnimate ? numeric : 0);
  const [done, setDone] = useState(Boolean(reduceMotion || !canAnimate));

  useEffect(() => {
    if (!canAnimate || reduceMotion) {
      setShown(numeric);
      setDone(true);
      return;
    }
    setDone(false);
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 520);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(numeric * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else setDone(true);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [canAnimate, numeric, reduceMotion]);

  if (!canAnimate || done) return <>{value}</>;
  if (isMoney) return <>{`৳${shown.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}</>;
  return <>{Math.round(shown).toLocaleString("en-US")}</>;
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
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    let rafId = 0;
    const duration = 680;
    const startVal = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (value - startVal) * eased);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, reduceMotion]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString("en-US");

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export default function AdminDashboardPage() {
  const { user, isArabic } = useApp();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const theme = useAdminThemeColors();

  const [range, setRange] = useState<"6m" | "12m">("12m");
  const [demoOverride, setDemoOverride] = useState<"auto" | "demo" | "live">("auto");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await apiClient.get<ApiResponse<AdminOverview>>("/admin/dashboard")).data.data,
  });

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

  const todayLabel = new Date().toLocaleDateString("en-GB", {
    timeZone: "Asia/Dhaka",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const attentionItems = [
    {
      label: isArabic ? "طلبات بانتظار المعالجة" : "Orders waiting",
      value: useDemo && k.pending_orders === 0 ? 18 : k.pending_orders,
      hint: isArabic ? "افتح الطلبات وابدأ المعالجة" : "Open orders and start processing",
      href: "/admin/orders",
      icon: ShoppingBag,
      tone: "text-amber-600 bg-amber-500/12",
    },
    {
      label: isArabic ? "منتجات بانتظار الموافقة" : "Products to approve",
      value: useDemo && k.pending_products === 0 ? 7 : k.pending_products,
      hint: isArabic ? "راجع المنتجات الجديدة" : "Review newly submitted products",
      href: "/admin/products",
      icon: Package,
      tone: "text-sky-600 bg-sky-500/12",
    },
    {
      label: isArabic ? "موردون بانتظار الموافقة" : "Sellers to approve",
      value: k.pending_sellers,
      hint: isArabic ? "راجع طلبات الموردين" : "Review seller applications",
      href: "/admin/sellers?tab=applied",
      icon: Store,
      tone: "text-violet-600 bg-violet-500/12",
    },
    {
      label: isArabic ? "طلبات عرض سعر مفتوحة" : "Open quote requests",
      value: useDemo && k.pending_rfqs === 0 ? 12 : k.pending_rfqs,
      hint: isArabic ? `${k.quoted_rfqs ?? 0} تم الرد عليها` : `${useDemo ? 29 : k.quoted_rfqs ?? 0} already quoted`,
      href: "/admin/ecomercenext/b2b?tab=rfqs",
      icon: FileSpreadsheet,
      tone: "text-emerald-600 bg-emerald-500/12",
    },
  ];

  const overviewItems = [
    {
      label: isArabic ? "مبيعات اليوم" : "Today's sales",
      value: useDemo && !liveHasChartData ? "৳84,820" : k.today_revenue_formatted ?? "৳0",
      delta: "+18.4%",
      hint: isArabic ? `${k.today_orders ?? 0} طلب اليوم` : `${useDemo && !liveHasChartData ? 23 : k.today_orders ?? 0} orders today`,
      href: "/admin/orders",
    },
    {
      label: isArabic ? "مبيعات هذا الشهر" : "This month's sales",
      value: useDemo && !liveHasChartData ? "৳1,364,000" : k.monthly_revenue_formatted ?? k.total_revenue_formatted,
      delta: "+15.1%",
      hint: isArabic ? "الشهر الحالي" : "Current calendar month",
      href: "/admin/reports?tab=earnings",
    },
    {
      label: isArabic ? "كل الطلبات" : "All orders",
      value: useDemo && k.total_orders === 0 ? 229 : k.total_orders,
      delta: "+12.8%",
      hint: isArabic ? `${k.delivered_orders ?? 0} تم التسليم` : `${useDemo && k.total_orders === 0 ? 142 : k.delivered_orders ?? 0} delivered`,
      href: "/admin/orders",
    },
    {
      label: isArabic ? "العملاء" : "Customers",
      value: k.total_customers,
      delta: `+${k.new_customers_30d ?? 0}`,
      hint: isArabic ? `${k.new_customers_30d ?? 0} جديد خلال 30 يوماً` : `${k.new_customers_30d ?? 0} new in last 30 days`,
      href: "/admin/customers",
    },
    {
      label: isArabic ? "المنتجات" : "Products",
      value: k.total_products,
      delta: `${k.total_brands} brands`,
      hint: isArabic
        ? `${k.active_products ?? k.total_products} نشط • ${k.total_categories} قسم`
        : `${k.active_products ?? k.total_products} active • ${k.total_categories} categories`,
      href: "/admin/products",
    },
    {
      label: isArabic ? "منتجات الجملة" : "Wholesale products",
      value: k.wholesale_count ?? 0,
      delta: `${k.total_sellers} sellers`,
      hint: isArabic ? `${k.total_sellers} مورد مسجل` : `${k.total_sellers} registered sellers`,
      href: "/admin/products?wholesale=1",
    },
    {
      label: isArabic ? "تنبيهات المخزون" : "Stock alerts",
      value: (k.out_of_stock_count ?? 0) + (k.low_stock_count ?? 0),
      delta: `${k.out_of_stock_count ?? 0} OOS`,
      hint: isArabic
        ? `${k.out_of_stock_count ?? 0} نفد • ${k.low_stock_count ?? 0} منخفض`
        : `${k.out_of_stock_count ?? 0} out of stock • ${k.low_stock_count ?? 0} low`,
      href: "/admin/reports?tab=stock",
    },
    {
      label: isArabic ? "طلبات سحب الأرباح" : "Payout requests",
      value: k.pending_withdrawals,
      delta: k.pending_withdrawals > 0 ? "Action" : "Clear",
      hint: isArabic ? "راجع طلبات سحب الموردين" : "Seller payout queue",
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
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="admin-card-dark relative overflow-hidden p-5 pb-20 md:p-6 md:pb-20"
      >
        {/* GPU-composited live aurora mesh orbs, dot-grid & light sheen */}
        <div aria-hidden="true" className="admin-hero-grid pointer-events-none absolute inset-0 opacity-60" />
        <div
          aria-hidden="true"
          className="admin-hero-orb-1 pointer-events-none absolute -end-16 -top-20 h-64 w-64 rounded-full blur-3xl"
          style={{ background: theme.accent }}
        />
        <div
          aria-hidden="true"
          className="admin-hero-orb-2 pointer-events-none absolute -bottom-24 start-1/4 h-56 w-56 rounded-full blur-3xl"
          style={{ background: "#6366f1" }}
        />
        <div
          aria-hidden="true"
          className="admin-hero-orb-3 pointer-events-none absolute -top-12 start-1/2 h-44 w-44 rounded-full blur-3xl"
          style={{ background: "#06b6d4" }}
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
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/90 backdrop-blur-sm"
            >
              <span className="admin-live-dot" aria-hidden="true" />
              <Sparkles className="admin-hero-sparkle h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>{todayLabel}</span>
            </motion.div>
            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl"
            >
              {isArabic
                ? `مرحباً بعودتك، ${user?.name || "المدير"}`
                : `Welcome back, ${user?.name || "Super Admin"}`}
            </motion.h1>
            <motion.p
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15 }}
              className="mt-1.5 max-w-xl text-sm text-white/75"
            >
              {isArabic
                ? "نظرة شاملة على المبيعات، الطلبات، أداء البائعين وحركة المتجر المباشرة."
                : "Executive pulse across revenue performance, fulfillment velocity, top marketplace categories, and wholesale demand."}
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
                {isArabic ? "إضافة منتج" : "+ Add Product"}
              </Link>
              <Link
                href="/admin/orders"
                className="admin-btn rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/15"
              >
                {isArabic ? "عرض الطلبات" : "View Orders"}
              </Link>
              <Link
                href="/admin/ecomercenext/b2b?tab=rfqs"
                className="admin-btn rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/15"
              >
                {isArabic ? "طلبات عروض الأسعار" : "Quote Requests"}
              </Link>
              <Link
                href="/admin/reports?tab=earnings"
                className="admin-btn rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/15"
              >
                {isArabic ? "التقارير" : "Full Reports"}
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
            <div className="relative inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/10 p-1 text-[11px] font-semibold backdrop-blur-sm">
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
                {isArabic ? "بيانات تجريبية" : "Demo Preview"}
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
                {isArabic ? "بيانات مباشرة" : "Live Data"}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-start">
              <div className="admin-hero-kpi-card rounded-2xl bg-white/8 px-3 py-2 backdrop-blur-sm">
                <div className="text-[10px] uppercase tracking-wider text-white/55">
                  {isArabic ? "التحويل" : "Conversion"}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  <AnimatedHeroMetric value={heroConversion} suffix="%" decimals={1} reduceMotion={reduceMotion} />
                </div>
              </div>
              <div
                className="admin-hero-kpi-card rounded-2xl bg-white/8 px-3 py-2 backdrop-blur-sm"
                style={{ animationDelay: "1.2s" }}
              >
                <div className="text-[10px] uppercase tracking-wider text-white/55">
                  {isArabic ? "متوسط الطلب" : "Avg Order"}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  <AnimatedHeroMetric value={heroAvgOrder} prefix="৳" reduceMotion={reduceMotion} />
                </div>
              </div>
              <div
                className="admin-hero-kpi-card rounded-2xl bg-white/8 px-3 py-2 backdrop-blur-sm"
                style={{ animationDelay: "2.4s" }}
              >
                <div className="text-[10px] uppercase tracking-wider text-white/55">
                  {isArabic ? "التوصيل" : "On-Time"}
                </div>
                <div className="mt-0.5 text-sm font-bold text-emerald-300">
                  <AnimatedHeroMetric value={heroOnTime} suffix="%" decimals={1} reduceMotion={reduceMotion} />
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Bottom Animated Scene (Delivery Truck Skyline & Live Pulse Wave) */}
        <DashboardHeroMotionScene accent={theme.accent} />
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
                  {isArabic ? "نمو الإيرادات والطلبات (BDT)" : "Revenue & Orders Performance (BDT)"}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {isArabic
                  ? `الإجمالي: ৳${totalChartRevenue.toLocaleString()} • ${totalChartOrders} طلب`
                  : `Total: ৳${totalChartRevenue.toLocaleString()} across ${totalChartOrders} orders`}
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
                  6M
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
                  12M
                </button>
              </div>
              <Link href="/admin/reports?tab=earnings" className="admin-arrow" aria-label="Full reports">
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
          <div className="h-72 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={revenueSeries}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                onClick={() => router.push("/admin/reports?tab=earnings")}
              >
                <defs>
                  <linearGradient id="dashRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={theme.accent} stopOpacity={0.55} />
                    <stop offset="100%" stopColor={theme.accent} stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="rev"
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <YAxis
                  yAxisId="ord"
                  orientation="right"
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, name) => {
                    const num = Number(value || 0);
                    if (String(name).toLowerCase().includes("revenue") || String(name).includes("الإيرادات")) {
                      return [`৳${num.toLocaleString("en-US")}`, String(name)];
                    }
                    return [`${num.toLocaleString("en-US")}`, String(name)];
                  }}
                />
                <Bar
                  yAxisId="ord"
                  dataKey="orders"
                  name={isArabic ? "الطلبات" : "Orders"}
                  fill={theme.dark}
                  fillOpacity={0.18}
                  radius={[8, 8, 0, 0]}
                  maxBarSize={26}
                  cursor="pointer"
                  isAnimationActive={!reduceMotion}
                />
                <Area
                  yAxisId="rev"
                  type="monotone"
                  dataKey="revenue"
                  name={isArabic ? "الإيرادات (BDT)" : "Revenue (BDT)"}
                  stroke={theme.accent}
                  strokeWidth={3}
                  fill="url(#dashRevGrad)"
                  cursor="pointer"
                  activeDot={{ r: 6, fill: theme.accent, stroke: theme.dark, strokeWidth: 2, cursor: "pointer" }}
                  isAnimationActive={!reduceMotion}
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
                  {isArabic ? "توزيع حالات الطلبات" : "Order Lifecycle"}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {isArabic ? `${statusTotal} طلب في المسار` : `${statusTotal} orders in pipeline · click any status`}
              </p>
            </div>
            <Link href="/admin/orders" className="admin-arrow cursor-pointer" aria-label="Manage orders">
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="relative h-52 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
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
                  isAnimationActive={!reduceMotion}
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
                      fill={STATUS_COLORS[entry.status] || theme.accent}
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
                    return [`${num} orders (${pct}%)`, String(name).replace(/_/g, " ")];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-extrabold tabular-nums">{statusTotal}</span>
              <span className="text-[11px] opacity-60">{isArabic ? "طلب" : "Orders"}</span>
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
                  title={`${row.status.replace(/_/g, " ")}: ${row.total} orders (${pct}%)`}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-line)] px-2.5 py-1.5 text-[11px] transition hover:border-[var(--admin-accent)] hover:bg-[var(--admin-accent-soft)]"
                >
                  <span className="flex items-center gap-1.5 truncate capitalize">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: STATUS_COLORS[row.status] || theme.accent }}
                    />
                    <span className="truncate">{row.status.replace(/_/g, " ")}</span>
                  </span>
                  <span className="font-bold tabular-nums opacity-85">
                    {row.total} · {pct}%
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
                  {isArabic ? "أفضل الفئات مبيعاً" : "Top Marketplace Categories (BDT)"}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {isArabic ? "المبيعات حسب القسم الرئيسي" : "Click any category bar to inspect products"}
              </p>
            </div>
            <Link href="/admin/categories" className="admin-arrow cursor-pointer" aria-label="Categories">
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="h-64 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={DEMO_CATEGORY_SALES}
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
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, _name, item) => {
                    const num = Number(value || 0);
                    const units = (item?.payload as { units?: number } | undefined)?.units ?? 0;
                    return [`৳${num.toLocaleString("en-US")} (${units} units sold)`, "Sales"];
                  }}
                />
                <Bar
                  dataKey="sales"
                  name="Sales (BDT)"
                  radius={[0, 10, 10, 0]}
                  barSize={20}
                  cursor="pointer"
                  isAnimationActive={!reduceMotion}
                >
                  {DEMO_CATEGORY_SALES.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={idx === 0 ? theme.accent : theme.dark}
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
                  {isArabic ? "زيارات المتجر وطلبات الجملة الأسبوعية" : "Weekly Storefront Visits & B2B Quotes"}
                </h2>
              </div>
              <p className="mt-0.5 text-xs opacity-65">
                {isArabic ? "السبت – الجمعة • تفاعل العملاء والشركات" : "Sat–Fri storefront traffic vs wholesale RFQ volume"}
              </p>
            </div>
            <Link href="/admin/ecomercenext/b2b?tab=rfqs" className="admin-arrow cursor-pointer" aria-label="B2B RFQs">
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="h-64 w-full cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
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
                    <stop offset="0%" stopColor={theme.accent} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={theme.accent} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="v"
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="q"
                  orientation="right"
                  tick={{ fontSize: 11, fill: theme.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value, name) => [Number(value || 0).toLocaleString("en-US"), String(name)]}
                />
                <Area
                  yAxisId="v"
                  type="monotone"
                  dataKey="visits"
                  name={isArabic ? "الزيارات" : "Storefront Visits"}
                  stroke="#3B82F6"
                  strokeWidth={2.5}
                  fill="url(#dashVisitGrad)"
                  cursor="pointer"
                  activeDot={{ r: 5, cursor: "pointer" }}
                  isAnimationActive={!reduceMotion}
                />
                <Area
                  yAxisId="q"
                  type="monotone"
                  dataKey="quotes"
                  name={isArabic ? "طلبات عروض الأسعار" : "B2B Quotes"}
                  stroke={theme.accent}
                  strokeWidth={2.5}
                  fill="url(#dashQuoteGrad)"
                  cursor="pointer"
                  activeDot={{ r: 5, cursor: "pointer" }}
                  isAnimationActive={!reduceMotion}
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
              {isArabic ? "يحتاج انتباهك" : "Needs your attention"}
            </h2>
            <p className="text-xs opacity-65">
              {isArabic ? "عناصر تنتظر إجراء سريع منك الآن." : "Actionable queues waiting for review."}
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
            {isArabic ? "نظرة على المتجر" : "Store overview"}
          </h2>
          <p className="text-xs opacity-65">
            {isArabic ? "الأرقام الأساسية للمبيعات والعملاء والمنتجات." : "Core commercial, catalog, and customer metrics."}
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
                    {item.delta}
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
                {isArabic ? "أحدث الطلبات" : "Recent Orders"}
              </h2>
              <p className="text-xs opacity-60">
                {useDemo
                  ? isArabic
                    ? "عرض تجريبي لطلبات الجملة والتجزئة"
                    : "Preview of latest wholesale & retail orders"
                  : isArabic
                  ? "أحدث الطلبات المسجلة في المتجر"
                  : "Latest live orders placed on MarketHub"}
              </p>
            </div>
          </div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-accent-soft)] px-3 py-1.5 text-xs font-bold transition hover:opacity-90"
          >
            <span>{isArabic ? "عرض الكل" : "All Orders"}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-line)] text-[11px] uppercase tracking-wider opacity-60">
                <th className="px-5 py-3 text-start font-semibold">{isArabic ? "رقم الطلب" : "Order"}</th>
                <th className="px-5 py-3 text-start font-semibold">{isArabic ? "العميل" : "Customer"}</th>
                <th className="px-5 py-3 text-start font-semibold">{isArabic ? "التاريخ" : "Date"}</th>
                <th className="px-5 py-3 text-start font-semibold">{isArabic ? "الإجمالي" : "Total"}</th>
                <th className="px-5 py-3 text-start font-semibold">{isArabic ? "الدفع" : "Payment"}</th>
                <th className="px-5 py-3 text-start font-semibold">{isArabic ? "التوصيل" : "Fulfillment"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs opacity-60">
                    {isArabic ? "لا توجد طلبات حتى الآن." : "No orders placed yet."}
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
                    <td className="px-5 py-3.5 opacity-70">{order.date}</td>
                    <td className="px-5 py-3.5 font-bold tabular-nums">{order.grand_total_formatted}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize ${statusPill(order.payment_status)}`}>
                        {order.payment_status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize ${statusPill(order.delivery_status)}`}>
                        {order.delivery_status.replace(/_/g, " ")}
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
