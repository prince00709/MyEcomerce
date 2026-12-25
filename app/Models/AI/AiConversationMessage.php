<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiConversationMessage extends Model
{
    protected $table = 'ai_conversation_messages';

    protected $fillable = [
        'conversation_id',
        'role',
        'content',
        'language',
        'attachments_json',
        'structured_payload_json',
        'safety_payload_json',
        'provider_slug',
        'model_identifier',
        'input_tokens',
        'output_tokens',
        'latency_ms',
        'status',
    ];

    protected $casts = [
        'attachments_json' => 'array',
        'structured_payload_json' => 'array',
        'safety_payload_json' => 'array',
        'input_tokens' => 'integer',
        'output_tokens' => 'integer',
        'latency_ms' => 'integer',
    ];

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(AiConversation::class, 'conversation_id');
    }
}
