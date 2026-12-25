<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CategoryTranslation;
use App\Models\HeaderMenuItem;
use App\Models\HomepageSection;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductStock;
use App\Models\ProductTax;
use App\Models\ProductTranslation;
use App\Models\Tax;
use App\Models\TopBanner;
use App\Models\Upload;
use App\Models\User;
use App\Services\HomepageService;

class AutomotiveCatalogExpansionSeeder extends Seeder
{
    private int $adminUserId = 1;
    private int $sellerUserId = 1;
    private array $photoIds = [];

    public function run(): void
    {
        $admin = User::where('user_type', 'admin')->first();
        $this->adminUserId = $admin ? (int) $admin->id : 1;

        $seller = User::where('user_type', 'seller')->first();
        $this->sellerUserId = $seller ? (int) $seller->id : $this->adminUserId;

        // 1. Ensure all local ecomerceNext automotive images are registered in uploads
        foreach (glob(public_path('uploads/all/ecomercenext/*.jpg')) ?: [] as $file) {
            $name = basename($file);
            $key = pathinfo($name, PATHINFO_FILENAME);
            $this->photoIds[$key] = $this->registerUpload('uploads/all/ecomercenext/' . $name, $name, 'jpg');
        }

        $fallbackImg = $this->photoIds['cat-engine'] ?? (int) (Upload::first()?->id ?? 1);

        // 2. Define complete 3-level Automotive Category Tree (Level 0 -> Level 1 -> Level 2)
        $tree = $this->categoryTreeDefinition();

        // Demote old non-tree root categories from featured so the mega menu & homepage stay clean
        $newRootSlugs = array_column($tree, 'slug');
        Category::where('level', 0)
            ->whereNotIn('slug', $newRootSlugs)
            ->update(['featured' => 0, 'top' => 0, 'order_level' => 1]);

        $categoryMap = [];
        $rootOrder = 100;

        foreach ($tree as $rootDef) {
            $rootImg = $this->photoIds[$rootDef['img']] ?? $fallbackImg;

            $rootCat = Category::updateOrCreate(
                ['slug' => $rootDef['slug']],
                [
                    'parent_id' => 0,
                    'level' => 0,
                    'name' => $rootDef['en'],
                    'order_level' => $rootOrder--,
                    'banner' => $rootImg,
                    'icon' => $rootImg,
                    'cover_image' => $rootImg,
                    'featured' => 1,
                    'top' => 1,
                    'digital' => 0,
                    'meta_title' => $rootDef['en'] . ' | ecomerceNext',
                    'meta_description' => 'Shop genuine ' . $rootDef['en'] . ' with fast delivery across Saudi Arabia.',
                ]
            );
            $this->saveCategoryTranslations($rootCat->id, $rootDef['en'], $rootDef['ar']);
            $categoryMap[$rootDef['slug']] = $rootCat;

            $subOrder = 50;
            foreach ($rootDef['subs'] as $subDef) {
                $subImg = $this->photoIds[$subDef['img'] ?? $rootDef['img']] ?? $rootImg;
                $subCat = Category::updateOrCreate(
                    ['slug' => $subDef['slug']],
                    [
                        'parent_id' => $rootCat->id,
                        'level' => 1,
                        'name' => $subDef['en'],
                        'order_level' => $subOrder--,
                        'banner' => $subImg,
                        'icon' => $subImg,
                        'cover_image' => $subImg,
                        'featured' => 0,
                        'top' => 0,
                        'digital' => 0,
                        'meta_title' => $subDef['en'] . ' | ' . $rootDef['en'] . ' | ecomerceNext',
                        'meta_description' => 'Explore ' . $subDef['en'] . ' in ' . $rootDef['en'] . ' at ecomerceNext.',
                    ]
                );
                $this->saveCategoryTranslations($subCat->id, $subDef['en'], $subDef['ar']);
                $categoryMap[$subDef['slug']] = $subCat;

                $childOrder = 30;
                foreach ($subDef['children'] as $childDef) {
                    $childImg = $this->photoIds[$childDef['img'] ?? ($subDef['img'] ?? $rootDef['img'])] ?? $subImg;
                    $childCat = Category::updateOrCreate(
                        ['slug' => $childDef['slug']],
                        [
                            'parent_id' => $subCat->id,
                            'level' => 2,
                            'name' => $childDef['en'],
                            'order_level' => $childOrder--,
                            'banner' => $childImg,
                            'icon' => $childImg,
                            'cover_image' => $childImg,
                            'featured' => 0,
                            'top' => 0,
                            'digital' => 0,
                            'meta_title' => $childDef['en'] . ' | ' . $subDef['en'] . ' | ecomerceNext',
                            'meta_description' => 'Buy genuine ' . $childDef['en'] . ' online in Saudi Arabia.',
                        ]
                    );
                    $this->saveCategoryTranslations($childCat->id, $childDef['en'], $childDef['ar']);
                    $categoryMap[$childDef['slug']] = $childCat;
                }
            }
        }

        // 3. Seed Category-Wise Automotive Products (attached to child, subcategory & root category)
        $brands = Brand::all()->keyBy(fn($b) => strtolower($b->slug ?: $b->name));
        $defaultBrand = Brand::first();
        $vatTax = Tax::where('name', 'like', '%VAT%')->first() ?: Tax::first();

        $productsDef = $this->productsDefinition();

        foreach ($productsDef as $idx => $p) {
            $childCat = $categoryMap[$p['child_cat']] ?? null;
            $subCat = $categoryMap[$p['sub_cat']] ?? ($childCat?->parentCategory);
            $rootCat = $categoryMap[$p['root_cat']] ?? ($subCat?->parentCategory);
            $primaryCat = $childCat ?: ($subCat ?: ($rootCat ?: Category::first()));

            $brand = $brands[strtolower($p['brand'])] ?? $defaultBrand;
            $imgId = $this->photoIds[$p['img']] ?? $fallbackImg;
            $img2Id = $this->photoIds[$p['img2'] ?? $p['img']] ?? $imgId;
            $gallery = implode(',', array_unique([$imgId, $img2Id]));

            $stockQty = 35 + (($idx * 11) % 120);

            $product = Product::updateOrCreate(
                ['slug' => $p['slug']],
                [
                    'name' => $p['en'],
                    'added_by' => 'admin',
                    'user_id' => $this->adminUserId,
                    'category_id' => $primaryCat->id,
                    'brand_id' => $brand?->id,
                    'photos' => $gallery,
                    'thumbnail_img' => $imgId,
                    'tags' => implode(',', array_filter([
                        $p['oem'],
                        $p['sku'],
                        $brand?->name,
                        $primaryCat->name,
                        $subCat?->name,
                        $rootCat?->name,
                    ])),
                    'description' => '<p>Genuine ' . ($brand?->name ?? 'OEM') . ' ' . $p['en'] . ' (OEM: ' . $p['oem'] . ', SKU: ' . $p['sku'] . '). Precision-engineered for Gulf road conditions, direct-fit installation, backed by 12-month warranty and fast delivery across Saudi Arabia.</p>',
                    'unit_price' => $p['price'],
                    'purchase_price' => round($p['price'] * 0.72, 2),
                    'variant_product' => 0,
                    'attributes' => '[]',
                    'choice_options' => '[]',
                    'colors' => '[]',
                    'todays_deal' => $p['deal'] ?? 0,
                    'published' => 1,
                    'approved' => 1,
                    'stock_visibility_state' => 'quantity',
                    'cash_on_delivery' => 1,
                    'featured' => $p['featured'] ?? 1,
                    'wholesale_product' => 0,
                    'current_stock' => $stockQty,
                    'unit' => 'pc',
                    'min_qty' => 1,
                    'low_stock_quantity' => 8,
                    'discount' => $p['discount'] ?? 0,
                    'discount_type' => 'percent',
                    'shipping_type' => 'flat_rate',
                    'shipping_cost' => 25,
                    'est_shipping_days' => 2,
                    'num_of_sale' => 12 + (($idx * 7) % 85),
                    'rating' => round(4.4 + (($idx % 6) * 0.1), 1),
                    'meta_title' => $p['en'] . ' (' . $p['oem'] . ') | ecomerceNext',
                    'meta_description' => 'Order ' . $p['en'] . ' OEM ' . $p['oem'] . ' online in Saudi Arabia with fast delivery.',
                ]
            );

            // Set extra ecomerceNext OEM metadata columns if present on products table
            $extraCols = [];
            if (DB::getSchemaBuilder()->hasColumn('products', 'oem_number')) {
                $extraCols['oem_number'] = $p['oem'];
            }
            if (DB::getSchemaBuilder()->hasColumn('products', 'part_number')) {
                $extraCols['part_number'] = $p['sku'];
            }
            if (DB::getSchemaBuilder()->hasColumn('products', 'part_type')) {
                $extraCols['part_type'] = $p['part_type'] ?? 'OEM';
            }
            if (!empty($extraCols)) {
                DB::table('products')->where('id', $product->id)->update($extraCols);
            }

            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => 'en'],
                ['name' => $p['en'], 'unit' => 'pc', 'description' => $product->description]
            );
            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => 'sa'],
                [
                    'name' => $p['ar'],
                    'unit' => 'قطعة',
                    'description' => '<p>' . $p['ar'] . ' أصلي من ' . ($brand?->name ?? 'OEM') . ' (رقم OEM: ' . $p['oem'] . '). مصمم لتحمل أجواء الخليج مع ضمان ١٢ شهراً وشحن سريع لجميع مناطق المملكة.</p>',
                ]
            );

            ProductStock::updateOrCreate(
                ['product_id' => $product->id, 'variant' => ''],
                [
                    'sku' => $p['sku'],
                    'price' => $p['price'],
                    'qty' => $stockQty,
                ]
            );

            if ($vatTax) {
                ProductTax::updateOrCreate(
                    ['product_id' => $product->id, 'tax_id' => $vatTax->id],
                    ['tax' => 15, 'tax_type' => 'percent']
                );
            }

            // Link product to all 3 category levels so browsing Level 0, Level 1, or Level 2 shows it
            $catIds = array_unique(array_filter([
                $rootCat?->id,
                $subCat?->id,
                $childCat?->id,
                $primaryCat->id,
            ]));
            foreach ($catIds as $cid) {
                DB::table('product_categories')->updateOrInsert([
                    'product_id' => $product->id,
                    'category_id' => $cid,
                ], [
                    'product_id' => $product->id,
                    'category_id' => $cid,
                ]);
            }
        }

        // 4. Remove Wholesaler / B2B blocks from Homepage, Topbar, and Navigation
        $this->disableWholesalerOnHomepage();

        // 5. Clear caches
        HomepageService::clearCache();
        Cache::forget('sg_megamenu_categories_v2');
        Cache::forget('featured_categories');
        Cache::forget('categories');
    }

    private function disableWholesalerOnHomepage(): void
    {
        // Disable wholesale_deals and b2b_cta sections on homepage (reversible in Admin Homepage Builder)
        HomepageSection::whereIn('key', ['wholesale_deals', 'b2b_cta'])->update(['is_enabled' => false]);

        // Update testimonials & why_ecomercenext headings to retail-friendly copy
        HomepageSection::where('key', 'testimonials')->update([
            'title_en' => 'Trusted by Drivers & Auto Specialists Across Saudi Arabia',
            'title_ar' => 'موثوق من السائقين ومراكز الصيانة في جميع أنحاء المملكة',
        ]);
        $whySection = HomepageSection::where('key', 'why_ecomercenext')->first();
        if ($whySection && is_array($whySection->config)) {
            $cfg = $whySection->config;
            if (!empty($cfg['pillars']) && is_array($cfg['pillars'])) {
                foreach ($cfg['pillars'] as &$pillar) {
                    if (isset($pillar['title_en']) && stripos($pillar['title_en'], 'wholesale') !== false) {
                        $pillar['title_en'] = 'Competitive SAR Pricing';
                        $pillar['title_ar'] = 'أسعار تنافسية بالريال السعودي';
                        $pillar['desc_en'] = 'Transparent VAT-inclusive pricing on every genuine OEM and aftermarket spare part.';
                        $pillar['desc_ar'] = 'أسعار شفافة شاملة الضريبة على جميع قطع الغيار الأصلية والمعتمدة.';
                    }
                }
                unset($pillar);
                $whySection->config = $cfg;
                $whySection->save();
            }
        }

        // Ensure categories homepage section displays up to 10 main categories
        $catSection = HomepageSection::where('key', 'categories')->first();
        if ($catSection) {
            $cfg = $catSection->config ?? [];
            $cfg['limit'] = 10;
            $cfg['selected_ids'] = [];
            $catSection->config = $cfg;
            $catSection->save();
        }

        // Update hero slides if they mention wholesale / B2B
        $heroSection = HomepageSection::where('key', 'hero')->first();
        if ($heroSection) {
            $cfg = $heroSection->config ?? [];
            $cfg['slides'] = [
                [
                    'badge_en' => 'GENUINE OEM & AFTERMARKET AUTO PARTS',
                    'badge_ar' => 'قطع غيار سيارات أصلية ومعتمدة في السعودية',
                    'title_en' => 'Genuine Auto Parts Delivered Fast Across Saudi Arabia',
                    'title_ar' => 'قطع غيار سيارات أصلية بتوصيل سريع لجميع مناطق المملكة',
                    'desc_en' => 'Find verified spare parts by part name, OEM number, SKU, or vehicle fitment with instant Kingdom-wide express dispatch.',
                    'desc_ar' => 'ابحث عن قطع الغيار المعتمدة باسم القطعة أو رقم OEM أو نوع المركبة مع شحن سريع لجميع مدن المملكة.',
                    'cta1_label_en' => 'Shop Car Parts',
                    'cta1_label_ar' => 'تصفح قطع الغيار',
                    'cta1_url' => '/search',
                    'cta2_label_en' => 'Browse Categories',
                    'cta2_label_ar' => 'تصفح الأقسام',
                    'cta2_url' => '/categories',
                    'image' => $this->photoIds['hero-1'] ?? null,
                ],
                [
                    'badge_en' => 'TOP GLOBAL AUTOMOTIVE BRANDS',
                    'badge_ar' => 'أفضل العلامات التجارية العالمية للسيارات',
                    'title_en' => 'Service Kits, Brakes, Filters & Engine Parts In Stock',
                    'title_ar' => 'فلاتر وفرامل وبطاريات وقطع محرك متوفرة للشحن الفوري',
                    'desc_en' => 'Shop Bosch, Denso, Brembo, NGK, ACDelco, Mobil 1 and more with guaranteed fitment and 12-month warranty.',
                    'desc_ar' => 'تسوق من بوش ودينسو وبريمبو وNGK وإيه سي ديلكو وموبيل ١ مع ضمان التوافق وجودة أصلية.',
                    'cta1_label_en' => 'Explore Brands',
                    'cta1_label_ar' => 'تصفح العلامات التجارية',
                    'cta1_url' => '/brands',
                    'cta2_label_en' => 'Service Parts',
                    'cta2_label_ar' => 'قطع الصيانة الدورية',
                    'cta2_url' => '/category/service',
                    'image' => $this->photoIds['hero-2'] ?? null,
                ],
            ];
            $heroSection->config = $cfg;
            $heroSection->save();
        }

        // Replace wholesale topbar announcements with retail-friendly KSA shipping banners
        TopBanner::query()->delete();
        TopBanner::create([
            'badge_en' => 'EXPRESS KSA',
            'badge_ar' => 'شحن سريع',
            'content' => 'Same-day dispatch from Riyadh, Jeddah & Dammam warehouses — Fast delivery across Saudi Arabia.',
            'content_ar' => 'شحن في نفس اليوم من مستودعات الرياض وجدة والدمام — توصيل سريع لجميع مناطق المملكة.',
            'link' => '/search',
            'sort_order' => 1,
            'is_active' => true,
        ]);
        TopBanner::create([
            'badge_en' => '100% GENUINE',
            'badge_ar' => 'أصلي ١٠٠٪',
            'content' => 'Verified OEM & aftermarket auto parts with ZATCA VAT e-invoices and 12-month warranty.',
            'content_ar' => 'قطع غيار أصلية ومعتمدة ١٠٠٪ مع فواتير ضريبية إلكترونية وضمان لمدة ١٢ شهراً.',
            'link' => '/categories',
            'sort_order' => 2,
            'is_active' => true,
        ]);

        // Update HeaderMenuItem to clean automotive category/retail links (no Wholesale Deals / RFQ)
        if (DB::getSchemaBuilder()->hasTable('header_menu_items')) {
            HeaderMenuItem::where(function ($q) {
                $q->where('label', 'like', '%Wholesale%')
                    ->orWhere('label', 'like', '%RFQ%')
                    ->orWhere('label', 'like', '%Quote%')
                    ->orWhere('label', 'like', '%B2B%')
                    ->orWhere('link', 'like', '%wholesale%')
                    ->orWhere('link', 'like', '%rfq%')
                    ->orWhere('link', 'like', '%business/register%');
            })->update(['is_active' => false]);
        }
    }

    private function saveCategoryTranslations(int $categoryId, string $en, string $ar): void
    {
        CategoryTranslation::updateOrCreate(['category_id' => $categoryId, 'lang' => 'en'], ['name' => $en]);
        CategoryTranslation::updateOrCreate(['category_id' => $categoryId, 'lang' => 'sa'], ['name' => $ar]);
    }

    private function registerUpload(string $relativePath, string $originalName, string $ext): int
    {
        $existing = Upload::where('file_name', $relativePath)->first();
        if ($existing) {
            return (int) $existing->id;
        }
        $fullPath = public_path($relativePath);
        $size = file_exists($fullPath) ? (int) filesize($fullPath) : 0;
        $upload = Upload::create([
            'file_original_name' => pathinfo($originalName, PATHINFO_FILENAME),
            'file_name' => $relativePath,
            'user_id' => $this->adminUserId,
            'file_size' => $size,
            'extension' => $ext,
            'type' => 'image',
        ]);
        return (int) $upload->id;
    }

    private function categoryTreeDefinition(): array
    {
        return [
            [
                'slug' => 'service',
                'en' => 'Service',
                'ar' => 'الصيانة الدورية',
                'img' => 'cat-filters',
                'subs' => [
                    [
                        'slug' => 'filters',
                        'en' => 'Filters',
                        'ar' => 'الفلاتر',
                        'img' => 'cat-filters',
                        'children' => [
                            ['slug' => 'oil-filter', 'en' => 'Oil Filter', 'ar' => 'فلتر الزيت', 'img' => 'cat-filters'],
                            ['slug' => 'air-filter', 'en' => 'Air Filter', 'ar' => 'فلتر الهواء', 'img' => 'cat-filters'],
                            ['slug' => 'fuel-filter', 'en' => 'Fuel Filter', 'ar' => 'فلتر الوقود', 'img' => 'cat-filters'],
                            ['slug' => 'cabin-filter', 'en' => 'Cabin Filter', 'ar' => 'فلتر المكيف', 'img' => 'cat-filters'],
                            ['slug' => 'performance-air-filter', 'en' => 'Performance Air Filter', 'ar' => 'فلتر هواء رياضي', 'img' => 'cat-filters'],
                        ],
                    ],
                    [
                        'slug' => 'brake-pads-discs',
                        'en' => 'Brake Pads & Discs',
                        'ar' => 'أقمشة وهوبات الفرامل',
                        'img' => 'cat-brakes',
                        'children' => [
                            ['slug' => 'brake-discs', 'en' => 'Brake Discs', 'ar' => 'هوبات الفرامل', 'img' => 'part-brake2'],
                            ['slug' => 'brake-pads', 'en' => 'Brake Pads', 'ar' => 'أقمشة الفرامل', 'img' => 'part-brake1'],
                            ['slug' => 'brake-pad-disc-kit', 'en' => 'Brake Pad & Disc Kit', 'ar' => 'طقم أقمشة وهوبات', 'img' => 'cat-brakes'],
                            ['slug' => 'brake-pad-wear-sensor', 'en' => 'Brake Pad Wear Sensor', 'ar' => 'حساس تآكل الفرامل', 'img' => 'part-brake1'],
                            ['slug' => 'performance-brake-discs', 'en' => 'Performance Brake Discs', 'ar' => 'هوبات رياضية', 'img' => 'part-brake2'],
                        ],
                    ],
                    [
                        'slug' => 'lubricants-fluids',
                        'en' => 'Lubricants & Fluids',
                        'ar' => 'الزيوت والسوائل',
                        'img' => 'part-oil1',
                        'children' => [
                            ['slug' => 'engine-oil', 'en' => 'Engine Oil', 'ar' => 'زيت المحرك', 'img' => 'part-oil1'],
                            ['slug' => 'brake-fluid', 'en' => 'Brake Fluid', 'ar' => 'زيت الفرامل', 'img' => 'part-oil1'],
                            ['slug' => 'antifreeze-coolant', 'en' => 'Antifreeze & Coolant', 'ar' => 'سائل التبريد', 'img' => 'cat-cooling'],
                            ['slug' => 'transmission-fluid', 'en' => 'Transmission Fluid', 'ar' => 'زيت القير', 'img' => 'cat-trans'],
                        ],
                    ],
                    [
                        'slug' => 'plugs',
                        'en' => 'Plugs',
                        'ar' => 'البواجي وشمعات الإشعال',
                        'img' => 'part-engine1',
                        'children' => [
                            ['slug' => 'spark-plug', 'en' => 'Spark Plug', 'ar' => 'بواجي إشعال', 'img' => 'part-engine1'],
                            ['slug' => 'glow-plug', 'en' => 'Glow Plug', 'ar' => 'شمعات تسخين ديزل', 'img' => 'part-engine1'],
                            ['slug' => 'iridium-spark-plug', 'en' => 'Iridium Spark Plug', 'ar' => 'بواجي إيريديوم', 'img' => 'part-engine1'],
                        ],
                    ],
                    [
                        'slug' => 'timing-belts-chains',
                        'en' => 'Timing Belts & Chains',
                        'ar' => 'سيور وجنازير التايمنج',
                        'img' => 'part-engine2',
                        'children' => [
                            ['slug' => 'timing-belt-kit', 'en' => 'Timing Belt Kit', 'ar' => 'طقم سير التايمنج', 'img' => 'part-engine2'],
                            ['slug' => 'timing-belt-water-pump', 'en' => 'Timing Belt & Water Pump', 'ar' => 'سير تايمنج مع طرمبة ماء', 'img' => 'part-engine2'],
                            ['slug' => 'timing-belt', 'en' => 'Timing Belt', 'ar' => 'سير التايمنج', 'img' => 'part-engine2'],
                            ['slug' => 'timing-belt-tensioner', 'en' => 'Timing Belt Tensioner / Pulley', 'ar' => 'شداد وبكرة سير التايمنج', 'img' => 'part-engine2'],
                            ['slug' => 'timing-belt-idler', 'en' => 'Timing Belt Idler / Guide Pulley', 'ar' => 'بكرة توجيه سير التايمنج', 'img' => 'part-engine2'],
                        ],
                    ],
                    [
                        'slug' => 'wiper-blades',
                        'en' => 'Wiper Blades',
                        'ar' => 'مساحات الزجاج',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'wiper-blade', 'en' => 'Wiper Blade', 'ar' => 'ريش مساحات', 'img' => 'part-shop1'],
                            ['slug' => 'washer-pump', 'en' => 'Washer Pump', 'ar' => 'مضخة ماء المساحات', 'img' => 'part-shop1'],
                            ['slug' => 'wiper-motor', 'en' => 'Wiper Motor', 'ar' => 'دينمو المساحات', 'img' => 'part-shop1'],
                            ['slug' => 'washer-jet', 'en' => 'Washer Jet', 'ar' => 'بخاخ ماء المساحات', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'bulbs',
                        'en' => 'Bulbs',
                        'ar' => 'اللمبات والمصابيح',
                        'img' => 'cat-lighting',
                        'children' => [
                            ['slug' => 'headlight-bulbs', 'en' => 'Headlight Bulbs', 'ar' => 'لمبات أمامية', 'img' => 'part-light1'],
                            ['slug' => 'led-conversion-bulbs', 'en' => 'LED Conversion Bulbs', 'ar' => 'لمبات LED', 'img' => 'part-light1'],
                            ['slug' => 'tail-brake-bulbs', 'en' => 'Tail & Brake Bulbs', 'ar' => 'لمبات خلفية وفرامل', 'img' => 'cat-lighting'],
                        ],
                    ],
                    [
                        'slug' => 'ignition',
                        'en' => 'Ignition',
                        'ar' => 'نظام الإشعال',
                        'img' => 'cat-elec',
                        'children' => [
                            ['slug' => 'ignition-coil', 'en' => 'Ignition Coil', 'ar' => 'كويل الإشعال', 'img' => 'cat-elec'],
                            ['slug' => 'ignition-lead-set', 'en' => 'Ignition Lead Set', 'ar' => 'طقم أسلاك البواجي', 'img' => 'cat-elec'],
                            ['slug' => 'distributor-cap', 'en' => 'Distributor Cap', 'ar' => 'غطاء الديلكو', 'img' => 'cat-elec'],
                            ['slug' => 'ignition-module', 'en' => 'Ignition Module', 'ar' => 'وحدة الإشعال', 'img' => 'cat-elec'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'braking',
                'en' => 'Braking',
                'ar' => 'نظام الفرامل',
                'img' => 'cat-brakes',
                'subs' => [
                    [
                        'slug' => 'brake-friction',
                        'en' => 'Brake Friction',
                        'ar' => 'احتكاك الفرامل',
                        'img' => 'part-brake1',
                        'children' => [
                            ['slug' => 'front-brake-pads', 'en' => 'Front Brake Pads', 'ar' => 'أقمشة فرامل أمامية', 'img' => 'part-brake1'],
                            ['slug' => 'rear-brake-pads', 'en' => 'Rear Brake Pads', 'ar' => 'أقمشة فرامل خلفية', 'img' => 'part-brake1'],
                            ['slug' => 'ventilated-brake-discs', 'en' => 'Ventilated Brake Discs', 'ar' => 'هوبات مهوّاة', 'img' => 'part-brake2'],
                            ['slug' => 'brake-shoes', 'en' => 'Brake Shoes', 'ar' => 'فحمات فرامل خلفية', 'img' => 'cat-brakes'],
                        ],
                    ],
                    [
                        'slug' => 'brake-hydraulics',
                        'en' => 'Brake Hydraulics',
                        'ar' => 'هيدروليك الفرامل',
                        'img' => 'cat-brakes',
                        'children' => [
                            ['slug' => 'brake-calipers', 'en' => 'Brake Calipers', 'ar' => 'كليبر الفرامل', 'img' => 'cat-brakes'],
                            ['slug' => 'brake-master-cylinder', 'en' => 'Brake Master Cylinder', 'ar' => 'علبة الفرامل الرئيسية', 'img' => 'cat-brakes'],
                            ['slug' => 'brake-hoses', 'en' => 'Brake Hoses', 'ar' => 'ليات الفرامل', 'img' => 'cat-brakes'],
                            ['slug' => 'wheel-cylinders', 'en' => 'Wheel Cylinders', 'ar' => 'سلندر العجلة', 'img' => 'cat-brakes'],
                        ],
                    ],
                    [
                        'slug' => 'abs-sensors',
                        'en' => 'ABS & Sensors',
                        'ar' => 'نظام ABS والحساسات',
                        'img' => 'cat-elec',
                        'children' => [
                            ['slug' => 'abs-wheel-speed-sensor', 'en' => 'ABS Wheel Speed Sensor', 'ar' => 'حساس سرعة العجلة ABS', 'img' => 'cat-elec'],
                            ['slug' => 'brake-light-switch', 'en' => 'Brake Light Switch', 'ar' => 'حساس لمبة الفرامل', 'img' => 'cat-elec'],
                            ['slug' => 'handbrake-cables', 'en' => 'Handbrake Cables', 'ar' => 'سلك الجلنط', 'img' => 'cat-brakes'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'steering-suspension',
                'en' => 'Steering & Suspension',
                'ar' => 'التوجيه والتعليق',
                'img' => 'cat-susp',
                'subs' => [
                    [
                        'slug' => 'shocks-struts',
                        'en' => 'Shocks & Struts',
                        'ar' => 'المساعدات واليايات',
                        'img' => 'cat-susp',
                        'children' => [
                            ['slug' => 'front-shock-absorbers', 'en' => 'Front Shock Absorbers', 'ar' => 'مساعدات أمامية', 'img' => 'cat-susp'],
                            ['slug' => 'rear-shock-absorbers', 'en' => 'Rear Shock Absorbers', 'ar' => 'مساعدات خلفية', 'img' => 'cat-susp'],
                            ['slug' => 'coil-springs', 'en' => 'Coil Springs', 'ar' => 'يايات التعليق', 'img' => 'cat-susp'],
                            ['slug' => 'strut-top-mounts', 'en' => 'Strut Top Mounts', 'ar' => 'كراسي المساعدات', 'img' => 'cat-susp'],
                        ],
                    ],
                    [
                        'slug' => 'control-arms-joints',
                        'en' => 'Control Arms & Ball Joints',
                        'ar' => 'المقصات والجوزات',
                        'img' => 'cat-susp',
                        'children' => [
                            ['slug' => 'lower-control-arms', 'en' => 'Lower Control Arms', 'ar' => 'مقصات سفلية', 'img' => 'cat-susp'],
                            ['slug' => 'ball-joints', 'en' => 'Ball Joints', 'ar' => 'جوزات المقص', 'img' => 'cat-susp'],
                            ['slug' => 'stabilizer-links', 'en' => 'Stabilizer Links', 'ar' => 'مسمار التوازن', 'img' => 'cat-susp'],
                            ['slug' => 'control-arm-bushings', 'en' => 'Control Arm Bushings', 'ar' => 'جلد المقصات', 'img' => 'cat-susp'],
                        ],
                    ],
                    [
                        'slug' => 'steering-components',
                        'en' => 'Steering Components',
                        'ar' => 'أجزاء الدركسون والتوجيه',
                        'img' => 'cat-susp',
                        'children' => [
                            ['slug' => 'tie-rod-ends', 'en' => 'Tie Rod Ends', 'ar' => 'أذرعة الدركسون الخارجية', 'img' => 'cat-susp'],
                            ['slug' => 'steering-rack', 'en' => 'Steering Rack & Pinion', 'ar' => 'دودة الدركسون', 'img' => 'cat-susp'],
                            ['slug' => 'power-steering-pump', 'en' => 'Power Steering Pump', 'ar' => 'طرمبة الدركسون', 'img' => 'cat-susp'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'engine-parts',
                'en' => 'Engine Parts',
                'ar' => 'قطع المحرك',
                'img' => 'cat-engine',
                'subs' => [
                    [
                        'slug' => 'belts-pulleys',
                        'en' => 'Belts & Pulleys',
                        'ar' => 'السيور والبكرات',
                        'img' => 'part-engine2',
                        'children' => [
                            ['slug' => 'serpentine-drive-belt', 'en' => 'Serpentine Drive Belt', 'ar' => 'سير الماكينة', 'img' => 'part-engine2'],
                            ['slug' => 'belt-tensioner-assembly', 'en' => 'Belt Tensioner Assembly', 'ar' => 'شداد السير', 'img' => 'part-engine2'],
                            ['slug' => 'crankshaft-pulley', 'en' => 'Crankshaft Pulley', 'ar' => 'بكرة الكرنك', 'img' => 'part-engine2'],
                        ],
                    ],
                    [
                        'slug' => 'gaskets-seals',
                        'en' => 'Gaskets & Seals',
                        'ar' => 'الوجيه والصوف',
                        'img' => 'cat-engine',
                        'children' => [
                            ['slug' => 'cylinder-head-gasket', 'en' => 'Cylinder Head Gasket', 'ar' => 'وجه رأس المكينة', 'img' => 'cat-engine'],
                            ['slug' => 'valve-cover-gasket', 'en' => 'Valve Cover Gasket', 'ar' => 'وجه غطاء البلوف', 'img' => 'cat-engine'],
                            ['slug' => 'oil-pan-gasket', 'en' => 'Oil Pan Gasket', 'ar' => 'وجه كرتير الزيت', 'img' => 'cat-engine'],
                        ],
                    ],
                    [
                        'slug' => 'fuel-air-delivery',
                        'en' => 'Fuel & Air Delivery',
                        'ar' => 'نظام الوقود والهواء',
                        'img' => 'part-engine1',
                        'children' => [
                            ['slug' => 'fuel-pump-module', 'en' => 'Fuel Pump Module', 'ar' => 'طرمبة البنزين', 'img' => 'part-engine1'],
                            ['slug' => 'fuel-injectors', 'en' => 'Fuel Injectors', 'ar' => 'بخاخات الوقود', 'img' => 'part-engine1'],
                            ['slug' => 'throttle-body', 'en' => 'Throttle Body', 'ar' => 'بوابة الهواء (ثروتل)', 'img' => 'part-engine1'],
                            ['slug' => 'mass-air-flow-sensor', 'en' => 'Mass Air Flow Sensor', 'ar' => 'حساس الهواء MAF', 'img' => 'part-engine1'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'transmission',
                'en' => 'Transmission',
                'ar' => 'ناقل الحركة',
                'img' => 'cat-trans',
                'subs' => [
                    [
                        'slug' => 'clutch-kits',
                        'en' => 'Clutch Kits & Flywheels',
                        'ar' => 'أطقم الكلتش والحدافة',
                        'img' => 'cat-trans',
                        'children' => [
                            ['slug' => 'clutch-kit-3pc', 'en' => '3-Piece Clutch Kit', 'ar' => 'طقم كلتش كامل', 'img' => 'cat-trans'],
                            ['slug' => 'dual-mass-flywheel', 'en' => 'Dual Mass Flywheel', 'ar' => 'حدافة القير', 'img' => 'cat-trans'],
                            ['slug' => 'clutch-slave-cylinder', 'en' => 'Clutch Slave Cylinder', 'ar' => 'سلندر الكلتش السفلي', 'img' => 'cat-trans'],
                        ],
                    ],
                    [
                        'slug' => 'drivetrain-axles',
                        'en' => 'Drivetrain & Axles',
                        'ar' => 'العكوس والدفرنس',
                        'img' => 'cat-trans',
                        'children' => [
                            ['slug' => 'cv-axle-shaft', 'en' => 'CV Axle Shaft', 'ar' => 'عكس كامل', 'img' => 'cat-trans'],
                            ['slug' => 'cv-joint-kit', 'en' => 'CV Joint Kit', 'ar' => 'رأس عكس خارجي', 'img' => 'cat-trans'],
                            ['slug' => 'wheel-bearing-hub', 'en' => 'Wheel Bearing & Hub', 'ar' => 'رمان بلي وهوب عجلة', 'img' => 'cat-wheels'],
                        ],
                    ],
                    [
                        'slug' => 'automatic-transmission',
                        'en' => 'Automatic Transmission',
                        'ar' => 'قطع القير الأوتوماتيك',
                        'img' => 'cat-trans',
                        'children' => [
                            ['slug' => 'transmission-filter-kit', 'en' => 'Transmission Filter Kit', 'ar' => 'فلتر ووجه كرتير القير', 'img' => 'cat-trans'],
                            ['slug' => 'transmission-mount', 'en' => 'Transmission Mount', 'ar' => 'كرسي القير', 'img' => 'cat-trans'],
                            ['slug' => 'shift-solenoid', 'en' => 'Shift Solenoid', 'ar' => 'حساس تبديل القير', 'img' => 'cat-trans'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'electrical',
                'en' => 'Electrical',
                'ar' => 'الكهرباء والبطاريات',
                'img' => 'cat-battery',
                'subs' => [
                    [
                        'slug' => 'batteries',
                        'en' => 'Batteries',
                        'ar' => 'بطاريات السيارات',
                        'img' => 'cat-battery',
                        'children' => [
                            ['slug' => 'agm-car-batteries', 'en' => 'AGM Car Batteries', 'ar' => 'بطاريات AGM', 'img' => 'cat-battery'],
                            ['slug' => 'efb-start-stop-batteries', 'en' => 'EFB Start-Stop Batteries', 'ar' => 'بطاريات ستارت-ستوب', 'img' => 'cat-battery'],
                            ['slug' => 'heavy-duty-batteries', 'en' => 'Heavy Duty 12V Batteries', 'ar' => 'بطاريات ١٢ فولت ثقيلة', 'img' => 'cat-battery'],
                        ],
                    ],
                    [
                        'slug' => 'alternators-starters',
                        'en' => 'Alternators & Starters',
                        'ar' => 'الدينمو والسلف',
                        'img' => 'cat-elec',
                        'children' => [
                            ['slug' => 'alternator', 'en' => 'Alternator', 'ar' => 'دينمو الشحن', 'img' => 'cat-elec'],
                            ['slug' => 'starter-motor', 'en' => 'Starter Motor', 'ar' => 'سلف التشغيل', 'img' => 'cat-elec'],
                            ['slug' => 'voltage-regulator', 'en' => 'Voltage Regulator', 'ar' => 'كتاوت ومنظم الجهد', 'img' => 'cat-elec'],
                        ],
                    ],
                    [
                        'slug' => 'engine-sensors',
                        'en' => 'Sensors & Switches',
                        'ar' => 'الحساسات والمفاتيح',
                        'img' => 'cat-elec',
                        'children' => [
                            ['slug' => 'oxygen-o2-sensor', 'en' => 'Oxygen (O2) Sensor', 'ar' => 'حساس الشكمان O2', 'img' => 'cat-elec'],
                            ['slug' => 'crankshaft-sensor', 'en' => 'Crankshaft Position Sensor', 'ar' => 'حساس الكرنك', 'img' => 'cat-elec'],
                            ['slug' => 'camshaft-sensor', 'en' => 'Camshaft Position Sensor', 'ar' => 'حساس التيمن', 'img' => 'cat-elec'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'lighting',
                'en' => 'Lighting',
                'ar' => 'الإضاءة والمصابيح',
                'img' => 'cat-lighting',
                'subs' => [
                    [
                        'slug' => 'headlights-lamps',
                        'en' => 'Headlights & Fog Lamps',
                        'ar' => 'الأنوار الأمامية والكشافات',
                        'img' => 'part-light1',
                        'children' => [
                            ['slug' => 'headlight-assembly', 'en' => 'Headlight Assembly', 'ar' => 'شمعة نور أمامي', 'img' => 'part-light1'],
                            ['slug' => 'fog-light-assembly', 'en' => 'Fog Light Assembly', 'ar' => 'كشاف ضباب', 'img' => 'cat-lighting'],
                            ['slug' => 'daytime-running-lights', 'en' => 'Daytime Running Lights', 'ar' => 'أنوار نهارية DRL', 'img' => 'part-light1'],
                        ],
                    ],
                    [
                        'slug' => 'rear-signal-lighting',
                        'en' => 'Tail & Signal Lights',
                        'ar' => 'الإسطبات والإشارات',
                        'img' => 'cat-lighting',
                        'children' => [
                            ['slug' => 'tail-light-assembly', 'en' => 'Tail Light Assembly', 'ar' => 'إسطب خلفي', 'img' => 'cat-lighting'],
                            ['slug' => 'mirror-turn-signal', 'en' => 'Mirror Turn Signal', 'ar' => 'إشارة المرايا الجانبية', 'img' => 'cat-lighting'],
                            ['slug' => 'license-plate-lights', 'en' => 'License Plate Lights', 'ar' => 'إضاءة اللوحة', 'img' => 'cat-lighting'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'body-exhaust',
                'en' => 'Body & Exhaust',
                'ar' => 'الهيكل والعادم',
                'img' => 'cat-wheels',
                'subs' => [
                    [
                        'slug' => 'body-mirrors',
                        'en' => 'Mirrors & Exterior',
                        'ar' => 'المرايا والأجزاء الخارجية',
                        'img' => 'cat-wheels',
                        'children' => [
                            ['slug' => 'wing-mirrors', 'en' => 'Wing Mirrors', 'ar' => 'مرايا جانبية', 'img' => 'cat-wheels'],
                            ['slug' => 'front-bumper-grilles', 'en' => 'Bumpers & Grilles', 'ar' => 'صدامات وشبك أمامي', 'img' => 'cat-wheels'],
                            ['slug' => 'hood-tailgate-struts', 'en' => 'Hood & Tailgate Struts', 'ar' => 'مساعدات الكبوت والشنطة', 'img' => 'cat-wheels'],
                        ],
                    ],
                    [
                        'slug' => 'exhaust-emissions',
                        'en' => 'Exhaust & Emissions',
                        'ar' => 'نظام العادم والشكمان',
                        'img' => 'cat-engine',
                        'children' => [
                            ['slug' => 'catalytic-converter', 'en' => 'Catalytic Converter', 'ar' => 'دبة البيئة', 'img' => 'cat-engine'],
                            ['slug' => 'exhaust-muffler', 'en' => 'Exhaust Muffler', 'ar' => 'دبة الشكمان', 'img' => 'cat-engine'],
                            ['slug' => 'egr-valve', 'en' => 'EGR Valve', 'ar' => 'بلف EGR', 'img' => 'cat-engine'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'cooling-heating',
                'en' => 'Cooling & Heating',
                'ar' => 'التبريد والتكييف',
                'img' => 'cat-cooling',
                'subs' => [
                    [
                        'slug' => 'engine-cooling',
                        'en' => 'Engine Cooling',
                        'ar' => 'تبريد المحرك',
                        'img' => 'cat-cooling',
                        'children' => [
                            ['slug' => 'radiator', 'en' => 'Radiator', 'ar' => 'رديتر الماء', 'img' => 'cat-cooling'],
                            ['slug' => 'water-pump', 'en' => 'Water Pump', 'ar' => 'طرمبة الماء', 'img' => 'cat-cooling'],
                            ['slug' => 'thermostat-housing', 'en' => 'Thermostat & Housing', 'ar' => 'بلف الحرارة والكوع', 'img' => 'cat-cooling'],
                            ['slug' => 'cooling-fan-assembly', 'en' => 'Cooling Fan Assembly', 'ar' => 'مروحة الرديتر', 'img' => 'cat-cooling'],
                        ],
                    ],
                    [
                        'slug' => 'air-conditioning',
                        'en' => 'Air Conditioning (A/C)',
                        'ar' => 'تكييف السيارة',
                        'img' => 'cat-cooling',
                        'children' => [
                            ['slug' => 'ac-compressor', 'en' => 'A/C Compressor', 'ar' => 'كمبروسر المكيف', 'img' => 'cat-cooling'],
                            ['slug' => 'ac-condenser', 'en' => 'A/C Condenser', 'ar' => 'رديتر المكيف', 'img' => 'cat-cooling'],
                            ['slug' => 'ac-blower-motor', 'en' => 'A/C Blower Motor', 'ar' => 'مروحة المكيف الداخلية', 'img' => 'cat-cooling'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'tools-accessories',
                'en' => 'Tools & Workshop',
                'ar' => 'الأدوات ومعدات الورش',
                'img' => 'part-shop1',
                'subs' => [
                    [
                        'slug' => 'workshop-tools',
                        'en' => 'Hand Tools',
                        'ar' => 'الأدوات اليدوية',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'bits-bit-sets', 'en' => 'Bits & Bit Sets', 'ar' => 'لقم ومفكات', 'img' => 'part-shop1'],
                            ['slug' => 'breaker-bars', 'en' => 'Breaker Bars', 'ar' => 'ذراع فك العزم', 'img' => 'part-shop1'],
                            ['slug' => 'torque-wrenches', 'en' => 'Torque Wrenches & Sockets', 'ar' => 'مفاتيح العزم والعدد', 'img' => 'part-shop1'],
                            ['slug' => 'chisels-cutting-tools', 'en' => 'Chisels & Cutting Tools', 'ar' => 'أزاميل وأدوات القطع', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'power-tools',
                        'en' => 'Power Tools',
                        'ar' => 'العدد الكهربائية',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'impact-wrenches', 'en' => 'Impact Wrenches', 'ar' => 'دريل فك الكفرات', 'img' => 'part-shop1'],
                            ['slug' => 'drills-impact-drivers', 'en' => 'Drills & Impact Drivers', 'ar' => 'مثاقب كهربائية', 'img' => 'part-shop1'],
                            ['slug' => 'grinders', 'en' => 'Grinders', 'ar' => 'صاروخ جليخ', 'img' => 'part-shop1'],
                            ['slug' => 'obd2-scanners', 'en' => 'OBD2 Diagnostic Scanners', 'ar' => 'أجهزة فحص الأعطال OBD2', 'img' => 'cat-elec'],
                        ],
                    ],
                    [
                        'slug' => 'power-tool-accessories',
                        'en' => 'Power Tool Accessories',
                        'ar' => 'ملحقات العدد الكهربائية',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'drill-bits-sets', 'en' => 'Drill Bits & Sets', 'ar' => 'ريش حفر وأطقم', 'img' => 'part-shop1'],
                            ['slug' => 'cutting-grinding-accessories', 'en' => 'Cutting & Grinding Discs', 'ar' => 'أقراص قطع وجليخ', 'img' => 'part-brake2'],
                            ['slug' => 'sanding-polishing-accessories', 'en' => 'Sanding & Polishing Pads', 'ar' => 'إسفنجات تلميع وصنفرة', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'workshop-lighting',
                        'en' => 'Workshop Lighting',
                        'ar' => 'إضاءة الورش',
                        'img' => 'part-light1',
                        'children' => [
                            ['slug' => 'area-lights', 'en' => 'Area Work Lights', 'ar' => 'كشافات عمل للورش', 'img' => 'part-light1'],
                            ['slug' => 'handheld-inspection-lights', 'en' => 'Handheld Inspection Lights', 'ar' => 'كشافات فحص يدوية', 'img' => 'cat-lighting'],
                            ['slug' => 'head-neck-lights', 'en' => 'Head & Neck Lights', 'ar' => 'كشافات رأس LED', 'img' => 'cat-lighting'],
                        ],
                    ],
                    [
                        'slug' => 'safety-workwear',
                        'en' => 'Safety & Workwear',
                        'ar' => 'السلامة وملابس العمل',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'mechanic-gloves', 'en' => 'Mechanic Gloves', 'ar' => 'قفازات صيانة', 'img' => 'part-shop1'],
                            ['slug' => 'eye-protection', 'en' => 'Eye Protection', 'ar' => 'نظارات حماية', 'img' => 'part-shop1'],
                            ['slug' => 'first-aid-kits', 'en' => 'First Aid Kits', 'ar' => 'حقائب إسعافات أولية', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'storage-equipment',
                        'en' => 'Storage & Lifting',
                        'ar' => 'التخزين والرفع',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'storage-boxes', 'en' => 'Tool Storage Boxes', 'ar' => 'صناديق عدد وتخزين', 'img' => 'part-shop1'],
                            ['slug' => 'hydraulic-floor-jacks', 'en' => 'Hydraulic Floor Jacks', 'ar' => 'عفاريت هيدروليك', 'img' => 'part-shop1'],
                            ['slug' => 'marking-measuring-tools', 'en' => 'Measuring & Marking Tools', 'ar' => 'أدوات القياس', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'electrical-battery-equipment',
                        'en' => 'Electrical & Battery Equipment',
                        'ar' => 'معدات الكهرباء والبطاريات',
                        'img' => 'cat-battery',
                        'children' => [
                            ['slug' => 'battery-jump-starters', 'en' => 'Jump Starters & Chargers', 'ar' => 'أجهزة اشتراك وشواحن بطارية', 'img' => 'cat-battery'],
                            ['slug' => 'circuit-testers', 'en' => 'Circuit Testers & Multimeters', 'ar' => 'أجهزة فحص الدوائر الكهربائية', 'img' => 'cat-elec'],
                        ],
                    ],
                    [
                        'slug' => 'car-care-accessories',
                        'en' => 'Tyre & Wheel Equipment',
                        'ar' => 'معدات الإطارات والجنوط',
                        'img' => 'part-tire1',
                        'children' => [
                            ['slug' => 'tire-inflators', 'en' => 'Tyre Inflators & Gauges', 'ar' => 'منفاخ هواء الإطارات', 'img' => 'part-tire1'],
                            ['slug' => 'wheel-nut-wrenches', 'en' => 'Wheel Nut Wrenches', 'ar' => 'مفاتيح صواميل الكفرات', 'img' => 'cat-wheels'],
                        ],
                    ],
                ],
            ],
            [
                'slug' => 'maintenance-accessories',
                'en' => 'Maintenance & Accessories',
                'ar' => 'العناية والإكسسوارات',
                'img' => 'part-oil1',
                'subs' => [
                    [
                        'slug' => 'adhesives-sealants-tapes',
                        'en' => 'Adhesives, Sealants & Tapes',
                        'ar' => 'المواد اللاصقة والسيليكون',
                        'img' => 'part-oil1',
                        'children' => [
                            ['slug' => 'rtv-gasket-sealants', 'en' => 'RTV Gasket Sealants', 'ar' => 'سيليكون وجيه حراري', 'img' => 'part-oil1'],
                            ['slug' => 'threadlockers', 'en' => 'Threadlockers & Epoxies', 'ar' => 'مثبت مسامير وإيبوكسي', 'img' => 'part-shop1'],
                            ['slug' => 'automotive-tapes', 'en' => 'Automotive Tapes', 'ar' => 'أشرطة لاصقة للسيارات', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'care-maintenance',
                        'en' => 'Care & Maintenance',
                        'ar' => 'العناية والتلميع',
                        'img' => 'part-oil1',
                        'children' => [
                            ['slug' => 'cleaning-additives', 'en' => 'Fuel & Engine Additives', 'ar' => 'إضافات الوقود والمنظفات', 'img' => 'part-oil1'],
                            ['slug' => 'car-wash-wax', 'en' => 'Car Wash & Ceramic Wax', 'ar' => 'شامبو وتلميع سيراميك', 'img' => 'cat-wheels'],
                            ['slug' => 'brake-parts-cleaners', 'en' => 'Brake & Parts Cleaners', 'ar' => 'منظف فرامل وقطع', 'img' => 'cat-brakes'],
                        ],
                    ],
                    [
                        'slug' => 'body-repair',
                        'en' => 'Body Repair',
                        'ar' => 'إصلاح الهيكل والدهان',
                        'img' => 'cat-wheels',
                        'children' => [
                            ['slug' => 'body-fillers-putty', 'en' => 'Body Fillers & Putty', 'ar' => 'معجون إصلاح البودي', 'img' => 'cat-wheels'],
                            ['slug' => 'touch-up-paints', 'en' => 'Touch-Up Paints & Primers', 'ar' => 'بخاخات دهان وأساس', 'img' => 'cat-wheels'],
                            ['slug' => 'abrasives-sandpaper', 'en' => 'Abrasives & Sandpaper', 'ar' => 'ورق صنفرة', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'exterior-accessories',
                        'en' => 'Exterior Accessories',
                        'ar' => 'إكسسوارات خارجية',
                        'img' => 'cat-wheels',
                        'children' => [
                            ['slug' => 'car-covers-sunshades', 'en' => 'Car Covers & Sunshades', 'ar' => 'أغطية ومظلات شمسية', 'img' => 'cat-wheels'],
                            ['slug' => 'roof-racks-towing', 'en' => 'Roof Racks & Towing', 'ar' => 'حوامل سقف وسحب', 'img' => 'cat-wheels'],
                            ['slug' => 'mud-flaps-guards', 'en' => 'Mud Flaps & Door Guards', 'ar' => 'نسافات وحماية الأبواب', 'img' => 'cat-wheels'],
                        ],
                    ],
                    [
                        'slug' => 'interior-accessories',
                        'en' => 'Interior Accessories',
                        'ar' => 'إكسسوارات داخلية',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'floor-mats-liners', 'en' => 'All-Weather Floor Mats', 'ar' => 'دواسات أرضية مقاومة', 'img' => 'part-shop1'],
                            ['slug' => 'phone-mounts-chargers', 'en' => 'Phone Mounts & USB Chargers', 'ar' => 'حوامل جوال وشواحن', 'img' => 'cat-elec'],
                            ['slug' => 'seat-covers-organizers', 'en' => 'Seat Covers & Organizers', 'ar' => 'أغطية مقاعد ومنظمات', 'img' => 'part-shop1'],
                        ],
                    ],
                    [
                        'slug' => 'fixings-fasteners',
                        'en' => 'Fixings & Fasteners',
                        'ar' => 'البراغي والمثبتات',
                        'img' => 'part-shop1',
                        'children' => [
                            ['slug' => 'trim-clips-retainers', 'en' => 'Trim Clips & Retainers', 'ar' => 'كلبسات ديكور وبودي', 'img' => 'part-shop1'],
                            ['slug' => 'hose-clamps-bolts', 'en' => 'Hose Clamps & Bolts', 'ar' => 'أقفال ليات ومسامير', 'img' => 'part-shop1'],
                            ['slug' => 'fuse-assortment-kits', 'en' => 'Automotive Fuse Kits', 'ar' => 'طقم فيوزات سيارات', 'img' => 'cat-elec'],
                        ],
                    ],
                ],
            ],
        ];
    }

    private function productsDefinition(): array
    {
        return [
            // SERVICE -> Filters
            ['slug' => 'mann-spin-on-oil-filter-w610', 'en' => 'MANN-FILTER Spin-On Engine Oil Filter W610/3', 'ar' => 'فلتر زيت محرك مان فلتر W610/3', 'root_cat' => 'service', 'sub_cat' => 'filters', 'child_cat' => 'oil-filter', 'brand' => 'mann-filter', 'oem' => '90915-YZZD4', 'sku' => 'SG-FLT-101', 'price' => 42, 'discount' => 10, 'img' => 'cat-filters', 'img2' => 'part-oil1', 'featured' => 1, 'deal' => 1],
            ['slug' => 'denso-engine-air-filter-toyota-camry', 'en' => 'Denso High-Flow Engine Air Filter (Camry / RAV4)', 'ar' => 'فلتر هواء محرك دينسو عالي التدفق', 'root_cat' => 'service', 'sub_cat' => 'filters', 'child_cat' => 'air-filter', 'brand' => 'denso', 'oem' => '17801-25020', 'sku' => 'SG-FLT-102', 'price' => 78, 'discount' => 5, 'img' => 'cat-filters', 'img2' => 'cat-engine', 'featured' => 1],
            ['slug' => 'bosch-inline-fuel-filter-f026', 'en' => 'Bosch Precision Inline Fuel Filter Element', 'ar' => 'فلتر وقود بوش عالي الدقة', 'root_cat' => 'service', 'sub_cat' => 'filters', 'child_cat' => 'fuel-filter', 'brand' => 'bosch', 'oem' => '23300-21010', 'sku' => 'SG-FLT-103', 'price' => 95, 'discount' => 0, 'img' => 'cat-filters', 'img2' => 'part-engine1'],
            ['slug' => 'mann-activated-carbon-cabin-filter', 'en' => 'MANN-FILTER Activated Carbon Cabin A/C Filter', 'ar' => 'فلتر مكيف كربوني نشط مان فلتر', 'root_cat' => 'service', 'sub_cat' => 'filters', 'child_cat' => 'cabin-filter', 'brand' => 'mann-filter', 'oem' => '87139-0N010', 'sku' => 'SG-FLT-104', 'price' => 68, 'discount' => 8, 'img' => 'cat-filters', 'img2' => 'cat-cooling', 'featured' => 1],

            // SERVICE -> Lubricants & Fluids
            ['slug' => 'mobil1-5w30-full-synthetic-4l', 'en' => 'Mobil 1 Extended Performance 5W-30 Full Synthetic Oil (4L)', 'ar' => 'زيت محرك موبيل ١ تخليقي بالكامل 5W-30 (٤ لتر)', 'root_cat' => 'service', 'sub_cat' => 'lubricants-fluids', 'child_cat' => 'engine-oil', 'brand' => 'mobil-1', 'oem' => 'MOB1-5W30-4L', 'sku' => 'SG-OIL-201', 'price' => 165, 'discount' => 12, 'img' => 'part-oil1', 'img2' => 'cat-filters', 'featured' => 1, 'deal' => 1],
            ['slug' => 'bosch-dot4-synthetic-brake-fluid-1l', 'en' => 'Bosch ENV6 DOT 4 Synthetic Brake Fluid (1L)', 'ar' => 'زيت فرامل بوش DOT 4 تخليقي (١ لتر)', 'root_cat' => 'service', 'sub_cat' => 'lubricants-fluids', 'child_cat' => 'brake-fluid', 'brand' => 'bosch', 'oem' => '1987479107', 'sku' => 'SG-OIL-202', 'price' => 48, 'discount' => 0, 'img' => 'part-oil1', 'img2' => 'cat-brakes'],
            ['slug' => 'acdelco-dexcool-longlife-coolant-4l', 'en' => 'ACDelco Long-Life Premixed Antifreeze Coolant (4L)', 'ar' => 'سائل تبريد رديتر إيه سي ديلكو طويل العمر (٤ لتر)', 'root_cat' => 'service', 'sub_cat' => 'lubricants-fluids', 'child_cat' => 'antifreeze-coolant', 'brand' => 'acdelco', 'oem' => '10-5027', 'sku' => 'SG-OIL-203', 'price' => 74, 'discount' => 5, 'img' => 'cat-cooling', 'img2' => 'part-oil1'],

            // SERVICE -> Plugs, Timing, Wipers, Ignition
            ['slug' => 'ngk-laser-iridium-spark-plug-set-4', 'en' => 'NGK Laser Iridium Spark Plug Set (Pack of 4)', 'ar' => 'طقم بواجي إيريديوم ليزر NGK (٤ قطع)', 'root_cat' => 'service', 'sub_cat' => 'plugs', 'child_cat' => 'iridium-spark-plug', 'brand' => 'ngk', 'oem' => '90919-01253', 'sku' => 'SG-PLG-301', 'price' => 185, 'discount' => 10, 'img' => 'part-engine1', 'img2' => 'cat-engine', 'featured' => 1],
            ['slug' => 'gates-powergrip-timing-belt-water-pump-kit', 'en' => 'Gates PowerGrip Timing Belt & Water Pump Complete Kit', 'ar' => 'طقم سير تايمنج جيتس مع طرمبة الماء', 'root_cat' => 'service', 'sub_cat' => 'timing-belts-chains', 'child_cat' => 'timing-belt-water-pump', 'brand' => 'gates', 'oem' => 'KP15569XS', 'sku' => 'SG-TMG-302', 'price' => 440, 'discount' => 8, 'img' => 'part-engine2', 'img2' => 'cat-engine', 'featured' => 1],
            ['slug' => 'bosch-aerotwin-wiper-blade-set', 'en' => 'Bosch AeroTwin Flat Wiper Blade Pair (24" + 18")', 'ar' => 'طقم مساحات زجاج بوش أيروتوين (٢٤ + ١٨ بوصة)', 'root_cat' => 'service', 'sub_cat' => 'wiper-blades', 'child_cat' => 'wiper-blade', 'brand' => 'bosch', 'oem' => '3397007297', 'sku' => 'SG-WPR-303', 'price' => 118, 'discount' => 15, 'img' => 'part-shop1', 'img2' => 'cat-wheels', 'featured' => 1, 'deal' => 1],
            ['slug' => 'denso-direct-ignition-coil-pack', 'en' => 'Denso OEM Direct Ignition Coil Pack', 'ar' => 'كويل إشعال أصلي دينسو', 'root_cat' => 'service', 'sub_cat' => 'ignition', 'child_cat' => 'ignition-coil', 'brand' => 'denso', 'oem' => '90919-02258', 'sku' => 'SG-IGN-304', 'price' => 210, 'discount' => 5, 'img' => 'cat-elec', 'img2' => 'part-engine1'],

            // BRAKING
            ['slug' => 'brembo-ceramic-front-brake-pads-p83', 'en' => 'Brembo Low-Dust Ceramic Front Brake Pads Set', 'ar' => 'أقمشة فرامل أمامية سيراميك بريمبو', 'root_cat' => 'braking', 'sub_cat' => 'brake-friction', 'child_cat' => 'front-brake-pads', 'brand' => 'brembo', 'oem' => '04465-33471', 'sku' => 'SG-BRK-401', 'price' => 245, 'discount' => 12, 'img' => 'part-brake1', 'img2' => 'cat-brakes', 'featured' => 1, 'deal' => 1],
            ['slug' => 'brembo-uv-coated-ventilated-brake-discs', 'en' => 'Brembo UV-Coated Ventilated Front Brake Discs (Pair)', 'ar' => 'هوبات فرامل أمامية مهوّاة بريمبو (زوج)', 'root_cat' => 'braking', 'sub_cat' => 'brake-friction', 'child_cat' => 'ventilated-brake-discs', 'brand' => 'brembo', 'oem' => '43512-33140', 'sku' => 'SG-BRK-402', 'price' => 495, 'discount' => 10, 'img' => 'part-brake2', 'img2' => 'cat-brakes', 'featured' => 1],
            ['slug' => 'bosch-quietcast-rear-brake-pad-set', 'en' => 'Bosch QuietCast Rear Brake Pads with Wear Sensor', 'ar' => 'أقمشة فرامل خلفية بوش مع حساس تآكل', 'root_cat' => 'braking', 'sub_cat' => 'brake-friction', 'child_cat' => 'rear-brake-pads', 'brand' => 'bosch', 'oem' => '04466-33210', 'sku' => 'SG-BRK-403', 'price' => 185, 'discount' => 0, 'img' => 'part-brake1', 'img2' => 'part-brake2'],
            ['slug' => 'aisin-front-brake-caliper-assembly', 'en' => 'Aisin Heavy-Duty Front Brake Caliper Assembly', 'ar' => 'كليبر فرامل أمامي أيسين شديد التحمل', 'root_cat' => 'braking', 'sub_cat' => 'brake-hydraulics', 'child_cat' => 'brake-calipers', 'brand' => 'aisin', 'oem' => '47730-33290', 'sku' => 'SG-BRK-404', 'price' => 380, 'discount' => 5, 'img' => 'cat-brakes', 'img2' => 'part-brake2'],
            ['slug' => 'bosch-abs-wheel-speed-sensor-front', 'en' => 'Bosch OEM ABS Wheel Speed Sensor (Front Left/Right)', 'ar' => 'حساس سرعة العجلة ABS أمامي بوش', 'root_cat' => 'braking', 'sub_cat' => 'abs-sensors', 'child_cat' => 'abs-wheel-speed-sensor', 'brand' => 'bosch', 'oem' => '89542-06040', 'sku' => 'SG-BRK-405', 'price' => 145, 'discount' => 0, 'img' => 'cat-elec', 'img2' => 'cat-brakes'],

            // STEERING & SUSPENSION
            ['slug' => 'kyb-excel-g-front-shock-absorber-pair', 'en' => 'KYB Excel-G Twin-Tube Gas Front Shock Absorbers (Pair)', 'ar' => 'مساعدات أمامية غاز KYB إكسل-جي (زوج)', 'root_cat' => 'steering-suspension', 'sub_cat' => 'shocks-struts', 'child_cat' => 'front-shock-absorbers', 'brand' => 'kyb', 'oem' => '48510-80498', 'sku' => 'SG-SUS-501', 'price' => 520, 'discount' => 10, 'img' => 'cat-susp', 'img2' => 'part-tire1', 'featured' => 1],
            ['slug' => 'monroe-oespectrum-rear-shock-absorber', 'en' => 'Monroe OESpectrum Rear Shock Absorber Assembly', 'ar' => 'مساعد خلفي مونرو OE سبكتروم', 'root_cat' => 'steering-suspension', 'sub_cat' => 'shocks-struts', 'child_cat' => 'rear-shock-absorbers', 'brand' => 'monroe', 'oem' => '48530-80655', 'sku' => 'SG-SUS-502', 'price' => 235, 'discount' => 5, 'img' => 'cat-susp', 'img2' => 'cat-wheels'],
            ['slug' => 'kyb-front-lower-control-arm-ball-joint', 'en' => 'OEM Forged Front Lower Control Arm with Ball Joint', 'ar' => 'مقص أمامي سفلي مع جوزة أصلية', 'root_cat' => 'steering-suspension', 'sub_cat' => 'control-arms-joints', 'child_cat' => 'lower-control-arms', 'brand' => 'kyb', 'oem' => '48068-06190', 'sku' => 'SG-SUS-503', 'price' => 315, 'discount' => 8, 'img' => 'cat-susp', 'img2' => 'cat-brakes'],
            ['slug' => 'monroe-outer-tie-rod-end-kit', 'en' => 'Monroe Precision Outer Tie Rod End (Left & Right)', 'ar' => 'ذراع دركسون خارجي مونرو (يمين ويسار)', 'root_cat' => 'steering-suspension', 'sub_cat' => 'steering-components', 'child_cat' => 'tie-rod-ends', 'brand' => 'monroe', 'oem' => '45046-09600', 'sku' => 'SG-SUS-504', 'price' => 128, 'discount' => 0, 'img' => 'cat-susp', 'img2' => 'part-shop1'],

            // ENGINE PARTS
            ['slug' => 'gates-micro-v-serpentine-drive-belt', 'en' => 'Gates Micro-V Multi-Ribbed Serpentine Drive Belt', 'ar' => 'سير ماكينة جيتس Micro-V مقاوم للحرارة', 'root_cat' => 'engine-parts', 'sub_cat' => 'belts-pulleys', 'child_cat' => 'serpentine-drive-belt', 'brand' => 'gates', 'oem' => '90916-02664', 'sku' => 'SG-ENG-601', 'price' => 112, 'discount' => 0, 'img' => 'part-engine2', 'img2' => 'cat-engine'],
            ['slug' => 'aisin-multi-layer-steel-head-gasket', 'en' => 'Multi-Layer Steel Cylinder Head Gasket Set', 'ar' => 'طقم وجه رأس مكينة ستيل متعدد الطبقات', 'root_cat' => 'engine-parts', 'sub_cat' => 'gaskets-seals', 'child_cat' => 'cylinder-head-gasket', 'brand' => 'aisin', 'oem' => '11115-36030', 'sku' => 'SG-ENG-602', 'price' => 340, 'discount' => 5, 'img' => 'cat-engine', 'img2' => 'part-engine1'],
            ['slug' => 'denso-in-tank-electric-fuel-pump', 'en' => 'Denso High-Pressure In-Tank Fuel Pump Module', 'ar' => 'طرمبة بنزين داخلية دينسو ضغط عالي', 'root_cat' => 'engine-parts', 'sub_cat' => 'fuel-air-delivery', 'child_cat' => 'fuel-pump-module', 'brand' => 'denso', 'oem' => '77020-06280', 'sku' => 'SG-ENG-603', 'price' => 485, 'discount' => 10, 'img' => 'part-engine1', 'img2' => 'cat-engine', 'featured' => 1],
            ['slug' => 'bosch-mass-air-flow-sensor-maf', 'en' => 'Bosch Hot-Film Mass Air Flow (MAF) Sensor', 'ar' => 'حساس هواء الماكينة MAF بوش أصلي', 'root_cat' => 'engine-parts', 'sub_cat' => 'fuel-air-delivery', 'child_cat' => 'mass-air-flow-sensor', 'brand' => 'bosch', 'oem' => '22204-0V020', 'sku' => 'SG-ENG-604', 'price' => 295, 'discount' => 0, 'img' => 'cat-elec', 'img2' => 'part-engine1'],

            // TRANSMISSION
            ['slug' => 'valeo-3pc-heavy-duty-clutch-kit', 'en' => 'Valeo 3-Piece Heavy-Duty Clutch Kit (Disc, Cover, Bearing)', 'ar' => 'طقم كلتش فاليو ٣ قطع شديد التحمل', 'root_cat' => 'transmission', 'sub_cat' => 'clutch-kits', 'child_cat' => 'clutch-kit-3pc', 'brand' => 'valeo', 'oem' => '31210-0K140', 'sku' => 'SG-TRN-701', 'price' => 690, 'discount' => 10, 'img' => 'cat-trans', 'img2' => 'cat-engine', 'featured' => 1],
            ['slug' => 'aisin-complete-front-cv-axle-shaft', 'en' => 'Complete Front CV Axle Half-Shaft Assembly', 'ar' => 'عكس أمامي كامل شديد التحمل', 'root_cat' => 'transmission', 'sub_cat' => 'drivetrain-axles', 'child_cat' => 'cv-axle-shaft', 'brand' => 'aisin', 'oem' => '43410-06730', 'sku' => 'SG-TRN-702', 'price' => 465, 'discount' => 5, 'img' => 'cat-trans', 'img2' => 'cat-wheels'],
            ['slug' => 'aisin-automatic-transmission-filter-gasket', 'en' => 'Aisin Automatic Transmission Filter & Pan Gasket Kit', 'ar' => 'طقم فلتر ووجه كرتير القير الأوتوماتيك أيسين', 'root_cat' => 'transmission', 'sub_cat' => 'automatic-transmission', 'child_cat' => 'transmission-filter-kit', 'brand' => 'aisin', 'oem' => '35330-73010', 'sku' => 'SG-TRN-703', 'price' => 135, 'discount' => 0, 'img' => 'cat-trans', 'img2' => 'cat-filters'],

            // ELECTRICAL & BATTERIES
            ['slug' => 'acdelco-agm-80ah-gulf-car-battery', 'en' => 'ACDelco AGM 80Ah 800CCA Gulf-Spec Car Battery', 'ar' => 'بطارية إيه سي ديلكو AGM ٨٠ أمبير مخصصة لأجواء الخليج', 'root_cat' => 'electrical', 'sub_cat' => 'batteries', 'child_cat' => 'agm-car-batteries', 'brand' => 'acdelco', 'oem' => 'LN4-AGM-80', 'sku' => 'SG-BAT-801', 'price' => 595, 'discount' => 10, 'img' => 'cat-battery', 'img2' => 'cat-elec', 'featured' => 1, 'deal' => 1],
            ['slug' => 'bosch-s5-74ah-heavy-duty-battery', 'en' => 'Bosch S5 74Ah 12V Maintenance-Free Car Battery', 'ar' => 'بطارية بوش S5 ٧٤ أمبير ١٢ فولت جافة', 'root_cat' => 'electrical', 'sub_cat' => 'batteries', 'child_cat' => 'heavy-duty-batteries', 'brand' => 'bosch', 'oem' => '0092S50080', 'sku' => 'SG-BAT-802', 'price' => 445, 'discount' => 8, 'img' => 'cat-battery', 'img2' => 'cat-elec'],
            ['slug' => 'denso-130a-oem-alternator-assembly', 'en' => 'Denso 130A High-Output OEM Alternator', 'ar' => 'دينمو شحن دينسو ١٣٠ أمبير أصلي', 'root_cat' => 'electrical', 'sub_cat' => 'alternators-starters', 'child_cat' => 'alternator', 'brand' => 'denso', 'oem' => '27060-0V060', 'sku' => 'SG-ELC-803', 'price' => 780, 'discount' => 5, 'img' => 'cat-elec', 'img2' => 'cat-engine'],
            ['slug' => 'ngk-wideband-oxygen-o2-sensor', 'en' => 'NGK/NTK Direct-Fit Wideband Oxygen (O2) Sensor', 'ar' => 'حساس شكمان أوكسجين NGK أصلي', 'root_cat' => 'electrical', 'sub_cat' => 'engine-sensors', 'child_cat' => 'oxygen-o2-sensor', 'brand' => 'ngk', 'oem' => '89467-06130', 'sku' => 'SG-ELC-804', 'price' => 265, 'discount' => 0, 'img' => 'cat-elec', 'img2' => 'part-engine1'],

            // LIGHTING
            ['slug' => 'valeo-full-led-projector-headlight-assembly', 'en' => 'Valeo Full-LED Projector Headlight Assembly (Right)', 'ar' => 'شمعة نور أمامي LED عدسة فاليو (يمين)', 'root_cat' => 'lighting', 'sub_cat' => 'headlights-lamps', 'child_cat' => 'headlight-assembly', 'brand' => 'valeo', 'oem' => '81110-06D90', 'sku' => 'SG-LGT-901', 'price' => 890, 'discount' => 10, 'img' => 'part-light1', 'img2' => 'cat-lighting', 'featured' => 1],
            ['slug' => 'bosch-h11-6000k-led-headlight-bulb-kit', 'en' => 'Bosch Ultra-White H11 6000K LED Headlight Bulb Kit (Pair)', 'ar' => 'طقم لمبات أمامية LED بوش H11 6000K (زوج)', 'root_cat' => 'lighting', 'sub_cat' => 'headlights-lamps', 'child_cat' => 'fog-light-assembly', 'brand' => 'bosch', 'oem' => '1987302811', 'sku' => 'SG-LGT-902', 'price' => 195, 'discount' => 15, 'img' => 'cat-lighting', 'img2' => 'part-light1'],
            ['slug' => 'valeo-led-rear-tail-light-assembly', 'en' => 'Valeo Smoked LED Rear Tail Light Assembly', 'ar' => 'إسطب خلفي LED فاليو أصلي', 'root_cat' => 'lighting', 'sub_cat' => 'rear-signal-lighting', 'child_cat' => 'tail-light-assembly', 'brand' => 'valeo', 'oem' => '81550-06720', 'sku' => 'SG-LGT-903', 'price' => 420, 'discount' => 0, 'img' => 'cat-lighting', 'img2' => 'part-light1'],

            // BODY & EXHAUST
            ['slug' => 'valeo-power-folding-wing-mirror', 'en' => 'Power-Folding Heated Wing Mirror with Turn Signal', 'ar' => 'مراية جانبية كهربائية قابلة للطي مع إشارة', 'root_cat' => 'body-exhaust', 'sub_cat' => 'body-mirrors', 'child_cat' => 'wing-mirrors', 'brand' => 'valeo', 'oem' => '87910-06850', 'sku' => 'SG-BDY-951', 'price' => 365, 'discount' => 5, 'img' => 'cat-wheels', 'img2' => 'cat-lighting'],
            ['slug' => 'bosch-direct-fit-catalytic-converter', 'en' => 'Direct-Fit Stainless Steel Catalytic Converter', 'ar' => 'دبة بيئة ستانلس ستيل مطابقة للمواصفات', 'root_cat' => 'body-exhaust', 'sub_cat' => 'exhaust-emissions', 'child_cat' => 'catalytic-converter', 'brand' => 'bosch', 'oem' => '17410-0V120', 'sku' => 'SG-EXH-952', 'price' => 1150, 'discount' => 8, 'img' => 'cat-engine', 'img2' => 'cat-wheels'],

            // COOLING & HEATING
            ['slug' => 'denso-aluminum-core-engine-radiator', 'en' => 'Denso High-Efficiency Aluminum Engine Radiator (Gulf Spec)', 'ar' => 'رديتر ماء ألمنيوم دينسو مخصص لأجواء الخليج', 'root_cat' => 'cooling-heating', 'sub_cat' => 'engine-cooling', 'child_cat' => 'radiator', 'brand' => 'denso', 'oem' => '16400-0V110', 'sku' => 'SG-CLG-961', 'price' => 540, 'discount' => 10, 'img' => 'cat-cooling', 'img2' => 'cat-engine', 'featured' => 1],
            ['slug' => 'aisin-oem-engine-water-pump', 'en' => 'Aisin Die-Cast Aluminum Engine Water Pump with Gasket', 'ar' => 'طرمبة ماء محرك أيسين أصلية مع الوجه', 'root_cat' => 'cooling-heating', 'sub_cat' => 'engine-cooling', 'child_cat' => 'water-pump', 'brand' => 'aisin', 'oem' => '16100-09515', 'sku' => 'SG-CLG-962', 'price' => 255, 'discount' => 0, 'img' => 'cat-cooling', 'img2' => 'part-engine2'],
            ['slug' => 'denso-ac-compressor-clutch-assembly', 'en' => 'Denso Genuine A/C Compressor with Magnetic Clutch', 'ar' => 'كمبروسر مكيف دينسو أصلي كامل مع الكلتش', 'root_cat' => 'cooling-heating', 'sub_cat' => 'air-conditioning', 'child_cat' => 'ac-compressor', 'brand' => 'denso', 'oem' => '88310-06440', 'sku' => 'SG-CLG-963', 'price' => 1290, 'discount' => 12, 'img' => 'cat-cooling', 'img2' => 'cat-elec', 'featured' => 1, 'deal' => 1],

            // TOOLS & WORKSHOP
            ['slug' => 'bosch-obd2-pro-diagnostic-scanner', 'en' => 'Professional Full-System OBD2 Automotive Diagnostic Scanner', 'ar' => 'جهاز فحص أعطال السيارات OBD2 احترافي لجميع الأنظمة', 'root_cat' => 'tools-accessories', 'sub_cat' => 'power-tools', 'child_cat' => 'obd2-scanners', 'brand' => 'bosch', 'oem' => 'OBD-PRO-900', 'sku' => 'SG-TLS-981', 'price' => 385, 'discount' => 10, 'img' => 'part-shop1', 'img2' => 'cat-elec', 'featured' => 1],
            ['slug' => 'heavy-duty-3ton-hydraulic-floor-jack', 'en' => '3-Ton Low-Profile Quick-Lift Hydraulic Floor Jack', 'ar' => 'عفريتة هيدروليك ٣ طن منخفضة الارتفاع سريعة الرفع', 'root_cat' => 'tools-accessories', 'sub_cat' => 'storage-equipment', 'child_cat' => 'hydraulic-floor-jacks', 'brand' => 'acdelco', 'oem' => 'JACK-3T-LP', 'sku' => 'SG-TLS-982', 'price' => 490, 'discount' => 5, 'img' => 'part-shop1', 'img2' => 'part-tire1'],
            ['slug' => 'portable-2000a-lithium-jump-starter', 'en' => '2000A Portable Lithium Car Battery Jump Starter & Air Compressor', 'ar' => 'جهاز اشتراك بطارية ٢٠٠٠ أمبير مع منفاخ هواء للإطارات', 'root_cat' => 'tools-accessories', 'sub_cat' => 'electrical-battery-equipment', 'child_cat' => 'battery-jump-starters', 'brand' => 'acdelco', 'oem' => 'JMP-2000-AIR', 'sku' => 'SG-TLS-983', 'price' => 310, 'discount' => 15, 'img' => 'cat-battery', 'img2' => 'part-tire1', 'featured' => 1],
            ['slug' => 'chrome-vanadium-108pc-socket-wrench-set', 'en' => '108-Piece Chrome Vanadium Mechanics Socket & Bit Set', 'ar' => 'طقم عدد ولقم ميكانيكي ١٠٨ قطعة كروم فاناديوم', 'root_cat' => 'tools-accessories', 'sub_cat' => 'workshop-tools', 'child_cat' => 'bits-bit-sets', 'brand' => 'bosch', 'oem' => 'TLS-108-CRV', 'sku' => 'SG-TLS-984', 'price' => 295, 'discount' => 10, 'img' => 'part-shop1', 'img2' => 'cat-engine', 'featured' => 1],
            ['slug' => 'cordless-brushless-impact-wrench-18v', 'en' => '18V Brushless High-Torque Cordless Impact Wrench Kit', 'ar' => 'دريل فك كفرات لاسلكي ١٨ فولت عزم عالي', 'root_cat' => 'tools-accessories', 'sub_cat' => 'power-tools', 'child_cat' => 'impact-wrenches', 'brand' => 'bosch', 'oem' => 'IMP-18V-650', 'sku' => 'SG-TLS-985', 'price' => 640, 'discount' => 8, 'img' => 'part-shop1', 'img2' => 'cat-wheels'],
            ['slug' => 'rechargeable-led-workshop-inspection-light', 'en' => '1000-Lumen Magnetic Rechargeable LED Workshop Work Light', 'ar' => 'كشاف ورش LED مغناطيسي قابل للشحن ١٠٠٠ لومن', 'root_cat' => 'tools-accessories', 'sub_cat' => 'workshop-lighting', 'child_cat' => 'handheld-inspection-lights', 'brand' => 'valeo', 'oem' => 'LED-WRK-1000', 'sku' => 'SG-TLS-986', 'price' => 115, 'discount' => 5, 'img' => 'part-light1', 'img2' => 'cat-lighting'],
            ['slug' => 'heavy-duty-mechanic-safety-gloves-pair', 'en' => 'Cut-Resistant Nitrile Grip Mechanic Safety Gloves', 'ar' => 'قفازات صيانة مقاومة للقطع والزيوت', 'root_cat' => 'tools-accessories', 'sub_cat' => 'safety-workwear', 'child_cat' => 'mechanic-gloves', 'brand' => 'acdelco', 'oem' => 'GLV-PRO-XL', 'sku' => 'SG-TLS-987', 'price' => 45, 'discount' => 0, 'img' => 'part-shop1', 'img2' => 'part-tire1'],
            ['slug' => 'digital-12v-portable-tyre-inflator', 'en' => 'Digital Auto-Stop 12V Portable Tyre Inflator Compressor', 'ar' => 'منفاخ إطارات رقمي ١٢ فولت إيقاف تلقائي', 'root_cat' => 'tools-accessories', 'sub_cat' => 'car-care-accessories', 'child_cat' => 'tire-inflators', 'brand' => 'bosch', 'oem' => 'INF-12V-DIG', 'sku' => 'SG-TLS-988', 'price' => 175, 'discount' => 10, 'img' => 'part-tire1', 'img2' => 'cat-wheels'],

            // MAINTENANCE & ACCESSORIES
            ['slug' => 'high-temp-rtv-silicone-gasket-maker', 'en' => 'High-Temp Red RTV Silicone Gasket Maker & Sealant (85g)', 'ar' => 'سيليكون وجيه حراري أحمر عالي التحمل (٨٥ جم)', 'root_cat' => 'maintenance-accessories', 'sub_cat' => 'adhesives-sealants-tapes', 'child_cat' => 'rtv-gasket-sealants', 'brand' => 'acdelco', 'oem' => 'RTV-650-RED', 'sku' => 'SG-MNT-991', 'price' => 32, 'discount' => 0, 'img' => 'part-oil1', 'img2' => 'cat-engine'],
            ['slug' => 'complete-fuel-injector-system-cleaner', 'en' => 'Complete Fuel Injector & Carbon Deposit System Cleaner (300ml)', 'ar' => 'منظف بخاخات ودورة الوقود وإزالة الكربون (٣٠٠ مل)', 'root_cat' => 'maintenance-accessories', 'sub_cat' => 'care-maintenance', 'child_cat' => 'cleaning-additives', 'brand' => 'mobil-1', 'oem' => 'CLN-INJ-300', 'sku' => 'SG-MNT-992', 'price' => 54, 'discount' => 10, 'img' => 'part-oil1', 'img2' => 'cat-filters', 'featured' => 1],
            ['slug' => 'fast-dry-brake-parts-degreaser-spray', 'en' => 'Fast-Dry Non-Chlorinated Brake & Parts Cleaner Spray (500ml)', 'ar' => 'بخاخ منظف فرامل وقطع سريع الجفاف (٥٠٠ مل)', 'root_cat' => 'maintenance-accessories', 'sub_cat' => 'care-maintenance', 'child_cat' => 'brake-parts-cleaners', 'brand' => 'brembo', 'oem' => 'BRK-CLN-500', 'sku' => 'SG-MNT-993', 'price' => 38, 'discount' => 0, 'img' => 'cat-brakes', 'img2' => 'part-oil1'],
            ['slug' => 'all-weather-3d-molded-car-floor-mats', 'en' => 'Heavy-Duty All-Weather 3D Molded Car Floor Mats (4-Piece Set)', 'ar' => 'دواسات أرضية 3D مقاومة للماء والأتربة (٤ قطع)', 'root_cat' => 'maintenance-accessories', 'sub_cat' => 'interior-accessories', 'child_cat' => 'floor-mats-liners', 'brand' => 'acdelco', 'oem' => 'MAT-3D-4PC', 'sku' => 'SG-MNT-994', 'price' => 195, 'discount' => 12, 'img' => 'part-shop1', 'img2' => 'cat-wheels'],
            ['slug' => 'uv-reflective-gulf-car-sunshade-cover', 'en' => 'UV-Reflective Heat-Shield Windshield Sunshade (Gulf Spec)', 'ar' => 'مظلة زجاج أمامي عاكسة للحرارة والشمس (مواصفات الخليج)', 'root_cat' => 'maintenance-accessories', 'sub_cat' => 'exterior-accessories', 'child_cat' => 'car-covers-sunshades', 'brand' => 'acdelco', 'oem' => 'SUN-UV-KSA', 'sku' => 'SG-MNT-995', 'price' => 65, 'discount' => 5, 'img' => 'cat-wheels', 'img2' => 'part-shop1'],
            ['slug' => 'universal-240pc-bumper-trim-clips-kit', 'en' => '240-Piece Universal Bumper & Interior Trim Retainer Clips Kit', 'ar' => 'طقم كلبسات صدام وديكور داخلي ٢٤٠ قطعة مع أداة فك', 'root_cat' => 'maintenance-accessories', 'sub_cat' => 'fixings-fasteners', 'child_cat' => 'trim-clips-retainers', 'brand' => 'bosch', 'oem' => 'CLP-240-UNI', 'sku' => 'SG-MNT-996', 'price' => 58, 'discount' => 0, 'img' => 'part-shop1', 'img2' => 'cat-wheels'],
        ];
    }
}
