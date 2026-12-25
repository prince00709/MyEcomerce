"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ExternalLink,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import type { ApiResponse, FallbackContactInfo } from "@/types";

export interface AskForPriceTarget {
  product_id: number;
  seller_product_id?: number | null;
  product_name: string;
  product_slug: string;
  thumbnail?: string | null;
  sku?: string | null;
  oem_number?: string | null;
  brand_name?: string | null;
  variant?: string | null;
  seller_name: string;
  allow_website_inquiry: boolean;
  allow_whatsapp_inquiry: boolean;
  whatsapp_available: boolean;
  whatsapp_url?: string | null;
  fallback_contact?: FallbackContactInfo | null;
}

interface AskForPriceModalProps {
  open: boolean;
  target: AskForPriceTarget | null;
  onClose: () => void;
}

export function AskForPriceModal({ open, target, onClose }: AskForPriceModalProps) {
  const router = useRouter();
  const { user, isArabic } = useApp();
  const [startingChat, setStartingChat] = useState(false);
  const [openingWa, setOpeningWa] = useState(false);
  const [note, setNote] = useState("");

  if (!target) return null;

  const canWebsiteChat = Boolean(target.allow_website_inquiry);
  const canWhatsApp = Boolean(target.allow_whatsapp_inquiry && target.whatsapp_available);
  const hasChannel = canWebsiteChat || canWhatsApp;

  const handleStartWebsiteChat = async () => {
    if (!user) {
      const returnPath = `/product/${target.product_slug}`;
      notify.info(
        isArabic
          ? "يرجى تسجيل الدخول لبدء المحادثة مع المورد."
          : "Please sign in to chat directly with the seller."
      );
      onClose();
      router.push(`/login?redirect=${encodeURIComponent(returnPath)}`);
      return;
    }

    setStartingChat(true);
    try {
      const res = await apiClient.post<
        ApiResponse<{ reused: boolean; inquiry: { id: number; inquiry_code: string } }>
      >("/customer/inquiries", {
        product_id: target.product_id,
        seller_product_id: target.seller_product_id || null,
        variant: target.variant || null,
        message: note.trim() || undefined,
      });

      const inquiryId = res.data.data?.inquiry?.id;
      notify.success(
        res.data.data?.reused
          ? isArabic
            ? "تم فتح محادثتك النشطة مع المورد."
            : "Opened your active conversation with this seller."
          : isArabic
            ? "تم إرسال الاستفسار بنجاح."
            : "Inquiry started! Redirecting to your conversation."
      );
      setNote("");
      onClose();
      router.push(inquiryId ? `/customer/inquiries?id=${inquiryId}` : "/customer/inquiries");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setStartingChat(false);
    }
  };

  const handleOpenWhatsApp = async () => {
    setOpeningWa(true);
    try {
      let url = target.whatsapp_url || null;
      try {
        const res = await apiClient.post<ApiResponse<{ whatsapp_url: string }>>(
          "/inquiries/whatsapp-link",
          {
            product_id: target.product_id,
            seller_product_id: target.seller_product_id || null,
            variant: target.variant || null,
          }
        );
        if (res.data.data?.whatsapp_url) {
          url = res.data.data.whatsapp_url;
        }
      } catch {
        // Fall back to pre-resolved deep link if available
      }

      if (!url) {
        notify.error(
          isArabic
            ? "رابط واتساب غير متاح لهذا المنتج حالياً."
            : "WhatsApp inquiry link is unavailable for this listing."
        );
        return;
      }

      window.open(url, "_blank", "noopener,noreferrer");
      notify.info(
        isArabic
          ? "تم فتح واتساب برسالة جاهزة — يرجى مراجعتها وإرسالها من تطبيق واتساب."
          : "WhatsApp opened with a prefilled inquiry message. Please send it directly from WhatsApp."
      );
    } finally {
      setOpeningWa(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={isArabic ? "استفسر عن السعر" : "Ask for Price"}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--sg-border)] bg-[var(--sg-surface)]/70 px-5 py-4">
              <div>
                <h2 className="text-base font-black text-[var(--sg-black)]">
                  {isArabic ? "اطلب السعر وتوفر المخزون" : "Ask for Price & Availability"}
                </h2>
                <p className="text-xs text-[var(--sg-muted)]">
                  {isArabic
                    ? "تواصل مباشرة مع المورد للحصول على عرض سعر فوري."
                    : "Contact the seller directly for a live B2B quotation and stock confirmation."}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--sg-border)] bg-white text-[var(--sg-ink)] hover:border-[var(--sg-black)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {/* Product + Seller Preview */}
              <div className="flex items-start gap-3.5 rounded-2xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/55 p-3.5">
                {target.thumbnail && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={target.thumbnail}
                    alt={target.product_name}
                    loading="lazy"
                    className="h-16 w-16 shrink-0 rounded-xl border border-[var(--sg-border)] bg-white object-contain p-1"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-sm font-extrabold text-[var(--sg-black)]">
                    {target.product_name}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {target.brand_name && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                        {target.brand_name}
                      </span>
                    )}
                    {target.sku && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700">
                        SKU: {target.sku}
                      </span>
                    )}
                    {target.oem_number && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700">
                        OEM: {target.oem_number}
                      </span>
                    )}
                    {target.variant && (
                      <span className="rounded bg-red-50 px-2 py-0.5 font-bold text-[var(--sg-red)]">
                        {target.variant}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sg-ink)]">
                    <Store className="h-3.5 w-3.5 text-[var(--sg-red)]" />
                    <span>{target.seller_name}</span>
                  </div>
                </div>
              </div>

              {hasChannel ? (
                <div className="space-y-3">
                  {canWebsiteChat && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-[var(--sg-ink)]">
                        {isArabic
                          ? "رسالة اختيارية للمورد (الكمية المطلوبة أو رقم الهيكل)"
                          : "Optional note for the seller (quantity needed, VIN, or delivery city)"}
                      </label>
                      <textarea
                        rows={2}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={
                          isArabic
                            ? "مثال: أحتاج 5 قطع للتوصيل إلى الرياض..."
                            : "e.g. Need 5 units delivered to Riyadh — please share best wholesale price."
                        }
                        className="w-full rounded-xl border border-[var(--sg-border)] bg-white px-3 py-2 text-xs text-[var(--sg-ink)] focus:border-[var(--sg-black)] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={startingChat}
                        onClick={handleStartWebsiteChat}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--sg-red)] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[var(--sg-red-dark)] disabled:opacity-60 cursor-pointer"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span>
                          {startingChat
                            ? isArabic
                              ? "جاري فتح المحادثة..."
                              : "Opening Seller Chat..."
                            : isArabic
                              ? "محادثة المورد عبر الموقع"
                              : "Chat with Seller"}
                        </span>
                      </button>
                    </div>
                  )}

                  {canWhatsApp && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={openingWa}
                        onClick={handleOpenWhatsApp}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>
                          {isArabic ? "استفسر عبر واتساب" : "Ask Through WhatsApp"}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                      </button>
                      <p className="text-center text-[11px] text-[var(--sg-muted)]">
                        {isArabic
                          ? "يفتح تطبيق واتساب برسالة جاهزة تحتوي تفاصيل القطعة لإرسالها مباشرة."
                          : "Opens WhatsApp Web or App with a prefilled inquiry message for you to send."}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div className="text-xs text-amber-900">
                      <div className="font-extrabold">
                        {isArabic
                          ? "قنوات التواصل المباشر غير مفعلة لهذا المنتج"
                          : "Direct seller inquiry channels are currently unavailable"}
                      </div>
                      <p className="mt-1 leading-relaxed text-amber-800">
                        {target.fallback_contact?.message ||
                          "Please contact the SpareGate KSA wholesale desk for pricing and availability."}
                      </p>
                    </div>
                  </div>

                  {target.fallback_contact && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {target.fallback_contact.phone && (
                        <a
                          href={`tel:${target.fallback_contact.phone.replace(/\s+/g, "")}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span dir="ltr">{target.fallback_contact.phone}</span>
                        </a>
                      )}
                      {target.fallback_contact.email && (
                        <a
                          href={`mailto:${target.fallback_contact.email}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>{target.fallback_contact.email}</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 border-t border-[var(--sg-border)] pt-3 text-[11px] font-medium text-[var(--sg-muted)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  {isArabic
                    ? "قطع غيار أصلية مع فواتير ضريبية إلكترونية معتمدة في المملكة."
                    : "Verified SpareGate KSA sellers — genuine OEM/OES inventory with ZATCA e-invoices."}
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
