<?php

namespace App\Models\AI;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class AiConversation extends Model
{
    use SoftDeletes;

    protected $table = 'ai_conversations';

    protected $fillable = [
        'uuid',
        'user_id',
        'guest_token_hash',
        'title',
        'language',
        'entry_source',
        'context_json',
        'message_count',
        'last_message_at',
        'expires_at',
    ];

    protected $hidden = [
        'guest_token_hash',
    ];

    protected $casts = [
        'context_json' => 'array',
        'message_count' => 'integer',
        'last_message_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(AiConversationMessage::class, 'conversation_id')->orderBy('id');
    }

    public function safetyEvents(): HasMany
    {
        return $this->hasMany(AiSafetyEvent::class, 'conversation_id');
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(AiRecommendationRecord::class, 'conversation_id');
    }
}
