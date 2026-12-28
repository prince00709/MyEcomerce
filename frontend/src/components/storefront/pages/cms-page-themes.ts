import {
  FileText,
  Headphones,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Store,
  type LucideIcon,
} from "lucide-react";

export interface CmsPageTheme {
  accent: string;
  accentDeep: string;
  accentSoft: string;
  accentBorder: string;
  headerGradient: string;
  scallopColor: string;
  badgeLabel: string;
  icon: LucideIcon;
}

const KNOWN_PAGE_THEMES: Record<string, CmsPageTheme> = {
  terms: {
    accent: "#4F46E5",
    accentDeep: "#3730A3",
    accentSoft: "#EEF2FF",
    accentBorder: "#C7D2FE",
    headerGradient: "linear-gradient(135deg, #312E81 0%, #4F46E5 55%, #6366F1 100%)",
    scallopColor: "#4F46E5",
    badgeLabel: "Terms & Governance",
    icon: Scale,
  },
  "privacy-policy": {
    accent: "#059669",
    accentDeep: "#047857",
    accentSoft: "#ECFDF5",
    accentBorder: "#A7F3D0",
    headerGradient: "linear-gradient(135deg, #064E3B 0%, #047857 55%, #10B981 100%)",
    scallopColor: "#047857",
    badgeLabel: "Data & Privacy",
    icon: ShieldCheck,
  },
  "return-policy": {
    accent: "#EA580C",
    accentDeep: "#C2410C",
    accentSoft: "#FFF7ED",
    accentBorder: "#FED7AA",
    headerGradient: "linear-gradient(135deg, #9A3412 0%, #EA580C 55%, #F97316 100%)",
    scallopColor: "#EA580C",
    badgeLabel: "Returns & Refunds",
    icon: RotateCcw,
  },
  "support-policy": {
    accent: "#0284C7",
    accentDeep: "#0369A1",
    accentSoft: "#F0F9FF",
    accentBorder: "#BAE6FD",
    headerGradient: "linear-gradient(135deg, #0C4A6E 0%, #0284C7 55%, #0EA5E9 100%)",
    scallopColor: "#0284C7",
    badgeLabel: "Customer Care",
    icon: Headphones,
  },
  "contact-us": {
    accent: "#7C3AED",
    accentDeep: "#6D28D9",
    accentSoft: "#F5F3FF",
    accentBorder: "#DDD6FE",
    headerGradient: "linear-gradient(135deg, #4C1D95 0%, #7C3AED 55%, #8B5CF6 100%)",
    scallopColor: "#7C3AED",
    badgeLabel: "Contact & Support",
    icon: Headphones,
  },
  "seller-policy": {
    accent: "#D97706",
    accentDeep: "#B45309",
    accentSoft: "#FFFBEB",
    accentBorder: "#FDE68A",
    headerGradient: "linear-gradient(135deg, #78350F 0%, #D97706 55%, #F59E0B 100%)",
    scallopColor: "#D97706",
    badgeLabel: "Seller Marketplace Policy",
    icon: Store,
  },
  "seller-legal-notice": {
    accent: "#2563EB",
    accentDeep: "#1E40AF",
    accentSoft: "#EFF6FF",
    accentBorder: "#BFDBFE",
    headerGradient: "linear-gradient(135deg, #1E3A8A 0%, #2563EB 55%, #3B82F6 100%)",
    scallopColor: "#2563EB",
    badgeLabel: "Seller Legal Notice",
    icon: Scale,
  },
  "seller-withdrawal-policy": {
    accent: "#E11D48",
    accentDeep: "#BE123C",
    accentSoft: "#FFF1F2",
    accentBorder: "#FECDD3",
    headerGradient: "linear-gradient(135deg, #881337 0%, #E11D48 55%, #F43F5E 100%)",
    scallopColor: "#E11D48",
    badgeLabel: "Right of Withdrawal",
    icon: FileText,
  },
  "seller-terms-and-conditions": {
    accent: "#0891B2",
    accentDeep: "#0E7490",
    accentSoft: "#ECFEFF",
    accentBorder: "#A5F3FC",
    headerGradient: "linear-gradient(135deg, #164E63 0%, #0891B2 55%, #06B6D4 100%)",
    scallopColor: "#0891B2",
    badgeLabel: "Seller Agreement",
    icon: Store,
  },
};

const CUSTOM_FALLBACK_THEMES: CmsPageTheme[] = [
  {
    accent: "#0D9488",
    accentDeep: "#0F766E",
    accentSoft: "#F0FDFA",
    accentBorder: "#99F6E4",
    headerGradient: "linear-gradient(135deg, #134E4A 0%, #0D9488 55%, #14B8A6 100%)",
    scallopColor: "#0D9488",
    badgeLabel: "Store Information",
    icon: Sparkles,
  },
  {
    accent: "#9333EA",
    accentDeep: "#7E22CE",
    accentSoft: "#FAF5FF",
    accentBorder: "#E9D5FF",
    headerGradient: "linear-gradient(135deg, #581C87 0%, #9333EA 55%, #A855F7 100%)",
    scallopColor: "#9333EA",
    badgeLabel: "Store Information",
    icon: Sparkles,
  },
  {
    accent: "#DB2777",
    accentDeep: "#BE185D",
    accentSoft: "#FDF2F8",
    accentBorder: "#FBCFE8",
    headerGradient: "linear-gradient(135deg, #831843 0%, #DB2777 55%, #EC4899 100%)",
    scallopColor: "#DB2777",
    badgeLabel: "Store Information",
    icon: Sparkles,
  },
  {
    accent: "#16A34A",
    accentDeep: "#15803D",
    accentSoft: "#F0FDF4",
    accentBorder: "#BBF7D0",
    headerGradient: "linear-gradient(135deg, #14532D 0%, #16A34A 55%, #22C55E 100%)",
    scallopColor: "#16A34A",
    badgeLabel: "Store Information",
    icon: Sparkles,
  },
];

function hashSlug(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function resolveCmsPageTheme(slug: string, customHex?: string | null): CmsPageTheme {
  const normalized = (slug || "").toLowerCase().trim();
  const base =
    KNOWN_PAGE_THEMES[normalized] ||
    CUSTOM_FALLBACK_THEMES[hashSlug(normalized || "page") % CUSTOM_FALLBACK_THEMES.length];

  if (customHex && /^#[0-9a-f]{6}$/i.test(customHex.trim())) {
    const hex = customHex.trim();
    return {
      ...base,
      accent: hex,
      accentDeep: hex,
      accentSoft: `${hex}14`,
      accentBorder: `${hex}44`,
      headerGradient: `linear-gradient(135deg, color-mix(in srgb, ${hex} 72%, #0f172a) 0%, ${hex} 62%, color-mix(in srgb, ${hex} 80%, #ffffff) 100%)`,
      scallopColor: hex,
    };
  }
  return base;
}

export const RELATED_CMS_POLICIES = [
  { slug: "return-policy", label: "Return Policy", group: "Customer" },
  { slug: "support-policy", label: "Support Policy", group: "Customer" },
  { slug: "privacy-policy", label: "Privacy Policy", group: "Legal" },
  { slug: "terms", label: "Terms & Conditions", group: "Legal" },
  { slug: "seller-policy", label: "Seller Policy", group: "Seller" },
  { slug: "seller-legal-notice", label: "Seller Legal Notice", group: "Seller" },
  { slug: "seller-withdrawal-policy", label: "Seller Right of Withdrawal", group: "Seller" },
  { slug: "seller-terms-and-conditions", label: "Seller Terms & Conditions", group: "Seller" },
  { slug: "contact-us", label: "Contact Us", group: "Support" },
];
