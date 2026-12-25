<?php

namespace App\Services\AI;

use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiProvider;
use App\Models\AI\AiSetting;
use App\Services\MarketplaceConfigService;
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

        if ($key === 'ai_enabled' && Schema::hasTable('feature_settings')) {
            DB::table('feature_settings')
                ->where('key', 'ai_assistant')
                ->update(['is_enabled' => (bool) $value, 'updated_at' => now()]);
            if (class_exists(\App\Services\MarketplaceConfigService::class)) {
                \App\Services\MarketplaceConfigService::clearCache();
            }
        }

        self::clearCache();

        return $setting;
    }

    public function isMasterEnabled(): bool
    {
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
            ])->orderBy('sort_order')->get()->keyBy('feature_key');
        });
    }

    public function getFeature(string $featureKey): ?AiFeatureSetting
    {
        return $this->getAllFeatures()->get($featureKey);
    }

    public function isFeatureEnabled(string $featureKey): bool
    {
        if (!$this->isMasterEnabled()) {
            return false;
        }

        $feature = $this->getFeature($featureKey);
        return $feature ? (bool) $feature->is_enabled : false;
    }

    /**
     * Sanitized public AI capability payload for /api/v1/bootstrap.
     * NEVER includes API keys, provider credentials, base URLs, or internal logs.
     */
    public function getPublicStatus(): array
    {
        if (!Schema::hasTable('ai_settings') || !Schema::hasTable('ai_feature_settings')) {
            return [
                'enabled' => false,
                'has_active_provider' => false,
                'allow_guest_access' => false,
                'supported_languages' => ['en', 'ar'],
                'features' => [],
            ];
        }

        $masterEnabled = $this->isMasterEnabled();
        $hasActiveProvider = Schema::hasTable('ai_providers')
            && AiProvider::where('is_active', true)->whereNotNull('api_key_encrypted')->exists();

        $featuresMap = [];
        foreach ($this->getAllFeatures() as $key => $feature) {
            $featuresMap[$key] = $masterEnabled && (bool) $feature->is_enabled;
        }

        $allowedLanguages = $this->getSetting('allowed_languages', ['en', 'ar', 'bn']);
        if (!is_array($allowedLanguages) || empty($allowedLanguages)) {
            $allowedLanguages = ['en', 'ar'];
        }

        if (!($featuresMap[AiFeatureSetting::FEATURE_MULTILINGUAL_ASSISTANT] ?? false)) {
            $allowedLanguages = ['en', 'ar'];
        }

        return [
            'enabled' => $masterEnabled,
            'has_active_provider' => $hasActiveProvider,
            'allow_guest_access' => (bool) $this->getSetting('allow_guest_access', true),
            'supported_languages' => array_values($allowedLanguages),
            'features' => $featuresMap,
        ];
    }
}
