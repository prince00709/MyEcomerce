"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Layers, LayoutGrid, SlidersHorizontal, Sparkles } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { SubTabs, type SubTabItem } from "@/components/ui/SubTabs";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import SelectHomepagePanel from "@/components/admin/website/panels/SelectHomepagePanel";
import HomepageSectionsPanel from "@/components/admin/website/panels/HomepageSectionsPanel";
import HomepageSettingsPanel from "@/components/admin/website/panels/HomepageSettingsPanel";
import { tr } from "@/lib/i18n";

export type HomepageStudioTab = "layout" | "sections" | "settings";

const VALID_TABS: HomepageStudioTab[] = ["layout", "sections", "settings"];

export function HomepageStudioShell({
  initialTab = "layout",
}: {
  initialTab?: HomepageStudioTab;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as HomepageStudioTab | null;

  const [activeTab, setActiveTab] = useState<HomepageStudioTab>(
    urlTab && VALID_TABS.includes(urlTab) ? urlTab : initialTab
  );

  useEffect(() => {
    if (urlTab && VALID_TABS.includes(urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
  }, [urlTab, activeTab]);

  const handleTabChange = (next: string) => {
    const tab = (VALID_TABS.includes(next as HomepageStudioTab) ? next : "layout") as HomepageStudioTab;
    setActiveTab(tab);
    router.replace(`/admin/website/select-homepage?tab=${tab}`, { scroll: false });
  };

  const tabs: SubTabItem[] = [
    {
      id: "layout",
      label: tr("Layout Theme"),
      icon: <LayoutGrid className="h-3.5 w-3.5" />,
    },
    {
      id: "sections",
      label: tr("Sections & Order"),
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: "settings",
      label: tr("Homepage Settings"),
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={tr("Homepage Studio")}
        subtitle={tr("Choose your storefront layout theme, reorder homepage sections, and customize hero & showcase settings in one unified workspace.")}
        badge={tr("3-in-1 Studio")}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-1.5 text-[11px] font-bold text-[var(--admin-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--admin-accent-strong)]" />
            {tr("Unified Homepage Control")}
          </span>
        }
      />

      <SubTabs
        items={tabs}
        activeId={activeTab}
        onChange={handleTabChange}
        ariaLabel={tr("Homepage studio tabs")}
      />

      <AdminTabPanel tabKey={activeTab}>
        {activeTab === "layout" && <SelectHomepagePanel />}
        {activeTab === "sections" && <HomepageSectionsPanel />}
        {activeTab === "settings" && <HomepageSettingsPanel />}
      </AdminTabPanel>
    </div>
  );
}
