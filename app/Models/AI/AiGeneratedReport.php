<?php

namespace App\Models\AI;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AiGeneratedReport extends Model
{
    protected $table = 'ai_generated_reports';

    public const STATUS_PENDING = 'pending';
    public const STATUS_RUNNING = 'running';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_OUT_OF_SCOPE = 'out_of_scope';
    public const STATUS_FAILED = 'failed';
    public const STATUS_CANCELLED = 'cancelled';

    protected $fillable = [
        'uuid',
        'user_id',
        'parent_report_id',
        'title',
        'category',
        'original_prompt',
        'interpreted_request',
        'query_plan',
        'applied_filters',
        'date_range_label',
        'date_from',
        'date_to',
        'summary_cards',
        'columns',
        'data_rows',
        'row_count',
        'chart_config',
        'ai_insights',
        'follow_up_conversation',
        'provider_slug',
        'model_identifier',
        'execution_duration_ms',
        'token_usage',
        'limitation_warning',
        'ai_mode',
        'is_relevant',
        'out_of_scope_payload',
        'status',
        'is_saved',
    ];

    protected $casts = [
        'interpreted_request' => 'array',
        'query_plan' => 'array',
        'applied_filters' => 'array',
        'date_from' => 'date:Y-m-d',
        'date_to' => 'date:Y-m-d',
        'summary_cards' => 'array',
        'columns' => 'array',
        'data_rows' => 'array',
        'row_count' => 'integer',
        'chart_config' => 'array',
        'ai_insights' => 'array',
        'follow_up_conversation' => 'array',
        'execution_duration_ms' => 'integer',
        'token_usage' => 'array',
        'limitation_warning' => 'array',
        'is_relevant' => 'boolean',
        'out_of_scope_payload' => 'array',
        'is_saved' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function parentReport(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_report_id');
    }

    public function followUpReports(): HasMany
    {
        return $this->hasMany(self::class, 'parent_report_id')->orderByDesc('id');
    }

    public function steps(): HasMany
    {
        return $this->hasMany(AiReportGenerationStep::class, 'report_id')->orderBy('step_index');
    }
}
