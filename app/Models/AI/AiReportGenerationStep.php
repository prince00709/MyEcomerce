<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiReportGenerationStep extends Model
{
    protected $table = 'ai_report_generation_steps';

    protected $fillable = [
        'report_id',
        'step_index',
        'step_key',
        'step_name',
        'status',
        'message',
        'started_at',
        'completed_at',
        'duration_ms',
        'error_category',
        'error_message',
    ];

    protected $casts = [
        'step_index' => 'integer',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
        'duration_ms' => 'integer',
    ];

    public function report(): BelongsTo
    {
        return $this->belongsTo(AiGeneratedReport::class, 'report_id');
    }
}
