<?php

namespace App\Services\AI;

use App\Models\AI\AiConversationMessage;
use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiModel;
use App\Models\AI\AiModelPricing;
use App\Models\AI\AiProvider;
use App\Models\AI\AiRequestLog;
use App\Models\AI\AiUsageRecord;
use App\Models\User;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\DTOs\AiUsage;
use Illuminate\Support\Facades\DB;

class AiQuotaService
{
    public function __construct(
        private readonly AiConfigService $config,
    ) {}

    /**
     * Enforce global, feature, customer/guest, and optional provider limits before executing a call.
     */
    public function assertWithinLimits(
        AiFeatureSetting $feature,
        ?User $user = null,
        ?string $guestTokenHash = null,
        ?string $ipHash = null,
        ?AiProvider $provider = null
    ): void {
        $today = now()->toDateString();
        $monthStart = now()->startOfMonth()->toDateString();

        // 1. Global daily request & token limits
        $globalDailyLimit = $this->config->getSetting('global_daily_request_limit');
        $globalDailyTokenLimit = $this->config->getSetting('global_daily_token_limit');
        $globalMonthlyLimit = $this->config->getSetting('global_monthly_request_limit');
        $globalMonthlySpendLimit = $this->config->getSetting('global_monthly_spending_limit_usd');

        if ($globalDailyLimit || $globalDailyTokenLimit) {
            $todayAgg = AiUsageRecord::where('usage_date', $today)
                ->selectRaw('COALESCE(SUM(requests_count), 0) as reqs, COALESCE(SUM(total_tokens), 0) as toks')
                ->first();

            if ($globalDailyLimit && (int) ($todayAgg->reqs ?? 0) >= (int) $globalDailyLimit) {
                throw new AiProviderException(
                    'Daily platform AI request limit reached. Please try again tomorrow.',
                    AiProviderException::CAT_QUOTA,
                    429,
                    false,
                    null,
                    'daily_request_limit',
                    'resets_tomorrow',
                    'use_catalog_search'
                );
            }

            if ($globalDailyTokenLimit && (int) ($todayAgg->toks ?? 0) >= (int) $globalDailyTokenLimit) {
                throw new AiProviderException(
                    'Daily platform AI token quota reached.',
                    AiProviderException::CAT_QUOTA,
                    429,
                    false,
                    null,
                    'daily_token_limit',
                    'resets_tomorrow',
                    'use_catalog_search'
                );
            }
        }

        if ($globalMonthlyLimit || $globalMonthlySpendLimit) {
            $monthAgg = AiUsageRecord::where('usage_date', '>=', $monthStart)
                ->selectRaw('COALESCE(SUM(requests_count), 0) as reqs, COALESCE(SUM(estimated_cost_usd), 0) as spend')
                ->first();

            if ($globalMonthlyLimit && (int) ($monthAgg->reqs ?? 0) >= (int) $globalMonthlyLimit) {
                throw new AiProviderException(
                    'Monthly platform AI request limit reached.',
                    AiProviderException::CAT_QUOTA,
                    429,
                    false,
                    null,
                    'monthly_request_limit',
                    'resets_next_month',
                    'use_catalog_search'
                );
            }

            if ($globalMonthlySpendLimit !== null && (float) $globalMonthlySpendLimit > 0 && (float) ($monthAgg->spend ?? 0) >= (float) $globalMonthlySpendLimit) {
                throw new AiProviderException(
                    'Monthly platform AI budget limit has been reached.',
                    AiProviderException::CAT_QUOTA,
                    429,
                    false,
                    null,
                    'monthly_budget_limit',
                    'resets_next_month',
                    'contact_support'
                );
            }
        }

        // 2. Feature daily & monthly limits
        if ($feature->daily_request_limit) {
            $featureDaily = (int) AiUsageRecord::where('usage_date', $today)
                ->where('feature_key', $feature->feature_key)
                ->sum('requests_count');

            if ($featureDaily >= (int) $feature->daily_request_limit) {
                throw new AiProviderException(
                    "Daily limit reached for {$feature->name_en}.",
                    AiProviderException::CAT_QUOTA,
                    429,
                    false,
                    null,
                    'feature_daily_limit',
                    'resets_tomorrow',
                    'use_catalog_search'
                );
            }
        }

        if ($feature->monthly_request_limit) {
            $featureMonthly = (int) AiUsageRecord::where('usage_date', '>=', $monthStart)
                ->where('feature_key', $feature->feature_key)
                ->sum('requests_count');

            if ($featureMonthly >= (int) $feature->monthly_request_limit) {
                throw new AiProviderException(
                    "Monthly limit reached for {$feature->name_en}.",
                    AiProviderException::CAT_QUOTA,
                    429,
                    false,
                    null,
                    'feature_monthly_limit',
                    'resets_next_month',
                    'use_catalog_search'
                );
            }
        }

        // 3. Per-customer or guest daily limits
        if ($user) {
            if ($feature->per_customer_daily_limit) {
                $userDaily = (int) AiUsageRecord::where('usage_date', $today)
                    ->where('feature_key', $feature->feature_key)
                    ->where('user_id', $user->id)
                    ->sum('requests_count');

                if ($userDaily >= (int) $feature->per_customer_daily_limit) {
                    throw new AiProviderException(
                        'You have reached your daily AI assistant request limit. Please try again tomorrow.',
                        AiProviderException::CAT_QUOTA,
                        429,
                        false,
                        null,
                        'customer_daily_limit',
                        'resets_tomorrow',
                        'use_catalog_search'
                    );
                }
            }
        } else {
            $guestLimit = (int) ($this->config->getSetting('guest_daily_limit', 20) ?: 20);
            if ($guestLimit > 0 && ($guestTokenHash || $ipHash)) {
                $guestDaily = AiRequestLog::whereDate('created_at', $today)
                    ->where('attempt_number', 1)
                    ->where(function ($q) use ($guestTokenHash, $ipHash) {
                        if ($guestTokenHash) {
                            $q->where('guest_token_hash', $guestTokenHash);
                        }
                        if ($ipHash) {
                            $q->orWhere('ip_hash', $ipHash);
                        }
                    })
                    ->count();

                if ($guestDaily >= $guestLimit) {
                    throw new AiProviderException(
                        'Guest daily AI limit reached. Please sign in to continue using the ecomerceNext AI Assistant.',
                        AiProviderException::CAT_QUOTA,
                        429,
                        false,
                        null,
                        'guest_daily_limit',
                        'resets_tomorrow',
                        'sign_in'
                    );
                }
            }
        }

        // 4. Provider-specific limits (checked per candidate)
        if ($provider) {
            $this->assertProviderWithinLimits($provider);
        }
    }

    /**
     * Compute live daily chat quota (counts today's user chat messages in ai_conversation_messages).
     * Configurable dynamically via ai_settings: daily_chat_limit_customer & daily_chat_limit_guest (default 10; 0 = unlimited).
     *
     * @return array{limit: int, used: int, remaining: ?int, limit_reached: bool, reset_hint: string}
     */
    public function getDailyChatQuota(?User $user, ?string $guestTokenHash = null): array
    {
        $settingKey = $user ? 'daily_chat_limit_customer' : 'daily_chat_limit_guest';
        $rawLimit = $this->config->getSetting($settingKey, 10);
        $limit = max(0, (int) ($rawLimit ?? 10));

        $today = now()->toDateString();
        $used = 0;

        if ($user) {
            $used = (int) AiConversationMessage::query()
                ->where('role', 'user')
                ->whereDate('ai_conversation_messages.created_at', $today)
                ->whereHas('conversation', fn ($q) => $q->withTrashed()->where('user_id', $user->id))
                ->count();
        } elseif ($guestTokenHash) {
            $used = (int) AiConversationMessage::query()
                ->where('role', 'user')
                ->whereDate('ai_conversation_messages.created_at', $today)
                ->whereHas('conversation', fn ($q) => $q->withTrashed()->where('guest_token_hash', $guestTokenHash))
                ->count();
        }

        if ($limit === 0) {
            return [
                'limit' => 0,
                'used' => $used,
                'remaining' => null,
                'limit_reached' => false,
                'reset_hint' => 'unlimited',
            ];
        }

        $remaining = max(0, $limit - $used);

        return [
            'limit' => $limit,
            'used' => $used,
            'remaining' => $remaining,
            'limit_reached' => $used >= $limit,
            'reset_hint' => 'resets_tomorrow',
        ];
    }

    /**
     * Enforce the dynamic daily chat message cap before processing a user message.
     *
     * @throws AiProviderException
     */
    public function assertDailyChatLimit(?User $user, ?string $guestTokenHash = null): array
    {
        $quota = $this->getDailyChatQuota($user, $guestTokenHash);

        if ($quota['limit'] > 0 && $quota['limit_reached']) {
            throw new AiProviderException(
                "Today's chat limit is reached ({$quota['used']}/{$quota['limit']}). Please try again tomorrow.",
                AiProviderException::CAT_QUOTA,
                429,
                false,
                null,
                'daily_chat_limit',
                'resets_tomorrow',
                $user ? 'use_catalog_search' : 'sign_in'
            );
        }

        return $quota;
    }

    public function isProviderWithinLimits(AiProvider $provider): bool
    {
        try {
            $this->assertProviderWithinLimits($provider);
            return true;
        } catch (AiProviderException) {
            return false;
        }
    }

    public function assertProviderWithinLimits(AiProvider $provider): void
    {
        $today = now()->toDateString();
        $monthStart = now()->startOfMonth()->toDateString();

        if ($provider->daily_request_limit) {
            $provDaily = (int) AiUsageRecord::where('usage_date', $today)
                ->where('provider_id', $provider->id)
                ->sum('requests_count');

            if ($provDaily >= (int) $provider->daily_request_limit) {
                throw new AiProviderException(
                    "Provider [{$provider->display_name}] daily request limit reached.",
                    AiProviderException::CAT_QUOTA,
                    429,
                    true
                );
            }
        }

        if ($provider->monthly_request_limit || $provider->monthly_spending_limit_usd) {
            $provMonth = AiUsageRecord::where('usage_date', '>=', $monthStart)
                ->where('provider_id', $provider->id)
                ->selectRaw('COALESCE(SUM(requests_count), 0) as reqs, COALESCE(SUM(estimated_cost_usd), 0) as spend')
                ->first();

            if ($provider->monthly_request_limit && (int) ($provMonth->reqs ?? 0) >= (int) $provider->monthly_request_limit) {
                throw new AiProviderException(
                    "Provider [{$provider->display_name}] monthly request limit reached.",
                    AiProviderException::CAT_QUOTA,
                    429,
                    true
                );
            }

            if ($provider->monthly_spending_limit_usd !== null && (float) $provider->monthly_spending_limit_usd > 0 && (float) ($provMonth->spend ?? 0) >= (float) $provider->monthly_spending_limit_usd) {
                throw new AiProviderException(
                    "Provider [{$provider->display_name}] monthly spending limit reached.",
                    AiProviderException::CAT_QUOTA,
                    429,
                    true
                );
            }
        }
    }

    /**
     * @return array{usd: float, sar: float}
     */
    public function estimateCost(AiModel $model, AiUsage $usage, int $imageCount = 0): array
    {
        $sarRate = (float) ($this->config->getSetting('sar_per_usd', 3.75) ?: 3.75);

        if ($usage->providerReportedCostUsd !== null) {
            $usd = round($usage->providerReportedCostUsd, 6);
            return ['usd' => $usd, 'sar' => round($usd * $sarRate, 6)];
        }

        $pricing = $model->relationLoaded('activePricing')
            ? $model->activePricing
            : AiModelPricing::where('ai_model_id', $model->id)->where('is_active', true)->latest('id')->first();

        if (!$pricing) {
            return ['usd' => 0.0, 'sar' => 0.0];
        }

        $usd = $pricing->estimateCostUsd($usage->inputTokens, $usage->outputTokens, $imageCount);
        $rate = (float) ($pricing->sar_rate ?: $sarRate);

        return [
            'usd' => $usd,
            'sar' => round($usd * $rate, 6),
        ];
    }

    public function recordAttempt(array $payload): AiRequestLog
    {
        $log = AiRequestLog::create([
            'request_uuid' => $payload['request_uuid'],
            'conversation_id' => $payload['conversation_id'] ?? null,
            'message_id' => $payload['message_id'] ?? null,
            'user_id' => $payload['user_id'] ?? null,
            'guest_token_hash' => $payload['guest_token_hash'] ?? null,
            'feature_key' => $payload['feature_key'],
            'provider_id' => $payload['provider_id'] ?? null,
            'model_id' => $payload['model_id'] ?? null,
            'provider_slug' => $payload['provider_slug'],
            'model_identifier' => $payload['model_identifier'],
            'routing_strategy' => $payload['routing_strategy'] ?? null,
            'attempt_number' => (int) ($payload['attempt_number'] ?? 1),
            'was_fallback' => (bool) ($payload['was_fallback'] ?? false),
            'status' => $payload['status'],
            'http_status' => $payload['http_status'] ?? null,
            'error_category' => $payload['error_category'] ?? null,
            'error_message' => $payload['error_message'] ?? null,
            'input_tokens' => (int) ($payload['input_tokens'] ?? 0),
            'output_tokens' => (int) ($payload['output_tokens'] ?? 0),
            'total_tokens' => (int) ($payload['total_tokens'] ?? 0),
            'estimated_cost_usd' => (float) ($payload['estimated_cost_usd'] ?? 0),
            'estimated_cost_sar' => (float) ($payload['estimated_cost_sar'] ?? 0),
            'duration_ms' => (int) ($payload['duration_ms'] ?? 0),
            'ip_hash' => $payload['ip_hash'] ?? null,
            'metadata' => $payload['metadata'] ?? null,
            'created_at' => now(),
        ]);

        // Update daily rollup table atomically
        $today = now()->toDateString();
        $isSuccess = ($payload['status'] ?? '') === 'success';
        $wasFallback = (bool) ($payload['was_fallback'] ?? false);

        DB::transaction(function () use ($today, $payload, $isSuccess, $wasFallback) {
            $existing = AiUsageRecord::where('usage_date', $today)
                ->where('feature_key', $payload['feature_key'])
                ->where('provider_slug', $payload['provider_slug'])
                ->where('model_identifier', $payload['model_identifier'])
                ->where('user_id', $payload['user_id'] ?? null)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                $existing->requests_count += 1;
                $existing->success_count += $isSuccess ? 1 : 0;
                $existing->failed_count += $isSuccess ? 0 : 1;
                $existing->fallback_count += $wasFallback ? 1 : 0;
                $existing->input_tokens += (int) ($payload['input_tokens'] ?? 0);
                $existing->output_tokens += (int) ($payload['output_tokens'] ?? 0);
                $existing->total_tokens += (int) ($payload['total_tokens'] ?? 0);
                $existing->estimated_cost_usd = round((float) $existing->estimated_cost_usd + (float) ($payload['estimated_cost_usd'] ?? 0), 6);
                $existing->estimated_cost_sar = round((float) $existing->estimated_cost_sar + (float) ($payload['estimated_cost_sar'] ?? 0), 6);
                $existing->total_duration_ms += (int) ($payload['duration_ms'] ?? 0);
                $existing->save();
            } else {
                AiUsageRecord::create([
                    'usage_date' => $today,
                    'feature_key' => $payload['feature_key'],
                    'provider_id' => $payload['provider_id'] ?? null,
                    'model_id' => $payload['model_id'] ?? null,
                    'provider_slug' => $payload['provider_slug'],
                    'model_identifier' => $payload['model_identifier'],
                    'user_id' => $payload['user_id'] ?? null,
                    'requests_count' => 1,
                    'success_count' => $isSuccess ? 1 : 0,
                    'failed_count' => $isSuccess ? 0 : 1,
                    'fallback_count' => $wasFallback ? 1 : 0,
                    'input_tokens' => (int) ($payload['input_tokens'] ?? 0),
                    'output_tokens' => (int) ($payload['output_tokens'] ?? 0),
                    'total_tokens' => (int) ($payload['total_tokens'] ?? 0),
                    'estimated_cost_usd' => (float) ($payload['estimated_cost_usd'] ?? 0),
                    'estimated_cost_sar' => (float) ($payload['estimated_cost_sar'] ?? 0),
                    'total_duration_ms' => (int) ($payload['duration_ms'] ?? 0),
                ]);
            }
        });

        return $log;
    }
}
