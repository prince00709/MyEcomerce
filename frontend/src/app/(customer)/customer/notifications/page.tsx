"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Flame,
  Package,
  Search,
  Sliders,
  Sparkles,
  Ticket,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AnimatedFlipTimer } from "@/components/ui/AnimatedFlipTimer";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerNotif {
  id: string;
  type: string;
  data: Record<string, string>;
  read_at?: string | null;
  created_at: string;
}

const DEMO_NOTIFICATIONS: CustomerNotif[] = [
  {
    id: "demo-1",
    type: "order",
    data: {
      title: "Order Dispatched — Express Courier Assigned",
      message: "Your flagship audio order #ORD-2026-8841 left our fulfillment hub and is scheduled for tomorrow morning delivery.",
      href: "/customer/orders",
      tag: "Delivery",
    },
    read_at: null,
    created_at: "2 mins ago",
  },
  {
    id: "demo-2",
    type: "promo",
    data: {
      title: "WELCOME20 — 20% OFF First Order Voucher Active",
      message: "Apply code WELCOME20 at checkout to unlock 20% off your cart up to ৳1,500.",
      href: "/customer/coupons",
      tag: "Coupon",
    },
    read_at: null,
    created_at: "1 hour ago",
  },
  {
    id: "demo-3",
    type: "reward",
    data: {
      title: "+250 Club Points Credited to Your Account",
      message: "You now have 430 available Club Points worth ৳43 OFF your next checkout — no wallet setup needed.",
      href: "/customer/club-points",
      tag: "Loyalty",
    },
    read_at: null,
    created_at: "3 hours ago",
  },
  {
    id: "demo-4",
    type: "flash",
    data: {
      title: "Tech & Audio Flash Drop — 20% Off Live Now",
      message: "Limited-time markdowns on Sony, Bose, Apple Watch, and flagship electronics are live.",
      href: "/flash-deals",
      tag: "Flash Drop",
    },
    read_at: "2026-12-27",
    created_at: "Yesterday",
  },
];

export default function CustomerNotificationsPage() {
  const qc = useQueryClient();
  const reduced = useReducedMotion();
  const [filter, setFilter] = useState<"all" | "unread" | "order" | "promo">("all");
  const [search, setSearch] = useState("");
  const [localReadIds, setLocalReadIds] = useState<string[]>([]);
  const [prefs, setPrefs] = useState({
    orders: true,
    flashDrops: true,
    coupons: true,
    clubPoints: true,
  });

  const { data: liveNotifications = [], isLoading } = useQuery({
    queryKey: ["customer-notifications"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerNotif[]>>("/customer/notifications");
      return r.data.data || [];
    },
  });

  const isDemo = liveNotifications.length === 0;
  const rawList = isDemo ? DEMO_NOTIFICATIONS : liveNotifications;
  const notifications = useMemo(
    () => rawList.map((n) => (localReadIds.includes(n.id) ? { ...n, read_at: "read" } : n)),
    [rawList, localReadIds]
  );

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read_at).length, [notifications]);
  const orderCount = useMemo(
    () => notifications.filter((n) => n.type.toLowerCase().includes("order") || Boolean(n.data?.order_code)).length,
    [notifications]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((n) => {
      const isOrder = n.type.toLowerCase().includes("order") || Boolean(n.data?.order_code);
      if (filter === "unread" && n.read_at) return false;
      if (filter === "order" && !isOrder) return false;
      if (filter === "promo" && isOrder) return false;
      if (q) {
        const hay = `${n.type} ${n.data?.title || ""} ${n.data?.order_code || ""} ${n.data?.message || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, filter, search]);

  const handleMarkAllRead = async () => {
    const ok = await confirmAction({
      title: tr("Mark all {n} notifications as read?", { n: unreadCount }),
      confirmButtonText: tr("Mark All Read"),
      icon: "question",
    });
    if (!ok) return;
    if (isDemo) {
      setLocalReadIds(notifications.map((n) => n.id));
      await notifySuccess(tr("All notifications marked as read"));
      return;
    }
    try {
      await apiClient.post("/customer/notifications/read-all");
      await notifySuccess(tr("All notifications marked as read"));
      qc.invalidateQueries({ queryKey: ["customer-notifications"] });
      qc.invalidateQueries({ queryKey: ["customer-notifications-badge"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const togglePref = async (key: keyof typeof prefs, label: string) => {
    setPrefs((p) => ({ ...p, [key]: !p[key] }));
    await notifySuccess(tr("{label} preference updated", { label }));
  };

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      {/* Executive Dark Notification Banner */}
      <motion.section
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
        className="admin-card-dark relative overflow-hidden rounded-[28px] border border-white/10 bg-[#14161D] p-6 text-white shadow-xl"
      >
        <div
          className="pointer-events-none absolute -end-16 -top-16 h-56 w-56 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: "var(--admin-accent)" }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-amber-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
              </span>
              <BellRing className="h-3 w-3" /> {unreadCount} {tr("Unread Alerts")}
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{tr("Notifications Center")}</h1>
            <p className="max-w-xl text-xs text-white/70 sm:text-sm">
              {tr("Real-time shipment tracking, VIP flash drops, promo voucher drops, and loyalty point credits.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <AnimatedFlipTimer mode="clock" variant="admin-pill" label={tr("Live")} />
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black shadow-md transition hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <CheckCheck className="h-4 w-4" /> {tr("Mark All Read")}
              </button>
            )}
          </div>
        </div>
      </motion.section>

      {/* 4 Animated KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: tr("Total Alerts"), value: notifications.length, accent: "text-[var(--admin-ink)]" },
          { label: tr("Unread Now"), value: unreadCount, accent: "text-[var(--admin-accent-strong)]" },
          { label: tr("Order Tracking"), value: orderCount, accent: "text-sky-600" },
          { label: tr("Deals & Rewards"), value: notifications.length - orderCount, accent: "text-[var(--admin-success)]" },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: idx * 0.04 }}
            className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4"
          >
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">{kpi.label}</p>
            <p className={`mt-1 text-2xl font-black tabular-nums ${kpi.accent}`}>{kpi.value}</p>
          </motion.div>
        ))}
      </div>

      {/* 2-Column Editorial Studio */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Interactive Notification Feed */}
        <div className="space-y-4 lg:col-span-8">
          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="relative min-w-[200px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr("Search alerts...")}
                className="border-[var(--admin-line)] bg-[var(--admin-raised)] ps-9 text-[var(--admin-ink)]"
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
              {([
                { id: "all", label: tr("All") },
                { id: "unread", label: tr("Unread") },
                { id: "order", label: tr("Orders") },
                { id: "promo", label: tr("Deals & Rewards") },
              ] as const).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setFilter(st.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    filter === st.id
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)] shadow-xs"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
              <EmptyState icon={<Bell className="h-10 w-10" />} title={tr("All caught up — no matching alerts")} />
            </div>
          ) : (
            <div className="space-y-3">
              <AnimatePresence mode="popLayout">
                {filtered.map((n, idx) => {
                  const isOrder = n.type.toLowerCase().includes("order") || Boolean(n.data?.order_code);
                  const isReward = n.type.toLowerCase().includes("reward");
                  const isFlash = n.type.toLowerCase().includes("flash");
                  const Icon = isOrder ? Package : isReward ? Award : isFlash ? Flame : n.type === "promo" ? Ticket : Sparkles;
                  const title =
                    n.data?.title ||
                    (n.data?.order_code
                      ? tr("Order #{order_code} ({updated})", {
                          order_code: n.data.order_code,
                          updated: n.data.status || "updated",
                        })
                      : n.type);
                  const href = n.data?.href || (n.data?.order_code ? "/customer/orders" : "/customer/dashboard");

                  return (
                    <motion.div
                      key={n.id}
                      layout
                      initial={reduced ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.22, delay: idx * 0.04 }}
                      whileHover={reduced ? undefined : { y: -2 }}
                      className={`admin-card relative flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4.5 transition ${
                        !n.read_at
                          ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]"
                          : "border-[var(--admin-line)] bg-[var(--admin-card)]"
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <div className="relative mt-0.5 shrink-0">
                          <span className="admin-accent-badge flex h-11 w-11 items-center justify-center rounded-2xl shadow-xs">
                            <Icon className="h-5 w-5" />
                          </span>
                          {!n.read_at && (
                            <span className="absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[var(--admin-card)] bg-rose-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-black text-[var(--admin-ink)]">{title}</p>
                            {n.data?.tag && <Badge tone="info">{tr(n.data.tag)}</Badge>}
                            {!n.read_at && <Badge tone="warning">{tr("New")}</Badge>}
                          </div>
                          {n.data?.message && (
                            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">{n.data.message}</p>
                          )}
                          <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                            {n.created_at}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {!n.read_at && (
                          <button
                            type="button"
                            onClick={() => setLocalReadIds((ids) => [...ids, n.id])}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] transition hover:text-[var(--admin-success)] cursor-pointer"
                            title={tr("Mark as read")}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <Link
                          href={href}
                          className="admin-accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-black"
                        >
                          {tr("Open")} <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Right: Live Alert Preferences Studio */}
        <div className="space-y-4 lg:col-span-4">
          <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[var(--admin-line)] pb-3">
              <span className="admin-accent-badge flex h-9 w-9 items-center justify-center rounded-xl">
                <Sliders className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Alert Preferences")}</h3>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Choose what triggers instant alerts")}</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {([
                { key: "orders", label: tr("Order & Shipment Tracking"), desc: tr("Dispatch, transit & delivery updates") },
                { key: "flashDrops", label: tr("Flash Deal Drops"), desc: tr("Early access to countdown markdowns") },
                { key: "coupons", label: tr("Exclusive Promo Codes"), desc: tr("New User & VIP voucher drops") },
                { key: "clubPoints", label: tr("Club Points & Rewards"), desc: tr("Credits & checkout redemption alerts") },
              ] as const).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-3 cursor-pointer transition hover:border-[var(--admin-accent-border)]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[var(--admin-ink)]">{item.label}</p>
                    <p className="text-[10px] text-[var(--admin-muted)]">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs[item.key]}
                    onChange={() => togglePref(item.key, item.label)}
                    className="h-4 w-4 shrink-0 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
