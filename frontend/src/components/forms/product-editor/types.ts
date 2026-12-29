export interface CategoryTreeNode {
  id: number;
  name: string;
  parent_id: number;
  refundable?: boolean;
  children?: CategoryTreeNode[];
}

export interface UploadedFileItem {
  id: number;
  url: string;
  file_original_name: string;
  extension?: string;
  type?: string;
}

export interface TaxMeta {
  id: number;
  name: string;
  tax?: number;
  tax_type?: string;
}

export interface FlashDealMeta {
  id: number;
  title: string;
  start_date?: number | null;
  end_date?: number | null;
}

export interface ColorMeta {
  id: number;
  name: string;
  code: string;
}

export interface AttributeMeta {
  id: number;
  name: string;
  values: Array<{ id: number; value: string }>;
}

export interface WarrantyMeta {
  id: number;
  text: string;
}

export interface NoteMeta {
  id: number;
  description: string;
}

export interface VehicleMakeMeta {
  id: number;
  name: string;
}

export interface ProductMetaResponse {
  categories: CategoryTreeNode[];
  brands: Array<{ id: number; name: string }>;
  taxes: TaxMeta[];
  flash_deals: FlashDealMeta[];
  colors: ColorMeta[];
  attributes: AttributeMeta[];
  warranties: WarrantyMeta[];
  notes: {
    refund: NoteMeta[];
    warranty: NoteMeta[];
  };
  vehicle_makes: VehicleMakeMeta[];
  settings: {
    cash_payment: boolean;
    shipping_type: string;
    refund_type: string;
    pos_system_active: boolean;
    club_point_active: boolean;
    refund_request_active: boolean;
  };
}

export interface TaxInputRow {
  tax_id: number;
  tax: string;
  tax_type: "amount" | "percent";
}

export interface WholesaleTierInput {
  min_qty: string;
  max_qty: string;
  price: string;
}

export interface VariantRow {
  id?: number;
  variant: string;
  price: string;
  sku: string;
  qty: string;
  image: string;
  image_url?: string | null;
}

export interface FitmentRow {
  key: string;
  vehicle_make_id: string;
  vehicle_model_id: string;
  vehicle_year_id: string;
  vehicle_engine_id: string;
}

export interface FqBoughtProduct {
  id: number;
  name: string;
  thumbnail?: string | null;
  unit_price: number;
}

export type EditorTabId =
  | "general"
  | "files_and_media"
  | "price_and_stocks"
  | "seo"
  | "shipping"
  | "spare_parts"
  | "warranty"
  | "frequently_bought";

export interface ProductFormState {
  // General
  name: string;
  brand_id: string;
  unit: string;
  weight: string;
  min_qty: string;
  tags: string[];
  barcode: string;
  category_ids: number[];
  category_id: number | null;
  description: string;
  refundable: boolean;
  refund_note_id: number | null;
  refund_note_text: string;
  featured: boolean;
  todays_deal: boolean;
  flash_deal_id: string;
  flash_discount: string;
  flash_discount_type: "" | "amount" | "percent";
  taxes: TaxInputRow[];
  tax_exempt: boolean;

  // Files & Media
  photos_files: UploadedFileItem[];
  thumbnail_files: UploadedFileItem[];
  short_video_files: UploadedFileItem[];
  short_video_thumbnail_files: UploadedFileItem[];
  video_link: string[];
  pdf_files: UploadedFileItem[];

  // Price & Stock
  colors_active: boolean;
  colors: string[];
  choice_attributes: number[];
  choice_options: Record<number, string[]>;
  unit_price: string;
  purchase_price: string;
  discount_start_date: string;
  discount_end_date: string;
  discount: string;
  discount_type: "amount" | "percent";
  earn_point: string;
  current_stock: string;
  stock_tracking: boolean;
  sku: string;
  wholesale_product: boolean;
  wholesale_prices: WholesaleTierInput[];
  external_link: string;
  external_link_btn: string;
  variants: VariantRow[];
  low_stock_quantity: string;
  stock_visibility_state: "quantity" | "text" | "hide";

  // SEO
  meta_title: string;
  meta_description: string;
  meta_img_files: UploadedFileItem[];

  // Shipping
  cash_on_delivery: boolean;
  shipping_type: "free" | "flat_rate";
  shipping_cost: string;
  is_quantity_multiplied: boolean;
  est_shipping_days: string;

  // Spare Parts
  oem_number: string;
  part_number: string;
  part_condition: "new" | "used" | "refurbished";
  part_type: string;
  warranty_text: string;
  fitments: FitmentRow[];

  // Warranty
  has_warranty: boolean;
  warranty_id: string;
  warranty_note_id: number | null;
  warranty_note_text: string;

  // Frequently Bought
  frequently_bought_selection_type: "product" | "category";
  fq_bought_products: FqBoughtProduct[];
  fq_bought_product_category_id: string;
}

export function flattenCategoryTree(
  nodes: CategoryTreeNode[],
  depth = 0
): Array<{ id: number; name: string; label: string; refundable?: boolean }> {
  const out: Array<{ id: number; name: string; label: string; refundable?: boolean }> = [];
  for (const n of nodes) {
    const prefix = depth > 0 ? `${"— ".repeat(depth)}` : "";
    out.push({ id: n.id, name: n.name, label: `${prefix}${n.name}`, refundable: n.refundable });
    if (n.children?.length) {
      out.push(...flattenCategoryTree(n.children, depth + 1));
    }
  }
  return out;
}
