"use client";

import { AdminFormCard } from "@/components/admin/AdminViewPrimitives";
import { ProductEditorForm } from "@/components/forms/ProductEditorForm";

export default function AdminCreateProductPage() {
  return (
    <AdminFormCard className="admin-product-editor-wrap p-3 sm:p-5">
      <ProductEditorForm mode="create" scope="admin" />
    </AdminFormCard>
  );
}
