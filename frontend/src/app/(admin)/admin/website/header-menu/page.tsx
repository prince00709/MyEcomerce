"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Car,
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
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse, WebsiteHeaderMenuItem } from "@/types";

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
  show_select_vehicle: true,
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

export default function HeaderMenuPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [items, setItems] = useState<WebsiteHeaderMenuItem[]>([]);
  const [config, setConfig] = useState<HeaderMegaMenuConfig>(DEFAULT_CONFIG);
  const [selectedMainId, setSelectedMainId] = useState<number | null>(null);
  const [selectedSubId, setSelectedSubId] = useState<number | null>(null);
  const [selectedPageSlug, setSelectedPageSlug] = useState("");
  const [megaSearch, setMegaSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // Drag-and-drop state
  const [dragMainIdx, setDragMainIdx] = useState<number | null>(null);
  const [dragSubIdx, setDragSubIdx] = useState<number | null>(null);
  const [dragLinkIdx, setDragLinkIdx] = useState<number | null>(null);

  const { data } = useQuery({
    queryKey: ["admin-website-header-menu"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<HeaderMenuApiPayload>>("/admin/website/header-menu")).data.data,
  });

  useEffect(() => {
    if (data?.items) setItems(data.items);
    if (data?.config) {
      const merged: HeaderMegaMenuConfig = {
        ...DEFAULT_CONFIG,
        ...data.config,
        visible_category_ids: data.config.visible_category_ids || [],
        mega_menu_disabled_category_ids: data.config.mega_menu_disabled_category_ids || [],
        hidden_subcategory_ids: data.config.hidden_subcategory_ids || [],
        subcategory_order: data.config.subcategory_order || {},
      };
      setConfig(merged);
      if (selectedMainId === null) {
        const firstId = merged.visible_category_ids[0] ?? data.categories?.[0]?.id ?? null;
        setSelectedMainId(firstId);
      }
    }
  }, [data, selectedMainId]);

  const categories = data?.categories || [];
  const pages = data?.pages || [];

  const hiddenSubSet = useMemo(() => new Set(config.hidden_subcategory_ids), [config.hidden_subcategory_ids]);
  const megaDisabledSet = useMemo(
    () => new Set(config.mega_menu_disabled_category_ids),
    [config.mega_menu_disabled_category_ids]
  );

  // Visible Main Categories (ordered) & Hidden Main Categories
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

  // Currently inspected Main Category
  const activeMain = useMemo(() => {
    return categories.find((c) => c.id === selectedMainId) || orderedVisibleMain[0] || categories[0] || null;
  }, [categories, orderedVisibleMain, selectedMainId]);

  // Ordered Level 2 Subcategories for activeMain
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

  // Currently inspected Level 2 Subcategory
  const activeSub = useMemo(() => {
    if (orderedSubcategories.length === 0) return null;
    return orderedSubcategories.find((s) => s.id === selectedSubId) || orderedSubcategories[0];
  }, [orderedSubcategories, selectedSubId]);

  // Level 3 groups for activeSub (filtered by megaSearch)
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

  // Mutations on local config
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
      url: page.slug.startsWith("/") ? page.slug : `/pages/${page.slug}`,
    });
    setSelectedPageSlug("");
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put("/admin/website/header-menu", { items, config });
      await queryClient.invalidateQueries({ queryKey: ["admin-website-header-menu"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(
        isArabic ? "تم حفظ إعدادات الهيدر والميجا منيو بنجاح" : "Header & Mega Menu saved successfully."
      );
    } catch (err) {
      notify.error(getApiErrorMessage(err));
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
        title={isArabic ? "منشئ الهيدر والميجا منيو التفاعلي" : "Visual Header & Mega Menu Builder"}
        subtitle={
          isArabic
            ? "اسحب وأفلت لترتيب الأقسام، واختر ما يظهر في الهيدر وما يظهر داخل الميجا منيو عبر جميع المستويات الأربعة."
            : "Drag & drop to reorder, toggle Header vs Mega Menu visibility, and control all 4 category levels visually."
        }
        actions={
          <button
            type="button"
            onClick={() => addItem()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#E31824] px-4 py-2 text-xs font-bold text-white hover:bg-[#B9121C] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {isArabic ? "إضافة رابط مخصص" : "Add Custom Link"}
          </button>
        }
      />

      {/* VISUAL MIRROR OF STOREFRONT HEADER & MEGA MENU */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* TOP STRIP: DRAGGABLE HEADER BAR (LEVEL 1 + RIGHT ACTION BUTTONS) */}
        <div className="border-b border-slate-200 bg-slate-50/80 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 items-center rounded-md bg-slate-950 px-2 text-[10px] font-black uppercase text-white">
                Level 1
              </span>
              <span className="font-extrabold text-slate-900">
                {isArabic
                  ? "شريط الهيدر الرئيسي (اسحب وأفلت لترتيب الأقسام، انقر لتعديل الميجا منيو)"
                  : "Storefront Header Bar (Drag pills to reorder • Click any pill to edit its Mega Menu)"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    visible_category_ids: categories.map((c) => c.id),
                    mega_menu_disabled_category_ids: [],
                    hidden_subcategory_ids: [],
                  }))
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-slate-900 cursor-pointer"
              >
                {isArabic ? "إظهار الكل" : "Show All"}
              </button>
            </div>
          </div>

          {/* Interactive Storefront-Style Header Pill Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs">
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
                        ? "border-[#E31824] bg-[#E31824] text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400 hover:bg-white"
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
                      className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-bold text-indigo-900"
                    >
                      {isArabic && link.label_ar ? link.label_ar : link.label_en}
                    </span>
                  ))}
            </div>

            {/* Right-Side Click-to-Toggle Action Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "show_shop_by_brand" as const, label: isArabic ? "تسوق بالماركة" : "Shop by Brand", icon: Award },
                  { key: "show_quick_order" as const, label: isArabic ? "طلب سريع" : "Quick Order", icon: FileSpreadsheet },
                  { key: "show_rfq" as const, label: "RFQ", icon: FileText },
                  { key: "show_select_vehicle" as const, label: isArabic ? "اختر مركبتك" : "Select Vehicle", icon: Car },
                ] as const
              ).map((btn) => {
                const Icon = btn.icon;
                const on = Boolean(config[btn.key]);
                return (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, [btn.key]: !prev[btn.key] }))}
                    title={on ? "Click to hide from header" : "Click to show on header"}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      on
                        ? "border-emerald-200 bg-emerald-50/60 text-slate-900 hover:border-rose-300"
                        : "border-dashed border-slate-300 bg-slate-100 text-slate-400 line-through hover:text-slate-700"
                    }`}
                  >
                    <Icon className={`h-3 w-3 ${on ? "text-[#E31824]" : "text-slate-400"}`} />
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hidden Main Categories Tray */}
          {hiddenMain.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
              <span className="font-bold text-slate-500">
                {isArabic ? "أقسام مخفية من الهيدر:" : "Hidden from Header:"}
              </span>
              {hiddenMain.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    toggleMainOnHeader(cat.id);
                    setSelectedMainId(cat.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-0.5 font-bold text-slate-600 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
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
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                {activeMain.icon ? (
                  <img
                    src={activeMain.icon}
                    alt={activeMain.name}
                    className="h-8 w-8 rounded-lg border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <Layers className="h-4 w-4" />
                  </span>
                )}
                <div>
                  <h2 className="text-sm font-black text-slate-950">{activeMain.name}</h2>
                  <p className="text-[11px] text-slate-500">
                    {orderedSubcategories.length} {isArabic ? "أقسام فرعية (المستوى 2)" : "Level 2 Subcategories"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleMainOnHeader(activeMain.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    activeMainOnHeader
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-slate-100 text-slate-500"
                  }`}
                >
                  {activeMainOnHeader ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {activeMainOnHeader
                    ? isArabic
                      ? "ظاهر في الهيدر"
                      : "Shown on Header"
                    : isArabic
                      ? "مخفي من الهيدر"
                      : "Hidden from Header"}
                </button>

                <button
                  type="button"
                  onClick={() => toggleMainMegaDropdown(activeMain.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    activeMainMegaEnabled
                      ? "border-blue-200 bg-blue-50 text-blue-800"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {activeMainMegaEnabled ? <Check className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {activeMainMegaEnabled
                    ? isArabic
                      ? "الميجا منيو مفعل"
                      : "Mega Menu Dropdown: ON"
                    : isArabic
                      ? "رابط مباشر بدون ميجا منيو"
                      : "Mega Menu Dropdown: OFF (Direct Link)"}
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={megaSearch}
                onChange={(e) => setMegaSearch(e.target.value)}
                placeholder={isArabic ? "بحث داخل الميجا منيو..." : "Filter groups & parts..."}
                className="h-8 w-52 rounded-lg border border-slate-200 bg-slate-50 ps-8 pe-3 text-xs font-medium focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* SPLIT-PANE VISUAL MEGA MENU EDITOR (LEVEL 2 LEFT RAIL + LEVEL 3 & 4 RIGHT GRID) */}
        {activeMain && (
          <div className="grid min-h-[420px] lg:grid-cols-12">
            {/* LEFT RAIL: LEVEL 2 SUBCATEGORIES (DRAGGABLE) */}
            <div className="border-b border-slate-200 bg-slate-50/70 p-3.5 lg:col-span-4 lg:border-b-0 lg:border-e">
              <div className="mb-2.5 flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                    L2
                  </span>
                  {isArabic ? "القائمة الجانبية (اسحب للترتيب)" : "Left Rail Subcategories (Drag to reorder)"}
                </span>
              </div>

              {orderedSubcategories.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  {isArabic ? "لا توجد أقسام فرعية تحت هذا القسم." : "No subcategories under this main category."}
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
                            ? "border-[#E31824] bg-[#E31824] text-white shadow-xs"
                            : isVisible
                              ? "border-slate-200 bg-white text-slate-800 hover:border-slate-400"
                              : "border-dashed border-slate-300 bg-slate-100/80 text-slate-400"
                        } ${dragSubIdx === idx ? "opacity-40" : ""}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab opacity-60" />
                          {sub.icon ? (
                            <img
                              src={sub.icon}
                              alt={sub.name}
                              className="h-7 w-7 shrink-0 rounded-lg border border-white/20 bg-white object-cover"
                            />
                          ) : (
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-[10px] font-black text-slate-600">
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
                              isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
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
                            title={isVisible ? "Hide from Mega Menu" : "Show in Mega Menu"}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition cursor-pointer ${
                              isSelected
                                ? "bg-white/20 text-white hover:bg-white/30"
                                : isVisible
                                  ? "bg-emerald-50 text-emerald-700 hover:bg-rose-50 hover:text-rose-600"
                                  : "bg-slate-200 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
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
                <p className="py-12 text-center text-xs text-slate-400">
                  {isArabic ? "اختر قسماً فرعياً من اليمين لعرض مجموعاته." : "Select a subcategory on the left to manage its Mega Menu groups and parts."}
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      {activeSub.icon && (
                        <img
                          src={activeSub.icon}
                          alt={activeSub.name}
                          className="h-9 w-9 rounded-lg border border-slate-200 object-cover"
                        />
                      )}
                      <div>
                        <h3 className="text-sm font-black text-slate-950">{activeSub.name}</h3>
                        <p className="text-[11px] text-slate-500">
                          {activeMain.name} • {activeSub.children.length}{" "}
                          {isArabic ? "مجموعات (المستوى 3)" : "sub-sections (Level 3 Groups)"}
                        </p>
                      </div>
                    </div>

                    {!activeSubVisible && (
                      <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">
                        {isArabic ? "هذا القسم الفرعي مخفي حالياً من الميجا منيو" : "This Subcategory is currently HIDDEN in Mega Menu"}
                      </span>
                    )}
                  </div>

                  {filteredLevel3Groups.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      {isArabic ? "لا توجد مجموعات فرعية مطابقة." : "No Level 3 groups found under this subcategory."}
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
                                ? "border-slate-200 bg-white shadow-2xs"
                                : "border-dashed border-slate-300 bg-slate-50/80 opacity-65"
                            }`}
                          >
                            {/* Level 3 Column Group Header */}
                            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {group.icon ? (
                                  <img
                                    src={group.icon}
                                    alt={group.name}
                                    className="h-6 w-6 shrink-0 rounded border border-slate-200 object-cover"
                                  />
                                ) : (
                                  <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-black text-amber-800">
                                    L3
                                  </span>
                                )}
                                <span className={`truncate text-xs font-black text-slate-950 ${!groupVisible ? "line-through" : ""}`}>
                                  {group.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={!activeSubVisible}
                                onClick={() => toggleSubOrChildVisibility(group.id)}
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black transition cursor-pointer disabled:cursor-not-allowed ${
                                  groupVisible
                                    ? "bg-emerald-50 text-emerald-700 hover:bg-rose-50 hover:text-rose-600"
                                    : "bg-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                                }`}
                              >
                                {groupVisible ? (isArabic ? "ظاهر" : "Shown") : isArabic ? "مخفي" : "Hidden"}
                              </button>
                            </div>

                            {/* Level 4 Leaf Items */}
                            <div className="mt-2 space-y-1">
                              {(group.children || []).length === 0 ? (
                                <p className="text-[11px] text-slate-400">
                                  {isArabic ? "رابط مباشر للقسم" : "Direct category link"}
                                </p>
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
                                          ? "font-semibold text-slate-700 hover:bg-slate-100"
                                          : "text-slate-400 line-through hover:bg-slate-100"
                                      }`}
                                    >
                                      <span className="truncate">{leaf.name}</span>
                                      <span className="flex shrink-0 items-center gap-1.5">
                                        {leaf.products_count > 0 && (
                                          <span className="text-[10px] font-bold tabular-nums text-slate-400">
                                            ({leaf.products_count})
                                          </span>
                                        )}
                                        {leafVisible ? (
                                          <Check className="h-3 w-3 text-emerald-600" />
                                        ) : (
                                          <EyeOff className="h-3 w-3 text-slate-400" />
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
        title={isArabic ? "روابط الصفحات المخصصة في الهيدر (اسحب وأفلت للترتيب)" : "Custom Header & Page Links (Drag & Drop to Reorder)"}
        description={
          isArabic
            ? "أضف أي صفحة من الموقع أو رابط مخصص ليظهر بجانب الأقسام في الهيدر."
            : "Add CMS pages or custom URLs to appear alongside categories on the header bar."
        }
        icon={<Menu className="h-4 w-4" />}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <select
              value={selectedPageSlug}
              onChange={(e) => setSelectedPageSlug(e.target.value)}
              className="h-9 min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
            >
              <option value="">{isArabic ? "اختر صفحة لإضافتها سريعاً..." : "Quick add from CMS Pages..."}</option>
              {pages.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.title} (/pages/{p.slug})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedPageSlug}
              onClick={handleQuickAddPage}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {isArabic ? "إضافة الصفحة" : "Add Page"}
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.show_custom_links}
              onChange={(e) => setConfig((prev) => ({ ...prev, show_custom_links: e.target.checked }))}
              className="h-4 w-4 accent-[#E31824]"
            />
            {isArabic ? "إظهار الروابط المخصصة في الهيدر" : "Show custom links on header"}
          </label>
        </div>

        <div className="space-y-2.5">
          {items.length === 0 ? (
            <p className="py-6 text-center text-xs font-semibold text-slate-400">
              {isArabic ? "لا توجد روابط مخصصة حالياً." : "No custom links yet. Add one above."}
            </p>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragLinkIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropLink(idx)}
                className={`grid gap-3 rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 md:grid-cols-12 md:items-center ${
                  dragLinkIdx === idx ? "opacity-40" : ""
                }`}
              >
                <div className="flex items-center gap-2 md:col-span-3">
                  <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400" />
                  <input
                    type="text"
                    value={item.label_en}
                    placeholder="Label (EN)"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, label_en: e.target.value } : it))
                      )
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold"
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
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="text"
                    value={item.url}
                    placeholder="/pages/about"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it))
                      )
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs"
                  />
                </div>
                <div className="md:col-span-1">
                  <input
                    type="text"
                    value={item.badge || ""}
                    placeholder="Hot"
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, badge: e.target.value } : it))
                      )
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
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
                    className={`rounded-lg px-2.5 py-1.5 text-[10px] font-black cursor-pointer ${
                      item.enabled !== false ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {item.enabled !== false ? (isArabic ? "ظاهر" : "Shown") : isArabic ? "مخفي" : "Hidden"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </WebsiteSectionCard>

      <WebsiteSaveBar saving={saving} onSave={handleSave} />
    </div>
  );
}
