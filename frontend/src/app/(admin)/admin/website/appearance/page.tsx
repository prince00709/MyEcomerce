"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Code2,
  Cookie,
  ExternalLink,
  Eye,
  Globe,
  Image as ImageIcon,
  Info,
  Megaphone,
  Palette,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stamp,
  Trash2,
  Type,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { WebsiteToggleRow } from "@/components/admin/website/WebsiteSetupPrimitives";
import {
  APPEARANCE_INPUT_CLASS,
  APPEARANCE_TEXTAREA_CLASS,
  AppearanceCodePanel,
  AppearanceCounter,
  AppearanceField,
  AppearancePositionGrid,
  AppearanceSectionCard,
  AppearanceSegmented,
  AppearanceSlider,
  AppearanceToggleCard,
  PreviewStat,
  formatWatermarkPosition,
  type WatermarkPosition,
} from "@/components/admin/website/AppearanceFormControls";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import {
  AddToCartButton,
  type AddToCartButtonRadius,
  type AddToCartButtonSize,
  type AddToCartButtonStyle,
} from "@/components/product/AddToCartButton";
import type { ApiResponse } from "@/types";

interface AppearanceForm {
  website_name: string;
  site_motto: string;
  site_icon: string;
  system_logo_white: string;
  system_logo_black: string;
  uploaded_image_format: "default" | "png" | "jpg" | "webp";
  base_color: string;
  base_hov_color: string;
  secondary_base_color: string;
  secondary_base_hov_color: string;
  flash_deal_banner: string;
  flash_deal_banner_small: string;
  use_image_watermark: boolean;
  image_watermark_type: "image" | "text";
  watermark_image: string;
  watermark_text: string;
  watermark_text_size: number;
  watermark_text_color: string;
  watermark_position: WatermarkPosition;
  watermark_opacity: number;
  watermark_image_size: number;
  meta_title: string;
  meta_description: string;
  meta_keywords: string;
  meta_image: string;
  show_cookies_agreement: boolean;
  cookies_agreement_text: string;
  show_website_popup: boolean;
  website_popup_title: string;
  website_popup_content: string;
  custom_css: string;
  add_to_cart_style: AddToCartButtonStyle;
  add_to_cart_color: string;
  add_to_cart_text_color: string;
  add_to_cart_radius: AddToCartButtonRadius;
  add_to_cart_size: AddToCartButtonSize;
  header_script: string;
  footer_script: string;
}

const DEFAULT_FORM: AppearanceForm = {
  website_name: "ecomerceNext",
  site_motto: "Multi-Vendor Online Marketplace",
  site_icon: "/images/ecomercenext-logo.png",
  system_logo_white: "/images/ecomercenext-logo-white.png",
  system_logo_black: "/images/ecomercenext-logo.png",
  uploaded_image_format: "default",
  base_color: "#E31824",
  base_hov_color: "#B9121C",
  secondary_base_color: "#111111",
  secondary_base_hov_color: "#262626",
  flash_deal_banner: "",
  flash_deal_banner_small: "",
  use_image_watermark: false,
  image_watermark_type: "text",
  watermark_image: "",
  watermark_text: "ecomerceNext",
  watermark_text_size: 20,
  watermark_text_color: "#FFFFFF",
  watermark_position: "bottom-right",
  watermark_opacity: 65,
  watermark_image_size: 40,
  meta_title: "",
  meta_description: "",
  meta_keywords: "",
  meta_image: "",
  show_cookies_agreement: false,
  cookies_agreement_text: "",
  show_website_popup: false,
  website_popup_title: "",
  website_popup_content: "",
  custom_css: "",
  add_to_cart_style: "3d-raised",
  add_to_cart_color: "#C9321F",
  add_to_cart_text_color: "#FFFFFF",
  add_to_cart_radius: "rounded",
  add_to_cart_size: "md",
  header_script: "",
  footer_script: "",
};

const THEME_PRESETS = [
  { name: "ecomerceNext Red", base_color: "#E31824", base_hov_color: "#B9121C", secondary_base_color: "#111111", secondary_base_hov_color: "#262626" },
  { name: "NAPA Blue & Gold", base_color: "#0B1B7A", base_hov_color: "#081259", secondary_base_color: "#F6BE13", secondary_base_hov_color: "#D9A408" },
  { name: "Royal Cobalt", base_color: "#2563EB", base_hov_color: "#1D4ED8", secondary_base_color: "#0F172A", secondary_base_hov_color: "#1E293B" },
  { name: "Emerald OEM", base_color: "#059669", base_hov_color: "#047857", secondary_base_color: "#064E3B", secondary_base_hov_color: "#065F46" },
  { name: "Amber Torque", base_color: "#D97706", base_hov_color: "#B45309", secondary_base_color: "#1C1917", secondary_base_hov_color: "#292524" },
];

function previewInk(hex: string): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return "#FFFFFF";
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62 ? "#17171C" : "#FFFFFF";
}

type TabKey = "theme" | "watermark" | "seo" | "engagement" | "custom_code";

const APPEARANCE_TAB_GUIDES: Record<
  TabKey,
  {
    title: string;
    titleAr: string;
    subtitle: string;
    subtitleAr: string;
    items: Array<{ title: string; titleAr: string; text: string; textAr: string }>;
  }
> = {
  theme: {
    title: "Why this tab exists",
    titleAr: "لماذا هذه التبويبة",
    subtitle: "This tab sets the storefront name, logos, favicon, and the colors shoppers see.",
    subtitleAr: "هذه التبويبة تضبط اسم المتجر والشعارات وأيقونة المتصفح والألوان التي يراها المتسوق.",
    items: [
      {
        title: "Why use it",
        titleAr: "لماذا تستخدمها",
        text: "Shoppers recognize the store from the name, header logo, footer logo, browser icon, and theme colors saved here.",
        textAr: "يتعرف المتسوق على المتجر من الاسم وشعار الرأس وشعار التذييل وأيقونة المتصفح وألوان الثيم المحفوظة هنا.",
      },
      {
        title: "When to use it",
        titleAr: "متى تستخدمها",
        text: "Use it when launching the store, rebranding, or when the header, footer, or browser icon looks wrong.",
        textAr: "استخدمها عند إطلاق المتجر أو إعادة الهوية، أو عندما يظهر الرأس أو التذييل أو أيقونة المتصفح بشكل خاطئ.",
      },
      {
        title: "What changes",
        titleAr: "ما الذي يتغير",
        text: "Saved identity and colors apply on the storefront. Admin panel colors stay in the header theme panel.",
        textAr: "الهوية والألوان المحفوظة تظهر في المتجر. ألوان لوحة الإدارة تبقى في لوحة الثيم أعلى الصفحة.",
      },
    ],
  },
  watermark: {
    title: "Why this tab exists",
    titleAr: "لماذا هذه التبويبة",
    subtitle: "This tab stamps your brand on new product photos so catalog images stay identifiable.",
    subtitleAr: "هذه التبويبة تضع علامتك التجارية على صور المنتجات الجديدة حتى تبقى صور الكتالوج معروفة.",
    items: [
      {
        title: "Why use it",
        titleAr: "لماذا تستخدمها",
        text: "A watermark helps protect product photos when they are copied or shared outside the store.",
        textAr: "العلامة المائية تساعد على حماية صور المنتجات عند نسخها أو مشاركتها خارج المتجر.",
      },
      {
        title: "When to use it",
        titleAr: "متى تستخدمها",
        text: "Turn it on when catalog images need protection. Leave it off if product photos should stay unmarked.",
        textAr: "شغّلها عندما تحتاج صور الكتالوج إلى حماية. اتركها مطفأة إذا كان يجب أن تبقى صور المنتجات بلا علامة.",
      },
      {
        title: "What stays unchanged",
        titleAr: "ما الذي لا يتغير",
        text: "Turning the watermark off leaves later uploads unmarked. GIF and SVG files stay unchanged either way.",
        textAr: "إيقاف العلامة المائية يترك الرفعات اللاحقة بلا علامة. ملفات GIF و SVG تبقى كما هي في الحالتين.",
      },
    ],
  },
  seo: {
    title: "Why this tab exists",
    titleAr: "لماذا هذه التبويبة",
    subtitle: "This tab stores the fallback title, description, and share image used when a page has none of its own.",
    subtitleAr: "هذه التبويبة تحفظ العنوان والوصف وصورة المشاركة الاحتياطية عندما لا تملك الصفحة قيمها الخاصة.",
    items: [
      {
        title: "Why use it",
        titleAr: "لماذا تستخدمها",
        text: "Search results and shared links need a clear title, description, and image even for pages that were saved without SEO fields.",
        textAr: "نتائج البحث والروابط المشاركة تحتاج عنواناً ووصفاً وصورة واضحة حتى للصفحات التي حُفظت بلا حقول سيو.",
      },
      {
        title: "When to use it",
        titleAr: "متى تستخدمها",
        text: "Set these defaults before launch, and update them when search snippets or shared previews look generic.",
        textAr: "اضبط هذه القيم الافتراضية قبل الإطلاق، وحدّثها عندما تبدو نتائج البحث أو معاينات المشاركة عامة.",
      },
      {
        title: "What it does not replace",
        titleAr: "ما الذي لا تستبدله",
        text: "A page that already has its own SEO title and description keeps those values. These fields fill the gaps.",
        textAr: "الصفحة التي تملك عنوان سيو ووصفاً خاصين بها تحتفظ بهما. هذه الحقول تملأ الفراغات فقط.",
      },
    ],
  },
  engagement: {
    title: "Why this tab exists",
    titleAr: "لماذا هذه التبويبة",
    subtitle: "This tab controls shopper cookie consent and the welcome popup on the storefront.",
    subtitleAr: "هذه التبويبة تتحكم في موافقة ملفات تعريف الارتباط والنافذة الترحيبية للمتسوق في المتجر.",
    items: [
      {
        title: "Why use it",
        titleAr: "لماذا تستخدمها",
        text: "The cookie banner asks shoppers for consent, and the popup can show a first-visit message or offer.",
        textAr: "شريط الكوكيز يطلب موافقة المتسوق، والنافذة المنبثقة يمكن أن تعرض رسالة أو عرضاً في الزيارة الأولى.",
      },
      {
        title: "When to use it",
        titleAr: "متى تستخدمها",
        text: "Use the banner when tracking needs consent, and use the popup when a first visit needs a message.",
        textAr: "استخدم الشريط عندما يحتاج التتبع إلى موافقة، واستخدم النافذة عندما تحتاج الزيارة الأولى إلى رسالة.",
      },
      {
        title: "Where it appears",
        titleAr: "أين تظهر",
        text: "Both appear for shoppers on the storefront only. They never show inside this admin panel.",
        textAr: "كلاهما يظهر للمتسوق في المتجر فقط. لا يظهران داخل لوحة الإدارة هذه.",
      },
    ],
  },
  custom_code: {
    title: "Why this tab exists",
    titleAr: "لماذا هذه التبويبة",
    subtitle: "This tab adds small storefront CSS and tracking snippets without a code deploy.",
    subtitleAr: "هذه التبويبة تضيف CSS صغيراً وسكربتات تتبع للمتجر دون نشر كود.",
    items: [
      {
        title: "Why use it",
        titleAr: "لماذا تستخدمها",
        text: "Use custom CSS for small visual tweaks, and header or footer scripts for analytics, pixels, or tag managers.",
        textAr: "استخدم CSS المخصص لتعديلات بصرية صغيرة، وسكربتات الرأس أو التذييل للتحليلات أو البكسلات أو مديري الوسوم.",
      },
      {
        title: "When to use it",
        titleAr: "متى تستخدمها",
        text: "Use it when a storefront change is too small for a release, or when a tracking tool must load on every shop page.",
        textAr: "استخدمها عندما يكون تعديل المتجر أصغر من أن يحتاج إصداراً، أو عندما يجب أن يعمل أداة تتبع في كل صفحات المتجر.",
      },
      {
        title: "Safe use",
        titleAr: "الاستخدام الآمن",
        text: "Paste only code you trust. When the cookie banner is on, scripts wait for analytics or marketing consent.",
        textAr: "الصق كوداً تثق به فقط. عند تشغيل شريط الكوكيز تنتظر السكربتات موافقة التحليلات أو التسويق.",
      },
    ],
  },
};

function AppearanceTabGuide({ tab, isArabic }: { tab: TabKey; isArabic: boolean }) {
  const guide = APPEARANCE_TAB_GUIDES[tab];
  return (
    <section className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-[var(--admin-shadow)]">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
          <Info className="h-4 w-4" />
        </span>
        <div>
          <h3 className="text-sm font-black text-[var(--admin-ink)]">{isArabic ? guide.titleAr : guide.title}</h3>
          <p className="text-xs text-[var(--admin-muted)]">{isArabic ? guide.subtitleAr : guide.subtitle}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {guide.items.map((item) => (
          <div key={item.title} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{isArabic ? item.titleAr : item.title}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--admin-muted)]">{isArabic ? item.textAr : item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

type ImageFieldKey =
  | "site_icon"
  | "system_logo_white"
  | "system_logo_black"
  | "flash_deal_banner"
  | "flash_deal_banner_small"
  | "watermark_image"
  | "meta_image";

const WATERMARK_POS_CLASSES: Record<AppearanceForm["watermark_position"], string> = {
  "top-left": "top-3 left-3",
  "top-center": "top-3 left-1/2 -translate-x-1/2",
  "top-right": "top-3 right-3",
  "bottom-left": "bottom-3 left-3",
  "bottom-center": "bottom-3 left-1/2 -translate-x-1/2",
  "bottom-right": "bottom-3 right-3",
  center: "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
};

export default function AppearanceSettingsPage() {
  const { isArabic, refreshBootstrap } = useApp();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<AppearanceForm>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<AppearanceForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("theme");
  const [previewCartQty, setPreviewCartQty] = useState(0);
  const [imagePreviews, setImagePreviews] = useState<Partial<Record<ImageFieldKey, string>>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["admin-website-appearance"],
    queryFn: async () =>
      (
        await apiClient.get<
          ApiResponse<{ settings: AppearanceForm; image_previews?: Partial<Record<ImageFieldKey, string>> }>
        >("/admin/website/appearance")
      ).data.data,
  });

  useEffect(() => {
    if (data?.settings) {
      const s = data.settings;
      const merged: AppearanceForm = {
        ...DEFAULT_FORM,
        ...s,
        website_name: s.website_name || DEFAULT_FORM.website_name,
        site_motto: s.site_motto || DEFAULT_FORM.site_motto,
        site_icon: s.site_icon || "",
        system_logo_white: s.system_logo_white || "",
        system_logo_black: s.system_logo_black || "",
        uploaded_image_format: s.uploaded_image_format || "default",
        base_color: s.base_color || "#E31824",
        base_hov_color: s.base_hov_color || "#B9121C",
        secondary_base_color: s.secondary_base_color || "#111111",
        secondary_base_hov_color: s.secondary_base_hov_color || "#262626",
        flash_deal_banner: s.flash_deal_banner || "",
        flash_deal_banner_small: s.flash_deal_banner_small || "",
        image_watermark_type: s.image_watermark_type === "image" ? "image" : "text",
        watermark_image: s.watermark_image || "",
        watermark_text: s.watermark_text || "ecomerceNext",
        watermark_text_size: Number(s.watermark_text_size) || 20,
        watermark_text_color: s.watermark_text_color || "#FFFFFF",
        watermark_position: s.watermark_position || "bottom-right",
        watermark_opacity: Number.isFinite(Number(s.watermark_opacity)) ? Number(s.watermark_opacity) : 65,
        watermark_image_size: Number.isFinite(Number(s.watermark_image_size)) ? Number(s.watermark_image_size) : 40,
        meta_title: s.meta_title || "",
        meta_description: s.meta_description || "",
        meta_keywords: s.meta_keywords || "",
        meta_image: s.meta_image || "",
        cookies_agreement_text: s.cookies_agreement_text || "",
        website_popup_title: s.website_popup_title || "",
        website_popup_content: s.website_popup_content || "",
        custom_css: s.custom_css || "",
        header_script: s.header_script || "",
        footer_script: s.footer_script || "",
      };
      setForm(merged);
      setSavedSnapshot(merged);
      setImagePreviews(data.image_previews || {});
    }
  }, [data]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(savedSnapshot),
    [form, savedSnapshot]
  );

  const handleSave = async () => {
    const ok = await confirmAction({
      title: isArabic ? "حفظ إعدادات المظهر؟" : "Save appearance settings?",
      text: isArabic
        ? "سيتم تطبيق الهوية والشعارات والألوان والعلامة المائية والسيو والأكواد على الموقع."
        : "Identity, logos, theme, watermark, SEO, cookies, and scripts will be applied to the storefront.",
      confirmButtonText: isArabic ? "حفظ" : "Save settings",
      cancelButtonText: isArabic ? "إلغاء" : "Cancel",
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      await apiClient.put("/admin/website/appearance", { settings: form });
      setSavedSnapshot(form);
      await queryClient.invalidateQueries({ queryKey: ["admin-website-appearance"] });
      await refreshBootstrap();
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      await notifySuccess(
        isArabic ? "تم حفظ إعدادات المظهر" : "Appearance saved",
        isArabic ? "التغييرات ظاهرة الآن في المتجر." : "The storefront is using these settings now."
      );
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const ok = await confirmAction({
      title: isArabic ? "تجاهل التغييرات؟" : "Discard unsaved changes?",
      text: isArabic
        ? "ستعود كل تبويبات المظهر إلى آخر نسخة محفوظة."
        : "Every appearance tab will return to the last saved version.",
      confirmButtonText: isArabic ? "تجاهل" : "Discard",
      cancelButtonText: isArabic ? "الإبقاء" : "Keep editing",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setForm(savedSnapshot);
    await notifySuccess(
      isArabic ? "تمت استعادة الإعدادات" : "Changes discarded",
      isArabic ? "عادت الحقول إلى آخر حفظ." : "Fields match the last saved settings."
    );
  };

  const handleRemoveImage = async (key: ImageFieldKey, label: string) => {
    const ok = await confirmAction({
      title: isArabic ? `إزالة ${label}؟` : `Remove ${label}?`,
      text: isArabic
        ? "ستُمسح الصورة من النموذج. احفظ لتطبيق الإزالة."
        : "The image will be cleared from this form. Save to apply the removal.",
      confirmButtonText: isArabic ? "إزالة" : "Remove",
      cancelButtonText: isArabic ? "إلغاء" : "Cancel",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    setForm((prev) => ({ ...prev, [key]: "" }));
    setImagePreviews((prev) => ({ ...prev, [key]: "" }));
    await notifySuccess(
      isArabic ? "تمت إزالة الصورة" : "Image removed",
      isArabic ? "احفظ لتطبيق الإزالة على الموقع." : "Save to apply the removal on the storefront."
    );
  };

  if (isLoading) return <TableSkeleton rows={6} />;

  const sitePreviewHost = (() => {
    try {
      return new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").host;
    } catch {
      return "localhost:3000";
    }
  })();

  const renderUploadCard = (
    key: ImageFieldKey,
    label: string,
    hint: string,
    darkSurface = false
  ) => {
    const val = form[key];
    const previewSrc =
      val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/")
        ? val
        : imagePreviews[key] || "";
    return (
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-slate-900">{label}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{hint}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <ImagePickButton
              label={val ? "Change" : "Upload"}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-[11px] font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#E31824] cursor-pointer"
              onSelect={(file) => {
                setForm((prev) => ({ ...prev, [key]: file.url }));
                setImagePreviews((prev) => ({ ...prev, [key]: file.url }));
              }}
            />
            {val && (
              <button
                type="button"
                onClick={() => void handleRemoveImage(key, label)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100 cursor-pointer"
                title="Remove"
                aria-label={`Remove ${label}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div
          className={`flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border px-3 ${
            darkSurface ? "admin-logo-preview-dark" : "admin-logo-preview-light"
          }`}
        >
          {previewSrc ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={previewSrc}
              alt={label}
              className="max-h-14 w-auto max-w-full object-contain"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          ) : (
            <span className="admin-logo-preview-empty inline-flex items-center gap-1.5 text-[11px] font-semibold">
              <ImageIcon className="h-4 w-4" />
              {val ? "Image preview unavailable" : "No custom image"}
            </span>
          )}
        </div>

        <input
          type="text"
          placeholder="https://... or /uploads/..."
          value={val}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          className={APPEARANCE_INPUT_CLASS}
        />
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-24">
      <AdminPageHeader
        title={isArabic ? "مظهر الموقع (Appearance)" : "Website Appearance & Branding Studio"}
        subtitle={
          isArabic
            ? "تخصيص الهوية والشعارات والألوان والعلامة المائية والسيو والكوكيز والأكواد المخصصة."
            : "Manage brand logos, favicon, theme colors, flash deal banners, image watermark, global SEO, cookies, popup & custom scripts."
        }
        actions={
          <Link
            href="/"
            target="_blank"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 text-xs font-bold text-white hover:bg-[#E31824]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {isArabic ? "فتح المتجر" : "Open Storefront"}
          </Link>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
        {(
          [
            { id: "theme", label: isArabic ? "الهوية والألوان والشعارات" : "Identity, Logos & Theme", icon: Palette },
            { id: "watermark", label: isArabic ? "العلامة المائية" : "Image Watermark", icon: Stamp },
            { id: "seo", label: isArabic ? "السيو العالمي" : "Global SEO", icon: Globe },
            { id: "engagement", label: isArabic ? "الكوكيز والنافذة المنبثقة" : "Cookies & Popup", icon: Cookie },
            { id: "custom_code", label: isArabic ? "CSS والأكواد" : "CSS & Scripts", icon: Code2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                active ? "bg-slate-950 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <AppearanceTabGuide tab={activeTab} isArabic={isArabic} />

      {/* TAB 1: IDENTITY, LOGOS & THEME */}
      {activeTab === "theme" && (
        <div className="space-y-6">
          <div className="grid items-start gap-6 xl:grid-cols-12">
            <AppearanceSectionCard
              className="xl:col-span-7"
              icon={<Palette className="h-4 w-4" />}
              title="Brand identity"
              description="Name, motto, upload format, and the storefront color system."
              bodyClassName="space-y-5"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <AppearanceField label="Website Name">
                  <input
                    type="text"
                    value={form.website_name}
                    onChange={(e) => setForm({ ...form, website_name: e.target.value })}
                    className={APPEARANCE_INPUT_CLASS}
                  />
                </AppearanceField>
                <AppearanceField label="Site Motto">
                  <input
                    type="text"
                    value={form.site_motto}
                    onChange={(e) => setForm({ ...form, site_motto: e.target.value })}
                    className={APPEARANCE_INPUT_CLASS}
                  />
                </AppearanceField>
              </div>

              <AppearanceField
                label="Uploaded Image Format"
                hint="New product images are converted to this format when they are saved."
              >
                <select
                  value={form.uploaded_image_format}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      uploaded_image_format: e.target.value as AppearanceForm["uploaded_image_format"],
                    })
                  }
                  className={APPEARANCE_INPUT_CLASS}
                >
                  <option value="default">Default (Keep Original)</option>
                  <option value="webp">WebP (Recommended for Speed)</option>
                  <option value="png">PNG</option>
                  <option value="jpg">JPEG</option>
                </select>
              </AppearanceField>

              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">Quick Theme Presets</p>
                <p className="mb-2 text-[11px] leading-relaxed text-slate-500">
                  A preset fills Primary, Hover, and Secondary colors and the live preview on this tab. Save stores them as website brand colors.
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {THEME_PRESETS.map((preset) => {
                    const selected =
                      form.base_color.toLowerCase() === preset.base_color.toLowerCase() &&
                      form.secondary_base_color.toLowerCase() === preset.secondary_base_color.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            base_color: preset.base_color,
                            base_hov_color: preset.base_hov_color,
                            secondary_base_color: preset.secondary_base_color,
                            secondary_base_hov_color: preset.secondary_base_hov_color,
                          }))
                        }
                        className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left cursor-pointer ${
                          selected
                            ? "border-slate-950 bg-slate-50"
                            : "border-slate-200 bg-slate-50/60 hover:border-slate-400"
                        }`}
                      >
                        <span className="flex items-center gap-1">
                          <span className="h-5 w-5 rounded-full ring-1 ring-black/10" style={{ backgroundColor: preset.base_color }} />
                          <span className="h-5 w-5 rounded-full ring-1 ring-black/10" style={{ backgroundColor: preset.secondary_base_color }} />
                        </span>
                        <span className="text-xs font-extrabold text-slate-900">{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { key: "base_color" as const, label: "Primary Base Color" },
                  { key: "base_hov_color" as const, label: "Primary Hover Color" },
                  { key: "secondary_base_color" as const, label: "Secondary Base Color" },
                  { key: "secondary_base_hov_color" as const, label: "Secondary Hover Color" },
                ].map((c) => (
                  <AppearanceField key={c.key} label={c.label}>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form[c.key]}
                        onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                        className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                        aria-label={c.label}
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={form[c.key]}
                        onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                        className={`${APPEARANCE_INPUT_CLASS} font-mono text-xs font-bold uppercase`}
                      />
                    </div>
                  </AppearanceField>
                ))}
              </div>
            </AppearanceSectionCard>

            <AppearanceSectionCard
              className="xl:col-span-5"
              icon={<Sparkles className="h-4 w-4" />}
              title="Live storefront preview"
              description="Colors and the add-to-cart button update here before you save."
            >
              <div className="admin-logo-preview-light overflow-hidden rounded-2xl border">
                <div
                  className="px-4 py-3.5"
                  style={{ backgroundColor: form.secondary_base_color, color: previewInk(form.secondary_base_color) }}
                >
                  <p className="text-sm font-black">{form.website_name || "ecomerceNext"}</p>
                  <p className="text-[11px] opacity-75">{form.site_motto || "Genuine Auto Parts"}</p>
                </div>
                <div className="admin-logo-preview-light space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { label: "Primary CTA", color: form.base_color },
                      { label: "Hover", color: form.base_hov_color },
                      { label: "Secondary", color: form.secondary_base_color },
                      { label: "Sec. Hover", color: form.secondary_base_hov_color },
                    ].map((chip) => (
                      <span
                        key={chip.label}
                        style={{ backgroundColor: chip.color, color: previewInk(chip.color) }}
                        className="rounded-lg px-3 py-1.5 text-xs font-extrabold"
                      >
                        {chip.label}
                      </span>
                    ))}
                  </div>
                  <div className="admin-logo-preview-light space-y-2.5 rounded-xl border p-3.5">
                    <div>
                      <span style={{ color: form.base_color }} className="text-[10px] font-extrabold uppercase tracking-wider">
                        MARKETHUB FEATURED
                      </span>
                      <p className="mt-0.5 text-xs font-extrabold text-slate-900">Samsung Galaxy S25 Ultra 512GB 5G</p>
                      <p className="mt-1 text-sm font-black" style={{ color: form.base_color }}>
                        ৳142,000
                      </p>
                    </div>
                    <AddToCartButton
                      quantity={previewCartQty}
                      inStock
                      label="Add to cart"
                      styleOverride={form.add_to_cart_style}
                      colorOverride={form.add_to_cart_color}
                      textColorOverride={form.add_to_cart_text_color}
                      radiusOverride={form.add_to_cart_radius}
                      sizeOverride={form.add_to_cart_size}
                      onAdd={() => setPreviewCartQty(1)}
                      onIncrement={() => setPreviewCartQty((q) => q + 1)}
                      onDecrement={() => setPreviewCartQty((q) => Math.max(0, q - 1))}
                    />
                  </div>
                </div>
              </div>
            </AppearanceSectionCard>
          </div>

          <AppearanceSectionCard
            icon={<ShoppingBag className="h-4 w-4" />}
            title="Add to Cart Button Style"
            description="Preset, colors, radius, and size apply across every product card after Save."
            bodyClassName="space-y-5"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <AppearanceField label="Button Color">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.add_to_cart_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_color: e.target.value })}
                    className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                    aria-label="Button color"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={form.add_to_cart_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_color: e.target.value })}
                    className={`${APPEARANCE_INPUT_CLASS} font-mono text-xs font-bold uppercase`}
                  />
                </div>
              </AppearanceField>
              <AppearanceField label="Text Color">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.add_to_cart_text_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_text_color: e.target.value })}
                    className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                    aria-label="Text color"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={form.add_to_cart_text_color}
                    onChange={(e) => setForm({ ...form, add_to_cart_text_color: e.target.value })}
                    className={`${APPEARANCE_INPUT_CLASS} font-mono text-xs font-bold uppercase`}
                  />
                </div>
              </AppearanceField>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(
                [
                  { id: "3d-raised", label: "3D Tactile Push", desc: "Bevel highlight and a pressed edge" },
                  { id: "glass-pill", label: "Apple Liquid Glass", desc: "Frosted sheen with a light rim" },
                  { id: "neon-gradient", label: "Aurora Gradient", desc: "Dual-tone fill with a soft glow" },
                  { id: "minimal-outline", label: "Editorial Crisp", desc: "Open fill and a clear border" },
                  { id: "dark-luxury", label: "Obsidian Pro", desc: "Dark metal with an accent rim" },
                ] as const
              ).map((preset) => {
                const active = form.add_to_cart_style === preset.id;
                return (
                  <div
                    key={preset.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    onClick={() => setForm({ ...form, add_to_cart_style: preset.id })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setForm({ ...form, add_to_cart_style: preset.id });
                      }
                    }}
                    className={`rounded-2xl border p-4 text-left cursor-pointer ${
                      active ? "border-slate-950 bg-slate-50" : "border-slate-200 bg-white hover:border-slate-400"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900">{preset.label}</span>
                      {active && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="mb-3 text-[11px] leading-relaxed text-slate-500">{preset.desc}</p>
                    <div className="pointer-events-none">
                      <AddToCartButton
                        quantity={0}
                        inStock
                        label="Add to cart"
                        styleOverride={preset.id}
                        colorOverride={form.add_to_cart_color}
                        textColorOverride={form.add_to_cart_text_color}
                        radiusOverride={form.add_to_cart_radius}
                        sizeOverride={form.add_to_cart_size}
                        onAdd={() => {}}
                        onIncrement={() => {}}
                        onDecrement={() => {}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">Corner Radius</p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "rounded", label: "Rounded" },
                      { id: "pill", label: "Full Pill" },
                      { id: "sharp", label: "Sharp" },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setForm({ ...form, add_to_cart_radius: r.id })}
                      className={`admin-choice-btn rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        form.add_to_cart_radius === r.id
                          ? "is-active"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">Button Size</p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "sm", label: "Compact" },
                      { id: "md", label: "Standard" },
                      { id: "lg", label: "Large" },
                    ] as const
                  ).map((szOpt) => (
                    <button
                      key={szOpt.id}
                      type="button"
                      onClick={() => setForm({ ...form, add_to_cart_size: szOpt.id })}
                      className={`admin-choice-btn rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        form.add_to_cart_size === szOpt.id
                          ? "is-active"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                      }`}
                    >
                      {szOpt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </AppearanceSectionCard>

          <AppearanceSectionCard
            icon={<ImageIcon className="h-4 w-4" />}
            title="System logos, favicon, and banners"
            description="Collapsed admin rail shows the site favicon. Expanded rail shows the system logo that matches the sidebar color."
            bodyClassName="space-y-4"
          >
            <div className="grid gap-4 md:grid-cols-3">
              {renderUploadCard("site_icon", "Site Favicon", "32×32 PNG or ICO for the browser tab")}
              {renderUploadCard("system_logo_white", "System Logo (White)", "Dark admin rail, dark footer, and night surfaces", true)}
              {renderUploadCard("system_logo_black", "System Logo (Black)", "Light surfaces, invoices, and light sidebars")}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {renderUploadCard("flash_deal_banner", "Flash Deal Banner (Large)", "Desktop banner for the Flash Deals page")}
              {renderUploadCard("flash_deal_banner_small", "Flash Deal Banner (Small)", "Mobile banner for the Flash Deals page")}
            </div>
          </AppearanceSectionCard>
        </div>
      )}

            {/* TAB 2: IMAGE WATERMARK */}
      {activeTab === "watermark" && (
        <div className="grid items-start gap-6 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-7">
            <AppearanceSectionCard
              icon={<Stamp className="h-4 w-4" />}
              title="Watermark Engine"
              description="Stamp your brand on every new product image upload. GIF and SVG files stay unchanged."
              badge={form.use_image_watermark ? "Active" : "Off"}
              badgeTone={form.use_image_watermark ? "green" : "slate"}
              bodyClassName="space-y-5"
            >
              <AppearanceToggleCard
                icon={<Stamp className="h-4 w-4" />}
                label={isArabic ? "تفعيل العلامة المائية على الصور" : "Enable Product Image Watermark"}
                description="Applied once when an image is uploaded. Existing images are not changed."
                checked={form.use_image_watermark}
                onChange={(v) => setForm({ ...form, use_image_watermark: v })}
              />

              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Watermark Style</p>
                <AppearanceSegmented
                  value={form.image_watermark_type}
                  onChange={(id) => setForm({ ...form, image_watermark_type: id === "image" ? "image" : "text" })}
                  options={[
                    {
                      id: "text",
                      label: "Text Watermark",
                      description: "Brand name with custom font size and color",
                      icon: <Type className="h-4 w-4" />,
                    },
                    {
                      id: "image",
                      label: "Image / Logo",
                      description: "Transparent PNG or logo overlay",
                      icon: <ImageIcon className="h-4 w-4" />,
                    },
                  ]}
                />
              </div>

              <div
                className={`rounded-2xl border p-4 transition ${
                  form.use_image_watermark ? "border-slate-200 bg-slate-50/70" : "border-slate-200/70 bg-slate-50/40 opacity-70"
                }`}
              >
                {form.image_watermark_type === "image" ? (
                  <div className="space-y-4">
                    {renderUploadCard(
                      "watermark_image",
                      "Watermark PNG Image",
                      "Transparent PNG recommended. Must be a local upload.",
                      true
                    )}
                    <AppearanceSlider
                      label="Watermark Image Size"
                      value={form.watermark_image_size}
                      min={5}
                      max={100}
                      unit="%"
                      onChange={(v) => setForm({ ...form, watermark_image_size: v })}
                      hint="Percent of the product image width. The watermark always stays inside the image."
                    />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <AppearanceField label="Watermark Text" hint="Short brand name works best.">
                        <input
                          type="text"
                          value={form.watermark_text}
                          onChange={(e) => setForm({ ...form, watermark_text: e.target.value })}
                          className={APPEARANCE_INPUT_CLASS}
                        />
                      </AppearanceField>
                      <AppearanceField label="Font Size" hint="8 to 72 pixels. Auto shrinks on small images.">
                        <div className="relative">
                          <input
                            type="number"
                            min={8}
                            max={72}
                            value={form.watermark_text_size}
                            onChange={(e) => setForm({ ...form, watermark_text_size: Number(e.target.value) || 20 })}
                            className={`${APPEARANCE_INPUT_CLASS} pe-10`}
                          />
                          <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                            px
                          </span>
                        </div>
                      </AppearanceField>
                    </div>
                    <AppearanceField label="Text Color">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={form.watermark_text_color}
                          onChange={(e) => setForm({ ...form, watermark_text_color: e.target.value })}
                          className="h-11 w-12 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={form.watermark_text_color}
                          onChange={(e) => setForm({ ...form, watermark_text_color: e.target.value })}
                          className={`${APPEARANCE_INPUT_CLASS} font-mono text-xs font-bold uppercase tracking-wider`}
                        />
                      </div>
                    </AppearanceField>
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <AppearanceSlider
                  label="Opacity"
                  value={form.watermark_opacity}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) => setForm({ ...form, watermark_opacity: v })}
                  hint="Lower opacity keeps product details visible."
                />
                <AppearancePositionGrid
                  value={form.watermark_position}
                  onChange={(pos) => setForm({ ...form, watermark_position: pos })}
                />
              </div>
            </AppearanceSectionCard>
          </div>

          <div className="space-y-5 xl:sticky xl:top-6 xl:col-span-5">
            <AppearanceSectionCard
              icon={<Eye className="h-4 w-4" />}
              title="Live Watermark Preview"
              description="This is how the watermark will sit on a product photo."
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/watermark-sample.jpg"
                  alt="Sample product photo for watermark preview"
                  draggable={false}
                  className="absolute inset-0 h-full w-full select-none object-cover"
                />
                <span className="absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-700 shadow-sm backdrop-blur">
                  Sample Product
                </span>
                {form.use_image_watermark && (
                  <div
                    className={`absolute ${WATERMARK_POS_CLASSES[form.watermark_position]} pointer-events-none transition-all duration-300`}
                    style={{ opacity: Math.max(0, Math.min(100, form.watermark_opacity)) / 100 }}
                  >
                    {form.image_watermark_type === "image" && (imagePreviews.watermark_image || form.watermark_image) ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={imagePreviews.watermark_image || form.watermark_image}
                        alt="Watermark"
                        style={{ width: `${Math.max(5, Math.min(100, form.watermark_image_size))}%` }}
                        className="h-auto max-h-28 w-auto object-contain"
                      />
                    ) : (
                      <span
                        style={{
                          color: form.watermark_text_color,
                          fontSize: `${Math.min(34, Math.max(10, form.watermark_text_size))}px`,
                        }}
                        className="font-black tracking-widest drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                      >
                        {form.watermark_text || "ecomerceNext"}
                      </span>
                    )}
                  </div>
                )}
                {!form.use_image_watermark && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-4">
                    <span className="rounded-full bg-slate-950/85 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-lg">
                      Watermark is disabled — photo preview shown
                    </span>
                  </div>
                )}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <PreviewStat label="Type" value={form.image_watermark_type === "image" ? "Image" : "Text"} />
                <PreviewStat label="Position" value={formatWatermarkPosition(form.watermark_position)} />
                <PreviewStat label="Opacity" value={`${form.watermark_opacity}%`} />
                <PreviewStat
                  label={form.image_watermark_type === "image" ? "Size" : "Font"}
                  value={
                    form.image_watermark_type === "image" ? `${form.watermark_image_size}%` : `${form.watermark_text_size}px`
                  }
                />
              </div>
            </AppearanceSectionCard>
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL SEO */}
      {activeTab === "seo" && (
        <div className="grid items-start gap-6 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-7">
            <AppearanceSectionCard
              icon={<Globe className="h-4 w-4" />}
              title="Global SEO Defaults"
              description="Used as fallback for pages that do not have their own SEO title and description."
              badge="Fallback"
              bodyClassName="space-y-5"
            >
              <AppearanceField
                label="Global Meta Title"
                hint="Shown as the browser tab title and search result heading. Keep it under 60 characters."
                counter={<AppearanceCounter value={form.meta_title.length} max={60} />}
              >
                <input
                  type="text"
                  value={form.meta_title}
                  onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
                  placeholder="MarketHub | Multi-Vendor Marketplace"
                  className={`${APPEARANCE_INPUT_CLASS} text-[15px] font-bold`}
                />
              </AppearanceField>

              <AppearanceField
                label="Global Meta Description"
                hint="Shown under the title in search results. Keep it under 160 characters for full display."
                counter={<AppearanceCounter value={form.meta_description.length} max={160} />}
              >
                <textarea
                  rows={4}
                  value={form.meta_description}
                  onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                  placeholder="Shop electronics, fashion and more from verified sellers..."
                  className={APPEARANCE_TEXTAREA_CLASS}
                />
              </AppearanceField>

              <AppearanceField
                label="Meta Keywords"
                hint="Comma separated keywords. Most search engines ignore this field; kept for older systems."
              >
                <input
                  type="text"
                  value={form.meta_keywords}
                  onChange={(e) => setForm({ ...form, meta_keywords: e.target.value })}
                  placeholder="electronics, fashion, marketplace"
                  className={APPEARANCE_INPUT_CLASS}
                />
              </AppearanceField>

              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Social Share Image (Open Graph)
                </p>
                {renderUploadCard(
                  "meta_image",
                  "Meta / OpenGraph Share Image",
                  "1200×630 recommended for WhatsApp, X and LinkedIn"
                )}
              </div>
            </AppearanceSectionCard>
          </div>

          <div className="space-y-5 xl:sticky xl:top-6 xl:col-span-5">
            <AppearanceSectionCard
              icon={<Search className="h-4 w-4" />}
              title="Google Search Preview"
              description="Approximate result on Google."
            >
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.45)]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-black text-slate-600 ring-1 ring-slate-200">
                    {(form.website_name || "M").trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-xs font-bold text-slate-800">{form.website_name || "MarketHub"}</p>
                    <p className="truncate text-[11px] text-slate-500">{sitePreviewHost}</p>
                  </div>
                </div>
                <p className="mt-2.5 line-clamp-2 text-[17px] font-medium leading-snug text-[#1a0dab]">
                  {form.meta_title || "MarketHub | Multi-Vendor Online Marketplace"}
                </p>
                <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-slate-600">
                  {form.meta_description ||
                    "Shop Electronics, Fashion, Home & Living, Beauty, and Sports from verified sellers across Bangladesh and worldwide."}
                </p>
              </div>
            </AppearanceSectionCard>

            <AppearanceSectionCard
              icon={<Share2 className="h-4 w-4" />}
              title="Social Share Card"
              description="How the link preview looks on WhatsApp and Facebook."
            >
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_-18px_rgba(15,23,42,0.45)]">
                <div className="relative aspect-[1.91/1] w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950">
                  {imagePreviews.meta_image || form.meta_image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={imagePreviews.meta_image || form.meta_image}
                      alt="Social share preview"
                      className="h-full w-full object-cover object-center"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-white/40">
                      <ImageIcon className="h-7 w-7" aria-hidden="true" />
                      <span className="text-[11px] font-bold">No share image uploaded</span>
                    </div>
                  )}
                </div>
                <div className="space-y-1 px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{sitePreviewHost}</p>
                  <p className="line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">
                    {form.meta_title || "MarketHub | Multi-Vendor Online Marketplace"}
                  </p>
                  <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                    {form.meta_description || "Shop verified sellers across Bangladesh and worldwide."}
                  </p>
                </div>
              </div>
            </AppearanceSectionCard>
          </div>
        </div>
      )}

      {/* TAB 4: COOKIES & POPUP */}
      {activeTab === "engagement" && (
        <div className="space-y-5">
          <div className="admin-card admin-follow flex items-start gap-3 rounded-3xl border border-amber-200/70 bg-gradient-to-r from-amber-50 via-white to-white p-4 sm:p-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-slate-900">Storefront only</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                The cookie banner and welcome popup appear for shoppers on the storefront. They never appear in this
                admin panel. When the cookie banner is on, custom scripts wait for analytics or marketing consent.
              </p>
            </div>
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-2">
            <AppearanceSectionCard
              icon={<Cookie className="h-4 w-4" />}
              title="Cookies Agreement Banner"
              description="Cookie consent bar with Accept, Reject and Preferences."
              badge={form.show_cookies_agreement ? "Active" : "Off"}
              badgeTone={form.show_cookies_agreement ? "green" : "slate"}
              bodyClassName="space-y-4"
            >
              <AppearanceToggleCard
                icon={<Cookie className="h-4 w-4" />}
                label={isArabic ? "إظهار شريط موافقة الكوكيز" : "Show Cookies Agreement Banner"}
                description="Visitors pick which cookies they allow. Their choice is saved for 180 days."
                checked={form.show_cookies_agreement}
                onChange={(v) => setForm({ ...form, show_cookies_agreement: v })}
              />

              <AppearanceField
                label="Banner Message"
                hint="Keep it short and clear. Tell visitors why you use cookies."
                counter={<AppearanceCounter value={form.cookies_agreement_text.length} max={1000} />}
              >
                <textarea
                  rows={4}
                  value={form.cookies_agreement_text}
                  onChange={(e) => setForm({ ...form, cookies_agreement_text: e.target.value })}
                  className={APPEARANCE_TEXTAREA_CLASS}
                  placeholder="We use cookies to improve your browsing experience..."
                />
              </AppearanceField>

              <div
                className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 p-4 transition ${
                  form.show_cookies_agreement ? "" : "opacity-50 grayscale"
                }`}
              >
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Live preview</span>
                <div className="mt-3 rounded-2xl border border-white/70 bg-white/95 p-3 shadow-[0_14px_34px_-18px_rgba(15,23,42,0.5)]">
                  <div className="flex items-start gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                      style={{ background: `linear-gradient(135deg, ${form.base_color}, ${form.base_hov_color})` }}
                    >
                      <Cookie className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900">We value your privacy</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                        {form.cookies_agreement_text ||
                          "We use cookies to improve your browsing experience and show relevant offers."}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5">
                    <span className="rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                      Preferences
                    </span>
                    <span className="rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                      Reject
                    </span>
                    <span
                      className="rounded-lg px-2.5 py-1 text-[10px] font-extrabold text-white shadow-sm"
                      style={{ background: `linear-gradient(135deg, ${form.base_color}, ${form.base_hov_color})` }}
                    >
                      Accept All
                    </span>
                  </div>
                </div>
              </div>
            </AppearanceSectionCard>

            <AppearanceSectionCard
              icon={<Megaphone className="h-4 w-4" />}
              title="Website Welcome Popup"
              description="A friendly greeting card that opens once for new visitors."
              badge={form.show_website_popup ? "Active" : "Off"}
              badgeTone={form.show_website_popup ? "green" : "slate"}
              bodyClassName="space-y-4"
            >
              <AppearanceToggleCard
                icon={<Megaphone className="h-4 w-4" />}
                label={isArabic ? "إظهار النافذة الترحيبية المنبثقة" : "Show Website Popup"}
                description="Opens 1.8 seconds after load. Hidden for 30 days after a visitor closes it."
                checked={form.show_website_popup}
                onChange={(v) => setForm({ ...form, show_website_popup: v })}
              />

              <AppearanceField
                label="Popup Title"
                counter={<AppearanceCounter value={form.website_popup_title.length} max={120} />}
              >
                <input
                  type="text"
                  value={form.website_popup_title}
                  onChange={(e) => setForm({ ...form, website_popup_title: e.target.value })}
                  placeholder="Welcome to MarketHub"
                  className={`${APPEARANCE_INPUT_CLASS} font-bold`}
                />
              </AppearanceField>

              <AppearanceField
                label="Popup Content"
                hint="Plain text. Line breaks are kept."
                counter={<AppearanceCounter value={form.website_popup_content.length} max={1500} />}
              >
                <textarea
                  rows={4}
                  value={form.website_popup_content}
                  onChange={(e) => setForm({ ...form, website_popup_content: e.target.value })}
                  className={APPEARANCE_TEXTAREA_CLASS}
                  placeholder="Tell visitors about your best offers or new arrivals..."
                />
              </AppearanceField>

              <div
                className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 p-4 transition ${
                  form.show_website_popup ? "" : "opacity-50 grayscale"
                }`}
              >
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Live preview</span>
                <div className="mt-3 overflow-hidden rounded-2xl border border-white/70 bg-white shadow-[0_14px_34px_-18px_rgba(15,23,42,0.5)]">
                  <div
                    className="flex h-14 items-center justify-center text-white"
                    style={{ background: `linear-gradient(135deg, #111827 0%, ${form.base_color} 100%)` }}
                  >
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-black text-slate-900">
                      {form.website_popup_title || "Welcome to MarketHub"}
                    </p>
                    <p className="mt-1 line-clamp-2 whitespace-pre-line text-[11px] leading-relaxed text-slate-600">
                      {form.website_popup_content || "Discover the best offers from verified sellers."}
                    </p>
                    <div className="mt-3 flex justify-end">
                      <span
                        className="rounded-lg px-3 py-1 text-[10px] font-extrabold text-white shadow-sm"
                        style={{ background: `linear-gradient(135deg, ${form.base_color}, ${form.base_hov_color})` }}
                      >
                        Got it
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </AppearanceSectionCard>
          </div>
        </div>
      )}

      {/* TAB 5: CUSTOM CSS & HEADER/FOOTER SCRIPTS */}
      {activeTab === "custom_code" && (
        <div className="space-y-5">
          <div className="admin-card admin-code-notice admin-follow flex items-start gap-3 rounded-3xl border border-slate-200 bg-gradient-to-r from-slate-900 via-slate-900 to-[#3a0a0e] p-4 text-white sm:p-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amber-300">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-extrabold">Storefront only, trusted code</p>
              <p className="mt-0.5 text-xs leading-relaxed text-white/65">
                CSS and scripts load on the storefront only, never in the admin panel. Custom JavaScript runs as trusted
                code, so paste only scripts you trust. When the cookie banner is enabled, scripts wait for analytics or
                marketing consent.
              </p>
            </div>
          </div>

          <AppearanceCodePanel
            title="Custom Storefront CSS"
            description="Added as one style tag on every storefront page. Use it for small visual tweaks."
            badge="Storefront only"
            tone="emerald"
            value={form.custom_css}
            onChange={(v) => setForm({ ...form, custom_css: v })}
            rows={7}
            placeholder={"/* Example: .sg-container { max-width: 1440px; } */"}
            hint="Saved with the appearance settings"
          />

          <div className="grid gap-5 lg:grid-cols-2">
            <AppearanceCodePanel
              title="Header Script"
              description="Loads inside the document head. Use for Google Tag Manager, Analytics or Meta Pixel."
              badge="<head>"
              tone="sky"
              value={form.header_script}
              onChange={(v) => setForm({ ...form, header_script: v })}
              rows={8}
              placeholder={"<script>...</script>"}
              hint="Runs in the order written"
            />
            <AppearanceCodePanel
              title="Footer Script"
              description="Loads at the end of the body. Use for chat widgets or deferred third-party scripts."
              badge="Before </body>"
              tone="amber"
              value={form.footer_script}
              onChange={(v) => setForm({ ...form, footer_script: v })}
              rows={8}
              placeholder={"<script>...</script>"}
              hint="Runs in the order written"
            />
          </div>
        </div>
      )}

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
                ? "لديك تغييرات غير محفوظة في المظهر"
                : "You have unsaved appearance changes"
              : isArabic
                ? "جميع إعدادات المظهر محفوظة"
                : "Appearance settings are up to date"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={() => void handleReset()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#E31824] px-5 text-xs font-extrabold text-white shadow-sm hover:bg-[#B9121C] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : isArabic ? "حفظ إعدادات المظهر" : "Save Appearance Settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
