import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const pushMock = vi.fn();
const refreshBootstrapMock = vi.fn().mockResolvedValue(undefined);
const postMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams("portal=admin"),
}));

vi.mock("@/providers/AppProviders", () => ({
  useApp: () => ({
    t: (en: string) => en,
    refreshBootstrap: refreshBootstrapMock,
    bootstrap: { site: { name: "TestStore" }, integrations: {}, feature_flags: {} },
  }),
}));

vi.mock("@/lib/api-client", () => ({
  apiClient: { post: (...args: unknown[]) => postMock(...args) },
  getApiErrorMessage: (err: unknown, fallback = "Error") =>
    (err as { message?: string })?.message || fallback,
}));

vi.mock("@/lib/toast", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@/lib/recaptcha", () => ({
  getRecaptchaToken: vi.fn().mockResolvedValue(null),
}));

import LoginPage from "@/app/(auth)/login/page";

describe("Admin/Staff Login 2FA Challenge Flow", () => {
  beforeEach(() => {
    pushMock.mockReset();
    refreshBootstrapMock.mockClear();
    postMock.mockReset();
  });

  it("switches to the 2FA challenge screen when login returns requires_two_factor and completes sign-in", async () => {
    postMock
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: "Two-factor authentication verification is required.",
          data: {
            requires_two_factor: true,
            challenge_token: "a".repeat(64),
            challenge_expires_in: 300,
            user: null,
            redirect_to: null,
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: "Signed in successfully.",
          data: {
            requires_two_factor: false,
            user: { id: 1, name: "Admin", email: "admin@example.test", user_type: "admin" },
            redirect_to: "/admin/dashboard",
          },
        },
      });

    render(<LoginPage />);

    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "admin@example.test" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "Secret123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    // 2FA challenge screen appears
    await waitFor(() => {
      expect(screen.getByText(/two-factor verification/i)).toBeInTheDocument();
    });

    // Can toggle to recovery code mode and back to TOTP mode
    fireEvent.click(screen.getByRole("button", { name: /use a recovery code/i }));
    expect(screen.getByPlaceholderText("XXXX-XXXX-XXXX")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /use authenticator app code instead/i }));
    const totpInput = screen.getByPlaceholderText("000000");
    fireEvent.change(totpInput, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /verify & sign in/i }));

    await waitFor(() => {
      expect(postMock).toHaveBeenNthCalledWith(2, "/auth/two-factor/challenge", {
        challenge_token: "a".repeat(64),
        code: "123456",
      });
      expect(refreshBootstrapMock).toHaveBeenCalledTimes(1);
      expect(pushMock).toHaveBeenCalledWith("/admin/dashboard");
    });
  });
});
