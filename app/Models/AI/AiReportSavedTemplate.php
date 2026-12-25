<?php

namespace App\Models\AI;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiReportSavedTemplate extends Model
{
    protected $table = 'ai_report_saved_templates';

    protected $fillable = [
        'user_id',
        'report_id',
        'name',
        'description',
        'category',
        'prompt',
        'filters',
        'icon',
        'is_public',
        'usage_count',
    ];

    protected $casts = [
        'filters' => 'array',
        'is_public' => 'boolean',
        'usage_count' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(AiGeneratedReport::class, 'report_id');
    }
}
