<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;

class ContentTranslations
{
    private static ?array $dictionary = null;

    public const RELATIONS = [
        'products' => ['table' => 'product_translations', 'fk' => 'product_id', 'fields' => ['name', 'unit', 'description'], 'label' => 'name'],
        'categories' => ['table' => 'category_translations', 'fk' => 'category_id', 'fields' => ['name'], 'label' => 'name'],
        'pages' => ['table' => 'page_translations', 'fk' => 'page_id', 'fields' => ['title', 'content'], 'label' => 'title'],
        'flash_deals' => ['table' => 'flash_deal_translations', 'fk' => 'flash_deal_id', 'fields' => ['title'], 'label' => 'title'],
    ];

    public const COLUMNS = [
        'top_banners' => [
            'content' => ['en' => 'content', 'bd' => 'content_bd', 'sa' => 'content_ar'],
            'badge' => ['en' => 'badge_en', 'bd' => 'badge_bd', 'sa' => 'badge_ar'],
        ],
        'homepage_sections' => [
            'title' => ['en' => 'title_en', 'bd' => 'title_bd', 'sa' => 'title_ar'],
            'subtitle' => ['en' => 'subtitle_en', 'bd' => 'subtitle_bd', 'sa' => 'subtitle_ar'],
        ],
        'testimonials' => [
            'role' => ['en' => 'role_en', 'bd' => 'role_bd', 'sa' => 'role_ar'],
            'quote' => ['en' => 'quote_en', 'bd' => 'quote_bd', 'sa' => 'quote_ar'],
        ],
    ];

    public const JSON_SETTINGS = [
        'website_header_settings',
        'website_footer_settings',
        'website_homepage_settings',
        'header_menu_items',
        'header_mega_menu_config',
    ];

    public const TEXT_SETTINGS = [
        'site_motto',
        'frontend_copyright_text',
        'cookies_agreement_text',
        'website_popup_content',
        'contact_address',
        'meta_title',
        'meta_description',
    ];

    public static function dictionary(): array
    {
        if (self::$dictionary === null) {
            $path = resource_path('lang/trilingual/content.json');
            $data = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
            self::$dictionary = is_array($data) ? $data : [];
        }
        return self::$dictionary;
    }

    public static function bundled(string $text, string $lang): string
    {
        $text = trim($text);
        if ($text === '') {
            return '';
        }
        if ($lang === 'en') {
            return $text;
        }
        $dict = self::dictionary();
        if (!empty($dict[$text][$lang])) {
            return (string) $dict[$text][$lang];
        }
        $catalog = Localization::catalog($lang);
        return (string) ($catalog[$text] ?? '');
    }

    public static function localizedText(?string $text, ?string $lang = null): string
    {
        $text = (string) $text;
        $lang = Localization::normalize($lang ?: app()->getLocale());
        if ($lang === 'en' || trim($text) === '') {
            return $text;
        }
        $translated = self::bundled($text, $lang);
        return $translated !== '' ? $translated : $text;
    }

    public static function setting(string $key, ?string $lang = null, $default = ''): string
    {
        $lang = Localization::normalize($lang ?: app()->getLocale());
        $base = (string) (get_setting($key, $default) ?? '');
        if ($lang === 'en') {
            return $base;
        }
        $suffix = $lang === 'sa' ? 'ar' : $lang;
        $stored = self::rawSetting($key . '_' . $suffix);
        if ($stored !== null && trim($stored) !== '') {
            return $stored;
        }
        return self::localizedText($base, $lang);
    }

    private static array $settingMemo = [];

    private static function rawSetting(string $key): ?string
    {
        if (!array_key_exists($key, self::$settingMemo)) {
            self::$settingMemo[$key] = DB::table('business_settings')->where('type', $key)->value('value');
        }
        return self::$settingMemo[$key];
    }

    public static function forgetSettings(): void
    {
        self::$settingMemo = [];
    }

    public static function defaults(string $key): array
    {
        return match ($key) {
            'website_header_settings' => [
                'topbar_banner_text_en' => 'Free delivery across Riyadh on orders over 500 SAR',
                'topbar_banner_text_ar' => 'توصيل مجاني داخل الرياض للطلبات فوق 500 ريال',
            ],
            'website_footer_settings' => [
                'about_en' => "ecomerceNext is Saudi Arabia's dedicated B2B automotive spare parts marketplace connecting workshops, retailers, and fleet operators with genuine OEM & OES inventory.",
                'about_ar' => 'منصة إيكوميرس نكست لتجارة قطع غيار السيارات بالجملة والأعمال في المملكة العربية السعودية. قطع غيار أصلية وبديلة معتمدة، أسعار جملة متدرجة، وشحن سريع لكافة المناطق.',
                'widget_one_title_en' => 'Quick Links',
                'widget_one_title_ar' => 'روابط سريعة',
            ],
            default => [],
        };
    }

    public static function fieldKeys(string $englishKey): array
    {
        if (str_ends_with($englishKey, '_en')) {
            $base = substr($englishKey, 0, -3);
            return ['en' => $englishKey, 'bd' => $base . '_bd', 'sa' => $base . '_ar'];
        }
        $base = substr($englishKey, 0, -2);
        return ['en' => $englishKey, 'bd' => $base . 'Bd', 'sa' => $base . 'Ar'];
    }

    public static function isEnglishKey(string $key): bool
    {
        return str_ends_with($key, '_en') || (bool) preg_match('/[a-z]En$/', $key);
    }

    private static function skipField(string $key): bool
    {
        return (bool) preg_match('/^(author_name|author|brand|company|partner)(_en|En)$/i', $key);
    }

    private static function entry(string $id, string $section, string $label, string $field, array $values): array
    {
        return [
            'id' => $id,
            'section' => $section,
            'label' => $label,
            'field' => $field,
            'en' => (string) ($values['en'] ?? ''),
            'bd' => (string) ($values['bd'] ?? ''),
            'sa' => (string) ($values['sa'] ?? ''),
        ];
    }

    private static function isJson(string $value): bool
    {
        $v = trim($value);
        if ($v === '' || !in_array($v[0], ['[', '{'], true)) {
            return false;
        }
        json_decode($v);
        return json_last_error() === JSON_ERROR_NONE;
    }

    public static function all(?string $section = null): array
    {
        $out = [];
        $want = fn ($s) => $section === null || $section === '' || $section === 'all' || $section === $s;

        foreach (self::RELATIONS as $entity => $cfg) {
            if (!$want($entity) || !Schema::hasTable($entity) || !Schema::hasTable($cfg['table'])) {
                continue;
            }
            $translations = [];
            foreach (DB::table($cfg['table'])->get() as $tr) {
                $lang = Localization::normalize((string) $tr->lang);
                if (in_array($lang, Localization::CORE, true)) {
                    // Prefer canonical codes when both canonical and alias rows exist.
                    if (!isset($translations[$tr->{$cfg['fk']}][$lang]) || $tr->lang === $lang) {
                        $translations[$tr->{$cfg['fk']}][$lang] = $tr;
                    }
                }
            }
            foreach (DB::table($entity)->orderBy('id')->get() as $row) {
                foreach ($cfg['fields'] as $field) {
                    $values = [];
                    foreach (Localization::CORE as $lang) {
                        $tr = $translations[$row->id][$lang] ?? null;
                        $values[$lang] = $tr->{$field} ?? '';
                    }
                    if ($values['en'] === '' || $values['en'] === null) {
                        $values['en'] = $row->{$field} ?? '';
                    }
                    if ($values['en'] === '' && $values['bd'] === '' && $values['sa'] === '') {
                        continue;
                    }
                    if (self::isJson((string) $values['en'])) {
                        continue;
                    }
                    $out[] = self::entry("$entity:{$row->id}:$field", $entity, (string) $row->{$cfg['label']}, $field, $values);
                }
            }
        }

        foreach (self::COLUMNS as $entity => $fields) {
            if (!$want($entity) || !Schema::hasTable($entity)) {
                continue;
            }
            foreach (DB::table($entity)->orderBy('id')->get() as $row) {
                $label = (string) ($row->title_en ?? $row->key ?? $row->badge_en ?? $row->content ?? ($entity . ' #' . $row->id));
                foreach ($fields as $field => $cols) {
                    $values = [];
                    foreach ($cols as $lang => $col) {
                        $values[$lang] = $row->{$col} ?? '';
                    }
                    if ($entity === 'top_banners' && $field === 'content' && $values['en'] === '') {
                        $values['en'] = (string) ($row->text ?? '');
                    }
                    if (implode('', $values) === '') {
                        continue;
                    }
                    $out[] = self::entry("$entity:{$row->id}:$field", $entity, $label, $field, $values);
                }
                if ($entity === 'homepage_sections' && $row->config) {
                    $config = json_decode((string) $row->config, true);
                    if (is_array($config)) {
                        self::collectJson($config, [], "homepage_config:{$row->id}", 'homepage_sections', $label, $out);
                    }
                }
            }
        }

        if ($want('settings') || $want('homepage_sections')) {
            foreach (self::JSON_SETTINGS as $key) {
                $target = $key === 'website_homepage_settings' ? 'homepage_sections' : 'settings';
                if (!$want($target)) {
                    continue;
                }
                $data = self::readJsonSetting($key);
                self::collectJson($data, [], 'settings:' . $key, $target, $key, $out);
            }
        }

        if ($want('settings')) {
            foreach (self::TEXT_SETTINGS as $key) {
                $base = DB::table('business_settings')->where('type', $key)->value('value');
                if ($base === null || $base === '') {
                    continue;
                }
                $out[] = self::entry('setting:' . $key, 'settings', $key, $key, [
                    'en' => $base,
                    'bd' => DB::table('business_settings')->where('type', $key . '_bd')->value('value') ?? '',
                    'sa' => DB::table('business_settings')->where('type', $key . '_ar')->value('value') ?? '',
                ]);
            }
            $extra = self::readJsonSetting('website_appearance_extra');
            if (!empty($extra['website_popup_title'])) {
                $out[] = self::entry('setting:website_popup_title', 'settings', 'website_popup_title', 'website_popup_title', [
                    'en' => $extra['website_popup_title'],
                    'bd' => DB::table('business_settings')->where('type', 'website_popup_title_bd')->value('value') ?? '',
                    'sa' => DB::table('business_settings')->where('type', 'website_popup_title_ar')->value('value') ?? '',
                ]);
            }
        }

        return $out;
    }

    private static function collectJson(array $data, array $path, string $prefix, string $section, string $label, array &$out): void
    {
        foreach ($data as $key => $value) {
            $next = array_merge($path, [(string) $key]);
            if (is_array($value)) {
                self::collectJson($value, $next, $prefix, $section, $label, $out);
            } elseif (is_string($key) && is_string($value) && self::isEnglishKey($key) && !self::skipField($key)) {
                $keys = self::fieldKeys($key);
                $values = [
                    'en' => $value,
                    'bd' => is_string($data[$keys['bd']] ?? null) ? $data[$keys['bd']] : '',
                    'sa' => is_string($data[$keys['sa']] ?? null) ? $data[$keys['sa']] : '',
                ];
                if (implode('', $values) === '') {
                    continue;
                }
                $encoded = rtrim(strtr(base64_encode(json_encode($next)), '+/', '-_'), '=');
                $out[] = self::entry($prefix . ':' . $encoded, $section, $label, implode('.', $next), $values);
            }
        }
    }

    public static function readJsonSetting(string $key): array
    {
        $raw = DB::table('business_settings')->where('type', $key)->value('value');
        $data = is_string($raw) ? json_decode($raw, true) : null;
        $data = is_array($data) ? $data : [];
        $defaults = self::defaults($key);
        if ($defaults) {
            $data = array_merge($defaults, $data);
        }
        return $data;
    }

    private static function writeSetting(string $key, string $value): void
    {
        $exists = DB::table('business_settings')->where('type', $key)->exists();
        if ($exists) {
            DB::table('business_settings')->where('type', $key)->update(['value' => $value, 'updated_at' => now()]);
        } else {
            DB::table('business_settings')->insert(['type' => $key, 'value' => $value, 'created_at' => now(), 'updated_at' => now()]);
        }
        unset(self::$settingMemo[$key]);
    }

    private static function decodePath(string $encoded): array
    {
        $json = base64_decode(strtr($encoded, '-_', '+/'), true);
        $path = $json === false ? null : json_decode($json, true);
        if (!is_array($path) || !$path) {
            throw new InvalidArgumentException('Invalid content translation identifier.');
        }
        return $path;
    }

    private static function setJson(array &$data, array $path, array $values): void
    {
        $ref = &$data;
        $last = array_pop($path);
        foreach ($path as $part) {
            if (!isset($ref[$part]) || !is_array($ref[$part])) {
                throw new InvalidArgumentException('Content translation was not found.');
            }
            $ref = &$ref[$part];
        }
        if (!is_string($last) || !self::isEnglishKey($last) || !array_key_exists($last, $ref)) {
            throw new InvalidArgumentException('Content translation was not found.');
        }
        foreach (self::fieldKeys($last) as $lang => $key) {
            if (array_key_exists($lang, $values)) {
                $ref[$last === $key ? $last : $key] = (string) ($values[$lang] ?? '');
            }
        }
    }

    public static function save(string $id, array $values, bool $clear = true): void
    {
        $parts = explode(':', $id);
        $type = $parts[0];

        DB::transaction(function () use ($parts, $type, $values) {
            if (isset(self::RELATIONS[$type]) && count($parts) === 3) {
                $cfg = self::RELATIONS[$type];
                $row = DB::table($type)->where('id', (int) $parts[1])->first();
                $field = $parts[2];
                if (!$row || !in_array($field, $cfg['fields'], true)) {
                    throw new InvalidArgumentException('Content translation was not found.');
                }
                foreach (Localization::CORE as $lang) {
                    if (!array_key_exists($lang, $values)) {
                        continue;
                    }
                    $value = (string) ($values[$lang] ?? '');
                    $aliases = $lang === 'bd' ? ['bd', 'bn'] : ($lang === 'sa' ? ['sa', 'ar'] : ['en']);
                    $existing = DB::table($cfg['table'])->where($cfg['fk'], $row->id)->whereIn('lang', $aliases)->orderByRaw('lang = ? desc', [$lang])->first();
                    if ($existing) {
                        DB::table($cfg['table'])->where('id', $existing->id)->update([$field => $value, 'updated_at' => now()]);
                    } elseif ($value !== '') {
                        $insert = [$cfg['fk'] => $row->id, 'lang' => $lang, 'created_at' => now(), 'updated_at' => now()];
                        if ($type === 'pages') {
                            $insert['title'] = '';
                            $insert['content'] = '';
                        }
                        $insert[$field] = $value;
                        DB::table($cfg['table'])->insert($insert);
                    }
                    if ($lang === 'en') {
                        DB::table($type)->where('id', $row->id)->update([$field => $value]);
                    }
                }
                return;
            }

            if (isset(self::COLUMNS[$type]) && count($parts) === 3) {
                $field = $parts[2];
                if (!isset(self::COLUMNS[$type][$field])) {
                    throw new InvalidArgumentException('Content translation was not found.');
                }
                $update = [];
                foreach (self::COLUMNS[$type][$field] as $lang => $col) {
                    if (array_key_exists($lang, $values)) {
                        $update[$col] = (string) ($values[$lang] ?? '');
                    }
                }
                if (!DB::table($type)->where('id', (int) $parts[1])->exists()) {
                    throw new InvalidArgumentException('Content translation was not found.');
                }
                if ($update) {
                    DB::table($type)->where('id', (int) $parts[1])->update($update);
                }
                return;
            }

            if ($type === 'homepage_config' && count($parts) === 3) {
                $row = DB::table('homepage_sections')->where('id', (int) $parts[1])->lockForUpdate()->first();
                if (!$row) {
                    throw new InvalidArgumentException('Content translation was not found.');
                }
                $data = json_decode((string) $row->config, true) ?: [];
                self::setJson($data, self::decodePath($parts[2]), $values);
                DB::table('homepage_sections')->where('id', $row->id)->update(['config' => json_encode($data, JSON_UNESCAPED_UNICODE)]);
                return;
            }

            if ($type === 'settings' && count($parts) === 3 && in_array($parts[1], self::JSON_SETTINGS, true)) {
                $data = self::readJsonSetting($parts[1]);
                self::setJson($data, self::decodePath($parts[2]), $values);
                self::writeSetting($parts[1], json_encode($data, JSON_UNESCAPED_UNICODE));
                return;
            }

            if ($type === 'setting' && count($parts) === 2 && (in_array($parts[1], self::TEXT_SETTINGS, true) || $parts[1] === 'website_popup_title')) {
                $key = $parts[1];
                foreach (Localization::CORE as $lang) {
                    if (!array_key_exists($lang, $values)) {
                        continue;
                    }
                    $value = (string) ($values[$lang] ?? '');
                    if ($lang === 'en' && $key === 'website_popup_title') {
                        $extra = self::readJsonSetting('website_appearance_extra');
                        $extra['website_popup_title'] = $value;
                        self::writeSetting('website_appearance_extra', json_encode($extra, JSON_UNESCAPED_UNICODE));
                    } else {
                        $suffix = $lang === 'en' ? '' : ($lang === 'sa' ? '_ar' : '_bd');
                        self::writeSetting($key . $suffix, $value);
                    }
                }
                return;
            }

            throw new InvalidArgumentException('Content translation was not found.');
        });

        if ($clear) {
            self::clearCache();
        }
    }

    public static function seed(): array
    {
        $updated = 0;
        $missing = [];
        DB::transaction(function () use (&$updated, &$missing) {
            foreach (self::all() as $entry) {
                $changes = [];
                foreach (['bd', 'sa'] as $lang) {
                    $current = trim($entry[$lang]);
                    $english = trim($entry['en']);
                    if ($english === '') {
                        continue;
                    }
                    if ($current !== '') {
                        continue;
                    }
                    $translated = self::bundled($english, $lang);
                    if ($translated !== '') {
                        $changes[$lang] = $translated;
                    } else {
                        $missing[] = $english;
                    }
                }
                if ($changes) {
                    self::save($entry['id'], $changes, false);
                    $updated++;
                }
            }
        });
        self::clearCache();
        return ['updated' => $updated, 'missing' => array_values(array_unique($missing))];
    }

    public static function fillJson(array $data): array
    {
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                $data[$key] = self::fillJson($value);
            } elseif (is_string($key) && is_string($value) && self::isEnglishKey($key) && !self::skipField($key)) {
                $keys = self::fieldKeys($key);
                foreach (['bd', 'sa'] as $lang) {
                    if (empty($data[$keys[$lang]])) {
                        $translated = self::bundled($value, $lang);
                        if ($translated !== '') {
                            $data[$keys[$lang]] = $translated;
                        }
                    }
                }
            }
        }
        return $data;
    }

    public static function preserveJson(array $incoming, array $previous): array
    {
        foreach ($incoming as $key => $value) {
            if (is_array($value)) {
                if (isset($previous[$key]) && is_array($previous[$key])) {
                    $incoming[$key] = self::preserveJson($value, $previous[$key]);
                }
            } elseif (is_string($key) && self::isEnglishKey($key)) {
                foreach (['bd', 'sa'] as $lang) {
                    $translatedKey = self::fieldKeys($key)[$lang];
                    if (!array_key_exists($translatedKey, $incoming)
                        && isset($previous[$translatedKey])
                        && ($previous[$key] ?? null) === $value) {
                        $incoming[$translatedKey] = $previous[$translatedKey];
                    }
                }
            }
        }
        return $incoming;
    }

    public static function clearCache(): void
    {
        self::forgetSettings();
        Localization::clearCache();
        HomepageService::clearCache();
    }
}
