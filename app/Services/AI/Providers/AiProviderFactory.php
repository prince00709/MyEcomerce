<?php

namespace App\Services\AI\Providers;

use App\Models\AI\AiProvider;
use App\Services\AI\Contracts\AiProviderInterface;
use App\Services\AI\DTOs\AiProviderException;

class AiProviderFactory
{
    public function __construct(
        private readonly OpenAiProvider $openAi,
        private readonly GeminiProvider $gemini,
        private readonly DeepSeekProvider $deepSeek,
        private readonly AnthropicProvider $anthropic,
        private readonly CustomOpenAiCompatibleProvider $customOpenAi,
    ) {}

    public function make(string $driver): AiProviderInterface
    {
        return match ($driver) {
            AiProvider::DRIVER_OPENAI => $this->openAi,
            AiProvider::DRIVER_GEMINI, AiProvider::DRIVER_GOOGLE_AI_STUDIO => $this->gemini,
            AiProvider::DRIVER_DEEPSEEK => $this->deepSeek,
            AiProvider::DRIVER_ANTHROPIC => $this->anthropic,
            AiProvider::DRIVER_CUSTOM_OPENAI => $this->customOpenAi,
            default => throw new AiProviderException(
                "Unsupported AI provider driver [{$driver}].",
                AiProviderException::CAT_INVALID_REQUEST,
                422,
                false
            ),
        };
    }
}
