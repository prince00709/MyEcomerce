"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, HelpCircle, Search, Star, X } from "lucide-react";
import { flattenCategoryTree, type CategoryTreeNode } from "./types";
import { tr } from "@/lib/i18n";

interface CategoryTreePickerProps {
  categories: CategoryTreeNode[];
  selectedIds: number[];
  mainCategoryId: number | null;
  error?: string;
  onChange: (selectedIds: number[], mainCategoryId: number | null) => void;
}

function filterTree(nodes: CategoryTreeNode[], query: string): CategoryTreeNode[] {
  if (!query) return nodes;
  const q = query.toLowerCase();
  const out: CategoryTreeNode[] = [];
  for (const node of nodes) {
    const filteredChildren = node.children ? filterTree(node.children, query) : [];
    if (node.name.toLowerCase().includes(q) || filteredChildren.length > 0) {
      out.push({ ...node, children: filteredChildren });
    }
  }
  return out;
}

export function CategoryTreePicker({
  categories,
  selectedIds,
  mainCategoryId,
  error,
  onChange,
}: CategoryTreePickerProps) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    categories.forEach((c) => {
      init[c.id] = true;
    });
    return init;
  });
  const [showTooltip, setShowTooltip] = useState(false);

  const flatLookup = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of flattenCategoryTree(categories)) {
      map.set(item.id, item.name);
    }
    return map;
  }, [categories]);

  const visibleCategories = useMemo(
    () => filterTree(categories, search.trim()),
    [categories, search]
  );

  const toggleExpand = (id: number) => {
    setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const toggleCheck = (id: number) => {
    const exists = selectedIds.includes(id);
    if (exists) {
      const nextIds = selectedIds.filter((x) => x !== id);
      const nextMain = mainCategoryId === id ? (nextIds[0] ?? null) : mainCategoryId;
      onChange(nextIds, nextMain);
    } else {
      const nextIds = [...selectedIds, id];
      const nextMain = mainCategoryId ?? id;
      onChange(nextIds, nextMain);
    }
  };

  const selectMain = (id: number) => {
    const nextIds = selectedIds.includes(id) ? selectedIds : [...selectedIds, id];
    onChange(nextIds, id);
  };

  const renderNode = (node: CategoryTreeNode, depth = 0) => {
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isExpanded = Boolean(search.trim()) || (expanded[node.id] ?? true);
    const isChecked = selectedIds.includes(node.id);
    const isMain = mainCategoryId === node.id;

    return (
      <li key={node.id} className="select-none">
        <div
          className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition ${
            isMain
              ? "bg-red-50/70"
              : isChecked
                ? "bg-slate-50"
                : "hover:bg-slate-50"
          }`}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.id)}
                className="flex h-4 w-4 shrink-0 items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={isExpanded ? tr("Collapse") : tr("Expand")}
              >
                {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            ) : (
              <span className="inline-block w-4 shrink-0 text-center text-xs text-slate-300">•</span>
            )}
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleCheck(node.id)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-[var(--sg-red)]"
              />
              <span className={`truncate ${isMain ? "font-bold text-slate-900" : "font-medium"}`}>
                {node.name}
              </span>
            </label>
          </div>
          <button
            type="button"
            onClick={() => selectMain(node.id)}
            title={isMain ? tr("Main Category") : tr("Set as Main Category")}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
              isMain
                ? "bg-[var(--sg-red)] text-white"
                : "border border-slate-200 bg-white text-slate-400 hover:border-slate-400 hover:text-slate-700"
            }`}
          >
            <Star className={`h-2.5 w-2.5 ${isMain ? "fill-white" : ""}`} />
            {isMain ? tr("Main") : tr("Set")}
          </button>
        </div>
        {hasChildren && isExpanded && (
          <ul className="space-y-0.5">
            {node.children!.map((child) => renderNode(child, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div
      className={`overflow-hidden rounded-xl border bg-white shadow-xs ${
        error ? "border-red-500 ring-2 ring-red-500/10" : "border-[var(--sg-border)]"
      }`}
    >
      <div className="flex items-center justify-between border-b border-[var(--sg-border)] bg-slate-50/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            {tr("Product Category")}{" "}<span className="text-red-500">*</span>
          </h3>
          {selectedIds.length > 0 && (
            <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
              {selectedIds.length}
            </span>
          )}
        </div>
        <div
          className="relative flex items-center gap-1 text-xs font-semibold text-slate-600"
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
        >
          <span>{tr("Select Main")}</span>
          <HelpCircle className="h-3.5 w-3.5 cursor-help text-indigo-500" />
          {showTooltip && (
            <div className="absolute right-0 top-6 z-20 w-60 rounded-lg border border-indigo-100 bg-indigo-50 p-2.5 text-[11px] font-normal leading-relaxed text-indigo-900 shadow-md">
              {tr("Used for commission calculations, breadcrumb hierarchy, and homepage category placement.")}</div>
          )}
        </div>
      </div>

      {/* Selected Chips Summary */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--sg-border)] bg-white px-3 py-2">
          {selectedIds.map((id) => {
            const isMain = mainCategoryId === id;
            return (
              <span
                key={id}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isMain
                    ? "bg-red-50 text-[var(--sg-red)] ring-1 ring-red-200"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {isMain && <Star className="h-2.5 w-2.5 fill-current" />}
                <span className="max-w-[140px] truncate">{flatLookup.get(id) || `#${id}`}</span>
                <button
                  type="button"
                  onClick={() => toggleCheck(id)}
                  className="ml-0.5 hover:text-red-700 cursor-pointer"
                  aria-label={tr("Remove category")}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Search Filter */}
      <div className="border-b border-[var(--sg-border)] px-3 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search categories...")}
            className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[var(--sg-red)] focus:bg-white focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Tree */}
      <div className="max-h-72 overflow-y-auto p-2.5">
        {visibleCategories.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            {search ? tr("No categories match \"{search}\".", { search: search }) : tr("No categories available.")}
          </p>
        ) : (
          <ul className="space-y-0.5">{visibleCategories.map((cat) => renderNode(cat, 0))}</ul>
        )}
      </div>

      {error && (
        <div className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs font-medium text-red-600">
          {error}
        </div>
      )}
    </div>
  );
}
