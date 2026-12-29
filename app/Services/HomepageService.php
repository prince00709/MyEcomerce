<?php

namespace App\Services;

use App\Models\Brand;
use App\Models\Category;
use App\Models\FlashDeal;
use App\Models\HomepageSection;
use App\Models\Partner;
use App\Models\Product;
use App\Models\Testimonial;
use App\Models\TopBanner;
use App\Models\VehicleMake;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class HomepageService
{
    public const CACHE_KEY = 'ecomercenext_homepage_sections_v1';

    public static function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
        Cache::forget('ecomercenext_top_banners_v1');
        Cache::forget('featured_categories');
        Cache::forget('newest_products');
    }

    public function getAnnouncementBanners(): Collection
    {
        return Cache::remember('ecomercenext_top_banners_v1', 600, function () {
            return TopBanner::where('is_active', true)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();
        });
    }

    public static function ensureCategoryShowcaseSection(): void
    {
        if (!\Illuminate\Support\Facades\Schema::hasTable('homepage_sections')) {
            return;
        }
        $exists = HomepageSection::where('key', 'category_product_showcase')->exists();
        if (!$exists) {
            $maxOrder = (int) HomepageSection::max('sort_order');
            $defaultCatIds = Category::where('parent_id', 0)
                ->orderByDesc('featured')
                ->orderByDesc('order_level')
                ->limit(2)
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->values()
                ->all();

            $palette = ['#4F46E5', '#E11D48', '#059669', '#D97706', '#0284C7', '#7C3AED'];
            $styles = ['editorial_split', 'gradient_banner', 'bento_spotlight'];
            $categoriesConfig = [];
            foreach ($defaultCatIds as $i => $cid) {
                $categoriesConfig[] = [
                    'category_id' => $cid,
                    'design_style' => $styles[$i % count($styles)],
                    'accent_color' => $palette[$i % count($palette)],
                    'banner_image' => '',
                    'tagline' => '',
                    'product_limit' => 8,
                    'selected_product_ids' => [],
                ];
            }

            HomepageSection::create([
                'key' => 'category_product_showcase',
                'title_en' => 'Category-Wise Product Showcase',
                'title_ar' => 'عرض المنتجات حسب الفئة',
                'subtitle_en' => 'Curated category-themed collections with matching products across every homepage theme',
                'subtitle_ar' => 'مجموعات مختارة حسب الفئة مع منتجاتها المطابقة',
                'badge_en' => 'CATEGORY SPOTLIGHT',
                'badge_ar' => 'تشكيلة الفئات',
                'sort_order' => $maxOrder + 1,
                'is_enabled' => true,
                'config' => [
                    'limit' => 8,
                    'selected_ids' => $defaultCatIds,
                    'categories' => $categoriesConfig,
                ],
            ]);
            self::clearCache();
        }
    }

    public static function ensureCommerceShowcaseSections(): void
    {
        if (!\Illuminate\Support\Facades\Schema::hasTable('homepage_sections')) {
            return;
        }

        $createdAny = false;
        $maxOrder = (int) HomepageSection::max('sort_order');

        if (!HomepageSection::where('key', 'wholesale_products')->exists()) {
            $maxOrder++;
            HomepageSection::create([
                'key' => 'wholesale_products',
                'title_en' => 'Wholesale Products',
                'title_ar' => 'منتجات الجملة',
                'subtitle_en' => 'Order in bulk and unlock tiered wholesale savings automatically',
                'subtitle_ar' => 'اطلب بالجملة واحصل على خصومات تلقائية حسب الكمية',
                'badge_en' => 'WHOLESALE',
                'badge_ar' => 'أسعار الجملة',
                'sort_order' => $maxOrder,
                'is_enabled' => true,
                'config' => [
                    'limit' => 8,
                    'source' => 'latest',
                    'banner_image' => '',
                    'selected_ids' => [],
                ],
            ]);
            $createdAny = true;
        }

        if (!HomepageSection::where('key', 'group_products')->exists()) {
            $maxOrder++;
            HomepageSection::create([
                'key' => 'group_products',
                'title_en' => 'Bundle Deals & Group Products',
                'title_ar' => 'عروض الباقات والمنتجات المجمعة',
                'subtitle_en' => 'Customize curated bundles slot by slot and save compared to buying separately',
                'subtitle_ar' => 'اختر منتجاتك ضمن باقات مميزة ووفر أكثر مقارنة بالشراء الفردي',
                'badge_en' => 'BUNDLES',
                'badge_ar' => 'باقات التوفير',
                'sort_order' => $maxOrder,
                'is_enabled' => true,
                'config' => [
                    'limit' => 6,
                    'source' => 'latest',
                    'banner_image' => '',
                    'selected_ids' => [],
                ],
            ]);
            $createdAny = true;
        }

        if ($createdAny) {
            self::clearCache();
        }
    }

    public function getSections(): Collection
    {
        self::ensureCategoryShowcaseSection();
        self::ensureCommerceShowcaseSections();

        return Cache::remember(self::CACHE_KEY, 600, function () {
            return HomepageSection::where('is_enabled', true)
                ->whereNotIn('key', ['vehicle_finder', 'vehicle_manufacturers', 'featured_garages'])
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();
        });
    }

    public function resolveSectionData(HomepageSection $section): array
    {
        $cfg = $section->config ?? [];
        $limit = max(1, min(24, (int) ($cfg['limit'] ?? 8)));
        $selectedIds = array_values(array_filter(array_map('intval', (array) ($cfg['selected_ids'] ?? []))));

        switch ($section->key) {
            case 'hero':
                $productsCount = Product::where('published', 1)->where('approved', 1)->count();
                $categoriesCount = Category::where('featured', 1)->count();
                return [
                    'slides' => $cfg['slides'] ?? [],
                    'stats' => [
                        'products_count' => $productsCount,
                        'parts_count' => $productsCount,
                        'categories_count' => $categoriesCount,
                        'makes_count' => $categoriesCount,
                        'brands_count' => Brand::where('top', 1)->count(),
                    ],
                ];

            case 'categories':
                $q = Category::with(['category_translations', 'bannerImage', 'catIcon', 'childrenCategories.category_translations'])
                    ->whereIn('level', [0, 1])
                    ->where('featured', 1);
                if (!empty($selectedIds)) {
                    $q = Category::with(['category_translations', 'bannerImage', 'catIcon', 'childrenCategories.category_translations'])
                        ->whereIn('id', $selectedIds);
                }
                $categories = $q->orderBy('level')->orderByDesc('order_level')->limit($limit)->get();
                $counts = DB::table('product_categories')
                    ->join('products', 'products.id', '=', 'product_categories.product_id')
                    ->where('products.published', 1)
                    ->where('products.approved', 1)
                    ->select('product_categories.category_id', DB::raw('COUNT(DISTINCT product_categories.product_id) as total'))
                    ->groupBy('product_categories.category_id')
                    ->pluck('total', 'category_id');
                return ['categories' => $categories, 'categoryCounts' => $counts];

            case 'vehicle_manufacturers':
                $q = VehicleMake::where('status', 1);
                if (!empty($selectedIds)) {
                    $q->whereIn('id', $selectedIds);
                }
                $makes = $q->orderBy('sort')->orderBy('name')->limit($limit)->get();
                $fitmentCounts = DB::table('product_vehicle_fitments')
                    ->select('vehicle_make_id', DB::raw('COUNT(DISTINCT product_id) as total'))
                    ->groupBy('vehicle_make_id')
                    ->pluck('total', 'vehicle_make_id');
                return ['makes' => $makes, 'fitmentCounts' => $fitmentCounts];

            case 'vehicle_finder':
                return [
                    'vehicle_makes' => VehicleMake::where('status', 1)->orderBy('sort')->orderBy('name')->get(),
                ];

            case 'featured_products':
                $q = $this->baseProductQuery();
                if (!empty($selectedIds)) {
                    $items = $q->whereIn('id', $selectedIds)->get()->keyBy('id');
                    $ordered = collect($selectedIds)->map(fn ($id) => $items->get($id))->filter()->values();
                    return ['products' => $ordered];
                }
                return ['products' => $q->where('featured', 1)->orderByDesc('num_of_sale')->limit($limit)->get()];

            case 'best_selling':
                if (!empty($selectedIds)) {
                    $items = $this->baseProductQuery()->whereIn('id', $selectedIds)->get()->keyBy('id');
                    $ordered = collect($selectedIds)->map(fn ($id) => $items->get($id))->filter()->values();
                    return ['products' => $ordered];
                }
                return [
                    'products' => $this->baseProductQuery()
                        ->orderByDesc('num_of_sale')
                        ->limit($limit)
                        ->get(),
                ];

            case 'new_arrivals':
                if (!empty($selectedIds)) {
                    $items = $this->baseProductQuery()->whereIn('id', $selectedIds)->get()->keyBy('id');
                    $ordered = collect($selectedIds)->map(fn ($id) => $items->get($id))->filter()->values();
                    return ['products' => $ordered];
                }
                return [
                    'products' => $this->baseProductQuery()
                        ->orderByDesc('id')
                        ->limit($limit)
                        ->get(),
                ];

            case 'wholesale_deals':
                $flashDeal = FlashDeal::where('status', 1)
                    ->where('end_date', '>=', now()->timestamp)
                    ->orderByDesc('featured')
                    ->orderByDesc('id')
                    ->first();
                if (!empty($selectedIds)) {
                    $items = $this->baseProductQuery()->whereIn('id', $selectedIds)->get()->keyBy('id');
                    $products = collect($selectedIds)->map(fn ($id) => $items->get($id))->filter()->values();
                } else {
                    $attachedIds = $flashDeal
                        ? DB::table('flash_deal_products')
                            ->where('flash_deal_id', $flashDeal->id)
                            ->pluck('product_id')
                            ->map(fn ($id) => (int) $id)
                            ->all()
                        : [];
                    if (!empty($attachedIds)) {
                        $items = $this->baseProductQuery()->whereIn('id', $attachedIds)->get()->keyBy('id');
                        $products = collect($attachedIds)->map(fn ($id) => $items->get($id))->filter()->take($limit)->values();
                    } else {
                        $products = $this->baseProductQuery()
                            ->where(function ($q) {
                                $q->where('discount', '>', 0)->orWhere('todays_deal', 1);
                            })
                            ->orderByDesc('discount')
                            ->orderByDesc('num_of_sale')
                            ->limit($limit)
                            ->get();
                    }
                }
                return ['flashDeal' => $flashDeal, 'products' => $products];

            case 'category_product_showcase':
                $rawItems = is_array($cfg['categories'] ?? null) ? $cfg['categories'] : [];
                if (empty($rawItems) && !empty($selectedIds)) {
                    $palette = ['#4F46E5', '#E11D48', '#059669', '#D97706', '#0284C7', '#7C3AED'];
                    $styles = ['editorial_split', 'gradient_banner', 'bento_spotlight'];
                    foreach ($selectedIds as $i => $cid) {
                        $rawItems[] = [
                            'category_id' => $cid,
                            'design_style' => $styles[$i % count($styles)],
                            'accent_color' => $palette[$i % count($palette)],
                            'banner_image' => '',
                            'tagline' => '',
                            'product_limit' => $limit,
                            'selected_product_ids' => [],
                        ];
                    }
                }
                if (empty($rawItems)) {
                    $fallbackIds = Category::where('parent_id', 0)
                        ->orderByDesc('featured')
                        ->orderByDesc('order_level')
                        ->limit(2)
                        ->pluck('id')
                        ->all();
                    $palette = ['#4F46E5', '#E11D48'];
                    $styles = ['editorial_split', 'gradient_banner'];
                    foreach ($fallbackIds as $i => $cid) {
                        $rawItems[] = [
                            'category_id' => (int) $cid,
                            'design_style' => $styles[$i % count($styles)],
                            'accent_color' => $palette[$i % count($palette)],
                            'banner_image' => '',
                            'tagline' => '',
                            'product_limit' => $limit,
                            'selected_product_ids' => [],
                        ];
                    }
                }

                $showcases = [];
                foreach ($rawItems as $idx => $entry) {
                    $cid = (int) ($entry['category_id'] ?? 0);
                    if ($cid <= 0) {
                        continue;
                    }
                    $cat = Category::with(['category_translations', 'bannerImage', 'catIcon', 'childrenCategories'])
                        ->find($cid);
                    if (!$cat) {
                        continue;
                    }
                    $childIds = $cat->childrenCategories->pluck('id')->map(fn ($x) => (int) $x)->all();
                    $allCatIds = array_values(array_unique(array_merge([$cid], $childIds)));
                    $prodLimit = max(2, min(16, (int) ($entry['product_limit'] ?? $limit)));
                    $pinnedProductIds = array_values(array_filter(array_map('intval', (array) ($entry['selected_product_ids'] ?? []))));

                    if (!empty($pinnedProductIds)) {
                        $found = $this->baseProductQuery()->whereIn('id', $pinnedProductIds)->get()->keyBy('id');
                        $products = collect($pinnedProductIds)->map(fn ($id) => $found->get($id))->filter()->values();
                    } else {
                        $pivotProductIds = DB::table('product_categories')
                            ->whereIn('category_id', $allCatIds)
                            ->pluck('product_id')
                            ->all();
                        $products = $this->baseProductQuery()
                            ->where(function ($q) use ($allCatIds, $pivotProductIds) {
                                $q->whereIn('category_id', $allCatIds);
                                if (!empty($pivotProductIds)) {
                                    $q->orWhereIn('id', $pivotProductIds);
                                }
                            })
                            ->orderByDesc('featured')
                            ->orderByDesc('num_of_sale')
                            ->orderByDesc('id')
                            ->limit($prodLimit)
                            ->get();
                    }

                    $cat->products_count_custom = $products->count();
                    $showcases[] = [
                        'category' => $cat,
                        'design_style' => (string) ($entry['design_style'] ?? 'editorial_split'),
                        'accent_color' => (string) ($entry['accent_color'] ?? '#4F46E5'),
                        'banner_image' => (string) ($entry['banner_image'] ?? ''),
                        'tagline' => (string) ($entry['tagline'] ?? ''),
                        'product_limit' => $prodLimit,
                        'products' => $products,
                    ];
                }

                return ['showcases' => $showcases];

            case 'wholesale_products':
                if (!ModuleManager::isEnabled('wholesale')) {
                    return ['products' => collect(), 'banner_image' => ''];
                }
                $source = (string) ($cfg['source'] ?? (!empty($selectedIds) ? 'hand_picked' : 'latest'));
                $q = $this->baseProductQuery()->where('wholesale_product', 1);
                if ($source === 'hand_picked' && !empty($selectedIds)) {
                    $q->whereIn('id', $selectedIds);
                } elseif ($source === 'featured') {
                    $q->where('featured', 1)->orderByDesc('id');
                } else {
                    $q->orderByDesc('id');
                }
                return [
                    'products' => $q->limit($limit)->get(),
                    'banner_image' => (string) ($cfg['banner_image'] ?? ''),
                ];

            case 'group_products':
                if (!ModuleManager::isEnabled('products.groups') || !\Illuminate\Support\Facades\Schema::hasTable('group_products')) {
                    return ['bundles' => collect(), 'banner_image' => ''];
                }
                $source = (string) ($cfg['source'] ?? (!empty($selectedIds) ? 'hand_picked' : 'latest'));
                $q = \App\Models\GroupProduct::with([
                    'category.category_translations',
                    'slots.slotItems.product.stocks.wholesalePrices',
                    'slots.slotItems.product.taxes',
                ])->where('published', 1)->where('active', 1);
                if ($source === 'hand_picked' && !empty($selectedIds)) {
                    $q->whereIn('id', $selectedIds);
                } elseif ($source === 'featured') {
                    $q->where('featured', 1)->orderByDesc('id');
                } else {
                    $q->orderByDesc('id');
                }
                return [
                    'bundles' => $q->limit($limit)->get(),
                    'banner_image' => (string) ($cfg['banner_image'] ?? ''),
                ];

            case 'parts_manufacturers':
                $q = Brand::with(['brand_translations']);
                if (!empty($selectedIds)) {
                    $q->whereIn('id', $selectedIds);
                } else {
                    $q->where('top', 1);
                }
                $brands = $q->orderBy('name')->limit(max($limit, 24))->get();
                $brandCounts = Product::where('published', 1)
                    ->where('approved', 1)
                    ->whereNotNull('brand_id')
                    ->select('brand_id', DB::raw('COUNT(*) as total'))
                    ->groupBy('brand_id')
                    ->pluck('total', 'brand_id');
                return ['brands' => $brands, 'brandCounts' => $brandCounts];

            case 'why_ecomercenext':
                return ['pillars' => $cfg['pillars'] ?? []];

            case 'testimonials':
                return [
                    'testimonials' => Testimonial::where('is_active', true)
                        ->orderBy('sort_order')
                        ->limit($limit)
                        ->get(),
                ];

            case 'partners':
                return [
                    'partners' => Partner::where('is_active', true)
                        ->orderBy('sort_order')
                        ->limit($limit)
                        ->get(),
                ];

            default:
                return [];
        }
    }

    private function baseProductQuery()
    {
        return filter_products(
            Product::with([
                'product_translations',
                'thumbnail',
                'brand.brand_translations',
                'taxes',
                'stocks.wholesalePrices',
            ])
        );
    }
}
