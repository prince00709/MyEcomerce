<?php

namespace App\Services\AI\Providers;

use App\Models\AI\AiProvider;

class CustomOpenAiCompatibleProvider extends OpenAiProvider
{
    public function driver(): string
    {
        return AiProvider::DRIVER_CUSTOM_OPENAI;
    }
}
