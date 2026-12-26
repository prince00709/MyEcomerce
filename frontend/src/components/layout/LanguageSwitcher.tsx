"use client";

import { Globe, Loader2 } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { htmlLanguage, languageName, normalizeLocale } from "@/lib/i18n";

const fallbackLanguages = [
  { id: 1, code: "bd", name: "বাংলা", rtl: false },
  { id: 2, code: "en", name: "English", rtl: false },
  { id: 3, code: "sa", name: "العربية", rtl: true },
];

export function LanguageSwitcher({
  className = "",
  variant = "default",
}: {
  className?: string;
  variant?: "default" | "dark" | "admin";
}) {
  const { bootstrap, locale, switchLocale, isSwitchingLocale, t } = useApp();
  const languages = bootstrap?.languages?.length ? bootstrap.languages : fallbackLanguages;
  const order = ["bd", "en", "sa"];
  const sorted = [...languages].sort((a, b) => {
    const ai = order.indexOf(normalizeLocale(a.code));
    const bi = order.indexOf(normalizeLocale(b.code));
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });

  const tone =
    variant === "dark"
      ? "border-white/20 bg-transparent text-white h-7"
      : variant === "admin"
        ? "admin-btn border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] h-11"
        : "border-[var(--sg-border,#e2e8f0)] bg-white text-slate-800 h-9";

  return (
    <label
      className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-bold focus-within:ring-2 focus-within:ring-slate-400 ${tone} ${className}`}
    >
      {isSwitchingLocale ? (
        <Loader2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 animate-spin" />
      ) : (
        <Globe aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      )}
      <select
        aria-label={t("Select language")}
        value={locale}
        disabled={isSwitchingLocale}
        onChange={(event) => {
          const next = event.target.value;
          if (next !== locale) void switchLocale(next);
        }}
        className="w-full min-w-0 cursor-pointer appearance-none bg-transparent pe-1 text-xs font-bold text-inherit outline-none disabled:cursor-wait"
        style={{ color: "inherit" }}
      >
        {sorted.map((language) => (
          <option
            key={language.code}
            value={normalizeLocale(language.code)}
            lang={htmlLanguage(language.code)}
            className="bg-white text-slate-900"
          >
            {languageName(language.code, language.name)}
          </option>
        ))}
      </select>
    </label>
  );
}
