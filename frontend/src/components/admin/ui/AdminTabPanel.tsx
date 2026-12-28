"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface AdminTabPanelProps {
  /** Current active tab identifier; changing it triggers a crisp GPU-composited entrance. */
  tabKey: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Unified tab content container for admin pages.
 * Runs a single, fast (<200ms) GPU-composited transform + opacity entrance
 * without unmounting the parent page or causing post-load flicker.
 */
export function AdminTabPanel({ tabKey, children, className }: AdminTabPanelProps) {
  return (
    <div key={tabKey} className={cn("admin-tab-panel-enter", className)}>
      {children}
    </div>
  );
}
