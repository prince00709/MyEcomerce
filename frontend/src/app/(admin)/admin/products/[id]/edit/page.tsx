"use client";

import { useParams } from "next/navigation";
import { AdminFormCard, AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ProductEditorForm } from "@/components/forms/ProductEditorForm";

export default function AdminEditProductPage() {
  const params = useParams<{ id: string }>();
  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title="Edit product"
        subtitle="Update catalog details, pricing, stock, media, and vehicle fitment."
      />
      <AdminFormCard className="admin-product-editor-wrap p-3 sm:p-5">
        <ProductEditorForm mode="edit" scope="admin" productId={params.id} />
      </AdminFormCard>
    </div>
  );
}
