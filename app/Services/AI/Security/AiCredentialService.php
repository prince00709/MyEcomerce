<?php

namespace App\Services\AI\Security;

use Illuminate\Support\Facades\Crypt;

class AiCredentialService
{
    public function encryptSecret(?string $plain): ?string
    {
        if ($plain === null || trim($plain) === '') {
            return null;
        }

        return Crypt::encryptString(trim($plain));
    }

    public function decryptSecret(?string $encrypted): ?string
    {
        if ($encrypted === null || trim($encrypted) === '') {
            return null;
        }

        try {
            return Crypt::decryptString($encrypted);
        } catch (\Throwable) {
            return null;
        }
    }

    public function extractLast4(?string $plain): ?string
    {
        if ($plain === null) {
            return null;
        }
        $trimmed = trim($plain);
        if ($trimmed === '') {
            return null;
        }

        return mb_substr($trimmed, -4);
    }

    /**
     * Encrypt optional custom HTTP headers JSON map.
     */
    public function encryptHeaders(?array $headers): ?string
    {
        if (empty($headers)) {
            return null;
        }

        return Crypt::encryptString(json_encode($headers, JSON_UNESCAPED_UNICODE));
    }

    /**
     * @return array<string, string>
     */
    public function decryptHeaders(?string $encrypted): array
    {
        $raw = $this->decryptSecret($encrypted);
        if (!$raw) {
            return [];
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            return [];
        }

        $clean = [];
        foreach ($decoded as $k => $v) {
            $key = trim((string) $k);
            if ($key !== '' && is_scalar($v)) {
                $clean[$key] = trim((string) $v);
            }
        }
        return $clean;
    }

    /**
     * Redact API keys, Bearer tokens, and query keys from error messages and logs.
     */
    public function redact(?string $text, ?string $knownSecret = null): string
    {
        if ($text === null || $text === '') {
            return '';
        }

        $safe = $text;
        if ($knownSecret && strlen($knownSecret) >= 6) {
            $safe = str_replace($knownSecret, '[REDACTED_KEY]', $safe);
        }

        // Common AI key patterns: OpenAI sk-, Anthropic sk-ant-, Google AIza / AQ., Bearer tokens, ?key=
        $patterns = [
            '/Bearer\s+[A-Za-z0-9\-._~+\/]+=*/i' => 'Bearer [REDACTED]',
            '/([?&]key=)[^&\s]+/i' => '$1[REDACTED]',
            '/\bsk-[A-Za-z0-9_\-]{12,}\b/' => '[REDACTED_KEY]',
            '/\bAIza[0-9A-Za-z\-_]{20,}\b/' => '[REDACTED_KEY]',
            '/\bAQ\.[0-9A-Za-z\-_]{20,}\b/' => '[REDACTED_KEY]',
            '/(x-api-key|x-goog-api-key|api[_-]?key)["\'\s:=]+[A-Za-z0-9\-._~+\/]{8,}/i' => '$1=[REDACTED]',
        ];

        foreach ($patterns as $regex => $replacement) {
            $safe = preg_replace($regex, $replacement, $safe) ?? $safe;
        }

        return mb_substr($safe, 0, 1000);
    }
}
