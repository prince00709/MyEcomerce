"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import {
  AuthLayoutPreview,
  AuthLayoutThumbnail,
  type AuthPreviewDirection,
} from "@/components/admin/website/AuthLayoutPreview";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";

interface AuthLayoutOption {
  id: "boxed" | "free" | "focused";
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
}

interface AuthImagesMap {
  customer_login_page_image: string;
  customer_register_page_image: string;
  seller_login_page_image: string;
  forgot_password_page_image: string;
}

const DEFAULT_IMAGES: AuthImagesMap = {
  customer_login_page_image: "",
  customer_register_page_image: "",
  seller_login_page_image: "",
  forgot_password_page_image: "",
};

export default function AuthLayoutSettingsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [layout, setLayout] = useState<"boxed" | "free" | "focused">("boxed");
  const [savedLayout, setSavedLayout] = useState<"boxed" | "free" | "focused">("boxed");
  const [images, setImages] = useState<AuthImagesMap>(DEFAULT_IMAGES);
  const [savedImages, setSavedImages] = useState<AuthImagesMap>(DEFAULT_IMAGES);
  const [saving, setSaving] = useState(false);

  const [previewDir, setPreviewDir] = useState<AuthPreviewDirection>("ltr");
  const [viewingOption, setViewingOption] = useState<AuthLayoutOption | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [uploadingKey, setUploadingKey] = useState<keyof AuthImagesMap | null>(null);

  const handleImageUpload = async (key: keyof AuthImagesMap, file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify.error(isArabic ? "يرجى اختيار ملف صورة صالح" : "Please select a valid image file.");
      return;
    }
    setUploadingKey(key);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiClient.post<ApiResponse<{ id: number; url: string }>>("/uploads", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const uploadedUrl = res.data?.data?.url;
      if (!uploadedUrl) throw new Error("Upload did not return a file URL");

      setImages((prev) => ({ ...prev, [key]: uploadedUrl }));
      setBrokenImages((prev) => {
        const copy = { ...prev };
        delete copy[uploadedUrl];
        return copy;
      });
      notify.success(isArabic ? "تم رفع الصورة بنجاح — اضغط حفظ للتطبيق" : "Image uploaded — click Save to apply.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setUploadingKey(null);
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-auth-layout"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            authentication_layout_select: "boxed" | "free" | "focused";
            images: AuthImagesMap;
            options: AuthLayoutOption[];
          }>
        >("/admin/website/auth-layout")
      ).data.data,
  });

  useEffect(() => {
    if (data) {
      const nextLayout = data.authentication_layout_select || "boxed";
      const raw = data.images || ({} as Partial<AuthImagesMap>);
      const nextImages: AuthImagesMap = {
        customer_login_page_image: raw.customer_login_page_image || "",
        customer_register_page_image: raw.customer_register_page_image || "",
        seller_login_page_image: raw.seller_login_page_image || "",
        forgot_password_page_image: raw.forgot_password_page_image || "",
      };
      setLayout(nextLayout);
      setSavedLayout(nextLayout);
      setImages(nextImages);
      setSavedImages(nextImages);
    }
  }, [data]);

  useEffect(() => {
    if (!viewingOption) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewingOption(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewingOption]);

  const isDirty = useMemo(
    () => layout !== savedLayout || JSON.stringify(images) !== JSON.stringify(savedImages),
    [layout, savedLayout, images, savedImages]
  );

  const handleSave = async (overrideLayout?: "boxed" | "free" | "focused") => {
    const targetLayout = overrideLayout || layout;
    setSaving(true);
    try {
      await apiClient.put("/admin/website/auth-layout", {
        authentication_layout_select: targetLayout,
        images,
      });
      setLayout(targetLayout);
      setSavedLayout(targetLayout);
      setSavedImages(images);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-auth-layout"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      notify.success(isArabic ? "تم حفظ إعدادات صفحات المصادقة" : "Authentication layout settings saved.");
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const options = data?.options || [];

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={isArabic ? "تخطيط وإعدادات المصادقة" : "Authentication Layout & Settings"}
        subtitle={
          isArabic
            ? "اختر تصميم صفحات تسجيل الدخول والتسجيل مع معاينة حقيقية تشمل الهيدر والفوتر."
            : "Choose your Login, Registration, and Password Reset layout with real full-page previews including Header & Footer."
        }
        badge={savedLayout.toUpperCase()}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Global LTR / RTL Preview Switcher */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs shadow-2xs">
              <button
                type="button"
                onClick={() => setPreviewDir("ltr")}
                className={`rounded-lg px-3 py-1.5 font-bold transition cursor-pointer ${
                  previewDir === "ltr"
                    ? "bg-slate-950 text-white"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                LTR (EN)
              </button>
              <button
                type="button"
                onClick={() => setPreviewDir("rtl")}
                className={`rounded-lg px-3 py-1.5 font-bold transition cursor-pointer ${
                  previewDir === "rtl"
                    ? "bg-slate-950 text-white"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                RTL (AR)
              </button>
            </div>

            <Link
              href={`/login?preview_auth=${layout}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {isArabic ? "معاينة صفحة الدخول" : "Open Live Login"}
            </Link>
          </div>
        }
      />

      {/* Template Grid — styled like /admin/website/select-homepage */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#E31824]" />
            <h2 className="text-sm font-black text-slate-950">
              {isArabic ? "اختيار تخطيط صفحة المصادقة" : "Select Authentication Layout"}
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Hover any preview to scroll • Click View for full-size LTR/RTL inspection
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {options.map((opt) => {
            const isSelected = layout === opt.id;
            const isActiveSaved = savedLayout === opt.id;
            return (
              <div
                key={opt.id}
                onClick={() => setLayout(opt.id)}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#E31824] ring-2 ring-[#E31824]/20 shadow-md"
                    : "border-slate-200 hover:border-slate-300 hover:shadow-md"
                }`}
              >
                {/* Live Full-Page Auth Screenshot Thumbnail */}
                <div className="relative h-64 w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  <AuthLayoutThumbnail
                    layout={opt.id}
                    direction={previewDir}
                    alt={isArabic ? opt.name_ar : opt.name}
                  />

                  {/* Top Badges */}
                  <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur-xs">
                      {opt.id}
                    </span>
                    {isActiveSaved && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </span>
                    )}
                  </div>

                  {/* Quick Hover View Pill */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewingOption(opt);
                    }}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-950/85 px-3 py-1.5 text-[11px] font-bold text-white opacity-95 backdrop-blur-xs transition hover:bg-[#E31824] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </button>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-950">
                      {isArabic ? opt.name_ar : opt.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      {isArabic ? opt.description_ar : opt.description}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewingOption(opt);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:border-slate-900 hover:text-slate-950 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      <Link
                        href={`/login?preview_auth=${opt.id}`}
                        target="_blank"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Live
                      </Link>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSave(opt.id);
                      }}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-extrabold transition cursor-pointer ${
                        isActiveSaved
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-950 text-white hover:bg-[#E31824]"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isActiveSaved ? "Applied" : "Apply"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Authentication Page Artwork with Live Image Previews */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <ImageIcon className="h-4 w-4 text-[#E31824]" />
          <div>
            <h2 className="text-sm font-black text-slate-950">
              {isArabic ? "صور صفحات المصادقة" : "Authentication Page Artwork"}
            </h2>
            <p className="text-xs text-slate-500">
              {isArabic
                ? "أضف روابط الصور الظاهرة في تخطيط Boxed و Split Free لكل صفحة مصادقة."
                : "Optional custom artwork URLs displayed in the side panel for Boxed and Split Free layouts."}
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {[
            {
              key: "customer_login_page_image" as const,
              label: isArabic ? "صورة تسجيل دخول العملاء" : "Customer Login Page Image",
              route: "/login",
            },
            {
              key: "customer_register_page_image" as const,
              label: isArabic ? "صورة تسجيل العملاء" : "Customer Registration Page Image",
              route: "/register",
            },
            {
              key: "seller_login_page_image" as const,
              label: isArabic ? "صورة تسجيل دخول الموردين" : "Seller Login Page Image",
              route: "/login?portal=seller",
            },
            {
              key: "forgot_password_page_image" as const,
              label: isArabic ? "صورة استعادة كلمة المرور" : "Forgot Password Page Image",
              route: "/forgot-password",
            },
          ].map((field) => {
            const url = images[field.key];
            return (
              <div
                key={field.key}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/60"
              >
                {/* Clean Stacked Preview Banner */}
                <div
                  className="relative flex h-32 w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-slate-900"
                  style={
                    !url || brokenImages[url]
                      ? {
                          background:
                            "radial-gradient(circle at 20% 20%, rgba(227,24,36,0.28), transparent 55%), linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
                        }
                      : undefined
                  }
                >
                  {url && !brokenImages[url] ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={url}
                      alt={field.label}
                      onError={() => setBrokenImages((prev) => ({ ...prev, [url]: true }))}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-400">
                      <ImageIcon className="h-5 w-5" />
                      <span className="text-[11px] font-semibold">
                        {url ? "Preview unavailable for this URL" : "Default dark automotive gradient"}
                      </span>
                    </div>
                  )}

                  <Link
                    href={field.route}
                    target="_blank"
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs hover:bg-[#E31824] transition"
                  >
                    <span>{field.route}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </Link>
                </div>

                {/* Label, Upload / Change Controls & URL Input */}
                <div className="space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-slate-900">{field.label}</label>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 text-[11px] font-bold text-white hover:bg-[#E31824] transition cursor-pointer">
                        {uploadingKey === field.key ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>{isArabic ? "جاري الرفع..." : "Uploading..."}</span>
                          </>
                        ) : (
                          <>
                            <Upload className="h-3 w-3" />
                            <span>
                              {url
                                ? isArabic
                                  ? "تغيير الصورة"
                                  : "Change Image"
                                : isArabic
                                  ? "رفع صورة"
                                  : "Upload Image"}
                            </span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                          disabled={uploadingKey === field.key}
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = "";
                            void handleImageUpload(field.key, f);
                          }}
                          className="sr-only"
                        />
                      </label>

                      {url && (
                        <button
                          type="button"
                          onClick={() => setImages({ ...images, [field.key]: "" })}
                          title={isArabic ? "إزالة الصورة" : "Remove image"}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 text-[11px] font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>{isArabic ? "حذف" : "Remove"}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="https://... or /uploads/all/ecomercenext/hero-1.jpg"
                    value={url}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setImages({ ...images, [field.key]: nextVal });
                      if (brokenImages[nextVal]) {
                        setBrokenImages((prev) => {
                          const copy = { ...prev };
                          delete copy[nextVal];
                          return copy;
                        });
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#E31824] focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Save Bar */}
      <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-2.5 text-xs">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isDirty ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
            }`}
          />
          <span className="font-bold text-slate-700">
            {isDirty
              ? isArabic
                ? "لديك تغييرات غير محفوظة"
                : "You have unsaved authentication layout changes"
              : isArabic
                ? "جميع إعدادات المصادقة محفوظة"
                : "Authentication layout settings are saved"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={() => {
                setLayout(savedLayout);
                setImages(savedImages);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#E31824] px-5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving
              ? isArabic
                ? "جاري الحفظ..."
                : "Saving..."
              : isArabic
                ? "حفظ إعدادات المصادقة"
                : "Save Authentication Settings"}
          </button>
        </div>
      </div>

      {/* FULL PREVIEW VIEW MODAL */}
      {viewingOption && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setViewingOption(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
              <div>
                <h3 className="text-base font-black text-slate-950">
                  {isArabic ? viewingOption.name_ar : viewingOption.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {isArabic ? viewingOption.description_ar : viewingOption.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/login?preview_auth=${viewingOption.id}`}
                  target="_blank"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#E31824] hover:text-[#E31824]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Live Preview
                </Link>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    void handleSave(viewingOption.id);
                    setViewingOption(null);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#E31824] px-3.5 text-xs font-extrabold text-white hover:bg-[#B9121C] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Apply This Layout
                </button>
                <button
                  type="button"
                  onClick={() => setViewingOption(null)}
                  aria-label="Close preview"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              <AuthLayoutPreview
                layout={viewingOption.id}
                direction={previewDir}
                onDirectionChange={setPreviewDir}
                isArabic={isArabic}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
