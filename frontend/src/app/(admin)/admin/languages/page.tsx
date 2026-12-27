"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Info, Languages, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { Input } from "@/components/ui/primitives";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { UiTranslationsPanel } from "@/components/admin/translations/UiTranslationsPanel";
import { ContentTranslationsPanel, useRefreshTranslations } from "@/components/admin/translations/ContentTranslationsPanel";
import { tr } from "@/lib/i18n";

interface LangRow {
  id: number;
  name: string;
  code: string;
  rtl: number | boolean;
  status: number;
}

interface SettingsLite {
  settings?: Record<string, string>;
}

interface FormState {
  id: number | null;
  name: string;
  code: string;
  rtl: boolean;
  active: boolean;
}

type StatusFilter = "all" | "active" | "inactive";

const CORE_LANGUAGES = ["en", "bd", "sa"];
const isCoreLanguage = (l: { code: string }) => CORE_LANGUAGES.includes(l.code.toLowerCase());
const AVATAR_TONES = [
  "var(--admin-accent-strong)",
  "var(--admin-warning)",
  "var(--admin-success)",
  "var(--admin-danger)",
  "var(--admin-dark)",
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts[0]?.[0] || "") + (parts[1]?.[0] || "");
  return (letters || name.slice(0, 2) || "?").toUpperCase();
}

function toneFor(name: string) {
  const sum = Array.from(name).reduce((n, ch) => n + ch.charCodeAt(0), 0);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function LanguagesTableSkeleton() {
  return (
    <div className="admin-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
      <div className="flex items-center gap-4 border-b border-[var(--admin-line)] px-5 py-4">
        <div className="h-3.5 w-32 animate-pulse rounded bg-[var(--admin-line)]" />
        <div className="h-3.5 w-14 animate-pulse rounded bg-[var(--admin-line)]" />
        <div className="h-3.5 w-20 animate-pulse rounded bg-[var(--admin-line)]" />
        <div className="h-3.5 w-16 animate-pulse rounded bg-[var(--admin-line)]" />
        <div className="ms-auto h-3.5 w-20 animate-pulse rounded bg-[var(--admin-line)]" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-[var(--admin-line)] px-5 py-4 last:border-b-0">
          <div className="flex flex-1 items-center gap-3">
            <div className="h-9 w-9 animate-pulse rounded-xl bg-[var(--admin-line)]" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--admin-line)]" />
              <div className="h-2.5 w-16 animate-pulse rounded bg-[var(--admin-line)]" />
            </div>
          </div>
          <div className="h-6 w-12 animate-pulse rounded-md bg-[var(--admin-line)]" />
          <div className="h-5 w-16 animate-pulse rounded-full bg-[var(--admin-line)]" />
          <div className="h-5 w-16 animate-pulse rounded-full bg-[var(--admin-line)]" />
          <div className="ms-auto flex gap-1.5">
            <div className="h-8 w-8 animate-pulse rounded-lg bg-[var(--admin-line)]" />
            <div className="h-8 w-8 animate-pulse rounded-lg bg-[var(--admin-line)]" />
            <div className="h-8 w-8 animate-pulse rounded-lg bg-[var(--admin-line)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function AdminLanguageManagement() {
  const qc = useQueryClient();
  const refreshTranslations = useRefreshTranslations();

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>({ id: null, name: "", code: "", rtl: false, active: true });
  const [originalRtl, setOriginalRtl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const languagesQuery = useQuery({
    queryKey: ["admin-languages"],
    queryFn: async () => (await apiClient.get<ApiResponse<LangRow[]>>("/admin/languages")).data.data || [],
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });
  const languages = languagesQuery.data || [];

  const settingsQuery = useQuery({
    queryKey: ["admin-settings-languages"],
    queryFn: async () => (await apiClient.get<ApiResponse<SettingsLite>>("/admin/settings")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    retry: false,
  });

  const defaultCode = (settingsQuery.data?.settings?.DEFAULT_LANGUAGE || "en").toLowerCase();
  const isDefault = (l: LangRow) => l.code.toLowerCase() === defaultCode;

  const summary = useMemo(() => {
    const active = languages.filter((l) => Boolean(l.status)).length;
    const rtl = languages.filter((l) => Boolean(l.rtl)).length;
    const def = languages.find((l) => isDefault(l));
    return {
      active,
      rtl,
      ltr: languages.length - rtl,
      defaultName: def?.name || defaultCode.toUpperCase(),
    };
  }, [languages, defaultCode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return languages.filter((l) => {
      const matchesQuery = !q || l.name.toLowerCase().includes(q) || l.code.toLowerCase().includes(q);
      const active = Boolean(l.status);
      const matchesFilter = filter === "all" || (filter === "active" ? active : !active);
      return matchesQuery && matchesFilter;
    });
  }, [languages, query, filter]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) setModalOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [modalOpen, saving]);

  const updateRowCache = (id: number, patch: Partial<LangRow>) => {
    qc.setQueryData<LangRow[]>(["admin-languages"], (prev) =>
      (prev || []).map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const openCreate = () => {
    setForm({ id: null, name: "", code: "", rtl: false, active: true });
    setOriginalRtl(false);
    setModalOpen(true);
  };

  const openEdit = (l: LangRow) => {
    setForm({ id: l.id, name: l.name, code: l.code, rtl: Boolean(l.rtl), active: Boolean(l.status) });
    setOriginalRtl(Boolean(l.rtl));
    setModalOpen(true);
  };

  const syncActive = async (id: number, wantActive: boolean, currentActive: boolean) => {
    if (wantActive === currentActive) return;
    const res = await apiClient.post<ApiResponse<LangRow>>(
      `/admin/languages/${id}/toggle`,
      {},
      { silentError: true } as object
    );
    updateRowCache(id, { status: res.data.data?.status ?? (wantActive ? 1 : 0) });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const code = form.code.trim().toLowerCase();
    if (!name || !code) {
      notifyError(tr("Enter a language name and an ISO code."), tr("Missing information"));
      return;
    }
    const duplicate = languages.some(
      (row) => row.code.toLowerCase() === code && row.id !== form.id
    );
    if (duplicate) {
      notifyError(tr("A language with code “{code}” already exists.", { code: code }), tr("Duplicate code"));
      return;
    }
    const isEdit = form.id !== null;
    const rtlChanged = isEdit && form.rtl !== originalRtl;
    const ok = await confirmAction({
      title: isEdit ? tr("Save changes to {name}?", { name: name }) : tr("Add language \"{name}\"?", { name: name }),
      text: isEdit
        ? rtlChanged
          ? tr("Details will be updated and text direction will switch to {LTR}.", { LTR: form.rtl ? "RTL" : "LTR" })
          : tr("Language details for \"{name}\" ({code}) will be updated.", { name: name, code: code })
        : tr("\"{name}\" ({code}) will be added to the available languages.", { name: name, code: code }),
      confirmButtonText: isEdit ? tr("Save changes") : tr("Add language"),
      icon: "question",
    });
    if (!ok) return;
    if (form.id !== null && !form.active) {
      const current = languages.find((row) => row.id === form.id);
      if (current && isDefault(current)) {
        notifyError(
          tr("The default language cannot be disabled. Set another language as default first."),
          tr("Cannot disable default language")
        );
        return;
      }
    }

    setSaving(true);
    try {
      if (form.id === null) {
        const res = await apiClient.post<ApiResponse<LangRow>>(
          "/admin/languages",
          { name, code, rtl: form.rtl },
          { silentError: true } as object
        );
        const created = res.data.data;
        if (created) {
          qc.setQueryData<LangRow[]>(["admin-languages"], (prev) => [
            created,
            ...(prev || []).filter((row) => row.id !== created.id),
          ]);
          if (!form.active && created.status) {
            await syncActive(created.id, false, true);
          }
        }
        qc.invalidateQueries({ queryKey: ["admin-languages"] });
        notifySuccess(res.data.message || tr("Language added."));
      } else {
        const current = languages.find((row) => row.id === form.id);
        const res = await apiClient.put<ApiResponse<LangRow>>(
          `/admin/languages/${form.id}`,
          { name, code, rtl: form.rtl },
          { silentError: true } as object
        );
        const updated = res.data.data;
        updateRowCache(form.id, {
          name: updated?.name ?? name,
          code: updated?.code ?? code,
          rtl: updated?.rtl ?? (form.rtl ? 1 : 0),
        });
        if (current && Boolean(current.status) !== form.active) {
          await syncActive(form.id, form.active, Boolean(current.status));
        }
        qc.invalidateQueries({ queryKey: ["admin-languages"] });
        notifySuccess(res.data.message || tr("Language updated."));
      }
      setModalOpen(false);
      void refreshTranslations();
    } catch (err) {
      qc.invalidateQueries({ queryKey: ["admin-languages"] });
      notifyError(
        getApiErrorMessage(err),
        form.id === null ? tr("Could not add language") : tr("Could not update language")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (l: LangRow) => {
    const enabling = !l.status;
    if (!enabling && isDefault(l)) {
      notifyError(
        tr("The default language cannot be disabled. Set another language as default first."),
        tr("Cannot disable default language")
      );
      return;
    }
    const ok = await confirmAction({
      title: enabling ? tr("Enable {name}?", { name: l.name }) : tr("Disable {name}?", { name: l.name }),
      text: enabling
        ? tr("Users will be able to select this language in the storefront and admin panel.")
        : tr("Users will no longer be able to select this language."),
      confirmButtonText: enabling ? tr("Enable") : tr("Disable"),
      icon: "question",
      danger: !enabling,
    });
    if (!ok) return;
    setBusyId(l.id);
    try {
      const res = await apiClient.post<ApiResponse<LangRow>>(
        `/admin/languages/${l.id}/toggle`,
        {},
        { silentError: true } as object
      );
      const next = res.data.data;
      updateRowCache(l.id, { status: next?.status ?? (enabling ? 1 : 0) });
      qc.invalidateQueries({ queryKey: ["admin-languages"] });
      void refreshTranslations();
      notifySuccess(enabling ? tr("{name} enabled.", { name: l.name }) : tr("{name} disabled.", { name: l.name }));
    } catch (err) {
      notifyError(getApiErrorMessage(err), tr("Could not update status"));
    } finally {
      setBusyId(null);
    }
  };

  const handleSetDefault = async (l: LangRow) => {
    if (isDefault(l)) {
      notifyError(tr("{name} is already the default language.", { name: l.name }), tr("Already default"));
      return;
    }
    const ok = await confirmAction({
      title: tr("Set {name} as default?", { name: l.name }),
      text: tr("New visitors and fallback texts will use this language."),
      confirmButtonText: tr("Set as default"),
      icon: "question",
    });
    if (!ok) return;
    setBusyId(l.id);
    try {
      const res = await apiClient.put<ApiResponse<null>>(
        "/admin/settings",
        { settings: { DEFAULT_LANGUAGE: l.code } },
        { silentError: true } as object
      );
      qc.setQueryData<SettingsLite>(["admin-settings-languages"], (prev) => ({
        ...(prev || {}),
        settings: { ...(prev?.settings || {}), DEFAULT_LANGUAGE: l.code },
      }));
      qc.invalidateQueries({ queryKey: ["admin-settings-languages"] });
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
      void refreshTranslations();
      notifySuccess(res.data.message || tr("{name} is now the default language.", { name: l.name }));
    } catch (err) {
      notifyError(getApiErrorMessage(err), tr("Could not set default language"));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (l: LangRow) => {
    if (isDefault(l)) {
      notifyError(tr("The default language cannot be deleted. Set another language as default first."), tr("Cannot delete default language"));
      return;
    }
    if (isCoreLanguage(l)) {
      notifyError(tr("{name} is a core system language and cannot be deleted.", { name: l.name }), tr("Cannot delete core language"));
      return;
    }
    const ok = await confirmAction({
      title: tr("Delete {name}?", { name: l.name }),
      text: tr("This action cannot be undone."),
      confirmButtonText: tr("Delete"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setBusyId(l.id);
    try {
      const res = await apiClient.delete<ApiResponse<null>>(
        `/admin/languages/${l.id}`,
        { silentError: true } as object
      );
      qc.setQueryData<LangRow[]>(["admin-languages"], (prev) => (prev || []).filter((row) => row.id !== l.id));
      qc.invalidateQueries({ queryKey: ["admin-languages"] });
      notifySuccess(res.data.message || tr("Language deleted."));
    } catch (err) {
      notifyError(getApiErrorMessage(err), tr("Could not delete language"));
    } finally {
      setBusyId(null);
    }
  };

  const cards = [
    { label: tr("Active"), value: summary.active, hint: tr("Enabled languages"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
    { label: tr("Default"), value: summary.defaultName, hint: tr("Fallback language"), tone: "#d97706", bg: "rgba(217, 119, 6, 0.08)", border: "rgba(217, 119, 6, 0.26)" },
    { label: "LTR", value: summary.ltr, hint: tr("Left to right"), tone: "#0284c7", bg: "rgba(2, 132, 199, 0.07)", border: "rgba(2, 132, 199, 0.24)" },
    { label: "RTL", value: summary.rtl, hint: tr("Right to left"), tone: "#7c3aed", bg: "rgba(124, 58, 237, 0.07)", border: "rgba(124, 58, 237, 0.24)" },
  ];

  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title={tr("Languages & RTL Configuration")}
        subtitle={tr("Manage the languages available in the storefront and admin panel, and control right-to-left (RTL) direction.")}
        badge={languages.length}
        actions={
          <button type="button" onClick={openCreate} className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold">
            <Plus className="h-3.5 w-3.5" />
            {tr("Add language")}</button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="admin-card admin-follow relative overflow-hidden rounded-2xl border px-4 py-3.5 shadow-[var(--admin-shadow)]"
            style={{
              background: `linear-gradient(145deg, ${card.bg} 0%, var(--admin-card) 72%)`,
              borderColor: card.border,
            }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -top-6 -end-6 h-20 w-20 rounded-full opacity-20 blur-2xl"
              style={{ background: card.tone }}
            />
            <div className="relative flex items-start gap-3">
              <span
                aria-hidden
                className="mt-0.5 h-10 w-1 shrink-0 rounded-full"
                style={{ background: card.tone }}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: card.tone }}>
                  {card.label}
                </div>
                <div className="mt-1 truncate text-2xl font-black text-[var(--admin-ink)]">{card.value}</div>
                <div className="mt-0.5 text-xs text-[var(--admin-muted)]">{card.hint}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("Search by name or code")}
            aria-label={tr("Search languages")}
            className="h-11 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-4 text-sm text-[var(--admin-ink)] outline-none"
          />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Filter languages")}>
          {(["all", "active", "inactive"] as StatusFilter[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${
                filter === id
                  ? "border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                  : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)]"
              }`}
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      {languagesQuery.isLoading ? (
        <LanguagesTableSkeleton />
      ) : languagesQuery.isError ? (
        <div className="rounded-2xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-6 py-12 text-center">
          <h3 className="text-base font-bold text-[var(--admin-ink)]">{tr("Could not load languages")}</h3>
          <p className="mt-1 text-sm text-[var(--admin-muted)]">{getApiErrorMessage(languagesQuery.error, tr("Please try again."))}</p>
          <button type="button" onClick={() => void languagesQuery.refetch()} className="admin-accent-btn mt-4 inline-flex h-9 items-center rounded-full px-4 text-xs font-bold">
            {tr("Retry")}</button>
        </div>
      ) : languages.length === 0 ? (
        <div className="admin-card admin-follow rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] px-6 py-14 text-center">
          <Languages className="mx-auto h-6 w-6 text-[var(--admin-muted)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--admin-ink)]">{tr("No languages yet")}</h3>
          <p className="mt-1 text-sm text-[var(--admin-muted)]">{tr("Add your first language to make the storefront available in more locales.")}</p>
          <button type="button" onClick={openCreate} className="admin-accent-btn mt-4 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold">
            <Plus className="h-3.5 w-3.5" />
            {tr("Add language")}</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="admin-card admin-follow rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] px-6 py-12 text-center">
          <h3 className="text-base font-bold text-[var(--admin-ink)]">{tr("No search results")}</h3>
          <p className="mt-1 text-sm text-[var(--admin-muted)]">{tr("No language matches “")}{query.trim() || filter}”.</p>
        </div>
      ) : (
        <section className="admin-card admin-table-card admin-follow overflow-hidden rounded-2xl border border-sky-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/40 text-[11px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
                  <th scope="col" className="px-5 py-3 text-start font-semibold">{tr("Language")}</th>
                  <th scope="col" className="px-3 py-3 text-start font-semibold">{tr("Code")}</th>
                  <th scope="col" className="px-3 py-3 text-start font-semibold">{tr("Default")}</th>
                  <th scope="col" className="px-3 py-3 text-start font-semibold">{tr("Status")}</th>
                  <th scope="col" className="px-5 py-3 text-end font-semibold">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {filtered.map((l) => {
                  const active = Boolean(l.status);
                  const busy = busyId === l.id;
                  const core = isCoreLanguage(l);
                  const locked = core || isDefault(l);
                  return (
                    <tr key={l.id} className="transition-colors hover:bg-[var(--admin-bg)]/40">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                            style={{ background: toneFor(l.name) }}
                          >
                            {initials(l.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[var(--admin-ink)]">{l.name}</div>
                            <div className="text-[11px] text-[var(--admin-muted)]">
                              {l.rtl ? tr("Right-to-left (RTL)") : tr("Left-to-right (LTR)")}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="admin-mono inline-flex rounded-md border border-[var(--admin-accent-strong)]/30 bg-[var(--admin-accent-soft)] px-2 py-0.5 text-xs font-semibold uppercase text-[var(--admin-accent-strong)]">
                          {l.code}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        {isDefault(l) ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--admin-warning)]">
                            <Star className="h-3 w-3 fill-current" />
                            {tr("Default")}</span>
                        ) : (
                          <span className="text-xs text-[var(--admin-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={active}
                          aria-label={active ? tr("Disable {name}", { name: l.name }) : tr("Enable {name}", { name: l.name })}
                          disabled={busy || core}
                          title={core ? tr("Core system languages cannot be disabled") : active ? tr("Click to disable") : tr("Click to enable")}
                          onClick={() => void handleToggle(l)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                            active ? "bg-[var(--admin-success)]" : "bg-[var(--admin-line)]"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                              active ? "translate-x-[18px] rtl:-translate-x-[18px]" : "translate-x-[3px] rtl:-translate-x-[3px]"
                            }`}
                          />
                        </button>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSetDefault(l)}
                            disabled={busy || isDefault(l)}
                            title={isDefault(l) ? tr("Default language") : tr("Set as default")}
                            aria-label={isDefault(l) ? tr("{name} is the default language", { name: l.name }) : tr("Set {name} as default", { name: l.name })}
                            className="admin-action admin-action-star"
                          >
                            <Star className={`h-3.5 w-3.5 ${isDefault(l) ? "fill-current" : ""}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(l)}
                            disabled={busy || core}
                            title={core ? tr("Core system languages cannot be edited") : tr("Edit language")}
                            aria-label={tr("Edit {name}", { name: l.name })}
                            className="admin-action admin-action-edit disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(l)}
                            disabled={busy || locked}
                            title={
                              core
                                ? tr("Core system languages cannot be deleted")
                                : isDefault(l)
                                  ? tr("The default language cannot be deleted")
                                  : tr("Delete language")
                            }
                            aria-label={tr("Delete {name}", { name: l.name })}
                            className="admin-action admin-action-delete disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-[var(--admin-shadow)]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
            <Info className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Configuration Guidelines")}</h2>
            <p className="text-xs text-[var(--admin-muted)]">{tr("Keep storefront locales, RTL layouts, and fallback rules consistent.")}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("ISO Language Codes")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Use unique 2-letter lowercase codes such as")}{" "}<span className="font-mono font-semibold text-[var(--admin-ink)]">en</span>, <span className="font-mono font-semibold text-[var(--admin-ink)]">bd</span>{tr(", or")}{" "}<span className="font-mono font-semibold text-[var(--admin-ink)]">sa</span>.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Default Fallback")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("The default language is used when a translation is missing. Assign another default before disabling or deleting it.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("RTL Direction")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Enable RTL for Arabic, Urdu, or Hebrew so navigation, alignment, and drawers mirror automatically.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Visibility & Core Locales")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Inactive languages stay hidden from switchers and UI translations. Core locales (")}<span className="font-mono font-semibold text-[var(--admin-ink)]">en</span>, <span className="font-mono font-semibold text-[var(--admin-ink)]">bd</span>, <span className="font-mono font-semibold text-[var(--admin-ink)]">sa</span>{tr(") cannot be disabled, edited, or deleted. New languages can be edited and deleted.")}</p>
          </div>
        </div>
      </section>

      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="language-modal-title"
            className="admin-card admin-follow w-full max-w-md rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--admin-line)] px-5 py-4">
              <div>
                <h2 id="language-modal-title" className="text-base font-bold text-[var(--admin-ink)]">
                  {form.id === null ? tr("Add language") : tr("Edit language")}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
                  {form.id === null
                    ? tr("Create a new locale for the storefront and admin panel.")
                    : tr("Update the name, ISO code, direction, or status.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                aria-label={tr("Close dialog")}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--admin-muted)] transition hover:bg-[var(--admin-line)]/60 hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Language name")}</span>
                <Input
                  required
                  autoFocus
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder={tr("e.g. French")}
                  maxLength={100}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("ISO code")}</span>
                <Input
                  required
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder={tr("e.g. fr")}
                  maxLength={10}
                  className="admin-mono"
                />
              </label>
              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Direction")}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { rtl: false, label: "LTR" },
                    { rtl: true, label: "RTL" },
                  ].map((option) => (
                    <label
                      key={option.label}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        form.rtl === option.rtl
                          ? "border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                          : "border-[var(--admin-line)] text-[var(--admin-ink)]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="direction"
                        checked={form.rtl === option.rtl}
                        onChange={() => setForm((f) => ({ ...f, rtl: option.rtl }))}
                        className="sr-only"
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--admin-line)] px-3 py-3">
                <span>
                  <span className="block text-xs font-semibold text-[var(--admin-ink)]">{tr("Active")}</span>
                  <span className="block text-[11px] text-[var(--admin-muted)]">{tr("Inactive languages stay hidden from the language switcher.")}</span>
                </span>
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                  className="h-4 w-4"
                />
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--admin-line)] pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="admin-cancel-btn inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {tr("Cancel")}</button>
                <button type="submit" disabled={saving} className="admin-accent-btn inline-flex h-9 items-center rounded-lg px-4 text-xs font-bold disabled:opacity-50">
                  {saving ? tr("Saving...") : form.id === null ? tr("Add language") : tr("Save changes")}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.querySelector(".admin-portal") || document.body
      )}
    </div>
  );
}

export default function AdminLanguagesPage() {
  const [tab, setTab] = useState<"languages" | "ui" | "content">("languages");
  const tabs = [
    { id: "languages" as const, label: tr("Languages") },
    { id: "ui" as const, label: tr("UI Translations") },
    { id: "content" as const, label: tr("Content Translations") },
  ];
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label={tr("Language management")} className="flex flex-wrap gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              tab === item.id
                ? "bg-slate-900 text-white"
                : "text-[var(--admin-ink)] hover:bg-slate-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "languages" && <AdminLanguageManagement />}
        {tab === "ui" && <UiTranslationsPanel />}
        {tab === "content" && <ContentTranslationsPanel />}
      </div>
    </div>
  );
}
