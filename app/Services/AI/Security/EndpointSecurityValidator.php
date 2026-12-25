<?php

namespace App\Services\AI\Security;

use App\Services\AI\DTOs\AiProviderException;

class EndpointSecurityValidator
{
    private const BLOCKED_HOSTS = [
        'localhost',
        'localhost.localdomain',
        'metadata.google.internal',
        'metadata.goog',
        '169.254.169.254',
        '100.100.100.200',
        '0.0.0.0',
        '::1',
        '[::1]',
    ];

    /**
     * Validate an outbound AI provider base URL against SSRF, unsafe schemes,
     * loopback/private/link-local IPs, and cloud metadata endpoints.
     */
    public function validateBaseUrl(string $url, bool $resolveDns = true): string
    {
        $trimmed = rtrim(trim($url), '/');
        if ($trimmed === '') {
            throw new AiProviderException('API base URL is required.', AiProviderException::CAT_SECURITY, 422, false);
        }

        $parsed = parse_url($trimmed);
        if (!is_array($parsed) || empty($parsed['scheme']) || empty($parsed['host'])) {
            throw new AiProviderException('Invalid API base URL format.', AiProviderException::CAT_SECURITY, 422, false);
        }

        $scheme = strtolower((string) $parsed['scheme']);
        if ($scheme !== 'https') {
            throw new AiProviderException(
                'Only HTTPS API endpoints are permitted for AI providers.',
                AiProviderException::CAT_SECURITY,
                422,
                false
            );
        }

        if (!empty($parsed['user']) || !empty($parsed['pass'])) {
            throw new AiProviderException(
                'Embedded credentials in API base URL are not allowed.',
                AiProviderException::CAT_SECURITY,
                422,
                false
            );
        }

        $host = strtolower(trim((string) $parsed['host'], '[]'));
        if (in_array($host, self::BLOCKED_HOSTS, true) || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
            throw new AiProviderException(
                'Target host is blocked by SSRF security policy.',
                AiProviderException::CAT_SECURITY,
                422,
                false
            );
        }

        // If host is directly an IP literal, reject any private/reserved/loopback IP
        if (filter_var($host, FILTER_VALIDATE_IP)) {
            $this->assertPublicIp($host);
            return $trimmed;
        }

        if ($resolveDns && !app()->environment('testing')) {
            $ips = @gethostbynamel($host);
            if (is_array($ips)) {
                foreach ($ips as $ip) {
                    $this->assertPublicIp($ip);
                }
            }
        }

        return $trimmed;
    }

    private function assertPublicIp(string $ip): void
    {
        $isPublic = filter_var(
            $ip,
            FILTER_VALIDATE_IP,
            FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
        );

        if ($isPublic === false) {
            throw new AiProviderException(
                'Private, loopback, or reserved IP addresses are blocked by SSRF protection.',
                AiProviderException::CAT_SECURITY,
                422,
                false
            );
        }
    }
}
