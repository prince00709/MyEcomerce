"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { tr } from "@/lib/i18n";
import type { ApiResponse } from "@/types";

interface TwoFactorStatus {
  enabled: boolean;
  pending_setup: boolean;
  confirmed_at: string | null;
  recovery_codes_remaining: number;
}

interface TwoFactorSetupPayload {
  secret: string;
  otpauth_uri: string;
  qr_svg: string;
  pending_setup: boolean;
}

interface TokenRow {
  id: number;
  name: string;
  abilities: string[];
  is_current: boolean;
  expired: boolean;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string | null;
}

interface TokensPayload {
  expiration_minutes: number;
  tokens: TokenRow[];
}

export default function AdminSecurityPage() {
  const { user, refreshBootstrap } = useApp();
  const qc = useQueryClient();

  // 2FA setup & management state (kept strictly in component memory — never persisted)
  const [setupPassword, setSetupPassword] = useState("");
  const [setupData, setSetupData] = useState<TwoFactorSetupPayload | null>(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [oneTimeRecoveryCodes, setOneTimeRecoveryCodes] = useState<string[] | null>(null);

  const [regenPassword, setRegenPassword] = useState("");
  const [regenCode, setRegenCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [disableUseRecovery, setDisableUseRecovery] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Sanctum API tokens state
  const [tokenName, setTokenName] = useState("");
  const [tokenPassword, setTokenPassword] = useState("");
  const [tokenTotpCode, setTokenTotpCode] = useState("");
  const [newPlainToken, setNewPlainToken] = useState<{ token: string; expires_at: string | null } | null>(null);

  const statusQuery = useQuery({
    queryKey: ["admin-2fa-status"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<TwoFactorStatus>>("/auth/two-factor/status")).data.data,
  });

  const tokensQuery = useQuery({
    queryKey: ["admin-auth-tokens"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<TokensPayload>>("/auth/tokens")).data.data,
  });

  const qrDataUrl = useMemo(() => {
    if (!setupData?.qr_svg) return null;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(setupData.qr_svg)}`;
  }, [setupData?.qr_svg]);

  const status = statusQuery.data;
  const tokensData = tokensQuery.data;

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      await notifySuccess(tr("{label} copied to clipboard.", { label }));
    } catch {
      await notifyError(tr("Unable to copy to clipboard."));
    }
  };

  const downloadRecoveryCodes = (codes: string[]) => {
    const content = [
      "Two-Factor Authentication Recovery Codes",
      `Account: ${user?.email || ""}`,
      `Generated: ${new Date().toISOString()}`,
      "Each code can be used ONCE. Store this file in a secure password manager.",
      "",
      ...codes,
      "",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "admin-2fa-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStartSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupPassword.trim()) return;
    setBusyAction("setup");
    try {
      const res = await apiClient.post<ApiResponse<TwoFactorSetupPayload>>("/auth/two-factor/setup", {
        current_password: setupPassword,
      });
      setSetupData(res.data.data);
      setSetupPassword("");
      setConfirmCode("");
      await qc.invalidateQueries({ queryKey: ["admin-2fa-status"] });
      await notifySuccess(res.data.message || tr("Authenticator setup started."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmCode.trim()) return;
    setBusyAction("confirm");
    try {
      const res = await apiClient.post<
        ApiResponse<{ enabled: boolean; recovery_codes: string[]; recovery_codes_remaining: number }>
      >("/auth/two-factor/confirm", { code: confirmCode.trim() });
      setOneTimeRecoveryCodes(res.data.data.recovery_codes || []);
      setSetupData(null);
      setConfirmCode("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-2fa-status"] }),
        refreshBootstrap(),
      ]);
      await notifySuccess(res.data.message || tr("Two-factor authentication enabled."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Regenerate recovery codes?"),
      text: tr("All previously issued recovery codes will be permanently invalidated."),
      confirmButtonText: tr("Regenerate Codes"),
      icon: "warning",
    });
    if (!ok) return;

    setBusyAction("regen");
    try {
      const res = await apiClient.post<ApiResponse<{ recovery_codes: string[] }>>(
        "/auth/two-factor/recovery-codes",
        { current_password: regenPassword, code: regenCode.trim() }
      );
      setOneTimeRecoveryCodes(res.data.data.recovery_codes || []);
      setRegenPassword("");
      setRegenCode("");
      await qc.invalidateQueries({ queryKey: ["admin-2fa-status"] });
      await notifySuccess(res.data.message || tr("Recovery codes regenerated."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisableTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: tr("Disable two-factor authentication?"),
      text: tr("Your account will no longer require a second factor during sign-in."),
      confirmButtonText: tr("Disable 2FA"),
      icon: "warning",
    });
    if (!ok) return;

    setBusyAction("disable");
    try {
      const payload = disableUseRecovery
        ? { current_password: disablePassword, recovery_code: disableCode.trim() }
        : { current_password: disablePassword, code: disableCode.trim() };
      const res = await apiClient.post<ApiResponse<TwoFactorStatus>>("/auth/two-factor/disable", payload);
      setDisablePassword("");
      setDisableCode("");
      setOneTimeRecoveryCodes(null);
      setSetupData(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-2fa-status"] }),
        qc.invalidateQueries({ queryKey: ["admin-auth-tokens"] }),
        refreshBootstrap(),
      ]);
      await notifySuccess(res.data.message || tr("Two-factor authentication disabled."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenName.trim() || !tokenPassword.trim()) return;
    if (status?.enabled && !tokenTotpCode.trim()) {
      await notifyError(tr("Please enter your 6-digit authenticator code to issue an API token."));
      return;
    }
    setBusyAction("create-token");
    try {
      const res = await apiClient.post<ApiResponse<{ token: string; expires_at: string | null }>>(
        "/auth/tokens",
        {
          name: tokenName.trim(),
          current_password: tokenPassword,
          ...(status?.enabled ? { code: tokenTotpCode.trim() } : {}),
        }
      );
      setNewPlainToken({
        token: res.data.data.token,
        expires_at: res.data.data.expires_at,
      });
      setTokenName("");
      setTokenPassword("");
      setTokenTotpCode("");
      await qc.invalidateQueries({ queryKey: ["admin-auth-tokens"] });
      await notifySuccess(res.data.message || tr("API token created."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeToken = async (tokenId: number) => {
    const ok = await confirmAction({
      title: tr("Revoke this API token?"),
      text: tr("Any client using this token will immediately lose access."),
      confirmButtonText: tr("Revoke Token"),
      icon: "warning",
    });
    if (!ok) return;

    setBusyAction(`revoke-${tokenId}`);
    try {
      await apiClient.delete(`/auth/tokens/${tokenId}`);
      await qc.invalidateQueries({ queryKey: ["admin-auth-tokens"] });
      await notifySuccess(tr("Token revoked successfully."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeOtherTokens = async () => {
    const ok = await confirmAction({
      title: tr("Revoke all other API tokens?"),
      text: tr("All API tokens except your current session will be revoked immediately."),
      confirmButtonText: tr("Revoke All Others"),
      icon: "warning",
    });
    if (!ok) return;

    setBusyAction("revoke-others");
    try {
      const res = await apiClient.delete<ApiResponse<{ revoked_count: number }>>("/auth/tokens");
      await qc.invalidateQueries({ queryKey: ["admin-auth-tokens"] });
      await notifySuccess(
        res.data.message ||
          tr("Revoked {count} token(s).", { count: res.data.data?.revoked_count ?? 0 })
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-xs backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-950">
                {tr("Account Security & Two-Factor Authentication")}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {tr("Protect your Admin/Staff account with TOTP authenticator verification and manage finite-expiry API tokens.")}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
              status?.enabled
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
            }`}
          >
            {status?.enabled ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {tr("2FA Enabled")}
              </>
            ) : (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                {status?.pending_setup ? tr("Setup Pending Verification") : tr("2FA Not Enabled")}
              </>
            )}
          </span>
        </div>
      </div>

      {/* One-time Recovery Codes Banner (shown ONLY right after confirm or regenerate) */}
      {oneTimeRecoveryCodes && oneTimeRecoveryCodes.length > 0 && (
        <div className="rounded-3xl border border-amber-300 bg-amber-50/90 p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-black text-amber-950">
                {tr("Save Your One-Time Recovery Codes Now")}
              </h2>
              <p className="mt-1 text-xs text-amber-900/80">
                {tr("Each code can be used once if you lose access to your authenticator app. These codes will NOT be shown again.")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => copyText(oneTimeRecoveryCodes.join("\n"), tr("Recovery codes"))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {tr("Copy All")}
              </button>
              <button
                type="button"
                onClick={() => downloadRecoveryCodes(oneTimeRecoveryCodes)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-950 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {tr("Download .txt")}
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {oneTimeRecoveryCodes.map((code) => (
              <div
                key={code}
                className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-center font-mono text-xs font-bold tracking-wider text-slate-900"
              >
                {code}
              </div>
            ))}
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setOneTimeRecoveryCodes(null)}
              className="text-xs font-bold text-amber-900 underline cursor-pointer"
            >
              {tr("I have saved these codes safely — dismiss")}
            </button>
          </div>
        </div>
      )}

      {/* TOTP Enrollment / Management Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-xs backdrop-blur-sm">
        <h2 className="text-base font-black text-slate-950">
          {tr("Authenticator App (TOTP)")}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {tr("Compatible with Google Authenticator, Authy, 1Password, and Microsoft Authenticator.")}
        </p>

        {statusQuery.isLoading ? (
          <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            {tr("Loading security status...")}
          </div>
        ) : !status?.enabled ? (
          <div className="mt-6 space-y-6">
            {!setupData ? (
              <form onSubmit={handleStartSetup} className="max-w-md space-y-3">
                <label className="block text-xs font-bold text-slate-800">
                  {tr("Confirm your current password to begin 2FA enrollment")}
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === "setup"}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                  >
                    {busyAction === "setup" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {tr("Set Up 2FA")}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-center">
                  <p className="text-xs font-bold text-slate-700">
                    {tr("1. Scan this QR code in your authenticator app")}
                  </p>
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={tr("Two-Factor QR Code")}
                      className="mt-3 h-48 w-48 rounded-xl border border-slate-200 bg-white p-2"
                    />
                  ) : null}
                  <p className="mt-3 text-[11px] font-medium text-slate-500">
                    {tr("Or enter this setup key manually:")}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
                    <code className="font-mono text-xs font-bold tracking-wider text-slate-900">
                      {setupData.secret}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(setupData.secret, tr("Setup key"))}
                      className="text-slate-500 hover:text-slate-900 cursor-pointer"
                      aria-label={tr("Copy setup key")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <form onSubmit={handleConfirmSetup} className="flex flex-col justify-center space-y-4">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {tr("2. Enter the 6-digit code to verify & activate")}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {tr("Two-factor authentication will remain inactive until you confirm a valid code.")}
                    </p>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    value={confirmCode}
                    onChange={(e) => setConfirmCode(e.target.value)}
                    placeholder="000000"
                    required
                    className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-lg tracking-[0.25em] text-slate-950 outline-none focus:border-slate-900"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busyAction === "confirm"}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      {busyAction === "confirm" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {tr("Verify & Enable 2FA")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSetupData(null)}
                      className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      {tr("Cancel")}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {tr("Confirmed At")}
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {status.confirmed_at ? new Date(status.confirmed_at).toLocaleString() : "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {tr("Remaining Recovery Codes")}
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {status.recovery_codes_remaining} / 8
                </p>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Regenerate Recovery Codes */}
              <form
                onSubmit={handleRegenerateCodes}
                className="space-y-3 rounded-2xl border border-slate-200/80 p-4"
              >
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-slate-700" />
                  <h3 className="text-xs font-black text-slate-900">
                    {tr("Regenerate Recovery Codes")}
                  </h3>
                </div>
                <input
                  type="password"
                  value={regenPassword}
                  onChange={(e) => setRegenPassword(e.target.value)}
                  placeholder={tr("Current password")}
                  required
                  className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900 outline-none focus:border-slate-900"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={regenCode}
                  onChange={(e) => setRegenCode(e.target.value)}
                  placeholder={tr("Current 6-digit TOTP code")}
                  required
                  className="h-9 w-full rounded-xl border border-slate-200 px-3 font-mono text-xs tracking-widest text-slate-900 outline-none focus:border-slate-900"
                />
                <button
                  type="submit"
                  disabled={busyAction === "regen"}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === "regen" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {tr("Generate New Codes")}
                </button>
              </form>

              {/* Disable 2FA */}
              <form
                onSubmit={handleDisableTwoFactor}
                className="space-y-3 rounded-2xl border border-rose-200/80 bg-rose-50/30 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-rose-700" />
                    <h3 className="text-xs font-black text-rose-900">
                      {tr("Disable Two-Factor Auth")}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDisableUseRecovery((v) => !v);
                      setDisableCode("");
                    }}
                    className="text-[11px] font-semibold text-rose-700 underline cursor-pointer"
                  >
                    {disableUseRecovery ? tr("Use TOTP") : tr("Use Recovery Code")}
                  </button>
                </div>
                <input
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  placeholder={tr("Current password")}
                  required
                  className="h-9 w-full rounded-xl border border-rose-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-rose-500"
                />
                <input
                  type="text"
                  inputMode={disableUseRecovery ? "text" : "numeric"}
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder={disableUseRecovery ? "XXXX-XXXX-XXXX" : tr("6-digit TOTP code")}
                  required
                  className="h-9 w-full rounded-xl border border-rose-200 bg-white px-3 font-mono text-xs tracking-widest text-slate-900 outline-none focus:border-rose-500"
                />
                <button
                  type="submit"
                  disabled={busyAction === "disable"}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === "disable" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {tr("Disable 2FA")}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Sanctum API Token Lifecycle Card */}
      <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-xs backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-slate-950">
              <KeyRound className="h-4 w-4 text-slate-700" />
              {tr("Personal API Tokens (Sanctum)")}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {tr("All issued tokens expire automatically after {minutes} minutes.", {
                minutes: String(tokensData?.expiration_minutes ?? 1440),
              })}
            </p>
          </div>

          {(tokensData?.tokens?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={handleRevokeOtherTokens}
              disabled={busyAction === "revoke-others"}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tr("Revoke All Others")}
            </button>
          )}
        </div>

        {newPlainToken && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
            <p className="text-xs font-bold text-emerald-950">
              {tr("New API Token Created (copy now — shown once only)")}
            </p>
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2">
              <code className="flex-1 break-all font-mono text-xs font-semibold text-slate-900">
                {newPlainToken.token}
              </code>
              <button
                type="button"
                onClick={() => copyText(newPlainToken.token, tr("API token"))}
                className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
            {newPlainToken.expires_at && (
              <p className="mt-1.5 text-[11px] text-emerald-800">
                {tr("Expires:")} {new Date(newPlainToken.expires_at).toLocaleString()}
              </p>
            )}
          </div>
        )}

        <form
          onSubmit={handleCreateToken}
          className={`mt-5 grid gap-2 ${status?.enabled ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}
        >
          <input
            type="text"
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            placeholder={tr("Token label (e.g. ERP Sync)")}
            required
            className="h-9 rounded-xl border border-slate-200 px-3 text-xs text-slate-900 outline-none focus:border-slate-900"
          />
          <input
            type="password"
            value={tokenPassword}
            onChange={(e) => setTokenPassword(e.target.value)}
            placeholder={tr("Current password")}
            required
            className="h-9 rounded-xl border border-slate-200 px-3 text-xs text-slate-900 outline-none focus:border-slate-900"
          />
          {status?.enabled && (
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={tokenTotpCode}
              onChange={(e) => setTokenTotpCode(e.target.value)}
              placeholder={tr("6-digit TOTP code")}
              required
              className="h-9 rounded-xl border border-slate-200 px-3 font-mono text-xs tracking-widest text-slate-900 outline-none focus:border-slate-900"
            />
          )}
          <button
            type="submit"
            disabled={busyAction === "create-token"}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {busyAction === "create-token" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {tr("Issue API Token")}
          </button>
        </form>

        <div className="mt-5 space-y-2">
          {(tokensData?.tokens || []).length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
              {tr("No personal API tokens are currently active for your account.")}
            </p>
          ) : (
            (tokensData?.tokens || []).map((tok) => (
              <div
                key={tok.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{tok.name}</span>
                    {tok.is_current && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        {tr("Current")}
                      </span>
                    )}
                    {tok.expired && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        {tr("Expired")}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {tr("Expires:")} {tok.expires_at ? new Date(tok.expires_at).toLocaleString() : "—"}
                    {" · "}
                    {tr("Last used:")}{" "}
                    {tok.last_used_at ? new Date(tok.last_used_at).toLocaleString() : tr("Never")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeToken(tok.id)}
                  disabled={busyAction === `revoke-${tok.id}`}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {tr("Revoke")}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
