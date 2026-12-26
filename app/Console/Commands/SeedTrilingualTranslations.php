<?php

namespace App\Console\Commands;

use App\Services\ContentTranslations;
use App\Services\Localization;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class SeedTrilingualTranslations extends Command
{
    protected $signature = 'languages:seed-trilingual {--skip-content : Seed only interface translations}';

    protected $description = 'Seed English, Bangla, and Arabic translations while preserving existing edited translations';

    public function handle(): int
    {
        DB::transaction(function () {
            $languages = [
                'en' => ['English', 'en', 0],
                'bd' => ['Bangla', 'bn', 0],
                'sa' => ['العربية', 'ar', 1],
            ];
            foreach ($languages as $code => [$name, $appCode, $rtl]) {
                if (!DB::table('languages')->where('code', $code)->exists()) {
                    DB::table('languages')->insert([
                        'name' => $name,
                        'code' => $code,
                        'app_lang_code' => $appCode,
                        'rtl' => $rtl,
                        'status' => 1,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                } else {
                    DB::table('languages')->where('code', $code)->update(['status' => 1, 'rtl' => $rtl]);
                }
            }

            $english = Localization::catalog('en');
            foreach (Localization::CORE as $lang) {
                $catalog = Localization::catalog($lang);
                $existing = [];
                foreach (DB::table('translations')->where('lang', $lang)->get() as $row) {
                    $existing[(string) $row->lang_key][] = $row;
                }
                $inserted = 0;
                $replaced = 0;
                $batch = [];
                $handled = [];

                foreach ($english as $key => $source) {
                    $key = (string) $key;
                    $value = (string) ($catalog[$key] ?? '');
                    if ($value === '') {
                        continue;
                    }
                    $legacyKey = Localization::legacySlug($key);
                    if ($legacyKey === '' || isset($handled[$legacyKey])) {
                        continue;
                    }
                    $handled[$legacyKey] = true;

                    if (isset($existing[$legacyKey])) {
                        foreach ($existing[$legacyKey] as $row) {
                            $current = trim((string) $row->lang_value);
                            $legacyUntranslated = $lang === 'bd'
                                && ($current === '' || strcasecmp($current, trim((string) $source)) === 0)
                                && $value !== $current;
                            if ($current === '' || $legacyUntranslated) {
                                DB::table('translations')->where('id', $row->id)->update([
                                    'lang_value' => $value,
                                    'updated_at' => now(),
                                ]);
                                $replaced++;
                            }
                        }
                        continue;
                    }

                    // Bundled catalogs serve as defaults; seed the legacy table only for existing keys
                    // and for languages that need a stored copy.
                    $batch[] = [
                        'lang' => $lang,
                        'lang_key' => $legacyKey,
                        'lang_value' => $value,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ];
                    $inserted++;
                    if (count($batch) >= 500) {
                        DB::table('translations')->insert($batch);
                        $batch = [];
                    }
                }
                if ($batch) {
                    DB::table('translations')->insert($batch);
                }
                $this->info("$lang: inserted $inserted, replaced $replaced.");
            }
        });

        if (!$this->option('skip-content')) {
            $result = ContentTranslations::seed();
            $this->info('Content fields translated: ' . $result['updated']);
            if ($result['missing']) {
                $this->warn('Content fields without bundled translations: ' . count($result['missing']));
                foreach (array_slice($result['missing'], 0, 20) as $missing) {
                    $this->line(' - ' . mb_substr($missing, 0, 120));
                }
            }
        }

        ContentTranslations::clearCache();
        return self::SUCCESS;
    }
}
