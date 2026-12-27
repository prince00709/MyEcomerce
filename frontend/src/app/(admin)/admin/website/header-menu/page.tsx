"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Layers,
  Menu,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { WebsiteSaveBar, WebsiteSectionCard } from "@/components/admin/website/WebsiteSetupPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse, WebsiteHeaderMenuItem } from "@/types";
import { tr, localizePair } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

interface HeaderMegaMenuConfig {
  visible_category_ids: number[];
  mega_menu_disabled_category_ids: number[];
  hidden_subcategory_ids: number[];
  subcategory_order: Record<string, number[]>;
  show_shop_by_brand: boolean;
  show_quick_order: boolean;
  show_rfq: boolean;
  show_select_vehicle: boolean;
  show_custom_links: boolean;
}

interface CategoryNode {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  products_count: number;
  children_count: number;
  children: CategoryNode[];
}

interface CmsPageOption {
  id: number;
  title: string;
  slug: string;
}

interface HeaderMenuApiPayload {
  items: WebsiteHeaderMenuItem[];
  config: HeaderMegaMenuConfig;
  categories: CategoryNode[];
  pages: CmsPageOption[];
}

const DEFAULT_CONFIG: HeaderMegaMenuConfig = {
  visible_category_ids: [],
  mega_menu_disabled_category_ids: [],
  hidden_subcategory_ids: [],
  subcategory_order: {},
  show_shop_by_brand: true,
  show_quick_order: true,
  show_rfq: true,
  show_select_vehicle: false,
  show_custom_links: true,
};

function reorderArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function buildCmsPageUrl(slug: string): string {
  const clean = slug.trim().replace(/^\/+/, "");
  if (!clean || clean === "home") return "/";
  return `/${clean}`;
}

export default function HeaderMenuPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [items, setItems] = useState<WebsiteHeaderMenuItem[]>([]);
  const [savedItems, setSavedItems] = useState<WebsiteHeaderMenuItem[]>([]);
  const [config, setConfig] = useState<HeaderMegaMenuConfig>(DEFAULT_CONFIG);
  const [savedConfig, setSavedConfig] = useState<HeaderMegaMenuConfig>(DEFAULT_CONFIG);
  const [selectedMainId, setSelectedMainId] = useState<number | null>(null);
  const [selectedSubId, setSelectedSubId] = useState<number | null>(null);
  const [selectedPageSlug, setSelectedPageSlug] = useState("");
  const [megaSearch, setMegaSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const [dragMainIdx, setDragMainIdx] = useState<number | null>(null);
  const [dragSubIdx, setDragSubIdx] = useState<number | null>(null);
  const [dragLinkIdx, setDragLinkIdx] = useState<number | null>(null);

  const { data } = useQuery({
    queryKey: ["admin-website-header-menu"],
    staleTime: 60_000,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<HeaderMenuApiPayload>>("/admin/website/header-menu")).data.data,
  });

  useEffect(() => {
    if (data?.items) {
      setItems(data.items);
      setSavedItems(data.items);
    }
    if (data?.config) {
      const merged: HeaderMegaMenuConfig = {
        ...DEFAULT_CONFIG,
        ...data.config,
        show_select_vehicle: false,
        visible_category_ids: data.config.visible_category_ids || [],
        mega_menu_disabled_category_ids: data.config.mega_menu_disabled_category_ids || [],
        hidden_subcategory_ids: data.config.hidden_subcategory_ids || [],
        subcategory_order: data.config.subcategory_order || {},
      };
      setConfig(merged);
      setSavedConfig(merged);
      if (selectedMainId === null) {
        const firstId = merged.visible_category_ids[0] ?? data.categories?.[0]?.id ?? null;
        setSelectedMainId(firstId);
      }
    }
  }, [data, selectedMainId]);

  const isDirty = useMemo(
    () =>
      JSON.stringify(items) !== JSON.stringify(savedItems) ||
      JSON.stringify(config) !== JSON.stringify(savedConfig),
    [items, savedItems, config, savedConfig]
  );

  const categories = data?.categories || [];
  const pages = data?.pages || [];

  const hiddenSubSet = useMemo(() => new Set(config.hidden_subcategory_ids), [config.hidden_subcategory_ids]);
  const megaDisabledSet = useMemo(
    () => new Set(config.mega_menu_disabled_category_ids),
    [config.mega_menu_disabled_category_ids]
  );

  const orderedVisibleMain = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    return config.visible_category_ids
      .map((id) => byId.get(id))
      .filter((c): c is CategoryNode => Boolean(c));
  }, [categories, config.visible_category_ids]);

  const hiddenMain = useMemo(() => {
    const visSet = new Set(config.visible_category_ids);
    return categories.filter((c) => !visSet.has(c.id));
  }, [categories, config.visible_category_ids]);

  const activeMain = useMemo(() => {
    return categories.find((c) => c.id === selectedMainId) || orderedVisibleMain[0] || categories[0] || null;
  }, [categories, orderedVisibleMain, selectedMainId]);

  const orderedSubcategories = useMemo(() => {
    if (!activeMain) return [];
    const customIds = config.subcategory_order[String(activeMain.id)] || [];
    if (customIds.length === 0) return activeMain.children || [];
    const byId = new Map((activeMain.children || []).map((s) => [s.id, s]));
    const ordered: CategoryNode[] = [];
    customIds.forEach((sid) => {
      const found = byId.get(sid);
      if (found) {
        ordered.push(found);
        byId.delete(sid);
      }
    });
    byId.forEach((rem) => ordered.push(rem));
    return ordered;
  }, [activeMain, config.subcategory_order]);

  const activeSub = useMemo(() => {
    if (orderedSubcategories.length === 0) return null;
    return orderedSubcategories.find((s) => s.id === selectedSubId) || orderedSubcategories[0];
  }, [orderedSubcategories, selectedSubId]);

  const filteredLevel3Groups = useMemo(() => {
    if (!activeSub) return [];
    const q = megaSearch.trim().toLowerCase();
    if (!q) return activeSub.children || [];
    return (activeSub.children || []).filter(
      (grp) =>
        grp.name.toLowerCase().includes(q) ||
        (grp.children || []).some((leaf) => leaf.name.toLowerCase().includes(q))
    );
  }, [activeSub, megaSearch]);

  const toggleMainOnHeader = (catId: number) => {
    setConfig((prev) => {
      const exists = prev.visible_category_ids.includes(catId);
      return {
        ...prev,
        visible_category_ids: exists
          ? prev.visible_category_ids.filter((id) => id !== catId)
          : [...prev.visible_category_ids, catId],
      };
    });
  };

  const toggleMainMegaDropdown = (catId: number) => {
    setConfig((prev) => {
      const disabled = prev.mega_menu_disabled_category_ids.includes(catId);
      return {
        ...prev,
        mega_menu_disabled_category_ids: disabled
          ? prev.mega_menu_disabled_category_ids.filter((id) => id !== catId)
          : [...prev.mega_menu_disabled_category_ids, catId],
      };
    });
  };

  const toggleSubOrChildVisibility = (catId: number) => {
    setConfig((prev) => {
      const isHidden = prev.hidden_subcategory_ids.includes(catId);
      return {
        ...prev,
        hidden_subcategory_ids: isHidden
          ? prev.hidden_subcategory_ids.filter((id) => id !== catId)
          : [...prev.hidden_subcategory_ids, catId],
      };
    });
  };

  const handleDropMain = (targetIdx: number) => {
    if (dragMainIdx === null || dragMainIdx === targetIdx) {
      setDragMainIdx(null);
      return;
    }
    setConfig((prev) => ({
      ...prev,
      visible_category_ids: reorderArray(prev.visible_category_ids, dragMainIdx, targetIdx),
    }));
    setDragMainIdx(null);
  };

  const handleDropSub = (targetIdx: number) => {
    if (!activeMain || dragSubIdx === null || dragSubIdx === targetIdx) {
      setDragSubIdx(null);
      return;
    }
    const currentOrderIds = orderedSubcategories.map((s) => s.id);
    const reorderedIds = reorderArray(currentOrderIds, dragSubIdx, targetIdx);
    setConfig((prev) => ({
      ...prev,
      subcategory_order: {
        ...prev.subcategory_order,
        [String(activeMain.id)]: reorderedIds,
      },
    }));
    setDragSubIdx(null);
  };

  const handleDropLink = (targetIdx: number) => {
    if (dragLinkIdx === null || dragLinkIdx === targetIdx) {
      setDragLinkIdx(null);
      return;
    }
    setItems((prev) => reorderArray(prev, dragLinkIdx, targetIdx));
    setDragLinkIdx(null);
  };

  const addItem = (preset?: { label_en: string; label_ar?: string; url: string }) => {
    setItems((prev) => [
      ...prev,
      {
        id: `link-${Date.now()}`,
        label_en: preset?.label_en || "New Link",
        label_ar: preset?.label_ar || preset?.label_en || "رابط جديد",
        url: preset?.url || "/search",
        badge: "",
        new_tab: false,
        enabled: true,
      },
    ]);
  };

  const handleQuickAddPage = () => {
    if (!selectedPageSlug) return;
    const page = pages.find((p) => p.slug === selectedPageSlug);
    if (!page) return;
    addItem({
      label_en: page.title,
      label_ar: page.title,
      url: buildCmsPageUrl(page.slug),
    });
    setSelectedPageSlug("");
  };

  const handleShowAllCategories = async () => {
    const ok = await confirmAction({
      title: tr("Show all categories and subcategories?"),
      text: tr("Every hidden category, subcategory, and mega-menu dropdown will be made visible again."),
      confirmButtonText: tr("Show All"),
    });
    if (!ok) return;
    setConfig((prev) => ({
      ...prev,
      visible_category_ids: categories.map((c) => c.id),
      mega_menu_disabled_category_ids: [],
      hidden_subcategory_ids: [],
    }));
  };

  const handleRemoveLink = async (idx: number, label: string) => {
    const ok = await confirmAction({
      title: tr("Remove custom link?"),
      text: tr('"{label}" will be removed from the header navigation bar once you save.', { label }),
      confirmButtonText: tr("Remove"),
      danger: true,
    });
    if (!ok) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleDiscard = async () => {
    const ok = await confirmAction({
      title: tr("Discard unsaved menu changes?"),
      text: tr("Category ordering, visibility toggles, and custom links will revert to the last saved state."),
      confirmButtonText: tr("Discard"),
      danger: true,
    });
    if (!ok) return;
    setItems(savedItems);
    setConfig(savedConfig);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanConfig = { ...config, show_select_vehicle: false };
      await apiClient.put("/admin/website/header-menu", { items, config: cleanConfig });
      setConfig(cleanConfig);
      setSavedItems(items);
      setSavedConfig(cleanConfig);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-header-menu"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      await notifySuccess(
        tr("Header & Mega Menu saved"),
        tr("Navigation structure, category ordering, and custom links are now live.")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const activeMainOnHeader = activeMain ? config.visible_category_ids.includes(activeMain.id) : false;
  const activeMainMegaEnabled = activeMain ? !megaDisabledSet.has(activeMain.id) : true;
  const activeSubVisible = activeSub ? !hiddenSubSet.has(activeSub.id) : true;

  return (
    <div className="space-y-6 pb-20">
      <AdminPageHeader
        title={tr("Visual Header & Mega Menu Builder")}
        subtitle={tr("Drag & drop to reorder, toggle Header vs Mega Menu visibility, and organize all 4 category levels visually.")}
        badge={tr("{count} Visible", { count: orderedVisibleMain.length })}
        actions={
          <button
            type="button"
            onClick={() => addItem()}
            className="admin-accent-btn inline-flex h-9 items-center gap-2 rounded-xl px-4 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {tr("Add Custom Link")}
          </button>
        }
      />
      <ContentTranslationsPanel embedded prefix="settings:header_menu_items:" />

      {/* VISUAL MIRROR OF STOREFRONT HEADER & MEGA MENU */}
      <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
        {/* TOP STRIP: DRAGGABLE HEADER BAR */}
        <div className="space-y-3 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="admin-accent-btn inline-flex h-6 items-center rounded-md px-2 text-[10px] font-black uppercase">
                {tr("Level 1")}
              </span>
              <span className="font-extrabold text-[var(--admin-ink)]">
                {tr("Storefront Header Bar — Drag pills to reorder, click any pill to configure its Mega Menu")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleShowAllCategories()}
              className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
            >
              {tr("Show All")}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {orderedVisibleMain.map((cat, idx) => {
                const isSelected = activeMain?.id === cat.id;
                const hasMega = !megaDisabledSet.has(cat.id);
                return (
                  <div
                    key={cat.id}
                    draggable
                    onDragStart={() => setDragMainIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropMain(idx)}
                    onClick={() => {
                      setSelectedMainId(cat.id);
                      setSelectedSubId(null);
                    }}
                    className={`group inline-flex select-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? "admin-accent-btn border-transparent shadow-xs"
                        : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-[var(--admin-ink)]/40"
                    } ${dragMainIdx === idx ? "opacity-40" : ""}`}
                  >
                    <GripVertical className="h-3.5 w-3.5 opacity-60" />
                    <span>{cat.name}</span>
                    {hasMega && <ChevronDown className="h-3 w-3 opacity-80" />}
                  </div>
                );
              })}

              {config.show_custom_links &&
                items
                  .filter((i) => i.enabled !== false)
                  .map((link) => (
                    <span
                      key={link.id}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-accent-strong)]/30 bg-[var(--admin-accent-soft)] px-3 py-1.5 text-xs font-bold text-[var(--admin-accent-strong)]"
                    >
                      {localizePair(
                        link.label_en,
                        isArabic && link.label_ar ? link.label_ar : undefined,
                        (link as unknown as Record<string, unknown>)["label_bd"]
                      )}
                    </span>
                  ))}
            </div>

            {/* Right-Side Click-to-Toggle Action Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "show_shop_by_brand" as const, label: tr("Shop by Brand"), icon: Award },
                  { key: "show_quick_order" as const, label: tr("Quick Order"), icon: FileSpreadsheet },
                  { key: "show_rfq" as const, label: tr("Bulk RFQ"), icon: FileText },
                ] as const
              ).map((btn) => {
                const Icon = btn.icon;
                const on = Boolean(config[btn.key]);
                return (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, [btn.key]: !prev[btn.key] }))}
                    title={on ? tr("Click to hide from header") : tr("Click to show on header")}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition active:scale-[0.97] cursor-pointer ${
                      on
                        ? "border-emerald-500/30 bg-emerald-500/10 text-[var(--admin-ink)]"
                        : "border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)] line-through"
                    }`}
                  >
                    <Icon className={`h-3 w-3 ${on ? "text-emerald-600" : "text-[var(--admin-muted)]"}`} />
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {hiddenMain.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
              <span className="font-bold text-[var(--admin-muted)]">{tr("Hidden from Header:")}</span>
              {hiddenMain.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    toggleMainOnHeader(cat.id);
                    setSelectedMainId(cat.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-0.5 font-bold text-[var(--admin-muted)] transition hover:border-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-700 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* SELECTED MAIN CATEGORY CONTROL BAR */}
        {activeMain && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-card)] px-5 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                {activeMain.icon ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={activeMain.icon}
                    alt={activeMain.name}
                    className="h-8 w-8 rounded-lg border border-[var(--admin-line)] object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--admin-bg)] text-[var(--admin-muted)]">
                    <Layers className="h-4 w-4" />
                  </span>
                )}
                <div>
                  <h2 className="text-sm font-black text-[var(--admin-ink)]">{activeMain.name}</h2>
                  <p className="text-[11px] text-[var(--admin-muted)]">
                    {orderedSubcategories.length} {tr("Level 2 Subcategories")}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleMainOnHeader(activeMain.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] cursor-pointer ${
                    activeMainOnHeader
                      ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700"
                      : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                  }`}
                >
                  {activeMainOnHeader ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {activeMainOnHeader ? tr("Shown on Header") : tr("Hidden from Header")}
                </button>

                <button
                  type="button"
                  onClick={() => toggleMainMegaDropdown(activeMain.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition active:scale-[0.97] cursor-pointer ${
                    activeMainMegaEnabled
                      ? "border-blue-500/30 bg-blue-500/10 text-blue-700"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-700"
                  }`}
                >
                  {activeMainMegaEnabled ? <Check className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {activeMainMegaEnabled
                    ? tr("Mega Menu Dropdown: ON")
                    : tr("Mega Menu Dropdown: OFF (Direct Link)")}
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                type="text"
                value={megaSearch}
                onChange={(e) => setMegaSearch(e.target.value)}
                placeholder={tr("Filter groups & categories...")}
                className="h-8 w-56 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] ps-8 pe-3 text-xs font-medium text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:bg-[var(--admin-card)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* SPLIT-PANE VISUAL MEGA MENU EDITOR */}
        {activeMain && (
          <div className="grid min-h-[420px] lg:grid-cols-12">
            {/* LEFT RAIL: LEVEL 2 SUBCATEGORIES */}
            <div className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3.5 lg:col-span-4 lg:border-b-0 lg:border-e">
              <div className="mb-2.5 flex items-center justify-between text-[11px] font-bold text-[var(--admin-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                    L2
                  </span>
                  {tr("Left Rail Subcategories (Drag to reorder)")}
                </span>
              </div>

              {orderedSubcategories.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--admin-muted)]">
                  {tr("No subcategories under this main category.")}
                </p>
              ) : (
                <div className="max-h-[440px] space-y-1.5 overflow-y-auto pe-1">
                  {orderedSubcategories.map((sub, idx) => {
                    const isSelected = activeSub?.id === sub.id;
                    const isVisible = !hiddenSubSet.has(sub.id);
                    return (
                      <div
                        key={sub.id}
                        draggable
                        onDragStart={() => setDragSubIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropSub(idx)}
                        onClick={() => setSelectedSubId(sub.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition cursor-pointer ${
                          isSelected
                            ? "admin-accent-btn border-transparent shadow-xs"
                            : isVisible
                              ? "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] hover:border-[var(--admin-ink)]/40"
                              : "border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                        } ${dragSubIdx === idx ? "opacity-40" : ""}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab opacity-60" />
                          {sub.icon ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={sub.icon}
                              alt={sub.name}
                              className="h-7 w-7 shrink-0 rounded-lg border border-white/20 bg-white object-cover"
                            />
                          ) : (
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/10 text-[10px] font-black">
                              L2
                            </span>
                          )}
                          <span className={`truncate text-xs font-extrabold ${!isVisible && !isSelected ? "line-through" : ""}`}>
                            {sub.name}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                              isSelected ? "bg-white/20" : "bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                            }`}
                          >
                            {sub.products_count}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSubOrChildVisibility(sub.id);
                            }}
                            title={isVisible ? tr("Hide from Mega Menu") : tr("Show in Mega Menu")}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition cursor-pointer ${
                              isSelected
                                ? "bg-white/20 hover:bg-white/30"
                                : isVisible
                                  ? "bg-emerald-500/12 text-emerald-700 hover:bg-rose-500/12 hover:text-rose-600"
                                  : "bg-[var(--admin-line)] text-[var(--admin-muted)] hover:bg-emerald-500/12 hover:text-emerald-700"
                            }`}
                          >
                            {isVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                          <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* RIGHT PANE: LEVEL 3 COLUMN GROUPS + LEVEL 4 LEAF ITEMS */}
            <div className="p-5 lg:col-span-8">
              {!activeSub ? (
                <p className="py-12 text-center text-xs text-[var(--admin-muted)]">
                  {tr("Select a subcategory on the left to manage its Mega Menu groups and nested categories.")}
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3">
                    <div className="flex items-center gap-2.5">
                      {activeSub.icon && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={activeSub.icon}
                          alt={activeSub.name}
                          className="h-9 w-9 rounded-lg border border-[var(--admin-line)] object-cover"
                        />
                      )}
                      <div>
                        <h3 className="text-sm font-black text-[var(--admin-ink)]">{activeSub.name}</h3>
                        <p className="text-[11px] text-[var(--admin-muted)]">
                          {activeMain.name} · {activeSub.children.length} {tr("sub-sections (Level 3 Groups)")}
                        </p>
                      </div>
                    </div>

                    {!activeSubVisible && (
                      <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-[11px] font-bold text-rose-700">
                        {tr("This Subcategory is currently HIDDEN in Mega Menu")}
                      </span>
                    )}
                  </div>

                  {filteredLevel3Groups.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[var(--admin-muted)]">
                      {tr("No Level 3 groups found under this subcategory.")}
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredLevel3Groups.map((group) => {
                        const groupVisible = activeSubVisible && !hiddenSubSet.has(group.id);
                        return (
                          <div
                            key={group.id}
                            className={`rounded-xl border p-3.5 transition ${
                              groupVisible
                                ? "border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xs"
                                : "border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)] opacity-65"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {group.icon ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={group.icon}
                                    alt={group.name}
                                    className="h-6 w-6 shrink-0 rounded border border-[var(--admin-line)] object-cover"
                                  />
                                ) : (
                                  <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-black text-amber-800">
                                    L3
                                  </span>
                                )}
                                <span className={`truncate text-xs font-black text-[var(--admin-ink)] ${!groupVisible ? "line-through" : ""}`}>
                                  {group.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={!activeSubVisible}
                                onClick={() => toggleSubOrChildVisibility(group.id)}
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black transition cursor-pointer disabled:cursor-not-allowed ${
                                  groupVisible
                                    ? "bg-emerald-500/12 text-emerald-700 hover:bg-rose-500/12 hover:text-rose-600"
                                    : "bg-[var(--admin-line)] text-[var(--admin-muted)] hover:bg-emerald-500/12 hover:text-emerald-700"
                                }`}
                              >
                                {groupVisible ? tr("Shown") : tr("Hidden")}
                              </button>
                            </div>

                            <div className="mt-2 space-y-1">
                              {(group.children || []).length === 0 ? (
                                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Direct category link")}</p>
                              ) : (
                                group.children.map((leaf) => {
                                  const leafVisible = groupVisible && !hiddenSubSet.has(leaf.id);
                                  return (
                                    <button
                                      key={leaf.id}
                                      type="button"
                                      disabled={!groupVisible}
                                      onClick={() => toggleSubOrChildVisibility(leaf.id)}
                                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-start text-[11px] transition cursor-pointer disabled:cursor-not-allowed ${
                                        leafVisible
                                          ? "font-semibold text-[var(--admin-ink)] hover:bg-[var(--admin-bg)]"
                                          : "text-[var(--admin-muted)] line-through hover:bg-[var(--admin-bg)]"
                                      }`}
                                    >
                                      <span className="truncate">{leaf.name}</span>
                                      <span className="flex shrink-0 items-center gap-1.5">
                                        {leaf.products_count > 0 && (
                                          <span className="text-[10px] font-bold tabular-nums text-[var(--admin-muted)]">
                                            ({leaf.products_count})
                                          </span>
                                        )}
                                        {leafVisible ? (
                                          <Check className="h-3 w-3 text-emerald-600" />
                                        ) : (
                                          <EyeOff className="h-3 w-3 text-[var(--admin-muted)]" />
                                        )}
                                      </span>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* DRAGGABLE CUSTOM HEADER & PAGE LINKS */}
      <WebsiteSectionCard
        title={tr("Custom Header & Page Links (Drag & Drop to Reorder)")}
        description={tr("Add CMS pages or custom URLs to appear alongside categories on the storefront header bar.")}
        icon={<Menu className="h-4 w-4" />}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <select
              value={selectedPageSlug}
              onChange={(e) => setSelectedPageSlug(e.target.value)}
              className="h-9 min-w-[220px] flex-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
            >
              <option value="">{tr("Quick add from CMS Pages...")}</option>
              {pages.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.title} ({buildCmsPageUrl(p.slug)})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedPageSlug}
              onClick={handleQuickAddPage}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold active:scale-[0.97] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr("Add Page")}
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={config.show_custom_links}
              onChange={(e) => setConfig((prev) => ({ ...prev, show_custom_links: e.target.checked }))}
              className="h-4 w-4 accent-[var(--admin-accent-strong)]"
            />
            {tr("Show custom links on header")}
          </label>
        </div>

        <div className="space-y-2.5">
          {items.length === 0 ? (
            <p className="py-6 text-center text-xs font-semibold text-[var(--admin-muted)]">
              {tr("No custom links yet. Add one above.")}
            </p>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragLinkIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropLink(idx)}
                className={`grid gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-3.5 md:grid-cols-12 md:items-center ${
                  dragLinkIdx === idx ? "opacity-40" : ""
                }`}
              >
                <div className="flex items-center gap-2 md:col-span-3">
                  <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--admin-muted)]" />
                  <input
                    type="text"
                    value={item.label_en}
                    placeholder={tr("Label (EN)")}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, label_en: e.target.value } : it))
                      )
                    }
                    className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="text"
                    dir="rtl"
                    value={item.label_ar || ""}
                    placeholder="الاسم بالعربية"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, label_ar: e.target.value } : it))
                      )
                    }
                    className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="text"
                    dir="ltr"
                    value={item.url}
                    placeholder="/contact-us"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it))
                      )
                    }
                    className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 font-mono text-xs text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-1">
                  <input
                    type="text"
                    value={item.badge || ""}
                    placeholder={tr("Hot")}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, badge: e.target.value } : it))
                      )
                    }
                    className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 text-xs font-bold text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-end gap-1.5 md:col-span-2">
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, enabled: it.enabled === false ? true : false } : it
                        )
                      )
                    }
                    className={`rounded-lg px-2.5 py-1.5 text-[10px] font-black transition active:scale-[0.97] cursor-pointer ${
                      item.enabled !== false
                        ? "bg-emerald-600 text-white"
                        : "bg-[var(--admin-line)] text-[var(--admin-muted)]"
                    }`}
                  >
                    {item.enabled !== false ? tr("Shown") : tr("Hidden")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveLink(idx, item.label_en || item.url)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 transition hover:bg-rose-500/20 active:scale-[0.97] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </WebsiteSectionCard>

      <WebsiteSaveBar
        saving={saving}
        dirty={isDirty}
        onSave={() => void handleSave()}
        onReset={() => void handleDiscard()}
        label={tr("Save Header Menu")}
        hint={
          isDirty
            ? tr("You have unsaved category visibility or menu link changes.")
            : tr("Header menu and mega-menu settings are saved.")
        }
      />
    </div>
  );
}
