import type { CategoryItem, ProductCardItem } from "@/types";
import { baseCurrencySymbol } from "@/lib/currency";
import { localizePair } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

function makeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const DEMO_IMAGES = {
  heroEngine: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0F172A"/>
          <stop offset="60%" stop-color="#1E293B"/>
          <stop offset="100%" stop-color="#7F1D1D"/>
        </linearGradient>
      </defs>
      <rect width="640" height="360" fill="url(#bg)"/>
      <circle cx="480" cy="180" r="145" fill="#E31824" fill-opacity="0.16"/>
      <circle cx="480" cy="180" r="105" fill="#0F172A" stroke="#E31824" stroke-width="6" stroke-dasharray="16 8"/>
      <circle cx="480" cy="180" r="64" fill="#1E293B" stroke="#94A3B8" stroke-width="4"/>
      <circle cx="480" cy="180" r="24" fill="#E31824"/>
      <rect x="44" y="275" width="180" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.2"/>
      <rect x="44" y="295" width="120" height="8" rx="4" fill="#E31824" fill-opacity="0.6"/>
    </svg>
  `),
  brakePads: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <circle cx="160" cy="120" r="76" fill="#E2E8F0" stroke="#64748B" stroke-width="6"/>
      <circle cx="160" cy="120" r="54" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="8 6"/>
      <circle cx="160" cy="120" r="26" fill="#334155"/>
      <path d="M206 66 C236 92 238 144 210 174 L188 156 C206 136 206 104 186 84 Z" fill="#E31824"/>
      <text x="160" y="222" text-anchor="middle" font-family="system-ui" font-size="12" font-weight="700" fill="#475569">OEM CERAMIC BRAKE KIT</text>
    </svg>
  `),
  oilBottle: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="138" y="34" width="44" height="18" rx="4" fill="#E31824"/>
      <path d="M126 52 H194 L214 82 V186 C214 194 208 200 200 200 H120 C112 200 106 194 106 186 V82 Z" fill="#1E293B"/>
      <rect x="122" y="96" width="76" height="72" rx="8" fill="#FFFFFF"/>
      <rect x="132" y="108" width="56" height="14" rx="3" fill="#E31824"/>
      <text x="160" y="144" text-anchor="middle" font-family="system-ui" font-size="16" font-weight="900" fill="#0F172A">5W-30</text>
      <text x="160" y="160" text-anchor="middle" font-family="system-ui" font-size="9" font-weight="700" fill="#64748B">FULL SYNTHETIC</text>
      <text x="160" y="224" text-anchor="middle" font-family="system-ui" font-size="12" font-weight="700" fill="#475569">SYNTHETIC MOTOR OIL 4L</text>
    </svg>
  `),
  sparkPlug: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="148" y="32" width="24" height="16" rx="3" fill="#94A3B8"/>
      <rect x="142" y="48" width="36" height="62" rx="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
      <rect x="146" y="64" width="28" height="6" fill="#E31824"/>
      <rect x="146" y="76" width="28" height="6" fill="#E31824"/>
      <rect x="134" y="110" width="52" height="22" rx="4" fill="#334155"/>
      <rect x="144" y="132" width="32" height="44" rx="3" fill="#64748B"/>
      <path d="M156 176 V192 H170" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
      <text x="160" y="224" text-anchor="middle" font-family="system-ui" font-size="12" font-weight="700" fill="#475569">IRIDIUM SPARK PLUG SET</text>
    </svg>
  `),
  shockAbsorber: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="146" y="28" width="28" height="172" rx="8" fill="#1E293B"/>
      <path d="M126 62 L194 78 L126 94 L194 110 L126 126 L194 142 L126 158" fill="none" stroke="#E31824" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="160" cy="34" r="10" fill="#64748B"/>
      <circle cx="160" cy="196" r="10" fill="#64748B"/>
      <text x="160" y="224" text-anchor="middle" font-family="system-ui" font-size="12" font-weight="700" fill="#475569">GAS SHOCK ABSORBER</text>
    </svg>
  `),
  airFilter: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="76" y="56" width="168" height="120" rx="12" fill="#1E293B"/>
      <rect x="90" y="70" width="140" height="92" rx="6" fill="#FEF3C7"/>
      <g stroke="#F59E0B" stroke-width="4">
        <line x1="104" y1="72" x2="104" y2="160"/><line x1="120" y1="72" x2="120" y2="160"/>
        <line x1="136" y1="72" x2="136" y2="160"/><line x1="152" y1="72" x2="152" y2="160"/>
        <line x1="168" y1="72" x2="168" y2="160"/><line x1="184" y1="72" x2="184" y2="160"/>
        <line x1="200" y1="72" x2="200" y2="160"/><line x1="216" y1="72" x2="216" y2="160"/>
      </g>
      <text x="160" y="224" text-anchor="middle" font-family="system-ui" font-size="12" font-weight="700" fill="#475569">HIGH-FLOW ENGINE FILTER</text>
    </svg>
  `),
  alternator: makeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <circle cx="160" cy="116" r="64" fill="#CBD5E1" stroke="#475569" stroke-width="6"/>
      <circle cx="160" cy="116" r="40" fill="#334155"/>
      <circle cx="160" cy="116" r="18" fill="#E31824"/>
      <rect x="84" y="106" width="24" height="20" rx="4" fill="#475569"/>
      <rect x="212" y="106" width="24" height="20" rx="4" fill="#475569"/>
      <text x="160" y="224" text-anchor="middle" font-family="system-ui" font-size="12" font-weight="700" fill="#475569">12V 140A OEM ALTERNATOR</text>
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
  { id: 901, get name() { return tr("Brake System"); }, name_ar: "نظام الفرامل", slug: "brake-system", count: 420 },
  { id: 902, get name() { return tr("Engine & Filters"); }, name_ar: "المحرك والفلاتر", slug: "engine-filters", count: 685 },
  { id: 903, get name() { return tr("Suspension & Steering"); }, name_ar: "التعليق والتوجيه", slug: "suspension", count: 310 },
  { id: 904, get name() { return tr("Electrical & Lighting"); }, name_ar: "الكهرباء والإضاءة", slug: "electrical", count: 290 },
  { id: 905, get name() { return tr("Oils & Fluids"); }, name_ar: "الزيوت والسوائل", slug: "oils-fluids", count: 195 },
  { id: 906, get name() { return tr("Cooling & AC"); }, name_ar: "التبريد والتكييف", slug: "cooling-ac", count: 240 },
  { id: 907, get name() { return tr("Transmission"); }, name_ar: "ناقل الحركة", slug: "transmission", count: 160 },
  { id: 908, get name() { return tr("Body & Mirrors"); }, name_ar: "الهيكل والمرايا", slug: "body-parts", count: 380 },
];

export const DEMO_PRODUCTS: DemoProductItem[] = [
  {
    id: 9001,
    get name() { return tr("Brembo Ceramic Front Brake Pads — Toyota Camry 2018-2024"); },
    name_ar: "فحمات فرامل أمامية بريمبو سيراميك — تويوتا كامري",
    slug: "brembo-ceramic-brake-pads",
    brand: "Brembo",
    sku: "OEM-04465-33480",
    price: 245,
    old_price: 295,
    discount_badge: "-17%",
    rating: 4.9,
    image: DEMO_IMAGES.brakePads,
  },
  {
    id: 9002,
    get name() { return tr("Mobil 1 Advanced Full Synthetic 5W-30 Motor Oil (4L)"); },
    name_ar: "زيت محرك موبيل 1 تخليقي بالكامل 5W-30 (4 لتر)",
    slug: "mobil-1-synthetic-5w30",
    brand: "Mobil 1",
    sku: "MOB-5W30-4L",
    price: 168,
    old_price: 195,
    discount_badge: "-14%",
    rating: 4.8,
    image: DEMO_IMAGES.oilBottle,
  },
  {
    id: 9003,
    get name() { return tr("Denso Iridium TT Spark Plug Set (4 pcs) — Nissan / Hyundai"); },
    name_ar: "طقم بواجي دينسو إيريديوم (4 قطع) — نيسان / هيونداي",
    slug: "denso-iridium-spark-plug-set",
    brand: "Denso",
    sku: "DEN-IK20TT-4",
    price: 185,
    rating: 4.9,
    image: DEMO_IMAGES.sparkPlug,
  },
  {
    id: 9004,
    get name() { return tr("KYB Excel-G Gas Front Shock Absorber — Land Cruiser / Hilux"); },
    name_ar: "مساعد أمامي غاز KYB Excel-G — لاندكروزر / هايلكس",
    slug: "kyb-excel-g-shock-absorber",
    brand: "KYB",
    sku: "KYB-341448",
    price: 340,
    old_price: 390,
    discount_badge: "-13%",
    rating: 4.7,
    image: DEMO_IMAGES.shockAbsorber,
  },
  {
    id: 9005,
    get name() { return tr("Bosch High-Flow Engine Air Filter — Ford Taurus / Explorer"); },
    name_ar: "فلتر هواء محرك بوش عالي التدفق — فورد توروس",
    slug: "bosch-engine-air-filter",
    brand: "Bosch",
    sku: "BSH-S0284",
    price: 92,
    rating: 4.8,
    image: DEMO_IMAGES.airFilter,
  },
  {
    id: 9006,
    get name() { return tr("Valeo 140A Genuine OEM Alternator — Hyundai Sonata / Kia K5"); },
    name_ar: "دينامو أصلي فاليو 140 أمبير — هيونداي سوناتا / كيا K5",
    slug: "valeo-140a-oem-alternator",
    brand: "Valeo",
    sku: "VAL-37300-2G855",
    price: 780,
    old_price: 890,
    discount_badge: "-12%",
    rating: 4.9,
    image: DEMO_IMAGES.alternator,
  },
  {
    id: 9007,
    get name() { return tr("Brembo UV-Coated Ventilated Brake Rotor — Rear Pair"); },
    name_ar: "هوبات فرامل خلفية بريمبو مهواة (طقم)",
    slug: "brembo-brake-rotor-pair",
    brand: "Brembo",
    sku: "BRM-09A42711",
    price: 410,
    old_price: 465,
    discount_badge: "-12%",
    rating: 4.8,
    image: DEMO_IMAGES.brakePads,
  },
  {
    id: 9008,
    get name() { return tr("Denso Heavy-Duty Oil & Cabin Filter Maintenance Bundle"); },
    name_ar: "باقة صيانة فلاتر زيت ومكيف دينسو الأصلية",
    slug: "denso-maintenance-bundle",
    brand: "Denso",
    sku: "DEN-MAINT-KSA",
    price: 135,
    rating: 4.7,
    image: DEMO_IMAGES.airFilter,
  },
];

export const DEMO_BRANDS = [
  { id: 801, name: "Toyota Genuine", slug: "toyota" },
  { id: 802, name: "Bosch", slug: "bosch" },
  { id: 803, name: "Brembo", slug: "brembo" },
  { id: 804, name: "Denso", slug: "denso" },
  { id: 805, name: "KYB", slug: "kyb" },
  { id: 806, name: "Valeo", slug: "valeo" },
  { id: 807, name: "Mobil 1", slug: "mobil-1" },
  { id: 808, name: "ACDelco", slug: "acdelco" },
];

export const DEMO_GARAGES = [
  {
    id: 701,
    get name() { return tr("Al-Riyadh Precision Auto Care"); },
    name_ar: "مركز الرياض الدقيق لصيانة السيارات",
    city: "Riyadh • Al-Sulay",
    city_ar: "الرياض • السلي",
    rating: 4.9,
    get specialty() { return tr("OEM Diagnostics & Brake Service"); },
    specialty_ar: "فحص كمبيوتر وصيانة فرامل أصلية",
  },
  {
    id: 702,
    get name() { return tr("Jeddah Fleet & Workshop Hub"); },
    name_ar: "مركز جدة لخدمات الأساطيل والورش",
    city: "Jeddah • Industrial City",
    city_ar: "جدة • المدينة الصناعية",
    rating: 4.8,
    get specialty() { return tr("Suspension, AC & Fleet Maintenance"); },
    specialty_ar: "التعليق والتكييف وصيانة الأساطيل",
  },
  {
    id: 703,
    get name() { return tr("Eastern Motors Certified Garage"); },
    name_ar: "ورشة الشرقية المعتمدة للسيارات",
    city: "Dammam • Khobar Rd",
    city_ar: "الدمام • طريق الخبر",
    rating: 4.9,
    get specialty() { return tr("Japanese & Korean OEM Specialists"); },
    specialty_ar: "متخصصون بالقطع اليابانية والكورية",
  },
];

export const DEMO_TESTIMONIALS = [
  {
    id: 601,
    author: "Eng. Khalid Al-Otaibi",
    author_ar: "م. خالد العتيبي",
    get role() { return tr("Fleet Operations Manager, Riyadh"); },
    role_ar: "مدير عمليات الأساطيل، الرياض",
    get quote() { return tr("ecomerceNext cut our workshop part sourcing time in half. OEM fitment lookup and tiered wholesale pricing are unmatched."); },
    quote_ar: "اختصرت إيكوميرس نكست وقت توريد القطع لورشتنا إلى النصف مع مطابقة دقيقة برقم الهيكل وأسعار جملة ممتازة.",
    rating: 5,
  },
  {
    id: 602,
    author: "Fahad Al-Harbi",
    author_ar: "فهد الحربي",
    get role() { return tr("Owner, Al-Noor Auto Center (Jeddah)"); },
    role_ar: "مالك مركز النور لصيانة السيارات، جدة",
    get quote() { return tr("Same-day dispatch on genuine Brembo, Denso, and Toyota parts with instant VAT invoices for our accounting team."); },
    quote_ar: "شحن فوري لقطع بريمبو ودينسو وتويوتا الأصلية مع فواتير ضريبية فورية لفريق المحاسبة.",
    rating: 5,
  },
  {
    id: 603,
    author: "Omar Al-Qahtani",
    author_ar: "عمر القحطاني",
    get role() { return tr("Procurement Lead, Gulf Logistics"); },
    role_ar: "رئيس المشتريات، الخليج للوجستيات",
    get quote() { return tr("The B2B RFQ portal lets us compare verified Saudi distributors in minutes and keep our 120-vehicle fleet moving."); },
    quote_ar: "بوابة طلبات التسعير B2B تتيح لنا مقارنة عروض الموردين المعتمدين خلال دقائق لأسطولنا.",
    rating: 5,
  },
];

export function toDemoProductCards(isArabic: boolean): ProductCardItem[] {
  return DEMO_PRODUCTS.map((p) => {
    const oldPrice = p.old_price ?? p.price;
    const hasDiscount = Boolean(p.old_price && p.old_price > p.price);
    const discountPct = hasDiscount ? Math.round(((oldPrice - p.price) / oldPrice) * 100) : 0;
    return {
      id: p.id,
      name: localizePair(p.name, p.name_ar, (p as unknown as Record<string, unknown> | null | undefined)?.["name_bd"]),
      slug: p.slug,
      thumbnail: p.image,
      sku: p.sku,
      oem_number: p.sku,
      part_number: p.sku,
      part_type: "OEM",
      brand: {
        id: p.id,
        name: p.brand,
        slug: p.brand.toLowerCase().replace(/\s+/g, "-"),
        logo: null,
      },
      variant_product: false,
      wholesale_product: true,
      digital: false,
      in_stock: true,
      total_qty: 35,
      min_qty: 1,
      rating: p.rating,
      num_of_sale: 48,
      discount_pct: discountPct,
      price: p.price,
      price_formatted: `${baseCurrencySymbol()} ${p.price}`,
      old_price: oldPrice,
      old_price_formatted: `${baseCurrencySymbol()} ${oldPrice}`,
      has_discount: hasDiscount,
      lowest_wholesale_tier: {
        min_qty: 5,
        max_qty: 20,
        price: Math.round(p.price * 0.9),
        price_formatted: `${baseCurrencySymbol()} ${Math.round(p.price * 0.9)}`,
      },
      featured: true,
      todays_deal: hasDiscount,
    };
  });
}

export function toDemoCategories(isArabic: boolean): CategoryItem[] {
  return DEMO_CATEGORIES.map((c, idx) => ({
    id: c.id,
    parent_id: 0,
    level: 0,
    name: localizePair(c.name, c.name_ar, (c as unknown as Record<string, unknown> | null | undefined)?.["name_bd"]),
    slug: c.slug,
    order_level: 100 - idx,
    featured: true,
    banner: null,
    icon: null,
    cover_image: null,
    products_count: c.count,
  }));
}
