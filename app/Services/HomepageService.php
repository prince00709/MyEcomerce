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

    public function getSections(): Collection
    {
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
                    $q->whereIn('id', $selectedIds);
                } else {
                    $q->where('featured', 1);
                }
                return ['products' => $q->orderByDesc('num_of_sale')->limit($limit)->get()];

            case 'best_selling':
                return [
                    'products' => $this->baseProductQuery()
                        ->orderByDesc('num_of_sale')
                        ->limit($limit)
                        ->get(),
                ];

            case 'new_arrivals':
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
                $products = $this->baseProductQuery()
                    ->where(function ($q) {
                        $q->where('discount', '>', 0)->orWhere('todays_deal', 1);
                    })
                    ->orderByDesc('discount')
                    ->orderByDesc('num_of_sale')
                    ->limit($limit)
                    ->get();
                return ['flashDeal' => $flashDeal, 'products' => $products];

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
