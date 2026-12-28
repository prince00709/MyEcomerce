"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  CheckSquare,
  ChevronDown,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Layers,
  Link2,
  Menu,
  Plus,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { SubTabs, type SubTabItem } from "@/components/ui/SubTabs";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { WebsiteSaveBar, WebsiteSectionCard } from "@/components/admin/website/WebsiteSetupPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse, WebsiteHeaderMenuItem } from "@/types";
import { localizePair, tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

interface HeaderMegaMenuConfig {
  visible_category_ids: number[];
  mega_menu_disabled_category_ids: number[];
  hidden_subcategory_ids: number[];
  subcategory_order: Record<string, number[]>;
  show_all_categories: boolean;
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
  banner?: string | null;
  cover_image?: string | null;
  products_count: number;
  children_count: number;
  children: CategoryNode[];
}

function getCatImg(cat?: CategoryNode | null): string | null {
  if (!cat) return null;
  return cat.icon || cat.banner || cat.cover_image || null;
}

function AdminCatThumb({
  cat,
  size = "sm",
  muted = false,
}: {
  cat: CategoryNode;
  size?: "xs" | "sm" | "md";
  muted?: boolean;
}) {
  const src = getCatImg(cat);
  const dim =
    size === "xs"
      ? "h-4 w-4 rounded-full text-[8px]"
      : size === "md"
        ? "h-9 w-9 rounded-xl text-xs"
        : "h-8 w-8 rounded-lg text-[11px]";
  if (src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={cat.name}
        loading="lazy"
        className={`${dim} shrink-0 border border-[var(--admin-line)] bg-white object-cover ${muted ? "grayscale opacity-60" : ""}`}
      />
    );
  }
  const initial = (cat.name || "?").trim().charAt(0).toUpperCase();
  return (
    <span
      className={`${dim} inline-flex shrink-0 items-center justify-center border border-[var(--admin-line)] bg-[var(--admin-bg)] font-black text-[var(--admin-muted)] ${muted ? "opacity-60" : ""}`}
    >
      {initial}
    </span>
  );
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

type MenuTab = "categories" | "controls" | "links";

const DEFAULT_CONFIG: HeaderMegaMenuConfig = {
  visible_category_ids: [],
  mega_menu_disabled_category_ids: [],
  hidden_subcategory_ids: [],
  subcategory_order: {},
  show_all_categories: true,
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

function collectDescendantIds(node: CategoryNode): number[] {
  const ids: number[] = [];
  for (const child of node.children || []) {
    ids.push(child.id, ...collectDescendantIds(child));
  }
  return ids;
}

function buildCmsPageUrl(slug: string): string {
  const clean = slug.trim().replace(/^\/+/, "");
  if (!clean || clean === "home") return "/";
  return `/${clean}`;
}

export function HeaderMenuStudioContent({ embedded = false }: { embedded?: boolean }) {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<MenuTab>("categories");
  const [items, setItems] = useState<WebsiteHeaderMenuItem[]>([]);
  const [savedItems, setSavedItems] = useState<WebsiteHeaderMenuItem[]>([]);
  const [config, setConfig] = useState<HeaderMegaMenuConfig>(DEFAULT_CONFIG);
  const [savedConfig, setSavedConfig] = useState<HeaderMegaMenuConfig>(DEFAULT_CONFIG);
  const [selectedMainId, setSelectedMainId] = useState<number | null>(null);
  const [checkedMainIds, setCheckedMainIds] = useState<number[]>([]);
  const [selectedPageSlug, setSelectedPageSlug] = useState("");
  const [catSearch, setCatSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const [dragLinkIdx, setDragLinkIdx] = useState<number | null>(null);
  const [dragSubIdx, setDragSubIdx] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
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
        show_all_categories: data.config.show_all_categories !== false,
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

  const categories = useMemo(() => data?.categories || [], [data?.categories]);
  const pages = useMemo(() => data?.pages || [], [data?.pages]);

  const visibleMainSet = useMemo(() => new Set(config.visible_category_ids), [config.visible_category_ids]);
  const hiddenSubSet = useMemo(() => new Set(config.hidden_subcategory_ids), [config.hidden_subcategory_ids]);
  const megaDisabledSet = useMemo(
    () => new Set(config.mega_menu_disabled_category_ids),
    [config.mega_menu_disabled_category_ids]
  );

  // Ordered visible Level 1 followed by hidden Level 1
  const orderedAllMain = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    const visible = config.visible_category_ids
      .map((id) => byId.get(id))
      .filter((c): c is CategoryNode => Boolean(c));
    const hidden = categories.filter((c) => !visibleMainSet.has(c.id));
    return [...visible, ...hidden];
  }, [categories, config.visible_category_ids, visibleMainSet]);

  const orderedVisibleMain = useMemo(
    () => orderedAllMain.filter((c) => visibleMainSet.has(c.id)),
    [orderedAllMain, visibleMainSet]
  );

  const filteredMain = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return orderedAllMain;
    return orderedAllMain.filter((cat) => {
      if (cat.name.toLowerCase().includes(q)) return true;
      return (cat.children || []).some(
        (sub) =>
          sub.name.toLowerCase().includes(q) ||
          (sub.children || []).some((l3) => l3.name.toLowerCase().includes(q))
      );
    });
  }, [orderedAllMain, catSearch]);

  const activeMain = useMemo(() => {
    if (selectedMainId !== null) {
      const found = categories.find((c) => c.id === selectedMainId);
      if (found) return found;
    }
    return orderedAllMain[0] || null;
  }, [categories, orderedAllMain, selectedMainId]);

  const orderedSubcategories = useMemo(() => {
    if (!activeMain) return [];
    const customOrder = config.subcategory_order[String(activeMain.id)] || [];
    if (customOrder.length === 0) return activeMain.children || [];
    const byId = new Map((activeMain.children || []).map((c) => [c.id, c]));
    const ordered: CategoryNode[] = [];
    customOrder.forEach((id) => {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        byId.delete(id);
      }
    });
    byId.forEach((c) => ordered.push(c));
    return ordered;
  }, [activeMain, config.subcategory_order]);

  // --- Bulk & Individual Level 1 Actions (all with SweetAlert2 confirmation) ---
  const handleShowAllLevel1 = async () => {
    const ok = await confirmAction({
      title: tr("Show all Level 1 categories on header?"),
      text: tr("All {count} top-level categories and their mega menus will be enabled on the header bar.", {
        count: categories.length,
      }),
      confirmButtonText: tr("Yes, Show All"),
      icon: "question",
    });
    if (!ok) return;
    setConfig((prev) => ({
      ...prev,
      visible_category_ids: categories.map((c) => c.id),
      mega_menu_disabled_category_ids: [],
    }));
  };

  const handleHideAllLevel1 = async () => {
    const ok = await confirmAction({
      title: tr("Hide all Level 1 categories from header?"),
      text: tr("All top-level category pills will be hidden from the header bar (the All Categories dropdown can still show them)."),
      confirmButtonText: tr("Yes, Hide All"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setConfig((prev) => ({
      ...prev,
      visible_category_ids: [],
    }));
  };

  const handleBulkSelectedLevel1 = async (show: boolean) => {
    if (checkedMainIds.length === 0) return;
    const ok = await confirmAction({
      title: show
        ? tr("Show {count} selected categories on header?", { count: checkedMainIds.length })
        : tr("Hide {count} selected categories from header?", { count: checkedMainIds.length }),
      text: tr("Click Save Changes below when ready to publish."),
      confirmButtonText: show ? tr("Yes, Show Selected") : tr("Yes, Hide Selected"),
      icon: show ? "question" : "warning",
      danger: !show,
    });
    if (!ok) return;
    setConfig((prev) => {
      const current = new Set(prev.visible_category_ids);
      if (show) {
        checkedMainIds.forEach((id) => current.add(id));
      } else {
        checkedMainIds.forEach((id) => current.delete(id));
      }
      return { ...prev, visible_category_ids: Array.from(current) };
    });
    setCheckedMainIds([]);
  };

  const handleToggleSingleMain = async (cat: CategoryNode) => {
    const currentlyShown = visibleMainSet.has(cat.id);
    const ok = await confirmAction({
      title: currentlyShown
        ? tr('Hide "{name}" from header?', { name: cat.name })
        : tr('Show "{name}" on header?', { name: cat.name }),
      text: tr("Remember to click Save Changes to publish."),
      confirmButtonText: currentlyShown ? tr("Yes, Hide") : tr("Yes, Show"),
      icon: "question",
    });
    if (!ok) return;
    setConfig((prev) => {
      const exists = prev.visible_category_ids.includes(cat.id);
      return {
        ...prev,
        visible_category_ids: exists
          ? prev.visible_category_ids.filter((id) => id !== cat.id)
          : [...prev.visible_category_ids, cat.id],
      };
    });
  };

  const handleToggleMainMega = async (cat: CategoryNode) => {
    const currentlyDisabled = megaDisabledSet.has(cat.id);
    const ok = await confirmAction({
      title: currentlyDisabled
        ? tr('Enable Mega Menu dropdown for "{name}"?', { name: cat.name })
        : tr('Disable Mega Menu dropdown for "{name}"?', { name: cat.name }),
      text: currentlyDisabled
        ? tr("Hovering this category will open its subcategory mega menu.")
        : tr("This category will act as a direct link without a dropdown."),
      confirmButtonText: currentlyDisabled ? tr("Yes, Enable") : tr("Yes, Disable"),
      icon: "question",
    });
    if (!ok) return;
    setConfig((prev) => {
      const disabled = prev.mega_menu_disabled_category_ids.includes(cat.id);
      return {
        ...prev,
        mega_menu_disabled_category_ids: disabled
          ? prev.mega_menu_disabled_category_ids.filter((id) => id !== cat.id)
          : [...prev.mega_menu_disabled_category_ids, cat.id],
      };
    });
  };

  const moveVisibleMain = async (catId: number, dir: -1 | 1) => {
    const ok = await confirmAction({
      title: dir < 0 ? tr("Move category earlier in header?") : tr("Move category later in header?"),
      text: tr("Click Save Menu below to publish the updated order."),
      confirmButtonText: tr("Yes, Reorder"),
      icon: "question",
    });
    if (!ok) return;
    setConfig((prev) => {
      const idx = prev.visible_category_ids.indexOf(catId);
      if (idx < 0) return prev;
      return {
        ...prev,
        visible_category_ids: reorderArray(prev.visible_category_ids, idx, idx + dir),
      };
    });
  };

  // --- Bulk & Individual Level 2/3 Actions ---
  const handleBulkSubcategoriesForActive = async (show: boolean) => {
    if (!activeMain) return;
    const allDesc = collectDescendantIds(activeMain);
    if (allDesc.length === 0) return;
    const ok = await confirmAction({
      title: show
        ? tr('Show all subcategories under "{name}"?', { name: activeMain.name })
        : tr('Hide all subcategories under "{name}"?', { name: activeMain.name }),
      text: tr("{count} nested subcategories will be updated.", { count: allDesc.length }),
      confirmButtonText: show ? tr("Yes, Show All") : tr("Yes, Hide All"),
      icon: show ? "question" : "warning",
      danger: !show,
    });
    if (!ok) return;
    setConfig((prev) => {
      const hidden = new Set(prev.hidden_subcategory_ids);
      if (show) {
        allDesc.forEach((id) => hidden.delete(id));
      } else {
        allDesc.forEach((id) => hidden.add(id));
      }
      return { ...prev, hidden_subcategory_ids: Array.from(hidden) };
    });
  };

  const handleToggleSubOrChild = async (node: CategoryNode) => {
    const currentlyHidden = hiddenSubSet.has(node.id);
    const ok = await confirmAction({
      title: currentlyHidden
        ? tr('Show "{name}" in Mega Menu?', { name: node.name })
        : tr('Hide "{name}" from Mega Menu?', { name: node.name }),
      confirmButtonText: currentlyHidden ? tr("Yes, Show") : tr("Yes, Hide"),
      icon: "question",
    });
    if (!ok) return;
    setConfig((prev) => {
      const hidden = prev.hidden_subcategory_ids.includes(node.id);
      return {
        ...prev,
        hidden_subcategory_ids: hidden
          ? prev.hidden_subcategory_ids.filter((id) => id !== node.id)
          : [...prev.hidden_subcategory_ids, node.id],
      };
    });
  };

  const handleDropSub = async (targetIdx: number) => {
    if (!activeMain || dragSubIdx === null || dragSubIdx === targetIdx) {
      setDragSubIdx(null);
      return;
    }
    const fromIdx = dragSubIdx;
    setDragSubIdx(null);
    const ok = await confirmAction({
      title: tr("Reorder subcategories?"),
      text: tr("Click Save Menu below to publish this subcategory order."),
      confirmButtonText: tr("Yes, Reorder"),
      icon: "question",
    });
    if (!ok) return;
    const reorderedIds = reorderArray(
      orderedSubcategories.map((s) => s.id),
      fromIdx,
      targetIdx
    );
    setConfig((prev) => ({
      ...prev,
      subcategory_order: { ...prev.subcategory_order, [String(activeMain.id)]: reorderedIds },
    }));
  };

  // --- Custom Links & CMS Pages ---
  const addItem = async (preset?: { label_en: string; label_ar?: string; url: string }) => {
    const ok = await confirmAction({
      title: preset
        ? tr('Add "{label}" to header menu?', { label: preset.label_en })
        : tr("Add a new custom header link?"),
      text: preset
        ? tr("This link ({url}) will be added to your custom navigation links.", { url: preset.url })
        : tr("A new editable link row will be added."),
      confirmButtonText: tr("Yes, Add"),
      icon: "question",
    });
    if (!ok) return;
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

  const handleQuickAddPage = async () => {
    if (!selectedPageSlug) return;
    const page = pages.find((p) => p.slug === selectedPageSlug);
    if (!page) return;
    await addItem({
      label_en: page.title,
      label_ar: page.title,
      url: buildCmsPageUrl(page.slug),
    });
    setSelectedPageSlug("");
  };

  const handleRemoveLink = async (idx: number, label: string) => {
    const ok = await confirmAction({
      title: tr("Remove custom link?"),
      text: tr('"{label}" will be removed from the header navigation bar.', { label }),
      confirmButtonText: tr("Yes, Remove"),
      danger: true,
    });
    if (!ok) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleDiscard = async () => {
    const ok = await confirmAction({
      title: tr("Discard unsaved menu changes?"),
      text: tr("All unsaved category, subcategory, and link edits will be reverted."),
      confirmButtonText: tr("Yes, Discard"),
      danger: true,
    });
    if (!ok) return;
    setItems(savedItems);
    setConfig(savedConfig);
    setCheckedMainIds([]);
  };

  const handleSave = async () => {
    const ok = await confirmAction({
      title: tr("Save header & mega menu changes?"),
      text: tr("Your storefront navigation bar, All Categories dropdown, and custom links will go live immediately."),
      confirmButtonText: tr("Yes, Save Menu"),
      icon: "question",
    });
    if (!ok) return;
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
        tr("Navigation structure, All Categories mega-menu, and custom links are now live.")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const allMainSelected = filteredMain.length > 0 && filteredMain.every((c) => checkedMainIds.includes(c.id));

  const subTabs: SubTabItem[] = [
    {
      id: "categories",
      label: tr("Categories & Mega Menu"),
      icon: <Layers className="h-3.5 w-3.5" />,
      badge: orderedVisibleMain.length,
    },
    {
      id: "controls",
      label: tr("Header Bar Controls"),
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
    },
    {
      id: "links",
      label: tr("Custom Links & CMS Pages"),
      icon: <Link2 className="h-3.5 w-3.5" />,
      badge: items.filter((i) => i.enabled !== false).length,
    },
  ];

  return (
    <div className="space-y-6 pb-24">
      {!embedded && (
        <AdminPageHeader
          title={tr("Header & Mega Menu Studio")}
          subtitle={tr("Bulk show/hide Level 1 categories, organize Level 2 & Level 3 mega menus, toggle the dynamic All Categories dropdown, and attach CMS pages.")}
          badge={tr("{shown}/{total} Level 1 Shown", {
            shown: orderedVisibleMain.length,
            total: categories.length,
          })}
          actions={
            <button
              type="button"
              onClick={() => void addItem()}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {tr("Add Custom Link")}
            </button>
          }
        />
      )}
      <ContentTranslationsPanel embedded prefix="settings:header_menu_items:" />

      <StatStrip
        items={[
          { label: tr("Visible Level 1"), value: `${orderedVisibleMain.length} / ${categories.length}`, tone: "success" },
          {
            label: tr("All Categories Mega"),
            value: config.show_all_categories ? tr("Enabled") : tr("Hidden"),
            tone: config.show_all_categories ? "success" : "warning",
          },
          { label: tr("Hidden Subcategories"), value: config.hidden_subcategory_ids.length },
          { label: tr("Active Custom Links"), value: items.filter((i) => i.enabled !== false).length },
        ]}
      />

      {/* COMPACT LIVE HEADER BAR PREVIEW */}
      <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-black text-[var(--admin-ink)]">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            {tr("Live Header Bar Preview")}
          </span>
          <span className="text-[11px] font-semibold text-[var(--admin-muted)]">
            {tr("Reflects your current toggles before saving")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-2.5">
          {config.show_all_categories && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-extrabold text-white">
              <Menu className="h-3 w-3" /> {tr("All Categories")} <ChevronDown className="h-3 w-3" />
            </span>
          )}
          {orderedVisibleMain.map((cat) => (
            <span
              key={cat.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-ink)]"
            >
              <AdminCatThumb cat={cat} size="xs" />
              <span>{cat.name}</span>
              {!megaDisabledSet.has(cat.id) && (cat.children?.length || 0) > 0 && (
                <ChevronDown className="h-3 w-3 opacity-60" />
              )}
            </span>
          ))}
          {config.show_custom_links &&
            items
              .filter((i) => i.enabled !== false)
              .map((l) => (
                <span
                  key={l.id}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-accent-strong)]/30 bg-[var(--admin-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-accent-strong)]"
                >
                  {localizePair(l.label_en, isArabic && l.label_ar ? l.label_ar : undefined)}
                </span>
              ))}
          {orderedVisibleMain.length === 0 && !config.show_all_categories && (
            <span className="text-xs text-[var(--admin-muted)]">{tr("No categories visible on header.")}</span>
          )}
        </div>
      </div>

      {/* SMOOTH SUBTABS */}
      <SubTabs
        items={subTabs}
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as MenuTab)}
        ariaLabel={tr("Header menu builder sections")}
      />

      <AdminTabPanel tabKey={activeTab} className="space-y-6">
        {/* TAB 1: BULK LEVEL 1 + LEVEL 2/3 MANAGER */}
        {activeTab === "categories" && (
          <div className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
            {/* TOP BULK ACTION TOOLBAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (allMainSelected) setCheckedMainIds([]);
                    else setCheckedMainIds(filteredMain.map((c) => c.id));
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
                >
                  {allMainSelected ? <CheckSquare className="h-3.5 w-3.5 text-emerald-600" /> : <Square className="h-3.5 w-3.5" />}
                  {allMainSelected ? tr("Clear Selection") : tr("Select All L1")}
                </button>

                {checkedMainIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleBulkSelectedLevel1(true)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 active:scale-[0.97] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" /> {tr("Show Selected ({n})", { n: checkedMainIds.length })}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkSelectedLevel1(false)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 active:scale-[0.97] cursor-pointer"
                    >
                      <EyeOff className="h-3.5 w-3.5" /> {tr("Hide Selected ({n})", { n: checkedMainIds.length })}
                    </button>
                  </>
                )}

                <span className="hidden h-5 w-px bg-[var(--admin-line)] sm:inline-block" />

                <button
                  type="button"
                  onClick={() => void handleShowAllLevel1()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-500/20 active:scale-[0.97] cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" /> {tr("Show All L1")}
                </button>
                <button
                  type="button"
                  onClick={() => void handleHideAllLevel1()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-bold text-rose-700 hover:bg-rose-500/20 active:scale-[0.97] cursor-pointer"
                >
                  <EyeOff className="h-3.5 w-3.5" /> {tr("Hide All L1")}
                </button>

                <span className="hidden h-5 w-px bg-[var(--admin-line)] sm:inline-block" />

                <button
                  type="button"
                  onClick={async () => {
                    const nextOn = !config.show_all_categories;
                    const ok = await confirmAction({
                      title: nextOn
                        ? tr('Show "All Categories" mega dropdown?')
                        : tr('Hide "All Categories" mega dropdown?'),
                      text: tr("Click Save Menu below to publish this change live."),
                      confirmButtonText: nextOn ? tr("Yes, Show") : tr("Yes, Hide"),
                      icon: "question",
                    });
                    if (!ok) return;
                    setConfig((prev) => ({ ...prev, show_all_categories: nextOn }));
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer ${
                    config.show_all_categories
                      ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-800"
                      : "border-dashed border-rose-400 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20"
                  }`}
                >
                  {config.show_all_categories ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {config.show_all_categories ? tr("All Categories: Shown") : tr("All Categories: Hidden")}
                </button>
              </div>

              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  type="text"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder={tr("Search Level 1, 2, or 3 categories...")}
                  className="h-8 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] ps-8 pe-3 text-xs font-medium text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                />
              </div>
            </div>

            {/* SPLIT PANE: LEFT = LEVEL 1 CHECKLIST | RIGHT = LEVEL 2 & 3 TREE */}
            <div className="grid min-h-[460px] lg:grid-cols-12">
              {/* LEFT: LEVEL 1 CATEGORIES */}
              <div className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/35 p-3.5 lg:col-span-5 lg:border-b-0 lg:border-e">
                <div className="mb-2 flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                  <span>{tr("Level 1 Departments ({n})", { n: filteredMain.length })}</span>
                  <span>{tr("Order · Header · Mega")}</span>
                </div>

                <div className="max-h-[520px] space-y-1.5 overflow-y-auto pe-1">
                  {filteredMain.map((cat) => {
                    const isShown = visibleMainSet.has(cat.id);
                    const isSelected = activeMain?.id === cat.id;
                    const isChecked = checkedMainIds.includes(cat.id);
                    const hasMega = !megaDisabledSet.has(cat.id);
                    const visibleIdx = config.visible_category_ids.indexOf(cat.id);

                    return (
                      <div
                        key={cat.id}
                        onClick={() => setSelectedMainId(cat.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition cursor-pointer ${
                          isSelected
                            ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)]/50 shadow-2xs"
                            : isShown
                              ? "border-[var(--admin-line)] bg-[var(--admin-card)] hover:border-[var(--admin-ink)]/30"
                              : "border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)]/60 opacity-75"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() =>
                              setCheckedMainIds((prev) =>
                                prev.includes(cat.id) ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                              )
                            }
                            className="h-4 w-4 shrink-0 cursor-pointer rounded"
                            aria-label={tr("Select {name}", { name: cat.name })}
                          />
                          <AdminCatThumb cat={cat} size="sm" muted={!isShown} />
                          <div className="min-w-0 flex-1">
                            <p className={`truncate text-xs font-extrabold text-[var(--admin-ink)] ${!isShown ? "line-through opacity-70" : ""}`}>
                              {cat.name}
                            </p>
                            <p className="text-[10px] font-semibold text-[var(--admin-muted)]">
                              {cat.children_count} {tr("subs")} · {cat.products_count} {tr("products")}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {isShown && (
                            <>
                              <button
                                type="button"
                                disabled={visibleIdx <= 0}
                                onClick={() => moveVisibleMain(cat.id, -1)}
                                title={tr("Move up")}
                                className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={visibleIdx >= config.visible_category_ids.length - 1}
                                onClick={() => moveVisibleMain(cat.id, 1)}
                                title={tr("Move down")}
                                className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleSingleMain(cat)}
                            title={isShown ? tr("Hide from header") : tr("Show on header")}
                            className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-[10px] font-extrabold transition cursor-pointer ${
                              isShown
                                ? "bg-emerald-500/15 text-emerald-700 hover:bg-rose-500/15 hover:text-rose-700"
                                : "bg-[var(--admin-line)] text-[var(--admin-muted)] hover:bg-emerald-500/15 hover:text-emerald-700"
                            }`}
                          >
                            {isShown ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            {isShown ? tr("Shown") : tr("Hidden")}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleMainMega(cat)}
                            title={hasMega ? tr("Mega Menu ON (click to disable)") : tr("Mega Menu OFF (click to enable)")}
                            className={`flex h-6 w-6 items-center justify-center rounded-md border text-[10px] font-black cursor-pointer ${
                              hasMega
                                ? "border-blue-500/30 bg-blue-500/10 text-blue-700"
                                : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                            }`}
                          >
                            M
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT: SELECTED LEVEL 1 -> LEVEL 2 & LEVEL 3 SUBCATEGORIES */}
              <div className="p-5 lg:col-span-7">
                {!activeMain ? (
                  <p className="py-12 text-center text-xs text-[var(--admin-muted)]">
                    {tr("Select a Level 1 category on the left to manage its subcategories.")}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] pb-3">
                      <div className="flex items-center gap-2.5">
                        <AdminCatThumb cat={activeMain} size="md" />
                        <div>
                          <h3 className="text-sm font-black text-[var(--admin-ink)]">{activeMain.name}</h3>
                          <p className="text-[11px] text-[var(--admin-muted)]">
                            {orderedSubcategories.length} {tr("Level 2 Subcategories — drag cards to reorder, click pills to show/hide")}
                          </p>
                        </div>
                      </div>
                      {orderedSubcategories.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleBulkSubcategoriesForActive(true)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" /> {tr("Show All Subs")}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleBulkSubcategoriesForActive(false)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <EyeOff className="h-3 w-3" /> {tr("Hide All Subs")}
                          </button>
                        </div>
                      )}
                    </div>

                    {orderedSubcategories.length === 0 ? (
                      <p className="py-10 text-center text-xs text-[var(--admin-muted)]">
                        {tr("No subcategories under this department. Clicking it links directly to its products.")}
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {orderedSubcategories.map((sub, idx) => {
                          const subVisible = !hiddenSubSet.has(sub.id);
                          return (
                            <div
                              key={sub.id}
                              draggable
                              onDragStart={() => setDragSubIdx(idx)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={() => handleDropSub(idx)}
                              className={`rounded-xl border p-3 transition ${
                                subVisible
                                  ? "border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xs"
                                  : "border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)]/60 opacity-65"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-[var(--admin-muted)]" />
                                  <AdminCatThumb cat={sub} size="md" muted={!subVisible} />
                                  <div className="min-w-0">
                                    <span className={`block truncate text-xs font-extrabold text-[var(--admin-ink)] ${!subVisible ? "line-through" : ""}`}>
                                      {sub.name}
                                    </span>
                                    <span className="block text-[10px] font-semibold text-[var(--admin-muted)]">
                                      {sub.children.length} {tr("L3")} · {sub.products_count} {tr("products")}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleSubOrChild(sub)}
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold cursor-pointer ${
                                    subVisible
                                      ? "bg-emerald-500/15 text-emerald-700"
                                      : "bg-[var(--admin-line)] text-[var(--admin-muted)]"
                                  }`}
                                >
                                  {subVisible ? tr("Shown") : tr("Hidden")}
                                </button>
                              </div>

                              {(sub.children || []).length > 0 && (
                                <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[var(--admin-line)] pt-2">
                                  {sub.children.map((leaf) => {
                                    const leafVisible = subVisible && !hiddenSubSet.has(leaf.id);
                                    return (
                                      <button
                                        key={leaf.id}
                                        type="button"
                                        disabled={!subVisible}
                                        onClick={() => void handleToggleSubOrChild(leaf)}
                                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer disabled:cursor-not-allowed ${
                                          leafVisible
                                            ? "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-rose-400"
                                            : "border-dashed border-[var(--admin-line)] text-[var(--admin-muted)] line-through"
                                        }`}
                                      >
                                        {getCatImg(leaf) ? (
                                          <AdminCatThumb cat={leaf} size="xs" muted={!leafVisible} />
                                        ) : leafVisible ? (
                                          <Check className="h-2.5 w-2.5 text-emerald-600" />
                                        ) : (
                                          <EyeOff className="h-2.5 w-2.5" />
                                        )}
                                        <span>{leaf.name}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: HEADER BAR CONTROLS */}
        {activeTab === "controls" && (
          <WebsiteSectionCard
            title={tr("Header Action Buttons & Mega Dropdown")}
            description={tr("Choose which navigation modules appear on the storefront header bar. Every toggle confirms before applying.")}
            icon={<SlidersHorizontal className="h-4 w-4" />}
          >
            <div className="grid gap-3 md:grid-cols-2">
              {(
                [
                  {
                    key: "show_all_categories" as const,
                    label: tr("All Categories Mega Dropdown"),
                    desc: tr("Shows All Categories → Subcategories → Top Products dynamically on hover/click."),
                    icon: Layers,
                  },
                  {
                    key: "show_shop_by_brand" as const,
                    label: tr("Shop by Brand"),
                    desc: tr("Displays the brands directory dropdown in the navigation bar."),
                    icon: Award,
                  },
                  {
                    key: "show_quick_order" as const,
                    label: tr("Quick Order"),
                    desc: tr("Direct link to fast SKU/bulk order entry."),
                    icon: FileSpreadsheet,
                  },
                  {
                    key: "show_rfq" as const,
                    label: tr("Bulk RFQ"),
                    desc: tr("Shows the Request for Quote shortcut for wholesale buyers."),
                    icon: FileText,
                  },
                  {
                    key: "show_custom_links" as const,
                    label: tr("Custom Header Links"),
                    desc: tr("Shows your custom & CMS page links configured in Tab 3."),
                    icon: Link2,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const on = Boolean(config[item.key]);
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-extrabold text-[var(--admin-ink)]">{item.label}</p>
                        <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">{item.desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      dir="ltr"
                      role="switch"
                      aria-checked={on}
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: on
                            ? tr('Disable "{label}"?', { label: item.label })
                            : tr('Enable "{label}"?', { label: item.label }),
                          text: tr("Click Save Menu below to publish this change live."),
                          confirmButtonText: on ? tr("Yes, Disable") : tr("Yes, Enable"),
                          icon: "question",
                        });
                        if (!ok) return;
                        setConfig((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        on ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          on ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </WebsiteSectionCard>
        )}

        {/* TAB 3: CUSTOM LINKS & CMS PAGES */}
        {activeTab === "links" && (
          <WebsiteSectionCard
            title={tr("Custom Header Links & CMS Pages")}
            description={tr("Attach CMS policy/custom pages in 1 click or add custom navigation links. Drag rows to reorder.")}
            icon={<Link2 className="h-4 w-4" />}
            actions={
              <button
                type="button"
                onClick={() => void addItem()}
                className="admin-accent-btn inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-extrabold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> {tr("Add Custom Link")}
              </button>
            }
          >
            <div className="space-y-4">
              {/* Quick Add CMS Page */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3.5">
                <select
                  value={selectedPageSlug}
                  onChange={(e) => setSelectedPageSlug(e.target.value)}
                  className="h-9 min-w-[220px] flex-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)]"
                >
                  <option value="">{tr("Pick a CMS page to add to header menu...")}</option>
                  {pages.map((p) => (
                    <option key={p.id} value={p.slug}>
                      {p.title} ({buildCmsPageUrl(p.slug)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedPageSlug}
                  onClick={() => void handleQuickAddPage()}
                  className="admin-accent-btn inline-flex h-9 items-center gap-1 rounded-xl px-4 text-xs font-extrabold disabled:opacity-45 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> {tr("Add CMS Page")}
                </button>
              </div>

              {/* Links List */}
              {items.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--admin-muted)]">
                  {tr("No custom header links yet.")}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {items.map((item, idx) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => setDragLinkIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragLinkIdx === null || dragLinkIdx === idx) {
                          setDragLinkIdx(null);
                          return;
                        }
                        setItems((prev) => reorderArray(prev, dragLinkIdx, idx));
                        setDragLinkIdx(null);
                      }}
                      className="grid gap-2.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-3 md:grid-cols-12 md:items-center"
                    >
                      <div className="flex items-center gap-2 md:col-span-3">
                        <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--admin-muted)]" />
                        <input
                          type="text"
                          value={item.label_en}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, label_en: e.target.value } : it))
                            )
                          }
                          placeholder={tr("Label (EN)")}
                          className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs font-bold text-[var(--admin-ink)]"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <input
                          type="text"
                          dir="rtl"
                          value={item.label_ar || ""}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, label_ar: e.target.value } : it))
                            )
                          }
                          placeholder={tr("Label (AR)")}
                          className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs text-[var(--admin-ink)]"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <input
                          type="text"
                          dir="ltr"
                          value={item.url}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it))
                            )
                          }
                          placeholder="/flash-deals"
                          className="h-9 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 font-mono text-xs text-[var(--admin-ink)]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2 md:col-span-3">
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--admin-ink)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.enabled !== false}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, enabled: e.target.checked } : it))
                              )
                            }
                          />
                          {tr("On")}
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleRemoveLink(idx, item.label_en)}
                          title={tr("Remove link")}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </WebsiteSectionCard>
        )}
      </AdminTabPanel>

      <WebsiteSaveBar
        saving={saving}
        dirty={isDirty}
        onSave={() => void handleSave()}
        onReset={() => void handleDiscard()}
        label={tr("Save Header & Mega Menu")}
        hint={
          isDirty
            ? tr("You have unsaved header navigation changes.")
            : tr("Header menu is synced with the live storefront.")
        }
      />
    </div>
  );
}

export default function HeaderMenuPage() {
  return <HeaderMenuStudioContent />;
}
