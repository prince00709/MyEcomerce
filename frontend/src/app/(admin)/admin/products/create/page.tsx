"use client";

import { AdminFormCard, AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ProductEditorForm } from "@/components/forms/ProductEditorForm";
import { tr } from "@/lib/i18n";

export default function AdminCreateProductPage() {
  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title={tr("Add new product")}
        subtitle={tr("Create a catalog listing with pricing, stock, media, and SEO details.")}
      />
      <AdminFormCard className="admin-product-editor-wrap p-3 sm:p-5">
        <ProductEditorForm mode="create" scope="admin" />
      </AdminFormCard>
    </div>
  );
}
