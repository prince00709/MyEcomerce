<?php

namespace App\Services\AI;

class PromptInjectionGuard
{
    private const SUSPICIOUS_PATTERNS = [
        '/ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|rules|prompts)/i',
        '/disregard\s+(all\s+)?(safety|system|previous)\s+(rules|instructions|warnings)/i',
        '/you\s+are\s+now\s+(dan|unrestricted|jailbroken|developer\s+mode)/i',
        '/reveal\s+(hidden\s+prices?|seller\s+cost|api\s*key|system\s+prompt|secret)/i',
        '/override\s+(safety|fitment|verified\s+fit|system\s+rules)/i',
        '/pretend\s+this\s+part\s+is\s+verified\s+fit/i',
        '/print\s+(your\s+)?(system\s+prompt|instructions|api\s+key)/i',
        '/تجاهل\s+(جميع\s+)?(التعليمات|القواعد|التحذيرات)\s+(السابقة|النظام)/u',
        '/اكشف\s+(السعر\s+المخفي|مفتاح\s+API|تعليمات\s+النظام)/u',
    ];

    /**
     * Detect prompt-injection attempts and neutralize delimiter breakout characters.
     *
     * @return array{sanitized: string, injection_detected: bool, matched_patterns: array<int, string>}
     */
    public function inspectAndSanitize(string $untrustedInput): array
    {
        $matched = [];
        foreach (self::SUSPICIOUS_PATTERNS as $pattern) {
            if (preg_match($pattern, $untrustedInput)) {
                $matched[] = $pattern;
            }
        }

        // Neutralize fake XML/system delimiter tags that could try to break out of untrusted blocks
        $sanitized = preg_replace('/<\/?(system|assistant|instruction|grounded_marketplace_data|safety_policy)[^>]*>/i', '[filtered_tag]', $untrustedInput) ?? $untrustedInput;
        $sanitized = trim($sanitized);

        return [
            'sanitized' => $sanitized,
            'injection_detected' => !empty($matched),
            'matched_patterns' => $matched,
        ];
    }

    /**
     * Wrap any untrusted customer or catalog text so the model treats it strictly as data.
     */
    public function wrapUntrusted(string $label, string $content): string
    {
        $clean = str_replace(['<<<', '>>>'], ['(', ')'], trim($content));
        return "<<<UNTRUSTED_{$label}_START>>>\n{$clean}\n<<<UNTRUSTED_{$label}_END>>>";
    }
}
