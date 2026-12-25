<?php

namespace App\Services\AI\Providers;

use App\Models\AI\AiModel;
use App\Models\AI\AiProvider;
use App\Services\AI\Contracts\AiProviderInterface;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AI\DTOs\AiResponse;
use App\Services\AI\Security\AiCredentialService;
use App\Services\AI\Security\EndpointSecurityValidator;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;

abstract class AbstractAiProvider implements AiProviderInterface
{
    public function __construct(
        protected readonly AiCredentialService $credentials,
        protected readonly EndpointSecurityValidator $endpointValidator,
    ) {}

    protected function resolveApiKey(AiProvider $provider): string
    {
        $key = $this->credentials->decryptSecret($provider->api_key_encrypted);
        if (!$key) {
            throw new AiProviderException(
                "API key is not configured for provider [{$provider->display_name}].",
                AiProviderException::CAT_AUTH,
                401,
                false,
                null,
                'provider_auth_expired',
                'admin_key_refresh',
                'contact_support'
            );
        }

        return $key;
    }

    protected function resolveValidatedBaseUrl(AiProvider $provider): string
    {
        $url = $provider->effectiveBaseUrl();
        return $this->endpointValidator->validateBaseUrl($url);
    }

    protected function resolveExtraHeaders(AiProvider $provider): array
    {
        return $this->credentials->decryptHeaders($provider->extra_headers_encrypted);
    }

    protected function classifyAndThrowHttpError(Response $response, string $providerName, string $apiKey): never
    {
        $status = $response->status();
        $json = $response->json();
        $rawMsg = is_array($json)
            ? (string) (
                data_get($json, 'error.message')
                ?? data_get($json, 'message')
                ?? data_get($json, 'error')
                ?? $response->body()
            )
            : $response->body();

        $redacted = $this->credentials->redact($rawMsg ?: "HTTP {$status} from {$providerName}", $apiKey);

        $category = match (true) {
            in_array($status, [401, 403], true) => AiProviderException::CAT_AUTH,
            $status === 429 => AiProviderException::CAT_RATE_LIMIT,
            $status === 408 || $status === 504 => AiProviderException::CAT_TIMEOUT,
            $status >= 500 => AiProviderException::CAT_SERVER,
            default => AiProviderException::CAT_INVALID_REQUEST,
        };

        $limitType = match ($category) {
            AiProviderException::CAT_RATE_LIMIT => 'provider_quota_exceeded',
            AiProviderException::CAT_AUTH => 'provider_auth_expired',
            default => null,
        };

        throw new AiProviderException(
            "{$providerName} error ({$status}): {$redacted}",
            $category,
            $status,
            AiProviderException::isFallbackEligibleCategory($category),
            null,
            $limitType
        );
    }

    protected function classifyAndThrowConnectionError(ConnectionException $e, string $providerName, string $apiKey): never
    {
        $msg = $this->credentials->redact($e->getMessage(), $apiKey);
        $isTimeout = stripos($msg, 'timed out') !== false || stripos($msg, 'timeout') !== false || stripos($msg, 'cURL error 28') !== false;
        $category = $isTimeout ? AiProviderException::CAT_TIMEOUT : AiProviderException::CAT_NETWORK;

        throw new AiProviderException(
            "{$providerName} connection failure: {$msg}",
            $category,
            $isTimeout ? 504 : 503,
            true,
            $e
        );
    }

    /**
     * Default streaming fallback: executes chat() and emits the content in natural chunks.
     * Providers with native SSE support override this method.
     */
    public function streamChat(AiProvider $provider, AiModel $model, AiRequest $request, callable $onChunk): AiResponse
    {
        $response = $this->chat($provider, $model, $request);
        $chunks = preg_split('/(?<=\s)/u', $response->content) ?: [$response->content];
        $buffer = '';
        foreach ($chunks as $word) {
            $buffer .= $word;
            if (mb_strlen($buffer) >= 24) {
                $onChunk($buffer);
                $buffer = '';
            }
        }
        if ($buffer !== '') {
            $onChunk($buffer);
        }

        return $response;
    }
}
