<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\AI\AiModel;
use App\Models\AI\AiModelPricing;
use App\Models\AI\AiProvider;
use App\Services\AI\AiConfigService;
use App\Services\AI\AiGatewayService;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\Security\AiCredentialService;
use App\Services\AI\Security\EndpointSecurityValidator;
use App\Services\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdminAiProviderController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private readonly AiCredentialService $credentials,
        private readonly EndpointSecurityValidator $endpointValidator,
        private readonly AiGatewayService $gateway,
        private readonly AuditLogService $auditLog,
    ) {}

    /**
     * GET /api/v1/admin/ai/providers
     */
    public function index()
    {
        $providers = AiProvider::with(['models.activePricing'])
            ->orderBy('priority')
            ->orderBy('id')
            ->get();

        return $this->successResponse([
            'providers' => $providers,
            'supported_drivers' => [
                ['driver' => AiProvider::DRIVER_OPENAI, 'label' => 'OpenAI', 'default_base_url' => 'https://api.openai.com/v1', 'default_auth_type' => 'bearer'],
                ['driver' => AiProvider::DRIVER_GOOGLE_AI_STUDIO, 'label' => 'Google AI Studio (Gemini)', 'default_base_url' => 'https://generativelanguage.googleapis.com/v1beta', 'default_auth_type' => 'x_goog_api_key'],
                ['driver' => AiProvider::DRIVER_GEMINI, 'label' => 'Google Gemini API', 'default_base_url' => 'https://generativelanguage.googleapis.com/v1beta', 'default_auth_type' => 'x_goog_api_key'],
                ['driver' => AiProvider::DRIVER_DEEPSEEK, 'label' => 'DeepSeek', 'default_base_url' => 'https://api.deepseek.com/v1', 'default_auth_type' => 'bearer'],
                ['driver' => AiProvider::DRIVER_ANTHROPIC, 'label' => 'Anthropic Claude', 'default_base_url' => 'https://api.anthropic.com/v1', 'default_auth_type' => 'x_api_key'],
                ['driver' => AiProvider::DRIVER_CUSTOM_OPENAI, 'label' => 'Custom OpenAI-Compatible API', 'default_base_url' => '', 'default_auth_type' => 'bearer'],
            ],
        ]);
    }

    /**
     * POST /api/v1/admin/ai/providers
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'slug' => 'nullable|string|max:80|unique:ai_providers,slug',
            'driver' => ['required', Rule::in(AiProvider::VALID_DRIVERS)],
            'display_name' => 'required|string|max:191',
            'api_key' => 'nullable|string|max:500',
            'api_base_url' => 'nullable|string|max:500',
            'auth_type' => 'nullable|in:bearer,x_goog_api_key,query_key,x_api_key,custom_header',
            'extra_headers' => 'nullable|array',
            'classification' => 'nullable|in:free,paid,custom',
            'is_active' => 'nullable|boolean',
            'is_default' => 'nullable|boolean',
            'priority' => 'nullable|integer|min:1|max:9999',
            'default_temperature' => 'nullable|numeric|min:0|max:2',
            'max_output_tokens' => 'nullable|integer|min:64|max:128000',
            'timeout_seconds' => 'nullable|integer|min:5|max:180',
            'daily_request_limit' => 'nullable|integer|min:1',
            'monthly_request_limit' => 'nullable|integer|min:1',
            'monthly_spending_limit_usd' => 'nullable|numeric|min:0',
            'default_model_identifier' => 'nullable|string|max:191',
        ]);

        if (!empty($validated['api_base_url'])) {
            try {
                $validated['api_base_url'] = $this->endpointValidator->validateBaseUrl($validated['api_base_url']);
            } catch (AiProviderException $e) {
                return $this->errorResponse($e->getMessage(), 422);
            }
        } elseif ($validated['driver'] === AiProvider::DRIVER_CUSTOM_OPENAI) {
            return $this->errorResponse('API base URL is required for custom API-compatible providers.', 422);
        }

        $slug = !empty($validated['slug'])
            ? Str::slug($validated['slug'])
            : Str::slug($validated['display_name']);
        $baseSlug = $slug ?: 'ai-provider';
        $i = 1;
        while (AiProvider::withTrashed()->where('slug', $slug)->exists()) {
            $slug = $baseSlug . '-' . $i++;
        }

        $admin = $request->user();

        $provider = DB::transaction(function () use ($validated, $slug, $admin) {
            if (!empty($validated['is_default'])) {
                AiProvider::query()->update(['is_default' => false]);
            }

            $provider = AiProvider::create([
                'slug' => $slug,
                'driver' => $validated['driver'],
                'display_name' => trim($validated['display_name']),
                'api_key_encrypted' => $this->credentials->encryptSecret($validated['api_key'] ?? null),
                'api_key_last4' => $this->credentials->extractLast4($validated['api_key'] ?? null),
                'api_base_url' => $validated['api_base_url'] ?? null,
                'auth_type' => $validated['auth_type'] ?? ($validated['driver'] === AiProvider::DRIVER_ANTHROPIC ? 'x_api_key' : (in_array($validated['driver'], [AiProvider::DRIVER_GEMINI, AiProvider::DRIVER_GOOGLE_AI_STUDIO], true) ? 'x_goog_api_key' : 'bearer')),
                'extra_headers_encrypted' => $this->credentials->encryptHeaders($validated['extra_headers'] ?? null),
                'classification' => $validated['classification'] ?? 'paid',
                'is_active' => (bool) ($validated['is_active'] ?? false),
                'is_default' => (bool) ($validated['is_default'] ?? false),
                'priority' => (int) ($validated['priority'] ?? 100),
                'default_temperature' => (float) ($validated['default_temperature'] ?? 0.30),
                'max_output_tokens' => (int) ($validated['max_output_tokens'] ?? 2048),
                'timeout_seconds' => (int) ($validated['timeout_seconds'] ?? 30),
                'daily_request_limit' => $validated['daily_request_limit'] ?? null,
                'monthly_request_limit' => $validated['monthly_request_limit'] ?? null,
                'monthly_spending_limit_usd' => $validated['monthly_spending_limit_usd'] ?? null,
                'created_by' => $admin?->id,
                'updated_by' => $admin?->id,
            ]);

            if (!empty($validated['default_model_identifier'])) {
                AiModel::create([
                    'ai_provider_id' => $provider->id,
                    'model_identifier' => trim($validated['default_model_identifier']),
                    'display_name' => trim($validated['default_model_identifier']),
                    'classification' => $provider->classification,
                    'capabilities' => ['chat', 'streaming'],
                    'max_output_tokens' => $provider->max_output_tokens,
                    'default_temperature' => $provider->default_temperature,
                    'priority' => 10,
                    'is_active' => true,
                    'is_default' => true,
                    'source' => 'manual',
                ]);
            }

            return $provider->load('models.activePricing');
        });

        AiConfigService::clearCache();
        $this->auditLog->record(
            action: 'ai.provider.created',
            auditable: $provider,
            oldValues: null,
            newValues: ['slug' => $provider->slug, 'driver' => $provider->driver],
            actorId: $admin?->id,
            actorType: $admin?->user_type
        );

        return $this->successResponse($provider, 'AI provider created.', 201);
    }

    /**
     * PUT /api/v1/admin/ai/providers/{id}
     */
    public function update(Request $request, int $id)
    {
        $provider = AiProvider::findOrFail($id);

        $validated = $request->validate([
            'driver' => ['sometimes', Rule::in(AiProvider::VALID_DRIVERS)],
            'display_name' => 'sometimes|string|max:191',
            'api_key' => 'sometimes|nullable|string|max:500',
            'clear_api_key' => 'sometimes|boolean',
            'api_base_url' => 'sometimes|nullable|string|max:500',
            'auth_type' => 'sometimes|in:bearer,x_goog_api_key,query_key,x_api_key,custom_header',
            'extra_headers' => 'sometimes|nullable|array',
            'classification' => 'sometimes|in:free,paid,custom',
            'is_active' => 'sometimes|boolean',
            'is_default' => 'sometimes|boolean',
            'priority' => 'sometimes|integer|min:1|max:9999',
            'default_temperature' => 'sometimes|numeric|min:0|max:2',
            'max_output_tokens' => 'sometimes|integer|min:64|max:128000',
            'timeout_seconds' => 'sometimes|integer|min:5|max:180',
            'daily_request_limit' => 'sometimes|nullable|integer|min:1',
            'monthly_request_limit' => 'sometimes|nullable|integer|min:1',
            'monthly_spending_limit_usd' => 'sometimes|nullable|numeric|min:0',
        ]);

        if (array_key_exists('api_base_url', $validated) && !empty($validated['api_base_url'])) {
            try {
                $validated['api_base_url'] = $this->endpointValidator->validateBaseUrl($validated['api_base_url']);
            } catch (AiProviderException $e) {
                return $this->errorResponse($e->getMessage(), 422);
            }
        }

        $admin = $request->user();

        DB::transaction(function () use ($provider, $validated, $admin) {
            if (!empty($validated['is_default'])) {
                AiProvider::where('id', '!=', $provider->id)->update(['is_default' => false]);
            }

            if (!empty($validated['clear_api_key'])) {
                $provider->api_key_encrypted = null;
                $provider->api_key_last4 = null;
            } elseif (!empty($validated['api_key'])) {
                $provider->api_key_encrypted = $this->credentials->encryptSecret($validated['api_key']);
                $provider->api_key_last4 = $this->credentials->extractLast4($validated['api_key']);
            }

            if (array_key_exists('extra_headers', $validated)) {
                $provider->extra_headers_encrypted = $this->credentials->encryptHeaders($validated['extra_headers']);
            }

            unset($validated['api_key'], $validated['clear_api_key'], $validated['extra_headers']);
            $provider->fill($validated);
            $provider->updated_by = $admin?->id;
            $provider->save();
        });

        AiConfigService::clearCache();
        $this->auditLog->record(
            action: 'ai.provider.updated',
            auditable: $provider,
            oldValues: null,
            newValues: ['slug' => $provider->slug, 'is_active' => $provider->is_active],
            actorId: $admin?->id,
            actorType: $admin?->user_type
        );

        return $this->successResponse($provider->fresh('models.activePricing'), 'AI provider updated.');
    }

    /**
     * DELETE /api/v1/admin/ai/providers/{id}
     */
    public function destroy(Request $request, int $id)
    {
        $provider = AiProvider::findOrFail($id);
        $admin = $request->user();
        $slug = $provider->slug;
        $provider->delete();

        AiConfigService::clearCache();
        $this->auditLog->record(
            action: 'ai.provider.deleted',
            auditable: $provider,
            oldValues: ['slug' => $slug],
            newValues: null,
            actorId: $admin?->id,
            actorType: $admin?->user_type
        );

        return $this->successResponse(null, 'AI provider deleted.');
    }

    /**
     * POST /api/v1/admin/ai/providers/{id}/test
     */
    public function testConnection(Request $request, int $id)
    {
        $provider = AiProvider::with('models')->findOrFail($id);
        $model = $request->filled('model_id')
            ? AiModel::where('ai_provider_id', $provider->id)->find((int) $request->input('model_id'))
            : null;

        $result = $this->gateway->testProviderConnection($provider, $model);

        return $this->successResponse([
            'provider' => $provider->fresh(),
            'test_result' => $result,
        ], $result['ok'] ? 'Provider connection verified.' : 'Provider connection test failed.');
    }

    /**
     * POST /api/v1/admin/ai/providers/{id}/discover-models
     */
    public function discoverModels(Request $request, int $id)
    {
        $provider = AiProvider::findOrFail($id);
        $activateNew = $request->boolean('activate_new', true);

        try {
            $models = $this->gateway->discoverAndSyncModels($provider, $activateNew);
        } catch (AiProviderException $e) {
            return $this->errorResponse($e->getMessage(), $e->httpStatus ?: 422);
        }

        AiConfigService::clearCache();

        return $this->successResponse([
            'discovered_count' => count($models),
            'models' => $provider->models()->with('activePricing')->orderBy('priority')->get(),
        ], 'Discovered ' . count($models) . ' model(s) from ' . $provider->display_name . '.');
    }

    /**
     * GET /api/v1/admin/ai/models
     */
    public function listModels(Request $request)
    {
        $query = AiModel::with(['provider:id,slug,driver,display_name,is_active', 'activePricing'])
            ->orderBy('priority')
            ->orderBy('id');

        if ($request->filled('ai_provider_id')) {
            $query->where('ai_provider_id', (int) $request->input('ai_provider_id'));
        }
        if ($request->filled('classification')) {
            $query->where('classification', $request->input('classification'));
        }

        return $this->successResponse($query->get());
    }

    /**
     * POST /api/v1/admin/ai/models
     */
    public function storeModel(Request $request)
    {
        $validated = $request->validate([
            'ai_provider_id' => 'required|exists:ai_providers,id',
            'model_identifier' => 'required|string|max:191',
            'display_name' => 'required|string|max:191',
            'classification' => 'required|in:free,paid,custom',
            'capabilities' => 'required|array|min:1',
            'capabilities.*' => 'in:chat,vision,streaming,json_mode,audio,tools',
            'context_window' => 'nullable|integer|min:256',
            'max_output_tokens' => 'nullable|integer|min:64|max:128000',
            'default_temperature' => 'nullable|numeric|min:0|max:2',
            'timeout_seconds' => 'nullable|integer|min:5|max:180',
            'priority' => 'nullable|integer|min:1|max:9999',
            'is_active' => 'nullable|boolean',
            'is_default' => 'nullable|boolean',
            'input_cost_per_1m_usd' => 'nullable|numeric|min:0',
            'output_cost_per_1m_usd' => 'nullable|numeric|min:0',
            'image_cost_usd' => 'nullable|numeric|min:0',
        ]);

        $model = DB::transaction(function () use ($validated) {
            if (!empty($validated['is_default'])) {
                AiModel::where('ai_provider_id', $validated['ai_provider_id'])->update(['is_default' => false]);
            }

            $model = AiModel::create([
                'ai_provider_id' => (int) $validated['ai_provider_id'],
                'model_identifier' => trim($validated['model_identifier']),
                'display_name' => trim($validated['display_name']),
                'classification' => $validated['classification'],
                'capabilities' => array_values(array_unique($validated['capabilities'])),
                'context_window' => $validated['context_window'] ?? null,
                'max_output_tokens' => (int) ($validated['max_output_tokens'] ?? 2048),
                'default_temperature' => (float) ($validated['default_temperature'] ?? 0.30),
                'timeout_seconds' => $validated['timeout_seconds'] ?? null,
                'priority' => (int) ($validated['priority'] ?? 100),
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'is_default' => (bool) ($validated['is_default'] ?? false),
                'source' => 'manual',
            ]);

            if (isset($validated['input_cost_per_1m_usd']) || isset($validated['output_cost_per_1m_usd'])) {
                AiModelPricing::create([
                    'ai_model_id' => $model->id,
                    'input_cost_per_1m_usd' => (float) ($validated['input_cost_per_1m_usd'] ?? 0),
                    'output_cost_per_1m_usd' => (float) ($validated['output_cost_per_1m_usd'] ?? 0),
                    'image_cost_usd' => (float) ($validated['image_cost_usd'] ?? 0),
                    'currency_code' => 'USD',
                    'sar_rate' => 3.7500,
                    'effective_from' => now(),
                    'is_active' => true,
                ]);
            }

            return $model->load(['provider:id,slug,driver,display_name', 'activePricing']);
        });

        AiConfigService::clearCache();

        return $this->successResponse($model, 'AI model registered.', 201);
    }

    /**
     * PUT /api/v1/admin/ai/models/{id}
     */
    public function updateModel(Request $request, int $id)
    {
        $model = AiModel::findOrFail($id);

        $validated = $request->validate([
            'model_identifier' => 'sometimes|string|max:191',
            'display_name' => 'sometimes|string|max:191',
            'classification' => 'sometimes|in:free,paid,custom',
            'capabilities' => 'sometimes|array|min:1',
            'capabilities.*' => 'in:chat,vision,streaming,json_mode,audio,tools',
            'context_window' => 'sometimes|nullable|integer|min:256',
            'max_output_tokens' => 'sometimes|integer|min:64|max:128000',
            'default_temperature' => 'sometimes|numeric|min:0|max:2',
            'timeout_seconds' => 'sometimes|nullable|integer|min:5|max:180',
            'priority' => 'sometimes|integer|min:1|max:9999',
            'is_active' => 'sometimes|boolean',
            'is_default' => 'sometimes|boolean',
        ]);

        DB::transaction(function () use ($model, $validated) {
            if (!empty($validated['is_default'])) {
                AiModel::where('ai_provider_id', $model->ai_provider_id)
                    ->where('id', '!=', $model->id)
                    ->update(['is_default' => false]);
            }
            $model->fill($validated);
            $model->save();
        });

        AiConfigService::clearCache();

        return $this->successResponse($model->fresh(['provider:id,slug,driver,display_name', 'activePricing']), 'AI model updated.');
    }

    /**
     * DELETE /api/v1/admin/ai/models/{id}
     */
    public function destroyModel(int $id)
    {
        $model = AiModel::findOrFail($id);
        $model->delete();
        AiConfigService::clearCache();

        return $this->successResponse(null, 'AI model deleted.');
    }
}
