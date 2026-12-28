"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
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
import {
  AreaChart as AreaChartIcon,
  ArrowUpRight,
  Award,
  BarChart3,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  Heart,
  LifeBuoy,
  Mail,
  MapPin,
  Package,
  PieChart as PieChartIcon,
  Plus,
  Radar as RadarIcon,
  RotateCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Ticket,
  TrendingUp,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { DashboardHeroMotionScene } from "@/components/admin/DashboardHeroMotionScene";
import { CustomerDashboardSkeleton } from "@/components/skeletons";
import { Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { formatLocaleDate, formatLocaleNumber, intlLocale, localizeDigits, tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";
import { baseCurrencySymbol } from "@/lib/currency";

interface CustomerDashboardData {
  counters?: {
    total_orders: number;
    pending_orders: number;
    completed_orders: number;
    cancelled_orders: number;
    wishlist_count: number;
    cart_count: number;
    rfq_count: number;
    reviews_count?: number;
    open_tickets_count?: number;
    followed_sellers_count?: number;
    active_coupons_count?: number;
    unread_notifications: number;
    total_spent: number;
    total_spent_formatted: string;
    avg_order_value?: number;
    avg_order_value_formatted?: string;
    total_savings?: number;
    total_savings_formatted?: string;
  };
  stats: {
    orders_count: number;
    pending_orders: number;
    wishlist_count: number;
    cart_count: number;
    rfq_count: number;
    total_spent?: number;
    total_spent_formatted: string;
  };
  monthly_spend_12m?: Array<{ month: string; spent: number; orders: number }>;
  payment_breakdown?: Array<{ name: string; total: number; amount: number }>;
  category_breakdown?: Array<{ name: string; items: number; spent: number; spent_formatted?: string }>;
  top_products?: Array<{ id: number; name: string; slug: string; units: number; spent: number; spent_formatted: string }>;
  top_shops?: Array<{ id: number; name: string; slug?: string | null; orders: number; spent: number; spent_formatted: string }>;
  active_coupons?: Array<{ id: number; code: string; type: string; discount: number; discount_type: string; end_date?: string | null }>;
  recent_orders: Array<{
    id: number;
    code: string;
    date: string;
    grand_total?: number;
    grand_total_formatted: string;
    payment_type?: string;
    delivery_status: string;
    payment_status: string;
    items_count?: number;
  }>;
  b2b: {
    is_b2b: boolean;
    company_name?: string;
    status?: string;
  };
}

/* ========================= DEMO PREVIEW DATA ========================= */
const DEMO_SPEND_12M = [
  { month: "Jan", spent: 3400, orders: 2 },
  { month: "Feb", spent: 5100, orders: 3 },
  { month: "Mar", spent: 4200, orders: 2 },
  { month: "Apr", spent: 6900, orders: 4 },
  { month: "May", spent: 5800, orders: 3 },
  { month: "Jun", spent: 8200, orders: 5 },
  { month: "Jul", spent: 6400, orders: 3 },
  { month: "Aug", spent: 9100, orders: 5 },
  { month: "Sep", spent: 7600, orders: 4 },
  { month: "Oct", spent: 11200, orders: 6 },
  { month: "Nov", spent: 13800, orders: 7 },
  { month: "Dec", spent: 16400, orders: 8 },
];

const DEMO_STATUS_BREAKDOWN = [
  { name: "Delivered", key: "delivered", value: 14, color: "#10B981" },
  { name: "On The Way", key: "on_the_way", value: 3, color: "#3B82F6" },
  { name: "Confirmed", key: "confirmed", value: 2, color: "#8B5CF6" },
  { name: "Pending", key: "pending", value: 1, color: "#F59E0B" },
];

const DEMO_PAYMENT_BREAKDOWN = [
  { name: "bKash", total: 9, amount: 22400 },
  { name: "Cash on Delivery", total: 6, amount: 14100 },
  { name: "Card / SSLCommerz", total: 4, amount: 11850 },
  { name: "Nagad", total: 1, amount: 3100 },
];

const DEMO_CATEGORIES = [
  { name: "Electronics", items: 7, spent: 18400, spent_formatted: "৳18,400" },
  { name: "Fashion", items: 6, spent: 12900, spent_formatted: "৳12,900" },
  { name: "Home & Living", items: 4, spent: 8750, spent_formatted: "৳8,750" },
  { name: "Wearables", items: 3, spent: 6200, spent_formatted: "৳6,200" },
  { name: "Beauty & Care", items: 5, spent: 4850, spent_formatted: "৳4,850" },
  { name: "Accessories", items: 4, spent: 3400, spent_formatted: "৳3,400" },
];

const DEMO_TOP_PRODUCTS = [
  { id: 1, name: "Sony WH-1000XM5 Wireless Headphones", slug: "", units: 2, spent: 14850, spent_formatted: "৳14,850" },
  { id: 2, name: "Minimalist Ceramic Coffee Pour-Over Kit", slug: "", units: 3, spent: 7400, spent_formatted: "৳7,400" },
  { id: 3, name: "Nike Air Max Pulse Everyday Sneakers", slug: "", units: 1, spent: 9800, spent_formatted: "৳9,800" },
  { id: 4, name: "Smart Ultrasonic Aroma Diffuser Pro", slug: "", units: 2, spent: 5600, spent_formatted: "৳5,600" },
];

const DEMO_TOP_SHOPS = [
  { id: 1, name: "TechNova Official", slug: null, orders: 6, spent: 22400, spent_formatted: "৳22,400" },
  { id: 2, name: "Urban Thread Studio", slug: null, orders: 5, spent: 12900, spent_formatted: "৳12,900" },
  { id: 3, name: "Nordic Home Living", slug: null, orders: 4, spent: 8750, spent_formatted: "৳8,750" },
  { id: 4, name: "Pulse Wearables", slug: null, orders: 3, spent: 6200, spent_formatted: "৳6,200" },
];

const DEMO_COUPONS = [
  { id: 1, code: "WELCOME15", type: "welcome_base", discount: 15, discount_type: "percent", end_date: "2026-12-31" },
  { id: 2, code: "VIPFLAT500", type: "cart_base", discount: 500, discount_type: "amount", end_date: "2027-01-15" },
  { id: 3, code: "FLASH20", type: "product_base", discount: 20, discount_type: "percent", end_date: "2026-12-30" },
  { id: 4, code: "FREESHIP", type: "cart_base", discount: 120, discount_type: "amount", end_date: "2027-01-31" },
];

const DEMO_RECENT_ORDERS: CustomerDashboardData["recent_orders"] = [
  { id: 0, code: "ORD-2026-8841", date: "2026-12-27", grand_total: 14850, grand_total_formatted: "৳14,850", payment_type: "bkash", delivery_status: "on_the_way", payment_status: "paid", items_count: 2 },
  { id: 0, code: "ORD-2026-8720", date: "2026-12-19", grand_total: 9400, grand_total_formatted: "৳9,400", payment_type: "sslcommerz", delivery_status: "delivered", payment_status: "paid", items_count: 3 },
  { id: 0, code: "ORD-2026-8514", date: "2026-12-08", grand_total: 21000, grand_total_formatted: "৳21,000", payment_type: "cash_on_delivery", delivery_status: "delivered", payment_status: "paid", items_count: 4 },
  { id: 0, code: "ORD-2026-8390", date: "2026-11-29", grand_total: 6250, grand_total_formatted: "৳6,250", payment_type: "nagad", delivery_status: "confirmed", payment_status: "paid", items_count: 1 },
  { id: 0, code: "ORD-2026-8210", date: "2026-11-18", grand_total: 4300, grand_total_formatted: "৳4,300", payment_type: "cash_on_delivery", delivery_status: "pending", payment_status: "unpaid", items_count: 2 },
];

const DONUT_COLORS = ["#10B981", "#3B82F6", "#8B5CF6", "#F59E0B", "#06B6D4", "#EF4444"];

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

function AnimatedCount({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(value);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 560;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(value * eased));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  return (
    <span className="tabular-nums">
      {formatLocaleNumber(display)}
      {suffix}
    </span>
  );
}

export default function CustomerDashboardPage() {
  const { user } = useApp();
  const fetchCart = useCartStore((s) => s.fetchCart);
  const addItem = useCartStore((s) => s.addItem);
  const router = useRouter();
  const reduced = useReducedMotion();
  const heroRef = useRef<HTMLDivElement>(null);

  const [range, setRange] = useState<"6m" | "12m">("12m");
  const [dataMode, setDataMode] = useState<"live" | "demo">("live");
  const [distTab, setDistTab] = useState<"status" | "payment" | "categories">("status");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [subEmail, setSubEmail] = useState(user?.email || "");
  const [submittingSub, setSubmittingSub] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("customer_dashboard_data_mode");
      if (saved === "live" || saved === "demo") setDataMode(saved);
    } catch {
      // ignore
    }
  }, []);

  const switchDataMode = (next: "live" | "demo") => {
    setDataMode(next);
    try {
      window.localStorage.setItem("customer_dashboard_data_mode", next);
    } catch {
      // ignore
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ["customer-dashboard"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerDashboardData>>("/customer/dashboard");
      return r.data.data;
    },
  });

  const { data: clubPoints = [] } = useQuery({
    queryKey: ["customer-club-points"],
    queryFn: async () => {
      try {
        const r = await apiClient.get<ApiResponse<Array<{ points: number; convert_status: number }>>>("/customer/club-points");
        return Array.isArray(r.data.data) ? r.data.data : [];
      } catch {
        return [];
      }
    },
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

  // ALL HOOKS MUST REMAIN ABOVE THE EARLY LOADING RETURN (Prevents React Error #310!)
  const isDemoMode = dataMode === "demo";

  const availablePoints = useMemo(
    () => clubPoints.filter((p) => !p.convert_status).reduce((sum, p) => sum + Number(p.points || 0), 0),
    [clubPoints]
  );

  const liveOrders = useMemo(() => data?.recent_orders || [], [data?.recent_orders]);

  const activeSpendSeries = useMemo(() => {
    const base = isDemoMode
      ? DEMO_SPEND_12M
      : (data?.monthly_spend_12m && data.monthly_spend_12m.length > 0
          ? data.monthly_spend_12m
          : DEMO_SPEND_12M.map((m) => ({ ...m, spent: 0, orders: 0 })));
    return range === "6m" ? base.slice(-6) : base;
  }, [isDemoMode, data?.monthly_spend_12m, range]);

  const liveStatusBreakdown = useMemo(() => {
    const counts = { delivered: 0, on_the_way: 0, confirmed: 0, pending: 0 };
    for (const o of liveOrders) {
      if (o.delivery_status === "delivered") counts.delivered += 1;
      else if (o.delivery_status === "on_the_way" || o.delivery_status === "picked_up") counts.on_the_way += 1;
      else if (o.delivery_status === "confirmed") counts.confirmed += 1;
      else counts.pending += 1;
    }
    return [
      { name: "Delivered", key: "delivered", value: counts.delivered, color: "#10B981" },
      { name: "On The Way", key: "on_the_way", value: counts.on_the_way, color: "#3B82F6" },
      { name: "Confirmed", key: "confirmed", value: counts.confirmed, color: "#8B5CF6" },
      { name: "Pending", key: "pending", value: counts.pending, color: "#F59E0B" },
    ];
  }, [liveOrders]);

  const activeCategories = useMemo(
    () => (isDemoMode ? DEMO_CATEGORIES : data?.category_breakdown || []),
    [isDemoMode, data?.category_breakdown]
  );

  const activePayments = useMemo(
    () => (isDemoMode ? DEMO_PAYMENT_BREAKDOWN : data?.payment_breakdown || []),
    [isDemoMode, data?.payment_breakdown]
  );

  const activeDonutData = useMemo(() => {
    if (distTab === "status") {
      const list = isDemoMode ? DEMO_STATUS_BREAKDOWN : liveStatusBreakdown;
      return list.map((d) => ({ key: d.key, label: tr(d.name), value: d.value, color: d.color }));
    }
    if (distTab === "payment") {
      return activePayments.map((p, i) => ({
        key: p.name,
        label: formatStatusLabel(p.name),
        value: p.total,
        color: DONUT_COLORS[i % DONUT_COLORS.length],
      }));
    }
    return activeCategories.map((c, i) => ({
      key: c.name,
      label: tr(c.name),
      value: c.items,
      color: DONUT_COLORS[i % DONUT_COLORS.length],
    }));
  }, [distTab, isDemoMode, liveStatusBreakdown, activePayments, activeCategories]);

  const activeTopProducts = useMemo(
    () => (isDemoMode ? DEMO_TOP_PRODUCTS : data?.top_products || []),
    [isDemoMode, data?.top_products]
  );

  const activeTopShops = useMemo(
    () => (isDemoMode ? DEMO_TOP_SHOPS : data?.top_shops || []),
    [isDemoMode, data?.top_shops]
  );

  const activeCoupons = useMemo(
    () => (isDemoMode ? DEMO_COUPONS : data?.active_coupons || []),
    [isDemoMode, data?.active_coupons]
  );

  const displayOrders = useMemo(
    () => (isDemoMode ? DEMO_RECENT_ORDERS : liveOrders),
    [isDemoMode, liveOrders]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return displayOrders.filter((o) => {
      if (orderStatusFilter !== "all" && o.delivery_status !== orderStatusFilter) return false;
      if (!q) return true;
      return o.code.toLowerCase().includes(q);
    });
  }, [displayOrders, orderSearch, orderStatusFilter]);

  if (isLoading || !data) return <CustomerDashboardSkeleton />;

  const sym = baseCurrencySymbol();
  const c = data.counters;
  const displayPoints = isDemoMode ? 430 : availablePoints;
  const displaySpent = isDemoMode ? `${sym}54,500` : (c?.total_spent_formatted || data.stats?.total_spent_formatted || `${sym}0`);
  const displayAvgOrder = isDemoMode ? `${sym}2,725` : (c?.avg_order_value_formatted || `${sym}0`);
  const displaySavings = isDemoMode ? `${sym}4,850` : (c?.total_savings_formatted || `${sym}0`);
  const displayOrdersCount = isDemoMode ? 20 : Number(data.stats?.orders_count ?? 0);
  const displayInTransit = isDemoMode ? 3 : Number(data.stats?.pending_orders ?? 0);
  const displayDelivered = isDemoMode ? 14 : Number(c?.completed_orders ?? 0);
  const displayWishlist = isDemoMode ? 6 : Number(data.stats?.wishlist_count ?? 0);
  const displayCart = isDemoMode ? 2 : Number(data.stats?.cart_count ?? 0);
  const donutTotal = activeDonutData.reduce((s, d) => s + d.value, 0);
  const topDonutPct = donutTotal > 0 ? Math.round(((activeDonutData[0]?.value ?? 0) / donutTotal) * 100) : 0;

  const handleReorder = async (orderId: number, code: string) => {
    if (orderId <= 0) {
      notify.info(tr("Switch to Live Data to reorder a real past order."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Reorder items from #{code}?", { code }),
      text: tr("Available items will be added directly to your shopping cart."),
      confirmButtonText: tr("Add to Cart"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/customer/orders/${orderId}/reorder`);
      await fetchCart();
      await notifySuccess(tr("Items added to cart"));
      router.push("/cart");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      notify.success(tr("Coupon {code} copied!", { code }));
      window.setTimeout(() => setCopiedCode((p) => (p === code ? null : p)), 1600);
    } catch {
      notify.info(code);
    }
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = (subEmail || user?.email || "").trim();
    if (!targetEmail) return;
    const ok = await confirmAction({
      title: tr("Subscribe to VIP Deals & Flash Drops?"),
      text: targetEmail,
      confirmButtonText: tr("Subscribe Now"),
      icon: "question",
    });
    if (!ok) return;
    setSubmittingSub(true);
    try {
      const r = await apiClient.post("/newsletter/subscribe", { email: targetEmail });
      await notifySuccess(r.data.message || tr("Subscribed successfully!"));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSubmittingSub(false);
    }
  };

  const exportCsv = () => {
    const header = ["Order Code", "Date", "Total", "Payment", "Delivery"];
    const rows = filteredOrders.map((o) => [
      o.code,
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
    a.download = `my-orders-${isDemoMode ? "demo" : "live"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify.success(tr("Order history exported to CSV"));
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
    { label: tr("In Transit"), value: displayInTransit, hint: tr("Active shipments"), href: "/customer/orders" },
    { label: tr("Delivered"), value: displayDelivered, hint: tr("Completed orders"), href: "/customer/orders" },
    { label: tr("VIP Coupons"), value: isDemoMode ? 4 : (c?.active_coupons_count ?? activeCoupons.length), hint: tr("Ready to apply"), href: "/customer/coupons" },
    { label: tr("Followed Shops"), value: isDemoMode ? 5 : (c?.followed_sellers_count ?? 0), hint: tr("Favorite stores"), href: "/customer/followed-sellers" },
    { label: tr("Open Tickets"), value: isDemoMode ? 1 : (c?.open_tickets_count ?? 0), hint: tr("Support desk"), href: "/customer/support-tickets" },
    { label: tr("My Reviews"), value: isDemoMode ? 9 : (c?.reviews_count ?? 0), hint: tr("Verified feedback"), href: "/customer/reviews" },
  ];

  const accountActionQueue = [
    { label: tr("Track Active Shipments"), count: displayInTransit, href: "/customer/orders", icon: Package },
    { label: tr("Redeem Club Points"), count: displayPoints, href: "/customer/club-points", icon: Award },
    { label: tr("Claim VIP Coupons"), count: activeCoupons.length, href: "/customer/coupons", icon: Ticket },
    { label: tr("Saved Delivery Addresses"), count: isDemoMode ? 2 : 1, href: "/customer/addresses", icon: MapPin },
    { label: tr("Support & Help Desk"), count: isDemoMode ? 1 : (c?.open_tickets_count ?? 0), href: "/customer/support-tickets", icon: LifeBuoy },
    { label: tr("Product Reviews"), count: isDemoMode ? 9 : (c?.reviews_count ?? 0), href: "/customer/reviews", icon: Star },
  ];

  const maxProdSpent = Math.max(1, ...activeTopProducts.map((p) => p.spent || 1));
  const maxShopSpent = Math.max(1, ...activeTopShops.map((s) => s.spent || 1));
  const radarData = (activeCategories.length > 0 ? activeCategories : DEMO_CATEGORIES).map((cat) => ({
    subject: tr(cat.name),
    metric: Math.max(1, cat.items),
  }));

  return (
    <div className="space-y-5">
      {/* ======================== ROW 0: LIVE / DEMO TELEMETRY BAR ======================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] p-1 text-[11px] font-bold shadow-xs">
            <button
              type="button"
              onClick={() => switchDataMode("live")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 transition ${
                !isDemoMode
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {tr("Live Data")}
            </button>
            <button
              type="button"
              onClick={() => switchDataMode("demo")}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${
                isDemoMode
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                  : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
              }`}
            >
              {tr("Demo Preview")}
            </button>
          </div>
          <span className="hidden text-xs font-medium text-[var(--admin-muted)] md:inline">
            {isDemoMode
              ? tr("Previewing sample shopping telemetry & analytics")
              : tr("Connected to your live orders, rewards, and wishlist")}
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
                  range === opt ? "bg-[var(--admin-dark)] text-white" : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {opt.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="admin-btn inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{tr("Export CSV")}</span>
          </button>
          <Link
            href="/"
            className="admin-btn admin-accent-btn inline-flex h-8 items-center gap-1 rounded-full px-3.5 text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr("Shop Storefront")}</span>
          </Link>
        </div>
      </div>

      {/* ======================== ROW 1: 4 EXECUTIVE PRIMARY KPI CARDS (Dark Hero Card #1) ======================== */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Dark Executive Spend & Savings Hero */}
        <Link
          href="/customer/orders"
          className="admin-card-dark group relative overflow-hidden rounded-[22px] border border-white/10 bg-[#14161D] p-5 text-white shadow-lg transition hover:-translate-y-0.5"
        >
          <div
            className="pointer-events-none absolute -end-10 -top-10 h-32 w-32 rounded-full opacity-25 blur-2xl"
            style={{ backgroundColor: "var(--admin-accent)" }}
          />
          <div className="relative flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/65">
              {tr("Lifetime Spend")}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-[var(--admin-accent)]">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="relative mt-2.5 text-2xl font-black tracking-tight tabular-nums sm:text-3xl">
            {localizeDigits(displaySpent)}
          </div>
          <div className="relative mt-2 flex flex-wrap items-center gap-2 text-[11px] text-white/70">
            <span>{tr("Avg")} {localizeDigits(displayAvgOrder)}</span>
            <span aria-hidden="true">•</span>
            <span>{tr("Saved")} {localizeDigits(displaySavings)}</span>
          </div>
        </Link>

        {/* Card 2: Total Orders */}
        <Link
          href="/customer/orders"
          className="admin-card group flex flex-col justify-between rounded-[22px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Total Orders")}</span>
            <span className="admin-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-black tracking-tight text-[var(--admin-ink)] sm:text-3xl">
            <AnimatedCount value={displayOrdersCount} />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
            <span>
              {localizeDigits(displayDelivered)} {tr("delivered")} • {localizeDigits(displayInTransit)} {tr("active")}
            </span>
          </div>
        </Link>

        {/* Card 3: Club Points Balance */}
        <Link
          href="/customer/club-points"
          className="admin-card group flex flex-col justify-between rounded-[22px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Club Points")}</span>
            <span className="admin-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-black tracking-tight text-[var(--admin-ink)] sm:text-3xl">
            <AnimatedCount value={displayPoints} suffix=" pts" />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
            <span>
              ≈ {sym}{localizeDigits(Math.round(displayPoints / 10))} {tr("instant discount")}
            </span>
            <span className="rounded-full bg-[var(--admin-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-accent-strong)]">
              {tr("Ready")}
            </span>
          </div>
        </Link>

        {/* Card 4: Saved Wishlist & Active Cart */}
        <Link
          href="/customer/wishlist"
          className="admin-card group flex flex-col justify-between rounded-[22px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">{tr("Saved Wishlist")}</span>
            <span className="admin-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-black tracking-tight text-[var(--admin-ink)] sm:text-3xl">
            <AnimatedCount value={displayWishlist} />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
            <span>
              {localizeDigits(displayCart)} {tr("in cart")} • {tr("Price alerts on")}
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--admin-accent-strong)] font-bold">
              <Heart className="h-3 w-3" /> {tr("Saved")}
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
      <motion.section
        ref={heroRef}
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.23, 1, 0.32, 1] }}
        className="admin-card-dark relative overflow-hidden rounded-[24px] border border-white/10 bg-[#14161D] px-6 pt-5 pb-20 text-white shadow-xl"
      >
        <div
          className="pointer-events-none absolute -end-20 -top-24 h-64 w-64 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: "var(--admin-accent)" }}
        />
        <div className="relative z-10 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-white/90">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{tr("Personal Shopping Command Center")}</span>
            </div>
            <h2 className="mt-2 text-xl font-black tracking-tight sm:text-2xl">
              {tr("Welcome back, {name}", { name: user?.name || tr("Customer") })}
            </h2>
            <p className="mt-1 max-w-xl text-xs text-white/75 sm:text-sm">
              {tr("Live pulse across your orders, express deliveries, loyalty points, exclusive coupons, and favorite stores.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/" className="admin-accent-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black">
              <ShoppingBag className="h-3.5 w-3.5" /> {tr("Shop Storefront")}
            </Link>
            <Link href="/customer/orders" className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/15">
              {tr("Track Orders")}
            </Link>
            <Link href="/customer/coupons" className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/15">
              <Ticket className="h-3.5 w-3.5" /> {tr("Coupons")}
            </Link>
          </div>
        </div>

        <DashboardHeroMotionScene />
      </motion.section>

      {/* ======================== ROW 3: SPEND VELOCITY (8) + TABBED DISTRIBUTION DONUT (4) ======================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="admin-card p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <AreaChartIcon className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Shopping Spend & Order Velocity")}</h2>
              </div>
              <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{tr("Hover any month to inspect spending and order frequency")}</p>
            </div>
            <Link href="/customer/orders" className="admin-arrow">
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={`${dataMode}-${range}`} data={activeSpendSeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="custSpendVelocityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--admin-accent)" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="var(--admin-accent)" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="spent" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <YAxis yAxisId="orders" orientation="right" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v, name) =>
                    String(name).toLowerCase().includes("spend")
                      ? [`${sym}${Number(v || 0).toLocaleString(intlLocale())}`, String(name)]
                      : [Number(v || 0), String(name)]
                  }
                />
                <Bar yAxisId="orders" dataKey="orders" name={tr("Orders")} fill="var(--admin-dark)" fillOpacity={0.18} radius={[8, 8, 0, 0]} maxBarSize={24} />
                <Area yAxisId="spent" type="monotone" dataKey="spent" name={tr("Spend")} stroke="var(--admin-accent)" strokeWidth={3} fill="url(#custSpendVelocityGrad)" activeDot={{ r: 6, fill: "var(--admin-accent)", stroke: "var(--admin-dark)", strokeWidth: 2 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Tabbed Distribution Progress Donut */}
        <div className="admin-card flex flex-col justify-between p-5 lg:col-span-4">
          <div>
            <div className="flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Order Distribution")}</h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{tr("Breakdown by delivery, payment, and category")}</p>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1 text-[11px] font-bold">
            {(
              [
                ["status", tr("Status")],
                ["payment", tr("Payment")],
                ["categories", tr("Category")],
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
              <PieChart key={`${distTab}-${dataMode}`}>
                <Pie data={activeDonutData} dataKey="value" nameKey="label" cx="50%" cy="50%" innerRadius={54} outerRadius={78} paddingAngle={3}>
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
              <div
                key={row.key}
                className="flex items-center justify-between gap-1.5 rounded-xl border border-[var(--admin-line)] px-2.5 py-1.5 text-[11px]"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                  <span className="truncate font-medium text-[var(--admin-ink)]">{row.label}</span>
                </span>
                <span className="shrink-0 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(row.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ======================== ROW 4: CATEGORY SPEND BAR (7) + INTEREST RADAR (5) ======================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="admin-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--admin-accent-strong)]" />
                <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Spending by Category")}</h2>
              </div>
              <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{tr("Where your shopping budget goes across departments")}</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart key={`cat-${dataMode}`} data={activeCategories.length > 0 ? activeCategories : DEMO_CATEGORIES} margin={{ top: 8, right: 12, left: -6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-line)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--admin-muted)" }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${sym}${Number(v || 0).toLocaleString(intlLocale())}`, tr("Spend")]} />
                <Bar dataKey="spent" radius={[10, 10, 0, 0]} maxBarSize={36}>
                  {(activeCategories.length > 0 ? activeCategories : DEMO_CATEGORIES).map((entry, idx) => (
                    <Cell key={entry.name} fill={idx === 0 ? "var(--admin-accent)" : "var(--admin-dark)"} fillOpacity={idx === 0 ? 1 : Math.max(0.32, 0.9 - idx * 0.12)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="admin-card p-5 lg:col-span-5">
          <div className="mb-3">
            <div className="flex items-center gap-2">
              <RadarIcon className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Shopping Profile Radar")}</h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--admin-muted)]">{tr("Item volume across your preferred categories")}</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart key={`radar-${dataMode}`} data={radarData} cx="50%" cy="50%" outerRadius="72%">
                <PolarGrid stroke="var(--admin-line)" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: "var(--admin-muted)" }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Radar name={tr("Items")} dataKey="metric" stroke="var(--admin-accent-strong)" strokeWidth={2} fill="var(--admin-accent)" fillOpacity={0.38} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ======================== ROW 5: 3-COLUMN CUSTOMER LEADERBOARDS ======================== */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Frequently Bought (Quick Reorder) */}
        <div className="admin-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <div>
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Frequently Bought")}</h2>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Quick reorder your top picks")}</p>
              </div>
            </div>
            <Link href="/customer/orders" className="admin-arrow">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3.5">
            {activeTopProducts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--admin-muted)]">{tr("Place your first order to unlock quick reorders.")}</p>
            ) : (
              activeTopProducts.map((p, idx) => {
                const pct = Math.max(10, Math.round((p.spent / maxProdSpent) * 100));
                return (
                  <div key={p.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[var(--admin-ink)]">{p.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isDemoMode) {
                            notify.info(tr("Switch to Live Data to add your real items directly to cart."));
                            return;
                          }
                          void addItem(p.id, 1);
                        }}
                        className="shrink-0 cursor-pointer rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                      >
                        + {tr("Add")}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--admin-bg)]">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: idx === 0 ? "var(--admin-accent)" : "var(--admin-dark)" }} />
                      </div>
                      <span className="shrink-0 text-[10px] font-bold text-[var(--admin-muted)] tabular-nums">
                        {localizeDigits(p.spent_formatted)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Favorite & Followed Shops */}
        <div className="admin-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <div>
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Top Favorite Shops")}</h2>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Stores you shop from most")}</p>
              </div>
            </div>
            <Link href="/customer/followed-sellers" className="admin-arrow">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3.5">
            {activeTopShops.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--admin-muted)]">{tr("Explore verified shops across the marketplace.")}</p>
            ) : (
              activeTopShops.map((s, idx) => {
                const pct = Math.max(10, Math.round((s.spent / maxShopSpent) * 100));
                return (
                  <div key={s.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--admin-accent-soft)] text-[10px] font-black text-[var(--admin-accent-strong)]">
                          {s.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="truncate font-semibold text-[var(--admin-ink)]">{s.name}</span>
                      </span>
                      <span className="shrink-0 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(s.spent_formatted)}</span>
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
              })
            )}
          </div>
        </div>

        {/* VIP Coupons Ready to Copy */}
        <div className="admin-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[var(--admin-accent-strong)]" />
              <div>
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Available VIP Coupons")}</h2>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("One-click copy for checkout")}</p>
              </div>
            </div>
            <Link href="/customer/coupons" className="admin-arrow">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-2.5">
            {activeCoupons.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--admin-muted)]">{tr("No active coupons right now.")}</p>
            ) : (
              activeCoupons.map((cp) => (
                <div
                  key={cp.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]/55 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-[var(--admin-ink)]">{cp.code}</span>
                      <span className="rounded-full bg-[var(--admin-accent)] px-2 py-0.5 text-[10px] font-black text-[var(--admin-accent-ink)]">
                        {cp.discount_type === "percent" ? `${cp.discount}% OFF` : `${sym}${cp.discount} OFF`}
                      </span>
                    </div>
                    {cp.end_date && (
                      <p className="mt-0.5 text-[10px] text-[var(--admin-muted)]">
                        {tr("Valid until")} {cp.end_date}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCoupon(cp.code)}
                    className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                  >
                    {copiedCode === cp.code ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCode === cp.code ? tr("Copied") : tr("Copy")}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ======================== ROW 6: ACCOUNT ACTION QUEUE (7) + VIP NEWSLETTER (5) ======================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="admin-card p-5 lg:col-span-7">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Account Quick Actions")}</h2>
            <p className="text-xs text-[var(--admin-muted)]">{tr("Jump directly into your active orders, rewards, and settings")}</p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {accountActionQueue.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 px-4 py-3 transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-card)] text-[var(--admin-ink)] shadow-xs">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate text-xs font-bold text-[var(--admin-ink)]">{item.label}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[var(--admin-card)] px-2.5 py-0.5 text-[11px] font-black text-[var(--admin-ink)] tabular-nums">
                    {localizeDigits(item.count)}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* VIP Deals Newsletter Subscription Card */}
        <div className="admin-card flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--admin-accent-soft)] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[var(--admin-accent-strong)]">
              <Mail className="h-3.5 w-3.5" /> {tr("VIP Flash Alerts")}
            </div>
            <h2 className="mt-2.5 text-base font-bold text-[var(--admin-ink)]">{tr("Never Miss a Flash Deal or Coupon Drop")}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Get instant email alerts when wishlist items drop in price or new member-only promo codes go live.")}
            </p>
          </div>
          <form onSubmit={handleSubscribe} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Input
              type="email"
              value={subEmail}
              onChange={(e) => setSubEmail(e.target.value)}
              placeholder={tr("Enter your email...")}
              required
              className="h-10 flex-1 border-[var(--admin-line)] bg-[var(--admin-bg)] text-xs text-[var(--admin-ink)]"
            />
            <button
              type="submit"
              disabled={submittingSub}
              className="admin-accent-btn h-10 shrink-0 cursor-pointer rounded-xl px-4 text-xs font-extrabold disabled:opacity-60"
            >
              {submittingSub ? tr("Subscribing...") : tr("Subscribe")}
            </button>
          </form>
        </div>
      </div>

      {/* ======================== ROW 7: FILTERABLE & SEARCHABLE RECENT ORDERS TABLE ======================== */}
      <div className="admin-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--admin-line)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--admin-accent-strong)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--admin-ink)]">{tr("Recent Orders")}</h2>
              <p className="text-xs text-[var(--admin-muted)]">{tr("Search by code, filter by delivery status, or reorder in one click")}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={tr("Search order code...")}
                className="h-8 w-44 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
              />
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] p-0.5 text-[11px] font-bold">
              {["all", "pending", "confirmed", "on_the_way", "delivered", "cancelled"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                    orderStatusFilter === st ? "bg-[var(--admin-dark)] text-white" : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {st === "all" ? tr("All") : formatStatusLabel(st)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-line)] text-[10px] uppercase tracking-wider text-[var(--admin-muted)]">
                <th className="px-5 py-3 text-start font-bold">{tr("Order Code")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Date")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Total")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Payment")}</th>
                <th className="px-5 py-3 text-start font-bold">{tr("Delivery")}</th>
                <th className="px-5 py-3 text-end font-bold">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-[var(--admin-muted)]">
                    {tr("No orders match your filter.")}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o, idx) => (
                  <tr key={`${o.code}-${idx}`} className="transition hover:bg-[var(--admin-bg)]/60">
                    <td className="px-5 py-3.5 font-mono font-bold text-[var(--admin-ink)]">#{o.code}</td>
                    <td className="px-5 py-3.5 text-[var(--admin-muted)] tabular-nums">{formatLocaleDate(o.date)}</td>
                    <td className="px-5 py-3.5 font-bold text-[var(--admin-ink)] tabular-nums">{localizeDigits(o.grand_total_formatted)}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize ${statusPill(o.payment_status)}`}>
                        {formatStatusLabel(o.payment_status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize ${statusPill(o.delivery_status)}`}>
                        {formatStatusLabel(o.delivery_status)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={o.id > 0 ? `/customer/orders/${o.id}` : "/customer/orders"}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
                        >
                          <Eye className="h-3 w-3" /> {tr("View")}
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleReorder(o.id, o.code)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-accent-strong)] hover:bg-[var(--admin-accent)] hover:text-[var(--admin-accent-ink)]"
                        >
                          <RotateCw className="h-3 w-3" /> {tr("Reorder")}
                        </button>
                      </div>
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
