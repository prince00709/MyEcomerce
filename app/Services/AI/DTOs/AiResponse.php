<?php

namespace App\Services\AI\DTOs;

class AiResponse
{
    public function __construct(
        public readonly string $content,
        public readonly string $providerSlug,
        public readonly string $modelIdentifier,
        public readonly AiUsage $usage,
        public readonly int $durationMs = 0,
        public readonly ?string $finishReason = null,
        public readonly bool $wasFallback = false,
        public readonly int $attemptNumber = 1,
        public readonly array $rawMeta = [],
    ) {}
}
