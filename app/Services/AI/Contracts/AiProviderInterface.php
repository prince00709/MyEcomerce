<?php

namespace App\Services\AI\Contracts;

use App\Models\AI\AiModel;
use App\Models\AI\AiProvider;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AI\DTOs\AiResponse;

interface AiProviderInterface
{
    public function driver(): string;

    /**
     * Send a synchronous chat/multimodal completion request.
     */
    public function chat(AiProvider $provider, AiModel $model, AiRequest $request): AiResponse;

    /**
     * Stream response chunks via callback(string $delta), returning final aggregated AiResponse.
     *
     * @param callable(string): void $onChunk
     */
    public function streamChat(AiProvider $provider, AiModel $model, AiRequest $request, callable $onChunk): AiResponse;

    /**
     * Validate credentials and endpoint connectivity.
     *
     * @return array{ok: bool, status: string, latency_ms: int, http_status: ?int, message: string, discovered_count?: int}
     */
    public function testConnection(AiProvider $provider, ?AiModel $model = null): array;

    /**
     * Discover models from the provider API when supported.
     *
     * @return array<int, array{model_identifier: string, display_name: string, capabilities: array<int, string>, context_window?: ?int, max_output_tokens?: ?int}>
     */
    public function discoverModels(AiProvider $provider): array;
}
