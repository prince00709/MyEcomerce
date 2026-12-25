<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class AiProvider extends Model
{
    use SoftDeletes;

    protected $table = 'ai_providers';

    public const DRIVER_OPENAI = 'openai';
    public const DRIVER_GEMINI = 'gemini';
    public const DRIVER_GOOGLE_AI_STUDIO = 'google_ai_studio';
    public const DRIVER_DEEPSEEK = 'deepseek';
    public const DRIVER_ANTHROPIC = 'anthropic';
    public const DRIVER_CUSTOM_OPENAI = 'custom_openai';

    public const VALID_DRIVERS = [
        self::DRIVER_OPENAI,
        self::DRIVER_GEMINI,
        self::DRIVER_GOOGLE_AI_STUDIO,
        self::DRIVER_DEEPSEEK,
        self::DRIVER_ANTHROPIC,
        self::DRIVER_CUSTOM_OPENAI,
    ];

    protected $fillable = [
        'slug',
        'driver',
        'display_name',
        'api_key_encrypted',
        'api_key_last4',
        'api_base_url',
        'auth_type',
        'extra_headers_encrypted',
        'classification',
        'is_active',
        'is_default',
        'priority',
        'default_temperature',
        'max_output_tokens',
        'timeout_seconds',
        'daily_request_limit',
        'monthly_request_limit',
        'monthly_spending_limit_usd',
        'connection_status',
        'last_tested_at',
        'last_test_latency_ms',
        'last_test_error',
        'metadata',
        'created_by',
        'updated_by',
    ];

    protected $hidden = [
        'api_key_encrypted',
        'extra_headers_encrypted',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_default' => 'boolean',
        'priority' => 'integer',
        'default_temperature' => 'float',
        'max_output_tokens' => 'integer',
        'timeout_seconds' => 'integer',
        'daily_request_limit' => 'integer',
        'monthly_request_limit' => 'integer',
        'monthly_spending_limit_usd' => 'float',
        'last_tested_at' => 'datetime',
        'last_test_latency_ms' => 'integer',
        'metadata' => 'array',
    ];

    protected $appends = [
        'has_api_key',
        'masked_api_key',
    ];

    public function models(): HasMany
    {
        return $this->hasMany(AiModel::class, 'ai_provider_id');
    }

    public function activeModels(): HasMany
    {
        return $this->hasMany(AiModel::class, 'ai_provider_id')->where('is_active', true);
    }

    public function requestLogs(): HasMany
    {
        return $this->hasMany(AiRequestLog::class, 'provider_id');
    }

    public function getHasApiKeyAttribute(): bool
    {
        return !empty($this->api_key_encrypted);
    }

    public function getMaskedApiKeyAttribute(): ?string
    {
        if (empty($this->api_key_encrypted)) {
            return null;
        }

        $tail = $this->api_key_last4 ?: '****';
        return '••••••••' . $tail;
    }

    public function defaultBaseUrl(): string
    {
        return match ($this->driver) {
            self::DRIVER_OPENAI => 'https://api.openai.com/v1',
            self::DRIVER_GEMINI, self::DRIVER_GOOGLE_AI_STUDIO => 'https://generativelanguage.googleapis.com/v1beta',
            self::DRIVER_DEEPSEEK => 'https://api.deepseek.com/v1',
            self::DRIVER_ANTHROPIC => 'https://api.anthropic.com/v1',
            default => '',
        };
    }

    public function effectiveBaseUrl(): string
    {
        $url = trim((string) ($this->api_base_url ?: $this->defaultBaseUrl()));
        return rtrim($url, '/');
    }
}
