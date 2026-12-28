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
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import {
  AuthLayoutPreview,
  AuthLayoutThumbnail,
  type AuthPreviewDirection,
} from "@/components/admin/website/AuthLayoutPreview";
import {
  WebsiteSaveBar,
  WebsiteSectionCard,
} from "@/components/admin/website/WebsiteSetupPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import type { ApiResponse } from "@/types";
import { tr, localizePair } from "@/lib/i18n";

type AuthLayoutType = "boxed" | "free" | "focused" | "glass_panel";

interface AuthLayoutOption {
  id: AuthLayoutType;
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
  customer_login_page_image: "/images/auth/customer-login.jpg",
  customer_register_page_image: "/images/auth/customer-register.jpg",
  seller_login_page_image: "/images/auth/seller-login.jpg",
  forgot_password_page_image: "/images/auth/forgot-password.jpg",
};

const LAYOUT_BADGES: Record<AuthLayoutType, string> = {
  boxed: "Split Card",
  free: "Full-Height 50/50",
  focused: "Minimal Focused",
  glass_panel: "Liquid Glass Panel",
};

export default function AuthLayoutSettingsPage() {
  const { isArabic } = useApp();
  const queryClient = useQueryClient();

  const [layout, setLayout] = useState<AuthLayoutType>("boxed");
  const [savedLayout, setSavedLayout] = useState<AuthLayoutType>("boxed");
  const [images, setImages] = useState<AuthImagesMap>(DEFAULT_IMAGES);
  const [savedImages, setSavedImages] = useState<AuthImagesMap>(DEFAULT_IMAGES);
  const [saving, setSaving] = useState(false);

  const [previewDir, setPreviewDir] = useState<AuthPreviewDirection>("ltr");
  const [viewingOption, setViewingOption] = useState<AuthLayoutOption | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-auth-layout"],
    staleTime: 60_000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{
            authentication_layout_select: AuthLayoutType;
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

  const handleSave = async (overrideLayout?: AuthLayoutType, skipConfirm = false) => {
    const targetLayout = overrideLayout || layout;
    if (!skipConfirm) {
      const ok = await confirmAction({
        title: tr("Save authentication layout & artworks?"),
        text: tr("Shoppers, sellers, and admins will immediately see this layout and artwork on Sign In, Register, and Password Reset pages."),
        confirmButtonText: tr("Yes, Save"),
        icon: "question",
      });
      if (!ok) return;
    }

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
      await notifySuccess(
        tr("Authentication layout saved"),
        tr("Live login, registration, and password reset pages now use your selection.")
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = async () => {
    const ok = await confirmAction({
      title: tr("Discard unsaved changes?"),
      text: tr("Your layout and artwork edits will revert to the last saved configuration."),
      confirmButtonText: tr("Discard"),
      danger: true,
    });
    if (!ok) return;
    setLayout(savedLayout);
    setImages(savedImages);
  };

  const handleRemoveImage = async (key: keyof AuthImagesMap, label: string) => {
    const ok = await confirmAction({
      title: tr("Remove custom artwork?"),
      text: tr("{label} will fall back to the default modern glass backdrop.", { label }),
      confirmButtonText: tr("Remove"),
      danger: true,
    });
    if (!ok) return;
    setImages((prev) => ({ ...prev, [key]: "" }));
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const options = data?.options || [];

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={tr("Authentication Layout & Settings")}
        subtitle={tr("Configure modern, responsive, animated Sign In, Registration, and Password Reset layouts with live previews.")}
        badge={savedLayout.toUpperCase()}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5 text-xs shadow-2xs">
              <button
                type="button"
                onClick={() => setPreviewDir("ltr")}
                className={`rounded-lg px-3 py-1.5 font-bold transition cursor-pointer ${
                  previewDir === "ltr"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {tr("LTR (EN)")}
              </button>
              <button
                type="button"
                onClick={() => setPreviewDir("rtl")}
                className={`rounded-lg px-3 py-1.5 font-bold transition cursor-pointer ${
                  previewDir === "rtl"
                    ? "bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {tr("RTL (AR)")}
              </button>
            </div>

            <Link
              href={`/login?preview_auth=${layout}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Open Live Login")}
            </Link>
            <Link
              href={`/register?preview_auth=${layout}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {tr("Register Preview")}
            </Link>
          </div>
        }
      />

      {/* Template Grid */}
      <WebsiteSectionCard
        title={tr("Select Authentication Layout")}
        description={tr("Click any layout to select, inspect Desktop/Tablet/Mobile in View, or apply immediately.")}
        icon={<ShieldCheck className="h-4 w-4" />}
      >
        <div className="grid gap-5 md:grid-cols-3">
          {options.map((opt) => {
            const isSelected = layout === opt.id;
            const isActiveSaved = savedLayout === opt.id;
            const optRecord = opt as unknown as Record<string, unknown>;
            const optName = localizePair(opt.name, opt.name_ar, optRecord["name_bd"]);
            const optDesc = localizePair(opt.description, opt.description_ar, optRecord["description_bd"]);

            return (
              <div
                key={opt.id}
                onClick={() => setLayout(opt.id)}
                className={`admin-card group flex flex-col overflow-hidden rounded-2xl border-2 bg-[var(--admin-card)] transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? "border-[var(--admin-accent-strong)] shadow-md"
                    : "border-[var(--admin-line)] hover:border-[var(--admin-ink)]/30 hover:shadow-md"
                }`}
              >
                <div className="relative h-64 w-full overflow-hidden border-b border-[var(--admin-line)] bg-[var(--admin-bg)]">
                  <AuthLayoutThumbnail
                    layout={opt.id}
                    direction={previewDir}
                    alt={optName}
                  />

                  <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-white backdrop-blur-xs">
                      {LAYOUT_BADGES[opt.id] || opt.id}
                    </span>
                    {isActiveSaved && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                        <CheckCircle2 className="h-3 w-3" /> {tr("Active")}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewingOption(opt);
                    }}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-950/85 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-xs transition hover:bg-slate-900 active:scale-[0.97] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {tr("Inspect")}
                  </button>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-sm font-black text-[var(--admin-ink)]">{optName}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">{optDesc}</p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--admin-line)] pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewingOption(opt);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] active:scale-[0.97] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {tr("View")}
                      </button>
                      <Link
                        href={`/login?preview_auth=${opt.id}`}
                        target="_blank"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-strong)]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {tr("Live")}
                      </Link>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSave(opt.id);
                      }}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-extrabold transition active:scale-[0.97] cursor-pointer ${
                        isActiveSaved
                          ? "border border-emerald-500/30 bg-emerald-500/12 text-emerald-700"
                          : "admin-accent-btn"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isActiveSaved ? tr("Applied") : tr("Apply")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </WebsiteSectionCard>

      {/* Authentication Page Artwork */}
      <WebsiteSectionCard
        title={tr("Authentication Showcase Artwork")}
        description={tr("Optional custom imagery shown in the side showcase panel on Boxed and Split layouts.")}
        icon={<ImageIcon className="h-4 w-4" />}
      >
        <div className="grid gap-4 md:grid-cols-2">
          {[
            {
              key: "customer_login_page_image" as const,
              label: tr("Customer Sign In Artwork"),
              route: "/login",
            },
            {
              key: "customer_register_page_image" as const,
              label: tr("Customer Registration Artwork"),
              route: "/register",
            },
            {
              key: "seller_login_page_image" as const,
              label: tr("Seller Portal Sign In Artwork"),
              route: "/login?portal=seller",
            },
            {
              key: "forgot_password_page_image" as const,
              label: tr("Password Recovery Artwork"),
              route: "/forgot-password",
            },
          ].map((field) => {
            const url = images[field.key];
            return (
              <div
                key={field.key}
                className="overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45"
              >
                <div
                  className="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-[var(--admin-line)] bg-slate-900"
                  style={
                    !url || brokenImages[url]
                      ? {
                          background:
                            "radial-gradient(circle at 18% 22%, rgba(99,102,241,0.34), transparent 52%), radial-gradient(circle at 82% 78%, rgba(16,185,129,0.22), transparent 55%), linear-gradient(135deg, #0b1120 0%, #1e293b 100%)",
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
                    <div className="flex flex-col items-center gap-1.5 text-slate-300">
                      <ImageIcon className="h-5 w-5 opacity-80" />
                      <span className="text-[11px] font-semibold">
                        {url
                          ? tr("Preview unavailable for this URL")
                          : tr("Default modern liquid-glass mesh backdrop")}
                      </span>
                    </div>
                  )}

                  <Link
                    href={field.route}
                    target="_blank"
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs transition hover:bg-slate-900"
                  >
                    <span>{field.route}</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </Link>
                </div>

                <div className="space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-[var(--admin-ink)]">{field.label}</label>
                    <div className="flex items-center gap-1.5">
                      <ImagePickButton
                        label={url ? tr("Change Image") : tr("Upload Image")}
                        className="admin-accent-btn inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition active:scale-[0.97] cursor-pointer"
                        onSelect={(file) => {
                          setImages((prev) => ({ ...prev, [field.key]: file.url }));
                          setBrokenImages((prev) => {
                            const copy = { ...prev };
                            delete copy[file.url];
                            return copy;
                          });
                        }}
                      />

                      {url && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveImage(field.key, field.label)}
                          title={tr("Remove image")}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 text-[11px] font-bold text-rose-600 transition hover:bg-rose-500/20 active:scale-[0.97] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>{tr("Remove")}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="https://... or /uploads/all/..."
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
                    className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 py-2 text-xs font-medium text-[var(--admin-ink)] focus:border-[var(--admin-accent-strong)] focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </WebsiteSectionCard>

      <WebsiteSaveBar
        saving={saving}
        dirty={isDirty}
        onSave={() => void handleSave(undefined, false)}
        onReset={() => void handleDiscard()}
        label={tr("Save Authentication Settings")}
        hint={
          isDirty
            ? tr("You have unsaved authentication layout or artwork changes.")
            : tr("Authentication layout settings are saved and live.")
        }
      />

      {/* FULL PREVIEW MODAL */}
      {viewingOption && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setViewingOption(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/80 px-5 py-3.5">
              <div>
                <h3 className="text-base font-black text-[var(--admin-ink)]">
                  {localizePair(
                    viewingOption.name,
                    viewingOption.name_ar,
                    (viewingOption as unknown as Record<string, unknown>)["name_bd"]
                  )}
                </h3>
                <p className="text-xs text-[var(--admin-muted)]">
                  {localizePair(
                    viewingOption.description,
                    viewingOption.description_ar,
                    (viewingOption as unknown as Record<string, unknown>)["description_bd"]
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/login?preview_auth=${viewingOption.id}`}
                  target="_blank"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-[var(--admin-accent-strong)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {tr("Open Live Preview")}
                </Link>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const id = viewingOption.id;
                    setViewingOption(null);
                    void handleSave(id);
                  }}
                  className="admin-accent-btn inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold active:scale-[0.97] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  {tr("Apply This Layout")}
                </button>
                <button
                  type="button"
                  onClick={() => setViewingOption(null)}
                  aria-label={tr("Close preview")}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[var(--admin-bg)] p-4">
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
