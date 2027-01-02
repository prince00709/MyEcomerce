<?php

namespace App\Services\AI;

use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiProvider;
use App\Models\AI\AiSetting;
use App\Services\MarketplaceConfigService;
use App\Services\ModuleManager;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AiConfigService
{
    public const SETTINGS_CACHE_KEY = 'ecomercenext_ai_settings_v1';
    public const FEATURES_CACHE_KEY = 'ecomercenext_ai_features_v1';

    public static function clearCache(): void
    {
        Cache::forget(self::SETTINGS_CACHE_KEY);
        Cache::forget(self::FEATURES_CACHE_KEY);
    }

    public function getAllSettings(): Collection
    {
        if (!Schema::hasTable('ai_settings')) {
            return collect();
        }

        return Cache::remember(self::SETTINGS_CACHE_KEY, 300, function () {
            return AiSetting::all()->keyBy('key');
        });
    }

    public function getSetting(string $key, mixed $default = null): mixed
    {
        $row = $this->getAllSettings()->get($key);
        return $row ? $row->castValue() : $default;
    }

    public function setSetting(string $key, mixed $value, string $valueType = 'string', string $group = 'general', ?string $description = null, ?int $updatedBy = null): AiSetting
    {
        $encoded = AiSetting::encodeValue($value, $valueType);
        $setting = AiSetting::updateOrCreate(
            ['key' => $key],
            [
                'value' => $encoded,
                'value_type' => $valueType,
                'group' => $group,
                'description' => $description,
                'updated_by' => $updatedBy,
            ]
        );

        if ($key === 'ai_enabled') {
            if (Schema::hasTable('feature_settings')) {
                DB::table('feature_settings')
                    ->where('key', 'ai_assistant')
                    ->update(['is_enabled' => (bool) $value, 'updated_at' => now()]);
                if (class_exists(\App\Services\MarketplaceConfigService::class)) {
                    \App\Services\MarketplaceConfigService::clearCache();
                }
            }
            ModuleManager::syncModuleActivationFromAi('ai', (bool) $value);
        }

        self::clearCache();

        return $setting;
    }

    public function isMasterEnabled(): bool
    {
        if (!ModuleManager::isEnabled('ai')) {
            return false;
        }

        if (!Schema::hasTable('ai_settings')) {
            return false;
        }

        return (bool) $this->getSetting('ai_enabled', false);
    }

    public function getAllFeatures(): Collection
    {
        if (!Schema::hasTable('ai_feature_settings')) {
            return collect();
        }

        return Cache::remember(self::FEATURES_CACHE_KEY, 300, function () {
            return AiFeatureSetting::with([
                'primaryProvider',
                'primaryModel',
                'secondaryProvider',
                'secondaryModel',
                'promptTemplate.activeVersion',
            ])
                ->where('feature_key', '!=', 'ai_garage_recommendations')
                ->orderBy('sort_order')
                ->get()
                ->keyBy('feature_key');
        });
    }

    public function getFeature(string $featureKey): ?AiFeatureSetting
    {
        if ($featureKey === 'ai_garage_recommendations') {
            return null;
        }

        $all = $this->getAllFeatures();
        $found = $all->get($featureKey);
        if (!$found && isset(AiFeatureSetting::LEGACY_KEY_MAP[$featureKey])) {
            $found = $all->get(AiFeatureSetting::LEGACY_KEY_MAP[$featureKey]);
        }

        return $found;
    }

    public function isFeatureEnabled(string $featureKey): bool
    {
        if ($featureKey === 'ai_garage_recommendations') {
            return false;
        }

        if (!$this->isMasterEnabled()) {
            return false;
        }

        $moduleKey = AiFeatureSetting::moduleKeyFor($featureKey);
        if ($moduleKey && !ModuleManager::isEnabled($moduleKey)) {
            return false;
        }

        $feature = $this->getFeature($featureKey);
        if ($feature !== null) {
            return (bool) $feature->is_enabled;
        }

        // When ai_feature_settings has not yet been seeded, fall back to ModuleManager state
        return $moduleKey !== null ? ModuleManager::isEnabled($moduleKey) : false;
    }

    /**
     * Sanitized public AI capability payload for /api/v1/bootstrap.
     * NEVER includes API keys, provider credentials, base URLs, or internal logs.
     */
    public function getPublicStatus(): array
    {
        $modulesMap = ModuleManager::aiModulesStatus();

        if (!Schema::hasTable('ai_settings') || !Schema::hasTable('ai_feature_settings')) {
            return [
                'enabled' => false,
                'has_active_provider' => false,
                'allow_guest_access' => false,
                'supported_languages' => ['en', 'ar'],
                'modules' => $modulesMap,
                'features' => [],
            ];
        }

        $masterEnabled = $this->isMasterEnabled();
        $hasActiveProvider = Schema::hasTable('ai_providers')
            && AiProvider::where('is_active', true)->whereNotNull('api_key_encrypted')->exists();

        $featuresMap = [];
        foreach (AiFeatureSetting::ALL_FEATURES as $canonicalKey) {
            $enabled = $this->isFeatureEnabled($canonicalKey);
            $featuresMap[$canonicalKey] = $enabled;
            if (isset(AiFeatureSetting::LEGACY_KEY_MAP[$canonicalKey])) {
                $featuresMap[AiFeatureSetting::LEGACY_KEY_MAP[$canonicalKey]] = $enabled;
            }
        }

        $allowedLanguages = $this->getSetting('allowed_languages', ['en', 'ar', 'bn']);
        if (!is_array($allowedLanguages) || empty($allowedLanguages)) {
            $allowedLanguages = ['en', 'ar'];
        }

        if (!($featuresMap[AiFeatureSetting::FEATURE_MULTILINGUAL_ASSISTANT] ?? false)) {
            $allowedLanguages = ['en'];
        }

        return [
            'enabled' => $masterEnabled,
            'has_active_provider' => $hasActiveProvider,
            'allow_guest_access' => (bool) $this->getSetting('allow_guest_access', true),
            'supported_languages' => array_values($allowedLanguages),
            'modules' => $modulesMap,
            'features' => $featuresMap,
        ];
    }

    /**
     * Resolve the configured secondary display currency for AI cost dashboards.
     * Prioritizes explicit ai_cost_currency_code/ai_cost_currency_rate settings,
     * then the store's active base currency, falling back cleanly to USD (rate 1.0).
     *
     * @return array{code: string, symbol: string, rate_per_usd: float}
     */
    public function resolveCostCurrency(): array
    {
        $explicitCode = strtoupper(trim((string) ($this->getSetting('ai_cost_currency_code', '') ?: '')));
        $explicitRate = $this->getSetting('ai_cost_currency_rate', null);

        $currencyModel = null;
        if (Schema::hasTable('currencies')) {
            if ($explicitCode !== '') {
                $currencyModel = \App\Models\Currency::where('code', $explicitCode)->first();
            }
            if (!$currencyModel) {
                $defaultId = (int) \App\Support\Settings::get('system_default_currency', 0);
                if ($defaultId > 0) {
                    $currencyModel = \App\Models\Currency::find($defaultId);
                }
            }
        }

        $code = $explicitCode !== '' ? $explicitCode : strtoupper((string) ($currencyModel?->code ?: 'USD'));
        $symbol = (string) ($currencyModel?->symbol ?: ($code === 'USD' ? '$' : $code));

        $rate = 1.0;
        if (is_numeric($explicitRate) && (float) $explicitRate > 0) {
            $rate = (float) $explicitRate;
        } elseif ($code === 'USD') {
            $rate = 1.0;
        } elseif ($currencyModel && is_numeric($currencyModel->exchange_rate) && (float) $currencyModel->exchange_rate > 0) {
            // Convert relative to USD if a USD row exists in currencies
            $usd = Schema::hasTable('currencies') ? \App\Models\Currency::where('code', 'USD')->first() : null;
            $usdRate = ($usd && is_numeric($usd->exchange_rate) && (float) $usd->exchange_rate > 0)
                ? (float) $usd->exchange_rate
                : 1.0;
            $rate = round(((float) $currencyModel->exchange_rate) / $usdRate, 4);
            if ($rate <= 0) {
                $rate = 1.0;
            }
        } elseif ($code === 'SAR') {
            $legacyRate = $this->getSetting('sar_per_usd', 3.75);
            $rate = is_numeric($legacyRate) && (float) $legacyRate > 0 ? (float) $legacyRate : 3.75;
        }

        return [
            'code' => $code,
            'symbol' => $symbol,
            'rate_per_usd' => $rate,
        ];
    }
}
