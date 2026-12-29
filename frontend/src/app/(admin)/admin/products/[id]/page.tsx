"use client";

import React, { useMemo, useState } from "react";
import { baseCurrencySymbol } from "@/lib/currency";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Clipboard,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Flame,
  Globe,
  Layers,
  Loader2,
  Package,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface MediaFile {
  id: number;
  url: string;
  file_original_name: string;
  type?: string;
}

interface VariantRow {
  variant: string;
  price: number;
  sku: string;
  qty: number;
  image_url?: string | null;
}

interface AdminProductDetail {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  category_name: string | null;
  brand_id: number | null;
  brand_name: string | null;
  added_by: string;
  seller_name: string;
  unit?: string;
  weight?: number;
  barcode?: string;
  tags?: string[];
  unit_price: number;
  unit_price_formatted: string;
  discount: number;
  discount_type: string;
  current_stock: number;
  min_qty: number;
  num_of_sale: number;
  sku: string | null;
  oem_number: string | null;
  part_number: string | null;
  part_type: string;
  description: string | null;
  thumbnail_url: string | null;
  photos_files?: MediaFile[];
  pdf_files?: MediaFile[];
  variants?: VariantRow[];
  refundable?: boolean;
  refund_note_text?: string | null;
  warranty_note_text?: string | null;
  shipping_type?: string;
  shipping_cost?: number;
  est_shipping_days?: number | null;
  meta_title?: string;
  meta_description?: string;
  published: boolean;
  approved: boolean;
  featured: boolean;
  todays_deal: boolean;
}

type DetailTab = "overview" | "variants" | "shipping" | "seo";

export default function AdminProductViewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isArabic } = useApp();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const { data: product, isLoading } = useQuery({
    queryKey: ["admin-product-detail", id],
    queryFn: async () => (await apiClient.get<ApiResponse<AdminProductDetail>>(`/admin/products/${id}`)).data.data,
  });

  const flagMutation = useMutation({
    mutationFn: async (patch: Record<string, boolean>) => apiClient.patch(`/admin/products/${id}/flags`, patch),
    onSuccess: (_, patch) => {
      const field = Object.keys(patch)[0];
      const value = Boolean(patch[field]);
      const messages: Record<string, [string, string]> = {
        published: [tr("Product published"), tr("Product unpublished")],
        approved: [tr("Product approved"), tr("Product approval removed")],
        todays_deal: [tr("Added to Today's Deal"), tr("Removed from Today's Deal")],
        featured: [tr("Product marked as featured"), tr("Product removed from featured")],
      };
      const pair = messages[field] || [tr("Product status updated"), tr("Product status updated")];
      void notifySuccess(value ? pair[0] : pair[1]);
      qc.invalidateQueries({ queryKey: ["admin-product-detail", id] });
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to update status"))),
  });

  const duplicateMutation = useMutation({
    mutationFn: async () => apiClient.post(`/admin/products/${id}/duplicate`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      router.push("/admin/products");
      void notifySuccess(tr("Product duplicated successfully"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to duplicate product"))),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => apiClient.delete(`/admin/products/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      router.push("/admin/products");
      void notifySuccess(tr("Product deleted"));
    },
    onError: (err) => void notifyError(getApiErrorMessage(err, tr("Failed to delete product"))),
  });

  const handleFlag = async (
    field: "published" | "approved" | "todays_deal" | "featured",
    next: boolean
  ) => {
    if (!product) return;
    const titles: Record<string, [string, string]> = {
      published: [tr("Publish this product?"), tr("Unpublish this product?")],
      approved: [tr("Approve this product?"), tr("Remove product approval?")],
      todays_deal: [
        tr("Add product to Today's Deal?"),
        tr("Remove product from Today's Deal?"),
      ],
      featured: [tr("Mark product as featured?"), tr("Remove product from featured?")],
    };
    const pair = titles[field] || [tr("Update product?"), tr("Update product?")];
    const ok = await confirmAction({
      title: next ? pair[0] : pair[1],
      text: product.name,
      confirmButtonText: tr("Confirm"),
      icon: "question",
    });
    if (ok) flagMutation.mutate({ [field]: next });
  };

  const handleDuplicate = async () => {
    if (!product) return;
    const ok = await confirmAction({
      title: tr("Duplicate this product?"),
      text: tr("A copy of \"{name}\" will be created.", { name: product.name }),
      confirmButtonText: tr("Duplicate"),
      icon: "question",
    });
    if (ok) duplicateMutation.mutate();
  };

  const handleDelete = async () => {
    if (!product) return;
    const ok = await confirmAction({
      title: tr("Delete product?"),
      text: tr("Delete \"{name}\"? This cannot be undone.", { name: product.name }),
      confirmButtonText: tr("Delete Product"),
      icon: "warning",
      danger: true,
    });
    if (ok) deleteMutation.mutate();
  };

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];
    if (product.thumbnail_url) list.push(product.thumbnail_url);
    for (const f of product.photos_files || []) {
      if (f.url && !list.includes(f.url)) list.push(f.url);
    }
    return list;
  }, [product]);

  const activeImage = selectedImage && galleryImages.includes(selectedImage) ? selectedImage : galleryImages[0] || null;

  const copyValue = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    void notifySuccess(tr("Copied {value}", { value: value }));
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
  };

  if (isLoading || !product) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-white" />
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-2xl bg-white" />
      </div>
    );
  }

  const variants = product.variants || [];
  const tags = product.tags || [];

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        title={product.name}
        subtitle={`${product.category_name || "Uncategorized"} • ${product.brand_name || "Generic"} • ${product.part_type || "OEM"}`}
        badge={tr("ID #{id}", { id: product.id })}
        actions={
          <>
            <Link
              href="/admin/products"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {tr("All Products")}
            </Link>
            <button
              type="button"
              disabled={duplicateMutation.isPending}
              onClick={() => void handleDuplicate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {duplicateMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-amber-600" />
              )}
              {tr("Duplicate")}</button>
            <Link
              href={`/product/${product.slug}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5 text-emerald-600" />
              {tr("Storefront")}</Link>
            <Link
              href={`/admin/products/${product.id}/edit`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--sg-red)] px-4 text-xs font-extrabold text-white shadow-xs hover:opacity-90"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {tr("Edit Product")}
            </Link>
          </>
        }
      />

      <StatStrip
        items={[
          {
            label: tr("Unit Price"),
            value: product.unit_price_formatted,
            hint:
              product.discount > 0
                ? tr("Active Discount: -{discount}{symbol}", { discount: product.discount, symbol: product.discount_type === "percent" ? "%" : ` ${baseCurrencySymbol()}` })
                : tr("No active discount"),
          },
          {
            label: tr("Available Stock"),
            value: product.current_stock,
            tone: product.current_stock <= 0 ? "danger" : product.current_stock <= 5 ? "warning" : "success",
            hint: tr("Min order qty: {min_qty} {pc}", { min_qty: product.min_qty, pc: product.unit || "pc" }),
          },
          {
            label: tr("Total Sales"),
            value: product.num_of_sale,
            hint: tr("Source: {seller_name} ({added_by})", { seller_name: product.seller_name, added_by: product.added_by }),
          },
          {
            label: tr("Storefront Status"),
            value: product.published && product.approved ? "Live" : !product.approved ? "Pending" : "Draft",
            tone: product.published && product.approved ? "success" : "warning",
            hint: product.approved ? tr("Admin Approved") : tr("Awaiting Admin Approval"),
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Media Gallery + Status Controls + Quick Identifiers */}
        <div className="space-y-4 lg:col-span-4">
          {/* Interactive Gallery */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50/80 p-4">
              {activeImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={activeImage} alt={product.name} className="max-h-full max-w-full object-contain" />
              ) : (
                <div className="flex flex-col items-center text-slate-300">
                  <Package className="h-14 w-14" />
                  <span className="mt-2 text-[11px] font-semibold">{tr("No product image")}</span>
                </div>
              )}
            </div>

            {galleryImages.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImage(imgUrl)}
                    className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-white p-1 transition cursor-pointer ${
                      activeImage === imgUrl
                        ? "border-[var(--sg-red)] ring-2 ring-red-100"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imgUrl} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Status & Merchandising Controls */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                {tr("Status & Merchandising")}</h3>
              {flagMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={flagMutation.isPending}
                onClick={() => void handleFlag("published", !product.published)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  product.published
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${product.published ? "bg-emerald-500" : "bg-slate-400"}`} />
                {product.published ? tr("Published") : tr("Draft")}
              </button>

              <button
                type="button"
                disabled={flagMutation.isPending}
                onClick={() => void handleFlag("approved", !product.approved)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  product.approved
                    ? "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
                    : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {product.approved ? tr("Approved") : tr("Pending")}
              </button>

              <button
                type="button"
                disabled={flagMutation.isPending}
                onClick={() => void handleFlag("todays_deal", !product.todays_deal)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  product.todays_deal
                    ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                    : "border-dashed border-slate-200 bg-white text-slate-500 hover:border-amber-300 hover:text-amber-700"
                }`}
              >
                <Flame className={`h-3.5 w-3.5 ${product.todays_deal ? "fill-amber-500 text-amber-500" : ""}`} />
                {tr("Today's Deal")}</button>

              <button
                type="button"
                disabled={flagMutation.isPending}
                onClick={() => void handleFlag("featured", !product.featured)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  product.featured
                    ? "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
                    : "border-dashed border-slate-200 bg-white text-slate-500 hover:border-violet-300 hover:text-violet-700"
                }`}
              >
                <Sparkles className={`h-3.5 w-3.5 ${product.featured ? "fill-violet-500 text-violet-500" : ""}`} />
                {tr("Featured")}</button>
            </div>
          </div>

          {/* Click-to-Copy Identifiers */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2.5 text-xs">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">{tr("Part Identifiers")}</h3>
            {[
              { key: "oem", label: tr("OEM Number"), val: product.oem_number },
              { key: "sku", label: tr("SKU / Part #"), val: product.sku || product.part_number },
              { key: "barcode", label: tr("Barcode"), val: product.barcode },
              { key: "slug", label: tr("Slug"), val: product.slug },
            ].map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2"
              >
                <span className="text-[11px] font-semibold text-slate-500">{row.label}</span>
                {row.val ? (
                  <button
                    type="button"
                    onClick={() => copyValue(row.key, row.val!)}
                    className="inline-flex max-w-[170px] items-center gap-1 truncate font-mono text-[11px] font-bold text-slate-800 hover:text-[var(--sg-red)] cursor-pointer"
                  >
                    <span className="truncate">{row.val}</span>
                    {copiedKey === row.key ? (
                      <Check className="h-3 w-3 shrink-0 text-emerald-600" />
                    ) : (
                      <Clipboard className="h-3 w-3 shrink-0 text-slate-400" />
                    )}
                  </button>
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </div>
            ))}

            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => void handleDelete()}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {tr("Delete Product")}</button>
          </div>
        </div>

        {/* Right Column: Tabbed Workspace */}
        <div className="space-y-4 lg:col-span-8">
          {/* Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-2xs">
            {(
              [
                { id: "overview", label: tr("Overview & Specs"), icon: Package },
                { id: "variants", label: tr("Variants & Pricing ({variants})", { variants: variants.length }), icon: Layers },
                { id: "shipping", label: tr("Shipping & Warranty"), icon: Truck },
                { id: "seo", label: tr("SEO & Tags"), icon: Globe },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    activeTab === t.id
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab === "overview" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <h2 className="mb-3.5 text-sm font-extrabold text-slate-900">
                  {tr("Automotive Part Specifications")}
                </h2>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Category")}</dt>
                    <dd className="mt-1 font-bold text-slate-900">{product.category_name || tr("Uncategorized")}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Brand")}</dt>
                    <dd className="mt-1 font-bold text-slate-900">{product.brand_name || tr("Generic")}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Part Type")}</dt>
                    <dd className="mt-1 font-bold text-slate-900">{product.part_type || "OEM"}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Unit / Weight")}</dt>
                    <dd className="mt-1 font-bold text-slate-900">
                      {product.unit || tr("Pc")} {product.weight ? tr("• {weight} kg", { weight: product.weight }) : ""}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Seller / Source")}</dt>
                    <dd className="mt-1 inline-flex items-center gap-1 font-bold text-slate-900">
                      <Store className="h-3.5 w-3.5 text-slate-400" />
                      {product.seller_name} ({product.added_by})
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Refundable")}</dt>
                    <dd className="mt-1 font-bold text-slate-900">{product.refundable ? tr("Yes") : tr("No")}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 text-sm font-extrabold text-slate-900">
                  {tr("Product Description")}
                </h2>
                {product.description ? (
                  <div
                    className="prose prose-sm max-w-none text-xs leading-relaxed text-slate-700"
                    dangerouslySetInnerHTML={{ __html: product.description }}
                  />
                ) : (
                  <p className="text-xs text-slate-400">{tr("No description provided for this part.")}</p>
                )}
              </div>
            </div>
          )}

          {activeTab === "variants" && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <h2 className="text-sm font-extrabold text-slate-900">{tr("SKU Variants & Stock Breakdown")}</h2>
              {variants.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center text-xs text-slate-500">
                  {tr("This is a single-SKU product priced at")}{" "}
                  <strong className="text-slate-900">{product.unit_price_formatted}</strong> with{" "}
                  <strong className="text-slate-900">{product.current_stock}</strong> {tr("units in stock.")}</div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200/80">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 text-start">{tr("Variant")}</th>
                        <th className="px-3 py-2.5 text-start">SKU</th>
                        <th className="px-3 py-2.5 text-end">{tr("Price")}</th>
                        <th className="px-4 py-2.5 text-end">{tr("Qty")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {variants.map((v, i) => (
                        <tr key={i} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-bold text-slate-900">{v.variant || tr("Default")}</td>
                          <td className="px-3 py-2.5 font-mono text-slate-600">{v.sku || "—"}</td>
                          <td className="px-3 py-2.5 text-end font-bold tabular-nums text-slate-900">
                            {baseCurrencySymbol()} {Number(v.price).toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-end font-bold tabular-nums text-slate-700">{v.qty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "shipping" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 text-sm font-extrabold text-slate-900">{tr("Shipping & Fulfillment")}</h2>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Shipping Type")}</dt>
                    <dd className="mt-1 font-bold capitalize text-slate-900">
                      {(product.shipping_type || "free").replace("_", " ")}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Shipping Cost")}</dt>
                    <dd className="mt-1 font-bold tabular-nums text-slate-900">
                      {baseCurrencySymbol()} {Number(product.shipping_cost || 0).toFixed(2)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{tr("Est. Delivery")}</dt>
                    <dd className="mt-1 font-bold text-slate-900">
                      {product.est_shipping_days ? tr("{est_shipping_days} day(s)", { est_shipping_days: product.est_shipping_days }) : tr("Standard")}
                    </dd>
                  </div>
                </dl>
              </div>

              {(product.refund_note_text || product.warranty_note_text || (product.pdf_files?.length ?? 0) > 0) && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-3 text-xs">
                  <h2 className="text-sm font-extrabold text-slate-900">{tr("Warranty, Refund & Spec Sheet")}</h2>
                  {product.warranty_note_text && (
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Warranty Note")}</div>
                      <p className="mt-1 text-slate-700">{product.warranty_note_text}</p>
                    </div>
                  )}
                  {product.refund_note_text && (
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="text-[10px] font-bold uppercase text-slate-400">{tr("Refund Note")}</div>
                      <p className="mt-1 text-slate-700">{product.refund_note_text}</p>
                    </div>
                  )}
                  {product.pdf_files && product.pdf_files.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {product.pdf_files.map((pdf) => (
                        <a
                          key={pdf.id}
                          href={pdf.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <FileText className="h-3.5 w-3.5 text-rose-600" />
                          {pdf.file_original_name}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === "seo" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 text-sm font-extrabold text-slate-900">{tr("Search Engine Preview")}</h2>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="text-[11px] text-emerald-700 font-mono">
                    https://ecomercenext.com/product/{product.slug}
                  </div>
                  <div className="mt-0.5 text-base font-bold text-blue-700">
                    {product.meta_title || product.name}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {product.meta_description || tr("No custom meta description set for this product.")}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                  <Tag className="h-4 w-4 text-slate-400" />
                  {tr("Product Tags")}</h2>
                {tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag, i) => (
                      <span
                        key={i}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">{tr("No tags assigned.")}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
