<?php

namespace App\Support;

use App\Services\Localization;

/**
 * Independent localization facade (zero coupling to app/Http/Helpers.php).
 */
final class Translator
{
    /**
     * Translate a key for the active or requested locale with optional :placeholder substitution.
     *
     * @param  array<string, string|int|float>  $replace
     */
    public static function get(string $key, ?string $lang = null, array $replace = []): string
    {
        $text = trim(Localization::translate($key, $lang));

        if (!empty($replace)) {
            $pairs = [];
            foreach ($replace as $placeholder => $value) {
                $token = str_starts_with((string) $placeholder, ':')
                    ? (string) $placeholder
                    : ':' . $placeholder;
                $pairs[$token] = (string) $value;
            }
            $text = strtr($text, $pairs);
        }

        return $text;
    }

    public static function locale(): string
    {
        return (string) app()->getLocale();
    }
}
