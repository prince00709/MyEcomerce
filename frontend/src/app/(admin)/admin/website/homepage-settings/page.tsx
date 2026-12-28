"use client";

import React, { Suspense } from "react";
import { HomepageStudioShell } from "@/components/admin/website/HomepageStudioShell";

export default function HomepageSettingsPage() {
  return (
    <Suspense fallback={null}>
      <HomepageStudioShell initialTab="settings" />
    </Suspense>
  );
}
