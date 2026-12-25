<?php

namespace App\Services\AI;

use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiModel;
use App\Models\AI\AiProvider;
use App\Models\User;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AI\DTOs\AiResponse;
use App\Services\AI\Providers\AiProviderFactory;
use App\Services\AI\Security\AiCredentialService;
use Illuminate\Support\Str;

class AiGatewayService
{
    public function __construct(
        private readonly AiConfigService $config,
        private readonly AiQuotaService $quota,
        private readonly AiProviderFactory $providerFactory,
        private readonly AiCredentialService $credentials,
    ) {}

    /**
     * Execute an AI completion through the centralized router with quota checks,
     * capability enforcement, bounded retries, automatic fallback, and full logging.
     */
    public function execute(
        string $featureKey,
        AiRequest $request,
        array $context = [],
        ?callable $onStreamChunk = null
    ): AiResponse {
        $bypassFeatureCheck = (bool) ($context['bypass_feature_check'] ?? false);

        if (!$bypassFeatureCheck && !$this->config->isMasterEnabled()) {
            throw new AiProviderException(
                'AI system is currently disabled by the administrator.',
                AiProviderException::CAT_DISABLED,
                503,
                false
            );
        }

        $feature = $this->config->getFeature($featureKey);
        if (!$feature) {
            throw new AiProviderException(
                "Unknown AI feature [{$featureKey}].",
                AiProviderException::CAT_INVALID_REQUEST,
                422,
                false
            );
        }

        if (!$bypassFeatureCheck && !$feature->is_enabled) {
            throw new AiProviderException(
                "{$feature->name_en} is currently disabled.",
                AiProviderException::CAT_DISABLED,
                403,
                false
            );
        }

        /** @var User|null $user */
        $user = $context['user'] ?? null;
        $guestTokenHash = $context['guest_token_hash'] ?? null;
        $ipHash = $context['ip_hash'] ?? null;

        if (!$bypassFeatureCheck) {
            $this->quota->assertWithinLimits($feature, $user, $guestTokenHash, $ipHash);
        }

        $requiredCaps = array_values(array_unique(array_merge(
            (array) ($feature->required_capabilities ?? ['chat']),
            $request->requiredCapabilities,
            $request->hasImages() ? ['vision'] : []
        )));

        $strategy = (string) ($context['routing_strategy'] ?? $feature->routing_strategy ?: $this->config->getSetting('default_routing_strategy', 'priority'));
        $candidates = $this->resolveCandidateChain(
            feature: $feature,
            requiredCapabilities: $requiredCaps,
            strategy: $strategy,
            manualProviderId: isset($context['provider_id']) ? (int) $context['provider_id'] : null,
            manualModelId: isset($context['model_id']) ? (int) $context['model_id'] : null,
        );

        if (empty($candidates)) {
            $capStr = implode(', ', $requiredCaps);
            throw new AiProviderException(
                "No active AI provider/model is available with required capabilities [{$capStr}].",
                AiProviderException::CAT_CAPABILITY,
                503,
                false
            );
        }

        $fallbackEnabled = array_key_exists('fallback_enabled', $context)
            ? (bool) $context['fallback_enabled']
            : (bool) $feature->fallback_enabled;

        $maxRetries = max(0, min(3, (int) ($feature->max_retries ?? 2)));
        $maxCandidates = $fallbackEnabled ? min(count($candidates), $maxRetries + 1) : 1;
        $candidates = array_slice($candidates, 0, $maxCandidates);

        $requestUuid = (string) Str::uuid();
        $lastException = null;

        foreach ($candidates as $index => $candidate) {
            /** @var AiProvider $provider */
            $provider = $candidate['provider'];
            /** @var AiModel $model */
            $model = $candidate['model'];
            $attemptNumber = $index + 1;
            $wasFallback = $index > 0;

            if (!$bypassFeatureCheck && !$this->quota->isProviderWithinLimits($provider)) {
                $this->quota->recordAttempt([
                    'request_uuid' => $requestUuid,
                    'conversation_id' => $context['conversation_id'] ?? null,
                    'message_id' => $context['message_id'] ?? null,
                    'user_id' => $user?->id,
                    'guest_token_hash' => $guestTokenHash,
                    'feature_key' => $featureKey,
                    'provider_id' => $provider->id,
                    'model_id' => $model->id,
                    'provider_slug' => $provider->slug,
                    'model_identifier' => $model->model_identifier,
                    'routing_strategy' => $strategy,
                    'attempt_number' => $attemptNumber,
                    'was_fallback' => $wasFallback,
                    'status' => 'blocked_quota',
                    'http_status' => 429,
                    'error_category' => AiProviderException::CAT_QUOTA,
                    'error_message' => "Provider [{$provider->display_name}] reached its configured limit.",
                    'ip_hash' => $ipHash,
                ]);
                if ($fallbackEnabled && $index + 1 < count($candidates)) {
                    continue;
                }
                throw new AiProviderException(
                    "Provider [{$provider->display_name}] reached its configured usage or spending limit.",
                    AiProviderException::CAT_QUOTA,
                    429,
                    false,
                    null,
                    'provider_limit_reached',
                    'resets_next_month',
                    'use_catalog_search'
                );
            }

            $effectiveRequest = new AiRequest(
                systemPrompt: $request->systemPrompt,
                messages: $request->messages,
                temperature: $request->temperature ?: (float) ($feature->temperature ?? $model->default_temperature ?? $provider->default_temperature ?? 0.3),
                maxOutputTokens: min(
                    (int) ($request->maxOutputTokens ?: ($feature->max_tokens ?: 2048)),
                    (int) ($model->max_output_tokens ?: ($provider->max_output_tokens ?: 4096))
                ),
                timeoutSeconds: (int) ($request->timeoutSeconds ?: ($model->timeout_seconds ?: ($feature->timeout_seconds ?: ($provider->timeout_seconds ?: 30)))),
                jsonMode: $request->jsonMode,
                requiredCapabilities: $requiredCaps,
                modelOverride: $request->modelOverride,
            );

            $started = microtime(true);
            try {
                $adapter = $this->providerFactory->make($provider->driver);
                $rawResponse = $onStreamChunk
                    ? $adapter->streamChat($provider, $model, $effectiveRequest, $onStreamChunk)
                    : $adapter->chat($provider, $model, $effectiveRequest);

                $cost = $this->quota->estimateCost($model, $rawResponse->usage, $effectiveRequest->imageCount());

                $this->quota->recordAttempt([
                    'request_uuid' => $requestUuid,
                    'conversation_id' => $context['conversation_id'] ?? null,
                    'message_id' => $context['message_id'] ?? null,
                    'user_id' => $user?->id,
                    'guest_token_hash' => $guestTokenHash,
                    'feature_key' => $featureKey,
                    'provider_id' => $provider->id,
                    'model_id' => $model->id,
                    'provider_slug' => $provider->slug,
                    'model_identifier' => $model->model_identifier,
                    'routing_strategy' => $strategy,
                    'attempt_number' => $attemptNumber,
                    'was_fallback' => $wasFallback,
                    'status' => 'success',
                    'http_status' => 200,
                    'input_tokens' => $rawResponse->usage->inputTokens,
                    'output_tokens' => $rawResponse->usage->outputTokens,
                    'total_tokens' => $rawResponse->usage->totalTokens,
                    'estimated_cost_usd' => $cost['usd'],
                    'estimated_cost_sar' => $cost['sar'],
                    'duration_ms' => $rawResponse->durationMs ?: (int) round((microtime(true) - $started) * 1000),
                    'ip_hash' => $ipHash,
                    'metadata' => ['finish_reason' => $rawResponse->finishReason],
                ]);

                return new AiResponse(
                    content: $rawResponse->content,
                    providerSlug: $provider->slug,
                    modelIdentifier: $model->model_identifier,
                    usage: $rawResponse->usage,
                    durationMs: $rawResponse->durationMs,
                    finishReason: $rawResponse->finishReason,
                    wasFallback: $wasFallback,
                    attemptNumber: $attemptNumber,
                    rawMeta: array_merge($rawResponse->rawMeta, [
                        'request_uuid' => $requestUuid,
                        'provider_name' => $provider->display_name,
                        'estimated_cost_usd' => $cost['usd'],
                        'estimated_cost_sar' => $cost['sar'],
                    ]),
                );
            } catch (AiProviderException $e) {
                $durationMs = (int) round((microtime(true) - $started) * 1000);
                $safeError = $this->credentials->redact($e->getMessage());

                $this->quota->recordAttempt([
                    'request_uuid' => $requestUuid,
                    'conversation_id' => $context['conversation_id'] ?? null,
                    'message_id' => $context['message_id'] ?? null,
                    'user_id' => $user?->id,
                    'guest_token_hash' => $guestTokenHash,
                    'feature_key' => $featureKey,
                    'provider_id' => $provider->id,
                    'model_id' => $model->id,
                    'provider_slug' => $provider->slug,
                    'model_identifier' => $model->model_identifier,
                    'routing_strategy' => $strategy,
                    'attempt_number' => $attemptNumber,
                    'was_fallback' => $wasFallback,
                    'status' => $e->category === AiProviderException::CAT_TIMEOUT ? 'timeout' : 'failed',
                    'http_status' => $e->httpStatus,
                    'error_category' => $e->category,
                    'error_message' => $safeError,
                    'duration_ms' => $durationMs,
                    'ip_hash' => $ipHash,
                ]);

                $lastException = $e;

                if (!$fallbackEnabled || !$e->eligibleForFallback || $index + 1 >= count($candidates)) {
                    throw $e;
                }
            }
        }

        throw $lastException ?? new AiProviderException(
            'AI request failed across all configured providers.',
            AiProviderException::CAT_NO_PROVIDER,
            503,
            false
        );
    }

    /**
     * Build an ordered deduplicated candidate list of (AiProvider, AiModel) pairs
     * strictly satisfying all required capabilities (never silently downgrading).
     *
     * @param array<int, string> $requiredCapabilities
     * @return array<int, array{provider: AiProvider, model: AiModel}>
     */
    public function resolveCandidateChain(
        AiFeatureSetting $feature,
        array $requiredCapabilities,
        string $strategy,
        ?int $manualProviderId = null,
        ?int $manualModelId = null,
    ): array {
        $activeProviders = AiProvider::with(['activeModels.activePricing'])
            ->where('is_active', true)
            ->whereNotNull('api_key_encrypted')
            ->orderBy('priority')
            ->orderBy('id')
            ->get()
            ->keyBy('id');

        if ($activeProviders->isEmpty()) {
            return [];
        }

        $chain = [];
        $seen = [];

        $pushCandidate = function (?AiProvider $provider, ?AiModel $model) use (&$chain, &$seen, $requiredCapabilities) {
            if (!$provider || !$provider->is_active || empty($provider->api_key_encrypted)) {
                return;
            }
            if (!$model || !$model->is_active || (int) $model->ai_provider_id !== (int) $provider->id) {
                return;
            }
            if (!$model->supportsAllCapabilities($requiredCapabilities)) {
                return;
            }
            $key = $provider->id . ':' . $model->id;
            if (isset($seen[$key])) {
                return;
            }
            $seen[$key] = true;
            $chain[] = ['provider' => $provider, 'model' => $model];
        };

        // 1. Explicit manual override (admin sandbox / manual routing)
        if ($manualProviderId) {
            $prov = $activeProviders->get($manualProviderId);
            if ($prov) {
                $mod = $manualModelId
                    ? $prov->activeModels->firstWhere('id', $manualModelId)
                    : $this->pickBestModelForProvider($prov, $requiredCapabilities, $strategy);
                $pushCandidate($prov, $mod);
            }
        }

        // 2. Feature Primary & Secondary pairs (for manual, default, priority, capability_aware)
        if ($strategy !== 'cost_aware') {
            if ($feature->primary_provider_id && $activeProviders->has($feature->primary_provider_id)) {
                $p1 = $activeProviders->get($feature->primary_provider_id);
                $m1 = $feature->primary_model_id
                    ? $p1->activeModels->firstWhere('id', $feature->primary_model_id)
                    : $this->pickBestModelForProvider($p1, $requiredCapabilities, $strategy);
                $pushCandidate($p1, $m1);
            }

            if ($feature->secondary_provider_id && $activeProviders->has($feature->secondary_provider_id)) {
                $p2 = $activeProviders->get($feature->secondary_provider_id);
                $m2 = $feature->secondary_model_id
                    ? $p2->activeModels->firstWhere('id', $feature->secondary_model_id)
                    : $this->pickBestModelForProvider($p2, $requiredCapabilities, $strategy);
                $pushCandidate($p2, $m2);
            }
        }

        // 3. Collect all remaining eligible (provider, model) pairs sorted by strategy
        $pool = [];
        foreach ($activeProviders as $prov) {
            foreach ($prov->activeModels as $mod) {
                if (!$mod->supportsAllCapabilities($requiredCapabilities)) {
                    continue;
                }
                $pricing = $mod->activePricing;
                $unitCost = $pricing
                    ? ((float) $pricing->input_cost_per_1m_usd + (float) $pricing->output_cost_per_1m_usd)
                    : ($mod->classification === 'free' ? 0.0 : 999999.0);

                $pool[] = [
                    'provider' => $prov,
                    'model' => $mod,
                    'cost_score' => $unitCost,
                    'is_default_score' => ($prov->is_default ? 0 : 10) + ($mod->is_default ? 0 : 5),
                    'priority_score' => ((int) $prov->priority * 1000) + (int) $mod->priority,
                ];
            }
        }

        usort($pool, function (array $a, array $b) use ($strategy) {
            return match ($strategy) {
                'cost_aware' => ($a['cost_score'] <=> $b['cost_score']) ?: ($a['priority_score'] <=> $b['priority_score']),
                'default' => ($a['is_default_score'] <=> $b['is_default_score']) ?: ($a['priority_score'] <=> $b['priority_score']),
                default => ($a['priority_score'] <=> $b['priority_score']) ?: ($a['is_default_score'] <=> $b['is_default_score']),
            };
        });

        foreach ($pool as $entry) {
            $pushCandidate($entry['provider'], $entry['model']);
        }

        return $chain;
    }

    private function pickBestModelForProvider(AiProvider $provider, array $requiredCapabilities, string $strategy): ?AiModel
    {
        $eligible = $provider->activeModels->filter(fn (AiModel $m) => $m->supportsAllCapabilities($requiredCapabilities));
        if ($eligible->isEmpty()) {
            return null;
        }

        if ($strategy === 'cost_aware') {
            return $eligible->sortBy(function (AiModel $m) {
                $p = $m->activePricing;
                return $p ? ((float) $p->input_cost_per_1m_usd + (float) $p->output_cost_per_1m_usd) : ($m->classification === 'free' ? 0.0 : 999999.0);
            })->first();
        }

        return $eligible->sortBy([
            ['is_default', 'desc'],
            ['priority', 'asc'],
            ['id', 'asc'],
        ])->first();
    }

    public function testProviderConnection(AiProvider $provider, ?AiModel $model = null): array
    {
        $adapter = $this->providerFactory->make($provider->driver);
        $result = $adapter->testConnection($provider, $model);

        $provider->connection_status = $result['ok'] ? 'connected' : 'failed';
        $provider->last_tested_at = now();
        $provider->last_test_latency_ms = $result['latency_ms'] ?? null;
        $provider->last_test_error = $result['ok'] ? null : ($result['message'] ?? 'Connection failed');
        $provider->save();

        return $result;
    }

    /**
     * Discover models from provider API and upsert them as inactive or active models.
     *
     * @return array<int, AiModel>
     */
    public function discoverAndSyncModels(AiProvider $provider, bool $activateNew = true): array
    {
        $adapter = $this->providerFactory->make($provider->driver);
        $discovered = $adapter->discoverModels($provider);

        $synced = [];
        foreach ($discovered as $idx => $item) {
            $model = AiModel::updateOrCreate(
                [
                    'ai_provider_id' => $provider->id,
                    'model_identifier' => $item['model_identifier'],
                ],
                [
                    'display_name' => $item['display_name'] ?: $item['model_identifier'],
                    'capabilities' => $item['capabilities'] ?: ['chat'],
                    'context_window' => $item['context_window'] ?? null,
                    'max_output_tokens' => $item['max_output_tokens'] ?? $provider->max_output_tokens ?? 2048,
                    'source' => 'discovered',
                ]
            );

            if ($model->wasRecentlyCreated) {
                $model->classification = $provider->classification ?: 'custom';
                $model->is_active = $activateNew;
                $model->priority = 50 + $idx;
                $model->save();
            }

            $synced[] = $model;
        }

        return $synced;
    }
}
