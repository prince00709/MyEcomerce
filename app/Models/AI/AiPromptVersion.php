<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiPromptVersion extends Model
{
    protected $table = 'ai_prompt_versions';

    protected $fillable = [
        'prompt_template_id',
        'version_number',
        'status',
        'system_prompt',
        'assistant_instructions',
        'automotive_instructions',
        'language_instructions',
        'response_style',
        'recommendation_instructions',
        'compatibility_instructions',
        'garage_instructions',
        'change_notes',
        'created_by',
        'published_by',
        'published_at',
    ];

    protected $casts = [
        'version_number' => 'integer',
        'published_at' => 'datetime',
    ];

    public function template(): BelongsTo
    {
        return $this->belongsTo(AiPromptTemplate::class, 'prompt_template_id');
    }
}
