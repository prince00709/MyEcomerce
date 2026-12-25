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

class OpenAiProvider extends AbstractAiProvider
{
    public function driver(): string
    {
        return AiProvider::DRIVER_OPENAI;
    }

    public function chat(AiProvider $provider, AiModel $model, AiRequest $request): AiResponse
    {
        $apiKey = $this->resolveApiKey($provider);
        $baseUrl = $this->resolveValidatedBaseUrl($provider);
        $timeout = max(5, min(180, $request->timeoutSeconds ?: $provider->timeout_seconds ?: 30));

        $payload = $this->buildPayload($model, $request, false);
        $headers = array_merge($this->resolveExtraHeaders($provider), $this->buildAuthHeaders($provider, $apiKey));

        $started = microtime(true);
        try {
            $response = Http::withHeaders($headers)
                ->timeout($timeout)
                ->acceptJson()
                ->post("{$baseUrl}/chat/completions", $payload);
        } catch (ConnectionException $e) {
            $this->classifyAndThrowConnectionError($e, $provider->display_name, $apiKey);
        }
        $durationMs = (int) round((microtime(true) - $started) * 1000);

        if (!$response->successful()) {
            $this->classifyAndThrowHttpError($response, $provider->display_name, $apiKey);
        }

        $data = $response->json();
        $content = (string) (data_get($data, 'choices.0.message.content') ?? '');
        $finishReason = data_get($data, 'choices.0.finish_reason');
        $usage = AiUsage::fromCounts(
            (int) data_get($data, 'usage.prompt_tokens', 0),
            (int) data_get($data, 'usage.completion_tokens', 0),
            data_get($data, 'usage.total_tokens') !== null ? (int) data_get($data, 'usage.total_tokens') : null
        );

        return new AiResponse(
            content: trim($content),
            providerSlug: $provider->slug,
            modelIdentifier: $model->model_identifier,
            usage: $usage,
            durationMs: $durationMs,
            finishReason: is_string($finishReason) ? $finishReason : null,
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
            $headers = array_merge($this->resolveExtraHeaders($provider), $this->buildAuthHeaders($provider, $apiKey));
            $timeout = max(5, min(30, (int) ($provider->timeout_seconds ?: 15)));

            $resp = Http::withHeaders($headers)
                ->timeout($timeout)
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

            // Fallback lightweight chat check if /models is not exposed on custom endpoint
            if ($model && $resp->status() === 404) {
                $ping = $this->chat($provider, $model, new AiRequest(
                    systemPrompt: 'Reply with OK.',
                    messages: [['role' => 'user', 'content' => 'Ping']],
                    temperature: 0.0,
                    maxOutputTokens: 10,
                    timeoutSeconds: $timeout,
                ));
                return [
                    'ok' => true,
                    'status' => 'connected',
                    'latency_ms' => $ping->durationMs,
                    'http_status' => 200,
                    'message' => "Connected to {$provider->display_name} via chat completion.",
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
        $headers = array_merge($this->resolveExtraHeaders($provider), $this->buildAuthHeaders($provider, $apiKey));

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
            if ($this->driver() === AiProvider::DRIVER_OPENAI && !preg_match('/^(gpt-|o1|o3|o4|chatgpt-)/i', $id)) {
                continue;
            }
            $caps = ['chat', 'streaming', 'json_mode'];
            if (preg_match('/(4o|4\.1|vision|omni|o3|o4)/i', $id)) {
                $caps[] = 'vision';
            }

            $discovered[] = [
                'model_identifier' => $id,
                'display_name' => $id,
                'capabilities' => array_values(array_unique($caps)),
                'context_window' => null,
                'max_output_tokens' => 4096,
            ];
        }

        return $discovered;
    }

    protected function buildAuthHeaders(AiProvider $provider, string $apiKey): array
    {
        if ($provider->auth_type === 'x_api_key') {
            return ['x-api-key' => $apiKey];
        }

        return ['Authorization' => 'Bearer ' . $apiKey];
    }

    protected function buildPayload(AiModel $model, AiRequest $request, bool $stream): array
    {
        $messages = [];
        if (trim($request->systemPrompt) !== '') {
            $messages[] = ['role' => 'system', 'content' => $request->systemPrompt];
        }

        foreach ($request->messages as $msg) {
            $role = in_array($msg['role'] ?? 'user', ['user', 'assistant', 'system'], true)
                ? $msg['role']
                : 'user';

            if (!empty($msg['images']) && is_array($msg['images'])) {
                $parts = [];
                if (trim((string) ($msg['content'] ?? '')) !== '') {
                    $parts[] = ['type' => 'text', 'text' => (string) $msg['content']];
                }
                foreach ($msg['images'] as $img) {
                    $mime = $img['mime_type'] ?? 'image/jpeg';
                    $b64 = $img['base64'] ?? '';
                    if ($b64 !== '') {
                        $parts[] = [
                            'type' => 'image_url',
                            'image_url' => ['url' => "data:{$mime};base64,{$b64}"],
                        ];
                    }
                }
                $messages[] = ['role' => $role, 'content' => $parts];
            } else {
                $messages[] = ['role' => $role, 'content' => (string) ($msg['content'] ?? '')];
            }
        }

        $payload = [
            'model' => $model->model_identifier,
            'messages' => $messages,
            'temperature' => $request->temperature,
            'max_tokens' => $request->maxOutputTokens,
        ];

        if ($stream) {
            $payload['stream'] = true;
        }
        if ($request->jsonMode) {
            $payload['response_format'] = ['type' => 'json_object'];
        }

        return $payload;
    }
}
