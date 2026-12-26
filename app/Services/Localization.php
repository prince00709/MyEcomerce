<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class Localization
{
    public const CORE = ['en', 'bd', 'sa'];

    private static array $catalogs = [];
    private static array $indexes = [];
    private static array $memo = [];

    public static function normalize($code): string
    {
        if (!is_string($code)) {
            return '';
        }
        $code = strtolower(str_replace('_', '-', trim($code)));
        $base = explode('-', $code)[0];
        return match ($base) {
            'bn', 'bd' => 'bd',
            'ar', 'sa' => 'sa',
            'en' => 'en',
            default => $code,
        };
    }

    public static function slug(string $key): string
    {
        return trim((string) preg_replace('/[^a-z0-9]+/', '_', strtolower($key)), '_');
    }

    public static function legacySlug(string $key): string
    {
        return (string) preg_replace('/[^A-Za-z0-9\_]/', '', str_replace(' ', '_', strtolower($key)));
    }

    private static function filled($value): bool
    {
        return is_string($value) && trim($value) !== '';
    }

    public static function defaultLanguage(): string
    {
        if (!array_key_exists('default', self::$memo)) {
            $value = null;
            try {
                $value = Cache::remember('trilingual_default_language', 600, function () {
                    return DB::table('business_settings')->where('type', 'DEFAULT_LANGUAGE')->value('value') ?: '';
                });
            } catch (Throwable $e) {
                $value = null;
            }
            self::$memo['default'] = self::normalize((string) ($value ?: env('DEFAULT_LANGUAGE', 'en'))) ?: 'en';
        }
        return self::$memo['default'];
    }

    public static function catalog(string $lang): array
    {
        $lang = self::normalize($lang);
        if (!in_array($lang, self::CORE, true)) {
            return [];
        }
        if (!isset(self::$catalogs[$lang])) {
            $path = resource_path("lang/trilingual/{$lang}.json");
            $data = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
            self::$catalogs[$lang] = is_array($data) ? $data : [];
        }
        return self::$catalogs[$lang];
    }

    public static function sections(): array
    {
        if (!isset(self::$catalogs['_sections'])) {
            $path = resource_path('lang/trilingual/sections.json');
            $data = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
            self::$catalogs['_sections'] = is_array($data) ? $data : [];
        }
        return self::$catalogs['_sections'];
    }

    public static function overrides(): array
    {
        if (!array_key_exists('overrides', self::$memo)) {
            try {
                self::$memo['overrides'] = Cache::remember('trilingual_overrides', 600, function () {
                    if (!Schema::hasTable('translation_overrides')) {
                        return [];
                    }
                    $out = [];
                    foreach (DB::table('translation_overrides')->get() as $row) {
                        $entry = [
                            'section' => $row->section,
                            'is_custom' => (bool) $row->is_custom,
                            'en' => $row->en,
                            'bd' => $row->bd,
                            'sa' => $row->sa,
                        ];
                        $decoded = json_decode((string) ($row->translations ?? ''), true);
                        if (is_array($decoded)) {
                            foreach ($decoded as $code => $value) {
                                $code = self::normalize((string) $code);
                                if ($code !== '' && !in_array($code, self::CORE, true) && self::filled($value)) {
                                    $entry[$code] = (string) $value;
                                }
                            }
                        }
                        $out[(string) $row->translation_key] = $entry;
                    }
                    return $out;
                });
            } catch (Throwable $e) {
                self::$memo['overrides'] = [];
            }
        }
        return self::$memo['overrides'];
    }

    public static function legacy(string $lang): array
    {
        $id = 'legacy_' . $lang;
        if (!array_key_exists($id, self::$memo)) {
            try {
                self::$memo[$id] = Cache::remember("translations-{$lang}", 600, function () use ($lang) {
                    return DB::table('translations')->where('lang', $lang)->pluck('lang_value', 'lang_key')->toArray();
                });
            } catch (Throwable $e) {
                self::$memo[$id] = [];
            }
        }
        return self::$memo[$id];
    }

    private static function index(string $name, callable $loader): array
    {
        if (!isset(self::$indexes[$name])) {
            $index = [];
            foreach ($loader() as $key => $value) {
                $slug = self::slug((string) $key);
                if ($slug !== '' && !array_key_exists($slug, $index)) {
                    $index[$slug] = (string) $key;
                }
            }
            self::$indexes[$name] = $index;
        }
        return self::$indexes[$name];
    }

    public static function canonical(string $key): string
    {
        $en = self::catalog('en');
        $overrides = self::overrides();
        if (array_key_exists($key, $en) || array_key_exists($key, $overrides)) {
            return $key;
        }
        // Only resolve legacy identifier-style keys through slugs.
        if (preg_match('/^[a-z0-9_]+$/', $key)) {
            $index = self::index('overrides', fn () => self::overrides());
            if (isset($index[$key])) {
                return $index[$key];
            }
            $index = self::index('en', fn () => self::catalog('en'));
            if (isset($index[$key])) {
                return $index[$key];
            }
        }
        return $key;
    }

    public static function usable(string $lang, $value, string $english): bool
    {
        if (!self::filled($value)) {
            return false;
        }
        if ($lang === 'bd' && !preg_match('/\p{Bengali}/u', $value) && strcasecmp(trim($value), trim($english)) === 0) {
            return false;
        }
        if ($lang === 'sa' && !preg_match('/\p{Arabic}/u', $value) && strcasecmp(trim($value), trim($english)) === 0) {
            return false;
        }
        return true;
    }

    public static function legacyValue(string $key, string $lang): ?string
    {
        $legacy = self::legacy($lang);
        foreach ([$key, self::legacySlug($key), self::slug($key)] as $candidate) {
            if ($candidate !== '' && isset($legacy[$candidate]) && is_string($legacy[$candidate])) {
                return $legacy[$candidate];
            }
        }
        return null;
    }

    public static function value(string $key, string $lang): ?string
    {
        $lang = self::normalize($lang);
        $canonical = self::canonical($key);
        $overrides = self::overrides();
        if (isset($overrides[$canonical][$lang]) && self::filled($overrides[$canonical][$lang])) {
            return $overrides[$canonical][$lang];
        }
        $catalog = self::catalog($lang);
        if (isset($catalog[$canonical]) && self::filled($catalog[$canonical])) {
            return $catalog[$canonical];
        }
        $legacy = self::legacyValue($canonical, $lang);
        if ($legacy === null && $canonical !== $key) {
            $legacy = self::legacyValue($key, $lang);
        }
        if (self::usable($lang, $legacy, $canonical)) {
            return $legacy;
        }
        if ($lang === 'en' && !isset($overrides[$canonical])) {
            return null;
        }
        return null;
    }

    public static function translate(string $key, ?string $lang = null, array $params = []): string
    {
        $lang = self::normalize($lang ?: app()->getLocale());
        $result = null;

        if (in_array($lang, ['bd', 'sa'], true)) {
            $current = self::value($key, $lang);
            if (!self::usable($lang, $current, $key)) {
                $backend = BackendMessages::messages($lang);
                $trimmed = trim($key);
                if (isset($backend[$trimmed]) && is_string($backend[$trimmed])) {
                    return self::interpolate($backend[$trimmed], $params);
                }
            }
        }

        foreach (array_unique([$lang, self::defaultLanguage(), 'en']) as $candidate) {
            $result = self::value($key, $candidate);
            if ($result !== null) {
                break;
            }
        }
        if ($result === null) {
            $result = $key;
        }
        return self::interpolate($result, $params);
    }

    public static function interpolate(string $text, array $params): string
    {
        if (!$params) {
            return $text;
        }
        $pairs = [];
        foreach ($params as $name => $value) {
            if (is_scalar($value) || $value === null) {
                $pairs['{' . $name . '}'] = (string) $value;
                $pairs['{{' . $name . '}}'] = (string) $value;
            }
        }
        return strtr($text, $pairs);
    }

    public static function publicOverrides(string $lang): array
    {
        $out = [];
        foreach (self::overrides() as $key => $row) {
            if (self::filled($row[$lang] ?? null)) {
                $out[(string) $key] = $row[$lang];
            }
        }
        return $out;
    }

    public static function save(string $key, array $values, ?string $section = null, ?bool $custom = null): void
    {
        $hash = hash('sha256', $key);
        $existing = DB::table('translation_overrides')->where('key_hash', $hash)->first();
        $data = ['updated_at' => now()];
        foreach (self::CORE as $lang) {
            if (array_key_exists($lang, $values)) {
                $v = $values[$lang];
                $data[$lang] = ($v === null || trim((string) $v) === '') ? null : (string) $v;
            }
        }
        $extraTranslations = [];
        if ($existing) {
            $decoded = json_decode((string) ($existing->translations ?? ''), true);
            if (is_array($decoded)) {
                foreach ($decoded as $code => $value) {
                    $code = self::normalize((string) $code);
                    if ($code !== '' && !in_array($code, self::CORE, true) && self::filled($value)) {
                        $extraTranslations[$code] = (string) $value;
                    }
                }
            }
        }
        $touchedCustom = false;
        foreach ($values as $lang => $v) {
            $lang = self::normalize((string) $lang);
            if ($lang === '' || in_array($lang, self::CORE, true)) {
                continue;
            }
            $touchedCustom = true;
            if ($v === null || trim((string) $v) === '') {
                unset($extraTranslations[$lang]);
            } else {
                $extraTranslations[$lang] = (string) $v;
            }
        }
        if ($touchedCustom) {
            $data['translations'] = $extraTranslations ? json_encode($extraTranslations, JSON_UNESCAPED_UNICODE) : null;
        }
        if ($section !== null) {
            $data['section'] = $section;
        }
        if ($custom !== null) {
            $data['is_custom'] = $custom;
        }
        if ($existing) {
            DB::table('translation_overrides')->where('id', $existing->id)->update($data);
        } else {
            DB::table('translation_overrides')->insert(array_merge([
                'key_hash' => $hash,
                'translation_key' => $key,
                'section' => self::sections()[$key] ?? 'general',
                'is_custom' => !array_key_exists($key, self::catalog('en')),
                'created_at' => now(),
            ], $data));
        }
    }

    public static function renameLanguageKey(string $old, string $new): void
    {
        $old = self::normalize($old);
        $new = self::normalize($new);
        if ($old === '' || $new === '' || $old === $new) {
            return;
        }
        try {
            foreach (DB::table('translation_overrides')->whereNotNull('translations')->get(['id', 'translations']) as $row) {
                $decoded = json_decode((string) $row->translations, true);
                if (!is_array($decoded) || !array_key_exists($old, $decoded)) {
                    continue;
                }
                $value = $decoded[$old];
                unset($decoded[$old]);
                if (self::filled($value)) {
                    $decoded[$new] = $value;
                }
                DB::table('translation_overrides')->where('id', $row->id)->update([
                    'translations' => $decoded ? json_encode($decoded, JSON_UNESCAPED_UNICODE) : null,
                    'updated_at' => now(),
                ]);
            }
        } catch (Throwable $e) {
            // The column may not exist before the migration runs.
        }
    }

    public static function forgetMemo(): void
    {
        self::$memo = [];
        unset(self::$indexes['overrides']);
    }

    public static function clearCache(): void
    {
        Cache::forget('trilingual_overrides');
        Cache::forget('trilingual_default_language');
        Cache::forget('api_v1_bootstrap_languages');
        Cache::forget('api_v1_active_languages');
        Cache::forget('app.languages');
        Cache::forget('business_settings');

        $codes = self::CORE;
        try {
            $codes = array_merge($codes, DB::table('languages')->pluck('code')->all());
        } catch (Throwable $e) {
            // The languages table may not exist during installation.
        }
        foreach (array_unique(array_merge($codes, ['bn', 'ar'])) as $code) {
            foreach ([
                "translations-{$code}",
                "api_v1_translations_{$code}",
                "api_v1_mega_categories_v4_{$code}",
                "api_v1_mega_brands_v1_{$code}",
                "api_v1_footer_pages_{$code}",
            ] as $cacheKey) {
                Cache::forget($cacheKey);
            }
        }
        self::forgetMemo();
    }
}
