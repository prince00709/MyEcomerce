<?php

namespace App\Services\AI\Providers;

use App\Models\AI\AiProvider;

class DeepSeekProvider extends OpenAiProvider
{
    public function driver(): string
    {
        return AiProvider::DRIVER_DEEPSEEK;
    }
}
