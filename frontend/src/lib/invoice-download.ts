"use client";

import { apiClient, getApiErrorMessage } from "./api-client";
import { notify } from "./toast";
import { tr } from "./i18n";
import type { ApiResponse } from "@/types";

export interface SignedInvoiceUrlPayload {
  order_id: number;
  order_code: string | null;
  invoice_url: string;
  expires_in: number;
  expires_at: string;
}

const inFlightOrderIds = new Set<number>();

/**
 * Trigger a same-window attachment download without calling window.open() or
 * target="_blank". Because the backend returns `Content-Disposition: attachment`,
 * the browser downloads the PDF in-place without leaving the SPA page and
 * avoids async popup-blocker suppression.
 */
function triggerAttachmentDownload(signedUrl: string, orderCode?: string | null): void {
  if (typeof document === "undefined") return;

  const anchor = document.createElement("a");
  anchor.href = signedUrl;
  anchor.rel = "noopener noreferrer";
  anchor.style.display = "none";
  if (orderCode) {
    const safeCode = orderCode.replace(/[^A-Za-z0-9._-]/g, "-").replace(/^[.-]+|[.-]+$/g, "");
    anchor.download = `order-${safeCode || "invoice"}.pdf`;
  } else {
    anchor.download = "";
  }

  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
  }
}

/**
 * Request a fresh, short-lived (15-minute max) signed invoice URL from API V1
 * and trigger an attachment download without storing or caching any permanent URL.
 */
export async function downloadOrderInvoice(
  orderId: number,
  options?: {
    onStart?: () => void;
    onFinish?: () => void;
    onError?: (message: string) => void;
  }
): Promise<boolean> {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    const msg = tr("Invalid order reference for invoice download.");
    options?.onError ? options.onError(msg) : notify.error(msg);
    return false;
  }

  if (inFlightOrderIds.has(orderId)) {
    return false;
  }

  inFlightOrderIds.add(orderId);
  options?.onStart?.();

  try {
    const res = await apiClient.get<ApiResponse<SignedInvoiceUrlPayload>>(
      `/orders/${orderId}/invoice-url`
    );
    const payload = res.data?.data;
    const signedUrl = payload?.invoice_url;

    if (!signedUrl || typeof signedUrl !== "string") {
      throw new Error(tr("Invoice download link could not be generated."));
    }

    triggerAttachmentDownload(signedUrl, payload?.order_code);
    return true;
  } catch (err) {
    const msg = getApiErrorMessage(err, tr("Could not download invoice. Please try again."));
    options?.onError ? options.onError(msg) : notify.error(msg);
    return false;
  } finally {
    inFlightOrderIds.delete(orderId);
    options?.onFinish?.();
  }
}
