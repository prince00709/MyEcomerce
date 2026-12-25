<?php

namespace App\Services\AI\DTOs;

class AiRequest
{
    /**
     * @param array<int, array{role: string, content: string, images?: array<int, array{mime_type: string, base64: string}>}> $messages
     * @param array<int, string> $requiredCapabilities
     */
    public function __construct(
        public readonly string $systemPrompt,
        public readonly array $messages,
        public readonly float $temperature = 0.3,
        public readonly int $maxOutputTokens = 2048,
        public readonly int $timeoutSeconds = 30,
        public readonly bool $jsonMode = false,
        public readonly array $requiredCapabilities = ['chat'],
        public readonly ?string $modelOverride = null,
    ) {}

    public function hasImages(): bool
    {
        foreach ($this->messages as $msg) {
            if (!empty($msg['images'])) {
                return true;
            }
        }
        return false;
    }

    public function imageCount(): int
    {
        $count = 0;
        foreach ($this->messages as $msg) {
            if (!empty($msg['images']) && is_array($msg['images'])) {
                $count += count($msg['images']);
            }
        }
        return $count;
    }
}
