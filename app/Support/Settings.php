<?php

namespace App\Support;

use App\Models\BusinessSetting;
use Illuminate\Support\Facades\Cache;

/**
 * Independent application settings facade (zero coupling to app/Http/Helpers.php).
 * Maintains a request-scoped memo backed by Laravel's cache store for O(1) reads.
 */
final class Settings
{
    private const CACHE_KEY = 'business_settings';
    private const CACHE_TTL_SECONDS = 86400;

    /** @var array<string, mixed>|null */
    private static ?array $byType = null;

    /** @var array<string, mixed> */
    private static array $byTypeLang = [];

    public static function get(string $key, mixed $default = null, ?string $lang = null): mixed
    {
        self::warm();

        if ($lang !== null && $lang !== '') {
            $langKey = $key . '::' . $lang;
            if (array_key_exists($langKey, self::$byTypeLang) && self::$byTypeLang[$langKey] !== null) {
                return self::$byTypeLang[$langKey];
            }
        }

        if (self::$byType !== null && array_key_exists($key, self::$byType) && self::$byType[$key] !== null) {
            return self::$byType[$key];
        }

        return $default;
    }

    public static function string(string $key, string $default = '', ?string $lang = null): string
    {
        $val = self::get($key, null, $lang);
        if ($val === null) {
            return $default;
        }
        $str = trim((string) $val);
        return $str !== '' ? $str : $default;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $val = self::get($key, null);
        if ($val === null || $val === '') {
            return $default;
        }
        if (is_bool($val)) {
            return $val;
        }
        return in_array(strtolower(trim((string) $val)), ['1', 'true', 'yes', 'on'], true);
    }

    public static function int(string $key, int $default = 0): int
    {
        $val = self::get($key, null);
        return is_numeric($val) ? (int) $val : $default;
    }

    public static function float(string $key, float $default = 0.0): float
    {
        $val = self::get($key, null);
        return is_numeric($val) ? (float) $val : $default;
    }

    public static function set(string $key, mixed $value, ?string $lang = null): void
    {
        $attributes = ['type' => $key];
        if ($lang !== null && $lang !== '') {
            $attributes['lang'] = $lang;
        } else {
            $attributes['lang'] = null;
        }

        BusinessSetting::updateOrCreate($attributes, [
            'value' => is_bool($value) ? ($value ? '1' : '0') : (is_array($value) ? json_encode($value) : (string) $value),
        ]);

        self::flush();
    }

    public static function flush(): void
    {
        self::$byType = null;
        self::$byTypeLang = [];
        Cache::forget(self::CACHE_KEY);
        $GLOBALS['__reset_business_settings_memo'] = true;
    }

    private static function warm(): void
    {
        if (self::$byType !== null) {
            return;
        }

        self::$byType = [];
        self::$byTypeLang = [];

        try {
            $rows = Cache::remember(self::CACHE_KEY, self::CACHE_TTL_SECONDS, static function () {
                return BusinessSetting::all(['type', 'lang', 'value']);
            });

            foreach ($rows as $row) {
                $type = (string) $row->type;
                $lang = $row->lang ? (string) $row->lang : null;
                if ($lang !== null && $lang !== '') {
                    self::$byTypeLang[$type . '::' . $lang] = $row->value;
                } else {
                    self::$byType[$type] = $row->value;
                }
            }
        } catch (\Throwable) {
            // Allow graceful degradation before DB boot / in unit tests without DB.
        }
    }
}
