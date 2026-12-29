export type HomepageTemplateId =
  | "metro"
  | "ecomercenext_default"
  | "ecomercenext_motion"
  | "napa_pro"
  | "classic"
  | "minima"
  | "megamart"
  | "reclassic";

export type HomepageSettingsPanelId =
  | "modules"
  | "hero_slides"
  | "motion_hero"
  | "banners_deals"
  | "display_motion"
  | "seo";

export interface HomepageLayoutSpec {
  id: HomepageTemplateId;
  name: string;
  tagline: string;
  badge: string;
  preserved?: boolean;
  /** Keys from `homepage_sections` table actively consumed by this template */
  supportedSections: string[];
  /** Primary customizable panels highlighted in Homepage Settings when this template is active */
  primaryPanels: HomepageSettingsPanelId[];
  /** Highlights shown in Select Homepage & Connected Layout banner */
  highlights: string[];
  accentHex: string;
}

export const HOMEPAGE_LAYOUT_REGISTRY: Record<HomepageTemplateId, HomepageLayoutSpec> = {
  metro: {
    id: "metro",
    name: "Metro — Bento & 3D Showcase",
    tagline: "Bento video/image hero, interactive category showcase, 3D product stage, and dynamic grids.",
    badge: "Bento & 3D",
    preserved: true,
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "best_selling",
      "new_arrivals",
      "wholesale_deals",
      "testimonials",
      "newsletter",
    ],
    primaryPanels: ["modules", "banners_deals", "display_motion", "seo"],
    highlights: ["Bento Video & Image Hero", "Interactive Category Switcher", "3D Product Showcase", "Scroll Choreography"],
    accentHex: "#F59E0B",
  },
  ecomercenext_default: {
    id: "ecomercenext_default",
    name: "Commerce Flagship (Default)",
    tagline: "Complete multi-vendor storefront with split editorial hero, instant search, flash deals, and brand strip.",
    badge: "Full Marketplace",
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "wholesale_deals",
      "best_selling",
      "new_arrivals",
      "parts_manufacturers",
      "why_ecomercenext",
      "b2b_cta",
      "testimonials",
      "partners",
      "newsletter",
    ],
    primaryPanels: ["modules", "hero_slides", "banners_deals", "display_motion", "seo"],
    highlights: ["All DB Sections Supported", "Instant Hero Search", "Flash Deals & Brands", "Wholesale & Partners"],
    accentHex: "#0F172A",
  },
  ecomercenext_motion: {
    id: "ecomercenext_motion",
    name: "Kinetic Studio — Motion Pro",
    tagline: "Cinematic video/image hero with Framer Motion tabbed product collections and smooth marquee.",
    badge: "Motion Pro",
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "wholesale_deals",
      "best_selling",
      "new_arrivals",
      "parts_manufacturers",
      "why_ecomercenext",
      "b2b_cta",
      "testimonials",
      "partners",
      "newsletter",
    ],
    primaryPanels: ["motion_hero", "modules", "banners_deals", "display_motion", "seo"],
    highlights: ["Custom Video / Image Hero", "Tabbed Product Collections", "Brand Marquee", "Scroll Progress Hairline"],
    accentHex: "#4F46E5",
  },
  napa_pro: {
    id: "napa_pro",
    name: "Royal Commerce Pro — Navy & Gold",
    tagline: "High-contrast Royal Navy & Gold department store with 5-column department directory and quick finder.",
    badge: "Department Pro",
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "best_selling",
      "new_arrivals",
      "parts_manufacturers",
      "newsletter",
    ],
    primaryPanels: ["modules", "hero_slides", "banners_deals", "display_motion", "seo"],
    highlights: ["Royal Navy & Gold Palette", "5-Column Department Directory", "Quick Category & Budget Finder", "Gold Newsletter Band"],
    accentHex: "#0B1B7A",
  },
  classic: {
    id: "classic",
    name: "Classic Retail",
    tagline: "Balanced everyday e-commerce storefront with hero slider, buyer trust bar, and structured grids.",
    badge: "Balanced",
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "best_selling",
      "new_arrivals",
      "wholesale_deals",
      "newsletter",
    ],
    primaryPanels: ["hero_slides", "modules", "banners_deals", "display_motion", "seo"],
    highlights: ["Multi-Slide Hero Carousel", "4-Pillar Trust Bar", "Category & Deal Strips", "Coupon Banner"],
    accentHex: "#2563EB",
  },
  minima: {
    id: "minima",
    name: "Minima Editorial",
    tagline: "Calm luxury editorial storefront with generous whitespace, crisp typography, and 3-column curation.",
    badge: "Minimalist",
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "parts_manufacturers",
      "newsletter",
    ],
    primaryPanels: ["modules", "hero_slides", "display_motion", "seo"],
    highlights: ["Asymmetric Editorial Hero", "Airy 3-Column Curation", "Clean Brand Strip", "Calm Reading Rhythm"],
    accentHex: "#18181B",
  },
  megamart: {
    id: "megamart",
    name: "Megamart Superstore",
    tagline: "High-volume multi-vendor superstore with left department sidebar, center campaign hero, and Deal-of-the-Day.",
    badge: "High Volume",
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "best_selling",
      "wholesale_deals",
      "new_arrivals",
      "newsletter",
    ],
    primaryPanels: ["banners_deals", "hero_slides", "modules", "display_motion", "seo"],
    highlights: ["Department Sidebar", "Deal-of-the-Day Card", "Multi-Tier Promo Banners", "Dense Deal Grids"],
    accentHex: "#1D4ED8",
  },
  reclassic: {
    id: "reclassic",
    name: "Re-Classic Bold",
    tagline: "High-contrast obsidian hero with live deal discovery widget, vibrant trust strip, and curated drops.",
    badge: "High Contrast",
    supportedSections: [
      "hero",
      "categories",
      "category_product_showcase",
      "wholesale_products",
      "group_products",
      "featured_products",
      "best_selling",
      "new_arrivals",
      "wholesale_deals",
      "newsletter",
    ],
    primaryPanels: ["hero_slides", "modules", "banners_deals", "display_motion", "seo"],
    highlights: ["Obsidian Split Hero", "Quick Deal Explorer", "High-Contrast Trust Bar", "Curated Collections"],
    accentHex: "#059669",
  },
};

export function getHomepageLayoutSpec(id?: string | null): HomepageLayoutSpec {
  if (id && id in HOMEPAGE_LAYOUT_REGISTRY) {
    return HOMEPAGE_LAYOUT_REGISTRY[id as HomepageTemplateId];
  }
  return HOMEPAGE_LAYOUT_REGISTRY.metro;
}

export function sectionUsedByTemplate(sectionKey: string, templateId?: string | null): boolean {
  const spec = getHomepageLayoutSpec(templateId);
  return spec.supportedSections.includes(sectionKey);
}
