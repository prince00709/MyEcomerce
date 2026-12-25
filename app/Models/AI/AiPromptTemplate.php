<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AiPromptTemplate extends Model
{
    protected $table = 'ai_prompt_templates';

    protected $fillable = [
        'key',
        'feature_key',
        'name',
        'description',
        'active_version_id',
        'is_system_locked',
        'updated_by',
    ];

    protected $casts = [
        'is_system_locked' => 'boolean',
    ];

    public function versions(): HasMany
    {
        return $this->hasMany(AiPromptVersion::class, 'prompt_template_id')->orderByDesc('version_number');
    }

    public function activeVersion(): BelongsTo
    {
        return $this->belongsTo(AiPromptVersion::class, 'active_version_id');
    }
}
