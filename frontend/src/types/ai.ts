export interface AiPublicStatus {
  enabled: boolean;
  has_active_provider: boolean;
  allow_guest_access: boolean;
  supported_languages: string[];
  features: Record<string, boolean>;
}

export interface AiProviderRecord {
  id: number;
  slug: string;
  driver: "openai" | "gemini" | "google_ai_studio" | "deepseek" | "anthropic" | "custom_openai";
  display_name: string;
  api_base_url: string | null;
  auth_type: string;
  classification: "free" | "paid" | "custom";
  is_active: boolean;
  is_default: boolean;
  priority: number;
  default_temperature: number;
  max_output_tokens: number;
  timeout_seconds: number;
  daily_request_limit: number | null;
  monthly_request_limit: number | null;
  monthly_spending_limit_usd: number | null;
  connection_status: "untested" | "connected" | "failed";
  last_tested_at: string | null;
  last_test_latency_ms: number | null;
  last_test_error: string | null;
  has_api_key: boolean;
  masked_api_key: string | null;
  models?: AiModelRecord[];
}

export interface AiModelPricingRecord {
  id: number;
  ai_model_id: number;
  input_cost_per_1m_usd: number;
  output_cost_per_1m_usd: number;
  image_cost_usd: number;
  currency_code: string;
  sar_rate: number;
  is_active: boolean;
  notes?: string | null;
}

export interface AiModelRecord {
  id: number;
  ai_provider_id: number;
  model_identifier: string;
  display_name: string;
  classification: "free" | "paid" | "custom";
  capabilities: string[];
  context_window: number | null;
  max_output_tokens: number;
  default_temperature: number;
  timeout_seconds: number | null;
  priority: number;
  is_active: boolean;
  is_default: boolean;
  source: "manual" | "discovered";
  provider?: Pick<AiProviderRecord, "id" | "slug" | "driver" | "display_name" | "is_active">;
  active_pricing?: AiModelPricingRecord | null;
}

export interface AiFeatureRecord {
  id: number;
  feature_key: string;
  name_en: string;
  name_ar: string;
  description_en: string | null;
  description_ar: string | null;
  is_enabled: boolean;
  primary_provider_id: number | null;
  primary_model_id: number | null;
  secondary_provider_id: number | null;
  secondary_model_id: number | null;
  routing_strategy: "manual" | "default" | "priority" | "cost_aware" | "capability_aware";
  fallback_enabled: boolean;
  max_retries: number;
  timeout_seconds: number;
  prompt_template_id: number | null;
  daily_request_limit: number | null;
  monthly_request_limit: number | null;
  per_customer_daily_limit: number | null;
  max_tokens: number;
  temperature: number;
  required_capabilities: string[];
  config: Record<string, unknown> | null;
  primary_provider?: Pick<AiProviderRecord, "id" | "slug" | "display_name" | "is_active"> | null;
  primary_model?: Pick<AiModelRecord, "id" | "model_identifier" | "display_name" | "capabilities"> | null;
  secondary_provider?: Pick<AiProviderRecord, "id" | "slug" | "display_name" | "is_active"> | null;
  secondary_model?: Pick<AiModelRecord, "id" | "model_identifier" | "display_name" | "capabilities"> | null;
}

export interface AiPromptVersionRecord {
  id: number;
  prompt_template_id: number;
  version_number: number;
  status: "draft" | "published" | "archived";
  system_prompt: string;
  assistant_instructions: string | null;
  automotive_instructions: string | null;
  language_instructions: string | null;
  response_style: string | null;
  recommendation_instructions: string | null;
  compatibility_instructions: string | null;
  garage_instructions: string | null;
  change_notes: string | null;
  published_at: string | null;
  created_at: string;
}

export interface AiPromptTemplateRecord {
  id: number;
  key: string;
  feature_key: string;
  name: string;
  description: string | null;
  active_version_id: number | null;
  is_system_locked: boolean;
  active_version?: AiPromptVersionRecord | null;
  versions: AiPromptVersionRecord[];
}

export interface AiSafetyPayload {
  triggered: boolean;
  severity: "none" | "warning" | "high" | "critical";
  stop_driving: boolean;
  requires_professional_inspection: boolean;
  categories: string[];
  matched_signals: string[];
  title: string | null;
  warning_message: string | null;
  action_items: string[];
}

export interface AiGroundedProduct {
  id: number;
  name: string;
  slug: string;
  product_url: string;
  image: string | null;
  sku: string;
  oem_number: string | null;
  part_number: string | null;
  part_type: string | null;
  condition: string;
  quality_grade: string | null;
  brand: string | null;
  manufacturer: string | null;
  category: string | null;
  seller_name: string;
  offers_count: number;
  offers: Array<{
    seller_product_id: number;
    seller_name: string;
    condition: string;
    dispatch_days: number | null;
    warranty_months: number | null;
    show_price: boolean;
    ask_for_price: boolean;
    price: number | null;
    price_formatted: string | null;
    show_stock: boolean;
    in_stock: boolean | null;
    stock_qty: number | null;
    allow_website_inquiry: boolean;
    allow_whatsapp_inquiry: boolean;
    whatsapp_url: string | null;
  }>;
  show_price: boolean;
  price_hidden: boolean;
  ask_for_price: boolean;
  price: number | null;
  price_formatted: string | null;
  currency: string;
  show_stock: boolean;
  in_stock: boolean | null;
  stock_qty: number | null;
  stock_status: "in_stock" | "out_of_stock" | "inquiry_required";
  warranty: string | null;
  specifications: Array<{ label: string; label_ar?: string | null; value: string; unit?: string | null }>;
  compatibility: {
    status: "verified_fit" | "potential_fit" | "not_compatible" | "unknown";
    label_en: string;
    label_ar: string;
    reason: string;
    matching_fitments: Array<{ id: number; label: string; fitment_position?: string | null; verification_status: string }>;
    total_fitments: number;
  };
  alternatives: Array<{
    id: number;
    name: string;
    slug: string;
    brand: string | null;
    oem_number: string | null;
    relationship_type: string;
    verification_status: string;
    show_price: boolean;
    price: number | null;
    price_formatted: string | null;
  }>;
  inquiry: {
    allow_website_inquiry: boolean;
    allow_whatsapp_inquiry: boolean;
    whatsapp_available: boolean;
    whatsapp_url: string | null;
    fallback_contact?: {
      phone: string;
      email: string;
      whatsapp?: string | null;
      message?: string;
    };
  };
  actions: {
    view_product_url: string;
    rfq_url: string;
    compare_id: number;
  };
}

export interface AiGroundedGarage {
  id: number;
  name: string;
  slug: string;
  city: string;
  district: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  rating: number;
  reviews_count: number;
  supported_brands: string[];
  operating_hours: Record<string, string>;
  accepts_walkins: boolean;
  accepts_home_service: boolean;
  available_slots_count: number;
  match_reasons: string[];
  services: Array<{
    id: number;
    title_en: string;
    title_ar: string;
    category: string | null;
    pricing_type: string;
    base_price: number;
    price_formatted: string;
    estimated_duration_minutes: number;
    warranty_days: number;
  }>;
  actions: {
    view_garage_url: string;
    book_appointment_url: string;
    request_service_url: string;
    whatsapp_url: string | null;
    phone: string | null;
    email: string | null;
  };
}

export interface AiIdentificationResult {
  potential_category: string;
  potential_part_name: string;
  potential_manufacturer: string | null;
  potential_oem_numbers: string[];
  condition_observation: string | null;
  confidence: "low" | "medium" | "high";
  uncertainty_notes: string;
  verification_status: "verified_catalog_oem_match" | "potential_catalog_match" | "unverified_visual_estimate";
  requires_user_confirmation: boolean;
}

export interface AiConversationRecord {
  id: number;
  uuid: string;
  title: string | null;
  language: string;
  entry_source: string;
  context_json: {
    vehicle?: {
      has_vehicle?: boolean;
      make_id?: number | null;
      make_name?: string | null;
      model_id?: number | null;
      model_name?: string | null;
      year?: number | null;
      engine_id?: number | null;
      engine_text?: string | null;
      trim?: string | null;
      vin?: string | null;
      label?: string | null;
    };
    city?: string | null;
    focus_product_id?: number | null;
    oem_number?: string | null;
  } | null;
  message_count: number;
  last_message_at: string | null;
  created_at: string;
}

export interface AiCapabilityItem {
  key: string;
  title: string;
  description: string;
  example_prompt: string;
}

export interface AiLimitationNotice {
  code?: string;
  status?: number;
  is_limitation: boolean;
  limit_type?: string | null;
  title: string;
  message: string;
  reset_hint?: string | null;
  action_hint?: string | null;
}

export interface AiMessageRecord {
  id: number;
  conversation_id: number;
  role: "user" | "assistant" | "system";
  content: string;
  language: string;
  attachments_json?: Array<{ path: string; mime_type: string; original_name?: string }> | null;
  structured_payload_json?: {
    scope_status?: "in_scope" | "out_of_scope" | "greeting_capabilities";
    scope_reason?: string | null;
    available_capabilities?: AiCapabilityItem[];
    token_truncated?: boolean;
    token_notice?: string | null;
    vehicle_context?: Record<string, unknown>;
    city?: string | null;
    oem_number?: string | null;
    products?: AiGroundedProduct[];
    garages?: AiGroundedGarage[];
    identification?: AiIdentificationResult;
    compare_url?: string | null;
    compare_product_ids?: number[];
    follow_up_prompts?: string[];
  } | null;
  safety_payload_json?: AiSafetyPayload | null;
  provider_slug?: string | null;
  model_identifier?: string | null;
  input_tokens?: number;
  output_tokens?: number;
  latency_ms?: number;
  created_at: string;
}

export interface AiReportColumnMeta {
  key: string;
  label: string;
  type: "string" | "integer" | "number" | "currency" | "percentage" | "boolean" | "date" | "datetime";
}

export interface AiReportSummaryCard {
  label: string;
  value: string;
  raw_value: number;
  format: string;
  sublabel?: string;
}

export interface AiReportChartConfig {
  type: "bar" | "line" | "area" | "pie";
  x_key: string;
  x_label: string;
  series: Array<{ key: string; label: string; type: string }>;
  data: Array<Record<string, string | number>>;
}

export interface AiReportInsights {
  summary: string;
  observations: string[];
  trends: string[];
  recommendations: string[];
}

export interface AiReportStepRecord {
  id: number;
  report_id: number;
  step_index: number;
  step_key: string;
  step_name: string;
  status: "pending" | "running" | "completed" | "skipped" | "failed";
  message?: string | null;
  duration_ms: number;
  error_category?: string | null;
  error_message?: string | null;
}

export interface AiReportOutOfScopePayload {
  warning_title: string;
  message: string;
  suggested_prompts: string[];
}

export interface AiGeneratedReportRecord {
  id: number;
  uuid: string;
  user_id?: number | null;
  parent_report_id?: number | null;
  title: string | null;
  category: string | null;
  original_prompt: string;
  interpreted_request?: Record<string, unknown> | null;
  query_plan?: Record<string, unknown> | null;
  applied_filters?: Record<string, unknown> | null;
  date_range_label?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  summary_cards?: AiReportSummaryCard[] | null;
  columns?: AiReportColumnMeta[] | null;
  data_rows?: Array<Record<string, unknown>> | null;
  row_count: number;
  chart_config?: AiReportChartConfig | null;
  ai_insights?: AiReportInsights | null;
  follow_up_conversation?: Array<{ prompt: string; report_uuid: string; timestamp: string }> | null;
  provider_slug?: string | null;
  model_identifier?: string | null;
  execution_duration_ms: number;
  token_usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
    estimated_cost_usd?: number;
    estimated_cost_sar?: number;
  } | null;
  limitation_warning?: AiLimitationNotice | null;
  ai_mode: "ai" | "fallback" | "out_of_scope";
  is_relevant: boolean;
  out_of_scope_payload?: AiReportOutOfScopePayload | null;
  status: "pending" | "running" | "completed" | "out_of_scope" | "failed" | "cancelled";
  is_saved: boolean;
  created_at: string;
  user?: { id: number; name: string; email?: string } | null;
  parent_report?: { id: number; uuid: string; title: string } | null;
  steps?: AiReportStepRecord[];
}

export interface AiReportTemplateRecord {
  id: number;
  user_id?: number | null;
  report_id?: number | null;
  name: string;
  description?: string | null;
  category: string;
  prompt: string;
  filters?: Record<string, unknown> | null;
  icon?: string | null;
  is_public: boolean;
  usage_count: number;
  created_at: string;
  user?: { id: number; name: string } | null;
}

export interface AdminAiConversationSummary {
  id: number;
  uuid: string;
  title: string;
  language: string;
  entry_source: string;
  is_guest: boolean;
  user: {
    id: number;
    name: string;
    email: string;
    user_type: string;
  } | null;
  vehicle_label?: string | null;
  city?: string | null;
  message_count: number;
  user_messages_count: number;
  assistant_messages_count: number;
  first_user_message?: string | null;
  last_user_message?: string | null;
  last_assistant_reply?: string | null;
  provider_slug?: string | null;
  model_identifier?: string | null;
  total_tokens: number;
  avg_latency_ms: number;
  safety_events_count: number;
  safety_triggered: boolean;
  last_message_at?: string | null;
  created_at: string;
}

export interface AdminAiConversationDetail {
  conversation: {
    id: number;
    uuid: string;
    title: string;
    language: string;
    entry_source: string;
    is_guest: boolean;
    user: {
      id: number;
      name: string;
      email: string;
      phone?: string | null;
      user_type: string;
    } | null;
    context_json?: AiConversationRecord["context_json"];
    message_count: number;
    total_tokens: number;
    avg_latency_ms: number;
    last_message_at?: string | null;
    created_at: string;
    safety_events: Array<{
      id: number;
      severity: string;
      categories: string[];
      stop_driving: boolean;
      created_at: string;
    }>;
  };
  messages: AiMessageRecord[];
}

export interface AdminAiConversationQaRow {
  message_id: number;
  reply_id: number | null;
  conversation_uuid: string;
  conversation_title: string;
  is_guest: boolean;
  user_name: string;
  user_email?: string | null;
  language: string;
  entry_source: string;
  vehicle_label?: string | null;
  user_message: string;
  assistant_reply: string | null;
  scope_status: string;
  products_count: number;
  garages_count: number;
  safety_triggered: boolean;
  safety_severity?: string | null;
  provider_slug?: string | null;
  model_identifier?: string | null;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  latency_ms: number;
  created_at: string;
}
