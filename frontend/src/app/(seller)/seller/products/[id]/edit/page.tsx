"use client";
import { useParams } from "next/navigation";
import { ProductEditorForm } from "@/components/forms/ProductEditorForm";
export default function SellerEditProductPage() {
  const params = useParams<{ id: string }>();
  return <ProductEditorForm mode="edit" scope="seller" productId={params.id} />;
}
