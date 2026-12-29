"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  LifeBuoy,
  MapPin,
  Package,
  Printer,
  RefreshCw,
  RotateCcw,
  Truck,
  XCircle,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { downloadOrderInvoice } from "@/lib/invoice-download";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import { useCartStore } from "@/stores/useCartStore";
import { OrderDetailsSkeleton } from "@/components/skeletons";
import { Badge, ErrorState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

const STEPS = [
  { key: "pending", label: "Order Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "picked_up", label: "Picked Up" },
  { key: "on_the_way", label: "On The Way" },
  { key: "delivered", label: "Delivered" },
] as const;

export default function CustomerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const reduced = useReducedMotion();
  const fetchCart = useCartStore((s) => s.fetchCart);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["customer-order", params.id],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<{
          id: number;
          code: string;
          date: string;
          delivery_status: string;
          payment_status: string;
          payment_type: string;
          grand_total_formatted: string;
          shipping_address: Record<string, string>;
          invoice_url: string;
          items: Array<{
            id: number;
            product_name: string;
            variation?: string;
            quantity: number;
            price_formatted: string;
            delivery_status: string;
          }>;
        }>
      >(`/customer/orders/${params.id}`);
      return r.data.data;
    },
  });

  if (isLoading) return <OrderDetailsSkeleton />;
  if (isError || !order) return <ErrorState message={tr("Order not found.")} />;

  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.key === order.delivery_status));
  const progressPct = Math.round(((activeIdx + 1) / STEPS.length) * 100);

  const handleReorder = async () => {
    const ok = await confirmAction({
      title: tr("Reorder items from #{code}?", { code: order.code }),
      confirmButtonText: tr("Add to Cart"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/customer/orders/${order.id}/reorder`);
      await fetchCart();
      await notifySuccess(tr("Items added to cart"));
      router.push("/cart");
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleCancel = async () => {
    const ok = await confirmAction({
      title: tr("Cancel order #{code}?", { code: order.code }),
      confirmButtonText: tr("Yes, Cancel"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/customer/orders/${order.id}/cancel`);
      await notifySuccess(tr("Order cancelled"));
      qc.invalidateQueries({ queryKey: ["customer-order", params.id] });
      qc.invalidateQueries({ queryKey: ["customer-orders"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handlePrintReceipt = () => {
    const addr = [
      order.shipping_address?.name,
      order.shipping_address?.address,
      order.shipping_address?.city,
      order.shipping_address?.state,
      order.shipping_address?.country,
    ]
      .filter(Boolean)
      .join(", ");
    printTableReport({
      title: `${tr("Order Receipt")} #${order.code}`,
      subtitle: addr || tr("Customer Order Summary"),
      meta: [
        { label: tr("Date"), value: order.date },
        { label: tr("Payment"), value: `${formatStatusLabel(order.payment_type)} (${formatStatusLabel(order.payment_status)})` },
        { label: tr("Delivery"), value: formatStatusLabel(order.delivery_status) },
      ],
      kpis: [
        { label: tr("Order Code"), value: `#${order.code}` },
        { label: tr("Items"), value: order.items.length },
        { label: tr("Payment"), value: formatStatusLabel(order.payment_status) },
        { label: tr("Grand Total"), value: order.grand_total_formatted },
      ],
      headers: [tr("Product"), tr("Variant"), tr("Qty"), tr("Status"), tr("Amount")],
      rows: order.items.map((it) => [
        it.product_name,
        it.variation || "—",
        it.quantity,
        formatStatusLabel(it.delivery_status),
        it.price_formatted,
      ]),
    });
  };

  const handleDownloadItemsCsv = () => {
    downloadCsv(
      `order-${order.code}.csv`,
      [tr("Order Code"), tr("Product"), tr("Variant"), tr("Quantity"), tr("Status"), tr("Amount")],
      order.items.map((it) => [
        `#${order.code}`,
        it.product_name,
        it.variation || "",
        it.quantity,
        formatStatusLabel(it.delivery_status),
        it.price_formatted,
      ])
    );
    void notifySuccess(tr("Order receipt CSV downloaded"));
  };

  return (
    <div className="space-y-5">
      {/* Executive Dark Order Hero */}
      <motion.section
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="admin-card-dark relative overflow-hidden rounded-[26px] border border-white/10 bg-[#14161D] p-6 text-white shadow-xl"
      >
        <div
          className="pointer-events-none absolute -end-16 -top-16 h-52 w-52 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: "var(--admin-accent)" }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              href="/customer/orders"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-white/85 hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to My Orders")}
            </Link>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <h1 className="font-mono text-2xl font-black tracking-tight sm:text-3xl">#{order.code}</h1>
              <Badge tone={order.delivery_status === "delivered" ? "success" : order.delivery_status === "cancelled" ? "danger" : "info"}>
                {formatStatusLabel(order.delivery_status)}
              </Badge>
              <Badge tone={order.payment_status === "paid" ? "success" : "warning"}>
                {formatStatusLabel(order.payment_status)}
              </Badge>
            </div>
            <p className="text-xs text-white/70">
              {tr("Placed on")} {order.date} · {formatStatusLabel(order.payment_type)} · {order.items.length} {tr("item(s)")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintReceipt}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> {tr("Print Receipt")}
            </button>
            <button
              type="button"
              onClick={handleDownloadItemsCsv}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> {tr("CSV")}
            </button>
            <button
              type="button"
              onClick={handleReorder}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> {tr("Reorder")}
            </button>
            {order.delivery_status === "pending" && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/20 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/35 cursor-pointer"
              >
                <XCircle className="h-3.5 w-3.5" /> {tr("Cancel")}
              </button>
            )}
            <button
              type="button"
              disabled={downloadingInvoice}
              onClick={() =>
                void downloadOrderInvoice(order.id, {
                  onStart: () => setDownloadingInvoice(true),
                  onFinish: () => setDownloadingInvoice(false),
                  onError: (msg) => void notifyError(msg),
                })
              }
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black shadow-md disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> {tr("Download PDF Invoice")}
            </button>
          </div>
        </div>
      </motion.section>

      {/* Animated 5-Step Fulfillment Timeline */}
      {order.delivery_status !== "cancelled" && (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <Truck className="h-4 w-4 text-[var(--admin-accent-strong)]" /> {tr("Live Fulfillment Progress")}
            </span>
            <span className="admin-accent-badge rounded-full px-2.5 py-0.5 text-[10px] font-black">{progressPct}%</span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--admin-bg)]">
            <motion.div
              initial={reduced ? { width: `${progressPct}%` } : { width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.7, ease: [0.23, 1, 0.32, 1] }}
              className="h-full rounded-full"
              style={{ backgroundColor: "var(--admin-accent)" }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {STEPS.map((st, idx) => {
              const done = activeIdx >= idx;
              const handlePrintReceipt = () => {
    const addr = [
      order.shipping_address?.name,
      order.shipping_address?.address,
      order.shipping_address?.city,
      order.shipping_address?.state,
      order.shipping_address?.country,
    ]
      .filter(Boolean)
      .join(", ");
    printTableReport({
      title: `${tr("Order Receipt")} #${order.code}`,
      subtitle: addr || tr("Customer Order Summary"),
      meta: [
        { label: tr("Date"), value: order.date },
        { label: tr("Payment"), value: `${formatStatusLabel(order.payment_type)} (${formatStatusLabel(order.payment_status)})` },
        { label: tr("Delivery"), value: formatStatusLabel(order.delivery_status) },
      ],
      kpis: [
        { label: tr("Order Code"), value: `#${order.code}` },
        { label: tr("Items"), value: order.items.length },
        { label: tr("Payment"), value: formatStatusLabel(order.payment_status) },
        { label: tr("Grand Total"), value: order.grand_total_formatted },
      ],
      headers: [tr("Product"), tr("Variant"), tr("Qty"), tr("Status"), tr("Amount")],
      rows: order.items.map((it) => [
        it.product_name,
        it.variation || "—",
        it.quantity,
        formatStatusLabel(it.delivery_status),
        it.price_formatted,
      ]),
    });
  };

  const handleDownloadItemsCsv = () => {
    downloadCsv(
      `order-${order.code}.csv`,
      [tr("Order Code"), tr("Product"), tr("Variant"), tr("Quantity"), tr("Status"), tr("Amount")],
      order.items.map((it) => [
        `#${order.code}`,
        it.product_name,
        it.variation || "",
        it.quantity,
        formatStatusLabel(it.delivery_status),
        it.price_formatted,
      ])
    );
    void notifySuccess(tr("Order receipt CSV downloaded"));
  };

  return (
                <div
                  key={st.key}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                    done
                      ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                      : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                  }`}
                >
                  <CheckCircle2 className={`h-4 w-4 shrink-0 ${done ? "text-[var(--admin-success)]" : "opacity-35"}`} />
                  <span className="truncate">{tr(st.label)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Details Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Itemized Order Table */}
        <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[var(--admin-line)] px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-black text-[var(--admin-ink)]">
              <Package className="h-4 w-4" /> {tr("Itemized Receipt")} ({order.items.length})
            </h2>
            <Link
              href="/customer/refunds"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-1.5 text-[11px] font-bold text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)]"
            >
              <RotateCcw className="h-3 w-3" /> {tr("Request Return / Refund")}
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                <tr>
                  <th className="px-5 py-3 text-start">{tr("Product")}</th>
                  <th className="px-5 py-3 text-start">{tr("Qty")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end">{tr("Amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[var(--admin-ink)]">{item.product_name}</p>
                      {item.variation && <p className="text-[11px] text-[var(--admin-muted)]">{item.variation}</p>}
                    </td>
                    <td className="px-5 py-3.5 font-mono font-bold text-[var(--admin-ink)]">×{item.quantity}</td>
                    <td className="px-5 py-3.5">
                      <Badge tone={item.delivery_status === "delivered" ? "success" : "info"}>
                        {formatStatusLabel(item.delivery_status)}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-end font-black text-[var(--admin-ink)]">{item.price_formatted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[var(--admin-line)] bg-[var(--admin-bg)] px-5 py-4 text-base font-black text-[var(--admin-ink)]">
            <span>{tr("Grand Total")}</span>
            <span>{order.grand_total_formatted}</span>
          </div>
        </div>

        {/* Shipping, Payment & Help Sidebar */}
        <div className="space-y-4 lg:col-span-4">
          <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-2 text-xs">
            <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <MapPin className="h-4 w-4 text-[var(--admin-accent-strong)]" /> {tr("Shipping Destination")}
            </h3>
            <p className="text-sm font-black text-[var(--admin-ink)]">{order.shipping_address?.name || "—"}</p>
            <p className="text-[var(--admin-muted)]">{order.shipping_address?.address || "—"}</p>
            <p className="text-[var(--admin-muted)]">
              {[order.shipping_address?.city, order.shipping_address?.state, order.shipping_address?.country].filter(Boolean).join(", ")}
            </p>
            {order.shipping_address?.phone && <p className="font-mono font-bold text-[var(--admin-ink)]">{order.shipping_address.phone}</p>}
          </div>

          <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-2.5 text-xs">
            <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <CreditCard className="h-4 w-4 text-[var(--admin-accent-strong)]" /> {tr("Payment Summary")}
            </h3>
            <div className="flex justify-between">
              <span className="text-[var(--admin-muted)]">{tr("Payment Method")}</span>
              <span className="font-bold text-[var(--admin-ink)]">{formatStatusLabel(order.payment_type)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--admin-muted)]">{tr("Payment Status")}</span>
              <Badge tone={order.payment_status === "paid" ? "success" : "warning"}>{formatStatusLabel(order.payment_status)}</Badge>
            </div>
            <div className="flex justify-between border-t border-[var(--admin-line)] pt-2.5 text-sm font-black text-[var(--admin-ink)]">
              <span>{tr("Total Paid")}</span>
              <span>{order.grand_total_formatted}</span>
            </div>
          </div>

          <div className="admin-card rounded-2xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-black text-[var(--admin-ink)]">
              <LifeBuoy className="h-4 w-4" /> {tr("Need help with this order?")}
            </div>
            <p className="text-[var(--admin-muted)]">
              {tr("Open a priority support ticket quoting order #{code} for fast assistance.", { code: order.code })}
            </p>
            <Link href="/customer/support-tickets" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
              {tr("Contact Support")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
