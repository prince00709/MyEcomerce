<?php

namespace App\Services\AI\Tools;

use App\Models\AI\AiFeatureSetting;
use App\Models\User;
use App\Services\AI\AiConfigService;
use App\Services\AI\AiGatewayService;
use App\Services\AI\CommerceSafetyService;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AI\PromptInjectionGuard;
use App\Services\AI\PromptManagementService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AiImageIdentificationService
{
    private const ALLOWED_MIMES = [
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    public function __construct(
        private readonly AiConfigService $config,
        private readonly AiGatewayService $gateway,
        private readonly PromptManagementService $prompts,
        private readonly PromptInjectionGuard $injectionGuard,
        private readonly CommerceSafetyService $safety,
        private readonly AiCatalogToolService $catalogTool,
    ) {}

    /**
     * Validate an uploaded product image, run vision identification ONLY on a vision-capable model,
     * cross-check real catalog matches, and return an honest confirmation payload.
     */
    public function identify(
        UploadedFile $file,
        ?string $customerNote = null,
        array $filters = [],
        string $language = 'en',
        ?User $user = null,
        ?string $guestTokenHash = null,
        ?string $ipHash = null,
        ?int $conversationId = null
    ): array {
        $feature = $this->config->getFeature(AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION);
        $maxKb = (int) data_get($feature?->config, 'max_file_size_kb', 6144);

        if (!$file->isValid()) {
            abort(422, 'Uploaded image file is invalid or corrupted.');
        }

        if (($file->getSize() ?: 0) > ($maxKb * 1024)) {
            abort(422, 'Image exceeds maximum allowed size of ' . round($maxKb / 1024, 1) . ' MB.');
        }

        $realMime = (string) ($file->getMimeType() ?: '');
        if (!in_array($realMime, self::ALLOWED_MIMES, true)) {
            abort(422, 'Only JPEG, PNG, and WebP images are accepted for AI visual product search.');
        }

        $imageInfo = @getimagesize($file->getRealPath());
        if ($imageInfo === false) {
            abort(422, 'Uploaded file failed image signature verification.');
        }

        $ext = match ($realMime) {
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => 'jpg',
        };
        $storedPath = 'ai-uploads/' . date('Y/m') . '/' . Str::uuid() . '.' . $ext;
        $rawBytes = file_get_contents($file->getRealPath());
        if ($rawBytes === false) {
            abort(422, 'Could not read uploaded image.');
        }

        Storage::disk('local')->put($storedPath, $rawBytes);
        $base64 = base64_encode($rawBytes);

        $safeNote = $customerNote ? $this->injectionGuard->inspectAndSanitize($customerNote)['sanitized'] : '';
        $safetyEval = $safeNote !== '' ? $this->safety->evaluate($safeNote, $language) : $this->safety->evaluate('', $language);

        $systemPrompt = $this->prompts->buildSystemPrompt(
            template: $feature?->promptTemplate,
            language: $language,
            safetyEvaluation: $safetyEval
        );

        $userPrompt = "Analyze this uploaded product image (item, packaging, label, or style).\n"
            . "Return STRICT JSON with keys:\n"
            . "- potential_category (string)\n"
            . "- potential_product_name (string)\n"
            . "- potential_brand (string or null)\n"
            . "- visible_attributes (array of concise strings such as color, material, size, style)\n"
            . "- condition_observation (string)\n"
            . "- confidence (\"low\" | \"medium\" | \"high\")\n"
            . "- uncertainty_notes (string)\n"
            . "- search_keywords (array of 2-5 concise English catalog search keywords)\n"
            . "Never claim an exact match when visual evidence is uncertain.";

        if ($safeNote !== '') {
            $userPrompt .= "\n\nCustomer note:\n" . $this->injectionGuard->wrapUntrusted('CUSTOMER_NOTE', $safeNote);
        }

        $response = $this->gateway->execute(
            featureKey: AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION,
            request: new AiRequest(
                systemPrompt: $systemPrompt,
                messages: [[
                    'role' => 'user',
                    'content' => $userPrompt,
                    'images' => [[
                        'mime_type' => $realMime,
                        'base64' => $base64,
                    ]],
                ]],
                temperature: 0.2,
                maxOutputTokens: 1024,
                jsonMode: true,
                requiredCapabilities: ['chat', 'vision'],
            ),
            context: [
                'user' => $user,
                'guest_token_hash' => $guestTokenHash,
                'ip_hash' => $ipHash,
                'conversation_id' => $conversationId,
            ]
        );

        $parsed = $this->parseJsonOutput($response->content);

        $obsText = implode(' ', array_filter([
            $safeNote,
            (string) ($parsed['potential_category'] ?? ''),
            (string) ($parsed['potential_product_name'] ?? ''),
            (string) ($parsed['condition_observation'] ?? ''),
        ]));
        $combinedSafety = $this->safety->evaluate($obsText, $language);

        $searchTerms = array_values(array_unique(array_filter(array_merge(
            (array) ($parsed['search_keywords'] ?? []),
            (array) ($parsed['visible_attributes'] ?? []),
            array_filter([
                (string) ($parsed['potential_product_name'] ?? ''),
                (string) ($parsed['potential_category'] ?? ''),
                (string) ($parsed['potential_brand'] ?? ''),
            ])
        ))));

        $matches = $this->catalogTool->searchGroundedProducts($searchTerms, $filters, $user, 5);

        $verificationStatus = !empty($matches) ? 'potential_catalog_match' : 'unverified_visual_estimate';
        $productName = (string) ($parsed['potential_product_name'] ?? 'Product Item');
        $category = (string) ($parsed['potential_category'] ?? 'General Product');

        return [
            'attachment' => [
                'path' => $storedPath,
                'mime_type' => $realMime,
                'size_bytes' => (int) $file->getSize(),
                'original_name' => Str::limit($file->getClientOriginalName(), 120, ''),
            ],
            'identification' => [
                'potential_category' => $category,
                'potential_product_name' => $productName,
                'potential_part_name' => $productName,
                'potential_brand' => $parsed['potential_brand'] ?? null,
                'potential_manufacturer' => $parsed['potential_brand'] ?? null,
                'visible_attributes' => array_values((array) ($parsed['visible_attributes'] ?? [])),
                'condition_observation' => $parsed['condition_observation'] ?? null,
                'confidence' => in_array($parsed['confidence'] ?? '', ['low', 'medium', 'high'], true)
                    ? $parsed['confidence']
                    : 'low',
                'uncertainty_notes' => $parsed['uncertainty_notes']
                    ?? 'Visual search results are estimates based on image features; verify specifications before purchasing.',
                'verification_status' => $verificationStatus,
                'requires_user_confirmation' => true,
            ],
            'matching_products' => $matches,
            'safety' => $combinedSafety,
            'provider_slug' => $response->providerSlug,
            'model_identifier' => $response->modelIdentifier,
            'usage' => [
                'input_tokens' => $response->usage->inputTokens,
                'output_tokens' => $response->usage->outputTokens,
                'total_tokens' => $response->usage->totalTokens,
            ],
            'duration_ms' => $response->durationMs,
        ];
    }

    private function parseJsonOutput(string $raw): array
    {
        $clean = trim($raw);
        if (preg_match('/```(?:json)?\s*(\{[\s\S]*\})\s*```/i', $clean, $m)) {
            $clean = $m[1];
        }
        $decoded = json_decode($clean, true);
        if (is_array($decoded)) {
            return $decoded;
        }

        if (preg_match('/\{[\s\S]*\}/', $clean, $m)) {
            $decoded = json_decode($m[0], true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        return [
            'potential_category' => 'General Product',
            'potential_product_name' => 'Visual Estimate',
            'potential_brand' => null,
            'visible_attributes' => [],
            'condition_observation' => Str::limit($clean, 240),
            'confidence' => 'low',
            'uncertainty_notes' => 'Structured JSON could not be parsed cleanly from model output; please verify manually.',
            'search_keywords' => [],
        ];
    }
}
