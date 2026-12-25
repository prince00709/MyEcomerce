<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;

class AiUsageRecord extends Model
{
    protected $table = 'ai_usage_records';

    protected $fillable = [
        'usage_date',
        'feature_key',
        'provider_id',
        'model_id',
        'provider_slug',
        'model_identifier',
        'user_id',
        'requests_count',
        'success_count',
        'failed_count',
        'fallback_count',
        'input_tokens',
        'output_tokens',
        'total_tokens',
        'estimated_cost_usd',
        'estimated_cost_sar',
        'total_duration_ms',
    ];

    protected $casts = [
        'usage_date' => 'date',
        'requests_count' => 'integer',
        'success_count' => 'integer',
        'failed_count' => 'integer',
        'fallback_count' => 'integer',
        'input_tokens' => 'integer',
        'output_tokens' => 'integer',
        'total_tokens' => 'integer',
        'estimated_cost_usd' => 'float',
        'estimated_cost_sar' => 'float',
        'total_duration_ms' => 'integer',
    ];
}
