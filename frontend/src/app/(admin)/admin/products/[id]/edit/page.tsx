"use client";

import { useParams } from "next/navigation";
import { AdminFormCard } from "@/components/admin/AdminViewPrimitives";
import { ProductEditorForm } from "@/components/forms/ProductEditorForm";

export default function AdminEditProductPage() {
  const params = useParams<{ id: string }>();
  return (
    <AdminFormCard className="admin-product-editor-wrap p-3 sm:p-5">
      <ProductEditorForm mode="edit" scope="admin" productId={params.id} />
    </AdminFormCard>
  );
}
