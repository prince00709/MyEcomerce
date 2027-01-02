<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiModel;
use App\Models\AI\AiModelPricing;
use App\Services\AI\AiConfigService;
use App\Services\AuditLogService;
use App\Services\ModuleManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminAiFeatureController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private readonly AiConfigService $config,
        private readonly AuditLogService $auditLog,
    ) {}

    /**
     * GET /api/v1/admin/ai/features
     */
    public function index()
    {
        $features = AiFeatureSetting::with([
            'primaryProvider:id,slug,display_name,is_active',
            'primaryModel:id,ai_provider_id,model_identifier,display_name,capabilities,is_active',
            'secondaryProvider:id,slug,display_name,is_active',
            'secondaryModel:id,ai_provider_id,model_identifier,display_name,capabilities,is_active',
            'promptTemplate:id,key,name,active_version_id',
        ])
            ->where('feature_key', '!=', 'ai_garage_recommendations')
            ->orderBy('sort_order')
            ->get()
            ->map(function (AiFeatureSetting $feature) {
                $moduleKey = AiFeatureSetting::moduleKeyFor($feature->feature_key);
                $feature->setAttribute('module_key', $moduleKey);
                $feature->setAttribute('effective_enabled', $this->config->isFeatureEnabled($feature->feature_key));
                return $feature;
            });

        return $this->successResponse([
            'master_enabled' => $this->config->isMasterEnabled(),
            'modules' => ModuleManager::aiModulesStatus(),
            'features' => $features,
        ]);
    }

    /**
     * PUT /api/v1/admin/ai/features/{featureKey}
     */
    public function update(Request $request, string $featureKey)
    {
        if ($featureKey === 'ai_garage_recommendations') {
            abort(404, 'Removed legacy AI feature.');
        }

        $feature = AiFeatureSetting::where('feature_key', $featureKey)->first();
        if (!$feature && isset(AiFeatureSetting::LEGACY_KEY_MAP[$featureKey])) {
            $feature = AiFeatureSetting::where('feature_key', AiFeatureSetting::LEGACY_KEY_MAP[$featureKey])->first();
        }
        if (!$feature) {
            abort(404, 'AI feature not found.');
        }

        $validated = $request->validate([
            'is_enabled' => 'sometimes|boolean',
            'primary_provider_id' => 'sometimes|nullable|exists:ai_providers,id',
            'primary_model_id' => 'sometimes|nullable|exists:ai_models,id',
            'secondary_provider_id' => 'sometimes|nullable|exists:ai_providers,id',
            'secondary_model_id' => 'sometimes|nullable|exists:ai_models,id',
            'routing_strategy' => 'sometimes|in:manual,default,priority,cost_aware,capability_aware',
            'fallback_enabled' => 'sometimes|boolean',
            'max_retries' => 'sometimes|integer|min:0|max:3',
            'timeout_seconds' => 'sometimes|integer|min:5|max:180',
            'prompt_template_id' => 'sometimes|nullable|exists:ai_prompt_templates,id',
            'daily_request_limit' => 'sometimes|nullable|integer|min:1',
            'monthly_request_limit' => 'sometimes|nullable|integer|min:1',
            'per_customer_daily_limit' => 'sometimes|nullable|integer|min:1',
            'max_tokens' => 'sometimes|integer|min:64|max:32000',
            'temperature' => 'sometimes|numeric|min:0|max:2',
            'config' => 'sometimes|nullable|array',
        ]);

        // Ensure chosen models match required capabilities if set (prevent misconfiguration)
        $reqCaps = (array) ($feature->required_capabilities ?? ['chat']);
        foreach (['primary_model_id', 'secondary_model_id'] as $field) {
            if (!empty($validated[$field])) {
                $m = AiModel::find((int) $validated[$field]);
                if ($m && !$m->supportsAllCapabilities($reqCaps)) {
                    return $this->errorResponse(
                        "Model [{$m->display_name}] does not support required capabilities [" . implode(', ', $reqCaps) . "] for {$feature->name_en}.",
                        422
                    );
                }
            }
        }

        $admin = $request->user();
        $old = $feature->only(['is_enabled', 'primary_provider_id', 'primary_model_id', 'routing_strategy', 'fallback_enabled']);
        $feature->fill($validated);
        $feature->updated_by = $admin?->id;
        $feature->save();

        if (array_key_exists('is_enabled', $validated)) {
            $moduleKey = AiFeatureSetting::moduleKeyFor($feature->feature_key);
            if ($moduleKey) {
                ModuleManager::syncModuleActivationFromAi($moduleKey, (bool) $validated['is_enabled'], $admin);
            }
        }

        AiConfigService::clearCache();

        $this->auditLog->record(
            action: 'ai.feature.updated',
            auditable: $feature,
            oldValues: $old,
            newValues: $validated,
            actorId: $admin?->id,
            actorType: $admin?->user_type
        );

        return $this->successResponse(
            $feature->fresh(['primaryProvider', 'primaryModel', 'secondaryProvider', 'secondaryModel', 'promptTemplate']),
            'AI feature configuration updated.'
        );
    }

    /**
     * GET /api/v1/admin/ai/pricing
     */
    public function listPricing()
    {
        $models = AiModel::with(['provider:id,slug,display_name', 'activePricing'])
            ->orderBy('ai_provider_id')
            ->orderBy('priority')
            ->get();

        $costCurrency = $this->config->resolveCostCurrency();

        return $this->successResponse([
            'cost_currency' => $costCurrency,
            'cost_currency_code' => $costCurrency['code'],
            'cost_currency_symbol' => $costCurrency['symbol'],
            'cost_currency_rate' => $costCurrency['rate_per_usd'],
            'sar_per_usd' => $costCurrency['rate_per_usd'],
            'global_monthly_spending_limit_usd' => (float) ($this->config->getSetting('global_monthly_spending_limit_usd', 250) ?: 0),
            'warning_threshold_percent' => (int) ($this->config->getSetting('warning_threshold_percent', 80) ?: 80),
            'models' => $models,
        ]);
    }

    /**
     * PUT /api/v1/admin/ai/pricing/{modelId}
     */
    public function upsertPricing(Request $request, int $modelId)
    {
        $model = AiModel::findOrFail($modelId);
        $validated = $request->validate([
            'input_cost_per_1m_usd' => 'required|numeric|min:0',
            'output_cost_per_1m_usd' => 'required|numeric|min:0',
            'image_cost_usd' => 'nullable|numeric|min:0',
            'cost_currency_rate' => 'nullable|numeric|min:0.0001|max:100000',
            'sar_rate' => 'nullable|numeric|min:0.0001|max:100000',
            'notes' => 'nullable|string|max:255',
        ]);

        $costCurrency = $this->config->resolveCostCurrency();
        $resolvedRate = (float) ($validated['cost_currency_rate'] ?? $validated['sar_rate'] ?? $costCurrency['rate_per_usd']);

        $pricing = DB::transaction(function () use ($model, $validated, $resolvedRate) {
            AiModelPricing::where('ai_model_id', $model->id)->where('is_active', true)->update(['is_active' => false]);

            return AiModelPricing::create([
                'ai_model_id' => $model->id,
                'input_cost_per_1m_usd' => (float) $validated['input_cost_per_1m_usd'],
                'output_cost_per_1m_usd' => (float) $validated['output_cost_per_1m_usd'],
                'image_cost_usd' => (float) ($validated['image_cost_usd'] ?? 0),
                'currency_code' => 'USD',
                'sar_rate' => $resolvedRate,
                'effective_from' => now(),
                'is_active' => true,
                'notes' => $validated['notes'] ?? null,
            ]);
        });

        AiConfigService::clearCache();

        return $this->successResponse($pricing->load('model.provider'), 'Model pricing updated.');
    }
}
