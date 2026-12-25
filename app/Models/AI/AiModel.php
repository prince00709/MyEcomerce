<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class AiModel extends Model
{
    protected $table = 'ai_models';

    protected $fillable = [
        'ai_provider_id',
        'model_identifier',
        'display_name',
        'classification',
        'capabilities',
        'context_window',
        'max_output_tokens',
        'default_temperature',
        'timeout_seconds',
        'priority',
        'is_active',
        'is_default',
        'source',
        'daily_request_limit',
        'monthly_request_limit',
        'metadata',
    ];

    protected $casts = [
        'capabilities' => 'array',
        'context_window' => 'integer',
        'max_output_tokens' => 'integer',
        'default_temperature' => 'float',
        'timeout_seconds' => 'integer',
        'priority' => 'integer',
        'is_active' => 'boolean',
        'is_default' => 'boolean',
        'daily_request_limit' => 'integer',
        'monthly_request_limit' => 'integer',
        'metadata' => 'array',
    ];

    public function provider(): BelongsTo
    {
        return $this->belongsTo(AiProvider::class, 'ai_provider_id');
    }

    public function pricings(): HasMany
    {
        return $this->hasMany(AiModelPricing::class, 'ai_model_id');
    }

    public function activePricing(): HasOne
    {
        return $this->hasOne(AiModelPricing::class, 'ai_model_id')
            ->where('is_active', true)
            ->latestOfMany('id');
    }

    public function supportsCapability(string $capability): bool
    {
        $caps = is_array($this->capabilities) ? $this->capabilities : [];
        return in_array($capability, $caps, true);
    }

    public function supportsAllCapabilities(array $required): bool
    {
        foreach ($required as $cap) {
            if (!$this->supportsCapability((string) $cap)) {
                return false;
            }
        }
        return true;
    }
}
