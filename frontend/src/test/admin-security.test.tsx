import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const getMock = vi.fn();
const postMock = vi.fn();
const deleteMock = vi.fn();
const refreshBootstrapMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@/providers/AppProviders", () => ({
  useApp: () => ({
    t: (en: string) => en,
    refreshBootstrap: refreshBootstrapMock,
  }),
}));

vi.mock("@/lib/api-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
    delete: (...args: unknown[]) => deleteMock(...args),
  },
  getApiErrorMessage: (err: unknown, fallback = "Error") =>
    (err as { message?: string })?.message || fallback,
}));

vi.mock("@/lib/swal", () => ({
  confirmAction: vi.fn().mockResolvedValue(true),
  notifySuccess: vi.fn().mockResolvedValue(undefined),
  notifyError: vi.fn().mockResolvedValue(undefined),
}));

import AdminSecurityPage from "@/app/(admin)/admin/security/page";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("AdminSecurityPage — Sanctum Token Issuance Step-Up", () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    deleteMock.mockReset();
    refreshBootstrapMock.mockClear();
  });

  it("requires and submits the 6-digit TOTP code when 2FA is enabled", async () => {
    getMock.mockImplementation((url: string) => {
      if (url === "/auth/two-factor/status") {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              eligible: true,
              enabled: true,
              pending_setup: false,
              confirmed_at: "2027-01-02T10:00:00Z",
              recovery_codes_remaining: 8,
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          success: true,
          data: { expiration_minutes: 1440, tokens: [] },
        },
      });
    });

    postMock.mockResolvedValueOnce({
      data: {
        success: true,
        message: "API token created.",
        data: {
          id: 99,
          name: "ERP Sync",
          token: "99|plain-test-token",
          expires_at: "2027-01-03T10:00:00Z",
        },
      },
    });

    renderWithQuery(<AdminSecurityPage />);

    const labelInput = await screen.findByPlaceholderText("Token label (e.g. ERP Sync)");
    const form = labelInput.closest("form")!;

    await waitFor(() => {
      expect(form.querySelector('input[placeholder="6-digit TOTP code"]')).not.toBeNull();
    });

    const passwordInput = form.querySelector('input[type="password"]') as HTMLInputElement;
    const totpInput = form.querySelector('input[placeholder="6-digit TOTP code"]') as HTMLInputElement;

    fireEvent.change(labelInput, { target: { value: "ERP Sync" } });
    fireEvent.change(passwordInput, { target: { value: "AdminPass123!" } });
    fireEvent.change(totpInput, { target: { value: "654321" } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/tokens", {
        name: "ERP Sync",
        current_password: "AdminPass123!",
        code: "654321",
      });
    });
  });

  it("omits TOTP code and submits password-only payload when 2FA is disabled", async () => {
    getMock.mockImplementation((url: string) => {
      if (url === "/auth/two-factor/status") {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              eligible: true,
              enabled: false,
              pending_setup: false,
              confirmed_at: null,
              recovery_codes_remaining: 0,
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          success: true,
          data: { expiration_minutes: 1440, tokens: [] },
        },
      });
    });

    postMock.mockResolvedValueOnce({
      data: {
        success: true,
        message: "API token created.",
        data: {
          id: 100,
          name: "CLI Token",
          token: "100|plain-cli-token",
          expires_at: "2027-01-03T10:00:00Z",
        },
      },
    });

    renderWithQuery(<AdminSecurityPage />);

    const labelInput = await screen.findByPlaceholderText("Token label (e.g. ERP Sync)");
    const form = labelInput.closest("form")!;

    await waitFor(() => {
      expect(screen.getByText("2FA Not Enabled")).toBeInTheDocument();
    });

    expect(form.querySelector('input[placeholder="6-digit TOTP code"]')).toBeNull();

    const passwordInput = form.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(labelInput, { target: { value: "CLI Token" } });
    fireEvent.change(passwordInput, { target: { value: "AdminPass123!" } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/tokens", {
        name: "CLI Token",
        current_password: "AdminPass123!",
      });
    });
  });
});
