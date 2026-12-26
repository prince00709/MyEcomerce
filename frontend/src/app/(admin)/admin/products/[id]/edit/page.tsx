"use client";

import { useParams } from "next/navigation";
import { AdminFormCard, AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ProductEditorForm } from "@/components/forms/ProductEditorForm";
import { tr } from "@/lib/i18n";
import { ContentTranslationsPanel } from "@/components/admin/translations/ContentTranslationsPanel";

export default function AdminEditProductPage() {
  const params = useParams<{ id: string }>();
  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title={tr("Edit product")}
        subtitle={tr("Update catalog details, pricing, stock, media, and SEO details.")}
      />
      <AdminFormCard className="admin-product-editor-wrap p-3 sm:p-5">
        <ProductEditorForm mode="edit" scope="admin" productId={params.id} />
      </AdminFormCard>
      {Number(params.id) > 0 && (
        <ContentTranslationsPanel embedded section="products" entityId={Number(params.id)} />
      )}
    </div>
  );
}
