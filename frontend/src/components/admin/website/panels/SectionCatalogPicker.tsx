"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import type {
  CatalogMetaBrand,
  CatalogMetaCategory,
  CatalogMetaProduct,
  CategoryShowcaseEntry,
} from "./SectionPreviewCard";
import { tr } from "@/lib/i18n";

const ACCENT_SWATCHES = [
  "#4F46E5",
  "#E11D48",
  "#059669",
  "#D97706",
  "#0284C7",
  "#7C3AED",
  "#111827",
  "#EA580C",
];

/** Reusable multi-select picker for Products, Categories, or Brands */
export function SectionCatalogPicker({
  entityType,
  selectedIds,
  onChange,
  categories = [],
  brands = [],
  products = [],
}: {
  entityType: "products" | "categories" | "brands";
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  categories?: CatalogMetaCategory[];
  brands?: CatalogMetaBrand[];
  products?: CatalogMetaProduct[];
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (entityType === "categories") {
      return categories
        .filter((c) => !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q))
        .map((c) => ({ id: c.id, name: c.name, meta: c.level === 0 ? tr("Main Category") : tr("Sub-category"), image: c.image }));
    }
    if (entityType === "brands") {
      return brands
        .filter((b) => !q || b.name.toLowerCase().includes(q))
        .map((b) => ({ id: b.id, name: b.name, meta: b.top ? tr("Top Brand") : tr("Brand"), image: b.logo }));
    }
    return products
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .map((p) => ({ id: p.id, name: p.name, meta: p.price_formatted, image: p.image }));
  }, [entityType, categories, brands, products, query]);

  const byId = useMemo(() => {
    const map = new Map<number, { id: number; name: string; meta: string; image?: string | null }>();
    for (const it of items) map.set(it.id, it);
    // Also index full unfiltered lists so selected chips always show their name
    if (entityType === "categories") {
      for (const c of categories) map.set(c.id, { id: c.id, name: c.name, meta: "", image: c.image });
    } else if (entityType === "brands") {
      for (const b of brands) map.set(b.id, { id: b.id, name: b.name, meta: "", image: b.logo });
    } else {
      for (const p of products) map.set(p.id, { id: p.id, name: p.name, meta: p.price_formatted, image: p.image });
    }
    return map;
  }, [items, entityType, categories, brands, products]);

  const toggleId = (id: number) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const label =
    entityType === "categories"
      ? tr("Pinned Categories")
      : entityType === "brands"
      ? tr("Pinned Brands")
      : tr("Pinned Products");

  return (
    <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
            {label} ({selectedIds.length > 0 ? `${selectedIds.length} ${tr("selected")}` : tr("Auto / Dynamic")})
          </div>
          <p className="text-[11px] text-[var(--admin-muted)]">
            {selectedIds.length === 0
              ? tr("Leave empty to auto-fill dynamically, or pick exact items to feature in your chosen order.")
              : tr("Storefront will render these exact pinned items in order.")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
            >
              {tr("Reset to Auto")}
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {open ? tr("Done Selecting") : tr("Select Items")}
          </button>
        </div>
      </div>

      {/* Selected chips */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedIds.map((id, idx) => {
            const info = byId.get(id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/80 py-1 ps-1.5 pe-2 text-[11px] font-bold text-indigo-900"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[9px] font-black text-white">
                  {idx + 1}
                </span>
                <span className="max-w-[160px] truncate">{info?.name || `#${id}`}</span>
                <button
                  type="button"
                  onClick={() => toggleId(id)}
                  className="text-indigo-500 hover:text-rose-600 cursor-pointer"
                  aria-label={tr("Remove")}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Searchable selector list */}
      {open && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("Search by name...")}
              className="h-8 w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 text-xs outline-none focus:border-indigo-500"
            />
          </div>
          <div className="grid max-h-52 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {items.slice(0, 60).map((it) => {
              const checked = selectedIds.includes(it.id);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => toggleId(it.id)}
                  className={`flex items-center gap-2 rounded-lg border p-2 text-start text-[11px] transition cursor-pointer ${
                    checked
                      ? "border-indigo-500 bg-indigo-50 text-indigo-950"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                  }`}
                >
                  <div className="h-8 w-8 shrink-0 overflow-hidden rounded-md bg-slate-100">
                    {it.image ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={it.image} alt={it.name} className="h-full w-full object-contain p-0.5" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[9px] font-bold text-slate-400">
                        #{it.id}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{it.name}</div>
                    {it.meta && <div className="truncate text-[10px] text-slate-500">{it.meta}</div>}
                  </div>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                      checked ? "bg-indigo-600 text-white" : "border border-slate-300 bg-white"
                    }`}
                  >
                    {checked && <Check className="h-2.5 w-2.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Multi-Category Product Showcase configurator: each selected category becomes its own homepage section */
export function CategoryShowcaseBuilder({
  entries,
  onChange,
  categories,
  products,
}: {
  entries: CategoryShowcaseEntry[];
  onChange: (next: CategoryShowcaseEntry[]) => void;
  categories: CatalogMetaCategory[];
  products: CatalogMetaProduct[];
}) {
  const [addingCatId, setAddingCatId] = useState<string>("");

  const addCategory = () => {
    const cid = Number(addingCatId);
    if (!cid || entries.some((e) => e.category_id === cid)) return;
    const styles: CategoryShowcaseEntry["design_style"][] = [
      "editorial_split",
      "gradient_banner",
      "bento_spotlight",
    ];
    onChange([
      ...entries,
      {
        category_id: cid,
        design_style: styles[entries.length % styles.length],
        accent_color: ACCENT_SWATCHES[entries.length % ACCENT_SWATCHES.length],
        banner_image: "",
        tagline: "",
        product_limit: 8,
        selected_product_ids: [],
      },
    ]);
    setAddingCatId("");
  };

  const updateEntry = (idx: number, patch: Partial<CategoryShowcaseEntry>) => {
    const next = [...entries];
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  };

  const moveEntry = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= entries.length) return;
    const next = [...entries];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const removeEntry = (idx: number) => {
    onChange(entries.filter((_, i) => i !== idx));
  };

  const availableCategories = categories.filter(
    (c) => !entries.some((e) => e.category_id === c.id)
  );

  return (
    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/50 via-white to-fuchsia-50/40 p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" />
            {tr("Category-Wise Product Showcase Sections ({n} active)", { n: entries.length })}
          </div>
          <p className="text-[11px] text-slate-600">
            {tr("Each category you add here renders as its own dedicated, category-styled product showcase band across all 8 homepage themes.")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={addingCatId}
            onChange={(e) => setAddingCatId(e.target.value)}
            className="h-9 rounded-xl border border-indigo-200 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            <option value="">{tr("Choose category to add...")}</option>
            {availableCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.level > 0 ? `↳ ${c.name}` : c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!addingCatId}
            onClick={addCategory}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-extrabold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {tr("Add Category Section")}
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-indigo-200 bg-white/80 p-5 text-center text-xs text-slate-500">
          {tr("No categories selected yet — add 1 or more categories above to create multi-category product showcase sections.")}
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry, idx) => {
            const cat = categories.find((c) => c.id === entry.category_id);
            const catProducts = products.filter((p) => p.category_id === entry.category_id);
            const pickerProducts = catProducts.length > 0 ? catProducts : products;

            return (
              <div
                key={`${entry.category_id}-${idx}`}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-white"
                  style={{
                    background: `linear-gradient(135deg, ${entry.accent_color || "#4F46E5"}, #0f172a)`,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-extrabold">{cat?.name || `Category #${entry.category_id}`}</span>
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
                      {entry.design_style.replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveEntry(idx, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === entries.length - 1}
                      onClick={() => moveEntry(idx, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEntry(idx)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/80 hover:bg-rose-500 cursor-pointer"
                      title={tr("Remove category showcase")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-500">{tr("Design Style")}</label>
                      <select
                        value={entry.design_style}
                        onChange={(e) =>
                          updateEntry(idx, {
                            design_style: e.target.value as CategoryShowcaseEntry["design_style"],
                          })
                        }
                        className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold"
                      >
                        <option value="editorial_split">{tr("Editorial Split")}</option>
                        <option value="gradient_banner">{tr("Gradient Banner + Grid")}</option>
                        <option value="bento_spotlight">{tr("Bento Spotlight")}</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-500">{tr("Product Limit")}</label>
                      <input
                        type="number"
                        min={2}
                        max={16}
                        value={entry.product_limit}
                        onChange={(e) =>
                          updateEntry(idx, {
                            product_limit: Math.min(16, Math.max(2, Number(e.target.value) || 8)),
                          })
                        }
                        className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-500">{tr("Custom Tagline")}</label>
                      <input
                        type="text"
                        value={entry.tagline}
                        onChange={(e) => updateEntry(idx, { tagline: e.target.value })}
                        placeholder={tr("e.g. Curated flagship picks...")}
                        className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10.5px] font-bold text-slate-500">{tr("Accent Theme Color")}</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={entry.accent_color || "#4F46E5"}
                          onChange={(e) => updateEntry(idx, { accent_color: e.target.value })}
                          className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 p-0.5"
                        />
                        <div className="flex flex-wrap gap-1">
                          {ACCENT_SWATCHES.slice(0, 5).map((sw) => (
                            <button
                              key={sw}
                              type="button"
                              onClick={() => updateEntry(idx, { accent_color: sw })}
                              className="h-5 w-5 rounded-full border border-white shadow-xs cursor-pointer"
                              style={{ backgroundColor: sw }}
                              aria-label={sw}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-[200px]">
                      <input
                        type="text"
                        value={entry.banner_image}
                        onChange={(e) => updateEntry(idx, { banner_image: e.target.value })}
                        placeholder={tr("Optional custom banner image URL (uses category banner if blank)")}
                        className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
                      />
                    </div>
                    <ImagePickButton
                      onSelect={(file) => updateEntry(idx, { banner_image: file.url })}
                      label={tr("Pick Banner")}
                    />
                  </div>

                  <SectionCatalogPicker
                    entityType="products"
                    selectedIds={entry.selected_product_ids || []}
                    onChange={(nextIds) => updateEntry(idx, { selected_product_ids: nextIds })}
                    products={pickerProducts}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
