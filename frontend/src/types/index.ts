export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta & Record<string, unknown>;
  errors?: Record<string, string[]>;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
}

export interface LanguageItem {
  id: number;
  code: string;
  name: string;
  rtl: boolean;
}

export interface CurrencyItem {
  id: number;
  name: string;
  code: string;
  symbol: string;
  exchange_rate: number;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  user_type: "customer" | "seller" | "admin" | "staff" | string;
  avatar: string | null;
  address: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  postal_code: string | null;
  balance: number;
  balance_formatted: string;
  email_verified: boolean;
  banned: boolean;
  account_type: "retail" | "business" | string;
  company_name: string | null;
  commercial_registration_no: string | null;
  vat_number: string | null;
  business_type: string | null;
  b2b_status: string | null;
  is_approved_b2b: boolean;
  b2b_discount_percent: number;
  customer_group?: {
    id: number;
    name: string;
    slug: string;
    discount_percent: number;
  } | null;
  shop?: {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
    verification_status: boolean;
    admin_to_pay: number;
    rating: number;
  } | null;
  business?: UserBusinessSummary | null;
  buyer_eligibility?: BuyerEligibilitySummary | null;
  roles: string[];
  permissions: string[];
  is_super_admin: boolean;
  two_factor_enabled?: boolean;
  created_at: string | null;
}

export interface UserBusinessSummary {
  id: number;
  shop_id: number | null;
  name: string;
  slug: string;
  status: "pending" | "approved" | "suspended" | "rejected" | string;
  verification_level: string;
  business_types: Array<{
    id: number;
    slug: string;
    name: string;
    name_en: string;
    name_ar: string;
    status: string;
  }>;
  approved_business_types: string[];
  approved_capabilities: string[];
  pending_capabilities: string[];
  effective_menus: string[];
  storefront_tabs: string[];
}

export interface BusinessTypePublicItem {
  id: number;
  slug: string;
  name: string;
  name_en: string;
  name_ar: string;
  description: string | null;
  registration_allowed: boolean;
  requires_verification: boolean;
  default_capabilities: string[];
  registration_fields: string[];
}

export interface MarketplaceConfigPayload {
  mode: "hybrid" | "b2b_only" | "b2c_only";
  features: Record<string, boolean>;
  unavailable_messages: Record<string, string>;
  business_types: BusinessTypePublicItem[];
  settings: Record<string, unknown>;
}

export interface BuyerEligibilitySummary {
  has_profile: boolean;
  profile_id?: number | null;
  status: string;
  buyer_category: string;
  company_name: string | null;
  customer_group_id: number | null;
  wholesale_visibility_mode: string;
  is_wholesale_eligible: boolean;
  is_expired: boolean;
  verification_expires_at: string | null;
  admin_notes?: string | null;
  permissions: {
    can_view_wholesale_prices: boolean;
    can_view_moq: boolean;
    can_bulk_order: boolean;
    can_submit_rfq: boolean;
    can_negotiate: boolean;
    can_use_credit: boolean;
    can_create_po: boolean;
  };
}

export interface CategoryItem {
  id: number;
  parent_id: number;
  level: number;
  name: string;
  slug: string;
  order_level: number;
  featured: boolean;
  banner: string | null;
  icon: string | null;
  cover_image: string | null;
  products_count?: number;
  children?: CategoryItem[];
}

export interface BrandItem {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  top: boolean;
  products_count?: number;
}

export interface WholesaleTier {
  min_qty: number;
  max_qty: number;
  price: number;
  price_formatted: string;
}

export interface FallbackContactInfo {
  phone: string;
  email: string;
  whatsapp: string | null;
  message: string;
}

export interface ProductCardItem {
  id: number;
  name: string;
  slug: string;
  thumbnail: string;
  sku: string | null;
  oem_number: string | null;
  part_number: string | null;
  part_type: string | null;
  brand: {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
  } | null;
  variant_product: boolean;
  wholesale_product: boolean;
  digital: boolean;
  show_price?: boolean;
  show_stock?: boolean;
  ask_for_price?: boolean;
  allow_website_inquiry?: boolean;
  allow_whatsapp_inquiry?: boolean;
  whatsapp_available?: boolean;
  whatsapp_url?: string | null;
  has_any_inquiry_channel?: boolean;
  fallback_contact?: FallbackContactInfo | null;
  seller_name?: string | null;
  seller_user_id?: number | null;
  in_stock: boolean | null;
  stock_status?: "in_stock" | "out_of_stock" | "hidden";
  can_purchase?: boolean;
  total_qty?: number | null;
  min_qty: number;
  rating: number;
  num_of_sale: number;
  discount_pct: number;
  price: number | null;
  price_formatted: string | null;
  old_price: number | null;
  old_price_formatted: string | null;
  has_discount: boolean;
  lowest_wholesale_tier: WholesaleTier | null;
  wholesale_price_restricted?: boolean;
  featured: boolean;
  todays_deal: boolean;
}

export interface SelectedVehicle {
  make_id: number;
  make_name: string;
  model_id?: number | null;
  model_name?: string | null;
  year?: number | null;
  engine_id?: number | null;
  label: string;
}

export interface CartItem {
  id: number;
  product_id: number;
  owner_id: number;
  name: string;
  slug: string;
  thumbnail: string;
  brand: string | null;
  sku: string | null;
  oem_number: string | null;
  variation: string | null;
  quantity: number;
  min_qty: number;
  max_qty: number;
  in_stock: boolean;
  unit_price: number;
  unit_price_formatted: string;
  tax: number;
  shipping_cost: number;
  line_total: number;
  line_total_formatted: string;
}

export interface CartPayload {
  items: CartItem[];
  count: number;
  total_quantity: number;
  coupon_code: string | null;
  summary: {
    subtotal: number;
    subtotal_formatted: string;
    tax: number;
    tax_formatted: string;
    shipping: number;
    shipping_formatted: string;
    discount: number;
    discount_formatted: string;
    grand_total: number;
    grand_total_formatted: string;
  };
}

export interface TopBannerItem {
  id: number;
  badge: string;
  content: string;
  link: string | null;
}

export interface WebsiteHeaderMenuItem {
  id: string;
  label_en: string;
  label_ar?: string;
  url: string;
  badge?: string;
  new_tab?: boolean;
  enabled?: boolean;
}

export interface WebsiteConfigPayload {
  homepage_select?: string;
  header_element?: string;
  homepage_settings?: Record<string, unknown>;
  header?: {
    header_logo?: string;
    show_language_switcher?: boolean;
    show_currency_switcher?: boolean;
    header_sticky?: boolean;
    topbar_banner_enabled?: boolean;
    topbar_banner_text_en?: string;
    topbar_banner_text_ar?: string;
    topbar_banner_link?: string;
    helpline_number?: string;
    show_wishlist_icon?: boolean;
    show_compare_icon?: boolean;
    show_vehicle_selector?: boolean;
    search_placeholder?: string;
    popular_searches?: string[];
    header_bg_color?: string;
    header_text_color?: string;
    header_accent_color?: string;
    topbar_bg_color?: string;
    topbar_text_color?: string;
  };
  header_menu?: WebsiteHeaderMenuItem[];
  header_mega_menu_config?: {
    visible_category_ids?: number[];
    mega_menu_disabled_category_ids?: number[];
    hidden_subcategory_ids?: number[];
    subcategory_order?: Record<string, number[]>;
    show_all_categories?: boolean;
    show_shop_by_brand?: boolean;
    show_quick_order?: boolean;
    show_rfq?: boolean;
    show_select_vehicle?: boolean;
    show_custom_links?: boolean;
  };
  footer?: {
    footer_logo?: string;
    about_en?: string;
    about_ar?: string;
    cr_number?: string;
    vat_number?: string;
    widget_one_title_en?: string;
    widget_one_title_ar?: string;
    widget_one_links?: Array<{ label_en: string; label_ar?: string; url: string }>;
    show_social_links?: boolean;
    show_newsletter?: boolean;
    copyright_text?: string;
      footer_template?: "classic_dark" | "modern_newsletter" | "compact_minimal" | "enterprise_b2b" | "napa_pro" | "glass";
    footer_bg_color?: string;
    footer_text_color?: string;
    footer_heading_color?: string;
    footer_accent_color?: string;
  };
  auth_layout?: {
    layout?: "boxed" | "free" | "focused" | "glass_panel";
    images?: Record<string, string>;
  };
  appearance?: {
    show_cookies_agreement?: boolean;
    cookies_agreement_text?: string;
    show_website_popup?: boolean;
    website_popup_title?: string;
    website_popup_content?: string;
    custom_css?: string;
    header_script?: string;
    footer_script?: string;
  };
}

export interface AdminThemeBootstrap {
  accent?: string | null;
  sidebar_color?: string | null;
  style?: string | null;
  glass_alpha?: number | null;
  page_bg_color?: string | null;
}

export interface BootstrapData {
  website?: WebsiteConfigPayload;
  admin_theme?: AdminThemeBootstrap | null;
  site: {
    name: string;
    motto: string;
    logo: string;
    logo_white: string;
    favicon: string;
    contact_phone: string;
    contact_email: string;
    contact_address: string;
    base_currency_code?: string;
    base_currency_symbol?: string;
    base_color: string;
    base_hov_color: string;
    secondary_color: string;
    page_bg_color?: string;
    meta_title: string;
    meta_description: string;
    meta_keywords?: string;
    meta_image?: string | null;
    copyright_text: string | null;
    social_links: Record<string, string | null>;
  };
  locale: LanguageItem;
  languages: LanguageItem[];
  currency: CurrencyItem;
  currencies: CurrencyItem[];
  integrations?: {
    facebook_pixel: string | null;
    facebook_chat: string | null;
    facebook_comment: string | null;
    google_analytics: string | null;
    google_recaptcha: string | null;
    google_map: string | null;
  };
  feature_flags: Record<string, boolean>;
  modules?: Record<string, boolean>;
  marketplace?: MarketplaceConfigPayload;
  buyer_eligibility?: BuyerEligibilitySummary | null;
  top_banners: TopBannerItem[];
  mega_categories: CategoryItem[];
  all_mega_categories?: CategoryItem[];
  brands?: BrandItem[];
  footer_pages: Array<{ id: number; title: string; slug: string; type: string }>;
  selected_vehicle: SelectedVehicle | null;
  counts: {
    cart: number;
    wishlist: number;
    compare: number;
    compare_ids: number[];
  };
  user: UserProfile | null;
  impersonation?: {
    active: boolean;
    admin_id?: number;
    admin_name?: string;
  };
  ai?: {
    enabled: boolean;
    has_active_provider: boolean;
    allow_guest_access: boolean;
    supported_languages: string[];
    features: Record<string, boolean>;
  };
  translations: Record<string, string>;
  localized_site?: Partial<Record<"motto" | "contact_address" | "meta_title" | "meta_description" | "copyright_text" | "cookies_agreement_text" | "website_popup_title" | "website_popup_content", string>>;
  translation_overrides?: Record<string, Record<string, string>>;
  default_language?: string;
}

export interface HomepageSectionEntry {
  id: number;
  key: string;
  sort_order: number;
  title: string;
  subtitle: string;
  badge: string;
  config: Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
}
