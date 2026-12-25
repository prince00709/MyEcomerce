"use client";

import React, { Suspense } from "react";
import { useParams } from "next/navigation";
import { CatalogExplorer } from "@/components/storefront/CatalogExplorer";
import { ProductGridSkeleton } from "@/components/skeletons";

export default function CategoryDetailPage() {
  const params = useParams<{ slug: string }>();
  return (
    <Suspense fallback={<div className="sg-container py-10"><ProductGridSkeleton count={8} /></div>}>
      <CatalogExplorer fixedCategorySlug={params.slug} />
    </Suspense>
  );
}
