"use client";

import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, Pencil, Plus, RotateCcw, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction } from "@/lib/alert";
import { notify } from "@/lib/toast";
import { tr } from "@/lib/i18n";
import type { ApiResponse } from "@/types";
import {
  translationButtonClass as btn,
  translationInputClass as input,
  translationPrimaryClass as primary,
  useRefreshTranslations,
} from "./ContentTranslationsPanel";

interface UiLanguage {
  code: string;
  name: string;
  dir: "ltr" | "rtl";
  rtl?: boolean;
}

interface UiRow {
  key: string;
  section: string;
  en: string;
  is_custom: boolean;
  is_overridden: boolean;
  defaults: Record<string, string>;
  [lang: string]: unknown;
}

interface ListResponse {
  items: UiRow[];
  languages: UiLanguage[];
  sections: string[];
  total: number;
  page: number;
  last_page: number;
  missing_counts: Record<string, number>;
}

interface ImportPreview {
  rows: Array<{
    row: number;
    key: string;
    action: "create" | "update" | "unchanged" | "error";
    values: Record<string, string>;
    errors: string[];
  }>;
  total: number;
  error_count: number;
  change_count: number;
  applied: boolean;
}

interface Draft {
  key: string;
  en: string;
  values: Record<string, string>;
}

const silent = { silentError: true };

function cell(row: Record<string, unknown>, code: string): string {
  const value = row[code];
  return typeof value === "string" ? value : "";
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-[var(--admin-card,#fff)] p-5 shadow-xl ${wide ? "max-w-4xl" : "max-w-2xl"}`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[var(--admin-ink,#0f172a)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label={tr("Close dialog")} className="rounded-lg p-1.5 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.querySelector(".admin-portal") || document.body
  );
}

export function UiTranslationsPanel() {
  const refresh = useRefreshTranslations();
  const [search, setSearch] = useState("");
  const [section, setSection] = useState("all");
  const [missing, setMissing] = useState("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ creating: boolean; key: string; section: string; values: Record<string, string> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importFile, setImportFile] = useState<{ name: string; format: "json" | "csv"; content: string } | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const query = useQuery({
    queryKey: ["admin-ui-translations", search, section, missing, page],
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<ListResponse>>("/admin/translations", {
        params: { search: search || undefined, section, missing, page, per_page: 25 },
      });
      return res.data.data;
    },
  });

  const languages: UiLanguage[] = query.data?.languages || [];
  const translatableLanguages = languages.filter((language) => language.code !== "en");

  const blankValues = () =>
    (languages.length ? languages : [{ code: "en", name: "English", dir: "ltr" as const }]).reduce<Record<string, string>>(
      (acc, language) => {
        acc[language.code] = "";
        return acc;
      },
      {}
    );

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        key: editing.key,
        section: editing.section,
        ...editing.values,
      };
      if (editing.creating) await apiClient.post("/admin/translations", payload, silent as object);
      else await apiClient.put("/admin/translations", payload, silent as object);
      notify.success(tr("Translation saved successfully."));
      setEditing(null);
      await refresh();
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const reset = async (row: UiRow) => {
    const ok = await confirmAction({
      title: tr("Reset this translation to default?"),
      text: row.key,
      confirmButtonText: tr("Reset"),
    });
    if (!ok) return;
    try {
      await apiClient.post("/admin/translations/reset", { key: row.key }, silent as object);
      notify.success(tr("Translation reset to default."));
      await refresh();
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    }
  };

  const remove = async (row: UiRow) => {
    const ok = await confirmAction({
      title: tr("Delete this custom translation?"),
      text: row.key,
      confirmButtonText: tr("Delete"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete("/admin/translations", { data: { key: row.key }, silentError: true } as object);
      notify.success(tr("Translation deleted successfully."));
      await refresh();
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    }
  };

  const exportFile = async (format: "json" | "csv") => {
    try {
      const res = await apiClient.get<Blob>("/admin/translations/export", {
        params: { format, section },
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `translations.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    }
  };

  const selectImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const format = file.name.toLowerCase().endsWith(".csv") ? "csv" : file.name.toLowerCase().endsWith(".json") ? "json" : null;
    if (!format) {
      notify.error(tr("Choose a JSON or CSV file."));
      return;
    }
    setBusy(true);
    try {
      const content = await file.text();
      const res = await apiClient.post<ApiResponse<ImportPreview>>(
        "/admin/translations/import",
        { format, content, apply: false },
        silent as object
      );
      setImportFile({ name: file.name, format, content });
      setPreview(res.data.data);
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const applyImport = async () => {
    if (!importFile || !preview || preview.error_count > 0) return;
    setBusy(true);
    try {
      await apiClient.post(
        "/admin/translations/import",
        { format: importFile.format, content: importFile.content, apply: true },
        silent as object
      );
      setImportFile(null);
      setPreview(null);
      notify.success(tr("Translations imported successfully."));
      await refresh();
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const generateDrafts = async (rows: Array<Record<string, unknown>>, single = false) => {
    const items = rows
      .map((row) => ({
        key: cell(row, "key") || cell(row, "en"),
        en: cell(row, "en"),
        languages: translatableLanguages.filter((language) => !cell(row, language.code).trim()).map((language) => language.code),
      }))
      .filter((row) => row.en.trim() && row.languages.length && row.key)
      .slice(0, 20);
    if (!items.length) {
      notify.info(tr("There are no missing translations to generate."));
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.post<ApiResponse<{ drafts: Array<{ key: string; [lang: string]: string }> }>>(
        "/admin/translations/drafts",
        { items },
        { silentError: true, timeout: 120000 } as object
      );
      const generated = res.data.data.drafts;
      if (single) {
        const draft = generated[0];
        if (draft) {
          setEditing((prev) => {
            if (!prev) return prev;
            const nextValues = { ...prev.values };
            for (const language of translatableLanguages) {
              if (typeof draft[language.code] === "string" && draft[language.code]) {
                nextValues[language.code] = draft[language.code];
              }
            }
            return { ...prev, values: nextValues };
          });
        }
      } else {
        setDrafts(
          generated.map((draft) => ({
            key: draft.key,
            en: items.find((item) => item.key === draft.key)?.en || "",
            values: translatableLanguages.reduce<Record<string, string>>((acc, language) => {
              if (typeof draft[language.code] === "string") acc[language.code] = draft[language.code];
              return acc;
            }, {}),
          }))
        );
      }
      notify.info(tr("Translation drafts generated. Review them before saving."));
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const saveDrafts = async () => {
    if (!drafts) return;
    setSaving(true);
    try {
      const content = JSON.stringify(
        drafts.map((draft) => ({
          key: draft.key,
          ...draft.values,
        }))
      );
      await apiClient.post("/admin/translations/import", { format: "json", content, apply: true }, silent as object);
      setDrafts(null);
      notify.success(tr("Translation saved successfully."));
      await refresh();
    } catch (error) {
      notify.error(getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const data = query.data;
  const languageNames = languages.map((language) => language.name).join(", ") || "English";

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--admin-line,#e2e8f0)] bg-[var(--admin-card,#fff)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--admin-ink,#0f172a)]">{tr("UI Translations")}</h2>
          <p className="text-xs text-slate-500">
            {tr("Edit interface text in {languages}. Saved changes apply immediately.", { languages: languageNames })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={busy || !data} onClick={() => void generateDrafts(data?.items || [])}>
            <Sparkles className="h-3.5 w-3.5" />
            {tr("Generate missing drafts")}
          </button>
          <button type="button" className={btn} onClick={() => void exportFile("json")}>
            <Download className="h-3.5 w-3.5" />
            {tr("Export JSON")}
          </button>
          <button type="button" className={btn} onClick={() => void exportFile("csv")}>
            <Download className="h-3.5 w-3.5" />
            {tr("Export CSV")}
          </button>
          <button type="button" className={btn} disabled={busy} onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            {tr("Import")}
          </button>
          <input ref={fileRef} type="file" accept=".json,.csv,application/json,text/csv" className="hidden" onChange={(e) => void selectImport(e)} />
          <button
            type="button"
            className={primary}
            onClick={() => setEditing({ creating: true, key: "", section: "custom", values: blankValues() })}
          >
            <Plus className="h-3.5 w-3.5" />
            {tr("Add translation")}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Search translations")}
            aria-label={tr("Search translations")}
            className={`${input} ps-9`}
          />
        </div>
        <select
          aria-label={tr("Section")}
          value={section}
          onChange={(e) => {
            setSection(e.target.value);
            setPage(1);
          }}
          className={`${input} !w-auto`}
        >
          <option value="all">{tr("All sections")}</option>
          {(data?.sections || []).map((value) => (
            <option key={value} value={value}>{tr(value.charAt(0).toUpperCase() + value.slice(1))}</option>
          ))}
        </select>
        <select
          aria-label={tr("Translation status")}
          value={missing}
          onChange={(e) => {
            setMissing(e.target.value);
            setPage(1);
          }}
          className={`${input} !w-auto`}
        >
          <option value="all">{tr("All translations")}</option>
          <option value="any">{tr("Missing translations")}</option>
          {languages.map((language) => (
            <option key={language.code} value={language.code}>
              {tr("Missing {language}", { language: language.name })}
            </option>
          ))}
          <option value="overridden">{tr("Edited translations")}</option>
          <option value="custom">{tr("Custom keys")}</option>
        </select>
      </div>

      {query.isLoading ? (
        <p className="py-10 text-center text-sm text-slate-500">{tr("Loading translations...")}</p>
      ) : query.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {getApiErrorMessage(query.error)}
          <button type="button" className={`${btn} ms-3`} onClick={() => void query.refetch()}>{tr("Retry")}</button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--admin-line,#e2e8f0)]">
          <table className="w-full min-w-[850px] text-start text-sm">
            <thead className="bg-[var(--admin-bg,#f8fafc)] text-xs text-slate-600">
              <tr>
                <th className="w-1/5 px-3 py-3 text-start font-semibold">{tr("Key")}</th>
                {languages.map((language) => (
                  <th key={language.code} className="px-3 py-3 text-start font-semibold">{language.name}</th>
                ))}
                <th className="w-28 px-3 py-3 text-end font-semibold">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line,#e2e8f0)]">
              {data?.items.map((row) => (
                <tr key={row.key} className="align-top">
                  <td className="px-3 py-3">
                    <div className="line-clamp-3 break-words font-mono text-xs text-slate-600" dir="ltr">{row.key}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{row.section}</span>
                      {row.is_overridden && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">{tr("Edited")}</span>}
                    </div>
                  </td>
                  {languages.map((language) => (
                    <td key={language.code} dir={language.dir} className="break-words px-3 py-3 text-start">
                      {cell(row, language.code) || <span className="text-xs italic text-red-500">{tr("Missing")}</span>}
                    </td>
                  ))}
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        className="rounded-lg p-2 hover:bg-slate-100 cursor-pointer"
                        aria-label={tr("Edit translation")}
                        title={tr("Edit translation")}
                        onClick={() =>
                          setEditing({
                            creating: false,
                            key: row.key,
                            section: row.section,
                            values: languages.reduce<Record<string, string>>((acc, language) => {
                              acc[language.code] = cell(row, language.code);
                              return acc;
                            }, {}),
                          })
                        }
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {row.is_overridden && (
                        <button
                          type="button"
                          className="rounded-lg p-2 hover:bg-slate-100 cursor-pointer"
                          aria-label={tr("Reset to default")}
                          title={tr("Reset to default")}
                          onClick={() => void reset(row)}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                      {row.is_custom && (
                        <button
                          type="button"
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label={tr("Delete translation")}
                          title={tr("Delete translation")}
                          onClick={() => void remove(row)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={languages.length + 2} className="px-3 py-10 text-center text-slate-500">{tr("No translations found.")}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            {tr("{total} translations", { total: data.total })} · {tr("Page {page} of {pages}", { page: data.page, pages: data.last_page })}
          </span>
          <div className="flex gap-2">
            <button type="button" className={btn} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{tr("Previous")}</button>
            <button type="button" className={btn} disabled={page >= data.last_page} onClick={() => setPage((p) => p + 1)}>{tr("Next")}</button>
          </div>
        </div>
      )}

      {editing && (
        <Modal title={editing.creating ? tr("Add translation") : tr("Edit translation")} onClose={() => !saving && setEditing(null)}>
          <form onSubmit={(e) => void save(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">{tr("Key")}</span>
                <input
                  required
                  dir="ltr"
                  disabled={!editing.creating}
                  className={input}
                  value={editing.key}
                  onChange={(e) => setEditing({ ...editing, key: e.target.value })}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">{tr("Section")}</span>
                <input
                  dir="ltr"
                  pattern="[a-zA-Z0-9_-]+"
                  className={input}
                  value={editing.section}
                  onChange={(e) => setEditing({ ...editing, section: e.target.value })}
                />
              </label>
            </div>
            {languages.map((language) => (
              <label key={language.code} className="block space-y-1">
                <span className="text-xs font-semibold">{language.name}</span>
                <textarea
                  required={editing.creating && language.code === "en"}
                  dir={language.dir}
                  rows={3}
                  className={input}
                  value={editing.values[language.code] ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, values: { ...editing.values, [language.code]: e.target.value } })
                  }
                />
              </label>
            ))}
            <p className="text-xs text-slate-500">{tr("Keep placeholders such as {placeholder} unchanged in every language.", { placeholder: "{name}" })}</p>
            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                className={btn}
                disabled={
                  busy ||
                  saving ||
                  !(editing.values.en || "").trim() ||
                  translatableLanguages.every((language) => (editing.values[language.code] || "").trim())
                }
                onClick={() => void generateDrafts([{ ...editing.values, key: editing.key || editing.values.en || "" }], true)}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {tr("Generate draft")}
              </button>
              <div className="flex gap-2">
                <button type="button" className={btn} disabled={saving} onClick={() => setEditing(null)}>{tr("Cancel")}</button>
                <button type="submit" className={primary} disabled={saving}>{saving ? tr("Saving...") : tr("Save")}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {preview && importFile && (
        <Modal wide title={tr("Import preview")} onClose={() => {
          if (!busy) {
            setPreview(null);
            setImportFile(null);
          }
        }}>
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              <span dir="ltr" className="font-semibold">{importFile.name}</span> ·{" "}
              {tr("{total} rows, {changes} changes, {errors} errors", {
                total: preview.total,
                changes: preview.change_count,
                errors: preview.error_count,
              })}
            </p>
            <p className="text-xs text-slate-500">{tr("Empty cells keep the existing translations.")}</p>
            <div className="max-h-[50vh] overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 text-start">{tr("Key")}</th>
                    <th className="px-3 py-2 text-start">{tr("Action")}</th>
                    <th className="px-3 py-2 text-start">{tr("Changes")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.rows.filter((row) => row.action !== "unchanged").slice(0, 200).map((row) => (
                    <tr key={row.row}>
                      <td className="break-words px-3 py-2 font-mono" dir="ltr">{row.key || row.row}</td>
                      <td className={`px-3 py-2 ${row.action === "error" ? "text-red-600" : ""}`}>
                        {row.action === "create" ? tr("Create") : row.action === "update" ? tr("Update") : tr("Error")}
                      </td>
                      <td className="px-3 py-2">
                        {row.errors.length
                          ? row.errors.map((error, index) => <div key={index} className="text-red-600">{error}</div>)
                          : languages.filter((language) => row.values[language.code] !== undefined).map((language) => (
                              <div key={language.code}>
                                <span className="font-semibold">{language.name}: </span>
                                <span dir={language.dir}>{row.values[language.code]}</span>
                              </div>
                            ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={btn} disabled={busy} onClick={() => {
                setPreview(null);
                setImportFile(null);
              }}>{tr("Cancel")}</button>
              <button
                type="button"
                className={primary}
                disabled={busy || preview.error_count > 0 || preview.change_count === 0}
                onClick={() => void applyImport()}
              >
                {tr("Apply import")}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {drafts && (
        <Modal wide title={tr("Review translation drafts")} onClose={() => !saving && setDrafts(null)}>
          <div className="space-y-4">
            {drafts.map((draft, index) => (
              <div key={draft.key} className="space-y-2 rounded-xl border border-slate-200 p-3">
                <div className="text-sm font-semibold">{draft.en}</div>
                <div className="grid gap-2 md:grid-cols-2">
                  {translatableLanguages.filter((language) => draft.values[language.code] !== undefined).map((language) => (
                    <label key={language.code} className="block space-y-1">
                      <span className="text-xs font-semibold">{language.name}</span>
                      <textarea
                        dir={language.dir}
                        rows={2}
                        className={input}
                        value={draft.values[language.code] || ""}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev?.map((item, i) =>
                              i === index
                                ? { ...item, values: { ...item.values, [language.code]: e.target.value } }
                                : item
                            ) || null
                          )
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <button type="button" className={btn} disabled={saving} onClick={() => setDrafts(null)}>{tr("Cancel")}</button>
              <button type="button" className={primary} disabled={saving} onClick={() => void saveDrafts()}>{tr("Save drafts")}</button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
