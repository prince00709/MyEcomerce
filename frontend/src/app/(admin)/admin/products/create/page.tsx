"use client";

import { AdminFormCard, AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ProductEditorForm } from "@/components/forms/ProductEditorForm";

export default function AdminCreateProductPage() {
  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title="Add new product"
        subtitle="Create a catalog listing with pricing, stock, media, and vehicle fitment."
      />
      <AdminFormCard className="admin-product-editor-wrap p-3 sm:p-5">
        <ProductEditorForm mode="create" scope="admin" />
      </AdminFormCard>
    </div>
  );
}
