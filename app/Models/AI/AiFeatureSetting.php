<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiFeatureSetting extends Model
{
    protected $table = 'ai_feature_settings';

    public const FEATURE_SHOPPING_ASSISTANT = 'ai_shopping_assistant';
    public const FEATURE_PRODUCT_IDENTIFICATION = 'ai_product_identification';
    public const FEATURE_PRODUCT_COMPATIBILITY = 'ai_product_compatibility';
    public const FEATURE_PRODUCT_COMPARISON = 'ai_product_comparison';
    public const FEATURE_VOICE_ASSISTANT = 'ai_voice_assistant';
    public const FEATURE_MULTILINGUAL_ASSISTANT = 'ai_multilingual_assistant';
    public const FEATURE_REPORT_GENERATOR = 'ai_report_generator';

    // Backward-compatible legacy DB key aliases (read fallback without mutating live DB rows)
    public const LEGACY_KEY_MAP = [
        self::FEATURE_SHOPPING_ASSISTANT => 'ai_parts_assistant',
        self::FEATURE_PRODUCT_COMPATIBILITY => 'ai_vehicle_compatibility',
    ];

    public const ALL_FEATURES = [
        self::FEATURE_SHOPPING_ASSISTANT,
        self::FEATURE_PRODUCT_IDENTIFICATION,
        self::FEATURE_PRODUCT_COMPATIBILITY,
        self::FEATURE_PRODUCT_COMPARISON,
        self::FEATURE_VOICE_ASSISTANT,
        self::FEATURE_MULTILINGUAL_ASSISTANT,
        self::FEATURE_REPORT_GENERATOR,
    ];

    public const MODULE_KEY_MAP = [
        self::FEATURE_SHOPPING_ASSISTANT => 'ai.assistant',
        'ai_parts_assistant' => 'ai.assistant',
        self::FEATURE_PRODUCT_IDENTIFICATION => 'ai.visual_search',
        self::FEATURE_PRODUCT_COMPATIBILITY => 'ai.compatibility',
        'ai_vehicle_compatibility' => 'ai.compatibility',
        self::FEATURE_PRODUCT_COMPARISON => 'ai.comparison',
        self::FEATURE_VOICE_ASSISTANT => 'ai.voice',
        self::FEATURE_MULTILINGUAL_ASSISTANT => 'ai.multilingual',
        self::FEATURE_REPORT_GENERATOR => 'ai.reports',
    ];

    public static function moduleKeyFor(string $featureKey): ?string
    {
        return self::MODULE_KEY_MAP[$featureKey] ?? null;
    }

    protected $fillable = [
        'feature_key',
        'name_en',
        'name_ar',
        'description_en',
        'description_ar',
        'is_enabled',
        'primary_provider_id',
        'primary_model_id',
        'secondary_provider_id',
        'secondary_model_id',
        'routing_strategy',
        'fallback_enabled',
        'max_retries',
        'timeout_seconds',
        'prompt_template_id',
        'daily_request_limit',
        'monthly_request_limit',
        'per_customer_daily_limit',
        'max_tokens',
        'temperature',
        'required_capabilities',
        'config',
        'sort_order',
        'updated_by',
    ];

    protected $casts = [
        'is_enabled' => 'boolean',
        'fallback_enabled' => 'boolean',
        'max_retries' => 'integer',
        'timeout_seconds' => 'integer',
        'daily_request_limit' => 'integer',
        'monthly_request_limit' => 'integer',
        'per_customer_daily_limit' => 'integer',
        'max_tokens' => 'integer',
        'temperature' => 'float',
        'required_capabilities' => 'array',
        'config' => 'array',
        'sort_order' => 'integer',
    ];

    public function primaryProvider(): BelongsTo
    {
        return $this->belongsTo(AiProvider::class, 'primary_provider_id');
    }

    public function primaryModel(): BelongsTo
    {
        return $this->belongsTo(AiModel::class, 'primary_model_id');
    }

    public function secondaryProvider(): BelongsTo
    {
        return $this->belongsTo(AiProvider::class, 'secondary_provider_id');
    }

    public function secondaryModel(): BelongsTo
    {
        return $this->belongsTo(AiModel::class, 'secondary_model_id');
    }

    public function promptTemplate(): BelongsTo
    {
        return $this->belongsTo(AiPromptTemplate::class, 'prompt_template_id');
    }
}
