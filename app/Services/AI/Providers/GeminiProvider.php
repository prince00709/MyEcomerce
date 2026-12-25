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

class GeminiProvider extends AbstractAiProvider
{
    public const VERTEX_EXPRESS_BASE_URL = 'https://aiplatform.googleapis.com/v1/publishers/google';

    public function driver(): string
    {
        return AiProvider::DRIVER_GOOGLE_AI_STUDIO;
    }

    public function chat(AiProvider $provider, AiModel $model, AiRequest $request): AiResponse
    {
        $apiKey = $this->resolveApiKey($provider);
        $baseUrl = $this->resolveEffectiveGeminiBaseUrl($provider, $apiKey);
        $timeout = max(5, min(180, $request->timeoutSeconds ?: $provider->timeout_seconds ?: 30));

        $cleanModel = $this->normalizeModelId($model->model_identifier);
        $payload = $this->buildPayload($request);
        [$url, $headers] = $this->buildRequestUrlAndHeaders($provider, $baseUrl, "models/{$cleanModel}:generateContent", $apiKey);

        $started = microtime(true);
        try {
            $response = Http::withHeaders($headers)
                ->timeout($timeout)
                ->acceptJson()
                ->post($url, $payload);
        } catch (ConnectionException $e) {
            $this->classifyAndThrowConnectionError($e, $provider->display_name, $apiKey);
        }
        $durationMs = (int) round((microtime(true) - $started) * 1000);

        if (!$response->successful()) {
            $this->classifyAndThrowHttpError($response, $provider->display_name, $apiKey);
        }

        $data = $response->json();
        $parts = (array) data_get($data, 'candidates.0.content.parts', []);
        $textParts = [];
        foreach ($parts as $part) {
            if (isset($part['text']) && is_string($part['text'])) {
                $textParts[] = $part['text'];
            }
        }
        $content = trim(implode("\n", $textParts));
        $finishReason = data_get($data, 'candidates.0.finishReason');

        $usage = AiUsage::fromCounts(
            (int) data_get($data, 'usageMetadata.promptTokenCount', 0),
            (int) data_get($data, 'usageMetadata.candidatesTokenCount', 0),
            data_get($data, 'usageMetadata.totalTokenCount') !== null
                ? (int) data_get($data, 'usageMetadata.totalTokenCount')
                : null
        );

        return new AiResponse(
            content: $content,
            providerSlug: $provider->slug,
            modelIdentifier: $model->model_identifier,
            usage: $usage,
            durationMs: $durationMs,
            finishReason: is_string($finishReason) ? $finishReason : null,
            rawMeta: ['model_version' => data_get($data, 'modelVersion')],
        );
    }

    public function testConnection(AiProvider $provider, ?AiModel $model = null): array
    {
        $started = microtime(true);
        $apiKey = '';
        try {
            $apiKey = $this->resolveApiKey($provider);
            $baseUrl = $this->resolveEffectiveGeminiBaseUrl($provider, $apiKey);
            $timeout = max(5, min(30, (int) ($provider->timeout_seconds ?: 15)));

            // Vertex AI Express Mode (aiplatform.googleapis.com) validates via generateContent directly
            if ($this->isVertexExpressUrl($baseUrl)) {
                $testModel = $model
                    ?: $provider->models()->where('is_active', true)->orderByDesc('is_default')->orderBy('priority')->first()
                    ?: new AiModel(['model_identifier' => 'gemini-2.5-flash']);

                $ping = $this->chat($provider, $testModel, new AiRequest(
                    systemPrompt: 'Reply with OK.',
                    messages: [['role' => 'user', 'content' => 'Connection check']],
                    temperature: 0.0,
                    maxOutputTokens: 16,
                    timeoutSeconds: $timeout,
                ));

                return [
                    'ok' => true,
                    'status' => 'connected',
                    'latency_ms' => $ping->durationMs,
                    'http_status' => 200,
                    'message' => "Connected to {$provider->display_name} ({$testModel->model_identifier}) via Google AI Express.",
                ];
            }

            [$url, $headers] = $this->buildRequestUrlAndHeaders($provider, $baseUrl, 'models', $apiKey);
            $resp = Http::withHeaders($headers)
                ->timeout($timeout)
                ->acceptJson()
                ->get($url);

            $latency = (int) round((microtime(true) - $started) * 1000);
            if ($resp->successful()) {
                $count = count((array) data_get($resp->json(), 'models', []));
                return [
                    'ok' => true,
                    'status' => 'connected',
                    'latency_ms' => $latency,
                    'http_status' => $resp->status(),
                    'message' => "Connected to {$provider->display_name}. {$count} Gemini models discovered.",
                    'discovered_count' => $count,
                ];
            }

            // If a Google Cloud / AI Studio AQ.* key fails on generativelanguage.googleapis.com with 400/401/403, try Vertex Express test hint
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
        $baseUrl = $this->resolveEffectiveGeminiBaseUrl($provider, $apiKey);

        if ($this->isVertexExpressUrl($baseUrl)) {
            return [
                [
                    'model_identifier' => 'gemini-2.5-flash',
                    'display_name' => 'Gemini 2.5 Flash',
                    'capabilities' => ['chat', 'vision', 'streaming', 'json_mode', 'audio'],
                    'context_window' => 1048576,
                    'max_output_tokens' => 8192,
                ],
                [
                    'model_identifier' => 'gemini-2.5-pro',
                    'display_name' => 'Gemini 2.5 Pro',
                    'capabilities' => ['chat', 'vision', 'streaming', 'json_mode'],
                    'context_window' => 1048576,
                    'max_output_tokens' => 8192,
                ],
                [
                    'model_identifier' => 'gemini-2.0-flash',
                    'display_name' => 'Gemini 2.0 Flash',
                    'capabilities' => ['chat', 'vision', 'streaming', 'json_mode', 'audio'],
                    'context_window' => 1048576,
                    'max_output_tokens' => 8192,
                ],
                [
                    'model_identifier' => 'gemini-2.0-flash-lite',
                    'display_name' => 'Gemini 2.0 Flash Lite',
                    'capabilities' => ['chat', 'vision', 'streaming', 'json_mode'],
                    'context_window' => 1048576,
                    'max_output_tokens' => 8192,
                ],
            ];
        }

        [$url, $headers] = $this->buildRequestUrlAndHeaders($provider, $baseUrl, 'models', $apiKey);

        try {
            $resp = Http::withHeaders($headers)
                ->timeout(max(5, min(30, (int) ($provider->timeout_seconds ?: 20))))
                ->acceptJson()
                ->get($url);
        } catch (ConnectionException $e) {
            $this->classifyAndThrowConnectionError($e, $provider->display_name, $apiKey);
        }

        if (!$resp->successful()) {
            $this->classifyAndThrowHttpError($resp, $provider->display_name, $apiKey);
        }

        $models = (array) data_get($resp->json(), 'models', []);
        $discovered = [];
        foreach ($models as $row) {
            $methods = (array) ($row['supportedGenerationMethods'] ?? []);
            if (!in_array('generateContent', $methods, true)) {
                continue;
            }
            $name = (string) ($row['name'] ?? '');
            $id = $this->normalizeModelId($name);
            if ($id === '' || !str_contains(strtolower($id), 'gemini')) {
                continue;
            }

            $caps = ['chat', 'vision', 'streaming', 'json_mode'];
            if (preg_match('/(2\.0|2\.5|flash|pro)/i', $id)) {
                $caps[] = 'audio';
            }

            $discovered[] = [
                'model_identifier' => $id,
                'display_name' => (string) ($row['displayName'] ?? $id),
                'capabilities' => array_values(array_unique($caps)),
                'context_window' => isset($row['inputTokenLimit']) ? (int) $row['inputTokenLimit'] : null,
                'max_output_tokens' => isset($row['outputTokenLimit']) ? min(8192, (int) $row['outputTokenLimit']) : 4096,
            ];
        }

        return $discovered;
    }

    private function normalizeModelId(string $identifier): string
    {
        $clean = trim($identifier);
        if (str_starts_with($clean, 'models/')) {
            return substr($clean, 7);
        }
        return $clean;
    }

    private function isVertexExpressUrl(string $baseUrl): bool
    {
        return str_contains(strtolower($baseUrl), 'aiplatform.googleapis.com');
    }

    private function resolveEffectiveGeminiBaseUrl(AiProvider $provider, string $apiKey): string
    {
        return $this->resolveValidatedBaseUrl($provider);
    }

    /**
     * @return array{0: string, 1: array<string, string>}
     */
    private function buildRequestUrlAndHeaders(AiProvider $provider, string $baseUrl, string $path, string $apiKey): array
    {
        $headers = $this->resolveExtraHeaders($provider);
        $url = rtrim($baseUrl, '/') . '/' . ltrim($path, '/');

        if ($provider->auth_type === 'query_key' || $this->isVertexExpressUrl($baseUrl)) {
            $sep = str_contains($url, '?') ? '&' : '?';
            $url .= $sep . 'key=' . urlencode($apiKey);
        } else {
            $headers['x-goog-api-key'] = $apiKey;
        }

        return [$url, $headers];
    }

    private function buildPayload(AiRequest $request): array
    {
        $contents = [];
        foreach ($request->messages as $msg) {
            $role = ($msg['role'] ?? 'user') === 'assistant' ? 'model' : 'user';
            $parts = [];
            if (trim((string) ($msg['content'] ?? '')) !== '') {
                $parts[] = ['text' => (string) $msg['content']];
            }
            if (!empty($msg['images']) && is_array($msg['images'])) {
                foreach ($msg['images'] as $img) {
                    $b64 = (string) ($img['base64'] ?? '');
                    if ($b64 !== '') {
                        $parts[] = [
                            'inlineData' => [
                                'mimeType' => (string) ($img['mime_type'] ?? 'image/jpeg'),
                                'data' => $b64,
                            ],
                        ];
                    }
                }
            }
            if (!empty($parts)) {
                $contents[] = ['role' => $role, 'parts' => $parts];
            }
        }

        if (empty($contents)) {
            $contents[] = ['role' => 'user', 'parts' => [['text' => 'Hello']]];
        }

        $generationConfig = [
            'temperature' => $request->temperature,
            'maxOutputTokens' => $request->maxOutputTokens,
        ];
        if ($request->jsonMode) {
            $generationConfig['responseMimeType'] = 'application/json';
        }

        $payload = [
            'contents' => $contents,
            'generationConfig' => $generationConfig,
        ];

        if (trim($request->systemPrompt) !== '') {
            $payload['systemInstruction'] = [
                'parts' => [['text' => $request->systemPrompt]],
            ];
        }

        return $payload;
    }
}
