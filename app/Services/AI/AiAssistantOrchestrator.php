<?php

namespace App\Services\AI;

use App\Models\AI\AiConversation;
use App\Models\AI\AiConversationMessage;
use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiRecommendationRecord;
use App\Models\Product;
use App\Models\User;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AI\Tools\AiCatalogToolService;
use App\Services\AI\Tools\AiCompatibilityToolService;
use Illuminate\Support\Str;

class AiAssistantOrchestrator
{
    public function __construct(
        private readonly AiConfigService $config,
        private readonly AiGatewayService $gateway,
        private readonly AiQuotaService $quota,
        private readonly CommerceSafetyService $safety,
        private readonly AiDomainScopeService $domainScope,
        private readonly PromptInjectionGuard $injectionGuard,
        private readonly PromptManagementService $prompts,
        private readonly AiCompatibilityToolService $compatibilityTool,
        private readonly AiCatalogToolService $catalogTool,
    ) {}

    public function createConversation(array $data, ?User $user, ?string $guestTokenHash): AiConversation
    {
        $retentionDays = max(1, (int) ($this->config->getSetting('retention_days', 90) ?: 90));
        $language = $this->normalizeLanguage((string) ($data['language'] ?? 'en'));
        $shoppingCtx = $this->compatibilityTool->resolveShoppingContext($data, $user);

        $context = [
            'shopping' => $shoppingCtx,
            'city' => !empty($data['city']) ? trim((string) $data['city']) : null,
            'focus_product_id' => !empty($data['product_id']) ? (int) $data['product_id'] : null,
        ];

        return AiConversation::create([
            'uuid' => (string) Str::uuid(),
            'user_id' => $user?->id,
            'guest_token_hash' => $user ? null : $guestTokenHash,
            'title' => !empty($data['title']) ? Str::limit(trim((string) $data['title']), 120) : null,
            'language' => $language,
            'entry_source' => (string) ($data['entry_source'] ?? 'assistant_page'),
            'context_json' => $context,
            'message_count' => 0,
            'last_message_at' => now(),
            'expires_at' => now()->addDays($retentionDays),
        ]);
    }

    public function findOwnedConversation(string $uuid, ?User $user, ?string $guestTokenHash): AiConversation
    {
        $conversation = AiConversation::where('uuid', $uuid)->firstOrFail();

        if ($conversation->expires_at && $conversation->expires_at->isPast()) {
            throw new AiProviderException(
                'This AI conversation session has expired. Please start a new chat.',
                AiProviderException::CAT_AUTH,
                403,
                false,
                null,
                $user ? 'session_expired' : 'guest_token_expired',
                'start_new_session',
                'new_session'
            );
        }

        if ($user) {
            if ((int) $conversation->user_id !== (int) $user->id) {
                throw new AiProviderException(
                    'This AI conversation belongs to a different session. Please start a new chat.',
                    AiProviderException::CAT_AUTH,
                    403,
                    false,
                    null,
                    'guest_token_expired',
                    'start_new_session',
                    'new_session'
                );
            }
        } else {
            if ($conversation->user_id !== null) {
                throw new AiProviderException(
                    'Your sign-in session expired. Please sign in again to access this conversation.',
                    AiProviderException::CAT_AUTH,
                    401,
                    false,
                    null,
                    'session_expired',
                    'sign_in_again',
                    'sign_in'
                );
            }
            if (!$guestTokenHash || !hash_equals((string) $conversation->guest_token_hash, $guestTokenHash)) {
                throw new AiProviderException(
                    'Your guest AI session token expired or does not match. Start a new chat or sign in to continue.',
                    AiProviderException::CAT_AUTH,
                    403,
                    false,
                    null,
                    'guest_token_expired',
                    'start_new_session',
                    'new_session'
                );
            }
        }

        return $conversation;
    }

    /**
     * Handle a shopper message with safety guardrails, budget & catalog grounding, and optional SSE streaming.
     */
    public function sendMessage(
        AiConversation $conversation,
        string $rawMessage,
        array $options = [],
        ?User $user = null,
        ?string $guestTokenHash = null,
        ?string $ipHash = null,
        ?callable $onStreamChunk = null
    ): array {
        $this->quota->assertDailyChatLimit($user, $guestTokenHash);

        $language = $this->normalizeLanguage((string) ($options['language'] ?? $conversation->language ?: 'en'));
        $inspection = $this->injectionGuard->inspectAndSanitize($rawMessage);
        $cleanMessage = $inspection['sanitized'];

        $ctx = is_array($conversation->context_json) ? $conversation->context_json : [];
        $budget = $this->extractBudgetRange($cleanMessage);
        $shoppingCtx = $this->compatibilityTool->resolveShoppingContext(array_merge(
            (array) ($ctx['shopping'] ?? []),
            array_filter([
                'category' => $options['category'] ?? null,
                'brand' => $options['brand'] ?? null,
                'min_price' => $options['min_price'] ?? $budget['min_price'],
                'max_price' => $options['max_price'] ?? $budget['max_price'],
            ], fn ($v) => $v !== null && $v !== '')
        ), $user);

        $city = !empty($options['city']) ? trim((string) $options['city']) : ($ctx['city'] ?? null);
        $focusProductId = !empty($options['product_id'])
            ? (int) $options['product_id']
            : (!empty($ctx['focus_product_id']) ? (int) $ctx['focus_product_id'] : null);

        $ctx = [
            'shopping' => $shoppingCtx,
            'city' => $city,
            'focus_product_id' => $focusProductId,
        ];

        $conversation->language = $language;
        $conversation->context_json = $ctx;
        if (!$conversation->title) {
            $conversation->title = Str::limit($cleanMessage, 90);
        }
        $conversation->save();

        $userMessage = AiConversationMessage::create([
            'conversation_id' => $conversation->id,
            'role' => 'user',
            'content' => $cleanMessage,
            'language' => $language,
            'status' => 'completed',
        ]);

        $safetyEval = $this->safety->evaluate($cleanMessage, $language);
        if ($safetyEval['triggered']) {
            $this->safety->logSafetyEvent(
                evaluation: $safetyEval,
                excerpt: $cleanMessage,
                conversationId: $conversation->id,
                messageId: $userMessage->id,
                user: $user,
                ipHash: $ipHash
            );
        }

        $scopeEval = $this->domainScope->evaluate($cleanMessage, $language, [
            'safety_triggered' => $safetyEval['triggered'],
            'explicit_product_id' => $focusProductId,
            'has_budget' => $budget['min_price'] !== null || $budget['max_price'] !== null,
            'has_recent_context' => $conversation->messages()->count() > 1,
        ]);

        if ($scopeEval['skip_llm'] && $scopeEval['reply'] !== null) {
            $structuredPayload = [
                'scope_status' => $scopeEval['status'],
                'scope_reason' => $scopeEval['reason'],
                'available_capabilities' => $scopeEval['available_capabilities'],
                'shopping_context' => $shoppingCtx,
                'city' => $city,
                'products' => [],
                'compare_url' => null,
                'compare_product_ids' => [],
                'follow_up_prompts' => $scopeEval['follow_up_prompts'],
                'injection_guarded' => $inspection['injection_detected'],
                'token_truncated' => false,
                'token_notice' => null,
            ];

            if ($onStreamChunk) {
                $onStreamChunk($scopeEval['reply']);
            }

            $assistantMessage = AiConversationMessage::create([
                'conversation_id' => $conversation->id,
                'role' => 'assistant',
                'content' => $scopeEval['reply'],
                'language' => $language,
                'structured_payload_json' => $structuredPayload,
                'safety_payload_json' => $safetyEval['triggered'] ? $safetyEval : null,
                'provider_slug' => 'local_scope_guard',
                'model_identifier' => 'deterministic',
                'input_tokens' => 0,
                'output_tokens' => 0,
                'latency_ms' => 1,
                'status' => 'completed',
            ]);

            $conversation->update([
                'message_count' => $conversation->messages()->count(),
                'last_message_at' => now(),
            ]);

            return [
                'conversation' => $conversation->fresh(),
                'user_message' => $userMessage,
                'assistant_message' => $assistantMessage,
                'safety' => $safetyEval,
                'structured' => $structuredPayload,
                'meta' => [
                    'provider_slug' => 'local_scope_guard',
                    'model_identifier' => 'deterministic',
                    'was_fallback' => false,
                    'attempt_number' => 1,
                    'duration_ms' => 1,
                    'usage' => ['input_tokens' => 0, 'output_tokens' => 0, 'total_tokens' => 0],
                ],
            ];
        }

        $groundedProducts = [];
        if ($scopeEval['needs_products'] && $this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT)) {
            $searchTerms = $this->extractSearchTerms($cleanMessage);
            $groundedProducts = $this->catalogTool->searchGroundedProducts(
                searchTerms: $searchTerms,
                filters: $shoppingCtx,
                user: $user,
                limit: 6,
                focusProductId: $focusProductId
            );
        }

        $history = $conversation->messages()
            ->where('id', '<', $userMessage->id)
            ->orderByDesc('id')
            ->limit(8)
            ->get()
            ->reverse()
            ->map(fn (AiConversationMessage $m) => [
                'role' => $m->role === 'assistant' ? 'assistant' : 'user',
                'content' => Str::limit((string) $m->content, 1200),
            ])
            ->values()
            ->all();

        $history[] = [
            'role' => 'user',
            'content' => $this->injectionGuard->wrapUntrusted('CUSTOMER_MESSAGE', $cleanMessage),
        ];

        $currencyCode = function_exists('base_currency_code') ? base_currency_code() : 'BDT';
        $groundedData = [
            'currency' => $currencyCode,
            'shopping_filters' => $shoppingCtx,
            'matched_catalog_products' => $this->catalogTool->toPromptContext($groundedProducts),
        ];

        $feature = $this->config->getFeature(AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT);
        $systemPrompt = $this->prompts->buildSystemPrompt(
            template: $feature?->promptTemplate,
            language: $language,
            safetyEvaluation: $safetyEval,
            groundedData: $groundedData
        );

        $maxTokens = max(400, (int) ($feature?->max_tokens ?: 1400));
        $temperature = (float) ($feature?->temperature ?? 0.3);

        $requestDto = new AiRequest(
            systemPrompt: $systemPrompt,
            messages: $history,
            temperature: $temperature,
            maxOutputTokens: $maxTokens,
        );

        $contextPayload = [
            'user' => $user,
            'guest_token_hash' => $guestTokenHash,
            'ip_hash' => $ipHash,
            'conversation_id' => $conversation->id,
        ];

        $response = $onStreamChunk
            ? $this->gateway->executeStream(AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT, $requestDto, $contextPayload, $onStreamChunk)
            : $this->gateway->execute(AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT, $requestDto, $contextPayload);

        $tokenTruncated = in_array(strtolower((string) ($response->finishReason ?? '')), ['length', 'max_tokens'], true);
        $tokenNotice = $tokenTruncated ? match ($language) {
            'ar' => 'وصل الرد إلى الحد الأقصى للطول. اطلب تفاصيل إضافية أو اكتب "أكمل" للمزيد.',
            'bn' => 'উত্তরটি সর্বোচ্চ দৈর্ঘ্যে পৌঁছেছে। আরও বিস্তারিত জানতে প্রশ্ন করুন।',
            default => 'This response reached the maximum output length. Ask a follow-up for more details.',
        } : null;

        $canCompare = $this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_COMPARISON);
        $compareIds = $canCompare ? array_slice(array_column($groundedProducts, 'id'), 0, 4) : [];

        $structuredPayload = [
            'scope_status' => AiDomainScopeService::STATUS_IN_SCOPE,
            'scope_reason' => $scopeEval['reason'],
            'available_capabilities' => [],
            'shopping_context' => $shoppingCtx,
            'city' => $city,
            'products' => $groundedProducts,
            'compare_url' => count($compareIds) >= 2 ? ('/compare?ids=' . implode(',', $compareIds)) : null,
            'compare_product_ids' => $compareIds,
            'follow_up_prompts' => $this->buildFollowUpPrompts($groundedProducts, $language),
            'injection_guarded' => $inspection['injection_detected'],
            'token_truncated' => $tokenTruncated,
            'token_notice' => $tokenNotice,
        ];

        $assistantMessage = AiConversationMessage::create([
            'conversation_id' => $conversation->id,
            'role' => 'assistant',
            'content' => $response->content,
            'language' => $language,
            'structured_payload_json' => $structuredPayload,
            'safety_payload_json' => $safetyEval['triggered'] ? $safetyEval : null,
            'provider_slug' => $response->providerSlug,
            'model_identifier' => $response->modelIdentifier,
            'input_tokens' => $response->usage->inputTokens,
            'output_tokens' => $response->usage->outputTokens,
            'latency_ms' => $response->durationMs,
            'status' => 'completed',
        ]);

        $conversation->update([
            'message_count' => $conversation->messages()->count(),
            'last_message_at' => now(),
        ]);

        foreach ($groundedProducts as $prod) {
            AiRecommendationRecord::create([
                'conversation_id' => $conversation->id,
                'message_id' => $assistantMessage->id,
                'user_id' => $user?->id,
                'entity_type' => 'product',
                'product_id' => $prod['id'],
                'fitment_status' => $prod['compatibility']['status'] ?? 'unknown',
                'price_hidden' => (bool) ($prod['price_hidden'] ?? false),
                'reason' => $prod['compatibility']['reason'] ?? null,
                'created_at' => now(),
            ]);
        }

        return [
            'conversation' => $conversation->fresh(),
            'user_message' => $userMessage,
            'assistant_message' => $assistantMessage,
            'safety' => $safetyEval,
            'structured' => $structuredPayload,
            'meta' => [
                'provider_slug' => $response->providerSlug,
                'model_identifier' => $response->modelIdentifier,
                'was_fallback' => $response->wasFallback,
                'attempt_number' => $response->attemptNumber,
                'duration_ms' => $response->durationMs,
                'usage' => [
                    'input_tokens' => $response->usage->inputTokens,
                    'output_tokens' => $response->usage->outputTokens,
                    'total_tokens' => $response->usage->totalTokens,
                ],
            ],
        ];
    }

    /**
     * Explain bundle, category, and attribute compatibility for a published product using real catalog data.
     */
    public function explainProductCompatibility(
        Product $product,
        array $contextInput,
        string $language = 'en',
        ?User $user = null,
        ?string $guestTokenHash = null,
        ?string $ipHash = null
    ): array {
        $shoppingCtx = $this->compatibilityTool->resolveShoppingContext($contextInput, $user);
        $compatibility = $this->compatibilityTool->evaluateProductCompatibility($product, $shoppingCtx);
        $complementary = $this->compatibilityTool->findComplementaryProducts($product, 4);
        $groundedProduct = $this->catalogTool->formatGroundedProduct($product, $shoppingCtx);

        $feature = $this->config->getFeature(AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY);
        $systemPrompt = $this->prompts->buildSystemPrompt(
            template: $feature?->promptTemplate,
            language: $language,
            safetyEvaluation: [],
            groundedData: [
                'product' => $this->catalogTool->toPromptContext([$groundedProduct])[0] ?? [],
                'compatibility' => $compatibility,
                'complementary_products' => $complementary,
            ]
        );

        $response = $this->gateway->execute(
            featureKey: AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY,
            request: new AiRequest(
                systemPrompt: $systemPrompt,
                messages: [[
                    'role' => 'user',
                    'content' => 'Explain the bundle, attribute, and complementary product compatibility for this item clearly using only verified catalog facts.',
                ]],
                temperature: 0.2,
                maxOutputTokens: 700,
            ),
            context: [
                'user' => $user,
                'guest_token_hash' => $guestTokenHash,
                'ip_hash' => $ipHash,
            ]
        );

        return [
            'product' => $groundedProduct,
            'compatibility' => $compatibility,
            'complementary_products' => $complementary,
            'explanation' => $response->content,
            'provider_slug' => $response->providerSlug,
            'model_identifier' => $response->modelIdentifier,
            'duration_ms' => $response->durationMs,
        ];
    }

    private function normalizeLanguage(string $raw): string
    {
        $code = strtolower(trim($raw));
        if ($code === 'sa' || str_starts_with($code, 'ar')) {
            return $this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_MULTILINGUAL_ASSISTANT) ? 'ar' : 'en';
        }
        if ($code === 'bd' || $code === 'bn' || str_starts_with($code, 'bn')) {
            $allowed = (array) $this->config->getSetting('allowed_languages', ['en', 'ar', 'bn']);
            if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_MULTILINGUAL_ASSISTANT) && in_array('bn', $allowed, true)) {
                return 'bn';
            }
            return 'en';
        }

        return 'en';
    }

    /**
     * Extract optional min/max budget constraints from natural-language shopping prompts.
     *
     * @return array{min_price: ?float, max_price: ?float}
     */
    private function extractBudgetRange(string $text): array
    {
        $minPrice = null;
        $maxPrice = null;
        $normalized = str_replace(',', '', $text);

        if (preg_match('/\b(?:under|below|less\s+than|max|up\s+to|within)\s*[^\d]{0,4}(\d+(?:\.\d{1,2})?)/iu', $normalized, $m)) {
            $maxPrice = (float) $m[1];
        }
        if (preg_match('/\b(?:over|above|at\s+least|min|from)\s*[^\d]{0,4}(\d+(?:\.\d{1,2})?)/iu', $normalized, $m)) {
            $minPrice = (float) $m[1];
        }
        if (preg_match('/(\d+(?:\.\d{1,2})?)\s*(?:টাকার?\s*নিচে|নিচে)/u', $normalized, $m)) {
            $maxPrice = (float) $m[1];
        }

        return ['min_price' => $minPrice, 'max_price' => $maxPrice];
    }

    /**
     * @return array<int, string>
     */
    private function extractSearchTerms(string $text): array
    {
        $lower = mb_strtolower($text);
        $stopWords = [
            'what', 'which', 'need', 'want', 'have', 'with', 'from', 'that', 'this', 'your',
            'please', 'help', 'show', 'find', 'give', 'best', 'good', 'under', 'below', 'above',
            'price', 'budget', 'recommend', 'suggest', 'compare', 'product', 'products', 'item', 'items',
        ];

        $terms = [];
        $words = preg_split('/[^\p{L}\p{N}\-]+/u', $lower) ?: [];
        foreach ($words as $w) {
            if (mb_strlen($w) >= 3 && !in_array($w, $stopWords, true) && !preg_match('/^\d+$/', $w)) {
                $terms[] = $w;
            }
        }

        return array_values(array_unique(array_slice($terms, 0, 8)));
    }

    /**
     * @return array<int, string>
     */
    private function buildFollowUpPrompts(array $products, string $language): array
    {
        $canCompare = $this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_COMPARISON);
        $canCompat = $this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY);

        if ($language === 'ar') {
            $list = [];
            if ($canCompare && count($products) >= 2) {
                $list[] = 'قارن بين هذه المنتجات من حيث السعر والضمان والتوفر';
            }
            if ($canCompat) {
                $list[] = 'هل توجد باقات أو ملحقات متوافقة مع هذه المنتجات؟';
            }
            $list[] = 'أظهر لي بدائل أخرى متوفرة ضمن ميزانيتي';
            return array_slice($list, 0, 3);
        }

        if ($language === 'bn') {
            $list = [];
            if ($canCompare && count($products) >= 2) {
                $list[] = 'এই পণ্যগুলোর দাম, ওয়ারেন্টি ও ফিচার তুলনা করুন';
            }
            if ($canCompat) {
                $list[] = 'এই পণ্যের সাথে মানানসই বান্ডেল বা এক্সেসরিজ দেখান';
            }
            $list[] = 'আমার বাজেটের মধ্যে আরও বিকল্প পণ্য দেখান';
            return array_slice($list, 0, 3);
        }

        $list = [];
        if ($canCompare && count($products) >= 2) {
            $list[] = 'Compare these recommended products on price, warranty, and stock';
        }
        if ($canCompat) {
            $list[] = 'Show verified bundles or complementary accessories';
        }
        $list[] = 'Show more in-stock alternatives within my budget';

        return array_slice($list, 0, 3);
    }
}
