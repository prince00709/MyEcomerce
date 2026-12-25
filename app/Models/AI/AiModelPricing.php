<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiModelPricing extends Model
{
    protected $table = 'ai_model_pricing';

    protected $fillable = [
        'ai_model_id',
        'input_cost_per_1m_usd',
        'output_cost_per_1m_usd',
        'image_cost_usd',
        'currency_code',
        'sar_rate',
        'effective_from',
        'is_active',
        'notes',
    ];

    protected $casts = [
        'input_cost_per_1m_usd' => 'float',
        'output_cost_per_1m_usd' => 'float',
        'image_cost_usd' => 'float',
        'sar_rate' => 'float',
        'effective_from' => 'datetime',
        'is_active' => 'boolean',
    ];

    public function model(): BelongsTo
    {
        return $this->belongsTo(AiModel::class, 'ai_model_id');
    }

    public function estimateCostUsd(int $inputTokens, int $outputTokens, int $imageCount = 0): float
    {
        $inCost = ($inputTokens / 1_000_000) * (float) $this->input_cost_per_1m_usd;
        $outCost = ($outputTokens / 1_000_000) * (float) $this->output_cost_per_1m_usd;
        $imgCost = $imageCount * (float) $this->image_cost_usd;

        return round($inCost + $outCost + $imgCost, 6);
    }
}
