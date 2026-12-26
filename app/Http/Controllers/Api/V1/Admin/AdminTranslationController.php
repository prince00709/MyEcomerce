<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Services\ContentTranslations;
use App\Services\Localization;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use Stichoza\GoogleTranslate\GoogleTranslate;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class AdminTranslationController extends Controller
{
    use ApiResponseTrait;

    private const LANGS = ['en', 'bd', 'sa'];
    private const CORE_NAMES = ['en' => 'English', 'bd' => 'বাংলা', 'sa' => 'العربية'];

    /**
     * Languages shown in the UI translation editor: core languages plus active custom languages.
     */
    private function languages(): array
    {
        $out = [];
        $seen = [];
        $rows = collect();
        try {
            $rows = DB::table('languages')->orderBy('id')->get(['code', 'name', 'rtl', 'status']);
        } catch (Throwable $e) {
            $rows = collect();
        }
        foreach (Localization::CORE as $code) {
            $row = $rows->firstWhere('code', $code);
            $name = self::CORE_NAMES[$code] ?? ($row->name ?? strtoupper($code));
            $out[] = [
                'code' => $code,
                'name' => $name,
                'dir' => $code === 'sa' ? 'rtl' : 'ltr',
                'rtl' => $code === 'sa',
            ];
            $seen[$code] = true;
        }
        foreach ($rows as $row) {
            $code = Localization::normalize((string) $row->code);
            if ($code === '' || isset($seen[$code]) || (int) $row->status !== 1) {
                continue;
            }
            $seen[$code] = true;
            $out[] = [
                'code' => $code,
                'name' => (string) $row->name,
                'dir' => $row->rtl ? 'rtl' : 'ltr',
                'rtl' => (bool) $row->rtl,
            ];
        }
        return $out;
    }

    private function langCodes(): array
    {
        return array_column($this->languages(), 'code');
    }

    private function entries(): array
    {
        $langs = $this->langCodes();
        $catalogs = [];
        $legacy = [];
        foreach (Localization::CORE as $lang) {
            $catalogs[$lang] = Localization::catalog($lang);
            $legacy[$lang] = Localization::legacy($lang);
        }
        $overrides = Localization::overrides();
        $sections = Localization::sections();

        $keys = array_fill_keys(array_map('strval', array_keys($catalogs['en'])), true);
        foreach ($overrides as $key => $_) {
            $keys[(string) $key] = true;
        }

        $knownSlugs = [];
        foreach (array_keys($keys) as $key) {
            $knownSlugs[Localization::slug((string) $key)] = true;
        }
        foreach ($legacy['en'] as $key => $value) {
            $slug = Localization::slug((string) $key);
            if ($slug !== '' && !isset($knownSlugs[$slug]) && is_string($value) && trim($value) !== '') {
                // Expose legacy entries that are not represented in the bundled catalog.
                $keys[(string) $key] = true;
                $knownSlugs[$slug] = true;
            }
        }

        $out = [];
        foreach (array_keys($keys) as $key) {
            $key = (string) $key;
            $override = $overrides[$key] ?? null;
            $row = [
                'key' => $key,
                'section' => $override['section'] ?? ($sections[$key] ?? ($override && $override['is_custom'] ? 'custom' : 'legacy')),
                'is_custom' => (bool) ($override['is_custom'] ?? false),
                'is_overridden' => false,
                'defaults' => [],
            ];
            foreach ($langs as $lang) {
                $default = in_array($lang, Localization::CORE, true) ? ($catalogs[$lang][$key] ?? null) : null;
                if (in_array($lang, Localization::CORE, true) && ($default === null || $default === '')) {
                    $candidate = Localization::legacyValue($key, $lang);
                    $english = $catalogs['en'][$key] ?? ($legacy['en'][$key] ?? $key);
                    $default = Localization::usable($lang, $candidate, (string) $english) ? $candidate : '';
                    if ($lang === 'en' && $default === '' && isset($legacy['en'][$key])) {
                        $default = (string) $legacy['en'][$key];
                    }
                }
                $default = (string) ($default ?? '');
                $row['defaults'][$lang] = $default;
                $custom = $override[$lang] ?? null;
                if ($custom !== null && $custom !== '') {
                    $row[$lang] = (string) $custom;
                    $row['is_overridden'] = true;
                } else {
                    $row[$lang] = $default;
                }
            }
            $out[$key] = $row;
        }
        return $out;
    }

    private function isMissing(array $row, ?string $lang = null): bool
    {
        foreach ($lang ? [$lang] : $this->langCodes() as $l) {
            $value = trim((string) ($row[$l] ?? ''));
            if ($value === '') {
                return true;
            }
        }
        return false;
    }

    public function index(Request $request)
    {
        $languages = $this->languages();
        $langs = array_column($languages, 'code');
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:300'],
            'section' => ['nullable', 'string', 'max:64'],
            'missing' => ['nullable', 'string', 'max:32'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $entries = $this->entries();
        $sections = array_values(array_unique(array_map(fn ($r) => $r['section'], $entries)));
        sort($sections);

        $search = mb_strtolower(trim((string) ($validated['search'] ?? '')));
        $section = $validated['section'] ?? '';
        $missing = $validated['missing'] ?? 'all';
        if (!in_array($missing, array_merge(['all', 'any', 'overridden', 'custom'], $langs), true)) {
            $missing = 'all';
        }

        $filtered = array_values(array_filter($entries, function ($row) use ($search, $section, $missing, $langs) {
            if ($section && $section !== 'all' && $row['section'] !== $section) {
                return false;
            }
            if ($missing === 'any' && !$this->isMissing($row)) {
                return false;
            }
            if (in_array($missing, $langs, true) && !$this->isMissing($row, $missing)) {
                return false;
            }
            if ($missing === 'overridden' && !$row['is_overridden']) {
                return false;
            }
            if ($missing === 'custom' && !$row['is_custom']) {
                return false;
            }
            if ($search !== '') {
                $haystack = mb_strtolower(implode("\n", array_merge([$row['key']], array_map(fn ($c) => (string) ($row[$c] ?? ''), $langs))));
                if (!str_contains($haystack, $search)) {
                    return false;
                }
            }
            return true;
        }));

        $page = (int) ($validated['page'] ?? 1);
        $perPage = (int) ($validated['per_page'] ?? 25);
        $total = count($filtered);

        $counts = [];
        foreach ($langs as $lang) {
            $counts[$lang] = count(array_filter($entries, fn ($r) => $this->isMissing($r, $lang)));
        }

        return $this->successResponse([
            'items' => array_slice($filtered, ($page - 1) * $perPage, $perPage),
            'languages' => $languages,
            'sections' => $sections,
            'total' => $total,
            'page' => $page,
            'per_page' => $perPage,
            'last_page' => max(1, (int) ceil($total / $perPage)),
            'missing_counts' => $counts,
        ]);
    }

    public static function placeholders(string $text): array
    {
        $out = [];
        if (preg_match_all('/\{\{?\s*([A-Za-z0-9_]+)\s*(?:,\s*plural\s*,|\}\}?)/', $text, $m)) {
            foreach ($m[1] as $name) {
                $out[$name] = true;
            }
        }
        $keys = array_map('strval', array_keys($out));
        sort($keys);
        return $keys;
    }

    private function validatePlaceholders(string $key, array $values, ?array $existing = null, ?array $onlyLangs = null): array
    {
        $source = null;
        if (isset(Localization::catalog('en')[$key])) {
            $source = Localization::catalog('en')[$key];
        } elseif (array_key_exists('en', $values) && trim((string) $values['en']) !== '') {
            $source = (string) $values['en'];
        } elseif ($existing) {
            $source = $existing['en'];
        }
        if ($source === null) {
            $source = $key;
        }
        $expected = self::placeholders((string) $source);
        $errors = [];
        foreach ($this->langCodes() as $lang) {
            if ($onlyLangs !== null && !in_array($lang, $onlyLangs, true)) {
                continue;
            }
            $value = $values[$lang] ?? null;
            if ($value === null || trim((string) $value) === '') {
                continue;
            }
            $actual = self::placeholders((string) $value);
            if ($actual !== $expected) {
                $format = fn ($list) => $list ? implode(', ', array_map(fn ($p) => '{' . $p . '}', $list)) : translate('none');
                $errors[$lang] = Localization::translate('Placeholders do not match. Expected: {expected}. Found: {actual}.', null, [
                    'expected' => $format($expected),
                    'actual' => $format($actual),
                ]);
            }
        }

        // Laravel-style placeholders must also remain consistent.
        preg_match_all('/(?<![\w:]):([A-Za-z_][A-Za-z0-9_]*)/', (string) $source, $m);
        if ($m[1]) {
            $expectedColon = array_values(array_unique($m[1]));
            sort($expectedColon);
            foreach ($this->langCodes() as $lang) {
                if ($onlyLangs !== null && !in_array($lang, $onlyLangs, true)) {
                    continue;
                }
                $value = $values[$lang] ?? null;
                if ($value === null || trim((string) $value) === '') {
                    continue;
                }
                preg_match_all('/(?<![\w:]):([A-Za-z_][A-Za-z0-9_]*)/', (string) $value, $found);
                $actual = array_values(array_unique($found[1]));
                sort($actual);
                if ($actual !== $expectedColon) {
                    $errors[$lang] = translate('Placeholders do not match across languages.');
                }
            }
        }
        return $errors;
    }

    private function validatedEntry(Request $request, bool $creating = false): array
    {
        return $request->validate(array_merge([
            'key' => ['required', 'string', 'max:2000'],
            'section' => ['nullable', 'string', 'max:64', 'regex:/^[a-zA-Z0-9_-]+$/'],
        ], array_fill_keys(array_map(fn ($code) => $code, $this->langCodes()), ['nullable', 'string', 'max:10000']), [
            'en' => [$creating ? 'required' : 'nullable', 'string', 'max:10000'],
        ]));
    }

    private function changed(): void
    {
        Localization::clearCache();
    }

    public function store(Request $request)
    {
        $data = $this->validatedEntry($request, true);
        $key = trim($data['key']);
        $entries = $this->entries();
        if ($key === '' || array_key_exists($key, $entries)) {
            throw ValidationException::withMessages(['key' => [translate('This translation key already exists or is empty.')]]);
        }
        $values = [];
        foreach ($this->langCodes() as $lang) {
            $values[$lang] = $data[$lang] ?? '';
        }
        $errors = $this->validatePlaceholders($key, $values);
        if ($errors) {
            throw ValidationException::withMessages(array_map(fn ($e) => [$e], $errors));
        }
        Localization::save($key, $values, $data['section'] ?? 'custom', true);
        $this->changed();
        return $this->successResponse($this->entries()[$key], translate('Translation added successfully.'), 201);
    }

    public function update(Request $request)
    {
        $data = $this->validatedEntry($request);
        $key = $data['key'];
        $entries = $this->entries();
        if (!array_key_exists($key, $entries)) {
            throw ValidationException::withMessages(['key' => [translate('Translation key was not found.')]]);
        }
        $existing = $entries[$key];
        $values = [];
        foreach ($this->langCodes() as $lang) {
            if ($request->exists($lang)) {
                $values[$lang] = (string) ($data[$lang] ?? '');
            }
        }
        $merged = array_merge(array_intersect_key($existing, array_flip(array_merge(Localization::CORE, $this->langCodes()))), $values);
        $errors = $this->validatePlaceholders($key, $merged, $existing);
        if ($errors) {
            throw ValidationException::withMessages(array_map(fn ($e) => [$e], $errors));
        }

        // Store only values that differ from the bundled defaults.
        if (!$existing['is_custom']) {
            foreach ($values as $lang => $value) {
                if ($value !== '' && $value === ($existing['defaults'][$lang] ?? null)) {
                    $values[$lang] = '';
                }
            }
        }
        Localization::save($key, $values, $data['section'] ?? null, $existing['is_custom']);
        $this->changed();
        return $this->successResponse($this->entries()[$key], translate('Translation saved successfully.'));
    }

    public function reset(Request $request)
    {
        $data = $request->validate([
            'key' => ['required', 'string', 'max:2000'],
            'lang' => ['nullable', 'string', 'max:32'],
        ]);
        $key = $data['key'];
        $query = DB::table('translation_overrides')->where('key_hash', hash('sha256', $key));
        $row = $query->first();
        if ($row) {
            $lang = isset($data['lang']) ? Localization::normalize((string) $data['lang']) : '';
            if ($lang !== '') {
                if (in_array($lang, Localization::CORE, true)) {
                    $query->update([$lang => null, 'updated_at' => now()]);
                } else {
                    $decoded = json_decode((string) ($row->translations ?? ''), true);
                    if (is_array($decoded) && array_key_exists($lang, $decoded)) {
                        unset($decoded[$lang]);
                        $query->update([
                            'translations' => $decoded ? json_encode($decoded, JSON_UNESCAPED_UNICODE) : null,
                            'updated_at' => now(),
                        ]);
                    }
                }
            } else {
                $query->update(['en' => null, 'bd' => null, 'sa' => null, 'translations' => null, 'updated_at' => now()]);
            }
            $fresh = DB::table('translation_overrides')->where('id', $row->id)->first();
            $noCustom = $fresh->translations === null || $fresh->translations === '' || $fresh->translations === '[]';
            if (!$fresh->is_custom && $fresh->en === null && $fresh->bd === null && $fresh->sa === null && $noCustom) {
                DB::table('translation_overrides')->where('id', $row->id)->delete();
            }
        }
        $this->changed();
        return $this->successResponse($this->entries()[$key] ?? null, translate('Translation reset to default.'));
    }

    public function destroy(Request $request)
    {
        $data = $request->validate(['key' => ['required', 'string', 'max:2000']]);
        $key = $data['key'];
        $row = DB::table('translation_overrides')->where('key_hash', hash('sha256', $key))->first();
        if (!$row || !$row->is_custom || array_key_exists($key, Localization::catalog('en'))) {
            return $this->errorResponse(translate('Only custom translation keys can be deleted.'), 422);
        }
        DB::table('translation_overrides')->where('id', $row->id)->delete();
        $this->changed();
        return $this->successResponse(null, translate('Translation deleted successfully.'));
    }

    public function export(Request $request): Response
    {
        $data = $request->validate([
            'format' => ['nullable', 'in:json,csv'],
            'section' => ['nullable', 'string', 'max:64'],
        ]);
        $langs = $this->langCodes();
        $rows = array_values(array_filter($this->entries(), fn ($r) => empty($data['section']) || $data['section'] === 'all' || $r['section'] === $data['section']));
        $rows = array_map(function ($r) use ($langs) {
            $out = ['key' => $r['key'], 'section' => $r['section']];
            foreach ($langs as $lang) {
                $out[$lang] = (string) ($r[$lang] ?? '');
            }
            return $out;
        }, $rows);

        if (($data['format'] ?? 'json') === 'csv') {
            $stream = fopen('php://temp', 'r+');
            fwrite($stream, "\xEF\xBB\xBF");
            fputcsv($stream, array_merge(['key', 'section'], $langs), ',', '"', '');
            foreach ($rows as $row) {
                fputcsv($stream, array_values($row), ',', '"', '');
            }
            rewind($stream);
            $content = stream_get_contents($stream);
            fclose($stream);
            $type = 'text/csv; charset=UTF-8';
            $extension = 'csv';
        } else {
            $content = json_encode($rows, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
            $type = 'application/json; charset=UTF-8';
            $extension = 'json';
        }

        return response($content, 200, [
            'Content-Type' => $type,
            'Content-Disposition' => 'attachment; filename="translations.' . $extension . '"',
        ]);
    }

    private function parseImport(string $format, string $content): array
    {
        $content = preg_replace('/^\xEF\xBB\xBF/', '', $content);
        if ($format === 'json') {
            $decoded = json_decode($content, true);
            if (!is_array($decoded) || json_last_error() !== JSON_ERROR_NONE) {
                throw ValidationException::withMessages(['content' => [translate('The import file is not valid JSON.')]]);
            }
            if (isset($decoded['translations']) && is_array($decoded['translations'])) {
                $decoded = $decoded['translations'];
            }
            $rows = [];
            foreach ($decoded as $key => $value) {
                if (is_array($value)) {
                    if (!array_key_exists('key', $value) && is_string($key)) {
                        $value['key'] = $key;
                    }
                    $rows[] = $value;
                } else {
                    $rows[] = ['_invalid' => true];
                }
            }
            return $rows;
        }

        $stream = fopen('php://temp', 'r+');
        fwrite($stream, $content);
        rewind($stream);
        $header = fgetcsv($stream, 0, ',', '"', '');
        if (!$header) {
            fclose($stream);
            throw ValidationException::withMessages(['content' => [translate('The CSV file is empty.')]]);
        }
        $header = array_map(fn ($h) => strtolower(trim((string) $h)), $header);
        $header = array_map(fn ($h) => match ($h) {
            'bn' => 'bd',
            'ar' => 'sa',
            default => $h,
        }, $header);
        if (!in_array('key', $header, true) || !array_intersect(array_merge(Localization::CORE, $this->langCodes()), $header)) {
            fclose($stream);
            throw ValidationException::withMessages(['content' => [translate('The CSV file must contain a key column and at least one language column.')]]);
        }
        $rows = [];
        while (($line = fgetcsv($stream, 0, ',', '"', '')) !== false) {
            if ($line === [null]) {
                continue;
            }
            if (count($line) !== count($header)) {
                $rows[] = ['_invalid' => true];
                continue;
            }
            $rows[] = array_combine($header, $line);
        }
        fclose($stream);
        return $rows;
    }

    public function import(Request $request)
    {
        $data = $request->validate([
            'format' => ['required', 'in:json,csv'],
            'content' => ['required', 'string', 'max:10000000'],
            'apply' => ['sometimes', 'boolean'],
        ]);
        $rows = $this->parseImport($data['format'], $data['content']);
        if (count($rows) > 20000) {
            throw ValidationException::withMessages(['content' => [translate('The import file contains too many rows.')]]);
        }

        $entries = $this->entries();
        $preview = [];
        $seen = [];
        $errorCount = 0;
        $changes = 0;

        foreach ($rows as $index => $row) {
            $errors = [];
            $key = isset($row['key']) && (is_string($row['key']) || is_int($row['key'])) ? trim((string) $row['key']) : '';
            if (!empty($row['_invalid']) || $key === '') {
                $errors[] = translate('Invalid row or missing key.');
            }
            if (mb_strlen($key) > 2000) {
                $errors[] = translate('The translation key is too long.');
            }
            if ($key !== '' && isset($seen[$key])) {
                $errors[] = translate('Duplicate key in the import file.');
            }
            $seen[$key] = true;

            $existing = $entries[$key] ?? null;
            $values = [];
            $importCodes = $this->langCodes();
            $aliasesMap = ['en' => ['en'], 'bd' => ['bd', 'bn'], 'sa' => ['sa', 'ar']];
            foreach ($importCodes as $code) {
                if (!isset($aliasesMap[$code])) {
                    $aliasesMap[$code] = [$code];
                }
            }
            foreach ($aliasesMap as $lang => $aliases) {
                foreach ($aliases as $alias) {
                    if (array_key_exists($alias, $row)) {
                        $value = $row[$alias];
                        if ($value !== null && !is_string($value)) {
                            $errors[] = translate('Translation values must be text.');
                            $value = '';
                        }
                        $value = (string) ($value ?? '');
                        if (mb_strlen($value) > 10000) {
                            $errors[] = translate('The translation is too long.');
                        }
                        // Empty imported cells leave the current value unchanged.
                        if (trim($value) !== '') {
                            $values[$lang] = $value;
                        }
                        break;
                    }
                }
            }

            if (!$existing && empty($values['en'])) {
                $errors[] = translate('New keys require an English translation.');
            }

            // Drop values identical to the current ones so untouched legacy rows never fail validation.
            if ($existing) {
                foreach ($values as $lang => $value) {
                    if ($existing[$lang] === $value) {
                        unset($values[$lang]);
                    }
                }
            }

            $merged = array_merge(
                $existing ? array_intersect_key($existing, array_flip(array_merge(Localization::CORE, $this->langCodes()))) : ['en' => '', 'bd' => '', 'sa' => ''],
                $values
            );
            if ($key !== '' && (!$existing || !empty($values))) {
                foreach ($this->validatePlaceholders($key, $merged, $existing, array_keys($values)) as $lang => $error) {
                    $errors[] = strtoupper($lang) . ': ' . $error;
                }
            }

            $section = $row['section'] ?? null;
            if ($section !== null && (!is_string($section) || ($section !== '' && !preg_match('/^[a-zA-Z0-9_-]{1,64}$/', $section)))) {
                $errors[] = translate('Invalid section.');
                $section = null;
            }
            $action = $errors ? 'error' : (!$existing ? 'create' : ($values ? 'update' : 'unchanged'));
            if ($errors) {
                $errorCount++;
            } elseif ($action !== 'unchanged') {
                $changes++;
            }
            $preview[] = [
                'row' => $index + 1,
                'key' => $key,
                'action' => $action,
                'values' => (object) $values,
                'section' => $section ?: null,
                'errors' => $errors,
            ];
        }

        $apply = $request->boolean('apply');
        if ($apply) {
            if ($errorCount > 0) {
                return $this->errorResponse(translate('The import contains errors. Fix them before applying.'), 422, null, [
                    'rows' => $preview,
                    'error_count' => $errorCount,
                    'change_count' => $changes,
                ]);
            }
            DB::transaction(function () use ($preview, $entries) {
                foreach ($preview as $row) {
                    if (!in_array($row['action'], ['create', 'update'], true)) {
                        continue;
                    }
                    $existing = $entries[$row['key']] ?? null;
                    Localization::save(
                        $row['key'],
                        (array) $row['values'],
                        $row['section'] ?: ($existing['section'] ?? 'custom'),
                        $existing ? $existing['is_custom'] : true
                    );
                }
            });
            $this->changed();
        }

        return $this->successResponse([
            'rows' => $preview,
            'total' => count($preview),
            'error_count' => $errorCount,
            'change_count' => $changes,
            'applied' => $apply,
        ], $apply ? translate('Translations imported successfully.') : translate('Import preview generated.'));
    }

    public function drafts(Request $request)
    {
        $targetLangs = array_values(array_unique(array_merge(['bd', 'sa'], array_diff($this->langCodes(), ['en']))));
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:20'],
            'items.*.key' => ['required', 'string', 'max:2000'],
            'items.*.en' => ['required', 'string', 'max:10000'],
            'items.*.languages' => ['required', 'array', 'min:1', 'max:' . max(1, count($targetLangs))],
            'items.*.languages.*' => ['required', 'in:' . implode(',', $targetLangs)],
        ]);

        $drafts = [];
        $googleAvailable = true;
        try {
            foreach ($data['items'] as $item) {
                $draft = ['key' => $item['key']];
                foreach (array_unique($item['languages']) as $lang) {
                    $tokens = [];
                    $protected = preg_replace_callback('/\{\{?\s*[A-Za-z0-9_]+\s*\}?\}/', function ($m) use (&$tokens) {
                        $tokens[] = $m[0];
                        return 'ZXQ' . (count($tokens) - 1) . 'QXZ';
                    }, $item['en']);

                    $translated = null;
                    $targetCode = $lang === 'bd' ? 'bn' : ($lang === 'sa' ? 'ar' : $lang);
                    if ($googleAvailable) {
                        try {
                            $translator = new GoogleTranslate();
                            $translator->setSource('en')->setTarget($targetCode);
                            $translated = $translator->translate($protected);
                        } catch (Throwable $e) {
                            $googleAvailable = false;
                        }
                    }
                    if (!is_string($translated) || trim($translated) === '') {
                        $response = Http::timeout(15)->asForm()->post(
                            'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=' . $targetCode,
                            ['q' => $protected]
                        );
                        if (!$response->successful()) {
                            throw new \RuntimeException('Translation service unavailable.');
                        }
                        $json = $response->json();
                        $translated = is_array($json) ? ($json[0] ?? null) : null;
                        if (is_array($translated)) {
                            $translated = implode('', $translated);
                        }
                    }
                    if (!is_string($translated) || trim($translated) === '') {
                        throw new \RuntimeException('Translation service returned an empty result.');
                    }
                    foreach ($tokens as $i => $token) {
                        $translated = preg_replace_callback('/ZXQ\s*' . $i . '\s*QXZ/i', fn () => $token, $translated);
                    }
                    if (self::placeholders($translated) !== self::placeholders($item['en'])) {
                        throw new \RuntimeException('Translation service changed the placeholders.');
                    }
                    $draft[$lang] = $translated;
                }
                $drafts[] = $draft;
            }
        } catch (Throwable $e) {
            report($e);
            return $this->errorResponse(translate('Could not generate translation drafts. Please try again later.'), 503);
        }

        return $this->successResponse(['drafts' => $drafts], translate('Translation drafts generated. Review them before saving.'));
    }

    public function content(Request $request)
    {
        $data = $request->validate([
            'section' => ['nullable', 'string', 'max:64'],
            'entity_id' => ['nullable', 'integer', 'min:1'],
            'prefix' => ['nullable', 'string', 'max:100'],
            'search' => ['nullable', 'string', 'max:300'],
            'missing' => ['nullable', 'string', 'in:all,any,en,bd,sa'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $section = $data['section'] ?? 'all';
        $items = ContentTranslations::all($section);
        $search = mb_strtolower(trim((string) ($data['search'] ?? '')));
        $missing = $data['missing'] ?? 'all';

        $items = array_values(array_filter($items, function ($item) use ($data, $search, $missing, $section) {
            if (!empty($data['entity_id'])) {
                $id = (int) $data['entity_id'];
                if (!str_starts_with($item['id'], "$section:$id:") && !($section === 'homepage_sections' && str_starts_with($item['id'], "homepage_config:$id:"))) {
                    return false;
                }
            }
            if (!empty($data['prefix'])) {
                $prefixes = explode(',', $data['prefix']);
                $matched = false;
                foreach ($prefixes as $prefix) {
                    if (str_starts_with($item['id'], $prefix)) {
                        $matched = true;
                        break;
                    }
                }
                if (!$matched) {
                    return false;
                }
            }
            if ($missing === 'any' && !$this->isMissing($item)) {
                return false;
            }
            if (in_array($missing, self::LANGS, true) && !$this->isMissing($item, $missing)) {
                return false;
            }
            if ($search !== '') {
                $haystack = mb_strtolower(implode("\n", [$item['label'], $item['field'], $item['en'], $item['bd'], $item['sa']]));
                return str_contains($haystack, $search);
            }
            return true;
        }));

        $page = (int) ($data['page'] ?? 1);
        $perPage = (int) ($data['per_page'] ?? 20);
        $total = count($items);
        return $this->successResponse([
            'items' => array_slice($items, ($page - 1) * $perPage, $perPage),
            'sections' => ['products', 'categories', 'pages', 'top_banners', 'homepage_sections', 'testimonials', 'flash_deals', 'settings'],
            'total' => $total,
            'page' => $page,
            'per_page' => $perPage,
            'last_page' => max(1, (int) ceil($total / $perPage)),
        ]);
    }

    public function saveContent(Request $request)
    {
        $data = $request->validate([
            'id' => ['required', 'string', 'max:2000'],
            'en' => ['sometimes', 'nullable', 'string', 'max:100000'],
            'bd' => ['sometimes', 'nullable', 'string', 'max:100000'],
            'sa' => ['sometimes', 'nullable', 'string', 'max:100000'],
        ]);
        $values = array_intersect_key($data, array_flip(self::LANGS));
        if (array_key_exists('en', $values) && trim((string) $values['en']) === '') {
            throw ValidationException::withMessages(['en' => [translate('The English content is required.')]]);
        }
        try {
            ContentTranslations::save($data['id'], $values);
        } catch (InvalidArgumentException $e) {
            return $this->errorResponse(translate($e->getMessage()), 404);
        }
        return $this->successResponse(null, translate('Content translation saved successfully.'));
    }
}
