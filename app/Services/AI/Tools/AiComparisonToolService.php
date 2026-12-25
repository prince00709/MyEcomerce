<?php

namespace App\Services\AI\Tools;

use App\Models\AI\AiFeatureSetting;
use App\Models\Product;
use App\Models\User;
use App\Services\AI\AiConfigService;
use App\Services\AI\AiGatewayService;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AI\PromptManagementService;

class AiComparisonToolService
{
    public function __construct(
        private readonly AiConfigService $config,
        private readonly AiGatewayService $gateway,
        private readonly PromptManagementService $prompts,
    ) {}

    /**
     * Evaluate published products and generate an objective, grounded AI comparison explanation.
     *
     * @param array<int, int> $productIds
     */
    public function explainComparison(
        array $productIds,
        array $options = [],
        ?User $user = null,
        string $language = 'en',
        ?string $guestTokenHash = null,
        ?string $ipHash = null
    ): array {
        $ids = array_values(array_unique(array_filter(array_map('intval', $productIds))));
        $products = Product::with(['brand', 'main_category', 'user.shop', 'warranty'])
            ->whereIn('id', $ids)
            ->where('published', 1)
            ->where('approved', 1)
            ->get();

        if ($products->count() < 2) {
            abort(422, 'Select at least 2 valid published SpareGate products to run AI comparison explanation.');
        }

        $sanitizedProducts = $products->map(function (Product $p) {
            $price = round((float) $p->unit_price, 2);
            return [
                'id' => $p->id,
                'name' => $p->name,
                'brand' => $p->brand?->name,
                'oem_number' => $p->oem_number ?? null,
                'part_number' => $p->part_number ?? null,
                'part_type' => $p->part_type ?? null,
                'condition' => $p->part_condition ?? 'new',
                'price_hidden' => false,
                'public_unit_price_sar' => $price,
                'stock_status' => ((int) ($p->current_stock ?? 0)) > 0 ? 'in_stock' : 'out_of_stock',
                'warranty' => $p->warranty_text ?? ($p->warranty?->getTranslation('text') ?? null),
                'seller' => $p->user?->shop?->name ?? 'SpareGate Auto Parts',
            ];
        })->values()->all();

        $grounded = [
            'compared_products' => $sanitizedProducts,
            'priority' => $options['priority'] ?? 'best_value',
        ];

        $feature = $this->config->getFeature(AiFeatureSetting::FEATURE_PRODUCT_COMPARISON);
        $systemPrompt = $this->prompts->buildSystemPrompt(
            template: $feature?->promptTemplate,
            language: $language,
            safetyEvaluation: [],
            groundedData: $grounded
        );

        $userPrompt = 'Compare these SpareGate products objectively across brand, OEM references, specifications, visible SAR prices, stock availability, and warranty. Highlight clear differences without inventing unsupported quality rankings.';

        $response = $this->gateway->execute(
            featureKey: AiFeatureSetting::FEATURE_PRODUCT_COMPARISON,
            request: new AiRequest(
                systemPrompt: $systemPrompt,
                messages: [['role' => 'user', 'content' => $userPrompt]],
                temperature: 0.2,
                maxOutputTokens: 1400,
            ),
            context: [
                'user' => $user,
                'guest_token_hash' => $guestTokenHash,
                'ip_hash' => $ipHash,
            ]
        );

        return [
            'explanation' => $response->content,
            'provider_slug' => $response->providerSlug,
            'model_identifier' => $response->modelIdentifier,
            'was_fallback' => $response->wasFallback,
            'usage' => [
                'input_tokens' => $response->usage->inputTokens,
                'output_tokens' => $response->usage->outputTokens,
                'total_tokens' => $response->usage->totalTokens,
            ],
            'duration_ms' => $response->durationMs,
            'comparison_url' => '/compare?ids=' . implode(',', $products->pluck('id')->all()),
            'evaluated_count' => $products->count(),
        ];
    }
}
