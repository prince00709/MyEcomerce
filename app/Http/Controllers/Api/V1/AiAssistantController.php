<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\AI\AiConversation;
use App\Models\AI\AiConversationMessage;
use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiRecommendationRecord;
use App\Models\Product;
use App\Services\AI\AiAssistantOrchestrator;
use App\Services\AI\AiConfigService;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\Tools\AiComparisonToolService;
use App\Services\AI\Tools\AiCompatibilityToolService;
use App\Services\AI\Tools\AiGarageToolService;
use App\Services\AI\Tools\AiImageIdentificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AiAssistantController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private readonly AiConfigService $config,
        private readonly AiAssistantOrchestrator $orchestrator,
        private readonly AiImageIdentificationService $imageIdentification,
        private readonly AiComparisonToolService $comparisonTool,
        private readonly AiCompatibilityToolService $compatibilityTool,
        private readonly AiGarageToolService $garageTool,
    ) {}

    /**
     * GET /api/v1/ai/status
     */
    public function status(Request $request)
    {
        $payload = $this->config->getPublicStatus();
        $payload['chat_quota'] = app(\App\Services\AI\AiQuotaService::class)->getDailyChatQuota(
            $request->user(),
            $this->resolveGuestTokenHash($request)
        );

        return $this->successResponse($payload);
    }

    /**
     * GET /api/v1/ai/conversations
     */
    public function listConversations(Request $request)
    {
        if (!$this->config->isMasterEnabled()) {
            return $this->errorResponse('AI Assistant is currently disabled.', 503);
        }

        $user = $request->user();
        $guestHash = $this->resolveGuestTokenHash($request);

        if (!$user && !$guestHash) {
            return $this->successResponse(['conversations' => []]);
        }

        $query = AiConversation::query()
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->limit(30);

        if ($user) {
            $query->where('user_id', $user->id);
        } else {
            $query->whereNull('user_id')->where('guest_token_hash', $guestHash);
        }

        return $this->successResponse([
            'conversations' => $query->get(),
        ]);
    }

    /**
     * POST /api/v1/ai/conversations
     */
    public function createConversation(Request $request)
    {
        if ($err = $this->ensureFeatureAccess($request, AiFeatureSetting::FEATURE_PARTS_ASSISTANT)) {
            return $err;
        }

        $validated = $request->validate([
            'title' => 'nullable|string|max:160',
            'language' => 'nullable|string|max:10',
            'entry_source' => 'nullable|string|max:50',
            'city' => 'nullable|string|max:80',
            'product_id' => 'nullable|integer',
            'oem_number' => 'nullable|string|max:60',
            'vehicle' => 'nullable|array',
        ]);

        [$guestToken, $guestHash] = $this->resolveOrCreateGuestToken($request);

        $conversation = $this->orchestrator->createConversation($validated, $request->user(), $guestHash);

        return $this->successResponse([
            'conversation' => $conversation,
            'guest_token' => $request->user() ? null : $guestToken,
        ], 'AI conversation started.', 201);
    }

    /**
     * GET /api/v1/ai/conversations/{uuid}
     */
    public function showConversation(Request $request, string $uuid)
    {
        if (!$this->config->isMasterEnabled()) {
            return $this->errorResponse('AI Assistant is currently disabled.', 503);
        }

        $lang = (string) ($request->input('language') ?: $request->header('Accept-Language', 'en'));

        try {
            $conversation = $this->orchestrator->findOwnedConversation(
                $uuid,
                $request->user(),
                $this->resolveGuestTokenHash($request)
            );
        } catch (AiProviderException $e) {
            $payload = $e->toClientPayload($lang);
            return $this->errorResponse($payload['message'], $payload['status'], null, $payload);
        }

        return $this->successResponse([
            'conversation' => $conversation,
            'messages' => $conversation->messages()->get(),
        ]);
    }

    /**
     * DELETE /api/v1/ai/conversations/{uuid}
     */
    public function deleteConversation(Request $request, string $uuid)
    {
        $lang = (string) ($request->input('language') ?: $request->header('Accept-Language', 'en'));

        try {
            $conversation = $this->orchestrator->findOwnedConversation(
                $uuid,
                $request->user(),
                $this->resolveGuestTokenHash($request)
            );
        } catch (AiProviderException $e) {
            $payload = $e->toClientPayload($lang);
            return $this->errorResponse($payload['message'], $payload['status'], null, $payload);
        }

        $conversation->delete();

        return $this->successResponse(null, 'Conversation deleted.');
    }

    /**
     * POST /api/v1/ai/conversations/{uuid}/messages
     */
    public function sendMessage(Request $request, string $uuid)
    {
        if ($err = $this->ensureFeatureAccess($request, AiFeatureSetting::FEATURE_PARTS_ASSISTANT)) {
            return $err;
        }

        $validated = $request->validate([
            'message' => 'required|string|min:1|max:3000',
            'language' => 'nullable|string|max:10',
            'city' => 'nullable|string|max:80',
            'product_id' => 'nullable|integer',
            'oem_number' => 'nullable|string|max:60',
            'vehicle' => 'nullable|array',
        ]);

        $guestHash = $this->resolveGuestTokenHash($request);
        $lang = (string) ($validated['language'] ?? 'en');

        try {
            $conversation = $this->orchestrator->findOwnedConversation($uuid, $request->user(), $guestHash);
            $lang = (string) ($validated['language'] ?? $conversation->language ?: 'en');
            $result = $this->orchestrator->sendMessage(
                conversation: $conversation,
                rawMessage: $validated['message'],
                options: $validated,
                user: $request->user(),
                guestTokenHash: $guestHash,
                ipHash: $this->hashIp($request)
            );
        } catch (AiProviderException $e) {
            $payload = $e->toClientPayload($lang);
            return $this->errorResponse($payload['message'], $payload['status'], null, $payload);
        }

        $result['chat_quota'] = app(\App\Services\AI\AiQuotaService::class)->getDailyChatQuota(
            $request->user(),
            $guestHash
        );

        return $this->successResponse($result);
    }

    /**
     * POST /api/v1/ai/conversations/{uuid}/messages/stream (Server-Sent Events)
     */
    public function streamMessage(Request $request, string $uuid)
    {
        if ($err = $this->ensureFeatureAccess($request, AiFeatureSetting::FEATURE_PARTS_ASSISTANT)) {
            return $err;
        }

        $validated = $request->validate([
            'message' => 'required|string|min:1|max:3000',
            'language' => 'nullable|string|max:10',
            'city' => 'nullable|string|max:80',
            'product_id' => 'nullable|integer',
            'oem_number' => 'nullable|string|max:60',
            'vehicle' => 'nullable|array',
        ]);

        $guestHash = $this->resolveGuestTokenHash($request);
        $lang = (string) ($validated['language'] ?? 'en');

        try {
            $conversation = $this->orchestrator->findOwnedConversation($uuid, $request->user(), $guestHash);
        } catch (AiProviderException $e) {
            $payload = $e->toClientPayload($lang);
            return $this->errorResponse($payload['message'], $payload['status'], null, $payload);
        }

        $user = $request->user();
        $ipHash = $this->hashIp($request);
        $lang = (string) ($validated['language'] ?? $conversation->language ?: 'en');

        return new StreamedResponse(function () use ($conversation, $validated, $user, $guestHash, $ipHash, $lang) {
            $emit = function (string $event, array $payload): void {
                echo "event: {$event}\n";
                echo 'data: ' . json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n\n";
                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                @flush();
            };

            try {
                $result = $this->orchestrator->sendMessage(
                    conversation: $conversation,
                    rawMessage: $validated['message'],
                    options: $validated,
                    user: $user,
                    guestTokenHash: $guestHash,
                    ipHash: $ipHash,
                    onStreamChunk: function (string $delta) use ($emit) {
                        $emit('delta', ['text' => $delta]);
                    }
                );

                $emit('done', $result);
            } catch (AiProviderException $e) {
                $emit('error', $e->toClientPayload($lang));
            } catch (\Throwable) {
                $emit('error', [
                    'message' => 'AI assistant temporarily unavailable. Please retry.',
                    'code' => 'server_error',
                    'status' => 500,
                    'is_limitation' => false,
                ]);
            }
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache, no-transform',
            'X-Accel-Buffering' => 'no',
            'Connection' => 'keep-alive',
        ]);
    }

    /**
     * POST /api/v1/ai/identify-image
     */
    public function identifyImage(Request $request)
    {
        if ($err = $this->ensureFeatureAccess($request, AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION)) {
            return $err;
        }

        $validated = $request->validate([
            'image' => 'required|file|max:8192',
            'note' => 'nullable|string|max:1000',
            'language' => 'nullable|string|max:10',
            'conversation_uuid' => 'nullable|string|max:36',
            'vehicle' => 'nullable|array',
        ]);

        $guestHash = $this->resolveGuestTokenHash($request);
        $lang = (string) ($validated['language'] ?? 'en');
        $conversation = null;
        try {
            if (!empty($validated['conversation_uuid'])) {
                $conversation = $this->orchestrator->findOwnedConversation(
                    $validated['conversation_uuid'],
                    $request->user(),
                    $guestHash
                );
                $lang = (string) ($validated['language'] ?? $conversation->language ?? 'en');
            }

            $vehicleCtx = $this->compatibilityTool->resolveVehicleContext(
                (array) ($validated['vehicle'] ?? ($conversation?->context_json['vehicle'] ?? [])),
                $request->user()
            );

            $result = $this->imageIdentification->identify(
                file: $request->file('image'),
                customerNote: $validated['note'] ?? null,
                vehicleContext: $vehicleCtx,
                language: $lang,
                user: $request->user(),
                guestTokenHash: $guestHash,
                ipHash: $this->hashIp($request),
                conversationId: $conversation?->id
            );
        } catch (AiProviderException $e) {
            $payload = $e->toClientPayload($lang);
            return $this->errorResponse($payload['message'], $payload['status'], null, $payload);
        }

        if ($conversation) {
            AiConversationMessage::create([
                'conversation_id' => $conversation->id,
                'role' => 'user',
                'content' => trim((string) ($validated['note'] ?? 'Uploaded spare part image for AI identification')),
                'language' => (string) ($validated['language'] ?? $conversation->language),
                'attachments_json' => [$result['attachment']],
                'status' => 'completed',
            ]);

            $ident = $result['identification'];
            $summary = "Potential part identified: {$ident['potential_part_name']} ({$ident['potential_category']}). "
                . (!empty($ident['potential_manufacturer']) ? "Potential manufacturer: {$ident['potential_manufacturer']}. " : '')
                . (!empty($ident['potential_oem_numbers']) ? ('Potential OEM/Part #: ' . implode(', ', $ident['potential_oem_numbers']) . '. ') : '')
                . "Confidence: {$ident['confidence']}. {$ident['uncertainty_notes']} Please confirm if this matches your physical part.";

            AiConversationMessage::create([
                'conversation_id' => $conversation->id,
                'role' => 'assistant',
                'content' => $summary,
                'language' => (string) ($validated['language'] ?? $conversation->language),
                'structured_payload_json' => [
                    'identification' => $ident,
                    'products' => $result['matching_products'],
                    'garages' => [],
                ],
                'safety_payload_json' => !empty($result['safety']['triggered']) ? $result['safety'] : null,
                'provider_slug' => $result['provider_slug'],
                'model_identifier' => $result['model_identifier'],
                'input_tokens' => $result['usage']['input_tokens'],
                'output_tokens' => $result['usage']['output_tokens'],
                'latency_ms' => $result['duration_ms'],
                'status' => 'completed',
            ]);

            $conversation->update([
                'message_count' => $conversation->messages()->count(),
                'last_message_at' => now(),
            ]);
        }

        return $this->successResponse($result, 'Image analyzed. Please confirm the identified part before proceeding.');
    }

    /**
     * POST /api/v1/ai/compatibility/explain
     */
    public function explainCompatibility(Request $request)
    {
        if ($err = $this->ensureFeatureAccess($request, AiFeatureSetting::FEATURE_VEHICLE_COMPATIBILITY)) {
            return $err;
        }

        $validated = $request->validate([
            'product_id' => 'required|integer|exists:products,id',
            'language' => 'nullable|string|max:10',
            'vehicle_make_id' => 'nullable|integer',
            'vehicle_model_id' => 'nullable|integer',
            'year' => 'nullable|integer|min:1960|max:2035',
            'vehicle_engine_id' => 'nullable|integer',
            'trim' => 'nullable|string|max:120',
            'vin' => 'nullable|string|max:20',
            'user_vehicle_id' => 'nullable|integer',
        ]);

        $product = Product::with(['brand', 'manufacturer', 'main_category', 'vehicle_fitments.make', 'vehicle_fitments.model', 'vehicle_fitments.year', 'vehicle_fitments.engine'])
            ->where('published', 1)
            ->where('approved', 1)
            ->findOrFail((int) $validated['product_id']);

        try {
            $result = $this->orchestrator->explainProductCompatibility(
                product: $product,
                vehicleInput: $validated,
                language: (string) ($validated['language'] ?? 'en'),
                user: $request->user(),
                guestTokenHash: $this->resolveGuestTokenHash($request),
                ipHash: $this->hashIp($request)
            );
        } catch (AiProviderException $e) {
            $payload = $e->toClientPayload((string) ($validated['language'] ?? 'en'));
            return $this->errorResponse($payload['message'], $payload['status'], null, $payload);
        }

        return $this->successResponse($result);
    }

    /**
     * POST /api/v1/ai/compare/explain
     */
    public function explainComparison(Request $request)
    {
        if ($err = $this->ensureFeatureAccess($request, AiFeatureSetting::FEATURE_PRODUCT_COMPARISON)) {
            return $err;
        }

        $validated = $request->validate([
            'product_ids' => 'required|array|min:2|max:4',
            'product_ids.*' => 'integer',
            'quantity' => 'nullable|integer|min:1|max:10000',
            'priority' => 'nullable|string|max:40',
            'make_id' => 'nullable|integer',
            'model_id' => 'nullable|integer',
            'year' => 'nullable|integer',
            'engine_id' => 'nullable|integer',
            'vin' => 'nullable|string|max:20',
            'language' => 'nullable|string|max:10',
        ]);

        try {
            $result = $this->comparisonTool->explainComparison(
                productIds: $validated['product_ids'],
                options: $validated,
                user: $request->user(),
                language: (string) ($validated['language'] ?? 'en'),
                guestTokenHash: $this->resolveGuestTokenHash($request),
                ipHash: $this->hashIp($request)
            );
        } catch (AiProviderException $e) {
            $payload = $e->toClientPayload((string) ($validated['language'] ?? 'en'));
            return $this->errorResponse($payload['message'], $payload['status'], null, $payload);
        }

        return $this->successResponse($result);
    }

    /**
     * GET /api/v1/ai/garages/recommend
     */
    public function recommendGarages(Request $request)
    {
        if ($err = $this->ensureFeatureAccess($request, AiFeatureSetting::FEATURE_GARAGE_RECOMMENDATIONS)) {
            return $err;
        }

        $keywords = array_filter(array_map('trim', explode(',', (string) $request->input('services', ''))));
        $garages = $this->garageTool->findRecommendedGarages(
            city: $request->input('city'),
            vehicleBrand: $request->input('brand'),
            serviceKeywords: $keywords,
            homeServiceOnly: $request->boolean('home_service'),
            limit: max(1, min(8, (int) $request->input('limit', 4)))
        );

        return $this->successResponse(['garages' => $garages]);
    }

    /**
     * POST /api/v1/ai/recommendations/{id}/click
     */
    public function trackRecommendationClick(Request $request, int $id)
    {
        $rec = AiRecommendationRecord::find($id);
        if ($rec && !$rec->clicked_at) {
            $rec->clicked_at = now();
            $rec->save();
        }
        return $this->successResponse(['tracked' => (bool) $rec]);
    }

    private function ensureFeatureAccess(Request $request, string $featureKey)
    {
        if (!$this->config->isMasterEnabled()) {
            return $this->errorResponse(
                'The AI Automotive Assistant is currently disabled by the administrator.',
                503,
                null,
                ['code' => AiProviderException::CAT_DISABLED]
            );
        }

        if (!$this->config->isFeatureEnabled($featureKey)) {
            return $this->errorResponse(
                'This AI feature is currently disabled.',
                403,
                null,
                ['code' => AiProviderException::CAT_DISABLED, 'feature' => $featureKey]
            );
        }

        if (!$request->user() && !$this->config->getSetting('allow_guest_access', true)) {
            $e = new AiProviderException(
                'Please sign in to use the ecomerceNext AI Assistant.',
                AiProviderException::CAT_AUTH,
                401,
                false,
                null,
                'session_expired',
                'sign_in_again',
                'sign_in'
            );
            $lang = (string) ($request->input('language') ?: $request->header('Accept-Language', 'en'));
            $payload = $e->toClientPayload($lang);
            return $this->errorResponse($payload['message'], 401, null, $payload);
        }

        return null;
    }

    private function resolveGuestTokenHash(Request $request): ?string
    {
        $raw = trim((string) ($request->header('X-AI-Guest-Token') ?: $request->input('guest_token') ?: ''));
        if ($raw === '' || strlen($raw) < 16) {
            return null;
        }
        return hash('sha256', $raw);
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function resolveOrCreateGuestToken(Request $request): array
    {
        $raw = trim((string) ($request->header('X-AI-Guest-Token') ?: $request->input('guest_token') ?: ''));
        if ($raw === '' || strlen($raw) < 16) {
            $raw = Str::random(40);
        }
        return [$raw, hash('sha256', $raw)];
    }

    private function hashIp(Request $request): string
    {
        return hash('sha256', (string) ($request->ip() ?: 'unknown') . '|' . config('app.key'));
    }
}
