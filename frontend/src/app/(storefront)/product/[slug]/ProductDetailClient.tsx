"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Award,
  Car,
  CheckCircle2,
  Heart,
  MessageSquare,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Truck,
  X,
  ZoomIn,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import { EcomerceNextProductCard } from "@/components/product/EcomerceNextProductCard";
import { ProductDetailsSkeleton } from "@/components/skeletons";
import { Button, ErrorState, Textarea } from "@/components/ui/primitives";
import type { ApiResponse, ProductCardItem } from "@/types";

interface WholesaleTierItem {
  min_qty: number;
  max_qty: number;
  price: number;
  price_formatted: string;
}

interface StockEntry {
  id: number;
  variant: string;
  sku: string | null;
  price: number;
  price_formatted: string;
  qty: number;
  image: string | null;
  wholesale_prices: WholesaleTierItem[];
}

interface ProductDetailEntity {
  id: number;
  name: string;
  slug: string;
  sku?: string | null;
  oem_number?: string | null;
  part_number?: string | null;
  part_type?: string | null;
  thumbnail: string;
  photos?: string[];
  description?: string | null;
  unit?: string;
  min_qty: number;
  total_qty: number;
  in_stock: boolean;
  price: number;
  price_formatted: string;
  old_price: number;
  old_price_formatted: string;
  has_discount: boolean;
  discount_pct?: number;
  rating: number;
  num_of_sale?: number;
  est_shipping_days?: number;
  cash_on_delivery?: boolean;
  warranty?: { text: string; logo?: string | null } | null;
  brand?: { id: number; name: string; slug: string; logo?: string | null } | null;
  category?: { id: number; name: string; slug: string } | null;
  seller?: { id: number; name: string; slug?: string | null; logo?: string | null; rating: number } | null;
  colors?: Array<{ name: string; code: string }>;
  choice_options?: Array<{ attribute_id: string | number; name: string; values: string[] }>;
  stocks?: StockEntry[];
  fitments?: Array<{
    id: number;
    make?: string | null;
    model?: string | null;
    year?: string | null;
    engine?: string | null;
    label?: string | null;
  }>;
  vehicle_match?: boolean | null;
  in_wishlist?: boolean;
}

interface ProductDetailApiResponse {
  product: ProductDetailEntity;
  reviews: Array<{ id: number; user_name: string; rating: number; comment: string; created_at: string }>;
  queries: Array<{ id: number; user_name: string; question: string; reply?: string | null; created_at: string }>;
  related_products: ProductCardItem[];
}

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { user, isArabic } = useApp();
  const addItem = useCartStore((s) => s.addItem);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);

  const [activeImage, setActiveImage] = useState(0);
  const mainImgRef = React.useRef<HTMLImageElement>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [qty, setQty] = useState(1);
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedChoices, setSelectedChoices] = useState<Record<string, string>>({});
  const [variantPrice, setVariantPrice] = useState<{
    unit_price_formatted: string;
    total_price_formatted: string;
    variant: string;
    qty: number;
    in_stock: boolean;
    sku?: string | null;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<"description" | "reviews" | "qa">("description");
  const [adding, setAdding] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);

  // Review & Q&A state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [questionText, setQuestionText] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["product-detail", params.slug],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<ProductDetailApiResponse>>(`/products/${params.slug}`);
      return r.data.data;
    },
  });

  const product = data?.product;
  const reviews = data?.reviews ?? [];
  const queries = data?.queries ?? [];
  const relatedProducts = data?.related_products ?? [];

  const gallery = useMemo(() => {
    if (!product) return [];
    const list = (product.photos || []).filter(Boolean);
    if (list.length > 0) return list;
    return product.thumbnail ? [product.thumbnail] : [];
  }, [product]);

  const wholesaleTiers = useMemo(() => {
    if (!product?.stocks || product.stocks.length === 0) return [];
    return product.stocks[0]?.wholesale_prices || [];
  }, [product]);

  useEffect(() => {
    if (!product) return;
    setQty(Math.max(1, product.min_qty || 1));
    setActiveImage(0);
    setInWishlist(Boolean(product.in_wishlist));
    if (product.colors && product.colors.length > 0) {
      setSelectedColor(product.colors[0].name);
    } else {
      setSelectedColor("");
    }
    const defaults: Record<string, string> = {};
    (product.choice_options || []).forEach((opt) => {
      if (opt.values?.length > 0) {
        defaults[String(opt.attribute_id)] = opt.values[0];
      }
    });
    setSelectedChoices(defaults);
    setActiveTab("description");
  }, [product]);

  const computedVariantString = useMemo(() => {
    const parts: string[] = [];
    if (selectedColor) parts.push(selectedColor);
    (product?.choice_options || []).forEach((opt) => {
      const v = selectedChoices[String(opt.attribute_id)];
      if (v) parts.push(v);
    });
    return parts.join("-");
  }, [product, selectedColor, selectedChoices]);

  // Live variant / wholesale tier price recalculation
  useEffect(() => {
    if (!product) return;
    const hasVariants =
      (product.colors && product.colors.length > 0) ||
      (product.choice_options && product.choice_options.length > 0) ||
      wholesaleTiers.length > 0;
    if (!hasVariants) {
      setVariantPrice(null);
      return;
    }

    apiClient
      .post<
        ApiResponse<{
          unit_price_formatted: string;
          total_price_formatted: string;
          variant: string;
          qty: number;
          in_stock: boolean;
          sku?: string | null;
        }>
      >(`/products/${product.slug}/variant-price`, {
        quantity: qty,
        variant: computedVariantString,
      })
      .then((r) => {
        if (r.data.success) setVariantPrice(r.data.data);
      })
      .catch(() => {});
  }, [product, qty, computedVariantString, wholesaleTiers.length]);

  if (isLoading) {
    return (
      <div className="sg-container py-10">
        <ProductDetailsSkeleton />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="sg-container py-10">
        <ErrorState
          title={isArabic ? "القطعة غير موجودة" : "Part Not Found"}
          message={
            isArabic
              ? "تعذر العثور على قطعة الغيار المطلوبة أو أنها غير متوفرة حالياً."
              : "This spare part could not be found or is currently unavailable."
          }
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const displayPrice = variantPrice?.unit_price_formatted || product.price_formatted;
  const activeVariant = variantPrice?.variant || computedVariantString || "";
  const effectiveStock = variantPrice ? variantPrice.qty : product.total_qty;
  const isAvailable = variantPrice ? variantPrice.in_stock : product.in_stock;
  const fitments = product.fitments || [];
  const colors = product.colors || [];
  const choiceOptions = product.choice_options || [];

  const handleAdd = async (buyNow = false) => {
    setAdding(true);
    const ok = await addItem(product.id, qty, activeVariant || undefined, !buyNow, {
      image: gallery[activeImage] || product.thumbnail,
      sourceEl: mainImgRef.current,
    });
    setAdding(false);
    if (ok && buyNow) router.push("/checkout");
  };

  const handleWishlist = async () => {
    if (!user) {
      notify.info(isArabic ? "يرجى تسجيل الدخول لإضافة القطعة للمفضلة" : "Please sign in to save parts to wishlist");
      router.push("/login");
      return;
    }
    const next = await toggleWishlist(product.id, true);
    setInWishlist(next);
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post("/customer/reviews", {
        product_id: product.id,
        rating: reviewRating,
        comment: reviewComment,
      });
      notify.success(r.data.message);
      setReviewComment("");
      qc.invalidateQueries({ queryKey: ["product-detail", params.slug] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiClient.post(`/products/${product.slug}/queries`, { question: questionText });
      notify.success(r.data.message);
      setQuestionText("");
      qc.invalidateQueries({ queryKey: ["product-detail", params.slug] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: gallery,
    sku: product.sku || product.oem_number,
    mpn: product.oem_number,
    brand: product.brand ? { "@type": "Brand", name: product.brand.name } : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "BDT",
      price: product.price,
      availability: isAvailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="bg-[var(--sg-surface)] py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />

      <div className="sg-container space-y-8">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-2 text-xs text-[var(--sg-muted)]">
          <Link href="/" className="hover:text-[var(--sg-red)]">
            {isArabic ? "الرئيسية" : "Home"}
          </Link>
          <span>/</span>
          {product.category && (
            <>
              <Link href={`/category/${product.category.slug}`} className="hover:text-[var(--sg-red)]">
                {product.category.name}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="font-semibold text-[var(--sg-ink)]">{product.name}</span>
        </nav>

        {/* Main PDP Grid */}
        <div className="grid gap-8 rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:grid-cols-12 lg:p-8">
          {/* Gallery */}
          <div className="lg:col-span-5 space-y-3">
            <div
              onClick={() => setZoomOpen(true)}
              className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-[var(--sg-surface)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={mainImgRef}
                data-product-image="true"
                src={gallery[activeImage] || product.thumbnail}
                alt={product.name}
                className="h-full w-full object-contain p-4 transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute bottom-3 end-3 rounded-lg bg-black/65 p-2 text-white">
                <ZoomIn className="h-4 w-4" />
              </span>
            </div>

            {gallery.length > 1 && (
              <div className="grid grid-cols-5 gap-2">
                {gallery.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImage(idx)}
                    className={`aspect-square overflow-hidden rounded-xl border-2 bg-[var(--sg-surface)] p-1 cursor-pointer ${
                      idx === activeImage ? "border-[var(--sg-red)]" : "border-transparent"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Actions */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {product.brand && (
                <Link
                  href={`/brand/${product.brand.slug}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--sg-surface)] px-3 py-1 text-xs font-extrabold text-[var(--sg-red)]"
                >
                  <Award className="h-3.5 w-3.5" />
                  {product.brand.name}
                </Link>
              )}
              {product.part_type && (
                <span className="rounded-full bg-[#111111] px-3 py-1 text-[11px] font-bold uppercase text-white">
                  {product.part_type}
                </span>
              )}
              {isAvailable ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isArabic ? `متوفر (${effectiveStock})` : `In Stock (${effectiveStock})`}
                </span>
              ) : (
                <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
                  {isArabic ? "نفد المخزون" : "Out of Stock"}
                </span>
              )}
              {product.vehicle_match === true && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
                  <Car className="h-3.5 w-3.5" />
                  {isArabic ? "متوافق مع مركبتك" : "Fits Your Vehicle"}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-extrabold leading-tight text-[var(--sg-black)] sm:text-3xl">
              {product.name}
            </h1>

            {/* OEM / SKU / Rating */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--sg-muted)]">
              {(product.oem_number || product.sku) && (
                <span className="rounded-lg border border-[var(--sg-border)] bg-[var(--sg-surface)] px-2.5 py-1 font-mono font-bold text-[var(--sg-ink)]">
                  OEM/SKU: {variantPrice?.sku || product.oem_number || product.sku}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <strong className="text-[var(--sg-ink)]">{Number(product.rating || 0).toFixed(1)}</strong> ({reviews.length})
              </span>
              {product.warranty?.text && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <ShieldCheck className="h-4 w-4" />
                  {product.warranty.text}
                </span>
              )}
            </div>

            {/* Price Box */}
            <div className="rounded-2xl bg-[var(--sg-surface)] p-4">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-extrabold text-[var(--sg-red)]">{displayPrice}</span>
                {product.has_discount && (
                  <span className="text-sm text-[var(--sg-muted)] line-through">{product.old_price_formatted}</span>
                )}
                <span className="text-xs text-[var(--sg-muted)]">
                  {isArabic ? "شامل ضريبة القيمة المضافة" : "VAT Inclusive (KSA)"}
                </span>
              </div>

              {/* Wholesale Tiers */}
              {wholesaleTiers.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 text-xs font-extrabold text-[var(--sg-black)]">
                    {isArabic ? "أسعار الجملة المتدرجة (اضغط لاختيار الكمية)" : "Wholesale Tier Pricing (Click to Apply Qty)"}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {wholesaleTiers.map((tier, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setQty(tier.min_qty)}
                        className={`rounded-xl border p-2.5 text-start transition cursor-pointer ${
                          qty >= tier.min_qty && qty <= tier.max_qty
                            ? "border-[var(--sg-red)] bg-[var(--sg-red)]/5"
                            : "border-[var(--sg-border)] bg-white hover:border-[var(--sg-red)]"
                        }`}
                      >
                        <div className="text-[11px] text-[var(--sg-muted)]">
                          {tier.min_qty} – {tier.max_qty} {product.unit || "pcs"}
                        </div>
                        <div className="text-sm font-extrabold text-[var(--sg-black)]">{tier.price_formatted}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Colors */}
            {colors.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-bold text-[var(--sg-ink)]">
                  {isArabic ? "اللون" : "Color"}: {selectedColor}
                </div>
                <div className="flex flex-wrap gap-2">
                  {colors.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setSelectedColor(c.name)}
                      title={c.name}
                      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 cursor-pointer ${
                        selectedColor === c.name ? "border-[var(--sg-red)] scale-110" : "border-[var(--sg-border)]"
                      }`}
                      style={{ backgroundColor: c.code }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Choice Options */}
            {choiceOptions.map((opt) => (
              <div key={String(opt.attribute_id)}>
                <div className="mb-2 text-xs font-bold text-[var(--sg-ink)]">{opt.name}</div>
                <div className="flex flex-wrap gap-2">
                  {(opt.values || []).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedChoices((prev) => ({ ...prev, [String(opt.attribute_id)]: v }))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        selectedChoices[String(opt.attribute_id)] === v
                          ? "border-[var(--sg-red)] bg-[var(--sg-red)] text-white"
                          : "border-[var(--sg-border)] bg-white text-[var(--sg-ink)] hover:border-[var(--sg-red)]"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {/* Qty + Cart Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex h-12 items-center rounded-xl border border-[var(--sg-border)] bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(product.min_qty || 1, q - 1))}
                  className="px-3.5 text-[var(--sg-ink)] hover:text-[var(--sg-red)] cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-12 text-center text-sm font-extrabold">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, effectiveStock), q + 1))}
                  className="px-3.5 text-[var(--sg-ink)] hover:text-[var(--sg-red)] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <Button
                type="button"
                size="lg"
                disabled={!isAvailable || adding}
                onClick={() => handleAdd(false)}
                className="flex-1 min-w-[180px]"
              >
                <ShoppingCart className="h-4 w-4" />
                {adding ? "..." : isArabic ? "أضف إلى السلة" : "Add to Cart"}
              </Button>

              <Button
                type="button"
                size="lg"
                variant="secondary"
                disabled={!isAvailable || adding}
                onClick={() => handleAdd(true)}
              >
                {isArabic ? "اشترِ الآن" : "Buy Now"}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handleWishlist}
                aria-label="Wishlist"
                className={inWishlist ? "border-[var(--sg-red)] text-[var(--sg-red)]" : ""}
              >
                <Heart className={`h-4 w-4 ${inWishlist ? "fill-current" : ""}`} />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => toggleCompare(product.id)}
                aria-label="Compare"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </Button>
            </div>

            {/* Trust + Seller Bar */}
            <div className="grid gap-3 border-t border-[var(--sg-border)] pt-4 sm:grid-cols-2">
              <div className="flex items-center gap-2.5 text-xs text-[var(--sg-ink-2)]">
                <Truck className="h-5 w-5 text-[var(--sg-red)] shrink-0" />
                <span>
                  {isArabic
                    ? `شحن سريع لجميع مناطق المملكة (خلال ${product.est_shipping_days || 2} أيام عمل)`
                    : `Express KSA Dispatch (${product.est_shipping_days || 2} Business Days)`}
                </span>
              </div>
              {product.seller && (
                product.seller.slug ? (
                  <Link
                    href={`/shop/${product.seller.slug}`}
                    className="flex items-center gap-2.5 rounded-xl border border-[var(--sg-border)] p-2.5 text-xs hover:border-[var(--sg-red)]"
                  >
                    <Store className="h-5 w-5 text-[var(--sg-red)] shrink-0" />
                    <div>
                      <div className="font-bold text-[var(--sg-ink)]">{product.seller.name}</div>
                      <div className="text-[var(--sg-muted)]">{isArabic ? "زيارة متجر المورد" : "Visit Verified Seller"}</div>
                    </div>
                  </Link>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[var(--sg-border)] p-2.5 text-xs">
                    <Store className="h-5 w-5 text-[var(--sg-red)] shrink-0" />
                    <div>
                      <div className="font-bold text-[var(--sg-ink)]">{product.seller.name}</div>
                      <div className="text-[var(--sg-muted)]">{isArabic ? "مستودع إيكوميرس نكست الرسمي" : "Official ecomerceNext Warehouse"}</div>
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Tabs Section: Description, Reviews, Q&A */}
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6">
          <div className="mb-6 flex flex-wrap gap-2 border-b border-[var(--sg-border)] pb-3">
            {[
              { id: "description", label: isArabic ? "الوصف والمواصفات" : "Description & Specs" },
              { id: "reviews", label: isArabic ? `التقييمات (${reviews.length})` : `Reviews (${reviews.length})` },
              { id: "qa", label: isArabic ? `الأسئلة والأجوبة (${queries.length})` : `Q&A (${queries.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`rounded-lg px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[var(--sg-red)] text-white"
                    : "bg-[var(--sg-surface)] text-[var(--sg-ink-2)] hover:text-[var(--sg-red)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "description" && (
            <div
              className="prose prose-sm max-w-none text-[var(--sg-ink-2)]"
              dangerouslySetInnerHTML={{
                __html: product.description || (isArabic ? "لا يوجد وصف إضافي." : "No additional description."),
              }}
            />
          )}

          {activeTab === "reviews" && (
            <div className="space-y-6">
              {reviews.length === 0 && (
                <p className="text-sm text-[var(--sg-muted)]">
                  {isArabic ? "لا توجد تقييمات بعد. كن أول من يقيم هذه القطعة." : "No reviews yet. Be the first to review this part."}
                </p>
              )}
              {reviews.map((rev) => (
                <div key={rev.id} className="border-b border-[var(--sg-border)] pb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{rev.user_name}</span>
                    <div className="flex gap-0.5 text-amber-400">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm text-[var(--sg-ink-2)]">{rev.comment}</p>
                </div>
              ))}

              {user ? (
                <form onSubmit={submitReview} className="space-y-3 rounded-xl bg-[var(--sg-surface)] p-4">
                  <h3 className="text-sm font-extrabold">{isArabic ? "أضف تقييمك" : "Write a Review"}</h3>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className="cursor-pointer"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= reviewRating ? "fill-amber-400 text-amber-400" : "text-gray-300"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <Textarea
                    required
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={isArabic ? "شارك تجربتك مع هذه القطعة..." : "Share your fitment and quality experience..."}
                  />
                  <Button type="submit" size="sm">
                    {isArabic ? "إرسال التقييم" : "Submit Review"}
                  </Button>
                </form>
              ) : (
                <p className="text-xs text-[var(--sg-muted)]">
                  <Link href="/login" className="font-bold text-[var(--sg-red)] hover:underline">
                    {isArabic ? "سجّل الدخول" : "Sign in"}
                  </Link>{" "}
                  {isArabic ? "لإضافة تقييم." : "to submit a review."}
                </p>
              )}
            </div>
          )}

          {activeTab === "qa" && (
            <div className="space-y-5">
              {queries.length === 0 && (
                <p className="text-sm text-[var(--sg-muted)]">
                  {isArabic ? "لا توجد أسئلة حتى الآن." : "No questions asked yet."}
                </p>
              )}
              {queries.map((q) => (
                <div key={q.id} className="rounded-xl border border-[var(--sg-border)] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--sg-ink)]">
                    <MessageSquare className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                    <span>{q.question}</span>
                  </div>
                  {q.reply && (
                    <p className="mt-2 rounded-lg bg-[var(--sg-surface)] p-2.5 text-xs text-[var(--sg-ink-2)]">
                      <strong>{isArabic ? "الرد:" : "Answer:"}</strong> {q.reply}
                    </p>
                  )}
                </div>
              ))}

              {user ? (
                <form onSubmit={submitQuestion} className="space-y-3 rounded-xl bg-[var(--sg-surface)] p-4">
                  <h3 className="text-sm font-extrabold">{isArabic ? "اسأل عن المنتج أو المواصفات" : "Ask a Product Question"}</h3>
                  <Textarea
                    required
                    rows={2}
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder={isArabic ? "اكتب سؤالك هنا..." : "Does this part fit a 2022 Camry LE?"}
                  />
                  <Button type="submit" size="sm">
                    {isArabic ? "إرسال السؤال" : "Post Question"}
                  </Button>
                </form>
              ) : (
                <p className="text-xs text-[var(--sg-muted)]">
                  <Link href="/login" className="font-bold text-[var(--sg-red)] hover:underline">
                    {isArabic ? "سجّل الدخول" : "Sign in"}
                  </Link>{" "}
                  {isArabic ? "لطرح سؤال حول المنتج." : "to ask a product question."}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div>
            <h2 className="mb-5 text-xl font-extrabold text-[var(--sg-black)]">
              {isArabic ? "منتجات مشابهة" : "Related Products"}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {relatedProducts.map((p) => (
                <EcomerceNextProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Image Zoom Lightbox */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            className="absolute end-5 top-5 rounded-full bg-white/15 p-2 text-white cursor-pointer"
          >
            <X className="h-6 w-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={gallery[activeImage] || product.thumbnail}
            alt={product.name}
            className="max-h-[90vh] max-w-[90vw] rounded-xl bg-white object-contain p-4"
          />
        </div>
      )}
    </div>
  );
}
