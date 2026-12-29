"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Languages, Save, Search, Sparkles } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { tr } from "@/lib/i18n";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";

export type LangCode = "en" | "bd" | "sa";

export const TRANSLATION_LANGUAGES: Array<{ code: LangCode; name: string; dir: "ltr" | "rtl" }> = [
  { code: "en", name: "English", dir: "ltr" },
  { code: "bd", name: "বাংলা", dir: "ltr" },
  { code: "sa", name: "العربية", dir: "rtl" },
];

export interface ContentTranslationRow {
  id: string;
  section: string;
  label: string;
  field: string;
  en: string;
  bd: string;
  sa: string;
}

interface ContentResponse {
  items: ContentTranslationRow[];
  sections: string[];
  total: number;
  page: number;
  last_page: number;
}

export const translationInputClass =
  "w-full rounded-lg border border-[var(--admin-line,#e2e8f0)] bg-[var(--admin-card,#fff)] px-3 py-2 text-sm text-[var(--admin-ink,#0f172a)] outline-none focus:border-sky-500";
export const translationButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--admin-line,#e2e8f0)] bg-[var(--admin-card,#fff)] px-3 py-2 text-xs font-semibold text-[var(--admin-ink,#0f172a)] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";
export const translationPrimaryClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

const sectionLabels: Record<string, string> = {
  get products() { return tr("Products"); },
  get categories() { return tr("Categories"); },
  get pages() { return tr("CMS Pages"); },
  get top_banners() { return tr("Banners"); },
  get homepage_sections() { return tr("Homepage"); },
  get testimonials() { return tr("Testimonials"); },
  get flash_deals() { return tr("Flash Deals"); },
  get settings() { return tr("Website Settings"); },
};

export function useRefreshTranslations() {
  const qc = useQueryClient();
  const { refreshBootstrap } = useApp();
  return async () => {
    await refreshBootstrap();
    await qc.invalidateQueries();
  };
}

function ContentRow({ row, onSaved }: { row: ContentTranslationRow; onSaved: () => Promise<void> }) {
  const [values, setValues] = useState({ en: row.en, bd: row.bd, sa: row.sa });
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    setValues({ en: row.en, bd: row.bd, sa: row.sa });
  }, [row.en, row.bd, row.sa]);

  const dirty = values.en !== row.en || values.bd !== row.bd || values.sa !== row.sa;

  const save = async () => {
    const ok = await confirmAction({
      title: tr("Save translation changes?"),
      text: row.label,
      confirmButtonText: tr("Save"),
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const changes: Partial<typeof values> = {};
      for (const lang of ["en", "bd", "sa"] as LangCode[]) {
        if (values[lang] !== row[lang]) changes[lang] = values[lang];
      }
      await apiClient.put("/admin/translations/content", { id: row.id, ...changes }, { silentError: true } as object);
      void notifySuccess(tr("Content translation saved successfully."));
      await onSaved();
    } catch (error) {
      void notifyError(getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const generate = async () => {
    const languages = (["bd", "sa"] as const).filter((lang) => !values[lang].trim());
    if (!languages.length || !values.en.trim()) return;
    const ok = await confirmAction({
      title: tr("Generate translation drafts?"),
      text: row.label,
      confirmButtonText: tr("Generate draft"),
      icon: "question",
    });
    if (!ok) return;
    setGenerating(true);
    try {
      const res = await apiClient.post<ApiResponse<{ drafts: Array<Partial<ContentTranslationRow>> }>>(
        "/admin/translations/drafts",
        { items: [{ key: row.id, en: values.en, languages }] },
        { silentError: true } as object
      );
      const draft = res.data.data.drafts[0];
      if (draft) {
        setValues((prev) => ({
          ...prev,
          bd: draft.bd ?? prev.bd,
          sa: draft.sa ?? prev.sa,
        }));
      }
      void notifySuccess(tr("Translation drafts generated. Review them before saving."));
    } catch (error) {
      void notifyError(getApiErrorMessage(error));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--admin-line,#e2e8f0)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-[var(--admin-ink,#0f172a)]">{row.label}</div>
          <div className="text-xs text-slate-500">
            {tr(sectionLabels[row.section] || row.section)} · <span dir="ltr">{row.field}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(!values.bd.trim() || !values.sa.trim()) && (
            <button type="button" className={translationButtonClass} disabled={generating || saving} onClick={() => void generate()}>
              <Sparkles className="h-3.5 w-3.5" />
              {generating ? tr("Generating...") : tr("Generate draft")}
            </button>
          )}
          <button type="button" className={translationPrimaryClass} disabled={!dirty || saving || generating} onClick={() => void save()}>
            <Save className="h-3.5 w-3.5" />
            {saving ? tr("Saving...") : tr("Save")}
          </button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {TRANSLATION_LANGUAGES.map((language) => (
          <label key={language.code} className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">{language.name}</span>
            <textarea
              aria-label={`${row.label} — ${language.name}`}
              dir={language.dir}
              lang={language.code === "bd" ? "bn" : language.code === "sa" ? "ar" : "en"}
              rows={row.en.length > 120 ? 4 : 2}
              value={values[language.code]}
              onChange={(event) => setValues((prev) => ({ ...prev, [language.code]: event.target.value }))}
              className={translationInputClass}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function ContentTranslationsPanel({
  section: fixedSection,
  entityId,
  prefix,
  embedded = false,
}: {
  section?: string;
  entityId?: number;
  prefix?: string;
  embedded?: boolean;
}) {
  const [section, setSection] = useState(fixedSection || "products");
  const [search, setSearch] = useState("");
  const [missing, setMissing] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(!embedded);
  const refresh = useRefreshTranslations();

  const query = useQuery({
    queryKey: ["admin-content-translations", section, entityId, prefix, search, missing, page],
    enabled: open,
    queryFn: async () => {
      const res = await apiClient.get<ApiResponse<ContentResponse>>("/admin/translations/content", {
        params: {
          section: prefix ? "all" : section,
          entity_id: entityId,
          prefix,
          search: search || undefined,
          missing,
          page,
          per_page: 10,
        },
      });
      return res.data.data;
    },
  });

  const body = (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className={`${translationInputClass} ps-9`}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Search content")}
            aria-label={tr("Search content")}
          />
        </div>
        {!fixedSection && !prefix && (
          <select
            aria-label={tr("Section")}
            className={`${translationInputClass} !w-auto`}
            value={section}
            onChange={(e) => {
              setSection(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">{tr("All sections")}</option>
            {Object.entries(sectionLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {tr(label)}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label={tr("Translation status")}
          className={`${translationInputClass} !w-auto`}
          value={missing}
          onChange={(e) => {
            setMissing(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">{tr("All translations")}</option>
          <option value="any">{tr("Missing translations")}</option>
          <option value="bd">{tr("Missing Bangla")}</option>
          <option value="sa">{tr("Missing Arabic")}</option>
          <option value="en">{tr("Missing English")}</option>
        </select>
      </div>

      {query.isLoading ? (
        <p className="py-8 text-center text-sm text-slate-500">{tr("Loading translations...")}</p>
      ) : query.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {getApiErrorMessage(query.error)}
          <button type="button" className={`${translationButtonClass} ms-3`} onClick={() => void query.refetch()}>
            {tr("Retry")}
          </button>
        </div>
      ) : query.data?.items.length ? (
        query.data.items.map((row) => <ContentRow key={row.id} row={row} onSaved={refresh} />)
      ) : (
        <p className="py-8 text-center text-sm text-slate-500">{tr("No content translations found.")}</p>
      )}

      {query.data && query.data.last_page > 1 && (
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <span>{tr("Page {page} of {pages}", { page, pages: query.data.last_page })}</span>
          <div className="flex gap-2">
            <button type="button" className={translationButtonClass} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              {tr("Previous")}
            </button>
            <button
              type="button"
              className={translationButtonClass}
              disabled={page >= query.data.last_page}
              onClick={() => setPage((p) => p + 1)}
            >
              {tr("Next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (!embedded) {
    return (
      <section className="rounded-2xl border border-[var(--admin-line,#e2e8f0)] bg-[var(--admin-card,#fff)] p-5">
        {body}
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-[var(--admin-line,#e2e8f0)] bg-[var(--admin-card,#fff)] p-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 text-start text-sm font-bold text-[var(--admin-ink,#0f172a)] cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <Languages className="h-4 w-4" />
          {tr("Content translations (English, বাংলা, العربية)")}
        </span>
        <span className="text-xs font-semibold text-slate-500">{open ? tr("Hide") : tr("Edit")}</span>
      </button>
      {open && (
        <div className="mt-4">
          <p className="mb-3 text-xs text-slate-500">{tr("Changes in this section are saved separately for each field.")}</p>
          {body}
        </div>
      )}
    </section>
  );
}
