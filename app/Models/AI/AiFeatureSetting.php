<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiFeatureSetting extends Model
{
    protected $table = 'ai_feature_settings';

    public const FEATURE_PARTS_ASSISTANT = 'ai_parts_assistant';
    public const FEATURE_PRODUCT_IDENTIFICATION = 'ai_product_identification';
    public const FEATURE_VEHICLE_COMPATIBILITY = 'ai_vehicle_compatibility';
    public const FEATURE_GARAGE_RECOMMENDATIONS = 'ai_garage_recommendations';
    public const FEATURE_PRODUCT_COMPARISON = 'ai_product_comparison';
    public const FEATURE_VOICE_ASSISTANT = 'ai_voice_assistant';
    public const FEATURE_MULTILINGUAL_ASSISTANT = 'ai_multilingual_assistant';
    public const FEATURE_REPORT_GENERATOR = 'ai_report_generator';

    public const ALL_FEATURES = [
        self::FEATURE_PARTS_ASSISTANT,
        self::FEATURE_PRODUCT_IDENTIFICATION,
        self::FEATURE_VEHICLE_COMPATIBILITY,
        self::FEATURE_GARAGE_RECOMMENDATIONS,
        self::FEATURE_PRODUCT_COMPARISON,
        self::FEATURE_VOICE_ASSISTANT,
        self::FEATURE_MULTILINGUAL_ASSISTANT,
        self::FEATURE_REPORT_GENERATOR,
    ];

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
