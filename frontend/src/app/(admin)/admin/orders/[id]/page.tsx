"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Download,
  Loader2,
  Package,
  Printer,
  QrCode,
  Save,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { downloadOrderInvoice } from "@/lib/invoice-download";
import { notify } from "@/lib/toast";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface OrderDetailItem {
  id: number;
  product_id?: number;
  product_name: string;
  sku?: string | null;
  thumbnail?: string | null;
  variation?: string | null;
  delivery_type: string;
  quantity: number;
  unit_price: number;
  unit_price_formatted: string;
  price: number;
  price_formatted: string;
  delivery_status: string;
}

interface OrderDetailPayload {
  id: number;
  encrypted_id: string;
  code: string;
  customer_type: "guest" | "registered";
  customer: {
    id?: number | null;
    name: string;
    email?: string | null;
    phone?: string | null;
  };
  date: string;
  payment_type: string;
  payment_status: "paid" | "unpaid";
  delivery_status: string;
  tracking_code: string;
  additional_info: string;
  shipping_address: Record<string, string | undefined>;
  sub_total_formatted: string;
  tax_formatted: string;
  shipping_formatted: string;
  coupon_discount_formatted: string;
  grand_total_formatted: string;
  total_paid_formatted: string;
  total_due_formatted: string;
  invoice_url?: string;
  items: OrderDetailItem[];
}

const DELIVERY_OPTIONS = [
  { value: "pending", get label() { return tr("Pending"); }, pill: "bg-violet-600 text-white" },
  { value: "confirmed", get label() { return tr("Confirmed"); }, pill: "bg-sky-600 text-white" },
  { value: "picked_up", get label() { return tr("Picked Up"); }, pill: "bg-indigo-600 text-white" },
  { value: "on_the_way", get label() { return tr("On The Way"); }, pill: "bg-cyan-600 text-white" },
  { value: "delivered", get label() { return tr("Delivered"); }, pill: "bg-emerald-600 text-white" },
  { value: "cancelled", get label() { return tr("Cancelled"); }, pill: "bg-rose-600 text-white" },
];

function formatPaymentMethod(raw: string): string {
  if (!raw || raw === "cash_on_delivery") return tr("Cash on Delivery");
  if (raw === "bank_transfer") return tr("Bank Transfer");
  return raw.replace(/_/g, " ");
}

export default function AdminOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id || "";
  const qc = useQueryClient();

  const [trackingCode, setTrackingCode] = useState("");
  const [trackingDirty, setTrackingDirty] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  const { data: order, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-order-detail", rawId],
    enabled: Boolean(rawId),
    queryFn: async () =>
      (
        await apiClient.get<ApiResponse<OrderDetailPayload>>(
          `/admin/orders/${encodeURIComponent(rawId)}`
        )
      ).data.data,
  });

  useEffect(() => {
    if (order) {
      setTrackingCode(order.tracking_code || "");
      setTrackingDirty(false);
    }
  }, [order]);

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      payment_status?: string;
      delivery_status?: string;
      tracking_code?: string;
    }) =>
      apiClient.put(`/admin/orders/${encodeURIComponent(rawId)}/status`, payload),
    onSuccess: (res) => {
      notify.success(res.data?.message || tr("Order updated"));
      setTrackingDirty(false);
      qc.invalidateQueries({ queryKey: ["admin-order-detail", rawId] });
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-nav-kpis"] });
    },
    onError: (err) => notify.error(getApiErrorMessage(err, tr("Failed to update order"))),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-14 animate-pulse rounded-2xl bg-white" />
        <div className="h-[520px] animate-pulse rounded-2xl bg-white" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-10 text-center">
        <h2 className="text-base font-extrabold text-[var(--admin-ink)]">{tr("Order not found")}</h2>
        <p className="mt-1 text-xs text-[var(--admin-muted)]">
          {tr("The order link may be invalid or the order was deleted.")}</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            className="admin-accent-btn inline-flex h-9 items-center rounded-full px-4 text-xs font-bold"
          >
            {tr("Retry")}</button>
          <Link
            href="/admin/orders"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--admin-line)] px-4 text-xs font-bold text-[var(--admin-ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tr("Back to All Orders")}</Link>
        </div>
      </div>
    );
  }

  const addr = order.shipping_address || {};
  const addressLine = [
    addr.address,
    addr.city,
    addr.state,
    addr.postal_code,
  ]
    .filter(Boolean)
    .join(", ");

  const deliveryMeta =
    DELIVERY_OPTIONS.find((d) => d.value === order.delivery_status) || DELIVERY_OPTIONS[0];

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=112x112&margin=2&data=${encodeURIComponent(
    `Order #${order.code} | ${order.grand_total_formatted}`
  )}`;

  return (
    <div className="space-y-4 pb-12 print:pb-0 print:space-y-0">
      {/* Dedicated A4 Print Stylesheet */}
      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }
          html, body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          aside, header, nav, nextjs-portal, .Toastify {
            display: none !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
          }
          .order-print-card {
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
          }
          .order-print-avoid-break {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Main Invoice-Style Card */}
      <div className="order-print-card rounded-2xl border border-slate-200/80 bg-white shadow-2xs print:border-0 print:shadow-none">
        {/* Print-Only Branded Invoice Header */}
        <div className="hidden print:flex items-start justify-between border-b-2 border-slate-900 pb-4 mb-5">
          <div>
            <div className="text-2xl font-black tracking-tight text-slate-900">
              ecomerce<span className="text-[#E62E04]">Next</span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-500">
              {tr("Multi-Vendor eCommerce Marketplace • Order Invoice")}</div>
          </div>
          <div className="text-right">
            <div className="text-base font-extrabold uppercase tracking-wider text-slate-900">
              {tr("Order Invoice")}</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-violet-700">
              #{order.code}
            </div>
            <div className="mt-1">
              <span
                className={`inline-block rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                  order.payment_status === "paid"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {order.payment_status === "paid" ? tr("PAID") : tr("UN-PAID")}
              </span>
            </div>
          </div>
        </div>
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 print:hidden">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/orders"
              title={tr("Back to All Orders")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-sm font-extrabold text-slate-900">{tr("Order Details")}</h1>
          </div>

          <div className="flex items-center gap-2">
            {order.invoice_url && (
              <button
                type="button"
                disabled={downloadingInvoice}
                onClick={() =>
                  void downloadOrderInvoice(order.id, {
                    onStart: () => setDownloadingInvoice(true),
                    onFinish: () => setDownloadingInvoice(false),
                  })
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {downloadingInvoice ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {tr("Download Invoice")}</button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              {tr("Print")}</button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Top Status & Tracking Controls Row (matching reference) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 print:hidden">
            <div className="md:col-span-3" />
            <div className="md:col-span-3">
              <label className="mb-1.5 block text-[11px] font-bold text-slate-500">
                {tr("Payment Status")}</label>
              <select
                value={order.payment_status}
                disabled={updateMutation.isPending}
                onChange={(e) =>
                  updateMutation.mutate({ payment_status: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                <option value="unpaid">{tr("Un-Paid")}</option>
                <option value="paid">{tr("Paid")}</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-[11px] font-bold text-slate-500">
                {tr("Delivery Status")}</label>
              <select
                value={order.delivery_status}
                disabled={updateMutation.isPending}
                onChange={(e) =>
                  updateMutation.mutate({ delivery_status: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                {DELIVERY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1.5 block text-[11px] font-bold text-slate-500">
                {tr("Tracking Code (optional)")}</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={trackingCode}
                  onChange={(e) => {
                    setTrackingCode(e.target.value);
                    setTrackingDirty(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      updateMutation.mutate({ tracking_code: trackingCode.trim() });
                    }
                  }}
                  placeholder={tr("Enter tracking code")}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 font-mono text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
                {trackingDirty && (
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({ tracking_code: trackingCode.trim() })
                    }
                    title={tr("Save Tracking Code")}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    {updateMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* QR + Customer Details (Left) & Order Summary Table (Right) */}
          <div className="flex flex-col justify-between gap-6 md:flex-row">
            {/* Left: QR + Customer */}
            <div className="space-y-3 text-xs">
              <div className="inline-flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1">
                <img
                  src={qrUrl}
                  alt={tr("QR for order #{code}", { code: order.code })}
                  className="h-full w-full object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              </div>

              <div className="space-y-0.5 text-slate-600">
                <div className="text-sm font-extrabold text-slate-900">
                  {order.customer.name}
                </div>
                {order.customer.email && <div>{order.customer.email}</div>}
                {order.customer.phone && (
                  <div className="tabular-nums">{order.customer.phone}</div>
                )}
                {addressLine && <div className="max-w-md">{addressLine}</div>}
                {addr.country && <div>{addr.country}</div>}
              </div>
            </div>

            {/* Right: Order Meta */}
            <div className="w-full max-w-xs text-xs">
              <table className="w-full">
                <tbody className="divide-y divide-slate-50">
                  <tr>
                    <td className="py-1.5 font-semibold text-slate-500">{tr("Order #")}</td>
                    <td className="py-1.5 text-right font-mono font-extrabold text-violet-600">
                      #{order.code}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-semibold text-slate-500">{tr("Order status")}</td>
                    <td className="py-1.5 text-right">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-extrabold ${deliveryMeta.pill}`}
                      >
                        {deliveryMeta.label}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-semibold text-slate-500">{tr("Order date")}</td>
                    <td className="py-1.5 text-right font-medium tabular-nums text-slate-700">
                      {order.date}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-semibold text-slate-500">{tr("Total amount")}</td>
                    <td className="py-1.5 text-right font-extrabold tabular-nums text-slate-900">
                      {order.grand_total_formatted}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-semibold text-slate-500">{tr("Payment method")}</td>
                    <td className="py-1.5 text-right font-medium text-slate-700">
                      {formatPaymentMethod(order.payment_type)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 font-semibold text-slate-500">{tr("Additional Info")}</td>
                    <td className="py-1.5 text-right text-slate-600">
                      {order.additional_info || "—"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">#</th>
                  <th className="w-20 px-4 py-3">{tr("Photo")}</th>
                  <th className="px-4 py-3">{tr("Description")}</th>
                  <th className="px-4 py-3">{tr("Delivery Type")}</th>
                  <th className="px-4 py-3 text-center">{tr("Qty")}</th>
                  <th className="px-4 py-3 text-right">{tr("Price")}</th>
                  <th className="px-4 py-3 text-right">{tr("Total")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3.5 font-bold text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3.5">
                      <div className="h-12 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail}
                            alt={item.product_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-slate-300">
                            <Package className="h-5 w-5" />
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{item.product_name}</div>
                      {item.sku && (
                        <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                          {tr("SKU:")}{" "}{item.sku}
                        </div>
                      )}
                      {item.variation && (
                        <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                          {tr("Variant:")}{" "}{item.variation}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-700">
                      {item.delivery_type}
                    </td>
                    <td className="px-4 py-3.5 text-center font-bold tabular-nums text-slate-800">
                      {item.quantity}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-700">
                      {item.unit_price_formatted}
                    </td>
                    <td className="px-4 py-3.5 text-right font-extrabold tabular-nums text-slate-900">
                      {item.price_formatted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Summary (Bottom Right, matching reference) */}
          <div className="order-print-avoid-break flex justify-end">
            <div className="w-full max-w-xs space-y-2 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 py-1.5">
                <span className="font-semibold text-slate-500">{tr("Sub Total :")}</span>
                <span className="font-bold tabular-nums text-slate-800">
                  {order.sub_total_formatted}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 py-1.5">
                <span className="font-semibold text-slate-500">{tr("Tax :")}</span>
                <span className="font-bold tabular-nums text-slate-800">
                  {order.tax_formatted}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 py-1.5">
                <span className="font-semibold text-slate-500">{tr("Shipping :")}</span>
                <span className="font-bold tabular-nums text-slate-800">
                  {order.shipping_formatted}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 py-1.5">
                <span className="font-semibold text-slate-500">{tr("Coupon :")}</span>
                <span className="font-bold tabular-nums text-slate-800">
                  {order.coupon_discount_formatted}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200 py-2">
                <span className="font-extrabold text-slate-700">{tr("Total :")}</span>
                <span className="text-lg font-extrabold tabular-nums text-slate-900">
                  {order.grand_total_formatted}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 py-1.5">
                <span className="font-semibold text-slate-500">{tr("Total Paid :")}</span>
                <span className="font-bold tabular-nums text-emerald-700">
                  {order.total_paid_formatted}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="font-semibold text-slate-500">{tr("Total Due :")}</span>
                <span className="font-extrabold tabular-nums text-slate-900">
                  {order.total_due_formatted}
                </span>
              </div>

              <div className="flex justify-end pt-3 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  title={tr("Print Order Details")}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
          {/* Print-Only Footer */}
          <div className="hidden print:flex items-center justify-between border-t border-slate-200 pt-4 mt-8 text-[10px] text-slate-400">
            <span>{tr("Thank you for your business with MarketHub.")}</span>
            <span>{tr("Printed on")}{" "}{new Date().toLocaleDateString(intlLocale())}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
