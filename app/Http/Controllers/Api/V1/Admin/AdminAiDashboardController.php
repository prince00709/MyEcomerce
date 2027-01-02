<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\AI\AiConversation;
use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiModel;
use App\Models\AI\AiProvider;
use App\Models\AI\AiRequestLog;
use App\Models\AI\AiSafetyEvent;
use App\Models\AI\AiUsageRecord;
use App\Services\AI\AiConfigService;
use App\Services\AI\CommerceSafetyService;
use App\Services\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminAiDashboardController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private readonly AiConfigService $config,
        private readonly CommerceSafetyService $safety,
        private readonly AuditLogService $auditLog,
    ) {}

    /**
     * GET /api/v1/admin/ai/dashboard
     */
    public function dashboard(Request $request)
    {
        $days = max(7, min(90, (int) $request->input('days', 30)));
        $since = now()->subDays($days - 1)->toDateString();
        $today = now()->toDateString();
        $monthStart = now()->startOfMonth()->toDateString();

        $costCurrency = $this->config->resolveCostCurrency();
        $localRate = (float) $costCurrency['rate_per_usd'];

        $todayAgg = AiUsageRecord::where('usage_date', $today)
            ->selectRaw('COALESCE(SUM(requests_count), 0) as requests, COALESCE(SUM(success_count), 0) as success, COALESCE(SUM(failed_count), 0) as failed, COALESCE(SUM(total_tokens), 0) as tokens, COALESCE(SUM(estimated_cost_usd), 0) as cost_usd, COALESCE(SUM(estimated_cost_sar), 0) as cost_sar, COALESCE(SUM(total_duration_ms), 0) as total_ms')
            ->first();

        $monthAgg = AiUsageRecord::where('usage_date', '>=', $monthStart)
            ->selectRaw('COALESCE(SUM(requests_count), 0) as requests, COALESCE(SUM(success_count), 0) as success, COALESCE(SUM(failed_count), 0) as failed, COALESCE(SUM(fallback_count), 0) as fallbacks, COALESCE(SUM(total_tokens), 0) as tokens, COALESCE(SUM(estimated_cost_usd), 0) as cost_usd, COALESCE(SUM(estimated_cost_sar), 0) as cost_sar, COALESCE(SUM(total_duration_ms), 0) as total_ms')
            ->first();

        $dailyTrend = AiUsageRecord::where('usage_date', '>=', $since)
            ->selectRaw('usage_date as date, SUM(requests_count) as requests, SUM(failed_count) as failed, SUM(total_tokens) as tokens, SUM(estimated_cost_usd) as cost_usd, SUM(estimated_cost_sar) as cost_sar')
            ->groupBy('usage_date')
            ->orderBy('usage_date')
            ->get()
            ->map(function ($r) use ($localRate) {
                $usd = round((float) $r->cost_usd, 4);
                return [
                    'date' => $r->date,
                    'requests' => (int) $r->requests,
                    'failed' => (int) $r->failed,
                    'tokens' => (int) $r->tokens,
                    'cost_usd' => $usd,
                    'cost_local' => round($usd * $localRate, 4),
                    'cost_sar' => round((float) $r->cost_sar, 4),
                ];
            });

        $byProvider = AiUsageRecord::where('usage_date', '>=', $since)
            ->selectRaw('provider_slug, SUM(requests_count) as requests, SUM(failed_count) as failed, SUM(fallback_count) as fallbacks, SUM(total_tokens) as tokens, SUM(estimated_cost_usd) as cost_usd, SUM(estimated_cost_sar) as cost_sar, SUM(total_duration_ms) as total_ms')
            ->groupBy('provider_slug')
            ->orderByDesc('requests')
            ->get()
            ->map(function ($r) use ($localRate) {
                $reqs = max(1, (int) $r->requests);
                $usd = round((float) $r->cost_usd, 4);
                return [
                    'provider_slug' => $r->provider_slug,
                    'requests' => (int) $r->requests,
                    'failed' => (int) $r->failed,
                    'fallbacks' => (int) $r->fallbacks,
                    'tokens' => (int) $r->tokens,
                    'cost_usd' => $usd,
                    'cost_local' => round($usd * $localRate, 4),
                    'cost_sar' => round((float) $r->cost_sar, 4),
                    'avg_latency_ms' => (int) round(((int) $r->total_ms) / $reqs),
                ];
            });

        $byFeature = AiUsageRecord::where('usage_date', '>=', $since)
            ->selectRaw('feature_key, SUM(requests_count) as requests, SUM(failed_count) as failed, SUM(total_tokens) as tokens, SUM(estimated_cost_usd) as cost_usd, SUM(estimated_cost_sar) as cost_sar')
            ->groupBy('feature_key')
            ->orderByDesc('requests')
            ->get()
            ->map(function ($r) use ($localRate) {
                $usd = round((float) $r->cost_usd, 4);
                return [
                    'feature_key' => $r->feature_key,
                    'requests' => (int) $r->requests,
                    'failed' => (int) $r->failed,
                    'tokens' => (int) $r->tokens,
                    'cost_usd' => $usd,
                    'cost_local' => round($usd * $localRate, 4),
                    'cost_sar' => round((float) $r->cost_sar, 4),
                ];
            });

        $byModel = AiUsageRecord::where('usage_date', '>=', $since)
            ->selectRaw('provider_slug, model_identifier, SUM(requests_count) as requests, SUM(failed_count) as failed, SUM(total_tokens) as tokens, SUM(estimated_cost_usd) as cost_usd, SUM(estimated_cost_sar) as cost_sar')
            ->groupBy('provider_slug', 'model_identifier')
            ->orderByDesc('requests')
            ->limit(12)
            ->get()
            ->map(function ($r) use ($localRate) {
                $usd = round((float) $r->cost_usd, 4);
                return [
                    'provider_slug' => $r->provider_slug,
                    'model_identifier' => $r->model_identifier,
                    'requests' => (int) $r->requests,
                    'failed' => (int) $r->failed,
                    'tokens' => (int) $r->tokens,
                    'cost_usd' => $usd,
                    'cost_local' => round($usd * $localRate, 4),
                    'cost_sar' => round((float) $r->cost_sar, 4),
                ];
            });

        $providers = AiProvider::withCount('models')->orderBy('priority')->get();
        $monthlyBudget = (float) ($this->config->getSetting('global_monthly_spending_limit_usd', 250) ?: 0);
        $warningPct = (int) ($this->config->getSetting('warning_threshold_percent', 80) ?: 80);
        $monthSpend = round((float) ($monthAgg->cost_usd ?? 0), 4);
        $budgetUtilizationPct = $monthlyBudget > 0 ? round(($monthSpend / $monthlyBudget) * 100, 1) : 0.0;

        $monthReqs = (int) ($monthAgg->requests ?? 0);
        $avgLatency = $monthReqs > 0 ? (int) round(((int) ($monthAgg->total_ms ?? 0)) / $monthReqs) : 0;

        $todaySpendUsd = round((float) ($todayAgg->cost_usd ?? 0), 4);

        return $this->successResponse([
            'master_enabled' => $this->config->isMasterEnabled(),
            'cost_currency' => $costCurrency,
            'kpis' => [
                'today_requests' => (int) ($todayAgg->requests ?? 0),
                'today_tokens' => (int) ($todayAgg->tokens ?? 0),
                'today_cost_usd' => $todaySpendUsd,
                'today_cost_local' => round($todaySpendUsd * $localRate, 4),
                'today_cost_sar' => round((float) ($todayAgg->cost_sar ?? 0), 4),
                'month_requests' => $monthReqs,
                'month_failed' => (int) ($monthAgg->failed ?? 0),
                'month_fallbacks' => (int) ($monthAgg->fallbacks ?? 0),
                'month_tokens' => (int) ($monthAgg->tokens ?? 0),
                'month_cost_usd' => $monthSpend,
                'month_cost_local' => round($monthSpend * $localRate, 4),
                'month_cost_sar' => round((float) ($monthAgg->cost_sar ?? 0), 4),
                'cost_currency_code' => $costCurrency['code'],
                'cost_currency_symbol' => $costCurrency['symbol'],
                'cost_currency_rate' => $localRate,
                'avg_latency_ms' => $avgLatency,
                'active_providers_count' => $providers->where('is_active', true)->count(),
                'total_providers_count' => $providers->count(),
                'active_models_count' => AiModel::where('is_active', true)->count(),
                'enabled_features_count' => AiFeatureSetting::where('is_enabled', true)->where('feature_key', '!=', 'ai_garage_recommendations')->count(),
                'total_conversations' => AiConversation::count(),
                'safety_events_30d' => AiSafetyEvent::where('created_at', '>=', now()->subDays(30))->count(),
                'monthly_budget_usd' => $monthlyBudget,
                'budget_utilization_pct' => $budgetUtilizationPct,
                'budget_warning_triggered' => $monthlyBudget > 0 && $budgetUtilizationPct >= $warningPct,
            ],
            'providers_health' => $providers->map(fn (AiProvider $p) => [
                'id' => $p->id,
                'slug' => $p->slug,
                'driver' => $p->driver,
                'display_name' => $p->display_name,
                'is_active' => $p->is_active,
                'is_default' => $p->is_default,
                'priority' => $p->priority,
                'has_api_key' => $p->has_api_key,
                'connection_status' => $p->connection_status,
                'last_tested_at' => $p->last_tested_at?->toIso8601String(),
                'last_test_latency_ms' => $p->last_test_latency_ms,
                'models_count' => $p->models_count,
            ])->values(),
            'daily_trend' => $dailyTrend,
            'by_provider' => $byProvider,
            'by_feature' => $byFeature,
            'by_model' => $byModel,
            'settings' => $this->serializeSettings(),
        ]);
    }

    /**
     * PATCH /api/v1/admin/ai/master-toggle
     */
    public function toggleMaster(Request $request)
    {
        $validated = $request->validate([
            'enabled' => 'required|boolean',
        ]);

        $admin = $request->user();
        $old = $this->config->isMasterEnabled();
        $target = (bool) $validated['enabled'];
        \App\Services\ModuleManager::toggle('ai', $target, $admin);
        $this->config->setSetting('ai_enabled', $target, 'boolean', 'general', null, $admin?->id);

        $this->auditLog->record(
            action: 'ai.master_switch.updated',
            auditable: null,
            oldValues: ['ai_enabled' => $old],
            newValues: ['ai_enabled' => (bool) $validated['enabled']],
            actorId: $admin?->id,
            actorType: $admin?->user_type
        );

        return $this->successResponse([
            'master_enabled' => $this->config->isMasterEnabled(),
            'public_status' => $this->config->getPublicStatus(),
        ], $validated['enabled'] ? 'AI system enabled.' : 'AI system disabled. Standard ecomerceNext features remain active.');
    }

    /**
     * GET /api/v1/admin/ai/settings
     */
    public function getSettings()
    {
        return $this->successResponse($this->serializeSettings());
    }

    /**
     * PUT /api/v1/admin/ai/settings
     */
    public function updateSettings(Request $request)
    {
        $validated = $request->validate([
            'ai_enabled' => 'sometimes|boolean',
            'default_routing_strategy' => 'sometimes|in:manual,default,priority,cost_aware,capability_aware',
            'global_daily_request_limit' => 'sometimes|nullable|integer|min:1|max:10000000',
            'global_monthly_request_limit' => 'sometimes|nullable|integer|min:1|max:100000000',
            'global_daily_token_limit' => 'sometimes|nullable|integer|min:1000',
            'global_monthly_spending_limit_usd' => 'sometimes|nullable|numeric|min:0',
            'warning_threshold_percent' => 'sometimes|integer|min:10|max:100',
            'ai_cost_currency_code' => 'sometimes|nullable|string|max:10',
            'ai_cost_currency_rate' => 'sometimes|nullable|numeric|min:0.0001|max:100000',
            'sar_per_usd' => 'sometimes|numeric|min:0.0001|max:100000',
            'retention_days' => 'sometimes|integer|min:1|max:3650',
            'guest_daily_limit' => 'sometimes|integer|min:0|max:10000',
            'daily_chat_limit_customer' => 'sometimes|integer|min:0|max:10000',
            'daily_chat_limit_guest' => 'sometimes|integer|min:0|max:10000',
            'allow_guest_access' => 'sometimes|boolean',
            'allowed_languages' => 'sometimes|array|min:1',
            'allowed_languages.*' => 'in:en,ar,bn',
            'safety_extra_keywords' => 'sometimes|array',
            'safety_custom_notice_en' => 'sometimes|nullable|string|max:600',
            'safety_custom_notice_ar' => 'sometimes|nullable|string|max:600',
            'scope_validation_enabled' => 'sometimes|boolean',
            'scope_allowed_topics' => 'sometimes|array',
            'scope_allowed_topics.*' => 'string|max:80',
            'scope_blocked_topics' => 'sometimes|array',
            'scope_blocked_topics.*' => 'string|max:80',
            'scope_refusal_message_en' => 'sometimes|nullable|string|max:600',
            'scope_refusal_message_ar' => 'sometimes|nullable|string|max:600',
            'scope_refusal_message_bn' => 'sometimes|nullable|string|max:600',
        ]);

        $typeMap = [
            'ai_enabled' => ['boolean', 'general'],
            'default_routing_strategy' => ['string', 'routing'],
            'global_daily_request_limit' => ['integer', 'limits'],
            'global_monthly_request_limit' => ['integer', 'limits'],
            'global_daily_token_limit' => ['integer', 'limits'],
            'global_monthly_spending_limit_usd' => ['float', 'costs'],
            'warning_threshold_percent' => ['integer', 'costs'],
            'ai_cost_currency_code' => ['string', 'costs'],
            'ai_cost_currency_rate' => ['float', 'costs'],
            'sar_per_usd' => ['float', 'costs'],
            'retention_days' => ['integer', 'security'],
            'guest_daily_limit' => ['integer', 'limits'],
            'daily_chat_limit_customer' => ['integer', 'limits'],
            'daily_chat_limit_guest' => ['integer', 'limits'],
            'allow_guest_access' => ['boolean', 'security'],
            'allowed_languages' => ['json', 'languages'],
            'safety_extra_keywords' => ['json', 'safety'],
            'safety_custom_notice_en' => ['string', 'safety'],
            'safety_custom_notice_ar' => ['string', 'safety'],
            'scope_validation_enabled' => ['boolean', 'scope'],
            'scope_allowed_topics' => ['json', 'scope'],
            'scope_blocked_topics' => ['json', 'scope'],
            'scope_refusal_message_en' => ['string', 'scope'],
            'scope_refusal_message_ar' => ['string', 'scope'],
            'scope_refusal_message_bn' => ['string', 'scope'],
        ];

        $admin = $request->user();
        foreach ($validated as $key => $val) {
            [$type, $group] = $typeMap[$key];
            $this->config->setSetting($key, $val, $type, $group, null, $admin?->id);
        }

        $this->auditLog->record(
            action: 'ai.settings.updated',
            auditable: null,
            newValues: $validated,
            actorId: $admin?->id,
            actorType: $admin?->user_type
        );

        return $this->successResponse($this->serializeSettings(), 'AI settings updated.');
    }

    /**
     * GET /api/v1/admin/ai/logs
     */
    public function logs(Request $request)
    {
        $perPage = max(10, min(100, (int) $request->input('per_page', 25)));
        $query = AiRequestLog::with('user:id,name,email')->orderByDesc('id');

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('provider_slug')) {
            $query->where('provider_slug', $request->input('provider_slug'));
        }
        if ($request->filled('feature_key')) {
            $query->where('feature_key', $request->input('feature_key'));
        }
        if ($request->filled('error_category')) {
            $query->where('error_category', $request->input('error_category'));
        }
        if ($request->boolean('fallback_only')) {
            $query->where('was_fallback', true);
        }
        if ($request->filled('q')) {
            $q = trim((string) $request->input('q'));
            $query->where(function ($sub) use ($q) {
                $sub->where('model_identifier', 'like', "%{$q}%")
                    ->orWhere('provider_slug', 'like', "%{$q}%")
                    ->orWhere('error_message', 'like', "%{$q}%")
                    ->orWhere('request_uuid', 'like', "%{$q}%");
            });
        }

        $paginator = $query->paginate($perPage);

        return $this->paginatedResponse($paginator, $paginator->items());
    }

    /**
     * GET /api/v1/admin/ai/safety
     */
    public function safetyOverview(Request $request)
    {
        $perPage = max(10, min(100, (int) $request->input('per_page', 20)));
        $eventsQuery = AiSafetyEvent::with('user:id,name,email')->orderByDesc('id');

        if ($request->filled('category')) {
            $eventsQuery->where('category', $request->input('category'));
        }
        if ($request->filled('severity')) {
            $eventsQuery->where('severity', $request->input('severity'));
        }

        $events = $eventsQuery->paginate($perPage);

        $categoryCounts = AiSafetyEvent::select('category', DB::raw('COUNT(*) as total'))
            ->groupBy('category')
            ->pluck('total', 'category');

        return $this->successResponse([
            'immutable_policy' => CommerceSafetyService::IMMUTABLE_SAFETY_DIRECTIVE,
            'categories' => $this->safety->getCategoryCatalog(),
            'category_counts' => $categoryCounts,
            'config' => [
                'safety_extra_keywords' => $this->config->getSetting('safety_extra_keywords', []),
                'safety_custom_notice_en' => $this->config->getSetting('safety_custom_notice_en', ''),
                'safety_custom_notice_ar' => $this->config->getSetting('safety_custom_notice_ar', ''),
                'retention_days' => $this->config->getSetting('retention_days', 90),
                'scope_validation_enabled' => (bool) $this->config->getSetting('scope_validation_enabled', true),
                'scope_allowed_topics' => $this->config->getSetting('scope_allowed_topics', []),
                'scope_blocked_topics' => $this->config->getSetting('scope_blocked_topics', []),
                'scope_refusal_message_en' => $this->config->getSetting('scope_refusal_message_en', ''),
                'scope_refusal_message_ar' => $this->config->getSetting('scope_refusal_message_ar', ''),
                'scope_refusal_message_bn' => $this->config->getSetting('scope_refusal_message_bn', ''),
            ],
            'events' => [
                'items' => $events->items(),
                'meta' => [
                    'current_page' => $events->currentPage(),
                    'last_page' => $events->lastPage(),
                    'per_page' => $events->perPage(),
                    'total' => $events->total(),
                ],
            ],
        ]);
    }

    private function serializeSettings(): array
    {
        $out = [];
        foreach ($this->config->getAllSettings() as $key => $row) {
            $out[$key] = $row->castValue();
        }
        return $out;
    }
}
