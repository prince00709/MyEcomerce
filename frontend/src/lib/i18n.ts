import * as React from "react";
import en from "@/i18n/en.json";
import bn from "@/i18n/bn.json";
import ar from "@/i18n/ar.json";

export type Dictionary = Record<string, string>;
export type TranslationValue = string | number | boolean | null | undefined;
export interface TranslationParams {
  [name: string]: TranslationValue | Record<string, string>;
  count?: number;
  plural?: Record<string, string>;
}
export type TranslateFunction = (key: string, options?: string | TranslationParams) => string;

export interface TranslationState {
  locale: string;
  defaultLocale: string;
  overrides: Record<string, Dictionary>;
  legacy: Dictionary;
}

export const catalogs: Record<string, Dictionary> = {
  en: en as Dictionary,
  bn: bn as Dictionary,
  ar: ar as Dictionary,
  bd: bn as Dictionary,
  sa: ar as Dictionary,
};

export function normalizeLocale(code?: string | null): string {
  if (!code) return "en";
  let value = code;
  try {
    value = decodeURIComponent(code);
  } catch {
    // Keep the original value when it is not encoded.
  }
  value = value.toLowerCase().replace(/_/g, "-");
  const base = value.split("-")[0];
  if (base === "bn" || base === "bd") return "bd";
  if (base === "ar" || base === "sa") return "sa";
  if (base === "en") return "en";
  return value;
}

export function htmlLanguage(code?: string | null): string {
  const locale = normalizeLocale(code);
  return locale === "bd" ? "bn" : locale === "sa" ? "ar" : locale;
}

export function intlLocale(code?: string | null): string {
  const locale = normalizeLocale(code ?? currentLocale());
  if (locale === "bd") return "bn-BD";
  if (locale === "sa") return "ar-SA";
  if (locale === "en") return "en-US";
  return locale;
}

export function languageName(code: string, fallback?: string): string {
  const locale = normalizeLocale(code);
  if (locale === "bd") return "বাংলা";
  if (locale === "sa") return "العربية";
  if (locale === "en") return "English";
  return fallback || code;
}

export function translationSlug(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function get(dict: Dictionary | undefined, key: string): string | undefined {
  if (!dict || !Object.prototype.hasOwnProperty.call(dict, key)) return undefined;
  const value = dict[key];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

const indexes = new WeakMap<Dictionary, Map<string, string>>();
function slugIndex(dict: Dictionary): Map<string, string> {
  let index = indexes.get(dict);
  if (!index) {
    index = new Map();
    for (const key of Object.keys(dict)) {
      const slug = translationSlug(key);
      if (slug && !index.has(slug)) index.set(slug, key);
    }
    indexes.set(dict, index);
  }
  return index;
}

function canonical(key: string, state: TranslationState): string {
  if (get(catalogs.en, key) !== undefined) return key;
  for (const dict of Object.values(state.overrides)) {
    if (get(dict, key) !== undefined) return key;
  }
  if (/^[a-z0-9_]+$/.test(key)) {
    for (const dict of Object.values(state.overrides)) {
      const found = slugIndex(dict).get(key);
      if (found) return found;
    }
    return slugIndex(catalogs.en).get(key) || key;
  }
  return key;
}

function legacyValue(key: string, locale: string, state: TranslationState): string | undefined {
  if (locale !== state.locale) return undefined;
  const legacy = state.legacy;
  const value =
    get(legacy, key) ??
    get(legacy, key.toLowerCase().replace(/ /g, "_").replace(/[^a-z0-9_]/g, "")) ??
    get(legacy, translationSlug(key));
  if (!value) return undefined;
  if (locale === "bd" && !/[\u0980-\u09FF]/.test(value)) return undefined;
  if (locale === "sa" && !/[\u0600-\u06FF]/.test(value)) return undefined;
  return value;
}

function selectPlural(text: string, params: TranslationParams, locale: string): string {
  let output = text;
  if (output.includes(", plural,")) {
    const start = output.search(/\{\s*\w+\s*,\s*plural\s*,/);
    if (start >= 0) {
      const header = /^\{\s*(\w+)\s*,\s*plural\s*,/.exec(output.slice(start));
      if (header) {
        let depth = 0;
        let end = -1;
        for (let i = start; i < output.length; i++) {
          if (output[i] === "{") depth++;
          if (output[i] === "}") {
            depth--;
            if (depth === 0) {
              end = i;
              break;
            }
          }
        }
        if (end > start) {
          const count = Number(params[header[1]] ?? 0);
          const body = output.slice(start + header[0].length, end);
          const forms: Record<string, string> = {};
          const re = /(=\d+|zero|one|two|few|many|other)\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
          let match: RegExpExecArray | null;
          while ((match = re.exec(body))) forms[match[1]] = match[2];
          const category = new Intl.PluralRules(intlLocale(locale)).select(count);
          const selected = forms[`=${count}`] ?? forms[category] ?? forms.other ?? "";
          output =
            output.slice(0, start) +
            selected.replace(/#/g, new Intl.NumberFormat(intlLocale(locale)).format(count)) +
            output.slice(end + 1);
        }
      }
    }
  }
  if (params.plural && typeof params.count === "number") {
    const category = new Intl.PluralRules(intlLocale(locale)).select(params.count);
    const selected = params.plural[category] ?? params.plural.other;
    if (selected && output === "") output = selected;
  }
  return output;
}

export function localizeDigits(input: string | number, locale: string = currentLocale()): string {
  const text = String(input);
  if (locale === "bd") return text.replace(/[0-9]/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
  if (locale === "sa") return text.replace(/[0-9]/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
  return text;
}

export function interpolate(text: string, params: TranslationParams | undefined, locale: string): string {
  if (!params) return text;
  const output = selectPlural(text, params, locale);
  return output.replace(/\{\{?\s*([A-Za-z0-9_]+)\s*\}?\}|:([A-Za-z_][A-Za-z0-9_]*)/g, (match, brace, colon) => {
    const name = brace || colon;
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    const value = params[name];
    if (value !== null && typeof value === "object") return match;
    if (value == null) return "";
    return typeof value === "number" ? localizeDigits(value, locale) : String(value);
  });
}

export function resolveTranslation(
  state: TranslationState,
  key: string,
  options?: string | TranslationParams
): string {
  if (typeof key !== "string" || key === "") return key;
  const trimmed = key.trim();
  const params = typeof options === "object" ? options : undefined;
  const lookup = canonical(trimmed, state);
  let result: string | undefined;

  for (const locale of Array.from(new Set([state.locale, state.defaultLocale, "en"]))) {
    result =
      get(state.overrides[locale], lookup) ??
      get(state.overrides[locale], trimmed) ??
      get(catalogs[locale], lookup);
    if (result === undefined && locale === state.locale && locale === "sa" && typeof options === "string" && options) {
      result = options;
    }
    if (result === undefined) result = legacyValue(lookup, locale, state);
    if (result !== undefined) break;
  }

  if (result === undefined) {
    if (params?.plural && typeof params.count === "number") {
      const category = new Intl.PluralRules(intlLocale(state.locale)).select(params.count);
      result = params.plural[category] ?? params.plural.other;
    }
    result ??= trimmed;
  }

  const leading = key.slice(0, key.length - key.trimStart().length);
  const trailing = key.slice(key.trimEnd().length);
  return leading + interpolate(result, params, state.locale) + trailing;
}

const initialState: TranslationState = {
  locale: "en",
  defaultLocale: "en",
  overrides: {},
  legacy: {},
};

let clientState: TranslationState = initialState;
const listeners = new Set<() => void>();

const reactCache = (React as unknown as {
  cache?: <T>(fn: () => T) => () => T;
}).cache;
const serverHolder = typeof window === "undefined" && reactCache
  ? reactCache(() => ({ state: initialState }))
  : null;

const requestStatesKey = Symbol.for("ecommerceNext.translationRequestStates");
const sharedGlobal = globalThis as unknown as Record<symbol, WeakMap<object, TranslationState> | undefined>;
const requestStates = (sharedGlobal[requestStatesKey] ??= new WeakMap<object, TranslationState>());
let requestStorage: { getStore(): object | undefined } | undefined;

function serverRequest(): object | undefined {
  if (!requestStorage) {
    const symbols = Object.getOwnPropertySymbols(globalThis);
    const symbol = symbols.find((s) => s.description?.startsWith("@next/work-async-storage@"));
    if (symbol) {
      requestStorage = (globalThis as unknown as Record<symbol, typeof requestStorage>)[symbol];
    }
  }
  return requestStorage?.getStore();
}

export function getTranslationState(): TranslationState {
  if (typeof window !== "undefined") return clientState;
  const request = serverRequest();
  if (request) {
    const state = requestStates.get(request);
    if (state) return state;
  }
  return serverHolder ? serverHolder().state : clientState;
}

export function setTranslationState(state: TranslationState): void {
  if (typeof window === "undefined") {
    const request = serverRequest();
    if (request) requestStates.set(request, state);
    if (serverHolder) serverHolder().state = state;
    else if (!request) clientState = state;
    return;
  }
  const changed =
    clientState.locale !== state.locale ||
    clientState.defaultLocale !== state.defaultLocale ||
    clientState.overrides !== state.overrides ||
    clientState.legacy !== state.legacy;
  clientState = state;
  if (changed) listeners.forEach((listener) => listener());
}

export function subscribeTranslations(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function currentLocale(): string {
  return getTranslationState().locale;
}

export const tr: TranslateFunction = (key, options) => resolveTranslation(getTranslationState(), key, options);

export function translateDynamic(value: string): string {
  return tr(value);
}

export function localizedContent(
  source: Record<string, unknown> | null | undefined,
  field: string,
  fallback = ""
): string {
  if (!source) return fallback ? tr(fallback) : "";
  const locale = currentLocale();
  const suffix = locale === "sa" ? "ar" : locale;
  const direct = source[`${field}_${suffix}`];
  if (typeof direct === "string" && direct.trim()) return direct;
  if (locale === "bd") {
    const bn = source[`${field}_bn`];
    if (typeof bn === "string" && bn.trim()) return bn;
  }
  const english = source[`${field}_en`];
  if (typeof english === "string" && english.trim()) return tr(english);
  const generic = source[field];
  if (typeof generic === "string" && generic.trim()) return tr(generic);
  return fallback ? tr(fallback) : "";
}

export function localizePair(english: unknown, arabic: unknown, bangla?: unknown): string {
  const locale = currentLocale();
  const enText = english == null ? "" : String(english);
  if (locale === "sa") {
    if (typeof arabic === "string" && arabic.trim()) return arabic;
    return tr(enText);
  }
  if (locale === "bd") {
    if (typeof bangla === "string" && bangla.trim()) return bangla;
    return tr(enText);
  }
  return tr(enText);
}

export function formatLocaleNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlLocale(), options).format(value);
}

export function formatLocaleDate(
  value: string | number | Date,
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" }
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value ?? "");
  return new Intl.DateTimeFormat(intlLocale(), options).format(date);
}
