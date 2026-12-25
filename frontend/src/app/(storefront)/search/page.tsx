import React, { Suspense } from "react";
import { CatalogExplorer } from "@/components/storefront/CatalogExplorer";
import { ProductGridSkeleton } from "@/components/skeletons";

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="sg-container py-10"><ProductGridSkeleton count={8} /></div>}>
      <CatalogExplorer />
    </Suspense>
  );
}
