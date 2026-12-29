import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadOrderInvoice } from "@/lib/invoice-download";
import { apiClient } from "@/lib/api-client";
import { notify } from "@/lib/toast";

describe("downloadOrderInvoice", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requests a signed URL and triggers a same-window attachment download without window.open", async () => {
    const signedUrl =
      "http://localhost/ecommerceNext/invoice/42?code=ORD-42&expires=1798575000&signature=abc123";

    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        message: "Invoice download URL generated.",
        data: {
          order_id: 42,
          order_code: "ORD-42",
          invoice_url: signedUrl,
          expires_in: 900,
          expires_at: "2026-12-30T02:20:00+06:00",
        },
      },
    } as never);

    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.href).toBe(signedUrl);
        expect(this.rel).toBe("noopener noreferrer");
        expect(this.target).toBe("");
        expect(this.download).toBe("order-ORD-42.pdf");
      });

    const onStart = vi.fn();
    const onFinish = vi.fn();
    const ok = await downloadOrderInvoice(42, { onStart, onFinish });

    expect(ok).toBe(true);
    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(getSpy).toHaveBeenCalledWith("/orders/42/invoice-url");
    expect(openSpy).not.toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(document.body.querySelectorAll("a").length).toBe(0);
  });

  it("deduplicates concurrent download requests for the same order ID and allows retry after completion", async () => {
    let resolveApi!: (val: unknown) => void;
    const pending = new Promise((resolve) => {
      resolveApi = resolve;
    });

    const getSpy = vi.spyOn(apiClient, "get").mockReturnValue(pending as never);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    const first = downloadOrderInvoice(77);
    const second = downloadOrderInvoice(77);

    // Second concurrent call returns false immediately without a duplicate HTTP request
    expect(await second).toBe(false);
    expect(getSpy).toHaveBeenCalledTimes(1);

    resolveApi({
      data: {
        success: true,
        data: {
          order_id: 77,
          order_code: "ORD-77",
          invoice_url: "http://localhost/invoice/77?code=ORD-77&expires=1&signature=sig",
          expires_in: 900,
          expires_at: "2026-12-30T02:20:00+06:00",
        },
      },
    });

    expect(await first).toBe(true);

    // Subsequent download after completion is allowed again
    getSpy.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          order_id: 77,
          order_code: "ORD-77",
          invoice_url: "http://localhost/invoice/77?code=ORD-77&expires=2&signature=sig2",
          expires_in: 900,
          expires_at: "2026-12-30T02:35:00+06:00",
        },
      },
    } as never);
    expect(await downloadOrderInvoice(77)).toBe(true);
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it("handles API errors gracefully via onError / notify.error and releases the in-flight lock", async () => {
    const axiosError = Object.assign(new Error("Forbidden"), {
      isAxiosError: true,
      response: {
        status: 403,
        data: { message: "You do not have permission to access this invoice." },
      },
    });
    vi.spyOn(apiClient, "get").mockRejectedValueOnce(axiosError);
    const notifySpy = vi.spyOn(notify, "error").mockImplementation(() => undefined);
    const onError = vi.fn();
    const onFinish = vi.fn();

    const ok = await downloadOrderInvoice(99, { onError, onFinish });

    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledWith("You do not have permission to access this invoice.");
    expect(notifySpy).not.toHaveBeenCalled();
    expect(onFinish).toHaveBeenCalledTimes(1);

    // Fallback to notify.error when onError is omitted
    vi.spyOn(apiClient, "get").mockRejectedValueOnce(new Error("Network Error"));
    const ok2 = await downloadOrderInvoice(99);
    expect(ok2).toBe(false);
    expect(notifySpy).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid order IDs without issuing an API call", async () => {
    const getSpy = vi.spyOn(apiClient, "get");
    const onError = vi.fn();

    expect(await downloadOrderInvoice(0, { onError })).toBe(false);
    expect(await downloadOrderInvoice(-3, { onError })).toBe(false);
    expect(await downloadOrderInvoice(1.5, { onError })).toBe(false);
    expect(getSpy).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(3);
  });
});
