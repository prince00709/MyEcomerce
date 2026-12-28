"use client";

import React, { Suspense } from "react";
import { HeaderStudioShell } from "@/components/admin/website/HeaderStudioShell";

export default function SelectHeaderPage() {
  return (
    <Suspense fallback={null}>
      <HeaderStudioShell initialTab="style" />
    </Suspense>
  );
}
