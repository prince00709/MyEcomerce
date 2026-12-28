"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LayoutTemplate, Menu, Palette, SlidersHorizontal } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { SubTabs, type SubTabItem } from "@/components/ui/SubTabs";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import SelectHeaderPanel from "@/components/admin/website/panels/SelectHeaderPanel";
import HeaderSettingsPanel from "@/components/admin/website/panels/HeaderSettingsPanel";
import { HeaderMenuStudioContent } from "@/components/admin/website/panels/HeaderMenuPanel";
import { tr } from "@/lib/i18n";

export type HeaderStudioTab = "style" | "settings" | "menu";

const VALID_TABS: HeaderStudioTab[] = ["style", "settings", "menu"];

export function HeaderStudioShell({
  initialTab = "settings",
}: {
  initialTab?: HeaderStudioTab;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as HeaderStudioTab | null;

  const [activeTab, setActiveTab] = useState<HeaderStudioTab>(
    urlTab && VALID_TABS.includes(urlTab) ? urlTab : initialTab
  );

  useEffect(() => {
    if (urlTab && VALID_TABS.includes(urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
  }, [urlTab, activeTab]);

  const handleTabChange = (next: string) => {
    const tab = (VALID_TABS.includes(next as HeaderStudioTab) ? next : "settings") as HeaderStudioTab;
    setActiveTab(tab);
    router.replace(`/admin/website/header?tab=${tab}`, { scroll: false });
  };

  const tabs: SubTabItem[] = [
    {
      id: "style",
      label: tr("Header Style"),
      icon: <LayoutTemplate className="h-3.5 w-3.5" />,
    },
    {
      id: "settings",
      label: tr("Header Settings"),
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
    },
    {
      id: "menu",
      label: tr("Menu & Mega Menu"),
      icon: <Menu className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Header Studio")}
        subtitle={tr("Pick your storefront header design, customize colors, logo & announcement bar, and manage mega-menu categories all in one place.")}
        badge={tr("3-in-1 Studio")}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-1.5 text-[11px] font-bold text-[var(--admin-muted)]">
            <Palette className="h-3.5 w-3.5 text-[var(--admin-accent-strong)]" />
            {tr("Synced Across All Header Layouts")}
          </span>
        }
      />

      <SubTabs
        items={tabs}
        activeId={activeTab}
        onChange={handleTabChange}
        ariaLabel={tr("Header studio tabs")}
      />

      <AdminTabPanel tabKey={activeTab}>
        {activeTab === "style" && <SelectHeaderPanel />}
        {activeTab === "settings" && <HeaderSettingsPanel />}
        {activeTab === "menu" && <HeaderMenuStudioContent embedded />}
      </AdminTabPanel>
    </div>
  );
}
