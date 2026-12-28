"use client";

import React, { Suspense } from "react";
import { HomepageStudioShell } from "@/components/admin/website/HomepageStudioShell";

export default function AdminHomepageManagerPage() {
  return (
    <Suspense fallback={null}>
      <HomepageStudioShell initialTab="sections" />
    </Suspense>
  );
}
