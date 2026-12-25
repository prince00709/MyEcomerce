<?php

namespace App\Console\Commands;

use App\Models\Brand;
use App\Models\BrandTranslation;
use App\Models\Category;
use App\Models\CategoryTranslation;
use App\Models\Language;
use App\Models\Page;
use App\Models\PageTranslation;
use App\Models\Product;
use App\Models\ProductTranslation;
use App\Models\Translation;
use Cache;
use Illuminate\Console\Command;
use Stichoza\GoogleTranslate\GoogleTranslate;

class SetupArabicLanguage extends Command
{
    protected $signature = 'languages:setup-arabic
                            {--google : Also auto-translate remaining English UI keys via Google Translate}
                            {--limit=400 : Max Google Translate items per run}
                            {--skip-db : Skip seeding product/category/page Arabic rows}';

    protected $description = 'Activate Arabic (RTL), seed curated UI translations, and optionally translate remaining keys';

    public function handle()
    {
        $this->info('Configuring English + Arabic multilingual support...');

        // Keep only EN + AR active for the Saudi storefront
        Language::where('code', 'bd')->update(['status' => 0]);

        $arabic = Language::where('code', 'sa')->first();
        if (!$arabic) {
            $arabic = Language::create([
                'name' => 'Arabic',
                'code' => 'sa',
                'app_lang_code' => 'ar',
                'rtl' => 1,
                'status' => 1,
            ]);
            $this->info('Created Arabic language (sa).');
        } else {
            $arabic->name = 'Arabic';
            $arabic->app_lang_code = 'ar';
            $arabic->rtl = 1;
            $arabic->status = 1;
            $arabic->save();
            $this->info('Activated Arabic with RTL.');
        }

        Language::where('code', 'en')->update(['status' => 1, 'rtl' => 0]);

        $seeded = $this->seedCuratedUiTranslations('sa');
        $this->info("Seeded/updated curated UI translations: {$seeded}");

        if (!$this->option('skip-db')) {
            $this->seedDatabaseContent('sa');
        }

        if ($this->option('google')) {
            $this->googleTranslateMissing('sa', (int) $this->option('limit'));
        }

        Cache::forget('translations-sa');
        Cache::forget('translations-en');
        Cache::forget('app.languages');

        $this->info('Done. English (LTR) + Arabic (RTL) are ready.');
        $this->line('Tip: re-run with --google --limit=500 to fill more UI strings over time.');

        return Command::SUCCESS;
    }

    protected function seedCuratedUiTranslations(string $langCode): int
    {
        $map = require resource_path('lang/ar_ui_seed.php');
        $count = 0;

        foreach ($map as $english => $arabic) {
            $langKey = preg_replace('/[^A-Za-z0-9\_]/', '', str_replace(' ', '_', strtolower($english)));
            if ($langKey === '') {
                continue;
            }

            // Ensure English key exists
            Translation::updateOrCreate(
                ['lang' => 'en', 'lang_key' => $langKey],
                ['lang_value' => $english]
            );

            Translation::updateOrCreate(
                ['lang' => $langCode, 'lang_key' => $langKey],
                ['lang_value' => $arabic]
            );
            $count++;
        }

        return $count;
    }

    protected function seedDatabaseContent(string $langCode): void
    {
        $tr = null;
        try {
            $tr = new GoogleTranslate();
            $tr->setSource('en')->setTarget('ar');
        } catch (\Throwable $e) {
            $this->warn('Google Translate unavailable for DB content: ' . $e->getMessage());
        }

        $manualCategories = [
            'Engine & Engine Parts' => 'المحرك وقطع المحرك',
            'Brake System' => 'نظام الفرامل',
            'Electrical & Electronics' => 'الكهرباء والإلكترونيات',
            'Suspension & Steering' => 'التعليق والتوجيه',
            'Transmission & Drivetrain' => 'ناقل الحركة ونظام الدفع',
            'Cooling System' => 'نظام التبريد',
            'Body & Exterior Parts' => 'الهيكل والقطع الخارجية',
            'Interior Accessories' => 'إكسسوارات الداخلية',
            'Oil Filter' => 'فلتر الزيت',
            'Air Filter' => 'فلتر الهواء',
            'Fuel Filter' => 'فلتر الوقود',
            'Brake Pads' => 'تيل الفرامل',
            'Brake Discs' => 'أقراص الفرامل',
        ];

        $catCount = 0;
        foreach (Category::with('category_translations')->get() as $category) {
            $enName = $category->getTranslation('name', 'en') ?: $category->name;
            $arName = $manualCategories[$enName] ?? null;
            if (!$arName && $tr && $enName) {
                try {
                    $arName = $tr->translate($enName);
                    usleep(120000);
                } catch (\Throwable $e) {
                    $arName = $enName;
                }
            }
            if (!$arName) {
                $arName = $enName;
            }

            CategoryTranslation::updateOrCreate(
                ['category_id' => $category->id, 'lang' => $langCode],
                ['name' => $arName]
            );
            $catCount++;
        }
        $this->info("Category Arabic rows: {$catCount}");

        $brandCount = 0;
        foreach (Brand::all() as $brand) {
            $enName = $brand->getTranslation('name', 'en') ?: $brand->name;
            BrandTranslation::updateOrCreate(
                ['brand_id' => $brand->id, 'lang' => $langCode],
                ['name' => $enName] // keep brand identifiers as-is
            );
            $brandCount++;
        }
        $this->info("Brand Arabic rows (identifiers preserved): {$brandCount}");

        $productCount = 0;
        foreach (Product::all() as $product) {
            $enName = $product->getTranslation('name', 'en') ?: $product->name;
            $enDesc = $product->getTranslation('description', 'en') ?: ($product->description ?? '');
            $arName = $enName;
            $arDesc = $enDesc;

            if ($tr && $enName) {
                try {
                    $arName = $tr->translate($enName);
                    usleep(120000);
                    if (is_string($enDesc) && trim(strip_tags($enDesc)) !== '') {
                        $plain = trim(strip_tags($enDesc));
                        if (mb_strlen($plain) < 800) {
                            $arDesc = $tr->translate($plain);
                            usleep(120000);
                        }
                    }
                } catch (\Throwable $e) {
                    // keep English fallback
                }
            }

            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => $langCode],
                [
                    'name' => $arName,
                    'unit' => $product->getTranslation('unit', 'en') ?: ($product->unit ?? null),
                    'description' => $arDesc,
                ]
            );
            $productCount++;
        }
        $this->info("Product Arabic rows: {$productCount}");

        $pageCount = 0;
        foreach (Page::all() as $page) {
            $enTitle = $page->getTranslation('title', 'en') ?: ($page->title ?? '');
            $enContent = $page->getTranslation('content', 'en') ?: ($page->content ?? '');
            $arTitle = $enTitle;
            $arContent = $enContent;

            if ($tr && $enTitle) {
                try {
                    $arTitle = $tr->translate($enTitle);
                    usleep(120000);
                } catch (\Throwable $e) {
                }
            }

            PageTranslation::updateOrCreate(
                ['page_id' => $page->id, 'lang' => $langCode],
                [
                    'title' => $arTitle,
                    'content' => $arContent,
                ]
            );
            $pageCount++;
        }
        $this->info("Page Arabic rows: {$pageCount}");
    }

    protected function googleTranslateMissing(string $langCode, int $limit): void
    {
        $this->info("Google-translating up to {$limit} missing UI keys...");
        $english = Translation::where('lang', 'en')->orderBy('id')->get();
        $existing = Translation::where('lang', $langCode)->pluck('lang_key')->flip();

        try {
            $tr = new GoogleTranslate();
            $tr->setSource('en')->setTarget('ar');
        } catch (\Throwable $e) {
            $this->error('Google Translate init failed: ' . $e->getMessage());
            return;
        }

        $done = 0;
        $bar = $this->output->createProgressBar(min($limit, max(1, $english->count() - $existing->count())));
        $bar->start();

        foreach ($english as $row) {
            if ($done >= $limit) {
                break;
            }
            if (isset($existing[$row->lang_key])) {
                continue;
            }
            $source = trim((string) $row->lang_value);
            if ($source === '') {
                continue;
            }

            try {
                $translated = $tr->translate($source);
                Translation::updateOrCreate(
                    ['lang' => $langCode, 'lang_key' => $row->lang_key],
                    ['lang_value' => $translated]
                );
                $done++;
                $bar->advance();
                usleep(80000);
            } catch (\Throwable $e) {
                $this->newLine();
                $this->warn('Stopped early: ' . $e->getMessage());
                break;
            }
        }

        $bar->finish();
        $this->newLine();
        $this->info("Google translated {$done} keys.");
    }
}
