"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Box,
  CheckCircle2,
  Download,
  FileText,
  Mail,
  MapPin,
  Package,
  Phone,
  Printer,
  Save,
  Truck,
  User,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { downloadOrderInvoice } from "@/lib/invoice-download";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { OrderDetailsSkeleton } from "@/components/skeletons";
import { downloadCsv, printTableReport } from "@/lib/export-print";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { formatStatusLabel } from "@/lib/utils";

interface SellerOrderDetail {
  id: number;
  code: string;
  customer_name: string;
  customer_email?: string | null;
  customer_phone?: string | null;
  date: string;
  payment_type: string;
  payment_status: string;
  delivery_status: string;
  tracking_code?: string | null;
  shipping_address?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    postal_code?: string;
    country?: string;
    notes?: string;
  } | null;
  subtotal_formatted?: string;
  tax_formatted?: string;
  shipping_cost_formatted?: string;
  coupon_discount_formatted?: string;
  grand_total_formatted: string;
  invoice_url?: string;
  items: Array<{
    id: number;
    product_id?: number;
    product_name: string;
    product_slug?: string | null;
    thumbnail?: string | null;
    variation?: string | null;
    quantity: number;
    price_formatted: string;
    delivery_status?: string;
  }>;
}

const STEPS = ["pending", "confirmed", "picked_up", "on_the_way", "delivered"];

export default function SellerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [trackingInput, setTrackingInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  const { data: order, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["seller-order", params.id],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SellerOrderDetail>>(`/seller/orders/${params.id}`)).data.data,
  });

  useEffect(() => {
    if (order) setTrackingInput(order.tracking_code || "");
  }, [order]);

  if (isLoading) return <OrderDetailsSkeleton />;
  if (isError || !order) {
    return (
      <AdminQueryError
        title={tr("Order details unavailable")}
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  const updateOrder = async (
    payload: { delivery_status?: string; payment_status?: string; tracking_code?: string },
    label: string
  ) => {
    const ok = await confirmAction({
      title: tr("Update order #{code}?", { code: order.code }),
      text: label,
      confirmButtonText: tr("Confirm Update"),
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const r = await apiClient.put(`/seller/orders/${order.id}/status`, payload);
      qc.invalidateQueries({ queryKey: ["seller-order", params.id] });
      qc.invalidateQueries({ queryKey: ["seller-orders"] });
      qc.invalidateQueries({ queryKey: ["seller-nav-kpis"] });
      await notifySuccess(r.data?.message || tr("Order updated successfully."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePrintReceipt = () => {
    printTableReport({
      title: `${tr("Order Packing Slip & Receipt")} #${order.code}`,
      subtitle: `${order.customer_name} · ${order.date}`,
      meta: [
        { label: tr("Payment"), value: `${formatStatusLabel(order.payment_type)} (${formatStatusLabel(order.payment_status)})` },
        { label: tr("Delivery"), value: formatStatusLabel(order.delivery_status) },
        { label: tr("Tracking"), value: order.tracking_code || "—" },
      ],
      kpis: [
        { label: tr("Subtotal"), value: order.subtotal_formatted || "—" },
        { label: tr("Shipping"), value: order.shipping_cost_formatted || "—" },
        { label: tr("Tax"), value: order.tax_formatted || "—" },
        { label: tr("Grand Total"), value: order.grand_total_formatted },
      ],
      headers: [tr("Product"), tr("Variant"), tr("Qty"), tr("Line Price")],
      rows: order.items.map((it) => [it.product_name, it.variation || "—", it.quantity, it.price_formatted]),
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `order-${order.code}-items.csv`,
      [tr("Order Code"), tr("Product"), tr("Variant"), tr("Quantity"), tr("Price")],
      order.items.map((it) => [`#${order.code}`, it.product_name, it.variation || "", it.quantity, it.price_formatted])
    );
    void notifySuccess(tr("Order items CSV downloaded"));
  };

  const stepIndex = STEPS.indexOf(order.delivery_status);
  const addr = order.shipping_address;

  return (
    <div className="space-y-5 pb-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/seller/orders"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-border)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to Shop Orders")}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handlePrintReceipt} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)]">
            <Printer className="h-3.5 w-3.5" /> {tr("Print Slip")}
          </button>
          <button type="button" onClick={handleExportCsv} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)]">
            <Download className="h-3.5 w-3.5" /> {tr("CSV")}
          </button>
          {order.invoice_url && (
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
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" /> {tr("PDF Invoice")}
            </button>
          )}
        </div>
      </div>

      {/* Order Hero & Fulfillment Controls */}
      <div className="admin-card rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-2xl font-black text-[var(--admin-ink)]">#{order.code}</h1>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${order.payment_status === "paid" ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
                {formatStatusLabel(order.payment_status)}
              </span>
              <span className="rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 py-0.5 text-[10px] font-black uppercase text-[var(--admin-ink)]">
                {formatStatusLabel(order.delivery_status)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--admin-muted)]">
              {order.date} · {formatStatusLabel(order.payment_type)} · <strong className="text-[var(--admin-ink)]">{order.grand_total_formatted}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Delivery Status")}</label>
              <select
                disabled={saving}
                value={order.delivery_status}
                onChange={(e) =>
                  void updateOrder(
                    { delivery_status: e.target.value },
                    `${tr("Change delivery status to")} ${formatStatusLabel(e.target.value)}`
                  )
                }
                className="h-10 w-44 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)]"
              >
                <option value="pending">{tr("Pending")}</option>
                <option value="confirmed">{tr("Confirmed")}</option>
                <option value="picked_up">{tr("Picked Up")}</option>
                <option value="on_the_way">{tr("On The Way")}</option>
                <option value="delivered">{tr("Delivered")}</option>
                <option value="cancelled">{tr("Cancelled")}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--admin-muted)]">{tr("Payment Status")}</label>
              <select
                disabled={saving}
                value={order.payment_status}
                onChange={(e) =>
                  void updateOrder(
                    { payment_status: e.target.value },
                    `${tr("Change payment status to")} ${formatStatusLabel(e.target.value)}`
                  )
                }
                className="h-10 w-36 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs font-bold text-[var(--admin-ink)]"
              >
                <option value="unpaid">{tr("Unpaid")}</option>
                <option value="paid">{tr("Paid")}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Fulfillment Progress Stepper */}
        {order.delivery_status !== "cancelled" && (
          <div className="grid grid-cols-5 gap-2 border-t border-[var(--admin-line)] pt-4">
            {STEPS.map((st, idx) => {
              const reached = stepIndex >= idx;
              return (
                <div key={st} className="space-y-1.5 text-center">
                  <div className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${reached ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]" : "border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"}`}>
                    {reached ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                  </div>
                  <p className={`text-[10px] font-bold ${reached ? "text-[var(--admin-ink)]" : "text-[var(--admin-muted)]"}`}>
                    {formatStatusLabel(st)}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Tracking Code Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void updateOrder(
              { tracking_code: trackingInput.trim() },
              `${tr("Set shipment tracking code to")}: ${trackingInput.trim() || "—"}`
            );
          }}
          className="flex flex-wrap items-end gap-2 border-t border-[var(--admin-line)] pt-4"
        >
          <div className="min-w-[240px] flex-1 max-w-md">
            <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--admin-muted)]">
              <Truck className="h-3.5 w-3.5" /> {tr("Courier / Shipment Tracking Code")}
            </label>
            <input
              value={trackingInput}
              onChange={(e) => setTrackingInput(e.target.value)}
              placeholder={tr("Enter courier AWB or tracking number...")}
              className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 font-mono text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]"
            />
          </div>
          <button type="submit" disabled={saving} className="admin-accent-btn inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold">
            <Save className="h-3.5 w-3.5" /> {tr("Save Tracking")}
          </button>
        </form>
      </div>

      {/* Customer & Shipping Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-2.5 text-xs">
          <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
            <User className="h-3.5 w-3.5" /> {tr("Customer Information")}
          </h2>
          <p className="text-sm font-bold text-[var(--admin-ink)]">{addr?.name || order.customer_name}</p>
          {(addr?.email || order.customer_email) && (
            <p className="flex items-center gap-2 text-[var(--admin-muted)]"><Mail className="h-3.5 w-3.5" /> {addr?.email || order.customer_email}</p>
          )}
          {(addr?.phone || order.customer_phone) && (
            <p className="flex items-center gap-2 font-mono text-[var(--admin-muted)]"><Phone className="h-3.5 w-3.5" /> {addr?.phone || order.customer_phone}</p>
          )}
        </div>

        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 space-y-2.5 text-xs">
          <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
            <MapPin className="h-3.5 w-3.5" /> {tr("Shipping Address")}
          </h2>
          <p className="leading-relaxed text-[var(--admin-ink)]">
            {[addr?.address, addr?.city, addr?.postal_code, addr?.country].filter(Boolean).join(", ") || tr("No shipping address recorded.")}
          </p>
          {addr?.notes && (
            <p className="rounded-xl bg-[var(--admin-bg)] p-2.5 text-[11px] text-[var(--admin-muted)]">
              <strong>{tr("Note:")}</strong> {addr.notes}
            </p>
          )}
        </div>
      </div>

      {/* Itemized Products Table & Totals */}
      <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
        <div className="border-b border-[var(--admin-line)] px-5 py-3.5">
          <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
            <Package className="h-3.5 w-3.5" /> {tr("Order Items")} ({order.items.length})
          </h2>
        </div>
        <div className="divide-y divide-[var(--admin-line)]">
          {order.items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                  {item.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.thumbnail} alt={item.product_name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--admin-muted)]"><Box className="h-4 w-4" /></div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-bold text-[var(--admin-ink)]">{item.product_name}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--admin-muted)]">
                    <span>{tr("Qty:")} <strong className="text-[var(--admin-ink)]">{item.quantity}</strong></span>
                    {item.variation && <span className="rounded-md bg-[var(--admin-bg)] px-2 py-0.5 font-mono text-[10px]">{item.variation}</span>}
                  </div>
                </div>
              </div>
              <span className="text-sm font-black text-[var(--admin-ink)] tabular-nums">{item.price_formatted}</span>
            </div>
          ))}
        </div>

        <div className="border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-5 py-4">
          <div className="ms-auto max-w-xs space-y-1.5 text-xs">
            {order.subtotal_formatted && (
              <div className="flex justify-between text-[var(--admin-muted)]"><span>{tr("Subtotal")}</span><strong className="text-[var(--admin-ink)] tabular-nums">{order.subtotal_formatted}</strong></div>
            )}
            {order.tax_formatted && (
              <div className="flex justify-between text-[var(--admin-muted)]"><span>{tr("Tax")}</span><strong className="text-[var(--admin-ink)] tabular-nums">{order.tax_formatted}</strong></div>
            )}
            {order.shipping_cost_formatted && (
              <div className="flex justify-between text-[var(--admin-muted)]"><span>{tr("Shipping")}</span><strong className="text-[var(--admin-ink)] tabular-nums">{order.shipping_cost_formatted}</strong></div>
            )}
            {order.coupon_discount_formatted && (
              <div className="flex justify-between text-[var(--admin-muted)]"><span>{tr("Discount")}</span><strong className="text-emerald-600 tabular-nums">-{order.coupon_discount_formatted}</strong></div>
            )}
            <div className="flex justify-between border-t border-[var(--admin-line)] pt-2 text-sm font-black text-[var(--admin-ink)]">
              <span>{tr("Grand Total")}</span>
              <span className="tabular-nums">{order.grand_total_formatted}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
