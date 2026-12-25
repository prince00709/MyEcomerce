<?php

namespace App\Services\AI\Providers;

use App\Models\AI\AiModel;
use App\Models\AI\AiProvider;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AI\DTOs\AiResponse;
use App\Services\AI\DTOs\AiUsage;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class AnthropicProvider extends AbstractAiProvider
{
    private const ANTHROPIC_VERSION = '2023-06-01';

    public function driver(): string
    {
        return AiProvider::DRIVER_ANTHROPIC;
    }

    public function chat(AiProvider $provider, AiModel $model, AiRequest $request): AiResponse
    {
        $apiKey = $this->resolveApiKey($provider);
        $baseUrl = $this->resolveValidatedBaseUrl($provider);
        $timeout = max(5, min(180, $request->timeoutSeconds ?: $provider->timeout_seconds ?: 30));

        $messages = [];
        foreach ($request->messages as $msg) {
            $role = ($msg['role'] ?? 'user') === 'assistant' ? 'assistant' : 'user';
            if (!empty($msg['images']) && is_array($msg['images'])) {
                $blocks = [];
                foreach ($msg['images'] as $img) {
                    if (!empty($img['base64'])) {
                        $blocks[] = [
                            'type' => 'image',
                            'source' => [
                                'type' => 'base64',
                                'media_type' => (string) ($img['mime_type'] ?? 'image/jpeg'),
                                'data' => (string) $img['base64'],
                            ],
                        ];
                    }
                }
                if (trim((string) ($msg['content'] ?? '')) !== '') {
                    $blocks[] = ['type' => 'text', 'text' => (string) $msg['content']];
                }
                $messages[] = ['role' => $role, 'content' => $blocks];
            } else {
                $messages[] = ['role' => $role, 'content' => (string) ($msg['content'] ?? '')];
            }
        }

        $payload = [
            'model' => $model->model_identifier,
            'max_tokens' => $request->maxOutputTokens,
            'temperature' => $request->temperature,
            'messages' => $messages,
        ];
        if (trim($request->systemPrompt) !== '') {
            $payload['system'] = $request->systemPrompt;
        }

        $headers = array_merge($this->resolveExtraHeaders($provider), [
            'x-api-key' => $apiKey,
            'anthropic-version' => self::ANTHROPIC_VERSION,
        ]);

        $started = microtime(true);
        try {
            $response = Http::withHeaders($headers)
                ->timeout($timeout)
                ->acceptJson()
                ->post("{$baseUrl}/messages", $payload);
        } catch (ConnectionException $e) {
            $this->classifyAndThrowConnectionError($e, $provider->display_name, $apiKey);
        }
        $durationMs = (int) round((microtime(true) - $started) * 1000);

        if (!$response->successful()) {
            $this->classifyAndThrowHttpError($response, $provider->display_name, $apiKey);
        }

        $data = $response->json();
        $blocks = (array) data_get($data, 'content', []);
        $texts = [];
        foreach ($blocks as $block) {
            if (($block['type'] ?? '') === 'text' && isset($block['text'])) {
                $texts[] = (string) $block['text'];
            }
        }

        $usage = AiUsage::fromCounts(
            (int) data_get($data, 'usage.input_tokens', 0),
            (int) data_get($data, 'usage.output_tokens', 0)
        );

        return new AiResponse(
            content: trim(implode("\n", $texts)),
            providerSlug: $provider->slug,
            modelIdentifier: $model->model_identifier,
            usage: $usage,
            durationMs: $durationMs,
            finishReason: is_string(data_get($data, 'stop_reason')) ? (string) data_get($data, 'stop_reason') : null,
            rawMeta: ['id' => data_get($data, 'id')],
        );
    }

    public function testConnection(AiProvider $provider, ?AiModel $model = null): array
    {
        $started = microtime(true);
        $apiKey = '';
        try {
            $apiKey = $this->resolveApiKey($provider);
            $baseUrl = $this->resolveValidatedBaseUrl($provider);
            $headers = array_merge($this->resolveExtraHeaders($provider), [
                'x-api-key' => $apiKey,
                'anthropic-version' => self::ANTHROPIC_VERSION,
            ]);

            $resp = Http::withHeaders($headers)
                ->timeout(max(5, min(30, (int) ($provider->timeout_seconds ?: 15))))
                ->acceptJson()
                ->get("{$baseUrl}/models");

            $latency = (int) round((microtime(true) - $started) * 1000);
            if ($resp->successful()) {
                $count = count((array) data_get($resp->json(), 'data', []));
                return [
                    'ok' => true,
                    'status' => 'connected',
                    'latency_ms' => $latency,
                    'http_status' => $resp->status(),
                    'message' => "Connected to {$provider->display_name}. {$count} models available.",
                    'discovered_count' => $count,
                ];
            }

            $this->classifyAndThrowHttpError($resp, $provider->display_name, $apiKey);
        } catch (AiProviderException $e) {
            return [
                'ok' => false,
                'status' => 'failed',
                'latency_ms' => (int) round((microtime(true) - $started) * 1000),
                'http_status' => $e->httpStatus,
                'message' => $this->credentials->redact($e->getMessage(), $apiKey),
            ];
        } catch (\Throwable $e) {
            return [
                'ok' => false,
                'status' => 'failed',
                'latency_ms' => (int) round((microtime(true) - $started) * 1000),
                'http_status' => null,
                'message' => $this->credentials->redact($e->getMessage(), $apiKey),
            ];
        }
    }

    public function discoverModels(AiProvider $provider): array
    {
        $apiKey = $this->resolveApiKey($provider);
        $baseUrl = $this->resolveValidatedBaseUrl($provider);
        $headers = array_merge($this->resolveExtraHeaders($provider), [
            'x-api-key' => $apiKey,
            'anthropic-version' => self::ANTHROPIC_VERSION,
        ]);

        try {
            $resp = Http::withHeaders($headers)
                ->timeout(max(5, min(30, (int) ($provider->timeout_seconds ?: 20))))
                ->acceptJson()
                ->get("{$baseUrl}/models");
        } catch (ConnectionException $e) {
            $this->classifyAndThrowConnectionError($e, $provider->display_name, $apiKey);
        }

        if (!$resp->successful()) {
            $this->classifyAndThrowHttpError($resp, $provider->display_name, $apiKey);
        }

        $rows = (array) data_get($resp->json(), 'data', []);
        $discovered = [];
        foreach ($rows as $row) {
            $id = trim((string) ($row['id'] ?? ''));
            if ($id === '') {
                continue;
            }
            $discovered[] = [
                'model_identifier' => $id,
                'display_name' => (string) ($row['display_name'] ?? $id),
                'capabilities' => ['chat', 'vision', 'streaming'],
                'context_window' => 200000,
                'max_output_tokens' => 4096,
            ];
        }

        return $discovered;
    }
}
