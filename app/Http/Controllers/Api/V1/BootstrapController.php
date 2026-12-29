<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\CategoryResource;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Cart;
use App\Models\Category;
use App\Models\Currency;
use App\Models\Language;
use App\Models\Page;
use App\Models\Translation;
use App\Models\VehicleMake;
use App\Models\VehicleModel;
use App\Models\Wishlist;
use App\Services\AI\AiConfigService;
use App\Services\HomepageService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Session;

class BootstrapController extends Controller
{
    use ApiResponseTrait;

    public function index(Request $request, HomepageService $homepageService, AiConfigService $aiConfig)
    {
        $locale = App::getLocale();
        $languages = Cache::remember('api_v1_bootstrap_languages', 600, function () {
            return Language::where('status', 1)->get()->map(fn ($l) => [
                'id' => $l->id,
                'code' => $l->code,
                'name' => $l->name,
                'rtl' => (bool) $l->rtl,
            ])->values();
        });

        $activeLanguage = $languages->firstWhere('code', $locale) ?: $languages->first();

        $currencies = Cache::remember('api_v1_bootstrap_currencies_v2', 600, function () {
            return Currency::where('status', 1)
                ->orderByRaw("CASE WHEN code = 'SAR' THEN 0 WHEN code = 'AED' THEN 1 WHEN code = 'USD' THEN 2 WHEN code = 'EUR' THEN 3 ELSE 4 END")
                ->orderBy('id')
                ->get()
                ->map(fn ($c) => [
                    'id' => $c->id,
                    'name' => $c->name,
                    'code' => $c->code,
                    'symbol' => $c->symbol,
                    'exchange_rate' => (float) $c->exchange_rate,
                ])->values();
        });

        $defaultCurrencyId = (int) get_setting('system_default_currency', 29);
        $activeCurrencyCode = Session::get('currency_code');
        $activeCurrency = $activeCurrencyCode
            ? $currencies->firstWhere('code', $activeCurrencyCode)
            : ($currencies->firstWhere('id', $defaultCurrencyId) ?: $currencies->first());

        $topBanners = $homepageService->getAnnouncementBanners()->map(fn ($b) => [
            'id' => $b->id,
            'badge' => $b->localizedBadge(),
            'content' => $b->localizedContent(),
            'link' => $b->link,
        ])->values();

        $decodeJsonSetting = static function (string $key, array $default = []): array {
            $raw = get_setting($key, '');
            if (!is_string($raw) || trim($raw) === '') {
                return $default;
            }
            $decoded = json_decode($raw, true);
            return is_array($decoded) ? $decoded : $default;
        };

        $rawAllMegaCategories = Cache::remember('api_v1_mega_categories_v5_' . $locale, 600, function () {
            $counts = \Illuminate\Support\Facades\DB::table('product_categories')
                ->join('products', 'products.id', '=', 'product_categories.product_id')
                ->where('products.published', 1)
                ->where('products.approved', 1)
                ->select('product_categories.category_id', \Illuminate\Support\Facades\DB::raw('COUNT(DISTINCT product_categories.product_id) as total'))
                ->groupBy('product_categories.category_id')
                ->pluck('total', 'category_id');

            $cats = Category::with([
                'category_translations',
                'bannerImage',
                'catIcon',
                'childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
                'childrenCategories.category_translations',
                'childrenCategories.catIcon',
                'childrenCategories.bannerImage',
                'childrenCategories.childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
                'childrenCategories.childrenCategories.category_translations',
                'childrenCategories.childrenCategories.catIcon',
                'childrenCategories.childrenCategories.bannerImage',
                'childrenCategories.childrenCategories.childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
                'childrenCategories.childrenCategories.childrenCategories.category_translations',
                'childrenCategories.childrenCategories.childrenCategories.catIcon',
            ])
                ->where('parent_id', 0)
                ->orderByDesc('order_level')
                ->orderBy('id')
                ->get();

            $attachCounts = function ($nodes) use (&$attachCounts, $counts) {
                foreach ($nodes as $node) {
                    $node->products_count_custom = (int) ($counts[$node->id] ?? 0);
                    if ($node->relationLoaded('childrenCategories')) {
                        $attachCounts($node->childrenCategories);
                    }
                }
            };
            $attachCounts($cats);

            return CategoryResource::collection($cats)->resolve();
        });

        $savedHeaderMegaConfig = $decodeJsonSetting('header_mega_menu_config', []);
        $hasExplicitVisibleConfig = is_array($savedHeaderMegaConfig) && array_key_exists('visible_category_ids', $savedHeaderMegaConfig);
        $headerMegaMenuConfig = array_merge([
            'visible_category_ids' => [],
            'mega_menu_disabled_category_ids' => [],
            'hidden_subcategory_ids' => [],
            'subcategory_order' => [],
            'show_all_categories' => true,
            'show_shop_by_brand' => true,
            'show_quick_order' => true,
            'show_rfq' => true,
            'show_select_vehicle' => false,
            'show_custom_links' => true,
        ], $savedHeaderMegaConfig);
        $headerMegaMenuConfig['visible_categories_configured'] = $hasExplicitVisibleConfig;

        $hiddenSubSet = array_flip(array_map('intval', (array) ($headerMegaMenuConfig['hidden_subcategory_ids'] ?? [])));
        $subOrderMap = is_array($headerMegaMenuConfig['subcategory_order'] ?? null)
            ? $headerMegaMenuConfig['subcategory_order']
            : [];

        $filterChildren = static function (array $nodes, int $parentId) use (&$filterChildren, $hiddenSubSet, $subOrderMap): array {
            $filtered = [];
            foreach ($nodes as $child) {
                $cid = (int) ($child['id'] ?? 0);
                if (isset($hiddenSubSet[$cid])) {
                    continue;
                }
                if (!empty($child['children']) && is_array($child['children'])) {
                    $child['children'] = $filterChildren($child['children'], $cid);
                }
                $filtered[] = $child;
            }
            $orderIds = $subOrderMap[(string) $parentId] ?? null;
            if (is_array($orderIds) && count($orderIds) > 0) {
                $rank = array_flip(array_map('intval', $orderIds));
                usort($filtered, static function ($a, $b) use ($rank) {
                    $ra = $rank[(int) ($a['id'] ?? 0)] ?? PHP_INT_MAX;
                    $rb = $rank[(int) ($b['id'] ?? 0)] ?? PHP_INT_MAX;
                    return $ra <=> $rb;
                });
            }
            return array_values($filtered);
        };

        $allMegaCategories = array_values(array_map(static function ($cat) use ($filterChildren) {
            if (!empty($cat['children']) && is_array($cat['children'])) {
                $cat['children'] = $filterChildren($cat['children'], (int) ($cat['id'] ?? 0));
            }
            return $cat;
        }, is_array($rawAllMegaCategories) ? $rawAllMegaCategories : []));

        if ($hasExplicitVisibleConfig) {
            $visibleIds = array_values(array_map('intval', (array) ($headerMegaMenuConfig['visible_category_ids'] ?? [])));
            $byId = [];
            foreach ($allMegaCategories as $cat) {
                $byId[(int) ($cat['id'] ?? 0)] = $cat;
            }
            $megaCategories = [];
            foreach ($visibleIds as $vid) {
                if (isset($byId[$vid])) {
                    $megaCategories[] = $byId[$vid];
                }
            }
        } else {
            $featuredCats = array_values(array_filter($allMegaCategories, static fn ($c) => !empty($c['featured'])));
            $megaCategories = array_slice(count($featuredCats) > 0 ? $featuredCats : $allMegaCategories, 0, 10);
        }

        $selectedVehicle = Session::get('selected_vehicle', []);
        $vehicleBadge = null;
        if (!empty($selectedVehicle['make'])) {
            $vMake = VehicleMake::find($selectedVehicle['make']);
            $vModel = !empty($selectedVehicle['model']) ? VehicleModel::find($selectedVehicle['model']) : null;
            if ($vMake) {
                $vehicleBadge = [
                    'make_id' => (int) $selectedVehicle['make'],
                    'make_name' => $vMake->name,
                    'model_id' => $vModel?->id,
                    'model_name' => $vModel?->name,
                    'year' => $selectedVehicle['year'] ?? null,
                    'engine_id' => $selectedVehicle['engine'] ?? null,
                    'label' => trim($vMake->name . ' ' . ($vModel?->name ?? '') . ' ' . ($selectedVehicle['year'] ?? '')),
                ];
            }
        }

        $user = $request->user();
        $tempUserId = Session::get('temp_user_id');
        $cartCount = $user
            ? Cart::where('user_id', $user->id)->count()
            : ($tempUserId ? Cart::where('temp_user_id', $tempUserId)->count() : 0);
        $wishlistCount = $user ? Wishlist::where('user_id', $user->id)->count() : 0;
        $compareIds = array_values(array_map('intval', (array) Session::get('compare', [])));

        $brands = Cache::remember('api_v1_mega_brands_v1_' . $locale, 600, function () {
            $counts = \App\Models\Product::where('published', 1)
                ->where('approved', 1)
                ->whereNotNull('brand_id')
                ->select('brand_id', \Illuminate\Support\Facades\DB::raw('COUNT(*) as total'))
                ->groupBy('brand_id')
                ->pluck('total', 'brand_id');

            return \App\Models\Brand::with('brand_translations')
                ->orderByDesc('top')
                ->orderBy('name')
                ->get()
                ->map(function ($b) use ($counts) {
                    $b->products_count_custom = (int) ($counts[$b->id] ?? 0);
                    return (new \App\Http\Resources\Api\V1\BrandResource($b))->resolve();
                })->values();
        });

        $footerPages = Cache::remember('api_v1_footer_pages_' . $locale, 600, function () {
            return Page::whereIn('type', ['custom_page', 'terms_conditions_page', 'privacy_policy_page', 'return_policy_page', 'support_policy_page', 'seller_policy_page'])
                ->get(['id', 'title', 'slug', 'type'])
                ->map(fn ($p) => [
                    'id' => $p->id,
                    'title' => $p->getTranslation('title'),
                    'slug' => $p->slug,
                    'type' => $p->type,
                ])->values();
        });

        $defaultLanguage = \App\Services\Localization::defaultLanguage();
        $translations = \App\Services\Localization::legacy($locale);
        $translationOverrides = [];
        foreach (array_unique([$locale, $defaultLanguage, 'en']) as $translationLocale) {
            $translationOverrides[$translationLocale] = (object) \App\Services\Localization::publicOverrides($translationLocale);
        }

        $resolveLogoUrl = static function ($value, string $fallbackAsset): string {
            $raw = trim((string) ($value ?? ''));
            if ($raw === '') {
                return static_asset($fallbackAsset);
            }
            if (str_starts_with($raw, 'http://') || str_starts_with($raw, 'https://') || str_starts_with($raw, '/')) {
                return $raw;
            }
            if (ctype_digit($raw)) {
                $upload = \App\Models\Upload::find((int) $raw);
                if ($upload && !empty($upload->file_name) && file_exists(public_path($upload->file_name))) {
                    return my_asset($upload->file_name);
                }
                return static_asset($fallbackAsset);
            }
            return file_exists(public_path($raw)) ? static_asset($raw) : static_asset($fallbackAsset);
        };

        $websiteHeader = array_merge([
            'header_logo' => get_setting('header_logo', ''),
            'show_language_switcher' => (bool) get_setting('show_language_switcher', '1'),
            'show_currency_switcher' => (bool) get_setting('show_currency_switcher', '1'),
            'header_sticky' => (bool) get_setting('header_stikcy', '1'),
            'topbar_banner_enabled' => true,
            'topbar_banner_text_en' => 'Fast nationwide & international shipping on curated marketplace collections',
            'topbar_banner_text_ar' => 'شحن سريع محلي ودولي لمجموعات المتجر المختارة',
            'topbar_banner_link' => '/search',
            'helpline_number' => get_setting('helpline_number', get_setting('contact_phone', '+880 1700-000000')),
            'show_wishlist_icon' => true,
            'show_compare_icon' => true,
            'show_vehicle_selector' => false,
            'search_placeholder' => 'Search products, brands, or categories...',
            'popular_searches' => ['Headphones', 'Smart Watch', 'Sneakers', 'Coffee Maker', 'Skincare'],
            'header_bg_color' => '#FFFFFF',
            'header_text_color' => '#0F172A',
            'header_accent_color' => '#111827',
            'topbar_bg_color' => '#111111',
            'topbar_text_color' => '#FFFFFF',
        ], $decodeJsonSetting('website_header_settings', []));
        $websiteHeader['show_vehicle_selector'] = false;
        $websiteHeader['header_logo'] = $resolveLogoUrl($websiteHeader['header_logo'] ?? '', 'assets/img/ecomercenext-logo.png');

        $websiteFooter = array_merge([
            'footer_logo' => get_setting('footer_logo', ''),
            'about_en' => 'ecomerceNext is a modern multi-vendor online marketplace connecting shoppers with verified electronics, fashion, home & living, beauty, and lifestyle brands.',
            'about_ar' => 'إيكوميرس نكست هو متجر إلكتروني حديث متعدد البائعين يجمع أبرز العلامات التجارية في الإلكترونيات والأزياء والمنزل والجمال مع شحن سريع ودفع آمن.',
            'cr_number' => '',
            'vat_number' => '',
            'widget_one_title_en' => 'Quick Links',
            'widget_one_title_ar' => 'روابط سريعة',
            'widget_one_links' => [],
            'show_social_links' => true,
            'show_newsletter' => true,
            'footer_template' => 'classic_dark',
            'footer_bg_color' => '#111111',
            'footer_text_color' => '#CBD5E1',
            'footer_heading_color' => '#FFFFFF',
            'footer_accent_color' => '#0B1B7A',
        ], $decodeJsonSetting('website_footer_settings', []));
        $websiteFooter['footer_logo'] = $resolveLogoUrl($websiteFooter['footer_logo'] ?? '', 'assets/img/ecomercenext-logo-white.png');

        $websiteAppearanceExtra = $decodeJsonSetting('website_appearance_extra', []);
        $homepageDefaults = [
            'show_hero_slider' => true,
            'show_vehicle_finder' => false,
            'show_featured_categories' => true,
            'show_flash_deals' => true,
            'show_best_selling' => true,
            'show_new_arrivals' => true,
            'show_top_brands' => true,
            'show_promo_banners' => true,
            'show_b2b_banner' => true,
            'show_trust_bar' => true,
            'show_testimonials' => true,
            'show_newsletter' => true,
            'featured_products_limit' => 12,
            'best_selling_limit' => 8,
            'product_grid_density' => 'balanced',
            'motion_intensity' => 'standard',
            'home_banner1_image' => '/images/homepage/promo-flash.jpg',
            'home_banner1_link' => '/flash-deals',
            'home_banner2_image' => '/images/homepage/promo-brands.jpg',
            'home_banner2_link' => '/brands',
            'motion_hero_media_type' => 'image',
            'motion_hero_video_url' => '',
            'motion_hero_image_url' => '/images/homepage/promo-flash.jpg',
            'motion_hero_show_search' => true,
            'motion_hero_badge' => 'CURATED MULTI-VENDOR MARKETPLACE',
            'motion_hero_title' => 'Discover Electronics, Fashion & Everyday Essentials',
            'motion_hero_subtitle' => 'Shop verified brands and independent sellers with fast nationwide and international delivery.',
            'home_slides' => [
                ['image' => '/images/homepage/promo-flash.jpg', 'link' => '/flash-deals', 'title' => 'Flagship Audio, Tech & Flash Drops'],
                ['image' => '/images/homepage/promo-brands.jpg', 'link' => '/brands', 'title' => 'Official Verified Brand Stores'],
                ['image' => '/images/homepage/promo-home.jpg', 'link' => '/categories', 'title' => 'Smart Home, Coffee & Living Essentials'],
            ],
            'banner_level_1' => [
                ['image' => '/images/homepage/promo-home.jpg', 'link' => '/categories'],
            ],
            'banner_level_2' => [],
            'banner_level_3' => [],
            'coupon_bg_color' => '#111827',
            'coupon_title' => 'Unlock Exclusive Member & Seasonal Vouchers',
            'coupon_subtitle' => 'Apply verified store coupons at checkout for extra savings across top categories.',
            'metro_showcase' => [
                'enabled' => true,
                'badge' => 'CURATED FLAGSHIP PICKS',
                'title' => '3D Product Showcase',
                'subtitle' => 'Interactive real-catalog showcase — hover any product to inspect in 3D depth',
                'theme' => 'dark',
                'source' => 'all',
                'limit' => 5,
                'show_theme_toggle' => true,
                'cta_label' => 'Explore Full Catalog',
                'cta_url' => '/search',
            ],
            'metro_cinematic' => [
                'enabled' => true,
                'chapters' => [
                    [
                        'tag' => 'FLAGSHIP AUDIO & TECH',
                        'title' => 'Studio-Grade Sound & Pro Devices',
                        'desc' => 'Sony WH-1000XM5, Apple iPhone 16 Pro Max, Samsung Galaxy S25 Ultra and Bose Ultra — authentic warranty-sealed tech delivered fast.',
                        'cta' => 'Shop Electronics',
                        'href' => '/category/electronics-audio',
                        'image' => '/images/homepage/promo-flash.jpg',
                        'accent' => '#7C3AED',
                    ],
                    [
                        'tag' => 'CURATED FASHION & SNEAKERS',
                        'title' => 'Minimalist Silhouettes & Everyday Motion',
                        'desc' => 'Tailored outerwear, performance sneakers, and seasonal drops from verified global brands ready to ship.',
                        'cta' => 'Explore Fashion',
                        'href' => '/category/fashion-apparel',
                        'image' => '/images/homepage/promo-brands.jpg',
                        'accent' => '#C9321F',
                    ],
                    [
                        'tag' => 'SMART HOME & LIVING',
                        'title' => 'Elevated Spaces, Effortless Daily Rituals',
                        'desc' => 'Smart coffee makers, ambient lighting, and curated Scandinavian home essentials designed to transform your space.',
                        'cta' => 'Shop Home & Living',
                        'href' => '/category/home-living',
                        'image' => '/images/homepage/promo-home.jpg',
                        'accent' => '#0EA5E9',
                    ],
                ],
            ],
        ];
        $savedHomepageSettings = $decodeJsonSetting('website_homepage_settings', []);
        $websiteHomepageSettings = array_merge($homepageDefaults, $savedHomepageSettings);
        if (!is_array($websiteHomepageSettings['metro_showcase'] ?? null)) {
            $websiteHomepageSettings['metro_showcase'] = $homepageDefaults['metro_showcase'];
        } else {
            $websiteHomepageSettings['metro_showcase'] = array_merge($homepageDefaults['metro_showcase'], $websiteHomepageSettings['metro_showcase']);
        }
        if (!is_array($websiteHomepageSettings['metro_cinematic'] ?? null)) {
            $websiteHomepageSettings['metro_cinematic'] = $homepageDefaults['metro_cinematic'];
        } else {
            $websiteHomepageSettings['metro_cinematic'] = array_merge($homepageDefaults['metro_cinematic'], $websiteHomepageSettings['metro_cinematic']);
            if (empty($websiteHomepageSettings['metro_cinematic']['chapters']) || !is_array($websiteHomepageSettings['metro_cinematic']['chapters'])) {
                $websiteHomepageSettings['metro_cinematic']['chapters'] = $homepageDefaults['metro_cinematic']['chapters'];
            }
        }
        if (empty($websiteHomepageSettings['home_slides'])) {
            $websiteHomepageSettings['home_slides'] = $homepageDefaults['home_slides'];
        }
        if (empty($websiteHomepageSettings['home_banner1_image'])) {
            $websiteHomepageSettings['home_banner1_image'] = $homepageDefaults['home_banner1_image'];
        }
        if (empty($websiteHomepageSettings['home_banner2_image'])) {
            $websiteHomepageSettings['home_banner2_image'] = $homepageDefaults['home_banner2_image'];
        }
        if (empty($websiteHomepageSettings['motion_hero_image_url'])) {
            $websiteHomepageSettings['motion_hero_image_url'] = $homepageDefaults['motion_hero_image_url'];
        }
        if (empty($websiteHomepageSettings['banner_level_1']) && empty($websiteHomepageSettings['banner_level_2']) && empty($websiteHomepageSettings['banner_level_3'])) {
            $websiteHomepageSettings['banner_level_1'] = $homepageDefaults['banner_level_1'];
            $websiteHomepageSettings['banner_level_2'] = $homepageDefaults['banner_level_2'];
        }
        $websiteHomepageSettings['show_vehicle_finder'] = false;
        $websiteHeaderMenu = $decodeJsonSetting('header_menu_items', []);

        $fillTranslations = fn ($data) => \App\Services\ContentTranslations::fillJson((array) $data);
        $websiteHomepageSettings = $fillTranslations($websiteHomepageSettings);
        $websiteHeader = $fillTranslations($websiteHeader);
        $websiteFooter = $fillTranslations($websiteFooter);
        $websiteHeaderMenu = $fillTranslations($websiteHeaderMenu);

        return $this->successResponse([
            'website' => [
                'homepage_select' => get_setting('homepage_select', 'ecomercenext_default'),
                'header_element' => get_setting('header_element', 'classic'),
                'homepage_settings' => $websiteHomepageSettings,
                'header' => $websiteHeader,
                'header_menu' => array_values(array_filter($websiteHeaderMenu, fn ($item) => !isset($item['enabled']) || $item['enabled'])),
                'header_mega_menu_config' => $headerMegaMenuConfig,
                'footer' => $websiteFooter,
                'auth_layout' => [
                    'layout' => get_setting('authentication_layout_select', 'boxed'),
                    'images' => [
                        'customer_login_page_image' => (string) (get_setting('customer_login_page_image', '') ?? ''),
                        'customer_register_page_image' => (string) (get_setting('customer_register_page_image', '') ?? ''),
                        'seller_login_page_image' => (string) (get_setting('seller_login_page_image', '') ?? ''),
                        'forgot_password_page_image' => (string) (get_setting('forgot_password_page_image', '') ?? ''),
                    ],
                ],
                'appearance' => [
                    'show_cookies_agreement' => (bool) get_setting('show_cookies_agreement', '0'),
                    'cookies_agreement_text' => get_setting('cookies_agreement_text', ''),
                    'show_website_popup' => (bool) get_setting('show_website_popup', '0'),
                    'website_popup_title' => $websiteAppearanceExtra['website_popup_title'] ?? '',
                    'website_popup_content' => get_setting('website_popup_content', ''),
                    'custom_css' => $websiteAppearanceExtra['custom_css'] ?? '',
                    'header_script' => get_setting('header_script', ''),
                    'footer_script' => get_setting('footer_script', ''),
                    'add_to_cart_style' => $websiteAppearanceExtra['add_to_cart_style'] ?? '3d-raised',
                    'add_to_cart_color' => $websiteAppearanceExtra['add_to_cart_color'] ?? '#C9321F',
                    'add_to_cart_text_color' => $websiteAppearanceExtra['add_to_cart_text_color'] ?? '#FFFFFF',
                    'add_to_cart_radius' => $websiteAppearanceExtra['add_to_cart_radius'] ?? 'rounded',
                    'add_to_cart_size' => $websiteAppearanceExtra['add_to_cart_size'] ?? 'md',
                ],
            ],
            'ai' => $aiConfig->getPublicStatus(),
            'site' => [
                'name' => get_setting('website_name', 'ecomerceNext'),
                'motto' => get_setting('site_motto', 'Multi-Vendor Online Marketplace'),
                'logo' => get_setting('system_logo_black') ? uploaded_asset(get_setting('system_logo_black')) : static_asset('assets/img/ecomercenext-logo.png'),
                'logo_white' => get_setting('system_logo_white') ? uploaded_asset(get_setting('system_logo_white')) : static_asset('assets/img/ecomercenext-logo-white.png'),
                'favicon' => get_setting('site_icon') ? uploaded_asset(get_setting('site_icon')) : static_asset('assets/img/ecomercenext-favicon.png'),
                'contact_phone' => get_setting('contact_phone', '+966 11 510 8420'),
                'contact_email' => get_setting('contact_email', 'support@ecomercenext.com'),
                'contact_address' => get_setting('contact_address', 'Riyadh, Kingdom of Saudi Arabia'),
                'base_currency_code' => base_currency_code(),
                'base_currency_symbol' => base_currency_symbol(),
                'base_color' => get_setting('base_color', '#E31824'),
                'base_hov_color' => get_setting('base_hov_color', '#B9121C'),
                'secondary_color' => get_setting('secondary_base_color', '#111111'),
                'page_bg_color' => (string) (get_setting('admin_page_bg_color', '') ?? ''),
                'meta_title' => get_setting('meta_title', 'ecomerceNext | Multi-Vendor Online Marketplace'),
                'meta_description' => get_setting('meta_description', ''),
                'meta_keywords' => (string) (get_setting('meta_keywords', '') ?? ''),
                'meta_image' => resolve_media_setting_url(get_setting('meta_image', '')),
                'copyright_text' => get_setting('frontend_copyright_text', '© ecomerceNext. All rights reserved.'),
                'social_links' => [
                    'facebook' => get_setting('facebook_link'),
                    'twitter' => get_setting('twitter_link'),
                    'instagram' => get_setting('instagram_link'),
                    'youtube' => get_setting('youtube_link'),
                    'linkedin' => get_setting('linkedin_link'),
                ],
            ],
            'localized_site' => [
                'motto' => \App\Services\ContentTranslations::setting('site_motto', $locale, 'Multi-Vendor Online Marketplace'),
                'contact_address' => \App\Services\ContentTranslations::setting('contact_address', $locale, 'Riyadh, Kingdom of Saudi Arabia'),
                'meta_title' => \App\Services\ContentTranslations::setting('meta_title', $locale, 'ecomerceNext | Multi-Vendor Online Marketplace'),
                'meta_description' => \App\Services\ContentTranslations::setting('meta_description', $locale, ''),
                'copyright_text' => \App\Services\ContentTranslations::setting('frontend_copyright_text', $locale, '© ecomerceNext. All rights reserved.'),
                'cookies_agreement_text' => \App\Services\ContentTranslations::setting('cookies_agreement_text', $locale, ''),
                'website_popup_title' => !empty($websiteAppearanceExtra['website_popup_title'])
                    ? ($locale === 'en' ? $websiteAppearanceExtra['website_popup_title'] : $this->localizedPopupTitle((string) $websiteAppearanceExtra['website_popup_title'], $locale))
                    : '',
                'website_popup_content' => \App\Services\ContentTranslations::setting('website_popup_content', $locale, ''),
            ],
            'locale' => $activeLanguage,
            'languages' => $languages,
            'currency' => $activeCurrency,
            'currencies' => $currencies,
            'modules' => (object) \App\Services\ModuleManager::enabledMap(),
            'integrations' => [
                'facebook_pixel' => \App\Services\ModuleManager::isEnabled('integrations') && (int) get_setting('facebook_pixel', 0) === 1 && get_setting('FACEBOOK_PIXEL_ID') ? (string) get_setting('FACEBOOK_PIXEL_ID') : null,
                'facebook_chat' => \App\Services\ModuleManager::isEnabled('integrations') && (int) get_setting('facebook_chat', 0) === 1 && get_setting('FACEBOOK_PAGE_ID') ? (string) get_setting('FACEBOOK_PAGE_ID') : null,
                'facebook_comment' => \App\Services\ModuleManager::isEnabled('integrations') && (int) get_setting('facebook_comment', 0) === 1 && get_setting('FACEBOOK_APP_ID') ? (string) get_setting('FACEBOOK_APP_ID') : null,
                'google_analytics' => \App\Services\ModuleManager::isEnabled('integrations') && (int) get_setting('google_analytics', 0) === 1 && get_setting('TRACKING_ID') ? (string) get_setting('TRACKING_ID') : null,
                'google_recaptcha' => \App\Services\ModuleManager::isEnabled('integrations') && (int) get_setting('google_recaptcha', 0) === 1 && get_setting('CAPTCHA_KEY') ? (string) get_setting('CAPTCHA_KEY') : null,
                'google_map' => \App\Services\ModuleManager::isEnabled('integrations') && (int) get_setting('google_map', 0) === 1 && get_setting('MAP_API_KEY') ? (string) get_setting('MAP_API_KEY') : null,
            ],
            'feature_flags' => [
                'vendor_system' => \App\Services\ModuleManager::isEnabled('sellers') && (bool) get_setting('vendor_system_activation', 1),
                'guest_checkout' => \App\Services\ModuleManager::isEnabled('orders.guest_checkout') && (bool) get_setting('guest_checkout_activation', 1),
                'google_login' => \App\Services\ModuleManager::isEnabled('integrations') && (bool) get_setting('google_login', 0),
                'facebook_login' => \App\Services\ModuleManager::isEnabled('integrations') && (bool) get_setting('facebook_login', 0),
                'twitter_login' => \App\Services\ModuleManager::isEnabled('integrations') && (bool) get_setting('twitter_login', 0),
                'coupon_system' => \App\Services\ModuleManager::isEnabled('coupons') && (bool) get_setting('coupon_system', 0),
                'conversation_system' => \App\Services\ModuleManager::isEnabled('conversations') && (bool) get_setting('conversation_system', 1),
                'product_query' => \App\Services\ModuleManager::isEnabled('product_queries') && (bool) get_setting('product_query_activation', 1),
                'email_verification' => (bool) get_setting('email_verification', 0),
                'pickup_point' => \App\Services\ModuleManager::isEnabled('shipping.pickup_points') && (bool) get_setting('pickup_point', 0),
                'classified_product' => \App\Services\ModuleManager::isEnabled('catalog.classified_auction') && (bool) get_setting('classified_product', 0),
                'wholesale' => \App\Services\ModuleManager::isEnabled('wholesale'),
                'club_point' => \App\Services\ModuleManager::isEnabled('club_point'),
                'affiliate' => \App\Services\ModuleManager::isEnabled('affiliate_system'),
                'refund_request' => \App\Services\ModuleManager::isEnabled('refund_request'),
                'offline_payment' => \App\Services\ModuleManager::isEnabled('offline_payment'),
                'seller_subscription' => \App\Services\ModuleManager::isEnabled('seller_subscription'),
            ],
            'top_banners' => $topBanners,
            'mega_categories' => $megaCategories,
            'all_mega_categories' => $allMegaCategories,
            'brands' => $brands,
            'footer_pages' => $footerPages,
            'selected_vehicle' => $vehicleBadge,
            'counts' => [
                'cart' => $cartCount,
                'wishlist' => $wishlistCount,
                'compare' => count($compareIds),
                'compare_ids' => $compareIds,
            ],
            'user' => $user ? (new UserResource($user->load(['shop', 'customerGroup'])))->resolve() : null,
            'admin_theme' => ($user && in_array($user->user_type, ['admin', 'staff'], true))
                ? [
                    'accent' => (string) get_setting('admin_accent_color', '#D9F24B'),
                    'sidebar_color' => (string) get_setting('admin_sidebar_color', '#17171C'),
                    'style' => (string) get_setting('admin_theme_style', 'light'),
                    'glass_alpha' => (float) get_setting('admin_glass_alpha', '0.62'),
                    'page_bg_color' => (string) (get_setting('admin_page_bg_color', '') ?? ''),
                ]
                : null,
            'impersonation' => ($user && Session::get('impersonator_admin_id') && (int) $user->id !== (int) Session::get('impersonator_admin_id'))
                ? [
                    'active' => true,
                    'admin_id' => (int) Session::get('impersonator_admin_id'),
                    'admin_name' => (string) Session::get('impersonator_admin_name', 'Admin'),
                ]
                : ['active' => false],
            'translations' => (object) $translations,
            'translation_overrides' => $translationOverrides,
            'default_language' => $defaultLanguage,
        ], 'Bootstrap data retrieved successfully');
    }

    private function localizedPopupTitle(string $title, string $locale): string
    {
        $suffix = $locale === 'sa' ? 'ar' : $locale;
        $stored = \Illuminate\Support\Facades\DB::table('business_settings')
            ->where('type', 'website_popup_title_' . $suffix)->value('value');
        return $stored !== null && $stored !== ''
            ? (string) $stored
            : \App\Services\ContentTranslations::localizedText($title, $locale);
    }

    public function setLocale(Request $request)
    {
        $validated = $request->validate([
            'locale' => ['required', 'string', 'max:10'],
        ]);

        $language = Language::where('code', \App\Services\Localization::normalize($validated['locale']))->where('status', 1)->first();
        if (!$language) {
            return $this->errorResponse(translate('Unsupported language.'), 422);
        }

        Session::put('locale', $language->code);
        App::setLocale($language->code);

        return $this->successResponse([
            'code' => $language->code,
            'name' => $language->name,
            'rtl' => (bool) $language->rtl,
        ], 'Language updated');
    }

    public function setCurrency(Request $request)
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:10'],
        ]);

        $currency = Currency::where('code', strtoupper($validated['code']))->where('status', 1)->first();
        if (!$currency) {
            return $this->errorResponse('Unsupported currency.', 422);
        }

        Session::put('currency_code', $currency->code);
        Session::put('currency_symbol', $currency->symbol);
        Session::put('currency_exchange_rate', $currency->exchange_rate);

        return $this->successResponse([
            'code' => $currency->code,
            'symbol' => $currency->symbol,
            'exchange_rate' => (float) $currency->exchange_rate,
        ], 'Currency updated');
    }
}
