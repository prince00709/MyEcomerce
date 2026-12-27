import type { CategoryItem, ProductCardItem } from "@/types";
import { baseCurrencySymbol } from "@/lib/currency";
import { localizePair, tr } from "@/lib/i18n";

function makeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const DEMO_IMAGES = {
  heroShowcase: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0B1120"/>
          <stop offset="55%" stop-color="#1E293B"/>
          <stop offset="100%" stop-color="#0B1B7A"/>
        </linearGradient>
      </defs>
      <rect width="640" height="360" fill="url(#bg)"/>
      <circle cx="480" cy="180" r="140" fill="#F6BE13" fill-opacity="0.16"/>
      <rect x="405" y="102" width="150" height="156" rx="28" fill="#0F172A" stroke="#F6BE13" stroke-width="4"/>
      <circle cx="480" cy="175" r="46" fill="#1E293B" stroke="#FFFFFF" stroke-opacity="0.3" stroke-width="3"/>
      <rect x="44" y="270" width="190" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.22"/>
      <rect x="44" y="290" width="128" height="8" rx="4" fill="#F6BE13" fill-opacity="0.7"/>
    </svg>
  `),
  headphones: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <path d="M92 132 A68 68 0 0 1 228 132" fill="none" stroke="#0F172A" stroke-width="12" stroke-linecap="round"/>
      <rect x="76" y="122" width="28" height="58" rx="14" fill="#1E293B"/>
      <rect x="216" y="122" width="28" height="58" rx="14" fill="#1E293B"/>
      <rect x="82" y="130" width="10" height="42" rx="5" fill="#0B1B7A"/>
      <rect x="228" y="130" width="10" height="42" rx="5" fill="#0B1B7A"/>
      <text x="160" y="218" text-anchor="middle" font-family="system-ui" font-size="11" font-weight="700" fill="#475569">WIRELESS ANC HEADPHONES</text>
    </svg>
  `),
  smartwatch: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="136" y="28" width="48" height="40" rx="8" fill="#334155"/>
      <rect x="136" y="168" width="48" height="40" rx="8" fill="#334155"/>
      <rect x="116" y="64" width="88" height="108" rx="22" fill="#0F172A" stroke="#CBD5E1" stroke-width="4"/>
      <circle cx="160" cy="118" r="28" fill="none" stroke="#F6BE13" stroke-width="6"/>
      <circle cx="160" cy="118" r="18" fill="none" stroke="#38BDF8" stroke-width="5"/>
      <text x="160" y="226" text-anchor="middle" font-family="system-ui" font-size="11" font-weight="700" fill="#475569">SMART FITNESS WATCH</text>
    </svg>
  `),
  sneakers: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <path d="M68 154 C96 154 126 112 152 104 L182 128 C210 132 238 140 250 156 L246 172 H68 Z" fill="#0F172A"/>
      <rect x="64" y="168" width="188" height="16" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
      <path d="M132 136 L176 146" stroke="#F6BE13" stroke-width="6" stroke-linecap="round"/>
      <text x="160" y="218" text-anchor="middle" font-family="system-ui" font-size="11" font-weight="700" fill="#475569">PERFORMANCE RUNNER</text>
    </svg>
  `),
  espresso: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="102" y="42" width="116" height="148" rx="14" fill="#1E293B"/>
      <rect x="116" y="56" width="88" height="32" rx="6" fill="#0F172A"/>
      <circle cx="140" cy="72" r="6" fill="#F6BE13"/>
      <circle cx="160" cy="72" r="6" fill="#94A3B8"/>
      <rect x="136" y="128" width="48" height="44" rx="8" fill="#FFFFFF"/>
      <rect x="102" y="176" width="116" height="14" rx="4" fill="#334155"/>
      <text x="160" y="220" text-anchor="middle" font-family="system-ui" font-size="11" font-weight="700" fill="#475569">BARISTA ESPRESSO MAKER</text>
    </svg>
  `),
  laptopStand: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="86" y="64" width="148" height="92" rx="10" fill="#0F172A" stroke="#94A3B8" stroke-width="4"/>
      <rect x="98" y="76" width="124" height="68" rx="4" fill="#1E293B"/>
      <path d="M120 156 L104 186 H216 L200 156 Z" fill="#CBD5E1"/>
      <text x="160" y="220" text-anchor="middle" font-family="system-ui" font-size="11" font-weight="700" fill="#475569">ULTRABOOK WORKSTATION</text>
    </svg>
  `),
  skincare: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="128" y="52" width="64" height="132" rx="18" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <rect x="142" y="34" width="36" height="20" rx="5" fill="#0B1B7A"/>
      <rect x="140" y="96" width="40" height="48" rx="6" fill="#FEF3C7"/>
      <text x="160" y="220" text-anchor="middle" font-family="system-ui" font-size="11" font-weight="700" fill="#475569">DAILY HYDRATION SERUM</text>
    </svg>
  `),
};

export interface DemoProductItem {
  id: number;
  name: string;
  name_ar: string;
  slug: string;
  brand: string;
  sku: string;
  price: number;
  old_price?: number;
  discount_badge?: string;
  rating: number;
  image: string;
}

export const DEMO_CATEGORIES: Array<{ id: number; name: string; name_ar: string; slug: string; count: number }> = [
  { id: 901, get name() { return tr("Electronics & Audio"); }, name_ar: "الإلكترونيات والصوتيات", slug: "electronics", count: 420 },
  { id: 902, get name() { return tr("Fashion & Apparel"); }, name_ar: "الأزياء والملابس", slug: "fashion", count: 685 },
  { id: 903, get name() { return tr("Home & Living"); }, name_ar: "المنزل والمعيشة", slug: "home-living", count: 310 },
  { id: 904, get name() { return tr("Smart Wearables"); }, name_ar: "الأجهزة القابلة للارتداء", slug: "wearables", count: 290 },
  { id: 905, get name() { return tr("Beauty & Skincare"); }, name_ar: "الجمال والعناية", slug: "beauty", count: 195 },
  { id: 906, get name() { return tr("Kitchen & Appliances"); }, name_ar: "المطبخ والأجهزة", slug: "appliances", count: 240 },
  { id: 907, get name() { return tr("Sports & Fitness"); }, name_ar: "الرياضة واللياقة", slug: "sports", count: 160 },
  { id: 908, get name() { return tr("Bags & Accessories"); }, name_ar: "الحقائب والإكسسوارات", slug: "accessories", count: 380 },
];

export const DEMO_PRODUCTS: DemoProductItem[] = [
  {
    id: 9001,
    get name() { return tr("Studio Wireless Noise-Canceling Headphones"); },
    name_ar: "سماعات لاسلكية عازلة للضوضاء",
    slug: "studio-wireless-anc-headphones",
    brand: "Sony",
    sku: "SNY-ANC-500",
    price: 249,
    old_price: 299,
    discount_badge: "-17%",
    rating: 4.9,
    image: DEMO_IMAGES.headphones,
  },
  {
    id: 9002,
    get name() { return tr("AMOLED Titanium Smart Fitness Watch"); },
    name_ar: "ساعة ذكية رياضية بشاشة AMOLED",
    slug: "amoled-titanium-smartwatch",
    brand: "Apple",
    sku: "SMW-PRO-44",
    price: 189,
    old_price: 220,
    discount_badge: "-14%",
    rating: 4.8,
    image: DEMO_IMAGES.smartwatch,
  },
  {
    id: 9003,
    get name() { return tr("Ultralight Knit Everyday Running Sneakers"); },
    name_ar: "حذاء رياضي خفيف الوزن للجري",
    slug: "ultralight-knit-running-sneakers",
    brand: "Nike",
    sku: "NKE-RUN-42",
    price: 125,
    rating: 4.9,
    image: DEMO_IMAGES.sneakers,
  },
  {
    id: 9004,
    get name() { return tr("Compact Barista 15-Bar Espresso Coffee Maker"); },
    name_ar: "ماكينة قهوة إسبريسو احترافية للمنزل",
    slug: "compact-barista-espresso-maker",
    brand: "Philips",
    sku: "PHL-ESP-15",
    price: 340,
    old_price: 390,
    discount_badge: "-13%",
    rating: 4.7,
    image: DEMO_IMAGES.espresso,
  },
  {
    id: 9005,
    get name() { return tr("Ergonomic Aluminum Laptop & Desk Workstation"); },
    name_ar: "حامل لابتوب ألمنيوم مريح للمكتب",
    slug: "ergonomic-aluminum-workstation",
    brand: "Samsung",
    sku: "WRK-ALU-16",
    price: 92,
    rating: 4.8,
    image: DEMO_IMAGES.laptopStand,
  },
  {
    id: 9006,
    get name() { return tr("Botanical Daily Hydration & Barrier Serum (50ml)"); },
    name_ar: "سيروم ترطيب يومي للبشرة (50 مل)",
    slug: "botanical-daily-hydration-serum",
    brand: "Lumina",
    sku: "LUM-SER-50",
    price: 68,
    old_price: 78,
    discount_badge: "-12%",
    rating: 4.9,
    image: DEMO_IMAGES.skincare,
  },
];

export const DEMO_BRANDS = [
  { id: 801, name: "Apple", slug: "apple" },
  { id: 802, name: "Samsung", slug: "samsung" },
  { id: 803, name: "Sony", slug: "sony" },
  { id: 804, name: "Nike", slug: "nike" },
  { id: 805, name: "Dyson", slug: "dyson" },
  { id: 806, name: "Philips", slug: "philips" },
  { id: 807, name: "Bose", slug: "bose" },
  { id: 808, name: "Adidas", slug: "adidas" },
];

/** Preserved export name as empty array to keep imports compiling without invented content. */
export const DEMO_GARAGES: Array<{
  id: number;
  name: string;
  name_ar: string;
  city: string;
  city_ar: string;
  rating: number;
  specialty: string;
  specialty_ar: string;
}> = [];

/** Preserved export name as empty array (no fabricated customer testimonials). */
export const DEMO_TESTIMONIALS: Array<{
  id: number;
  author: string;
  author_ar: string;
  role: string;
  role_ar: string;
  quote: string;
  quote_ar: string;
  rating: number;
}> = [];

export function toDemoCategories(isArabic: boolean): CategoryItem[] {
  return DEMO_CATEGORIES.map((c, idx) => ({
    id: c.id,
    parent_id: 0,
    level: 0,
    name: localizePair(c.name, isArabic ? c.name_ar : undefined),
    slug: c.slug,
    order_level: 100 - idx,
    featured: true,
    banner: null,
    icon: null,
    cover_image: null,
    products_count: c.count,
  }));
}

export function toDemoProductCards(isArabic: boolean): ProductCardItem[] {
  const sym = baseCurrencySymbol();
  return DEMO_PRODUCTS.map((p) => {
    const oldPrice = p.old_price ?? p.price;
    const hasDiscount = Boolean(p.old_price && p.old_price > p.price);
    const discountPct = hasDiscount ? Math.round(((oldPrice - p.price) / oldPrice) * 100) : 0;
    return {
      id: p.id,
      name: localizePair(p.name, isArabic ? p.name_ar : undefined),
      slug: p.slug,
      thumbnail: p.image,
      sku: p.sku,
      oem_number: p.sku,
      part_number: p.sku,
      part_type: "standard",
      brand: {
        id: p.id,
        name: p.brand,
        slug: p.brand.toLowerCase().replace(/\s+/g, "-"),
        logo: null,
      },
      variant_product: false,
      wholesale_product: false,
      digital: false,
      in_stock: true,
      total_qty: 24,
      min_qty: 1,
      rating: p.rating,
      num_of_sale: 0,
      discount_pct: discountPct,
      price: p.price,
      price_formatted: `${sym} ${p.price.toFixed(2)}`,
      old_price: oldPrice,
      old_price_formatted: `${sym} ${oldPrice.toFixed(2)}`,
      has_discount: hasDiscount,
      lowest_wholesale_tier: null,
      featured: true,
      todays_deal: hasDiscount,
    };
  });
}
