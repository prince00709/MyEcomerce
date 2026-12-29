"use client";

import React, { useEffect, useMemo, useState } from "react";
import { baseCurrencyCode } from "@/lib/currency";
import { Search, Trash2, Wand2, X } from "lucide-react";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { Button, Input } from "@/components/ui/primitives";
import type { AttributeMeta, ColorMeta, VariantRow } from "./types";
import { tr } from "@/lib/i18n";

interface VariantMatrixProps {
  productName: string;
  unitPrice: string;
  colorsCatalog: ColorMeta[];
  attributesCatalog: AttributeMeta[];
  colorsActive: boolean;
  selectedColors: string[];
  selectedAttributes: number[];
  choiceOptions: Record<number, string[]>;
  variants: VariantRow[];
  onChange: (patch: {
    colors_active?: boolean;
    colors?: string[];
    choice_attributes?: number[];
    choice_options?: Record<number, string[]>;
    variants?: VariantRow[];
  }) => void;
}

function cartesian<T>(arrays: T[][]): T[][] {
  if (arrays.length === 0) return [];
  return arrays.reduce<T[][]>(
    (acc, curr) => acc.flatMap((a) => curr.map((c) => [...a, c])),
    [[]]
  );
}

export function VariantMatrix({
  productName,
  unitPrice,
  colorsCatalog,
  attributesCatalog,
  colorsActive,
  selectedColors,
  selectedAttributes,
  choiceOptions,
  variants,
  onChange,
}: VariantMatrixProps) {
  const [colorSearch, setColorSearch] = useState("");
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkQty, setBulkQty] = useState("");

  const colorNameMap = useMemo(
    () => new Map(colorsCatalog.map((c) => [c.code, c.name])),
    [colorsCatalog]
  );

  const filteredColors = useMemo(() => {
    const q = colorSearch.trim().toLowerCase();
    if (!q) return colorsCatalog;
    return colorsCatalog.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [colorsCatalog, colorSearch]);

  // Recompute combinations whenever colors or attribute values change
  useEffect(() => {
    const groups: string[][] = [];
    if (colorsActive && selectedColors.length > 0) {
      groups.push(selectedColors.map((code) => colorNameMap.get(code) || code));
    }
    for (const attrId of selectedAttributes) {
      const vals = choiceOptions[attrId] || [];
      if (vals.length > 0) {
        groups.push(vals);
      }
    }

    if (groups.length === 0) {
      if (variants.length > 0) {
        onChange({ variants: [] });
      }
      return;
    }

    const combos = cartesian(groups).map((parts) => parts.join("-"));
    const existingMap = new Map(variants.map((v) => [v.variant, v]));
    const slugPrefix = (productName || "SKU")
      .trim()
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 12)
      .toUpperCase();

    const nextVariants: VariantRow[] = combos.map((combo) => {
      const prev = existingMap.get(combo);
      if (prev) return prev;
      return {
        variant: combo,
        price: unitPrice || "0",
        sku: `${slugPrefix}-${combo.replace(/[^A-Za-z0-9]+/g, "").slice(0, 12).toUpperCase()}`,
        qty: "10",
        image: "",
      };
    });

    const same =
      nextVariants.length === variants.length &&
      nextVariants.every((v, idx) => v.variant === variants[idx]?.variant);
    if (!same) {
      onChange({ variants: nextVariants });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorsActive, selectedColors, selectedAttributes, choiceOptions]);

  const toggleColor = (code: string) => {
    const exists = selectedColors.includes(code);
    onChange({
      colors: exists ? selectedColors.filter((c) => c !== code) : [...selectedColors, code],
    });
  };

  const toggleAttribute = (attrId: number) => {
    const exists = selectedAttributes.includes(attrId);
    const nextAttrs = exists
      ? selectedAttributes.filter((id) => id !== attrId)
      : [...selectedAttributes, attrId];
    const nextOpts = { ...choiceOptions };
    if (exists) {
      delete nextOpts[attrId];
    }
    onChange({ choice_attributes: nextAttrs, choice_options: nextOpts });
  };

  const toggleAttributeValue = (attrId: number, val: string) => {
    const current = choiceOptions[attrId] || [];
    const exists = current.includes(val);
    onChange({
      choice_options: {
        ...choiceOptions,
        [attrId]: exists ? current.filter((v) => v !== val) : [...current, val],
      },
    });
  };

  const updateVariant = (idx: number, field: keyof VariantRow, value: string) => {
    const next = [...variants];
    next[idx] = { ...next[idx], [field]: value };
    onChange({ variants: next });
  };

  const updateVariantImage = (idx: number, imageId: string, imageUrl: string | null) => {
    const next = [...variants];
    next[idx] = { ...next[idx], image: imageId, image_url: imageUrl };
    onChange({ variants: next });
  };

  const applyBulk = () => {
    if (!bulkPrice && !bulkQty) return;
    onChange({
      variants: variants.map((v) => ({
        ...v,
        price: bulkPrice !== "" ? bulkPrice : v.price,
        qty: bulkQty !== "" ? bulkQty : v.qty,
      })),
    });
  };

  const removeVariant = (idx: number) => {
    onChange({ variants: variants.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-4">
      {/* Colors */}
      <div className="grid gap-3 md:grid-cols-12 md:items-start">
        <div className="md:col-span-3">
          <div className="flex h-11 items-center justify-between rounded-lg border border-[var(--sg-border)] bg-slate-50 px-3 text-xs font-semibold text-slate-700">
            <span>{tr("Colors")}</span>
            {selectedColors.length > 0 && (
              <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] text-white">
                {selectedColors.length}
              </span>
            )}
          </div>
        </div>
        <div className="md:col-span-8">
          <div
            className={`overflow-hidden rounded-lg border border-[var(--sg-border)] ${
              colorsActive ? "bg-white" : "pointer-events-none bg-slate-50 opacity-55"
            }`}
          >
            <div className="relative border-b border-slate-100 px-2.5 py-1.5">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={colorSearch}
                onChange={(e) => setColorSearch(e.target.value)}
                placeholder={tr("Search {colorsCatalog} colors...", { colorsCatalog: colorsCatalog.length })}
                className="h-7 w-full bg-transparent pl-7 pr-6 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              {colorSearch && (
                <button
                  type="button"
                  onClick={() => setColorSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto p-2">
              {filteredColors.length === 0 ? (
                <span className="px-2 py-1 text-xs text-slate-400">{tr("No matching colors.")}</span>
              ) : (
                filteredColors.map((c) => {
                  const active = selectedColors.includes(c.code);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleColor(c.code)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition cursor-pointer ${
                        active
                          ? "border-[var(--sg-red)] bg-red-50 text-[var(--sg-red)] shadow-2xs"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-sm border border-black/15"
                        style={{ backgroundColor: c.code }}
                      />
                      {c.name}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center md:col-span-1 md:pt-2.5">
          <label className="relative inline-flex cursor-pointer items-center" title={tr("Enable color variants")}>
            <input
              type="checkbox"
              checked={colorsActive}
              onChange={(e) => onChange({ colors_active: e.target.checked })}
              className="peer sr-only"
            />
            <div className="h-5 w-10 rounded-full bg-slate-200 transition peer-checked:bg-emerald-500 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
          </label>
        </div>
      </div>

      {/* Attributes */}
      <div className="grid gap-3 md:grid-cols-12 md:items-start">
        <div className="md:col-span-3">
          <div className="flex h-11 items-center justify-between rounded-lg border border-[var(--sg-border)] bg-slate-50 px-3 text-xs font-semibold text-slate-700">
            <span>{tr("Attributes")}</span>
            {selectedAttributes.length > 0 && (
              <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] text-white">
                {selectedAttributes.length}
              </span>
            )}
          </div>
        </div>
        <div className="md:col-span-9">
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-[var(--sg-border)] bg-white p-2">
            {attributesCatalog.length === 0 ? (
              <span className="px-2 py-1 text-xs text-slate-400">{tr("No attributes configured.")}</span>
            ) : (
              attributesCatalog.map((attr) => {
                const active = selectedAttributes.includes(attr.id);
                return (
                  <button
                    key={attr.id}
                    type="button"
                    onClick={() => toggleAttribute(attr.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                      active
                        ? "border-[var(--sg-red)] bg-red-50 text-[var(--sg-red)]"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {attr.name}
                  </button>
                );
              })
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {tr("Select one or more attributes, then pick their values below to auto-generate SKU combinations.")}</p>
        </div>
      </div>

      {/* Selected Attribute Values */}
      {selectedAttributes.map((attrId) => {
        const attr = attributesCatalog.find((a) => a.id === attrId);
        if (!attr) return null;
        const pickedVals = choiceOptions[attrId] || [];
        return (
          <div key={attr.id} className="grid gap-3 md:grid-cols-12 md:items-start">
            <div className="md:col-span-3">
              <div className="flex h-10 items-center rounded-lg border border-[var(--sg-border)] bg-slate-50 px-3 text-xs font-semibold text-slate-700">
                {attr.name}
              </div>
            </div>
            <div className="md:col-span-9">
              <div className="flex flex-wrap gap-1.5 rounded-lg border border-[var(--sg-border)] bg-white p-2">
                {attr.values.length === 0 ? (
                  <span className="text-xs text-slate-400">{tr("No values for this attribute.")}</span>
                ) : (
                  attr.values.map((v) => {
                    const active = pickedVals.includes(v.value);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => toggleAttributeValue(attr.id, v.value)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                          active
                            ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                        }`}
                      >
                        {v.value}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* Variant Combinations Table + Bulk Apply */}
      {variants.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-bold text-slate-700">
              {variants.length} {tr("Variant Combination")}{variants.length === 1 ? "" : "s"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                step="0.01"
                min={0}
                value={bulkPrice}
                onChange={(e) => setBulkPrice(e.target.value)}
                placeholder={tr("Bulk price")}
                className="h-8 w-28 text-xs"
              />
              <Input
                type="number"
                min={0}
                value={bulkQty}
                onChange={(e) => setBulkQty(e.target.value)}
                placeholder={tr("Bulk qty")}
                className="h-8 w-24 text-xs"
              />
              <Button type="button" variant="outline" size="sm" onClick={applyBulk} className="h-8 text-xs">
                <Wand2 className="h-3.5 w-3.5" /> {tr("Apply to All")}</Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--sg-border)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sg-border)] bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">{tr("Variant")}</th>
                  <th className="px-3 py-2.5">{tr("Image")}</th>
                  <th className="px-3 py-2.5">{tr("Variant Price ({currency})", { currency: baseCurrencyCode() })}</th>
                  <th className="px-3 py-2.5">SKU</th>
                  <th className="px-3 py-2.5">{tr("Quantity")}</th>
                  <th className="w-10 px-3 py-2.5 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sg-border)] bg-white">
                {variants.map((v, idx) => (
                  <tr key={v.id ? `id-${v.id}` : v.variant} className="hover:bg-slate-50/50">
                    <td className="px-3 py-2 font-semibold text-slate-800">{v.variant}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {v.image_url ? (
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={v.image_url} alt={v.variant} className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => updateVariantImage(idx, "", null)}
                              title={tr("Remove image")}
                              className="absolute right-0 top-0 rounded-bl bg-black/70 p-0.5 text-white hover:bg-red-600 cursor-pointer"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ) : null}
                        <ImagePickButton
                          label={v.image_url ? tr("Change") : tr("Pick")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          onSelect={(file) => updateVariantImage(idx, String(file.id), file.url)}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        step="0.01"
                        min={0}
                        value={v.price}
                        onChange={(e) => updateVariant(idx, "price", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        value={v.sku}
                        onChange={(e) => updateVariant(idx, "sku", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min={0}
                        value={v.qty}
                        onChange={(e) => updateVariant(idx, "qty", e.target.value)}
                        className="h-9 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeVariant(idx)}
                        className="rounded-md p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                        title={tr("Remove variant")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
