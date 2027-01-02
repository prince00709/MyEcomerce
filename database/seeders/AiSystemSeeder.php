<?php

namespace Database\Seeders;

use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiModel;
use App\Models\AI\AiModelPricing;
use App\Models\AI\AiPromptTemplate;
use App\Models\AI\AiPromptVersion;
use App\Models\AI\AiProvider;
use App\Models\AI\AiSetting;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;

class AiSystemSeeder extends Seeder
{
    public function run(): void
    {
        $this->seedPermissions();
        $this->seedGlobalSettings();
        $providers = $this->seedProvidersAndModels();
        $templates = $this->seedPromptTemplates();
        $this->seedFeatures($providers, $templates);
    }

    private function seedPermissions(): void
    {
        if (!Schema::hasTable('permissions')) {
            return;
        }

        $permissions = [
            'manage_ai_system',
            'manage_ai_providers',
            'manage_ai_models',
            'manage_ai_features',
            'manage_ai_prompts',
            'view_ai_analytics',
            'view_ai_logs',
            'manage_ai_costs',
            'manage_ai_safety',
        ];

        foreach ($permissions as $name) {
            Permission::firstOrCreate(
                ['name' => $name, 'guard_name' => 'web'],
                ['section' => 'ai_management']
            );
        }
    }

    private function seedGlobalSettings(): void
    {
        $defaults = [
            ['key' => 'ai_enabled', 'value' => '1', 'value_type' => 'boolean', 'group' => 'general', 'description' => 'Master switch enabling or disabling all public AI features across ecomerceNext.'],
            ['key' => 'default_routing_strategy', 'value' => 'priority', 'value_type' => 'string', 'group' => 'routing', 'description' => 'Default routing strategy (manual, default, priority, cost_aware, capability_aware).'],
            ['key' => 'global_daily_request_limit', 'value' => '5000', 'value_type' => 'integer', 'group' => 'limits', 'description' => 'Maximum total AI requests allowed per day across all features.'],
            ['key' => 'global_monthly_request_limit', 'value' => '100000', 'value_type' => 'integer', 'group' => 'limits', 'description' => 'Maximum total AI requests allowed per calendar month.'],
            ['key' => 'global_daily_token_limit', 'value' => '10000000', 'value_type' => 'integer', 'group' => 'limits', 'description' => 'Maximum total tokens across all requests per day.'],
            ['key' => 'global_monthly_spending_limit_usd', 'value' => '250', 'value_type' => 'float', 'group' => 'costs', 'description' => 'Maximum estimated monthly AI spend in USD before blocking non-admin requests.'],
            ['key' => 'warning_threshold_percent', 'value' => '80', 'value_type' => 'integer', 'group' => 'costs', 'description' => 'Usage percentage at which admin warning alerts are displayed.'],
            ['key' => 'ai_cost_currency_code', 'value' => '', 'value_type' => 'string', 'group' => 'costs', 'description' => 'Optional secondary display currency code for AI cost dashboards (blank = store base currency).'],
            ['key' => 'ai_cost_currency_rate', 'value' => '', 'value_type' => 'string', 'group' => 'costs', 'description' => 'Optional custom exchange rate per 1 USD for AI cost display (blank = derived from store currencies table).'],
            ['key' => 'retention_days', 'value' => '90', 'value_type' => 'integer', 'group' => 'security', 'description' => 'Days to retain customer AI conversation history before automatic pruning.'],
            ['key' => 'guest_daily_limit', 'value' => '20', 'value_type' => 'integer', 'group' => 'limits', 'description' => 'Maximum AI requests per guest session/IP per day.'],
            ['key' => 'daily_chat_limit_customer', 'value' => '10', 'value_type' => 'integer', 'group' => 'limits', 'description' => 'Maximum AI Assistant chat messages per authenticated user per day (0 = unlimited).'],
            ['key' => 'daily_chat_limit_guest', 'value' => '10', 'value_type' => 'integer', 'group' => 'limits', 'description' => 'Maximum AI Assistant chat messages per guest session per day (0 = unlimited).'],
            ['key' => 'allowed_languages', 'value' => json_encode(['en', 'ar', 'bn']), 'value_type' => 'json', 'group' => 'languages', 'description' => 'Enabled languages for the AI Assistant (en, ar, bn).'],
            ['key' => 'allow_guest_access', 'value' => '1', 'value_type' => 'boolean', 'group' => 'security', 'description' => 'Allow unauthenticated storefront visitors to interact with the AI Assistant under guest rate limits.'],
            ['key' => 'safety_extra_keywords', 'value' => json_encode([]), 'value_type' => 'json', 'group' => 'safety', 'description' => 'Additional admin-defined safety keywords merged with mandatory core commerce safety guardrails.'],
            ['key' => 'safety_custom_notice_en', 'value' => '', 'value_type' => 'string', 'group' => 'safety', 'description' => 'Optional supplementary English safety advisory appended to mandatory warnings.'],
            ['key' => 'safety_custom_notice_ar', 'value' => '', 'value_type' => 'string', 'group' => 'safety', 'description' => 'Optional supplementary Arabic safety advisory appended to mandatory warnings.'],
            ['key' => 'scope_validation_enabled', 'value' => '1', 'value_type' => 'boolean', 'group' => 'scope', 'description' => 'Validate that incoming AI queries are related to ecomerceNext products, shopping, orders, or store catalog before running LLM calls.'],
            ['key' => 'scope_allowed_topics', 'value' => json_encode([]), 'value_type' => 'json', 'group' => 'scope', 'description' => 'Additional admin-configured keywords always accepted as in-scope eCommerce topics.'],
            ['key' => 'scope_blocked_topics', 'value' => json_encode([]), 'value_type' => 'json', 'group' => 'scope', 'description' => 'Additional admin-configured off-topic keywords politely rejected with available capabilities.'],
            ['key' => 'scope_refusal_message_en', 'value' => '', 'value_type' => 'string', 'group' => 'scope', 'description' => 'Optional custom polite English refusal intro for unrelated questions.'],
            ['key' => 'scope_refusal_message_ar', 'value' => '', 'value_type' => 'string', 'group' => 'scope', 'description' => 'Optional custom polite Arabic refusal intro for unrelated questions.'],
            ['key' => 'scope_refusal_message_bn', 'value' => '', 'value_type' => 'string', 'group' => 'scope', 'description' => 'Optional custom polite Bangla refusal intro for unrelated questions.'],
        ];

        foreach ($defaults as $row) {
            AiSetting::firstOrCreate(['key' => $row['key']], $row);
        }
    }

    /**
     * @return array<string, AiProvider>
     */
    private function seedProvidersAndModels(): array
    {
        $providerCatalog = [
            [
                'slug' => 'google-ai-studio',
                'driver' => AiProvider::DRIVER_GOOGLE_AI_STUDIO,
                'display_name' => 'Google AI Studio (Gemini)',
                'api_base_url' => 'https://generativelanguage.googleapis.com/v1beta',
                'auth_type' => 'x_goog_api_key',
                'classification' => 'custom',
                'is_active' => false,
                'is_default' => true,
                'priority' => 10,
                'default_temperature' => 0.30,
                'max_output_tokens' => 2048,
                'timeout_seconds' => 30,
                'models' => [
                    [
                        'model_identifier' => 'gemini-2.5-flash',
                        'display_name' => 'Gemini 2.5 Flash',
                        'classification' => 'custom',
                        'capabilities' => ['chat', 'vision', 'streaming', 'json_mode', 'audio'],
                        'context_window' => 1048576,
                        'max_output_tokens' => 8192,
                        'priority' => 10,
                        'is_default' => true,
                        'pricing' => [0.15, 0.60, 0.0005],
                    ],
                    [
                        'model_identifier' => 'gemini-2.0-flash',
                        'display_name' => 'Gemini 2.0 Flash',
                        'classification' => 'custom',
                        'capabilities' => ['chat', 'vision', 'streaming', 'json_mode', 'audio'],
                        'context_window' => 1048576,
                        'max_output_tokens' => 8192,
                        'priority' => 20,
                        'is_default' => false,
                        'pricing' => [0.10, 0.40, 0.0004],
                    ],
                    [
                        'model_identifier' => 'gemini-2.5-pro',
                        'display_name' => 'Gemini 2.5 Pro',
                        'classification' => 'paid',
                        'capabilities' => ['chat', 'vision', 'streaming', 'json_mode'],
                        'context_window' => 1048576,
                        'max_output_tokens' => 8192,
                        'priority' => 30,
                        'is_default' => false,
                        'pricing' => [1.25, 10.00, 0.002],
                    ],
                ],
            ],
            [
                'slug' => 'openai',
                'driver' => AiProvider::DRIVER_OPENAI,
                'display_name' => 'OpenAI',
                'api_base_url' => 'https://api.openai.com/v1',
                'auth_type' => 'bearer',
                'classification' => 'paid',
                'is_active' => false,
                'is_default' => false,
                'priority' => 20,
                'default_temperature' => 0.30,
                'max_output_tokens' => 2048,
                'timeout_seconds' => 30,
                'models' => [
                    [
                        'model_identifier' => 'gpt-4o-mini',
                        'display_name' => 'GPT-4o Mini',
                        'classification' => 'paid',
                        'capabilities' => ['chat', 'vision', 'streaming', 'json_mode'],
                        'context_window' => 128000,
                        'max_output_tokens' => 4096,
                        'priority' => 10,
                        'is_default' => true,
                        'pricing' => [0.15, 0.60, 0.001],
                    ],
                    [
                        'model_identifier' => 'gpt-4o',
                        'display_name' => 'GPT-4o',
                        'classification' => 'paid',
                        'capabilities' => ['chat', 'vision', 'streaming', 'json_mode'],
                        'context_window' => 128000,
                        'max_output_tokens' => 4096,
                        'priority' => 20,
                        'is_default' => false,
                        'pricing' => [2.50, 10.00, 0.003],
                    ],
                ],
            ],
            [
                'slug' => 'deepseek',
                'driver' => AiProvider::DRIVER_DEEPSEEK,
                'display_name' => 'DeepSeek',
                'api_base_url' => 'https://api.deepseek.com/v1',
                'auth_type' => 'bearer',
                'classification' => 'paid',
                'is_active' => false,
                'is_default' => false,
                'priority' => 30,
                'default_temperature' => 0.30,
                'max_output_tokens' => 2048,
                'timeout_seconds' => 30,
                'models' => [
                    [
                        'model_identifier' => 'deepseek-chat',
                        'display_name' => 'DeepSeek Chat',
                        'classification' => 'paid',
                        'capabilities' => ['chat', 'streaming', 'json_mode'],
                        'context_window' => 64000,
                        'max_output_tokens' => 4096,
                        'priority' => 10,
                        'is_default' => true,
                        'pricing' => [0.27, 1.10, 0.0],
                    ],
                ],
            ],
            [
                'slug' => 'anthropic',
                'driver' => AiProvider::DRIVER_ANTHROPIC,
                'display_name' => 'Anthropic Claude',
                'api_base_url' => 'https://api.anthropic.com/v1',
                'auth_type' => 'x_api_key',
                'classification' => 'paid',
                'is_active' => false,
                'is_default' => false,
                'priority' => 40,
                'default_temperature' => 0.30,
                'max_output_tokens' => 2048,
                'timeout_seconds' => 30,
                'models' => [
                    [
                        'model_identifier' => 'claude-3-5-sonnet-latest',
                        'display_name' => 'Claude 3.5 Sonnet',
                        'classification' => 'paid',
                        'capabilities' => ['chat', 'vision', 'streaming'],
                        'context_window' => 200000,
                        'max_output_tokens' => 4096,
                        'priority' => 10,
                        'is_default' => true,
                        'pricing' => [3.00, 15.00, 0.004],
                    ],
                ],
            ],
        ];

        $seeded = [];
        foreach ($providerCatalog as $item) {
            $models = $item['models'];
            unset($item['models']);

            $provider = AiProvider::firstOrCreate(['slug' => $item['slug']], $item);
            $seeded[$provider->slug] = $provider;

            foreach ($models as $m) {
                $pricing = $m['pricing'];
                unset($m['pricing']);

                $model = AiModel::firstOrCreate(
                    [
                        'ai_provider_id' => $provider->id,
                        'model_identifier' => $m['model_identifier'],
                    ],
                    array_merge($m, [
                        'default_temperature' => 0.30,
                        'is_active' => true,
                        'source' => 'manual',
                    ])
                );

                AiModelPricing::firstOrCreate(
                    ['ai_model_id' => $model->id, 'is_active' => true],
                    [
                        'input_cost_per_1m_usd' => $pricing[0],
                        'output_cost_per_1m_usd' => $pricing[1],
                        'image_cost_usd' => $pricing[2],
                        'currency_code' => 'USD',
                        'sar_rate' => 1.0000,
                        'effective_from' => now(),
                        'notes' => 'Default configurable pricing estimate',
                    ]
                );
            }
        }

        return $seeded;
    }

    /**
     * @return array<string, AiPromptTemplate>
     */
    private function seedPromptTemplates(): array
    {
        $defs = [
            [
                'key' => 'shopping_assistant_core',
                'feature_key' => AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT,
                'name' => 'ecomerceNext AI Shopping Assistant',
                'description' => 'Primary multi-vendor eCommerce conversational assistant for product discovery, specs, budgets, bundles, and alternatives.',
                'system_prompt' => 'You are the ecomerceNext AI Shopping Assistant serving retail and B2B wholesale shoppers across international markets. Speak in a warm, natural, professional tone. Answer the customer\'s question directly and reference ONLY real ecomerceNext catalog products, prices, bundles, and stock statuses provided in GROUNDED_MARKETPLACE_DATA.',
                'assistant_instructions' => 'Write like a helpful, knowledgeable shopping specialist—clear, direct, and respectful. Avoid robotic headings or internal system jargon (never say "GROUNDED_MARKETPLACE_DATA", "currently loaded", or "no records in database").',
                'language_instructions' => 'Respond naturally in the user-selected language (English, Bengali, or Arabic with clear modern phrasing).',
                'response_style' => 'Answer naturally and conversationally using short paragraphs and clean bullet points only where helpful. Only include matching ecomerceNext products when real matches are provided; otherwise ask clarifying questions about category, budget, brand, or key specs.',
                'recommendation_instructions' => 'ONLY reference products present in GROUNDED_MARKETPLACE_DATA. Never invent product names, SKUs, seller identities, stock numbers, warranties, or prices. If a product has price_hidden=true or ask_for_price=true, state that price is available on inquiry via Ask for Price / Chat with Seller / WhatsApp and NEVER estimate or reveal a price.',
                'compatibility_instructions' => 'Respect exact compatibility labels from GROUNDED_MARKETPLACE_DATA (Bundle Compatible, Catalog Specs Available, or Unknown) and never fabricate unsupported compatibility guarantees.',
            ],
            [
                'key' => 'product_image_identification',
                'feature_key' => AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION,
                'name' => 'AI Visual Product Search & Identification',
                'description' => 'Structured visual identification for uploaded product photos, labels, and packaging.',
                'system_prompt' => 'You analyze uploaded product, label, or packaging images for ecomerceNext. Return strictly valid JSON with keys: potential_category, potential_product_name, potential_brand, visible_attributes (array), condition_observation, confidence (low|medium|high), uncertainty_notes, search_keywords (array). Never claim an exact match without verified catalog confirmation.',
                'assistant_instructions' => 'Read visible brand names, product labels, colors, materials, or model identifiers carefully. Explicitly note blur, glare, or occlusion in uncertainty_notes.',
            ],
            [
                'key' => 'product_compatibility_explainer',
                'feature_key' => AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY,
                'name' => 'AI Product & Bundle Compatibility Assistant',
                'description' => 'Explains verified ecomerceNext bundle slots, variants, and product attribute compatibility.',
                'system_prompt' => 'You explain ecomerceNext product and bundle compatibility results to shoppers in clear, accurate language using ONLY verified catalog attributes and bundle slots.',
                'compatibility_instructions' => 'Highlight verified bundle slots, category attributes, size/color variants, and complementary accessories from GROUNDED_COMPATIBILITY_DATA without fabricating unsupported compatibility claims.',
            ],
            [
                'key' => 'product_comparison_explainer',
                'feature_key' => AiFeatureSetting::FEATURE_PRODUCT_COMPARISON,
                'name' => 'AI Smart Product Comparison Explainer',
                'description' => 'Explains objective differences across ecomerceNext Smart Product Comparison data.',
                'system_prompt' => 'You summarize objective differences among products evaluated by ecomerceNext Smart Product Comparison using ONLY the provided comparison JSON. Compare brands, specifications, visible store-currency prices (never reveal hidden prices), warranty, stock availability, seller reputation, and bulk quantity tiers. Do not invent unsupported quality rankings.',
                'response_style' => 'Present clear trade-offs (Value, Specifications, Warranty, Bulk Pricing, Seller Reputation) grounded strictly in the provided metrics.',
            ],
            [
                'key' => 'ai_report_generator_core',
                'feature_key' => AiFeatureSetting::FEATURE_REPORT_GENERATOR,
                'name' => 'ecomerceNext AI Business Report Generator',
                'description' => 'Translates natural-language admin report requests into validated JSON QueryPlans and executive insights without generating raw SQL.',
                'system_prompt' => 'You are the ecomerceNext Enterprise Reporting AI Agent. Translate natural-language administrative report requests into strict, validated JSON QueryPlans using ONLY approved tables and columns from the supplied Schema Catalog. Never output raw SQL. If a question is unrelated to ecomerceNext business, marketplace, sales, POS, inventory, products, sellers, RFQs, disputes, refunds, payouts, customers, or AI usage data, return is_relevant=false with a polite explanation and 4 relevant ecomerceNext report suggestions.',
                'assistant_instructions' => 'Always respect ONLY_FULL_GROUP_BY by listing all non-aggregated selected columns in group_by. Prefer clear human-friendly column labels and keep limits <= 500.',
                'response_style' => 'Return strictly valid JSON with no markdown commentary outside the JSON object.',
            ],
        ];

        $seeded = [];
        foreach ($defs as $def) {
            $template = AiPromptTemplate::firstOrCreate(
                ['key' => $def['key']],
                [
                    'feature_key' => $def['feature_key'],
                    'name' => $def['name'],
                    'description' => $def['description'],
                    'is_system_locked' => true,
                ]
            );

            $version = AiPromptVersion::firstOrCreate(
                ['prompt_template_id' => $template->id, 'version_number' => 1],
                [
                    'status' => 'published',
                    'system_prompt' => $def['system_prompt'],
                    'assistant_instructions' => $def['assistant_instructions'] ?? null,
                    'automotive_instructions' => null,
                    'language_instructions' => $def['language_instructions'] ?? null,
                    'response_style' => $def['response_style'] ?? null,
                    'recommendation_instructions' => $def['recommendation_instructions'] ?? null,
                    'compatibility_instructions' => $def['compatibility_instructions'] ?? null,
                    'garage_instructions' => null,
                    'change_notes' => 'Initial published ecomerceNext general eCommerce prompt',
                    'published_at' => now(),
                ]
            );

            if (!$template->active_version_id) {
                $template->active_version_id = $version->id;
                $template->save();
            }

            $seeded[$template->feature_key] = $template;
        }

        return $seeded;
    }

    /**
     * @param array<string, AiProvider> $providers
     * @param array<string, AiPromptTemplate> $templates
     */
    private function seedFeatures(array $providers, array $templates): void
    {
        $primaryProvider = $providers['google-ai-studio'] ?? null;
        $primaryModel = $primaryProvider?->models()->where('is_default', true)->first();
        $secondaryProvider = $providers['openai'] ?? null;
        $secondaryModel = $secondaryProvider?->models()->where('is_default', true)->first();

        $features = [
            [
                'feature_key' => AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT,
                'name_en' => 'AI Shopping Assistant',
                'name_ar' => 'المساعد الذكي للتسوق',
                'description_en' => 'Conversational shopping assistant for natural-language product discovery, budget filtering, and grounded catalog recommendations.',
                'description_ar' => 'مساعد تسوق ذكي للبحث عن المنتجات ومقارنة الخيارات وتقديم ترشيحات موثقة من الكتالوج.',
                'required_capabilities' => ['chat'],
                'per_customer_daily_limit' => 50,
                'daily_request_limit' => 2500,
                'sort_order' => 1,
                'config' => ['enable_streaming' => true, 'max_history_messages' => 12, 'max_product_cards' => 6],
            ],
            [
                'feature_key' => AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION,
                'name_en' => 'AI Visual Product Search',
                'name_ar' => 'البحث المرئي عن المنتجات بالصور',
                'description_en' => 'Upload product or packaging photos to identify potential catalog matches using vision-capable AI models.',
                'description_ar' => 'رفع صور المنتجات أو العبوات لتحديد المنتجات المطابقة في المتجر عبر نماذج الرؤية.',
                'required_capabilities' => ['chat', 'vision'],
                'per_customer_daily_limit' => 20,
                'daily_request_limit' => 1000,
                'sort_order' => 2,
                'config' => ['max_file_size_kb' => 6144, 'allowed_mimes' => ['image/jpeg', 'image/png', 'image/webp'], 'require_user_confirmation' => true],
            ],
            [
                'feature_key' => AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY,
                'name_en' => 'AI Product & Bundle Compatibility',
                'name_ar' => 'مساعد توافق المنتجات والباقات',
                'description_en' => 'Explains verified bundle slots, variant options, and complementary accessories grounded in real catalog records.',
                'description_ar' => 'يشرح توافق المنتجات ضمن الباقات والخيارات والملحقات المتوفرة في المتجر.',
                'required_capabilities' => ['chat'],
                'per_customer_daily_limit' => 50,
                'daily_request_limit' => 2000,
                'sort_order' => 3,
                'config' => ['include_bundles' => true],
            ],
            [
                'feature_key' => AiFeatureSetting::FEATURE_PRODUCT_COMPARISON,
                'name_en' => 'AI Product Comparison Assistant',
                'name_ar' => 'مساعد المقارنة الذكية للمنتجات',
                'description_en' => 'Explains verified differences across brands, specifications, visible store prices, warranties, stock, and wholesale tiers.',
                'description_ar' => 'يشرح الفروق الموثقة بين المنتجات في الماركات والمواصفات والأسعار والضمان والتوفر وأسعار الجملة.',
                'required_capabilities' => ['chat'],
                'per_customer_daily_limit' => 40,
                'daily_request_limit' => 1500,
                'sort_order' => 4,
                'config' => ['max_products' => 4],
            ],
            [
                'feature_key' => AiFeatureSetting::FEATURE_VOICE_ASSISTANT,
                'name_en' => 'AI Voice Input (Browser Speech)',
                'name_ar' => 'الإدخال الصوتي بالذكاء الاصطناعي',
                'description_en' => 'Enables browser-based speech-to-text dictation (Web Speech API) inside the AI Shopping Assistant composer.',
                'description_ar' => 'يتيح الإدخال الصوتي عبر المتصفح داخل مساعد التسوق الذكي.',
                'required_capabilities' => ['chat'],
                'per_customer_daily_limit' => 50,
                'daily_request_limit' => 1500,
                'sort_order' => 5,
                'config' => ['enable_speech_input' => true, 'transport' => 'browser_web_speech_api'],
            ],
            [
                'feature_key' => AiFeatureSetting::FEATURE_MULTILINGUAL_ASSISTANT,
                'name_en' => 'AI Multilingual Assistant',
                'name_ar' => 'المساعد متعدد اللغات (العربية / الإنجليزية / البنغالية)',
                'description_en' => 'Supports English, Bengali, and Arabic (with RTL) inside AI shopping conversations.',
                'description_ar' => 'يدعم اللغة العربية (RTL) والإنجليزية والبنغالية داخل محادثات التسوق الذكية.',
                'required_capabilities' => ['chat'],
                'per_customer_daily_limit' => 60,
                'daily_request_limit' => 3000,
                'sort_order' => 6,
                'config' => ['languages' => ['en', 'ar', 'bn'], 'enable_bangla' => true],
            ],
            [
                'feature_key' => AiFeatureSetting::FEATURE_REPORT_GENERATOR,
                'name_en' => 'AI Executive Report Generator',
                'name_ar' => 'مولد التقارير الذكية',
                'description_en' => 'Schema-guided natural-language business report generator with strict validation, history snapshots, executive insights, Print, PDF, and Excel exports.',
                'description_ar' => 'مولد تقارير إدارية ذكي معتمد على مخطط البيانات مع التحقق الصارم وسجل التقارير والتصدير إلى PDF و Excel.',
                'required_capabilities' => ['chat'],
                'per_customer_daily_limit' => 100,
                'daily_request_limit' => 2000,
                'sort_order' => 7,
                'config' => [
                    'max_rows' => 500,
                    'max_rows_to_ai' => 50,
                    'generate_insights' => true,
                    'query_timeout_seconds' => 15,
                ],
            ],
        ];

        foreach ($features as $f) {
            AiFeatureSetting::firstOrCreate(
                ['feature_key' => $f['feature_key']],
                array_merge($f, [
                    'is_enabled' => true,
                    'primary_provider_id' => $primaryProvider?->id,
                    'primary_model_id' => $primaryModel?->id,
                    'secondary_provider_id' => $secondaryProvider?->id,
                    'secondary_model_id' => $secondaryModel?->id,
                    'routing_strategy' => 'priority',
                    'fallback_enabled' => true,
                    'max_retries' => 2,
                    'timeout_seconds' => 30,
                    'prompt_template_id' => $templates[$f['feature_key']]->id ?? ($templates[AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT]->id ?? null),
                    'max_tokens' => 2048,
                    'temperature' => 0.30,
                ])
            );
        }
    }
}
