<?php

namespace App\Services;

use App\Models\NotificationType;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\JsonResponse;

class BackendMessages
{
    private static array $messages = [];
    private static array $patterns = [];

    public static function locale(?string $lang = null): string
    {
        return Localization::normalize($lang ?: app()->getLocale()) ?: 'en';
    }

    public static function messages(string $lang): array
    {
        $lang = self::locale($lang);
        if (!in_array($lang, ['bd', 'sa'], true)) {
            return [];
        }
        if (!isset(self::$messages[$lang])) {
            $path = resource_path("lang/{$lang}/backend.php");
            self::$messages[$lang] = is_file($path) ? require $path : [];
        }
        return self::$messages[$lang];
    }

    public static function lookup(string $key, ?string $lang = null): ?string
    {
        $lang = self::locale($lang);
        $overrides = Localization::overrides();
        if (isset($overrides[$key][$lang]) && is_string($overrides[$key][$lang]) && trim($overrides[$key][$lang]) !== '') {
            return $overrides[$key][$lang];
        }

        if ($lang === 'en') {
            return null;
        }

        // Backend-specific translations take precedence over generic catalog wording.
        $messages = self::messages($lang);
        if (isset($messages[$key]) && is_string($messages[$key]) && $messages[$key] !== '') {
            return $messages[$key];
        }

        // Use exact keys only; slug-based matching can turn identifiers into messages.
        $catalog = Localization::catalog($lang);
        if (isset($catalog[$key]) && Localization::usable($lang, $catalog[$key], $key)) {
            return $catalog[$key];
        }

        $legacy = Localization::legacy($lang);
        foreach (array_unique([$key, Localization::legacySlug($key)]) as $candidate) {
            if ($candidate !== '' && isset($legacy[$candidate]) && Localization::usable($lang, $legacy[$candidate], $key)) {
                // Only allow legacy slug matching for ordinary text messages.
                if ($candidate !== $key && !preg_match('/^[\p{L}\p{N} _]+$/u', $key)) {
                    continue;
                }
                return $legacy[$candidate];
            }
        }
        return null;
    }

    public static function translate($message, ?string $lang = null, array $params = [])
    {
        if (!is_string($message) || $message === '') {
            return $message;
        }
        $lang = self::locale($lang);
        $trimmed = trim($message);

        $result = self::lookup($trimmed, $lang);
        if ($result === null && $lang !== 'en') {
            $normalized = preg_replace('/\s+/u', ' ', $trimmed);
            if (is_string($normalized) && $normalized !== $trimmed) {
                $result = self::lookup($normalized, $lang);
            }
        }

        if ($result !== null) {
            return self::replace($result, $params);
        }

        if ($lang === 'en') {
            return self::replace($message, $params);
        }

        // Laravel appends a summary when several validation rules fail.
        if (preg_match('/^(.*) \(and (\d+) more errors?\)$/su', $trimmed, $m)) {
            $first = self::translate($m[1], $lang);
            $suffix = $lang === 'bd'
                ? "(এবং আরও {$m[2]} টি ত্রুটি)"
                : "(و{$m[2]} أخطاء أخرى)";
            return $first . ' ' . $suffix;
        }
        if (strlen($trimmed) <= 5000) {
            foreach (self::patterns($lang) as $pattern) {
                if (preg_match($pattern['regex'], $trimmed, $matches)) {
                    $captured = [];
                    foreach ($pattern['names'] as $i => $name) {
                        $captured[$name] = $matches[$i + 1];
                        if (in_array($name, ['attribute', 'other'], true)) {
                            $attributes = trans('validation.attributes', [], $lang);
                            $attributeKey = str_replace(' ', '_', $captured[$name]);
                            if (is_array($attributes) && isset($attributes[$attributeKey]) && is_string($attributes[$attributeKey])) {
                                $captured[$name] = $attributes[$attributeKey];
                            }
                        }
                    }
                    $translated = self::lookup($pattern['key'], $lang) ?? $pattern['key'];
                    return self::replace($translated, $captured + $params);
                }
            }
        }

        return self::replace($message, $params);
    }

    private static function replace(string $text, array $params): string
    {
        if (!$params) {
            return $text;
        }
        $pairs = [];
        foreach ($params as $name => $value) {
            if (is_scalar($value) || $value === null) {
                $value = (string) $value;
                $pairs['[[' . $name . ']]'] = $value;
                $pairs['{{' . $name . '}}'] = $value;
                $pairs['{' . $name . '}'] = $value;
                $pairs[':' . $name] = $value;
            }
        }
        return strtr($text, $pairs);
    }

    private static function patterns(string $lang): array
    {
        if (isset(self::$patterns[$lang])) {
            return self::$patterns[$lang];
        }
        $patterns = [];
        foreach (self::messages($lang) as $key => $_) {
            $key = (string) $key;
            if (!preg_match_all('/\[\[[A-Za-z_][A-Za-z0-9_\/]*\]\]|\{[A-Za-z_][A-Za-z0-9_]*\}|(?<![\w]):[A-Za-z_][A-Za-z0-9_]*/', $key, $m, PREG_OFFSET_CAPTURE)) {
                continue;
            }
            $regex = '';
            $offset = 0;
            $names = [];
            $literal = '';
            foreach ($m[0] as [$token, $position]) {
                $part = substr($key, $offset, $position - $offset);
                $literal .= $part;
                $regex .= preg_quote($part, '~');
                $name = ltrim($token, '[{:');
                $name = rtrim($name, ']}');
                $names[] = $name;
                $regex .= '(.+?)';
                $offset = $position + strlen($token);
            }
            $part = substr($key, $offset);
            $literal .= $part;
            $regex .= preg_quote($part, '~');

            // Avoid broad patterns that could match unrelated text.
            if (strlen(trim(preg_replace('/[^A-Za-z]+/', ' ', $literal))) < 8) {
                continue;
            }
            $patterns[] = [
                'key' => $key,
                'regex' => '~^' . $regex . '$~su',
                'names' => $names,
                'weight' => strlen($literal),
            ];
        }
        usort($patterns, fn ($a, $b) => $b['weight'] <=> $a['weight']);
        return self::$patterns[$lang] = $patterns;
    }

    public static function errors($errors, ?string $lang = null)
    {
        if (is_string($errors)) {
            return self::translate($errors, $lang);
        }
        if (is_array($errors)) {
            foreach ($errors as $key => $value) {
                if (is_string($value) || is_array($value)) {
                    $errors[$key] = self::errors($value, $lang);
                }
            }
        }
        return $errors;
    }

    public static function translateResponse(JsonResponse $response, ?string $lang = null): JsonResponse
    {
        $content = $response->getContent();
        if (!is_string($content) || $content === '') {
            return $response;
        }
        $data = json_decode($content, false);
        if (!is_object($data)) {
            return $response;
        }

        $lang = self::locale($lang);
        $changed = false;
        foreach (['message', 'error'] as $field) {
            if (isset($data->$field) && is_string($data->$field)) {
                $translated = self::translate($data->$field, $lang);
                if ($translated !== $data->$field) {
                    $data->$field = $translated;
                    $changed = true;
                }
            }
        }

        $failed = $response->getStatusCode() >= 400
            || (isset($data->success) && $data->success === false)
            || (isset($data->result) && $data->result === false);

        if ($failed && isset($data->errors)) {
            $errors = self::translateErrorObject($data->errors, $lang);
            if ($errors !== $data->errors) {
                $data->errors = $errors;
                $changed = true;
            }
        }

        if ($changed) {
            $original = $response instanceof \Illuminate\Http\JsonResponse ? $response->original : null;
            $response->setData($data);
            if ($response instanceof \Illuminate\Http\JsonResponse && is_array($original)) {
                foreach (['message', 'error', 'errors'] as $field) {
                    if (array_key_exists($field, $original) && property_exists($data, $field)) {
                        $original[$field] = $field === 'errors'
                            ? json_decode(json_encode($data->$field), true)
                            : $data->$field;
                    }
                }
                $response->original = $original;
            }
        }
        return $response;
    }

    private static function translateErrorObject($errors, string $lang)
    {
        if (is_string($errors)) {
            return self::translate($errors, $lang);
        }
        if (is_array($errors)) {
            foreach ($errors as $k => $v) {
                $errors[$k] = self::translateErrorObject($v, $lang);
            }
        } elseif (is_object($errors)) {
            $copy = clone $errors;
            foreach ($errors as $k => $v) {
                $copy->$k = self::translateErrorObject($v, $lang);
            }
            return $copy;
        }
        return $errors;
    }

    public static function requestLocale(Request $request): string
    {
        $requested = $request->header('X-App-Language')
            ?: $request->header('App-Language')
            ?: $request->query('lang')
            ?: $request->cookie('sg_locale');

        if (!$requested && $request->hasSession()) {
            $requested = $request->session()->get('locale');
        }

        $default = Localization::defaultLanguage();
        $requested = Localization::normalize($requested ?: $default) ?: $default;

        try {
            $languages = Cache::remember('api_v1_active_languages', 600, function () {
                return \App\Models\Language::where('status', 1)->get()->keyBy('code');
            });
            if (!$languages->has($requested)) {
                return $languages->has($default)
                    ? $default
                    : ($languages->has('en') ? 'en' : ($languages->keys()->first() ?: 'en'));
            }
        } catch (\Throwable $e) {
            if (!in_array($requested, Localization::CORE, true)) {
                return 'en';
            }
        }
        return $requested;
    }

    /**
     * Translate stored email templates before inserting user-specific values.
     */
    public static function template($text, ?string $lang = null)
    {
        if (!is_string($text) || $text === '') {
            return $text;
        }
        $lang = self::locale($lang);
        $exact = self::lookup(trim($text), $lang);
        if ($exact === null) {
            $normalized = trim((string) preg_replace('/\s+/u', ' ', $text));
            $exact = self::lookup($normalized, $lang);
        }
        if ($exact !== null) {
            return $exact;
        }
        if (!str_contains($text, '<')) {
            return $text;
        }

        if ($lang === 'bd' || $lang === 'sa') {
            $text = preg_replace_callback(
                '~The(?:\s|&nbsp;)+((?:<[^>]+>\s*)*)\[\[store_name\]\]((?:\s*</?[^>]+>)*)\s+(?:Team|team)(?=\s*<|\s*$)~u',
                function ($m) use ($lang) {
                    return $lang === 'sa'
                        ? 'فريق ' . $m[1] . '[[store_name]]' . $m[2]
                        : $m[1] . '[[store_name]]' . $m[2] . ' টিম';
                },
                $text
            ) ?? $text;
        }

        $parts = preg_split(
            '~(<style\b[^>]*>.*?</style>|<script\b[^>]*>.*?</script>|<!--.*?-->|<[^>]*>)~is',
            $text,
            -1,
            PREG_SPLIT_DELIM_CAPTURE
        );
        if ($parts === false) {
            return $text;
        }

        foreach ($parts as $i => $part) {
            if ($part === '' || $part[0] === '<') {
                continue;
            }
            if (!preg_match('/^(\s*)(.*?)(\s*)$/su', $part, $m) || $m[2] === '') {
                continue;
            }
            $key = trim((string) preg_replace('/\s+/u', ' ', $m[2]));

            // Leave standalone placeholders and non-text segments unchanged.
            $plain = preg_replace('/\[\[[^\]]+\]\]|&[a-zA-Z]+;|&#\d+;/', '', $key);
            if (!preg_match('/[A-Za-z]{2}/', (string) $plain)) {
                continue;
            }

            $translated = self::lookup($key, $lang);
            if ($translated !== null) {
                $parts[$i] = $m[1] . self::escapeHtml($translated) . $m[3];
            }
        }
        return implode('', $parts);
    }

    private static function escapeHtml(string $text): string
    {
        // Preserve existing HTML entities while escaping newly introduced markup.
        $decoded = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        return htmlspecialchars($decoded, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8', false);
    }

    public static function notification($notification, ?string $lang = null): array
    {
        $lang = self::locale($lang);
        $data = $notification->data;
        if (is_string($data)) {
            $data = json_decode($data, true);
        } elseif (is_object($data)) {
            $data = (array) $data;
        }
        $data = is_array($data) ? $data : [];

        $type = null;
        if (!empty($notification->notification_type_id)) {
            $type = NotificationType::with('notificationTypeTranslations')->find($notification->notification_type_id);
        }

        if ($type) {
            $title = $type->getTranslation('name', $lang);
            $text = $type->getTranslation('default_text', $lang);
        } else {
            $title = is_string($data['title'] ?? null) ? $data['title'] : self::translate('Notification', $lang);
            $text = is_string($data['message'] ?? null) ? $data['message'] : (is_string($data['text'] ?? null) ? $data['text'] : '');
        }

        $title = (string) $title;
        $text = (string) $text;

        $values = [];
        foreach ($data as $key => $value) {
            if (is_scalar($value)) {
                $values['[[' . $key . ']]'] = (string) $value;
            }
        }
        $class = class_basename((string) $notification->type);
        if (in_array($class, ['PayoutNotification', 'ShopVerificationNotification'], true)) {
            $values['[[shop_name]]'] = (string) ($data['shop_name'] ?? $data['name'] ?? '');
        }
        if ($class === 'ShopProductNotification') {
            $values['[[product_name]]'] = (string) ($data['product_name'] ?? $data['name'] ?? '');
        }
        if ($class === 'PayoutNotification') {
            $amount = $data['amount'] ?? $data['payment_amount'] ?? '';
            $values['[[amount]]'] = (string) $amount;
        }

        $text = strtr($text, $values);
        if ($type || !isset($data['title'])) {
            $data['title'] = $title;
        }
        $data['notification_text'] = $text;

        return [
            'title' => $title,
            'notification_text' => $text,
            'data' => $data,
        ];
    }
}
