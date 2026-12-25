"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  GitCompare,
  HelpCircle,
  MessageSquare,
  ShieldCheck,
  Store,
  XCircle,
} from "lucide-react";
import { AskForPriceModal, type AskForPriceTarget } from "@/components/product/AskForPriceModal";
import { useAppStore } from "@/stores/useAppStore";
import { useApp } from "@/providers/AppProviders";
import type { AiGroundedProduct } from "@/types/ai";

export function AiProductCard({ product, lang = "en" }: { product: AiGroundedProduct; lang?: string }) {
  const { isArabic } = useApp();
  const isAr = lang === "ar" || isArabic;
  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const [askTarget, setAskTarget] = useState<AskForPriceTarget | null>(null);

  const inCompare = compareIds.includes(product.id);
  const fit = product.compatibility;

  const fitBadgeClass =
    fit.status === "verified_fit"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : fit.status === "potential_fit"
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : fit.status === "not_compatible"
      ? "bg-red-50 text-red-800 border-red-200"
      : "bg-slate-100 text-slate-700 border-slate-200";

  const FitIcon =
    fit.status === "verified_fit"
      ? CheckCircle2
      : fit.status === "not_compatible"
      ? XCircle
      : HelpCircle;

  const openAskModal = () => {
    setAskTarget({
      product_id: product.id,
      product_name: product.name,
      product_slug: product.slug,
      thumbnail: product.image,
      sku: product.sku,
      oem_number: product.oem_number,
      brand_name: product.brand,
      seller_name: product.seller_name,
      allow_website_inquiry: product.inquiry.allow_website_inquiry,
      allow_whatsapp_inquiry: product.inquiry.allow_whatsapp_inquiry,
      whatsapp_available: product.inquiry.whatsapp_available,
      whatsapp_url: product.inquiry.whatsapp_url,
      fallback_contact: product.inquiry.fallback_contact
        ? {
            phone: product.inquiry.fallback_contact.phone,
            email: product.inquiry.fallback_contact.email,
            whatsapp: product.inquiry.fallback_contact.whatsapp ?? null,
            message: product.inquiry.fallback_contact.message ?? "",
          }
        : null,
    });
  };

  return (
    <>
      <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5 shadow-xs transition-colors hover:border-[#CBD1DC]">
        <div className="flex gap-3">
          <Link
            href={product.product_url || product.actions?.view_product_url || `/product/${product.slug}`}
            className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#ECEEF2] bg-[#F8F9FB]"
          >
            {product.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.image} alt={product.name} className="h-full w-full object-contain p-1" />
            ) : (
              <span className="text-[10px] font-semibold text-[#9198A6]">NO IMG</span>
            )}
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${fitBadgeClass}`}>
                <FitIcon className="h-3 w-3" />
                {isAr ? fit.label_ar : fit.label_en}
              </span>
              {product.stock_status === "in_stock" && (
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  {isAr ? "متوفر" : "In Stock"}
                </span>
              )}
              {product.stock_status === "out_of_stock" && (
                <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                  {isAr ? "غير متوفر حالياً" : "Out of Stock"}
                </span>
              )}
              {product.offers_count > 1 && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#3F444E]">
                  {product.offers_count} {isAr ? "موردين" : "Sellers"}
                </span>
              )}
            </div>

            <Link
              href={product.product_url || product.actions?.view_product_url || `/product/${product.slug}`}
              className="mt-1 block line-clamp-2 text-xs font-bold text-[#111111] hover:text-[#E31824]"
            >
              {product.name}
            </Link>

            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#666D7A]">
              {product.brand && <span>{product.brand}</span>}
              {product.oem_number && <span className="font-mono">OEM: {product.oem_number}</span>}
              <span className="font-mono">SKU: {product.sku}</span>
              <span className="capitalize">{product.condition}</span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                {product.show_price && product.price_formatted ? (
                  <span className="text-sm font-extrabold text-[#111111]">{product.price_formatted}</span>
                ) : (
                  <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    {isAr ? "اطلب السعر من المورد" : "Price on Inquiry (Hidden)"}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-[#666D7A]">
                <span className="inline-flex items-center gap-1">
                  <Store className="h-3 w-3" /> {product.seller_name}
                </span>
                {product.warranty && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <ShieldCheck className="h-3 w-3" /> {product.warranty}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-2 rounded-lg bg-[#F5F6F8] px-2.5 py-1.5 text-[11px] text-[#3F444E]">{fit.reason}</p>

        {product.alternatives && product.alternatives.length > 0 && (
          <div className="mt-2 text-[11px] text-[#666D7A]">
            <span className="font-semibold text-[#111111]">{isAr ? "بدائل متوافقة:" : "Alternatives:"} </span>
            {product.alternatives.map((alt, idx) => (
              <React.Fragment key={alt.id}>
                {idx > 0 && " • "}
                <Link href={`/product/${alt.slug}`} className="underline hover:text-[#E31824]">
                  {alt.brand ? `${alt.brand} ` : ""}
                  {alt.name}
                </Link>
              </React.Fragment>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F0F2F6] pt-2.5">
          <Link
            href={product.product_url || product.actions?.view_product_url || `/product/${product.slug}`}
            className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#E31824]"
          >
            <ExternalLink className="h-3 w-3" />
            {isAr ? "عرض المنتج" : "View Product"}
          </Link>

          <button
            type="button"
            onClick={openAskModal}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E31824] bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#E31824] hover:bg-[#E31824] hover:text-white"
          >
            <MessageSquare className="h-3 w-3" />
            {product.ask_for_price
              ? isAr
                ? "اطلب السعر"
                : "Ask for Price"
              : isAr
              ? "محادثة المورد"
              : "Chat with Seller"}
          </button>

          <Link
            href={product.actions.rfq_url}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#181A1F] hover:bg-[#F5F6F8]"
          >
            <FileText className="h-3 w-3" />
            {isAr ? "طلب عرض سعر" : "Request Quote"}
          </Link>

          <button
            type="button"
            onClick={() => toggleCompare(product.id)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
              inCompare
                ? "border-[#111111] bg-[#111111] text-white"
                : "border-[#E2E5EC] bg-white text-[#181A1F] hover:bg-[#F5F6F8]"
            }`}
          >
            <GitCompare className="h-3 w-3" />
            {inCompare ? (isAr ? "في المقارنة" : "Comparing") : isAr ? "قارن" : "Compare"}
          </button>
        </div>
      </div>

      <AskForPriceModal open={Boolean(askTarget)} target={askTarget} onClose={() => setAskTarget(null)} />
    </>
  );
}
