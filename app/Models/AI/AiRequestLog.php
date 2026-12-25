<?php

namespace App\Models\AI;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiRequestLog extends Model
{
    protected $table = 'ai_request_logs';

    public $timestamps = false;

    protected $fillable = [
        'request_uuid',
        'conversation_id',
        'message_id',
        'user_id',
        'guest_token_hash',
        'feature_key',
        'provider_id',
        'model_id',
        'provider_slug',
        'model_identifier',
        'routing_strategy',
        'attempt_number',
        'was_fallback',
        'status',
        'http_status',
        'error_category',
        'error_message',
        'input_tokens',
        'output_tokens',
        'total_tokens',
        'estimated_cost_usd',
        'estimated_cost_sar',
        'duration_ms',
        'ip_hash',
        'metadata',
        'created_at',
    ];

    protected $hidden = [
        'guest_token_hash',
        'ip_hash',
    ];

    protected $casts = [
        'attempt_number' => 'integer',
        'was_fallback' => 'boolean',
        'http_status' => 'integer',
        'input_tokens' => 'integer',
        'output_tokens' => 'integer',
        'total_tokens' => 'integer',
        'estimated_cost_usd' => 'float',
        'estimated_cost_sar' => 'float',
        'duration_ms' => 'integer',
        'metadata' => 'array',
        'created_at' => 'datetime',
    ];

    public function provider(): BelongsTo
    {
        return $this->belongsTo(AiProvider::class, 'provider_id');
    }

    public function model(): BelongsTo
    {
        return $this->belongsTo(AiModel::class, 'model_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
