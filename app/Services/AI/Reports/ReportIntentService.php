<?php

namespace App\Services\AI\Reports;

use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiGeneratedReport;
use App\Models\User;
use App\Services\AI\AiConfigService;
use App\Services\AI\AiGatewayService;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\DTOs\AiRequest;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class ReportIntentService
{
    /**
     * Domain keywords clearly associated with ecomerceNext business reporting.
     *
     * @var array<int, string>
     */
    private const BUSINESS_REPORT_KEYWORDS = [
        'order', 'orders', 'sale', 'sales', 'revenue', 'gmv', 'profit', 'income', 'checkout', 'payment', 'paid', 'unpaid',
        'cod', 'vat', 'tax', 'discount', 'coupon', 'invoice', 'invoices', 'pos', 'expense', 'expenses',
        'product', 'products', 'bundle', 'bundles', 'wholesale', 'catalog', 'sku', 'category', 'categories', 'brand', 'brands',
        'stock', 'stocks', 'inventory', 'warehouse', 'branch', 'branches', 'low stock', 'out of stock', 'damaged', 'reserved',
        'customer', 'customers', 'buyer', 'buyers', 'user', 'users', 'b2b', 'seller', 'sellers', 'shop', 'shops', 'vendor',
        'business', 'businesses', 'merchant', 'commission', 'offer', 'offers', 'listing', 'listings',
        'rfq', 'rfqs', 'quote', 'quotes', 'quotation', 'procurement',
        'payout', 'payouts', 'settlement', 'withdrawal', 'dispute', 'disputes', 'refund', 'refunds', 'return', 'returns',
        'ai usage', 'ai cost', 'ai log', 'tokens', 'provider', 'model', 'latency', 'fallback',
        'conversation', 'conversations', 'chat', 'chats', 'reply', 'replies', 'assistant', 'safety event', 'محادثات', 'ردود',
        'report', 'summary', 'analytics', 'kpi', 'breakdown', 'trend', 'monthly', 'daily', 'weekly', 'top', 'best selling',
        'bdt', 'usd', 'eur', 'currency', 'shipping', 'courier', 'ecomercenext',
        'مبيعات', 'طلبات', 'إيرادات', 'منتجات', 'مخزون', 'فواتير', 'عملاء', 'بائعين', 'موردين', 'تقرير', 'استرجاع', 'نزاعات', 'مصروفات',
        'অর্ডার', 'বিক্রয়', 'রিপোর্ট', 'স্টক', 'ইনভেন্টরি', 'গ্রাহক', 'আয়', 'খরচ', 'প্রোডাক্ট',
    ];

    /**
     * Off-topic keywords clearly unrelated to ecomerceNext business/analytics reporting.
     *
     * @var array<int, string>
     */
    private const OFF_TOPIC_KEYWORDS = [
        'recipe', 'biryani', 'cook', 'cooking', 'pasta', 'cake', 'ingredient', 'restaurant menu',
        'weather', 'forecast', 'rain tomorrow', 'temperature outside',
        'homework', 'python script', 'javascript function', 'linked list', 'binary tree', 'leetcode', 'write a poem', 'essay', 'novel', 'joke', 'riddle', 'story',
        'fifa', 'world cup', 'football score', 'cricket score', 'nba', 'champions league', 'movie', 'netflix', 'song lyrics', 'celebrity',
        'bitcoin', 'ethereum', 'crypto', 'dogecoin', 'stock market', 'nasdaq', 'forex',
        'headache', 'fever', 'medicine', 'prescription', 'symptoms of flu', 'doctor', 'hospital',
        'horoscope', 'astrology', 'zodiac', 'president', 'election', 'capital of france',
        'وصفة', 'طبخ', 'برياني', 'طقس', 'قصيدة', 'نكتة', 'كرة القدم', 'صداع', 'حرارة جسم', 'دواء',
        'রেসিপি', 'বিরিয়ানি', 'রান্না', 'আবহাওয়া', 'কবিতা', 'খেলা', 'জ্বর', 'মাথাব্যথা', 'ওষুধ',
    ];

    public function __construct(
        private readonly AiConfigService $config,
        private readonly AiGatewayService $gateway,
        private readonly ReportSchemaCatalogService $schemaCatalog,
    ) {}

    /**
     * Resolve explicit UI filters or natural-language relative date presets into concrete YYYY-MM-DD dates.
     *
     * @param array<string, mixed> $filters
     * @return array{from: ?string, to: ?string, label: ?string, is_explicit: bool}
     */
    public function resolveDateRange(string $prompt, array $filters = []): array
    {
        $now = Carbon::now();

        if (!empty($filters['date_from']) || !empty($filters['date_to'])) {
            $from = !empty($filters['date_from']) ? Carbon::parse((string) $filters['date_from'])->toDateString() : null;
            $to = !empty($filters['date_to']) ? Carbon::parse((string) $filters['date_to'])->toDateString() : $now->toDateString();
            return [
                'from' => $from,
                'to' => $to,
                'label' => ($from ?: 'Start') . ' to ' . $to,
                'is_explicit' => true,
            ];
        }

        $preset = strtolower(trim((string) ($filters['date_preset'] ?? '')));
        $lower = mb_strtolower($prompt);

        if ($preset === 'today' || preg_match('/\b(today|اليوم|আজ)\b/iu', $lower)) {
            $d = $now->toDateString();
            return ['from' => $d, 'to' => $d, 'label' => 'Today (' . $d . ')', 'is_explicit' => true];
        }
        if ($preset === 'yesterday' || preg_match('/\b(yesterday|أمس|গতকাল)\b/iu', $lower)) {
            $d = $now->copy()->subDay()->toDateString();
            return ['from' => $d, 'to' => $d, 'label' => 'Yesterday (' . $d . ')', 'is_explicit' => true];
        }
        if ($preset === 'last_7_days' || preg_match('/\b(last\s+7\s+days|past\s+week|آخر\s*7\s*أيام)\b/iu', $lower)) {
            return [
                'from' => $now->copy()->subDays(6)->toDateString(),
                'to' => $now->toDateString(),
                'label' => 'Last 7 Days',
                'is_explicit' => true,
            ];
        }
        if ($preset === 'this_week' || preg_match('/\b(this\s+week|هذا\s+الأسبوع)\b/iu', $lower)) {
            return [
                'from' => $now->copy()->startOfWeek()->toDateString(),
                'to' => $now->toDateString(),
                'label' => 'This Week',
                'is_explicit' => true,
            ];
        }
        if ($preset === 'last_30_days' || preg_match('/\b(last\s+30\s+days|past\s+30\s+days|آخر\s*30\s*يوماً?)\b/iu', $lower)) {
            return [
                'from' => $now->copy()->subDays(29)->toDateString(),
                'to' => $now->toDateString(),
                'label' => 'Last 30 Days',
                'is_explicit' => true,
            ];
        }
        if ($preset === 'this_month' || preg_match('/\b(this\s+month|current\s+month|هذا\s+الشهر)\b/iu', $lower)) {
            return [
                'from' => $now->copy()->startOfMonth()->toDateString(),
                'to' => $now->toDateString(),
                'label' => $now->format('F Y'),
                'is_explicit' => true,
            ];
        }
        if ($preset === 'last_month' || preg_match('/\b(last\s+month|الشهر\s+الماضي)\b/iu', $lower)) {
            $lm = $now->copy()->subMonthNoOverflow();
            return [
                'from' => $lm->copy()->startOfMonth()->toDateString(),
                'to' => $lm->copy()->endOfMonth()->toDateString(),
                'label' => $lm->format('F Y'),
                'is_explicit' => true,
            ];
        }
        if ($preset === 'this_year' || preg_match('/\b(this\s+year|year\s+to\s+date|ytd|هذه\s+السنة)\b/iu', $lower)) {
            return [
                'from' => $now->copy()->startOfYear()->toDateString(),
                'to' => $now->toDateString(),
                'label' => 'Year ' . $now->year,
                'is_explicit' => true,
            ];
        }

        return ['from' => null, 'to' => null, 'label' => 'All Time', 'is_explicit' => false];
    }

    /**
     * Fast deterministic domain relevance check before spending LLM tokens on clearly irrelevant questions.
     *
     * @return array{is_relevant: bool, reason: string, warning_payload: ?array<string, mixed>}
     */
    public function preCheckRelevance(string $prompt, string $language = 'en', ?AiGeneratedReport $parentReport = null): array
    {
        if ($parentReport !== null) {
            return ['is_relevant' => true, 'reason' => 'follow_up_refinement', 'warning_payload' => null];
        }

        $trimmed = trim($prompt);
        $lower = mb_strtolower($trimmed);

        $hasBusinessSignal = $this->containsAny($lower, self::BUSINESS_REPORT_KEYWORDS);
        $hasOffTopicSignal = $this->containsAny($lower, self::OFF_TOPIC_KEYWORDS);

        if ($hasOffTopicSignal && !$hasBusinessSignal) {
            return [
                'is_relevant' => false,
                'reason' => 'matched_off_topic_domain',
                'warning_payload' => $this->buildOutOfScopePayload($language, null),
            ];
        }

        if (!$hasBusinessSignal && mb_strlen($trimmed) < 120) {
            // Short query with zero business/reporting keywords (e.g. "who are you?", "tell me about mars")
            return [
                'is_relevant' => false,
                'reason' => 'no_business_report_signal',
                'warning_payload' => $this->buildOutOfScopePayload($language, null),
            ];
        }

        return ['is_relevant' => true, 'reason' => 'in_scope', 'warning_payload' => null];
    }

    /**
     * Translate the admin's natural-language prompt into a structured JSON QueryPlan using AiGatewayService.
     * Gracefully falls back to a deterministic rule-based plan if the LLM provider fails or hits quota.
     *
     * @param Collection<int, \App\Models\AI\AiReportSchemaCatalog> $relevantEntities
     * @param array<string, mixed> $filters
     * @param array{from: ?string, to: ?string, label: ?string, is_explicit: bool} $resolvedDate
     * @return array{
     *   is_relevant: bool,
     *   plan: ?array<string, mixed>,
     *   out_of_scope_payload: ?array<string, mixed>,
     *   ai_mode: string,
     *   provider_slug: ?string,
     *   model_identifier: ?string,
     *   token_usage: array{input_tokens: int, output_tokens: int, total_tokens: int, estimated_cost_usd: float, estimated_cost_sar: float},
     *   limitation_warning: ?array<string, mixed>
     * }
     */
    public function buildQueryPlan(
        string $prompt,
        Collection $relevantEntities,
        array $filters,
        array $resolvedDate,
        string $language,
        ?User $user,
        ?AiGeneratedReport $parentReport = null
    ): array {
        $compactSchema = $this->schemaCatalog->formatCompactSchemaForPrompt($relevantEntities);
        $reportTimezone = $this->resolveReportTimezone();
        $now = Carbon::now($reportTimezone);
        $entityNames = $relevantEntities->pluck('entity_key')->implode(', ');

        $feature = $this->config->getFeature(AiFeatureSetting::FEATURE_REPORT_GENERATOR);
        $customSystemPrompt = $feature?->promptTemplate?->activeVersion?->system_prompt
            ?: 'You are the ecomerceNext Enterprise Reporting AI Agent. Translate natural-language business requests into strict JSON QueryPlans without ever generating raw SQL.';

        $systemPrompt = $customSystemPrompt . "\n\n"
            . "CURRENT DATE & TIME: {$now->toDateTimeString()} ({$now->format('l')}, {$reportTimezone})\n"
            . "RESPONSE LANGUAGE FOR TITLES/MESSAGES: {$language}\n"
            . "CANDIDATE ENTITIES: {$entityNames}\n\n"
            . "APPROVED DATABASE SCHEMA (ONLY use these exact entity keys and column names):\n"
            . $compactSchema . "\n\n"
            . "STEP 1 — RELEVANCE CHECK:\n"
            . "If the user request is NOT related to ecomerceNext business/marketplace/POS/inventory/orders/products/sellers/customers/RFQs/disputes/refunds/payouts/AI analytics data, return STRICT JSON:\n"
            . "{\n"
            . "  \"is_relevant\": false,\n"
            . "  \"category\": \"Out of Scope\",\n"
            . "  \"report_title\": \"Question Outside Reporting Scope\",\n"
            . "  \"ai_response_message\": \"Polite warning explaining this question is outside ecomerceNext business reporting data.\",\n"
            . "  \"suggested_prompts\": [\"Monthly sales summary by payment status\", \"Top 20 best-selling products with total revenue\", \"Low stock inventory report across categories\", \"Top seller revenue and payout summary\"]\n"
            . "}\n\n"
            . "STEP 2 — STRICT QUERY PLAN JSON RULES (when relevant):\n"
            . "1. Return ONLY a valid JSON object matching this schema:\n"
            . "{\n"
            . "  \"is_relevant\": true,\n"
            . "  \"category\": \"Sales|Catalog|Inventory|POS|Sellers|Customers|B2B & RFQ|Garages|Finance|Operations|AI Operations\",\n"
            . "  \"report_title\": \"Clear Executive Report Title\",\n"
            . "  \"primary_entity\": \"<entity_key>\",\n"
            . "  \"target_entities\": [\"<joined_entity_key>\"],\n"
            . "  \"select_fields\": [\n"
            . "    {\"table\": \"orders\", \"column\": \"payment_status\", \"as\": \"payment_status\", \"label\": \"Payment Status\"},\n"
            . "    {\"aggregate\": \"count\", \"column\": \"orders.id\", \"as\": \"order_count\", \"label\": \"Orders\"},\n"
            . "    {\"aggregate\": \"sum\", \"column\": \"orders.grand_total\", \"as\": \"total_revenue\", \"label\": \"Total Revenue (\" . base_currency_symbol() . \")\"}\n"
            . "  ],\n"
            . "  \"filters\": [{\"column\": \"orders.payment_status\", \"operator\": \"=\", \"value\": \"paid\"}],\n"
            . "  \"date_range\": {\"from\": \"YYYY-MM-DD\", \"to\": \"YYYY-MM-DD\", \"label\": \"...\", \"filter_column\": \"orders.created_at\", \"is_explicit\": true},\n"
            . "  \"group_by\": [\"orders.payment_status\"],\n"
            . "  \"having\": [],\n"
            . "  \"sort\": [{\"column\": \"total_revenue\", \"direction\": \"desc\"}],\n"
            . "  \"limit\": 100,\n"
            . "  \"chart_hint\": \"bar|line|area|pie\"\n"
            . "}\n"
            . "2. Never output raw SQL. Never invent table or column names not listed above.\n"
            . "3. Allowed filter operators: =, !=, >, <, >=, <=, LIKE, IN, NOT IN, BETWEEN, IS NULL, IS NOT NULL.\n"
            . "4. Allowed aggregates: count, count_distinct, sum, avg, min, max, sum_case, diff, percentage.\n"
            . "5. For time-series grouping, you may add `\"date_trunc\": \"day\"|\"month\"|\"year\"` on a non-aggregated datetime column.\n"
            . "6. When using any aggregate, include every non-aggregated selected column in `group_by`.\n"
            . "7. Keep `limit` between 10 and 500 (default 100).";

        $userContent = "USER REPORT REQUEST: {$prompt}\n";
        if (!empty($filters['category']) && $filters['category'] !== 'all') {
            $userContent .= "SELECTED CATEGORY FILTER: {$filters['category']}\n";
        }
        if ($resolvedDate['is_explicit']) {
            $userContent .= "RESOLVED DATE FILTER: from={$resolvedDate['from']} to={$resolvedDate['to']} ({$resolvedDate['label']})\n";
        }
        if ($parentReport && is_array($parentReport->query_plan)) {
            $userContent .= "\nPREVIOUS REPORT QUERY PLAN TO REFINE:\n"
                . json_encode($parentReport->query_plan, JSON_UNESCAPED_UNICODE)
                . "\nModify the previous plan according to the user's follow-up instruction while keeping it valid.";
        }

        try {
            $response = $this->gateway->execute(
                featureKey: AiFeatureSetting::FEATURE_REPORT_GENERATOR,
                request: new AiRequest(
                    systemPrompt: $systemPrompt,
                    messages: [['role' => 'user', 'content' => $userContent]],
                    temperature: 0.1,
                    maxOutputTokens: (int) ($feature?->max_tokens ?: 1800),
                    jsonMode: true,
                ),
                context: ['user' => $user]
            );

            $parsed = $this->parseJsonObject($response->content);
            $usage = [
                'input_tokens' => $response->usage->inputTokens,
                'output_tokens' => $response->usage->outputTokens,
                'total_tokens' => $response->usage->totalTokens,
                'estimated_cost_usd' => 0.0,
                'estimated_cost_sar' => 0.0,
            ];

            if (!is_array($parsed)) {
                return $this->buildFallbackResult(
                    prompt: $prompt,
                    filters: $filters,
                    resolvedDate: $resolvedDate,
                    language: $language,
                    parentReport: $parentReport,
                    warning: [
                        'is_limitation' => true,
                        'limit_type' => 'ai_plan_parse_fallback',
                        'title' => 'Deterministic Report Fallback Used',
                        'message' => 'The AI model returned an unstructured response, so ecomerceNext automatically generated this report using our verified rule-based planner.',
                    ],
                    usage: $usage,
                    providerSlug: $response->providerSlug,
                    modelIdentifier: $response->modelIdentifier
                );
            }

            if (array_key_exists('is_relevant', $parsed) && $parsed['is_relevant'] === false) {
                return [
                    'is_relevant' => false,
                    'plan' => null,
                    'out_of_scope_payload' => $this->buildOutOfScopePayload(
                        $language,
                        isset($parsed['ai_response_message']) ? (string) $parsed['ai_response_message'] : null,
                        is_array($parsed['suggested_prompts'] ?? null) ? $parsed['suggested_prompts'] : null
                    ),
                    'ai_mode' => 'out_of_scope',
                    'provider_slug' => $response->providerSlug,
                    'model_identifier' => $response->modelIdentifier,
                    'token_usage' => $usage,
                    'limitation_warning' => null,
                ];
            }

            // Inject explicit UI date filter if the LLM omitted it
            if ($resolvedDate['is_explicit'] && empty($parsed['date_range']['from']) && empty($parsed['date_range']['to'])) {
                $parsed['date_range'] = [
                    'from' => $resolvedDate['from'],
                    'to' => $resolvedDate['to'],
                    'label' => $resolvedDate['label'],
                    'is_explicit' => true,
                ];
            }

            return [
                'is_relevant' => true,
                'plan' => $parsed,
                'out_of_scope_payload' => null,
                'ai_mode' => 'ai',
                'provider_slug' => $response->providerSlug,
                'model_identifier' => $response->modelIdentifier,
                'token_usage' => $usage,
                'limitation_warning' => null,
            ];
        } catch (AiProviderException $e) {
            return $this->buildFallbackResult(
                prompt: $prompt,
                filters: $filters,
                resolvedDate: $resolvedDate,
                language: $language,
                parentReport: $parentReport,
                warning: $e->toClientPayload($language),
                usage: ['input_tokens' => 0, 'output_tokens' => 0, 'total_tokens' => 0, 'estimated_cost_usd' => 0.0, 'estimated_cost_sar' => 0.0],
                providerSlug: 'ecomercenext-deterministic-fallback',
                modelIdentifier: 'rule-planner-v1'
            );
        }
    }

    /**
     * Build a safe deterministic fallback QueryPlan when the AI provider fails, hits quota, or returns an invalid plan.
     *
     * @param array<string, mixed> $filters
     * @param array{from: ?string, to: ?string, label: ?string, is_explicit: bool} $resolvedDate
     * @return array<string, mixed>
     */
    public function buildDeterministicFallbackPlan(
        string $prompt,
        array $filters,
        array $resolvedDate,
        ?AiGeneratedReport $parentReport = null
    ): array {
        if ($parentReport && is_array($parentReport->query_plan)) {
            $plan = $parentReport->query_plan;
            if ($resolvedDate['is_explicit']) {
                $plan['date_range'] = [
                    'from' => $resolvedDate['from'],
                    'to' => $resolvedDate['to'],
                    'label' => $resolvedDate['label'],
                    'is_explicit' => true,
                ];
            }
            return $plan;
        }

        $lower = mb_strtolower($prompt . ' ' . ($filters['category'] ?? ''));
        $dr = $resolvedDate['is_explicit']
            ? ['from' => $resolvedDate['from'], 'to' => $resolvedDate['to'], 'label' => $resolvedDate['label'], 'is_explicit' => true]
            : null;

        if ($this->containsAny($lower, ['inventory', 'stock', 'warehouse', 'low stock', 'مخزون', 'স্টক'])) {
            return [
                'is_relevant' => true,
                'category' => 'Inventory',
                'report_title' => 'Unified Inventory & Stock Status Report',
                'primary_entity' => 'inventory_stocks',
                'target_entities' => ['products', 'inventory_locations', 'businesses'],
                'select_fields' => [
                    ['table' => 'products', 'column' => 'name', 'as' => 'product_name', 'label' => 'Product'],
                    ['table' => 'inventory_locations', 'column' => 'name', 'as' => 'location_name', 'label' => 'Warehouse / Branch'],
                    ['table' => 'businesses', 'column' => 'name', 'as' => 'business_name', 'label' => 'Business'],
                    ['table' => 'inventory_stocks', 'column' => 'on_hand', 'as' => 'on_hand', 'label' => 'On Hand'],
                    ['table' => 'inventory_stocks', 'column' => 'reserved', 'as' => 'reserved', 'label' => 'Reserved'],
                    ['table' => 'inventory_stocks', 'column' => 'low_stock_threshold', 'as' => 'low_stock_threshold', 'label' => 'Low Stock Alert'],
                    ['table' => 'inventory_stocks', 'column' => 'average_cost', 'as' => 'average_cost', 'label' => 'Avg Cost (' . base_currency_symbol() . ')'],
                ],
                'filters' => [],
                'date_range' => $dr,
                'group_by' => [],
                'sort' => [['column' => 'on_hand', 'direction' => 'asc']],
                'limit' => 100,
                'chart_hint' => 'bar',
            ];
        }

        if ($this->containsAny($lower, ['product', 'part', 'catalog', 'best selling', 'top selling', 'oem', 'منتجات', 'قطع غيار'])) {
            return [
                'is_relevant' => true,
                'category' => 'Catalog',
                'report_title' => 'Spare Parts Catalog & Sales Performance Report',
                'primary_entity' => 'products',
                'target_entities' => ['categories', 'brands'],
                'select_fields' => [
                    ['table' => 'products', 'column' => 'name', 'as' => 'product_name', 'label' => 'Product Name'],
                    ['table' => 'products', 'column' => 'oem_number', 'as' => 'oem_number', 'label' => 'OEM #'],
                    ['table' => 'categories', 'column' => 'name', 'as' => 'category_name', 'label' => 'Category'],
                    ['table' => 'brands', 'column' => 'name', 'as' => 'brand_name', 'label' => 'Brand'],
                    ['table' => 'products', 'column' => 'unit_price', 'as' => 'unit_price', 'label' => 'Unit Price (' . base_currency_symbol() . ')'],
                    ['table' => 'products', 'column' => 'current_stock', 'as' => 'current_stock', 'label' => 'Stock Qty'],
                    ['table' => 'products', 'column' => 'num_of_sale', 'as' => 'num_of_sale', 'label' => 'Units Sold'],
                ],
                'filters' => [],
                'date_range' => $dr,
                'group_by' => [],
                'sort' => [['column' => 'num_of_sale', 'direction' => 'desc']],
                'limit' => 100,
                'chart_hint' => 'bar',
            ];
        }

        if ($this->containsAny($lower, ['garage', 'workshop', 'booking', 'appointment', 'ورشة', 'ورش', 'حجوزات'])) {
            return [
                'is_relevant' => true,
                'category' => 'Garages',
                'report_title' => 'Verified Garages & Workshops Overview',
                'primary_entity' => 'garages',
                'target_entities' => ['businesses'],
                'select_fields' => [
                    ['table' => 'garages', 'column' => 'name', 'as' => 'garage_name', 'label' => 'Garage Name'],
                    ['table' => 'garages', 'column' => 'city', 'as' => 'city', 'label' => 'City'],
                    ['table' => 'garages', 'column' => 'district', 'as' => 'district', 'label' => 'District'],
                    ['table' => 'garages', 'column' => 'service_bay_count', 'as' => 'service_bay_count', 'label' => 'Service Bays'],
                    ['table' => 'garages', 'column' => 'rating', 'as' => 'rating', 'label' => 'Rating'],
                    ['table' => 'garages', 'column' => 'reviews_count', 'as' => 'reviews_count', 'label' => 'Reviews'],
                    ['table' => 'garages', 'column' => 'status', 'as' => 'status', 'label' => 'Status'],
                ],
                'filters' => [],
                'date_range' => $dr,
                'group_by' => [],
                'sort' => [['column' => 'rating', 'direction' => 'desc']],
                'limit' => 100,
                'chart_hint' => 'bar',
            ];
        }

        if ($this->containsAny($lower, ['rfq', 'quote', 'quotation', 'طلبات التسعير'])) {
            return [
                'is_relevant' => true,
                'category' => 'B2B & RFQ',
                'report_title' => 'B2B RFQ Requests & Quotations Report',
                'primary_entity' => 'rfq_requests',
                'target_entities' => ['users'],
                'select_fields' => [
                    ['table' => 'rfq_requests', 'column' => 'reference_code', 'as' => 'reference_code', 'label' => 'RFQ Ref'],
                    ['table' => 'rfq_requests', 'column' => 'title', 'as' => 'title', 'label' => 'Title'],
                    ['table' => 'rfq_requests', 'column' => 'company_name', 'as' => 'company_name', 'label' => 'Company'],
                    ['table' => 'rfq_requests', 'column' => 'city', 'as' => 'city', 'label' => 'City'],
                    ['table' => 'rfq_requests', 'column' => 'status', 'as' => 'status', 'label' => 'Status'],
                    ['table' => 'rfq_requests', 'column' => 'quoted_total', 'as' => 'quoted_total', 'label' => 'Quoted Total (' . base_currency_symbol() . ')'],
                    ['table' => 'rfq_requests', 'column' => 'created_at', 'as' => 'created_at', 'label' => 'Submitted Date'],
                ],
                'filters' => [],
                'date_range' => $dr,
                'group_by' => [],
                'sort' => [['column' => 'created_at', 'direction' => 'desc']],
                'limit' => 100,
                'chart_hint' => 'bar',
            ];
        }

        if ($this->containsAny($lower, ['conversation', 'chat', 'reply', 'replies', 'assistant chat', 'chat history', 'محادثات', 'ردود'])) {
            return [
                'is_relevant' => true,
                'category' => 'AI Operations',
                'report_title' => 'AI Assistant Conversation Chats & Replies Report',
                'primary_entity' => 'ai_conversation_messages',
                'target_entities' => ['ai_conversations', 'users'],
                'select_fields' => [
                    ['table' => 'ai_conversations', 'column' => 'title', 'as' => 'conversation_title', 'label' => 'Conversation'],
                    ['table' => 'users', 'column' => 'name', 'as' => 'user_name', 'label' => 'Customer'],
                    ['table' => 'ai_conversation_messages', 'column' => 'role', 'as' => 'role', 'label' => 'Role'],
                    ['table' => 'ai_conversation_messages', 'column' => 'content', 'as' => 'content', 'label' => 'Chat / Reply'],
                    ['table' => 'ai_conversation_messages', 'column' => 'provider_slug', 'as' => 'provider_slug', 'label' => 'Provider'],
                    ['table' => 'ai_conversation_messages', 'column' => 'latency_ms', 'as' => 'latency_ms', 'label' => 'Latency (ms)'],
                    ['table' => 'ai_conversation_messages', 'column' => 'created_at', 'as' => 'created_at', 'label' => 'Timestamp'],
                ],
                'filters' => [],
                'date_range' => $dr,
                'group_by' => [],
                'sort' => [['column' => 'created_at', 'direction' => 'desc']],
                'limit' => 100,
                'chart_hint' => 'bar',
            ];
        }

        if ($this->containsAny($lower, ['ai usage', 'token', 'ai cost', 'ai log', 'provider', 'استهلاك الذكاء'])) {
            return [
                'is_relevant' => true,
                'category' => 'AI Operations',
                'report_title' => 'AI Provider Usage, Tokens & Cost Breakdown',
                'primary_entity' => 'ai_usage_records',
                'target_entities' => [],
                'select_fields' => [
                    ['table' => 'ai_usage_records', 'column' => 'feature_key', 'as' => 'feature_key', 'label' => 'AI Feature'],
                    ['table' => 'ai_usage_records', 'column' => 'provider_slug', 'as' => 'provider_slug', 'label' => 'Provider'],
                    ['aggregate' => 'sum', 'column' => 'ai_usage_records.requests_count', 'as' => 'total_requests', 'label' => 'Requests'],
                    ['aggregate' => 'sum', 'column' => 'ai_usage_records.total_tokens', 'as' => 'total_tokens', 'label' => 'Total Tokens'],
                    ['aggregate' => 'sum', 'column' => 'ai_usage_records.estimated_cost_sar', 'as' => 'total_cost_sar', 'label' => 'Est. Cost (' . base_currency_symbol() . ')'],
                ],
                'filters' => [],
                'date_range' => $dr,
                'group_by' => ['ai_usage_records.feature_key', 'ai_usage_records.provider_slug'],
                'sort' => [['column' => 'total_requests', 'direction' => 'desc']],
                'limit' => 100,
                'chart_hint' => 'bar',
            ];
        }

        if ($this->containsAny($lower, ['customer', 'buyer', 'user', 'seller', 'shop', 'business', 'عملاء', 'بائعين'])) {
            return [
                'is_relevant' => true,
                'category' => 'Customers',
                'report_title' => 'Users & Account Distribution Summary',
                'primary_entity' => 'users',
                'target_entities' => [],
                'select_fields' => [
                    ['table' => 'users', 'column' => 'user_type', 'as' => 'user_type', 'label' => 'User Role'],
                    ['table' => 'users', 'column' => 'account_type', 'as' => 'account_type', 'label' => 'Account Type'],
                    ['aggregate' => 'count', 'column' => 'users.id', 'as' => 'users_count', 'label' => 'Total Users'],
                    ['aggregate' => 'sum', 'column' => 'users.balance', 'as' => 'total_wallet_balance', 'label' => 'Wallet Balance (' . base_currency_symbol() . ')'],
                ],
                'filters' => [],
                'date_range' => $dr,
                'group_by' => ['users.user_type', 'users.account_type'],
                'sort' => [['column' => 'users_count', 'direction' => 'desc']],
                'limit' => 100,
                'chart_hint' => 'pie',
            ];
        }

        // Default: Orders & Sales summary
        return [
            'is_relevant' => true,
            'category' => 'Sales',
            'report_title' => 'Orders & Sales Summary Report',
            'primary_entity' => 'orders',
            'target_entities' => ['users'],
            'select_fields' => [
                ['table' => 'orders', 'column' => 'payment_status', 'as' => 'payment_status', 'label' => 'Payment Status'],
                ['table' => 'orders', 'column' => 'delivery_status', 'as' => 'delivery_status', 'label' => 'Delivery Status'],
                ['aggregate' => 'count', 'column' => 'orders.id', 'as' => 'order_count', 'label' => 'Total Orders'],
                ['aggregate' => 'sum', 'column' => 'orders.grand_total', 'as' => 'total_revenue', 'label' => 'Total Revenue (' . base_currency_symbol() . ')'],
                ['aggregate' => 'avg', 'column' => 'orders.grand_total', 'as' => 'avg_order_value', 'label' => 'Avg Order Value (' . base_currency_symbol() . ')'],
            ],
            'filters' => [],
            'date_range' => $dr,
            'group_by' => ['orders.payment_status', 'orders.delivery_status'],
            'sort' => [['column' => 'total_revenue', 'direction' => 'desc']],
            'limit' => 100,
            'chart_hint' => 'bar',
        ];
    }

    /**
     * @param array<int, string>|null $customSuggestions
     * @return array{warning_title: string, message: string, suggested_prompts: array<int, string>}
     */
    public function buildOutOfScopePayload(string $language, ?string $customMessage = null, ?array $customSuggestions = null): array
    {
        $lang = in_array($language, ['ar', 'bn'], true) ? $language : 'en';

        $title = match ($lang) {
            'ar' => 'تنبيه: السؤال خارج نطاق تقارير سبير جيت',
            'bn' => 'সতর্কতা: প্রশ্নটি ecomerceNext রিপোর্টের আওতার বাইরে',
            default => 'Warning: Question Outside ecomerceNext Reporting Scope',
        };

        $defaultMsg = match ($lang) {
            'ar' => 'يُرجى طرح سؤال مرتبط ببيانات وتقارير منصة سبير جيت مثل المبيعات والطلبات، المخزون والفروع، المنتجات والأصناف، الموردين والعملاء، طلبات التسعير RFQ، الورش والحجوزات، المدفوعات والمرتجعات، أو تحليلات الذكاء الاصطناعي.',
            'bn' => 'অনুগ্রহ করে ecomerceNext-এর ব্যবসায়িক ডেটা সম্পর্কিত প্রশ্ন করুন—যেমন সেলস ও অর্ডার, ইনভেন্টরি ও স্টক, প্রোডাক্ট ক্যাটালগ, সেলার ও কাস্টমার, RFQ, গ্যারেজ বুকিং, রিফান্ড, পেআউট অথবা AI ব্যবহারের রিপোর্ট।',
            default => 'This question is not related to ecomerceNext business reporting data. Please ask about Sales & Orders, Spare Parts Catalog, Unified Inventory & Warehouses, POS Invoices & Expenses, Sellers & Customers, B2B RFQs, Verified Garages & Bookings, Payouts, Refunds/Disputes, or AI Usage Analytics.',
        };

        $defaultSuggestions = match ($lang) {
            'ar' => [
                'تقرير ملخص المبيعات والطلبات حسب حالة الدفع والتوصيل هذا الشهر',
                'أكثر 20 قطعة غيار مبيعاً مع إجمالي الإيرادات والمخزون المتبقي',
                'تقرير المخزون المنخفض عبر جميع المستودعات والفروع',
                'تقرير استخدام وتكلفة الذكاء الاصطناعي حسب الميزة والمزود',
            ],
            'bn' => [
                'এই মাসের পেমেন্ট ও ডেলিভারি স্ট্যাটাস অনুযায়ী অর্ডার ও সেলস রিপোর্ট',
                'শীর্ষ ২০টি সর্বাধিক বিক্রিত স্পেয়ার পার্টস ও বর্তমান স্টক রিপোর্ট',
                'সকল ওয়্যারহাউসে লো-স্টক ইনভেন্টরি রিপোর্ট',
                'ফিচার ও প্রোভাইডার অনুযায়ী AI ব্যবহার ও খরচের রিপোর্ট',
            ],
            default => [
                'Monthly orders and sales revenue summary grouped by payment and delivery status',
                'Top 20 best-selling spare parts with category, brand, unit price, and current stock',
                'Unified inventory stock and low-stock alert report across warehouses',
                'AI usage, total tokens, and estimated SAR cost breakdown by feature and provider',
            ],
        };

        return [
            'warning_title' => $title,
            'message' => $customMessage && trim($customMessage) !== '' ? trim($customMessage) : $defaultMsg,
            'suggested_prompts' => !empty($customSuggestions) ? array_values(array_slice($customSuggestions, 0, 4)) : $defaultSuggestions,
        ];
    }

    /**
     * @param array<string, mixed> $filters
     * @param array{from: ?string, to: ?string, label: ?string, is_explicit: bool} $resolvedDate
     * @param array<string, mixed> $warning
     * @param array{input_tokens: int, output_tokens: int, total_tokens: int, estimated_cost_usd: float, estimated_cost_sar: float} $usage
     * @return array<string, mixed>
     */
    private function buildFallbackResult(
        string $prompt,
        array $filters,
        array $resolvedDate,
        string $language,
        ?AiGeneratedReport $parentReport,
        array $warning,
        array $usage,
        ?string $providerSlug,
        ?string $modelIdentifier
    ): array {
        return [
            'is_relevant' => true,
            'plan' => $this->buildDeterministicFallbackPlan($prompt, $filters, $resolvedDate, $parentReport),
            'out_of_scope_payload' => null,
            'ai_mode' => 'fallback',
            'provider_slug' => $providerSlug,
            'model_identifier' => $modelIdentifier,
            'token_usage' => $usage,
            'limitation_warning' => $warning,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function parseJsonObject(string $raw): ?array
    {
        $trimmed = trim($raw);
        if (preg_match('/```(?:json)?\s*(\{[\s\S]*\})\s*```/i', $trimmed, $m)) {
            $trimmed = $m[1];
        } else {
            $start = strpos($trimmed, '{');
            $end = strrpos($trimmed, '}');
            if ($start !== false && $end !== false && $end > $start) {
                $trimmed = substr($trimmed, $start, $end - $start + 1);
            }
        }

        $decoded = json_decode($trimmed, true);
        return is_array($decoded) ? $decoded : null;
    }

    /**
     * Resolve the effective reporting timezone from an explicit user preference,
     * the configured application timezone, or UTC as a safe international fallback.
     */
    public function resolveReportTimezone(?string $userTimezone = null): string
    {
        $validZones = timezone_identifiers_list();

        $candidate = trim((string) ($userTimezone ?? ''));
        if ($candidate !== '' && in_array($candidate, $validZones, true)) {
            return $candidate;
        }

        $configured = trim((string) config('app.timezone', ''));
        if ($configured !== '' && in_array($configured, $validZones, true)) {
            return $configured;
        }

        return 'UTC';
    }

    /**
     * @param array<int, string> $needles
     */
    private function containsAny(string $haystack, array $needles): bool
    {
        foreach ($needles as $needle) {
            if ($needle !== '' && mb_strpos($haystack, mb_strtolower($needle)) !== false) {
                return true;
            }
        }
        return false;
    }
}
