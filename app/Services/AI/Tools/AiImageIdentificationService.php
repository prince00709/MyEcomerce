<?php

namespace App\Services\AI\Tools;

use App\Models\AI\AiFeatureSetting;
use App\Models\User;
use App\Services\AI\AiConfigService;
use App\Services\AI\AiGatewayService;
use App\Services\AI\AutomotiveSafetyService;
use App\Services\AI\DTOs\AiProviderException;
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
        private readonly AutomotiveSafetyService $safety,
        private readonly AiCatalogToolService $catalogTool,
    ) {}

    /**
     * Validate an uploaded part image, run vision identification ONLY on a vision-capable model,
     * cross-check real ecomerceNext catalog matches, and return a confirmation payload.
     */
    public function identify(
        UploadedFile $file,
        ?string $customerNote = null,
        array $vehicleContext = [],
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
            abort(422, "Image exceeds maximum allowed size of " . round($maxKb / 1024, 1) . ' MB.');
        }

        $realMime = (string) ($file->getMimeType() ?: '');
        if (!in_array($realMime, self::ALLOWED_MIMES, true)) {
            abort(422, 'Only JPEG, PNG, and WebP images are accepted for AI part identification.');
        }

        // Verify actual image header bytes (anti-polyglot / anti-spoofing)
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

        $userPrompt = "Analyze this uploaded automotive image (spare part, packaging, OEM label, or damaged component).\n"
            . "Return STRICT JSON with keys:\n"
            . "- potential_category (string)\n"
            . "- potential_part_name (string)\n"
            . "- potential_manufacturer (string or null)\n"
            . "- potential_oem_numbers (array of strings)\n"
            . "- condition_observation (string)\n"
            . "- confidence (\"low\" | \"medium\" | \"high\")\n"
            . "- uncertainty_notes (string)\n"
            . "- search_keywords (array of 2-5 concise English catalog search keywords)\n"
            . "Never claim an exact match without verified catalog confirmation.";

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

        // Safety check also runs on observed condition/part name (e.g., cracked brake rotor or leaking fuel injector)
        $obsText = implode(' ', array_filter([
            $safeNote,
            (string) ($parsed['potential_category'] ?? ''),
            (string) ($parsed['potential_part_name'] ?? ''),
            (string) ($parsed['condition_observation'] ?? ''),
        ]));
        $combinedSafety = $this->safety->evaluate($obsText, $language);

        // Search real ecomerceNext catalog using extracted OEMs and keywords
        $searchTerms = array_values(array_unique(array_filter(array_merge(
            (array) ($parsed['potential_oem_numbers'] ?? []),
            (array) ($parsed['search_keywords'] ?? []),
            array_filter([(string) ($parsed['potential_part_name'] ?? ''), (string) ($parsed['potential_category'] ?? '')])
        ))));

        $matches = $this->catalogTool->searchGroundedProducts($searchTerms, $vehicleContext, $user, 5);

        // Determine strict verification status: ONLY verified_catalog_match if an extracted OEM exactly matches a real catalog product
        $extractedNormalizedOems = array_map(
            fn ($n) => strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $n) ?? ''),
            (array) ($parsed['potential_oem_numbers'] ?? [])
        );
        $extractedNormalizedOems = array_filter($extractedNormalizedOems, fn ($v) => strlen($v) >= 4);

        $hasExactOemCatalogMatch = false;
        foreach ($matches as $m) {
            $prodOem = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($m['oem_number'] ?? '')) ?? '');
            $prodPart = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($m['part_number'] ?? '')) ?? '');
            if (($prodOem !== '' && in_array($prodOem, $extractedNormalizedOems, true))
                || ($prodPart !== '' && in_array($prodPart, $extractedNormalizedOems, true))) {
                $hasExactOemCatalogMatch = true;
                break;
            }
        }

        $verificationStatus = $hasExactOemCatalogMatch
            ? 'verified_catalog_oem_match'
            : (!empty($matches) ? 'potential_catalog_match' : 'unverified_visual_estimate');

        return [
            'attachment' => [
                'path' => $storedPath,
                'mime_type' => $realMime,
                'size_bytes' => (int) $file->getSize(),
                'original_name' => Str::limit($file->getClientOriginalName(), 120, ''),
            ],
            'identification' => [
                'potential_category' => $parsed['potential_category'] ?? 'Unidentified Automotive Part',
                'potential_part_name' => $parsed['potential_part_name'] ?? 'Automotive Component',
                'potential_manufacturer' => $parsed['potential_manufacturer'] ?? null,
                'potential_oem_numbers' => array_values((array) ($parsed['potential_oem_numbers'] ?? [])),
                'condition_observation' => $parsed['condition_observation'] ?? null,
                'confidence' => in_array($parsed['confidence'] ?? '', ['low', 'medium', 'high'], true)
                    ? $parsed['confidence']
                    : 'low',
                'uncertainty_notes' => $parsed['uncertainty_notes']
                    ?? 'Visual identification is an estimate and must be confirmed against the physical part and OEM number.',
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

        // Fallback extract first JSON object
        if (preg_match('/\{[\s\S]*\}/', $clean, $m)) {
            $decoded = json_decode($m[0], true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        return [
            'potential_category' => 'Automotive Spare Part',
            'potential_part_name' => 'Visual Estimate',
            'potential_manufacturer' => null,
            'potential_oem_numbers' => [],
            'condition_observation' => Str::limit($clean, 240),
            'confidence' => 'low',
            'uncertainty_notes' => 'Structured JSON could not be parsed cleanly from model output; please verify manually.',
            'search_keywords' => [],
        ];
    }
}
