<?php

namespace App\Models\AI;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiSafetyEvent extends Model
{
    protected $table = 'ai_safety_events';

    public $timestamps = false;

    protected $fillable = [
        'conversation_id',
        'message_id',
        'user_id',
        'severity',
        'category',
        'language',
        'matched_signals',
        'action_taken',
        'warning_shown',
        'input_excerpt',
        'created_at',
    ];

    protected $casts = [
        'matched_signals' => 'array',
        'created_at' => 'datetime',
    ];

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(AiConversation::class, 'conversation_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
