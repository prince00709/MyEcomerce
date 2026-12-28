"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Save,
  Search,
  Share2,
  Store,
  Trash2,
  Truck,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { MediaLibraryModal, type MediaLibraryFile } from "@/components/media/MediaLibraryModal";
import { FormSkeleton } from "@/components/skeletons";
import { baseCurrencyCode } from "@/lib/currency";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface ShopPayload {
  id: number;
  name: string;
  slug: string;
  phone: string;
  address: string;
  logo: string;
  logo_url: string | null;
  top_banner_image: string;
  top_banner_files: MediaLibraryFile[];
  top_banner_link: string;
  slider_images: string;
  slider_files: MediaLibraryFile[];
  slider_links: string[];
  banner_full_width_1_images: string;
  banner_full_width_1_files: MediaLibraryFile[];
  banner_full_width_1_links: string[];
  banners_half_width_images: string;
  banners_half_width_files: MediaLibraryFile[];
  banners_half_width_links: string[];
  banner_full_width_2_images: string;
  banner_full_width_2_files: MediaLibraryFile[];
  banner_full_width_2_links: string[];
  meta_title: string;
  meta_description: string;
  facebook: string;
  instagram: string;
  twitter: string;
  youtube: string;
  shipping_cost: number;
  cash_on_delivery_status: boolean;
  bank_payment_status: boolean;
  delivery_pickup_latitude: string;
  delivery_pickup_longitude: string;
  verification_status: boolean;
  commission_percentage: number;
}

type ShopSectionTab = "identity" | "banners" | "social" | "shipping" | "seo";
type PickerTarget = "logo" | "top_banner" | "sliders" | "full_1" | "half" | "full_2" | null;

const inputCls =
  "h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-xs text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)] outline-none focus:border-[var(--admin-accent-border)]";

export default function SellerSettingsPage() {
  const qc = useQueryClient();
  const [section, setSection] = useState<ShopSectionTab>("identity");
  const [saving, setSaving] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    logo: "",
    logo_url: "",
    top_banner_files: [] as MediaLibraryFile[],
    top_banner_link: "",
    slider_files: [] as MediaLibraryFile[],
    slider_links: [] as string[],
    banner_full_width_1_files: [] as MediaLibraryFile[],
    banner_full_width_1_links: [] as string[],
    banners_half_width_files: [] as MediaLibraryFile[],
    banners_half_width_links: [] as string[],
    banner_full_width_2_files: [] as MediaLibraryFile[],
    banner_full_width_2_links: [] as string[],
    facebook: "",
    instagram: "",
    twitter: "",
    youtube: "",
    shipping_cost: "0",
    cash_on_delivery_status: true,
    bank_payment_status: false,
    delivery_pickup_latitude: "",
    delivery_pickup_longitude: "",
    meta_title: "",
    meta_description: "",
  });

  const { data: shop, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["seller-shop"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<ShopPayload>>("/seller/shop")).data.data,
  });

  useEffect(() => {
    if (!shop) return;
    setForm({
      name: shop.name || "",
      phone: shop.phone || "",
      address: shop.address || "",
      logo: shop.logo || "",
      logo_url: shop.logo_url || "",
      top_banner_files: shop.top_banner_files || [],
      top_banner_link: shop.top_banner_link || "",
      slider_files: shop.slider_files || [],
      slider_links: shop.slider_links || [],
      banner_full_width_1_files: shop.banner_full_width_1_files || [],
      banner_full_width_1_links: shop.banner_full_width_1_links || [],
      banners_half_width_files: shop.banners_half_width_files || [],
      banners_half_width_links: shop.banners_half_width_links || [],
      banner_full_width_2_files: shop.banner_full_width_2_files || [],
      banner_full_width_2_links: shop.banner_full_width_2_links || [],
      facebook: shop.facebook || "",
      instagram: shop.instagram || "",
      twitter: shop.twitter || "",
      youtube: shop.youtube || "",
      shipping_cost: String(shop.shipping_cost ?? 0),
      cash_on_delivery_status: Boolean(shop.cash_on_delivery_status),
      bank_payment_status: Boolean(shop.bank_payment_status),
      delivery_pickup_latitude: shop.delivery_pickup_latitude || "",
      delivery_pickup_longitude: shop.delivery_pickup_longitude || "",
      meta_title: shop.meta_title || "",
      meta_description: shop.meta_description || "",
    });
  }, [shop]);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!form.name.trim()) {
      await notifyError(tr("Shop Name is required."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Save Shop Settings?"),
      text: tr("Your storefront identity, banners, shipping options, and SEO metadata will be updated."),
      confirmButtonText: tr("Save Settings"),
      icon: "question",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        logo: form.logo || null,
        top_banner_image: form.top_banner_files.map((f) => f.id).join(","),
        top_banner_link: form.top_banner_link.trim() || null,
        slider_images: form.slider_files.map((f) => f.id).join(","),
        slider_links: form.slider_files.map((_, idx) => form.slider_links[idx] || ""),
        banner_full_width_1_images: form.banner_full_width_1_files.map((f) => f.id).join(","),
        banner_full_width_1_links: form.banner_full_width_1_files.map((_, idx) => form.banner_full_width_1_links[idx] || ""),
        banners_half_width_images: form.banners_half_width_files.map((f) => f.id).join(","),
        banners_half_width_links: form.banners_half_width_files.map((_, idx) => form.banners_half_width_links[idx] || ""),
        banner_full_width_2_images: form.banner_full_width_2_files.map((f) => f.id).join(","),
        banner_full_width_2_links: form.banner_full_width_2_files.map((_, idx) => form.banner_full_width_2_links[idx] || ""),
        facebook: form.facebook.trim() || null,
        instagram: form.instagram.trim() || null,
        twitter: form.twitter.trim() || null,
        youtube: form.youtube.trim() || null,
        shipping_cost: Number(form.shipping_cost || 0),
        cash_on_delivery_status: form.cash_on_delivery_status,
        bank_payment_status: form.bank_payment_status,
        delivery_pickup_latitude: form.delivery_pickup_latitude.trim() !== "" ? Number(form.delivery_pickup_latitude) : null,
        delivery_pickup_longitude: form.delivery_pickup_longitude.trim() !== "" ? Number(form.delivery_pickup_longitude) : null,
        meta_title: form.meta_title.trim() || null,
        meta_description: form.meta_description.trim() || null,
      };
      const r = await apiClient.put("/seller/shop", payload);
      qc.invalidateQueries({ queryKey: ["seller-shop"] });
      qc.invalidateQueries({ queryKey: ["seller-nav-kpis"] });
      await notifySuccess(r.data?.message || tr("Shop settings saved successfully."));
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePickerConfirm = (files: MediaLibraryFile[]) => {
    if (pickerTarget === "logo") {
      const f = files[0];
      setForm((prev) => ({ ...prev, logo: f ? String(f.id) : "", logo_url: f?.url || "" }));
    } else if (pickerTarget === "top_banner") {
      setForm((prev) => ({ ...prev, top_banner_files: files.slice(0, 1) }));
    } else if (pickerTarget === "sliders") {
      setForm((prev) => ({ ...prev, slider_files: files }));
    } else if (pickerTarget === "full_1") {
      setForm((prev) => ({ ...prev, banner_full_width_1_files: files }));
    } else if (pickerTarget === "half") {
      setForm((prev) => ({ ...prev, banners_half_width_files: files }));
    } else if (pickerTarget === "full_2") {
      setForm((prev) => ({ ...prev, banner_full_width_2_files: files }));
    }
    setPickerTarget(null);
  };

  if (isLoading) return <FormSkeleton fields={8} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Shop settings unavailable")}
        message={getApiErrorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  const tabs: Array<{ id: ShopSectionTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "identity", label: tr("Identity & Logo"), icon: Store },
    { id: "banners", label: tr("Banners & Sliders"), icon: ImageIcon },
    { id: "social", label: tr("Social Channels"), icon: Share2 },
    { id: "shipping", label: tr("Shipping & Pickup"), icon: Truck },
    { id: "seo", label: tr("Shop SEO"), icon: Globe },
  ];

  const renderBannerSlot = (
    title: string,
    hint: string,
    target: Exclude<PickerTarget, null | "logo" | "top_banner">,
    filesKey: "slider_files" | "banner_full_width_1_files" | "banners_half_width_files" | "banner_full_width_2_files",
    linksKey: "slider_links" | "banner_full_width_1_links" | "banners_half_width_links" | "banner_full_width_2_links"
  ) => {
    const files = form[filesKey];
    const links = form[linksKey];
    return (
      <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-[var(--admin-ink)]">{title}</p>
            <p className="text-[11px] text-[var(--admin-muted)]">{hint}</p>
          </div>
          <button
            type="button"
            onClick={() => setPickerTarget(target)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)]"
          >
            <ImageIcon className="h-3.5 w-3.5" /> {tr("Select Media")} ({files.length})
          </button>
        </div>

        {files.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {files.map((f, idx) => (
              <div key={`${f.id}-${idx}`} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2.5 space-y-2">
                <div className="relative aspect-[16/7] overflow-hidden rounded-lg bg-[var(--admin-bg)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={f.name} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        [filesKey]: prev[filesKey].filter((_, i) => i !== idx),
                        [linksKey]: prev[linksKey].filter((_, i) => i !== idx),
                      }))
                    }
                    className="absolute end-1.5 top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <input
                  value={links[idx] || ""}
                  onChange={(e) => {
                    const next = [...links];
                    next[idx] = e.target.value;
                    setForm((prev) => ({ ...prev, [linksKey]: next }));
                  }}
                  placeholder={tr("Target URL (optional) e.g. /category/electronics")}
                  className="h-8 w-full rounded-lg border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2.5 text-[11px] text-[var(--admin-ink)] outline-none"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Shop Settings Studio")}
        subtitle={tr("Customize your public storefront branding, promotional banners, social links, shipping rules, and SEO.")}
        badge={shop?.verification_status ? tr("Verified Shop") : tr("Standard Shop")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {shop?.slug && (
              <Link
                href={`/shop/${shop.slug}`}
                target="_blank"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3.5 text-xs font-bold text-[var(--admin-ink)]"
              >
                <ExternalLink className="h-3.5 w-3.5" /> {tr("Visit Live Shop")}
              </Link>
            )}
            <button
              type="submit"
              disabled={saving}
              className="admin-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-5 text-xs font-extrabold disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {tr("Save Shop Settings")}
            </button>
          </div>
        }
      />

      {/* Section Tabs */}
      <div className="admin-card flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-2.5">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              section === id
                ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                : "text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SECTION 1: IDENTITY & LOGO */}
      {section === "identity" && (
        <div className="admin-card space-y-5 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-4">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              {form.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.logo_url} alt={form.name} className="h-full w-full object-contain p-1" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[var(--admin-muted)]">
                  <Store className="h-7 w-7 opacity-45" />
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold text-[var(--admin-ink)]">{tr("Shop Logo")}</p>
              <p className="text-[11px] text-[var(--admin-muted)]">{tr("Recommended 400×400px square PNG or WEBP with transparent background.")}</p>
              <div className="flex items-center gap-2 pt-1">
                <button type="button" onClick={() => setPickerTarget("logo")} className="admin-accent-btn inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold">
                  <ImageIcon className="h-3.5 w-3.5" /> {form.logo_url ? tr("Change Logo") : tr("Select Logo")}
                </button>
                {form.logo_url && (
                  <button type="button" onClick={() => setForm((f) => ({ ...f, logo: "", logo_url: "" }))} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-bold text-rose-600">
                    <Trash2 className="h-3 w-3" /> {tr("Remove")}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Shop Name")} *</label>
              <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Shop Phone")}</label>
              <input dir="ltr" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+880 17XX-XXXXXX" className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Shop Physical Address")}</label>
              <textarea rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder={tr("Street, building, city, postal code...")} className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]" />
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: BANNERS & SLIDERS */}
      {section === "banners" && (
        <div className="admin-card space-y-4 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
          {/* Top Banner */}
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-[var(--admin-ink)]">{tr("Storefront Top Banner")}</p>
                <p className="text-[11px] text-[var(--admin-muted)]">{tr("Displayed across the top header of your public shop page (1400×360px).")}</p>
              </div>
              <button type="button" onClick={() => setPickerTarget("top_banner")} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)]">
                <ImageIcon className="h-3.5 w-3.5" /> {tr("Select Top Banner")}
              </button>
            </div>
            {form.top_banner_files[0] && (
              <div className="relative aspect-[21/6] overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={form.top_banner_files[0].url} alt="Top Banner" className="h-full w-full object-cover" />
                <button type="button" onClick={() => setForm((f) => ({ ...f, top_banner_files: [] }))} className="absolute end-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-white">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <input value={form.top_banner_link} onChange={(e) => setForm((f) => ({ ...f, top_banner_link: e.target.value }))} placeholder={tr("Top Banner Click URL (optional)")} className={inputCls} />
          </div>

          {renderBannerSlot(tr("Hero Carousel Sliders"), tr("Multiple rotating hero banners on your shop landing page."), "sliders", "slider_files", "slider_links")}
          {renderBannerSlot(tr("Full-Width Promotional Banner 1"), tr("Wide showcase banner below featured items."), "full_1", "banner_full_width_1_files", "banner_full_width_1_links")}
          {renderBannerSlot(tr("Half-Width Split Banners"), tr("Side-by-side 2-column category or deal banners."), "half", "banners_half_width_files", "banners_half_width_links")}
          {renderBannerSlot(tr("Full-Width Promotional Banner 2"), tr("Bottom promotional strip before shop footer."), "full_2", "banner_full_width_2_files", "banner_full_width_2_links")}
        </div>
      )}

      {/* SECTION 3: SOCIAL CHANNELS */}
      {section === "social" && (
        <div className="admin-card grid gap-4 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 sm:grid-cols-2">
          {[
            { key: "facebook" as const, label: "Facebook Page URL", placeholder: "https://facebook.com/yourshop" },
            { key: "instagram" as const, label: "Instagram Profile URL", placeholder: "https://instagram.com/yourshop" },
            { key: "twitter" as const, label: "X / Twitter URL", placeholder: "https://x.com/yourshop" },
            { key: "youtube" as const, label: "YouTube Channel URL", placeholder: "https://youtube.com/@yourshop" },
          ].map((item) => (
            <div key={item.key}>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr(item.label)}</label>
              <input
                type="url"
                dir="ltr"
                value={form[item.key]}
                onChange={(e) => setForm((f) => ({ ...f, [item.key]: e.target.value }))}
                placeholder={item.placeholder}
                className={inputCls}
              />
            </div>
          ))}
        </div>
      )}

      {/* SECTION 4: SHIPPING & PICKUP */}
      {section === "shipping" && (
        <div className="admin-card space-y-5 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
                {tr("Default Shop Shipping Cost ({currency})", { currency: baseCurrencyCode() })}
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.shipping_cost}
                onChange={(e) => setForm((f) => ({ ...f, shipping_cost: e.target.value }))}
                className={`${inputCls} tabular-nums font-bold`}
              />
            </div>
            <div className="flex flex-col justify-end gap-2">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-ink)]">
                <span>{tr("Enable Cash on Delivery (COD)")}</span>
                <input type="checkbox" checked={form.cash_on_delivery_status} onChange={(e) => setForm((f) => ({ ...f, cash_on_delivery_status: e.target.checked }))} className="h-4 w-4 accent-[var(--admin-accent)]" />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--admin-ink)]">
                <span>{tr("Enable Bank Transfer Settlement")}</span>
                <input type="checkbox" checked={form.bank_payment_status} onChange={(e) => setForm((f) => ({ ...f, bank_payment_status: e.target.checked }))} className="h-4 w-4 accent-[var(--admin-accent)]" />
              </label>
            </div>
          </div>

          <div className="border-t border-[var(--admin-line)] pt-4 space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <MapPin className="h-3.5 w-3.5" /> {tr("Warehouse / Pickup Map Coordinates")}
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Pickup Latitude")}</label>
                <input dir="ltr" value={form.delivery_pickup_latitude} onChange={(e) => setForm((f) => ({ ...f, delivery_pickup_latitude: e.target.value }))} placeholder="e.g. 23.8103" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Pickup Longitude")}</label>
                <input dir="ltr" value={form.delivery_pickup_longitude} onChange={(e) => setForm((f) => ({ ...f, delivery_pickup_longitude: e.target.value }))} placeholder="e.g. 90.4125" className={`${inputCls} font-mono`} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: SHOP SEO + LIVE PREVIEW */}
      {section === "seo" && (
        <div className="admin-card grid gap-6 rounded-[24px] border border-[var(--admin-line)] bg-[var(--admin-card)] p-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div>
              <div className="mb-1 flex justify-between text-xs font-bold text-[var(--admin-ink)]">
                <label>{tr("Meta Title")}</label>
                <span className="font-mono text-[10px] text-[var(--admin-muted)]">{form.meta_title.length}/60</span>
              </div>
              <input value={form.meta_title} onChange={(e) => setForm((f) => ({ ...f, meta_title: e.target.value }))} placeholder={form.name || tr("Official Storefront Title")} className={inputCls} />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs font-bold text-[var(--admin-ink)]">
                <label>{tr("Meta Description")}</label>
                <span className="font-mono text-[10px] text-[var(--admin-muted)]">{form.meta_description.length}/160</span>
              </div>
              <textarea rows={4} value={form.meta_description} onChange={(e) => setForm((f) => ({ ...f, meta_description: e.target.value }))} placeholder={tr("Describe your shop, featured categories, fast shipping, and authenticity guarantee...")} className="w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-3 text-xs text-[var(--admin-ink)] outline-none focus:border-[var(--admin-accent-border)]" />
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/55 p-4 space-y-2">
              <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                <Search className="h-3 w-3" /> {tr("Live Google Search Preview")}
              </p>
              <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
                <p className="truncate text-[11px] text-emerald-600">
                  https://storefront/shop/{shop?.slug || "your-shop"}
                </p>
                <p className="mt-1 line-clamp-1 text-base font-bold text-blue-600">
                  {form.meta_title || form.name || tr("Your Shop Name")}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--admin-muted)]">
                  {form.meta_description || tr("Browse verified products, exclusive vouchers, and fast nationwide delivery from our official store.")}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <MediaLibraryModal
        open={pickerTarget !== null}
        multiple={pickerTarget !== "logo" && pickerTarget !== "top_banner"}
        acceptType="image"
        selected={
          pickerTarget === "top_banner"
            ? form.top_banner_files
            : pickerTarget === "sliders"
              ? form.slider_files
              : pickerTarget === "full_1"
                ? form.banner_full_width_1_files
                : pickerTarget === "half"
                  ? form.banners_half_width_files
                  : pickerTarget === "full_2"
                    ? form.banner_full_width_2_files
                    : []
        }
        title={tr("Select Shop Media")}
        onClose={() => setPickerTarget(null)}
        onConfirm={handlePickerConfirm}
      />
    </form>
  );
}
