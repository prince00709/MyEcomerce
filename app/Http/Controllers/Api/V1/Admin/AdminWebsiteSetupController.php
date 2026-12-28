<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\BusinessSetting;
use App\Models\Page;
use App\Models\PageTranslation;
use App\Services\CmsHtmlSanitizer;
use App\Services\HomepageService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class AdminWebsiteSetupController extends Controller
{
    use ApiResponseTrait;

    protected function clearWebsiteCaches(): void
    {
        Cache::forget('business_settings');
        Cache::forget('api_v1_footer_pages_en');
        Cache::forget('api_v1_footer_pages_sa');
        Cache::forget('api_v1_footer_pages_ar');
        Cache::forget('api_v1_footer_pages_bd');
        \App\Services\ContentTranslations::forgetSettings();
        HomepageService::clearCache();
    }

    private function preserveTranslations(array $incoming, array $previous): array
    {
        foreach ($incoming as $key => $value) {
            if (is_array($value)) {
                $old = $previous[$key] ?? null;
                if (is_int($key) && isset($value['id'])) {
                    foreach ($previous as $candidate) {
                        if (is_array($candidate) && isset($candidate['id']) && $candidate['id'] == $value['id']) {
                            $old = $candidate;
                            break;
                        }
                    }
                }
                if (is_array($old)) {
                    $incoming[$key] = $this->preserveTranslations($value, $old);
                }
                continue;
            }
            if (is_string($key) && \App\Services\ContentTranslations::isEnglishKey($key)) {
                foreach (['bd', 'sa'] as $lang) {
                    $translatedKey = \App\Services\ContentTranslations::fieldKeys($key)[$lang];
                    if (!array_key_exists($translatedKey, $incoming) && isset($previous[$translatedKey])) {
                        // Keep the translation only while the English source is unchanged.
                        if (($previous[$key] ?? null) === $value) {
                            $incoming[$translatedKey] = $previous[$translatedKey];
                        }
                    }
                }
            }
        }
        return $incoming;
    }

    protected function saveSettingsMap(array $data): void
    {
        foreach ($data as $key => $value) {
            if (is_array($value) && in_array($key, \App\Services\ContentTranslations::JSON_SETTINGS, true)) {
                $raw = BusinessSetting::where('type', $key)->value('value');
                $previous = is_string($raw) ? json_decode($raw, true) : null;
                if (is_array($previous)) {
                    $value = $this->preserveTranslations($value, $previous);
                }
            }
            $stored = is_array($value)
                ? json_encode($value, JSON_UNESCAPED_UNICODE)
                : (is_bool($value) ? ($value ? '1' : '0') : (string) ($value ?? ''));

            BusinessSetting::updateOrCreate(
                ['type' => $key],
                ['value' => $stored]
            );
        }

        $this->clearWebsiteCaches();
    }

    protected function getJsonSetting(string $key, array $default = []): array
    {
        $raw = get_setting($key);
        if (!$raw) {
            return $default;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : $default;
    }

    // -------------------------------------------------------------------------
    // 1. Select Homepage
    // -------------------------------------------------------------------------
    public function getSelectHomepage()
    {
        $selected = get_setting('homepage_select', 'ecomercenext_default');

        return $this->successResponse([
            'homepage_select' => $selected,
            'options' => [
                [
                    'id' => 'metro',
                    'name' => 'Metro — Bento & 3D Showcase',
                    'name_ar' => 'مترو — عرض شبكي وثلاثي الأبعاد',
                    'badge' => 'Active Flagship',
                    'preview_image' => '/images/homepage-templates/home-metro.png',
                    'description' => 'Editorial bento hero, interactive category showcase, 3D product stage, and dynamic multi-vendor storefront grids.',
                    'description_ar' => 'تصميم شبكي عصري مع عرض ثلاثي الأبعاد للمنتجات وأقسام تفاعلية للمتجر متعدد البائعين.',
                ],
                [
                    'id' => 'ecomercenext_default',
                    'name' => 'Commerce Flagship (Default)',
                    'name_ar' => 'واجهة التجارة المتكاملة (الافتراضي)',
                    'badge' => 'Full Marketplace',
                    'preview_image' => '/images/homepage-templates/ecomercenext-default.png',
                    'description' => 'Complete multi-vendor storefront with split editorial hero, instant smart search, flash deals, top brands, and wholesale CTA.',
                    'description_ar' => 'تصميم متكامل لمتجر متعدد البائعين مع بحث ذكي فوري وعروض سريعة وأشهر الماركات.',
                ],
                [
                    'id' => 'ecomercenext_motion',
                    'name' => 'Kinetic Studio — Motion Pro',
                    'name_ar' => 'استوديو الحركة — موشن برو',
                    'badge' => 'Motion Pro',
                    'preview_image' => '/images/homepage-templates/ltr/ecomercenext-motion.png',
                    'description' => 'Cinematic video/image hero showcase with scroll-linked progress, tabbed product collections, brand marquee, and smooth Framer Motion transitions.',
                    'description_ar' => 'عرض حديث بتأثيرات حركة سلسة وهيرو فيديو أو صورة وتبويبات منتجات وشريط ماركات.',
                ],
                [
                    'id' => 'napa_pro',
                    'name' => 'Royal Commerce Pro — Navy & Gold',
                    'name_ar' => 'رويال كوميرس برو — الأزرق والذهبي',
                    'badge' => 'Department Store',
                    'preview_image' => '/images/homepage-templates/ltr/napa-pro.png',
                    'description' => 'High-contrast department marketplace in Royal Navy & Gold with quick department finder, 5-column Shop by Department directory, and promo strip.',
                    'description_ar' => 'متجر أقسام عالي التباين بالأزرق الملكي والذهبي مع دليل أقسام من 5 أعمدة وشريط عروض.',
                ],
                [
                    'id' => 'classic',
                    'name' => 'Classic Retail',
                    'name_ar' => 'كلاسيك ريتيل',
                    'badge' => 'Balanced',
                    'preview_image' => '/images/homepage-templates/home-classic.png',
                    'description' => 'Timeless e-commerce storefront with prominent hero slider, buyer-protection strip, category cards, and balanced product grids.',
                    'description_ar' => 'متجر إلكتروني متوازن مع سلايدر رئيسي وشارات ثقة وشبكة منتجات منظمة.',
                ],
                [
                    'id' => 'minima',
                    'name' => 'Minima Editorial',
                    'name_ar' => 'مينيما التحريري',
                    'badge' => 'Minimalist',
                    'preview_image' => '/images/homepage-templates/home-minima.png',
                    'description' => 'Calm luxury editorial layout with generous whitespace, crisp typography, asymmetric lookbook hero, and curated 3-column showcase.',
                    'description_ar' => 'تصميم هادئ وراقٍ بمساحات مريحة وخطوط واضحة وعرض منتقى للمنتجات.',
                ],
                [
                    'id' => 'megamart',
                    'name' => 'Megamart Superstore',
                    'name_ar' => 'ميغامارت سوبرستور',
                    'badge' => 'High Volume',
                    'preview_image' => '/images/homepage-templates/home-megamart.png',
                    'description' => 'High-volume multi-vendor superstore with left department sidebar, center campaign hero, Deal-of-the-Day spotlight, and multi-tier banners.',
                    'description_ar' => 'واجهة سوق شامل مع قائمة أقسام جانبية وصفقة اليوم وبانرات ترويجية متعددة المستويات.',
                ],
                [
                    'id' => 'reclassic',
                    'name' => 'Re-Classic Bold',
                    'name_ar' => 'ري كلاسيك الجريء',
                    'badge' => 'High Contrast',
                    'preview_image' => '/images/homepage-templates/home-reclassic.png',
                    'description' => 'Refreshed classic commerce layout with bold dark hero, instant deal finder panel, vibrant trust bar, and curated multi-vendor drops.',
                    'description_ar' => 'نسخة حديثة وجريئة مع هيرو داكن ولوحة اكتشاف العروض وشريط ثقة بارز.',
                ],
            ],
        ]);
    }

    public function updateSelectHomepage(Request $request)
    {
        $validated = $request->validate([
            'homepage_select' => ['required', 'string', 'in:ecomercenext_default,ecomercenext_motion,napa_pro,classic,metro,minima,megamart,reclassic'],
        ]);

        $this->saveSettingsMap([
            'homepage_select' => $validated['homepage_select'],
        ]);

        return $this->successResponse([
            'homepage_select' => $validated['homepage_select'],
        ], translate('Homepage layout updated successfully.'));
    }

    // -------------------------------------------------------------------------
    // 2. Select Header
    // -------------------------------------------------------------------------
    public function getSelectHeader()
    {
        $selected = get_setting('header_element', 'classic');

        return $this->successResponse([
            'header_element' => $selected,
            'options' => [
                [
                    'id' => 'classic',
                    'name' => 'Header 1 - Classic Full',
                    'name_ar' => 'الهيدر 1 - كلاسيك متكامل',
                    'badge' => 'Default',
                    'preview_image' => '/images/header-templates/ltr/header-classic.png',
                    'description' => 'Top announcement bar, brand logo, full-width smart search, account/cart actions, and mega-menu bar.',
                    'description_ar' => 'شريط علوي، الشعار، بحث ذكي عريض، أيقونات الحساب والسلة، وشريط القائمة الضخمة.',
                ],
                [
                    'id' => 'compact',
                    'name' => 'Header 2 - Compact Minimal',
                    'name_ar' => 'الهيدر 2 - مدمج وبسيط',
                    'badge' => 'Streamlined',
                    'preview_image' => '/images/header-templates/ltr/header-compact.png',
                    'description' => 'Single-row sleek header with inline search and navigation links for maximum above-the-fold space.',
                    'description_ar' => 'هيدر أنيق في صف واحد مع بحث مدمج وروابط سريعة لتوفير مساحة أكبر للمحتوى.',
                ],
                [
                    'id' => 'mega_bar',
                    'name' => 'Header 3 — Obsidian Contrast Bar',
                    'name_ar' => 'الهيدر 3 — شريط داكن عالي التباين',
                    'badge' => 'High Contrast',
                    'preview_image' => '/images/header-templates/ltr/header-mega-bar.png',
                    'description' => 'Bold dark-surface navigation bar with crisp accent highlights and direct quick-order & B2B RFQ access.',
                    'description_ar' => 'شريط تنقل داكن بتباين عالٍ ولمسات لونية أنيقة مع روابط سريعة للطلبات.',
                ],
                [
                    'id' => 'split_search',
                    'name' => 'Header 4 — Split Search & Support',
                    'name_ar' => 'الهيدر 4 — بحث مقسم وخط دعم',
                    'badge' => 'Commerce Focus',
                    'preview_image' => '/images/header-templates/ltr/header-split-search.png',
                    'description' => 'Centered smart search bar with customer helpline badge and structured department navigation.',
                    'description_ar' => 'بحث ذكي مركزي مع شارة خط المساعدة وقائمة أقسام منظمة.',
                ],
                [
                    'id' => 'centered_brand',
                    'name' => 'Header 5 — Centered Editorial Brand',
                    'name_ar' => 'الهيدر 5 — شعار مركزي أنيق',
                    'badge' => 'Editorial',
                    'preview_image' => '/images/header-templates/ltr/header-centered-brand.png',
                    'description' => 'Symmetrical boutique layout with centered brand logo, left quick-nav, right account & cart, and centered search & category strip.',
                    'description_ar' => 'تصميم متناسق بشعار مركزي وروابط سريعة يساراً وأيقونات الحساب والسلة يميناً مع شريط بحث وأقسام متمركز.',
                ],
                [
                    'id' => 'glass_floating',
                    'name' => 'Header 6 — Floating Glass Pill Bar',
                    'name_ar' => 'الهيدر 6 — شريط زجاجي عائم',
                    'badge' => 'Modern Glass',
                    'preview_image' => '/images/header-templates/ltr/header-glass-floating.png',
                    'description' => 'Modern floating frosted-glass capsule header inspired by the admin panel aesthetic with pill search and smooth motion.',
                    'description_ar' => 'شريط علوي زجاجي عائم عصري مع بحث دائري وحركات سلسة.',
                ],
                [
                    'id' => 'napa_pro',
                    'name' => 'Header 7 — Royal Navy & Gold Commerce',
                    'name_ar' => 'الهيدر 7 — الأزرق الملكي والذهبي',
                    'badge' => 'Department Pro',
                    'preview_image' => '/images/header-templates/ltr/header-napa-pro.png',
                    'description' => 'Deep Royal Navy (#0B1B7A) header with centered white search bar, gold search CTA, and full-width gold department navigation bar.',
                    'description_ar' => 'هيدر أزرق ملكي مع شريط بحث أبيض مركزي وزر ذهبي وشريط أقسام ذهبي كامل العرض.',
                ],
            ],
        ]);
    }

    public function updateSelectHeader(Request $request)
    {
        $validated = $request->validate([
            'header_element' => ['required', 'string', 'in:classic,compact,mega_bar,split_search,centered_brand,glass_floating,napa_pro'],
        ]);

        $this->saveSettingsMap([
            'header_element' => $validated['header_element'],
        ]);

        try {
            \Illuminate\Support\Facades\Artisan::call('cache:clear');
        } catch (\Throwable $e) {
            // non-blocking
        }

        return $this->successResponse([
            'header_element' => $validated['header_element'],
        ], translate('Header layout updated successfully.'));
    }

    // -------------------------------------------------------------------------
    // 3. Homepage Settings
    // -------------------------------------------------------------------------
    public function getHomepageSettings()
    {
        $defaults = [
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
            'home_meta_title_en' => get_setting('meta_title', 'ecomerceNext — Modern Multi-Vendor Online Marketplace'),
            'home_meta_title_ar' => 'إيكوميرس نكست — متجر إلكتروني حديث متعدد البائعين',
            'home_meta_description_en' => get_setting('meta_description', 'Shop verified electronics, fashion, home & living, beauty, and lifestyle brands with fast delivery and secure checkout.'),
            'home_meta_description_ar' => 'تسوق الإلكترونيات والأزياء والمنزل والجمال من بائعين موثوقين مع توصيل سريع ودفع آمن.',
            'home_slides' => [
                ['image' => '/images/homepage/promo-flash.jpg', 'link' => '/flash-deals', 'title' => 'Flagship Audio, Tech & Flash Drops'],
                ['image' => '/images/homepage/promo-brands.jpg', 'link' => '/brands', 'title' => 'Official Verified Brand Stores'],
                ['image' => '/images/homepage/promo-home.jpg', 'link' => '/categories', 'title' => 'Smart Home, Coffee & Living Essentials'],
            ],
            'todays_deal_large_banner' => '/images/homepage/promo-flash.jpg',
            'todays_deal_small_banner' => '/images/homepage/promo-brands.jpg',
            'todays_deal_bg_color' => '#111111',
            'todays_deal_text_color' => 'light',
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

        $saved = $this->getJsonSetting('website_homepage_settings', []);
        $merged = array_merge($defaults, $saved);
        if (!is_array($merged['metro_showcase'] ?? null)) {
            $merged['metro_showcase'] = $defaults['metro_showcase'];
        } else {
            $merged['metro_showcase'] = array_merge($defaults['metro_showcase'], $merged['metro_showcase']);
        }
        if (!is_array($merged['metro_cinematic'] ?? null)) {
            $merged['metro_cinematic'] = $defaults['metro_cinematic'];
        } else {
            $merged['metro_cinematic'] = array_merge($defaults['metro_cinematic'], $merged['metro_cinematic']);
            if (empty($merged['metro_cinematic']['chapters']) || !is_array($merged['metro_cinematic']['chapters'])) {
                $merged['metro_cinematic']['chapters'] = $defaults['metro_cinematic']['chapters'];
            }
        }
        // Backfill empty starter media slots so admin tabs are immediately rich and actionable
        if (empty($merged['home_slides'])) {
            $merged['home_slides'] = $defaults['home_slides'];
        }
        if (empty($merged['home_banner1_image'])) {
            $merged['home_banner1_image'] = $defaults['home_banner1_image'];
        }
        if (empty($merged['home_banner2_image'])) {
            $merged['home_banner2_image'] = $defaults['home_banner2_image'];
        }
        if (empty($merged['motion_hero_image_url'])) {
            $merged['motion_hero_image_url'] = $defaults['motion_hero_image_url'];
        }
        if (empty($merged['banner_level_1']) && empty($merged['banner_level_2']) && empty($merged['banner_level_3'])) {
            $merged['banner_level_1'] = $defaults['banner_level_1'];
            $merged['banner_level_2'] = $defaults['banner_level_2'];
        }
        $merged['show_vehicle_finder'] = false;

        return $this->successResponse([
            'settings' => $merged,
            'homepage_select' => get_setting('homepage_select', 'metro'),
        ]);
    }

    public function updateHomepageSettings(Request $request)
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.show_hero_slider' => ['boolean'],
            'settings.show_vehicle_finder' => ['nullable', 'boolean'],
            'settings.show_featured_categories' => ['boolean'],
            'settings.show_flash_deals' => ['boolean'],
            'settings.show_best_selling' => ['boolean'],
            'settings.show_new_arrivals' => ['nullable', 'boolean'],
            'settings.show_top_brands' => ['boolean'],
            'settings.show_promo_banners' => ['boolean'],
            'settings.show_b2b_banner' => ['boolean'],
            'settings.show_trust_bar' => ['nullable', 'boolean'],
            'settings.show_testimonials' => ['nullable', 'boolean'],
            'settings.show_newsletter' => ['nullable', 'boolean'],
            'settings.featured_products_limit' => ['integer', 'min:4', 'max:24'],
            'settings.best_selling_limit' => ['integer', 'min:4', 'max:24'],
            'settings.product_grid_density' => ['nullable', 'string', 'in:compact,balanced,editorial'],
            'settings.motion_intensity' => ['nullable', 'string', 'in:subtle,standard,reduced'],
            'settings.home_banner1_image' => ['nullable', 'string', 'max:500'],
            'settings.home_banner1_link' => ['nullable', 'string', 'max:500'],
            'settings.home_banner2_image' => ['nullable', 'string', 'max:500'],
            'settings.home_banner2_link' => ['nullable', 'string', 'max:500'],
            'settings.motion_hero_media_type' => ['nullable', 'string', 'in:video,image'],
            'settings.motion_hero_video_url' => ['nullable', 'string', 'max:500'],
            'settings.motion_hero_image_url' => ['nullable', 'string', 'max:500'],
            'settings.motion_hero_show_search' => ['boolean'],
            'settings.motion_hero_badge' => ['nullable', 'string', 'max:180'],
            'settings.motion_hero_title' => ['nullable', 'string', 'max:255'],
            'settings.motion_hero_subtitle' => ['nullable', 'string', 'max:500'],
            'settings.home_meta_title_en' => ['nullable', 'string', 'max:255'],
            'settings.home_meta_title_ar' => ['nullable', 'string', 'max:255'],
            'settings.home_meta_description_en' => ['nullable', 'string', 'max:500'],
            'settings.home_meta_description_ar' => ['nullable', 'string', 'max:500'],
            'settings.home_slides' => ['nullable', 'array'],
            'settings.home_slides.*.image' => ['nullable', 'string', 'max:500'],
            'settings.home_slides.*.link' => ['nullable', 'string', 'max:500'],
            'settings.home_slides.*.title' => ['nullable', 'string', 'max:200'],
            'settings.todays_deal_large_banner' => ['nullable', 'string', 'max:500'],
            'settings.todays_deal_small_banner' => ['nullable', 'string', 'max:500'],
            'settings.todays_deal_bg_color' => ['nullable', 'string', 'max:32'],
            'settings.todays_deal_text_color' => ['nullable', 'string', 'in:light,dark'],
            'settings.banner_level_1' => ['nullable', 'array', 'max:3'],
            'settings.banner_level_1.*.image' => ['nullable', 'string', 'max:500'],
            'settings.banner_level_1.*.link' => ['nullable', 'string', 'max:500'],
            'settings.banner_level_2' => ['nullable', 'array', 'max:3'],
            'settings.banner_level_2.*.image' => ['nullable', 'string', 'max:500'],
            'settings.banner_level_2.*.link' => ['nullable', 'string', 'max:500'],
            'settings.banner_level_3' => ['nullable', 'array', 'max:3'],
            'settings.banner_level_3.*.image' => ['nullable', 'string', 'max:500'],
            'settings.banner_level_3.*.link' => ['nullable', 'string', 'max:500'],
            'settings.coupon_bg_color' => ['nullable', 'string', 'max:32'],
            'settings.coupon_title' => ['nullable', 'string', 'max:255'],
            'settings.coupon_subtitle' => ['nullable', 'string', 'max:500'],
            'settings.metro_showcase' => ['nullable', 'array'],
            'settings.metro_showcase.enabled' => ['nullable', 'boolean'],
            'settings.metro_showcase.badge' => ['nullable', 'string', 'max:120'],
            'settings.metro_showcase.title' => ['nullable', 'string', 'max:180'],
            'settings.metro_showcase.subtitle' => ['nullable', 'string', 'max:300'],
            'settings.metro_showcase.theme' => ['nullable', 'string', 'in:dark,light'],
            'settings.metro_showcase.source' => ['nullable', 'string', 'in:all,featured,best_selling,new_arrivals'],
            'settings.metro_showcase.limit' => ['nullable', 'integer', 'min:3', 'max:10'],
            'settings.metro_showcase.show_theme_toggle' => ['nullable', 'boolean'],
            'settings.metro_showcase.cta_label' => ['nullable', 'string', 'max:80'],
            'settings.metro_showcase.cta_url' => ['nullable', 'string', 'max:255'],
            'settings.metro_cinematic' => ['nullable', 'array'],
            'settings.metro_cinematic.enabled' => ['nullable', 'boolean'],
            'settings.metro_cinematic.chapters' => ['nullable', 'array', 'max:6'],
            'settings.metro_cinematic.chapters.*.tag' => ['nullable', 'string', 'max:120'],
            'settings.metro_cinematic.chapters.*.title' => ['nullable', 'string', 'max:180'],
            'settings.metro_cinematic.chapters.*.desc' => ['nullable', 'string', 'max:500'],
            'settings.metro_cinematic.chapters.*.cta' => ['nullable', 'string', 'max:80'],
            'settings.metro_cinematic.chapters.*.href' => ['nullable', 'string', 'max:255'],
            'settings.metro_cinematic.chapters.*.image' => ['nullable', 'string', 'max:500'],
            'settings.metro_cinematic.chapters.*.accent' => ['nullable', 'string', 'max:32'],
        ]);

        $settingsToSave = $validated['settings'];
        $settingsToSave['show_vehicle_finder'] = false;

        $this->saveSettingsMap([
            'website_homepage_settings' => $settingsToSave,
        ]);

        return $this->successResponse([
            'settings' => $settingsToSave,
        ], translate('Homepage settings saved successfully.'));
    }

    // -------------------------------------------------------------------------
    // 4. Authentication Layout & Settings
    // -------------------------------------------------------------------------
    public function getAuthLayout()
    {
        $defaultImg = function (string $key, string $fallback): string {
            $val = trim((string) (get_setting($key, '') ?? ''));
            return $val !== '' ? $val : $fallback;
        };

        return $this->successResponse([
            'authentication_layout_select' => get_setting('authentication_layout_select', 'boxed'),
            'images' => [
                'customer_login_page_image' => $defaultImg('customer_login_page_image', '/images/auth/customer-login.jpg'),
                'customer_register_page_image' => $defaultImg('customer_register_page_image', '/images/auth/customer-register.jpg'),
                'seller_login_page_image' => $defaultImg('seller_login_page_image', '/images/auth/seller-login.jpg'),
                'forgot_password_page_image' => $defaultImg('forgot_password_page_image', '/images/auth/forgot-password.jpg'),
            ],
            'options' => [
                [
                    'id' => 'boxed',
                    'name' => 'Authentication Layout 1 - Boxed',
                    'name_ar' => 'تخطيط المصادقة 1 - صندوقي',
                    'description' => 'Centered elevated card with side visual artwork on desktop and clean mobile layout.',
                    'description_ar' => 'بطاقة مركزية أنيقة مع صورة جانبية على سطح المكتب وتجربة سلسة للجوال.',
                ],
                [
                    'id' => 'free',
                    'name' => 'Authentication Layout 2 — Split Showcase',
                    'name_ar' => 'تخطيط المصادقة 2 — منقسم حر',
                    'description' => 'Full-height 50/50 split screen pairing a full-bleed brand artwork canvas with a modern animated sign-in form.',
                    'description_ar' => 'شاشة منقسمة بالكامل تجمع بين صورة بصرية عريضة ونموذج تسجيل الدخول.',
                ],
                [
                    'id' => 'focused',
                    'name' => 'Authentication Layout 3 - Focused',
                    'name_ar' => 'تخطيط المصادقة 3 - مركّز',
                    'description' => 'Distraction-free single-column card with subtle surface backdrop for fastest sign-in.',
                    'description_ar' => 'بطاقة عمود واحد خالية من التشتيت لتسجيل دخول سريع ومباشر.',
                ],
                [
                    'id' => 'glass_panel',
                    'name' => 'Authentication Layout 4 — Liquid Glass Panel',
                    'name_ar' => 'تخطيط المصادقة 4 — لوح زجاجي حديث',
                    'description' => 'Frosted liquid-glass panel floating over ambient artwork and radial lighting for a modern premium sign-in.',
                    'description_ar' => 'لوح زجاجي مصنفر مع إضاءة محيطة وصورة خلفية عصرية لتجربة تسجيل دخول فاخرة.',
                ],
            ],
        ]);
    }

    public function updateAuthLayout(Request $request)
    {
        $validated = $request->validate([
            'authentication_layout_select' => ['required', 'string', 'in:boxed,free,focused,glass_panel'],
            'images' => ['nullable', 'array'],
            'images.customer_login_page_image' => ['nullable', 'string', 'max:500'],
            'images.customer_register_page_image' => ['nullable', 'string', 'max:500'],
            'images.seller_login_page_image' => ['nullable', 'string', 'max:500'],
            'images.forgot_password_page_image' => ['nullable', 'string', 'max:500'],
        ]);

        $map = [
            'authentication_layout_select' => $validated['authentication_layout_select'],
        ];

        foreach (['customer_login_page_image', 'customer_register_page_image', 'seller_login_page_image', 'forgot_password_page_image'] as $imgKey) {
            if (array_key_exists($imgKey, $validated['images'] ?? [])) {
                $map[$imgKey] = $validated['images'][$imgKey] ?? '';
            }
        }

        $this->saveSettingsMap($map);

        return $this->successResponse([
            'authentication_layout_select' => $validated['authentication_layout_select'],
            'images' => $validated['images'] ?? [],
        ], translate('Authentication layout settings saved successfully.'));
    }

    // -------------------------------------------------------------------------
    // 5. Header Settings
    // -------------------------------------------------------------------------
    public function getHeader()
    {
        $defaults = [
            'header_logo' => (string) (get_setting('header_logo', '') ?? ''),
            'show_language_switcher' => (bool) get_setting('show_language_switcher', '1'),
            'show_currency_switcher' => (bool) get_setting('show_currency_switcher', '1'),
            'header_sticky' => (bool) get_setting('header_stikcy', '1'),
            'topbar_banner_enabled' => true,
            'topbar_banner_text_en' => 'Fast nationwide & international shipping on curated marketplace collections',
            'topbar_banner_text_ar' => 'شحن سريع محلي ودولي لمجموعات المتجر المختارة',
            'topbar_banner_link' => '/search',
            'helpline_number' => (string) (get_setting('helpline_number', get_setting('contact_phone', '+880 1700-000000')) ?? '+880 1700-000000'),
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
        ];

        $saved = $this->getJsonSetting('website_header_settings', []);
        $merged = array_merge($defaults, $saved);
        $merged['show_vehicle_selector'] = false;

        return $this->successResponse([
            'settings' => $merged,
            'header_element' => get_setting('header_element', 'classic'),
        ]);
    }

    public function updateHeader(Request $request)
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.header_logo' => ['nullable', 'string', 'max:500'],
            'settings.show_language_switcher' => ['boolean'],
            'settings.show_currency_switcher' => ['boolean'],
            'settings.header_sticky' => ['boolean'],
            'settings.topbar_banner_enabled' => ['boolean'],
            'settings.topbar_banner_text_en' => ['nullable', 'string', 'max:255'],
            'settings.topbar_banner_text_ar' => ['nullable', 'string', 'max:255'],
            'settings.topbar_banner_link' => ['nullable', 'string', 'max:500'],
            'settings.helpline_number' => ['nullable', 'string', 'max:100'],
            'settings.show_wishlist_icon' => ['boolean'],
            'settings.show_compare_icon' => ['boolean'],
            'settings.show_vehicle_selector' => ['nullable', 'boolean'],
            'settings.search_placeholder' => ['nullable', 'string', 'max:160'],
            'settings.popular_searches' => ['nullable', 'array', 'max:10'],
            'settings.popular_searches.*' => ['string', 'max:60'],
            'settings.header_bg_color' => ['nullable', 'string', 'max:32'],
            'settings.header_text_color' => ['nullable', 'string', 'max:32'],
            'settings.header_accent_color' => ['nullable', 'string', 'max:32'],
            'settings.topbar_bg_color' => ['nullable', 'string', 'max:32'],
            'settings.topbar_text_color' => ['nullable', 'string', 'max:32'],
        ]);

        $s = $validated['settings'];
        $s['show_vehicle_selector'] = false;
        $this->saveSettingsMap([
            'website_header_settings' => $s,
            'header_logo' => $s['header_logo'] ?? '',
            'show_language_switcher' => !empty($s['show_language_switcher']) ? '1' : '0',
            'show_currency_switcher' => !empty($s['show_currency_switcher']) ? '1' : '0',
            'header_stikcy' => !empty($s['header_sticky']) ? '1' : '0',
            'helpline_number' => $s['helpline_number'] ?? '',
        ]);

        return $this->successResponse([
            'settings' => $s,
        ], translate('Header settings saved successfully.'));
    }

    // -------------------------------------------------------------------------
    // 6. Header Menu & Mega Menu Configuration
    // -------------------------------------------------------------------------
    public function getHeaderMenu()
    {
        $defaultMenu = [
            ['id' => 'flash-deals', 'label_en' => 'Flash Deals', 'label_ar' => 'العروض السريعة', 'url' => '/flash-deals', 'badge' => 'Hot', 'new_tab' => false, 'enabled' => true],
            ['id' => 'brands', 'label_en' => 'Brands', 'label_ar' => 'الماركات', 'url' => '/brands', 'badge' => '', 'new_tab' => false, 'enabled' => true],
            ['id' => 'blogs', 'label_en' => 'Blog', 'label_ar' => 'المدونة', 'url' => '/blogs', 'badge' => '', 'new_tab' => false, 'enabled' => false],
            ['id' => 'contact', 'label_en' => 'Contact', 'label_ar' => 'اتصل بنا', 'url' => '/contact-us', 'badge' => '', 'new_tab' => false, 'enabled' => false],
        ];

        $items = array_values(array_filter(
            $this->getJsonSetting('header_menu_items', $defaultMenu),
            fn ($item) => is_array($item) && strtolower((string) ($item['url'] ?? '')) !== '/garages' && strtolower((string) ($item['id'] ?? '')) !== 'garages'
        ));

        $counts = \Illuminate\Support\Facades\DB::table('product_categories')
            ->join('products', 'products.id', '=', 'product_categories.product_id')
            ->where('products.published', 1)
            ->where('products.approved', 1)
            ->select('product_categories.category_id', \Illuminate\Support\Facades\DB::raw('COUNT(DISTINCT product_categories.product_id) as total'))
            ->groupBy('product_categories.category_id')
            ->pluck('total', 'category_id');

        $cats = \App\Models\Category::where('parent_id', 0)
            ->orderByDesc('order_level')
            ->orderBy('id')
            ->with([
                'category_translations',
                'catIcon',
                'bannerImage',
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
            ->get();

        $mapNode = function ($node) use (&$mapNode, $counts) {
            $iconUrl = $node->icon ? uploaded_asset($node->icon) : null;
            $bannerUrl = $node->banner ? uploaded_asset($node->banner) : null;
            $coverUrl = !empty($node->cover_image) ? uploaded_asset($node->cover_image) : null;
            $bestImage = $iconUrl ?: ($bannerUrl ?: $coverUrl);
            $children = $node->relationLoaded('childrenCategories')
                ? $node->childrenCategories->map(fn ($ch) => $mapNode($ch))->values()->all()
                : [];

            return [
                'id' => (int) $node->id,
                'name' => $node->getTranslation('name'),
                'slug' => $node->slug,
                'icon' => $bestImage,
                'banner' => $bannerUrl,
                'cover_image' => $coverUrl,
                'products_count' => (int) ($counts[$node->id] ?? 0),
                'children_count' => count($children),
                'children' => $children,
            ];
        };

        $categories = $cats->map(fn ($c) => $mapNode($c))->values();

        $defaultConfig = [
            'visible_category_ids' => $cats->where('featured', 1)->pluck('id')->map(fn ($id) => (int) $id)->values()->all()
                ?: $categories->pluck('id')->values()->all(),
            'mega_menu_disabled_category_ids' => [],
            'hidden_subcategory_ids' => [],
            'subcategory_order' => (object) [],
            'show_all_categories' => true,
            'show_shop_by_brand' => true,
            'show_quick_order' => true,
            'show_rfq' => true,
            'show_select_vehicle' => false,
            'show_custom_links' => true,
        ];

        $savedConfig = $this->getJsonSetting('header_mega_menu_config', []);
        $config = array_merge($defaultConfig, is_array($savedConfig) ? $savedConfig : []);
        $config['show_select_vehicle'] = false;

        $pages = Page::orderBy('id')
            ->get(['id', 'title', 'slug'])
            ->map(fn ($p) => [
                'id' => (int) $p->id,
                'title' => $p->getTranslation('title') ?: $p->title,
                'slug' => $p->slug,
            ])
            ->values();

        return $this->successResponse([
            'items' => array_values($items),
            'config' => $config,
            'categories' => $categories,
            'pages' => $pages,
        ]);
    }

    public function updateHeaderMenu(Request $request)
    {
        $validated = $request->validate([
            'items' => ['required', 'array'],
            'items.*.id' => ['required', 'string', 'max:64'],
            'items.*.label_en' => ['required', 'string', 'max:100'],
            'items.*.label_ar' => ['nullable', 'string', 'max:100'],
            'items.*.url' => ['required', 'string', 'max:500'],
            'items.*.badge' => ['nullable', 'string', 'max:32'],
            'items.*.new_tab' => ['boolean'],
            'items.*.enabled' => ['boolean'],
            'config' => ['nullable', 'array'],
            'config.visible_category_ids' => ['nullable', 'array'],
            'config.visible_category_ids.*' => ['integer'],
            'config.mega_menu_disabled_category_ids' => ['nullable', 'array'],
            'config.mega_menu_disabled_category_ids.*' => ['integer'],
            'config.hidden_subcategory_ids' => ['nullable', 'array'],
            'config.hidden_subcategory_ids.*' => ['integer'],
            'config.subcategory_order' => ['nullable', 'array'],
            'config.show_all_categories' => ['boolean'],
            'config.show_shop_by_brand' => ['boolean'],
            'config.show_quick_order' => ['boolean'],
            'config.show_rfq' => ['boolean'],
            'config.show_select_vehicle' => ['boolean'],
            'config.show_custom_links' => ['boolean'],
        ]);

        $toSave = [
            'header_menu_items' => array_values($validated['items']),
        ];

        if (isset($validated['config'])) {
            $subOrderClean = [];
            foreach (($validated['config']['subcategory_order'] ?? []) as $parentId => $childIds) {
                if (is_array($childIds)) {
                    $subOrderClean[(string) $parentId] = array_values(array_map('intval', $childIds));
                }
            }
            $toSave['header_mega_menu_config'] = [
                'visible_category_ids' => array_values(array_map('intval', $validated['config']['visible_category_ids'] ?? [])),
                'mega_menu_disabled_category_ids' => array_values(array_map('intval', $validated['config']['mega_menu_disabled_category_ids'] ?? [])),
                'hidden_subcategory_ids' => array_values(array_map('intval', $validated['config']['hidden_subcategory_ids'] ?? [])),
                'subcategory_order' => $subOrderClean,
                'show_all_categories' => (bool) ($validated['config']['show_all_categories'] ?? true),
                'show_shop_by_brand' => (bool) ($validated['config']['show_shop_by_brand'] ?? true),
                'show_quick_order' => (bool) ($validated['config']['show_quick_order'] ?? true),
                'show_rfq' => (bool) ($validated['config']['show_rfq'] ?? true),
                'show_select_vehicle' => (bool) ($validated['config']['show_select_vehicle'] ?? true),
                'show_custom_links' => (bool) ($validated['config']['show_custom_links'] ?? true),
            ];
        }

        $this->saveSettingsMap($toSave);
        foreach (['en', 'bd', 'sa', 'ar'] as $loc) {
            Cache::forget('api_v1_mega_categories_v4_' . $loc);
            Cache::forget('api_v1_mega_categories_v5_' . $loc);
        }

        return $this->successResponse([
            'items' => array_values($validated['items']),
            'config' => $toSave['header_mega_menu_config'] ?? null,
        ], translate('Header menu saved successfully.'));
    }

    // -------------------------------------------------------------------------
    // 7. Footer Settings
    // -------------------------------------------------------------------------
    public function getFooter()
    {
        $defaults = [
            'footer_logo' => get_setting('footer_logo', ''),
            'about_en' => 'ecomerceNext is a modern multi-vendor online marketplace connecting shoppers with verified electronics, fashion, home & living, beauty, and lifestyle brands.',
            'about_ar' => 'إيكوميرس نكست هو متجر إلكتروني حديث متعدد البائعين يجمع أبرز العلامات التجارية في الإلكترونيات والأزياء والمنزل والجمال مع شحن سريع ودفع آمن.',
            'contact_address' => get_setting('contact_address', 'House 42, Road 11, Banani, Dhaka 1213, Bangladesh'),
            'contact_phone' => get_setting('contact_phone', '+880 1700-000000'),
            'contact_email' => get_setting('contact_email', 'support@ecomercenext.com'),
            'cr_number' => '',
            'vat_number' => '',
            'widget_one_title_en' => 'Quick Links',
            'widget_one_title_ar' => 'روابط سريعة',
            'widget_one_links' => [
                ['label_en' => 'Track Your Order', 'label_ar' => 'تتبع طلبك', 'url' => '/track-your-order'],
                ['label_en' => 'Request a Quote (RFQ)', 'label_ar' => 'طلب تسعير RFQ', 'url' => '/rfq'],
                ['label_en' => 'Become a Seller', 'label_ar' => 'انضم كبائع', 'url' => '/seller/register'],
                ['label_en' => 'Contact Us', 'label_ar' => 'تواصل معنا', 'url' => '/contact-us'],
            ],
            'show_social_links' => true,
            'facebook_link' => get_setting('facebook_link', ''),
            'twitter_link' => get_setting('twitter_link', ''),
            'instagram_link' => get_setting('instagram_link', ''),
            'youtube_link' => get_setting('youtube_link', ''),
            'linkedin_link' => get_setting('linkedin_link', ''),
            'show_newsletter' => true,
            'copyright_text' => get_setting('frontend_copyright_text', '© ecomerceNext. All rights reserved.'),
            'footer_template' => 'classic_dark',
            'footer_bg_color' => '#111111',
            'footer_text_color' => '#CBD5E1',
            'footer_heading_color' => '#FFFFFF',
            'footer_accent_color' => '#0B1B7A',
        ];

        $saved = $this->getJsonSetting('website_footer_settings', []);
        $cmsPages = Page::with('page_translations')
            ->orderByRaw("CASE WHEN type = 'home_page' THEN 0 WHEN type != 'custom_page' THEN 1 ELSE 2 END")
            ->orderBy('id')
            ->get()
            ->map(function (Page $p) {
                $ar = $p->page_translations->firstWhere('lang', 'sa') ?: $p->page_translations->firstWhere('lang', 'ar');
                return [
                    'id' => (int) $p->id,
                    'type' => $p->type,
                    'title' => $p->title,
                    'title_ar' => $ar?->title ?: $p->title,
                    'slug' => $p->slug,
                ];
            })
            ->values();

        return $this->successResponse([
            'settings' => array_merge($defaults, $saved),
            'pages' => $cmsPages,
            'templates' => [
                [
                    'id' => 'classic_dark',
                    'name' => 'Footer 1 — Obsidian Marketplace',
                    'name_ar' => 'تذييل 1 — المتجر الداكن الكلاسيكي',
                    'badge' => 'Default',
                    'description' => 'Refined 4-column dark commerce footer with brand overview, department links, customer policies, and support details.',
                    'description_ar' => 'تذييل داكن أنيق من 4 أعمدة يضم نبذة المتجر والأقسام وسياسات العملاء وبيانات التواصل.',
                ],
                [
                    'id' => 'modern_newsletter',
                    'name' => 'Footer 2 — Newsletter Spotlight',
                    'name_ar' => 'تذييل 2 — شريط النشرة البريدية',
                    'badge' => 'High Conversion',
                    'description' => 'Interactive newsletter subscription showcase above a crisp multi-column storefront directory.',
                    'description_ar' => 'شريط اشتراك تفاعلي في الأعلى متبوع بأعمدة منظمة للروابط والتواصل.',
                ],
                [
                    'id' => 'compact_minimal',
                    'name' => 'Footer 3 — Compact Minimal',
                    'name_ar' => 'تذييل 3 — مدمج وبسيط',
                    'badge' => 'Clean',
                    'description' => 'Streamlined single-band modern footer with logo, inline navigation links, payment badges, and copyright.',
                    'description_ar' => 'تذييل مدمج من صف واحد للشعار والروابط السريعة ووسائل الدفع وحقوق النشر.',
                ],
                [
                    'id' => 'enterprise_b2b',
                    'name' => 'Footer 4 — Wholesale & Support Hub',
                    'name_ar' => 'تذييل 4 — مركز الجملة والدعم',
                    'badge' => 'Commerce Pro',
                    'description' => 'Highlights a dedicated Customer & Wholesale Support card alongside full category and policy links.',
                    'description_ar' => 'يبرز بطاقة دعم العملاء والأعمال بجانب جميع الروابط والأقسام والسياسات.',
                ],
                [
                    'id' => 'napa_pro',
                    'name' => 'Footer 5 — Royal Navy & Gold Light',
                    'name_ar' => 'تذييل 5 — الأزرق الملكي والذهبي الفاتح',
                    'badge' => 'Light • Navy & Gold',
                    'description' => 'Warm Gold (#F6BE13) newsletter band above a crisp white 5-column directory with Royal Navy (#0B1B7A) headings.',
                    'description_ar' => 'شريط اشتراك ذهبي بارز فوق تذييل أبيض منظم بعناوين زرقاء ملكية.',
                ],
                [
                    'id' => 'glass',
                    'name' => 'Footer 6 — Liquid Glass Studio',
                    'name_ar' => 'تذييل 6 — زجاجي شفاف عصري',
                    'badge' => 'Glass • Modern',
                    'description' => 'Frosted translucent liquid-glass footer with ambient radial lighting, centered mobile layout, and crisp glass cards.',
                    'description_ar' => 'تذييل زجاجي مصنفر مع إضاءة محيطة وتنسيق متمركز للجوال وبطاقات زجاجية أنيقة.',
                ],
            ],
        ]);
    }

    public function updateFooter(Request $request)
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.footer_logo' => ['nullable', 'string', 'max:500'],
            'settings.about_en' => ['nullable', 'string', 'max:1000'],
            'settings.about_ar' => ['nullable', 'string', 'max:1000'],
            'settings.contact_address' => ['nullable', 'string', 'max:500'],
            'settings.contact_phone' => ['nullable', 'string', 'max:100'],
            'settings.contact_email' => ['nullable', 'string', 'max:150'],
            'settings.cr_number' => ['nullable', 'string', 'max:64'],
            'settings.vat_number' => ['nullable', 'string', 'max:64'],
            'settings.widget_one_title_en' => ['nullable', 'string', 'max:120'],
            'settings.widget_one_title_ar' => ['nullable', 'string', 'max:120'],
            'settings.widget_one_links' => ['nullable', 'array'],
            'settings.show_social_links' => ['boolean'],
            'settings.facebook_link' => ['nullable', 'string', 'max:500'],
            'settings.twitter_link' => ['nullable', 'string', 'max:500'],
            'settings.instagram_link' => ['nullable', 'string', 'max:500'],
            'settings.youtube_link' => ['nullable', 'string', 'max:500'],
            'settings.linkedin_link' => ['nullable', 'string', 'max:500'],
            'settings.show_newsletter' => ['boolean'],
            'settings.copyright_text' => ['nullable', 'string', 'max:500'],
            'settings.footer_template' => ['nullable', 'string', 'in:classic_dark,modern_newsletter,compact_minimal,enterprise_b2b,napa_pro,glass'],
            'settings.footer_bg_color' => ['nullable', 'string', 'max:32'],
            'settings.footer_text_color' => ['nullable', 'string', 'max:32'],
            'settings.footer_heading_color' => ['nullable', 'string', 'max:32'],
            'settings.footer_accent_color' => ['nullable', 'string', 'max:32'],
        ]);

        $s = $validated['settings'];
        $this->saveSettingsMap([
            'website_footer_settings' => $s,
            'footer_logo' => $s['footer_logo'] ?? '',
            'contact_address' => $s['contact_address'] ?? '',
            'contact_phone' => $s['contact_phone'] ?? '',
            'contact_email' => $s['contact_email'] ?? '',
            'facebook_link' => $s['facebook_link'] ?? '',
            'twitter_link' => $s['twitter_link'] ?? '',
            'instagram_link' => $s['instagram_link'] ?? '',
            'youtube_link' => $s['youtube_link'] ?? '',
            'linkedin_link' => $s['linkedin_link'] ?? '',
            'frontend_copyright_text' => $s['copyright_text'] ?? '',
        ]);

        return $this->successResponse([
            'settings' => $s,
        ], translate('Footer settings saved successfully.'));
    }

    // -------------------------------------------------------------------------
    // 8. Appearance Settings
    // -------------------------------------------------------------------------
    public function getAppearance()
    {
        $savedExtra = $this->getJsonSetting('website_appearance_extra', []);

        return $this->successResponse([
            'settings' => array_merge([
                'website_name' => (string) (get_setting('website_name', 'ecomerceNext') ?? 'ecomerceNext'),
                'site_motto' => (string) (get_setting('site_motto', 'Modern Multi-Vendor Online Marketplace') ?? ''),
                'site_icon' => (string) (get_setting('site_icon', '') ?: '/images/ecomercenext-logo.png'),
                'system_logo_white' => (string) (get_setting('system_logo_white', '') ?: '/images/ecomercenext-logo-white.png'),
                'system_logo_black' => (string) (get_setting('system_logo_black', '') ?: '/images/ecomercenext-logo.png'),
                'uploaded_image_format' => (string) (get_setting('uploaded_image_format', 'default') ?? 'default'),
                'base_color' => (string) (get_setting('base_color', '#E31824') ?? '#E31824'),
                'base_hov_color' => (string) (get_setting('base_hov_color', '#B9121C') ?? '#B9121C'),
                'secondary_base_color' => (string) (get_setting('secondary_base_color', '#111111') ?? '#111111'),
                'secondary_base_hov_color' => (string) (get_setting('secondary_base_hov_color', '#262626') ?? '#262626'),
                'flash_deal_banner' => (string) (get_setting('flash_deal_banner', '') ?? ''),
                'flash_deal_banner_small' => (string) (get_setting('flash_deal_banner_small', '') ?? ''),
                'use_image_watermark' => (bool) get_setting('use_image_watermark', '0'),
                'image_watermark_type' => (string) (get_setting('image_watermark_type', 'text') ?? 'text'),
                'watermark_image' => (string) (get_setting('watermark_image', '') ?? ''),
                'watermark_text' => (string) (get_setting('watermark_text') ?: get_setting('website_name', 'ecomerceNext')),
                'watermark_text_size' => (int) get_setting('watermark_text_size', 20),
                'watermark_text_color' => (string) (get_setting('watermark_text_color', '#FFFFFF') ?? '#FFFFFF'),
                'watermark_position' => (string) (get_setting('watermark_position', 'bottom-right') ?? 'bottom-right'),
                'watermark_opacity' => (int) (get_setting('watermark_opacity', 65) ?? 65),
                'watermark_image_size' => (int) (get_setting('watermark_image_size', 40) ?? 40),
                'meta_title' => (string) (get_setting('meta_title', 'ecomerceNext') ?? ''),
                'meta_description' => (string) (get_setting('meta_description', '') ?? ''),
                'meta_keywords' => (string) (get_setting('meta_keywords', '') ?? ''),
                'meta_image' => (string) (get_setting('meta_image', '') ?? ''),
                'show_cookies_agreement' => (bool) get_setting('show_cookies_agreement', '0'),
                'cookies_agreement_text' => (string) (get_setting('cookies_agreement_text', 'We use cookies to improve your browsing experience, remember cart preferences, and personalize storefront recommendations.') ?? ''),
                'show_website_popup' => (bool) get_setting('show_website_popup', '0'),
                'website_popup_title' => 'Welcome to ecomerceNext',
                'website_popup_content' => (string) (get_setting('website_popup_content', 'Sign up for early access to flash deals, new brand arrivals, and wholesale pricing.') ?? ''),
                'custom_css' => '',
                'add_to_cart_style' => '3d-raised',
                'add_to_cart_color' => '#C9321F',
                'add_to_cart_text_color' => '#FFFFFF',
                'add_to_cart_radius' => 'rounded',
                'add_to_cart_size' => 'md',
                'header_script' => (string) (get_setting('header_script', '') ?? ''),
                'footer_script' => (string) (get_setting('footer_script', '') ?? ''),
            ], $savedExtra),
            'image_previews' => $this->appearanceImagePreviews(array_merge([
                'site_icon' => (string) (get_setting('site_icon', '') ?: '/images/ecomercenext-logo.png'),
                'system_logo_white' => (string) (get_setting('system_logo_white', '') ?: '/images/ecomercenext-logo-white.png'),
                'system_logo_black' => (string) (get_setting('system_logo_black', '') ?: '/images/ecomercenext-logo.png'),
                'flash_deal_banner' => (string) (get_setting('flash_deal_banner', '') ?? ''),
                'flash_deal_banner_small' => (string) (get_setting('flash_deal_banner_small', '') ?? ''),
                'watermark_image' => (string) (get_setting('watermark_image', '') ?? ''),
                'meta_image' => (string) (get_setting('meta_image', '') ?? ''),
            ], $savedExtra)),
        ]);
    }

    /**
     * @param  array<string, mixed>  $settings
     * @return array<string, string>
     */
    protected function appearanceImagePreviews(array $settings): array
    {
        $keys = [
            'site_icon',
            'system_logo_white',
            'system_logo_black',
            'flash_deal_banner',
            'flash_deal_banner_small',
            'watermark_image',
            'meta_image',
        ];
        $previews = [];
        foreach ($keys as $key) {
            $previews[$key] = $this->resolveAppearanceImageUrl($settings[$key] ?? '');
        }

        return $previews;
    }

    protected function resolveAppearanceImageUrl(mixed $value): string
    {
        $value = is_string($value) || is_numeric($value) ? trim((string) $value) : '';
        if ($value === '') {
            return '';
        }
        if (ctype_digit($value)) {
            return (string) uploaded_asset($value);
        }

        return $value;
    }

    public function updateAppearance(Request $request)
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.website_name' => ['required', 'string', 'max:255'],
            'settings.site_motto' => ['nullable', 'string', 'max:255'],
            'settings.site_icon' => ['nullable', 'string', 'max:500'],
            'settings.system_logo_white' => ['nullable', 'string', 'max:500'],
            'settings.system_logo_black' => ['nullable', 'string', 'max:500'],
            'settings.uploaded_image_format' => ['nullable', 'string', 'in:default,png,jpg,webp'],
            'settings.base_color' => ['required', 'string', 'max:20'],
            'settings.base_hov_color' => ['required', 'string', 'max:20'],
            'settings.secondary_base_color' => ['required', 'string', 'max:20'],
            'settings.secondary_base_hov_color' => ['nullable', 'string', 'max:20'],
            'settings.flash_deal_banner' => ['nullable', 'string', 'max:500'],
            'settings.flash_deal_banner_small' => ['nullable', 'string', 'max:500'],
            'settings.use_image_watermark' => ['boolean'],
            'settings.image_watermark_type' => ['nullable', 'string', 'in:image,text'],
            'settings.watermark_image' => ['nullable', 'string', 'max:500'],
            'settings.watermark_text' => ['nullable', 'string', 'max:100'],
            'settings.watermark_text_size' => ['nullable', 'integer', 'min:8', 'max:72'],
            'settings.watermark_text_color' => ['nullable', 'string', 'max:20'],
            'settings.watermark_position' => ['nullable', 'string', 'in:top-left,top-center,top-right,bottom-left,bottom-center,bottom-right,center'],
            'settings.watermark_opacity' => ['nullable', 'integer', 'min:0', 'max:100'],
            'settings.watermark_image_size' => ['nullable', 'integer', 'min:5', 'max:100'],
            'settings.meta_title' => ['nullable', 'string', 'max:255'],
            'settings.meta_description' => ['nullable', 'string', 'max:500'],
            'settings.meta_keywords' => ['nullable', 'string', 'max:500'],
            'settings.meta_image' => ['nullable', 'string', 'max:500'],
            'settings.show_cookies_agreement' => ['boolean'],
            'settings.cookies_agreement_text' => ['nullable', 'string', 'max:1000'],
            'settings.show_website_popup' => ['boolean'],
            'settings.website_popup_title' => ['nullable', 'string', 'max:255'],
            'settings.website_popup_content' => ['nullable', 'string', 'max:1500'],
            'settings.custom_css' => ['nullable', 'string', 'max:10000'],
            'settings.add_to_cart_style' => ['nullable', 'string', 'in:3d-raised,glass-pill,neon-gradient,minimal-outline,dark-luxury'],
            'settings.add_to_cart_color' => ['nullable', 'string', 'max:20'],
            'settings.add_to_cart_text_color' => ['nullable', 'string', 'max:20'],
            'settings.add_to_cart_radius' => ['nullable', 'string', 'in:rounded,pill,sharp'],
            'settings.add_to_cart_size' => ['nullable', 'string', 'in:sm,md,lg'],
            'settings.header_script' => ['nullable', 'string', 'max:10000'],
            'settings.footer_script' => ['nullable', 'string', 'max:10000'],
        ]);

        $s = $validated['settings'];
        $this->saveSettingsMap([
            'website_name' => $s['website_name'],
            'site_motto' => $s['site_motto'] ?? '',
            'site_icon' => $s['site_icon'] ?? '',
            'system_logo_white' => $s['system_logo_white'] ?? '',
            'system_logo_black' => $s['system_logo_black'] ?? '',
            'uploaded_image_format' => $s['uploaded_image_format'] ?? 'default',
            'base_color' => $s['base_color'],
            'base_hov_color' => $s['base_hov_color'],
            'secondary_base_color' => $s['secondary_base_color'],
            'secondary_base_hov_color' => $s['secondary_base_hov_color'] ?? '#262626',
            'flash_deal_banner' => $s['flash_deal_banner'] ?? '',
            'flash_deal_banner_small' => $s['flash_deal_banner_small'] ?? '',
            'use_image_watermark' => !empty($s['use_image_watermark']) ? '1' : '0',
            'image_watermark_type' => $s['image_watermark_type'] ?? 'text',
            'watermark_image' => $s['watermark_image'] ?? '',
            'watermark_text' => $s['watermark_text'] ?? (get_setting('website_name', 'ecomerceNext')),
            'watermark_text_size' => (string) ($s['watermark_text_size'] ?? 20),
            'watermark_text_color' => $s['watermark_text_color'] ?? '#FFFFFF',
            'watermark_position' => $s['watermark_position'] ?? 'bottom-right',
            'watermark_opacity' => (string) ($s['watermark_opacity'] ?? 65),
            'watermark_image_size' => (string) ($s['watermark_image_size'] ?? 40),
            'meta_title' => $s['meta_title'] ?? '',
            'meta_description' => $s['meta_description'] ?? '',
            'meta_keywords' => $s['meta_keywords'] ?? '',
            'meta_image' => $s['meta_image'] ?? '',
            'show_cookies_agreement' => !empty($s['show_cookies_agreement']) ? '1' : '0',
            'cookies_agreement_text' => $s['cookies_agreement_text'] ?? '',
            'show_website_popup' => !empty($s['show_website_popup']) ? '1' : '0',
            'website_popup_content' => $s['website_popup_content'] ?? '',
            'header_script' => $s['header_script'] ?? '',
            'footer_script' => $s['footer_script'] ?? '',
            'website_appearance_extra' => [
                'website_popup_title' => $s['website_popup_title'] ?? '',
                'custom_css' => $s['custom_css'] ?? '',
                'add_to_cart_style' => $s['add_to_cart_style'] ?? '3d-raised',
                'add_to_cart_color' => $s['add_to_cart_color'] ?? '#C9321F',
                'add_to_cart_text_color' => $s['add_to_cart_text_color'] ?? '#FFFFFF',
                'add_to_cart_radius' => $s['add_to_cart_radius'] ?? 'rounded',
                'add_to_cart_size' => $s['add_to_cart_size'] ?? 'md',
            ],
        ]);

        return $this->successResponse([
            'settings' => $s,
        ], translate('Appearance settings saved successfully.'));
    }

    // -------------------------------------------------------------------------
    // 9. Pages CRUD
    // -------------------------------------------------------------------------
    public function getPages()
    {
        $pages = Page::with('page_translations')
            ->orderByRaw("CASE WHEN type = 'home_page' THEN 0 WHEN type != 'custom_page' THEN 1 ELSE 2 END")
            ->orderBy('id')
            ->get()
            ->map(function (Page $page) {
                $ar = $page->page_translations->firstWhere('lang', 'sa')
                    ?: $page->page_translations->firstWhere('lang', 'ar');
                $bd = $page->page_translations->firstWhere('lang', 'bd');

                $styleConfig = null;
                if (!empty($page->style_config)) {
                    $decoded = is_string($page->style_config) ? json_decode($page->style_config, true) : $page->style_config;
                    if (is_array($decoded)) {
                        $styleConfig = $decoded;
                    }
                }
                $draftPayload = null;
                if (!empty($page->draft_payload)) {
                    $decodedDraft = is_string($page->draft_payload) ? json_decode($page->draft_payload, true) : $page->draft_payload;
                    if (is_array($decodedDraft)) {
                        $draftPayload = $decodedDraft;
                    }
                }

                return [
                    'id' => $page->id,
                    'type' => $page->type,
                    'title' => $page->title,
                    'title_ar' => $ar?->title ?? '',
                    'title_bd' => $bd?->title ?? '',
                    'slug' => $page->slug,
                    'content' => $page->content ?? '',
                    'content_ar' => $ar?->content ?? '',
                    'content_bd' => $bd?->content ?? '',
                    'meta_title' => $page->meta_title ?? '',
                    'meta_description' => $page->meta_description ?? '',
                    'keywords' => $page->keywords ?? '',
                    'meta_image' => $page->meta_image ?? '',
                    'meta_image_url' => resolve_media_setting_url($page->meta_image),
                    'style_config' => $styleConfig,
                    'status' => $page->status ?? 'published',
                    'draft_payload' => $draftPayload,
                    'has_original_backup' => !empty($page->original_html_backup),
                    'is_system' => $page->type !== 'custom_page',
                    'updated_at' => $page->updated_at,
                ];
            })->values();

        return $this->successResponse([
            'pages' => $pages,
        ]);
    }

    public function storePage(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'title_ar' => ['nullable', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255'],
            'content' => ['nullable', 'string'],
            'content_ar' => ['nullable', 'string'],
            'title_bd' => ['nullable', 'string', 'max:255'],
            'content_bd' => ['nullable', 'string'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:500'],
            'keywords' => ['nullable', 'string', 'max:500'],
            'meta_image' => ['nullable', 'string', 'max:500'],
            'style_config' => ['nullable', 'array'],
            'status' => ['nullable', 'string', 'in:published,draft'],
        ]);

        $baseSlug = $validated['slug'] ? Str::slug($validated['slug']) : Str::slug($validated['title']);
        $slug = $baseSlug ?: 'page-' . time();
        $counter = 1;
        while (Page::where('slug', $slug)->exists()) {
            $slug = $baseSlug . '-' . $counter++;
        }

        $cleanContent = CmsHtmlSanitizer::clean($validated['content'] ?? '');
        $cleanContentAr = CmsHtmlSanitizer::clean($validated['content_ar'] ?? '');

        $page = new Page();
        $page->type = 'custom_page';
        $page->title = $validated['title'];
        $page->slug = $slug;
        $page->content = $cleanContent;
        $page->meta_title = $validated['meta_title'] ?? $validated['title'];
        $page->meta_description = $validated['meta_description'] ?? '';
        $page->keywords = $validated['keywords'] ?? '';
        if (array_key_exists('meta_image', $validated)) {
            $page->meta_image = $validated['meta_image'] ?: null;
        }
        if (array_key_exists('style_config', $validated)) {
            $page->style_config = $validated['style_config'] ? json_encode($validated['style_config']) : null;
        }
        $page->status = $validated['status'] ?? 'published';
        $page->save();

        if (!empty($validated['title_ar']) || $cleanContentAr !== '') {
            PageTranslation::updateOrCreate(
                ['page_id' => $page->id, 'lang' => 'sa'],
                [
                    'title' => $validated['title_ar'] ?: $page->title,
                    'content' => $cleanContentAr ?: $page->content,
                ]
            );
        }

        if (array_key_exists('content_bd', $validated)) {
            $validated['content_bd'] = CmsHtmlSanitizer::clean($validated['content_bd']);
        }
        $this->saveBanglaPage($page, $validated);
        $this->recordPageRevision($page, 'Initial version');
        $this->clearWebsiteCaches();

        return $this->successResponse($page, translate('Page created successfully.'), 201);
    }

    public function updatePage(Request $request, int $id)
    {
        $page = Page::findOrFail($id);

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'title_ar' => ['nullable', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255'],
            'content' => ['nullable', 'string'],
            'content_ar' => ['nullable', 'string'],
            'title_bd' => ['nullable', 'string', 'max:255'],
            'content_bd' => ['nullable', 'string'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:500'],
            'keywords' => ['nullable', 'string', 'max:500'],
            'meta_image' => ['nullable', 'string', 'max:500'],
            'style_config' => ['nullable', 'array'],
            'status' => ['nullable', 'string', 'in:published,draft'],
            'backup_original_html' => ['nullable', 'boolean'],
            'revision_label' => ['nullable', 'string', 'max:140'],
        ]);

        if (!empty($validated['backup_original_html']) && empty($page->original_html_backup)) {
            $page->loadMissing('page_translations');
            $arPrev = $page->page_translations->firstWhere('lang', 'sa') ?: $page->page_translations->firstWhere('lang', 'ar');
            $bdPrev = $page->page_translations->firstWhere('lang', 'bd');
            $page->original_html_backup = json_encode([
                'saved_at' => now()->toIso8601String(),
                'en' => $page->content ?? '',
                'ar' => $arPrev?->content ?? '',
                'bd' => $bdPrev?->content ?? '',
            ]);
        }

        // Snapshot previous published version before overwriting
        $this->recordPageRevision($page, $validated['revision_label'] ?? 'Before update');

        $cleanContent = CmsHtmlSanitizer::clean($validated['content'] ?? '');
        $cleanContentAr = array_key_exists('content_ar', $validated)
            ? CmsHtmlSanitizer::clean($validated['content_ar'])
            : '';

        $page->title = $validated['title'];
        if ($page->type === 'custom_page' && !empty($validated['slug'])) {
            $newSlug = Str::slug($validated['slug']);
            if ($newSlug && !Page::where('slug', $newSlug)->where('id', '!=', $page->id)->exists()) {
                $page->slug = $newSlug;
            }
        }
        $page->content = $cleanContent;
        $page->meta_title = $validated['meta_title'] ?? $page->title;
        $page->meta_description = $validated['meta_description'] ?? '';
        $page->keywords = $validated['keywords'] ?? '';
        if (array_key_exists('meta_image', $validated)) {
            $page->meta_image = $validated['meta_image'] ?: null;
        }
        if (array_key_exists('style_config', $validated)) {
            $page->style_config = $validated['style_config'] ? json_encode($validated['style_config']) : null;
        }
        if (array_key_exists('status', $validated)) {
            $page->status = $validated['status'] ?: 'published';
        }
        $page->draft_payload = null;
        $page->save();

        PageTranslation::where('page_id', $page->id)->where('lang', 'en')->update([
            'title' => $page->title,
            'content' => $page->content ?? '',
        ]);

        if (array_key_exists('title_ar', $validated) || array_key_exists('content_ar', $validated)) {
            PageTranslation::updateOrCreate(
                ['page_id' => $page->id, 'lang' => 'sa'],
                [
                    'title' => $validated['title_ar'] ?: $page->title,
                    'content' => $cleanContentAr ?: $page->content,
                ]
            );
        }

        if (array_key_exists('content_bd', $validated)) {
            $validated['content_bd'] = CmsHtmlSanitizer::clean($validated['content_bd']);
        }
        $this->saveBanglaPage($page, $validated);
        $this->clearWebsiteCaches();

        return $this->successResponse($page, translate('Page updated successfully.'));
    }

    private function saveBanglaPage(Page $page, array $validated): void
    {
        if (!array_key_exists('title_bd', $validated) && !array_key_exists('content_bd', $validated)) {
            return;
        }
        $translation = PageTranslation::firstOrNew(['page_id' => $page->id, 'lang' => 'bd']);
        if (array_key_exists('title_bd', $validated)) {
            $translation->title = (string) ($validated['title_bd'] ?? '');
        } elseif (!$translation->exists) {
            $translation->title = '';
        }
        if (array_key_exists('content_bd', $validated)) {
            $translation->content = (string) ($validated['content_bd'] ?? '');
        } elseif (!$translation->exists) {
            $translation->content = '';
        }
        $translation->save();
    }

    public function savePageDraft(Request $request, int $id)
    {
        $page = Page::findOrFail($id);
        $validated = $request->validate([
            'draft' => ['required', 'array'],
        ]);

        $draft = $validated['draft'];
        foreach (['content', 'content_ar', 'content_bd'] as $field) {
            if (isset($draft[$field]) && is_string($draft[$field])) {
                $draft[$field] = CmsHtmlSanitizer::clean($draft[$field]);
            }
        }
        $draft['saved_at'] = now()->toIso8601String();

        $page->draft_payload = json_encode($draft);
        $page->save();

        return $this->successResponse([
            'saved_at' => $draft['saved_at'],
        ], translate('Draft autosaved.'));
    }

    public function getPageRevisions(int $id)
    {
        $page = Page::findOrFail($id);
        $revisions = \Illuminate\Support\Facades\DB::table('page_revisions')
            ->where('page_id', $page->id)
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(function ($row) {
                $snap = json_decode((string) $row->snapshot, true) ?: [];
                return [
                    'id' => (int) $row->id,
                    'label' => (string) $row->label,
                    'title' => (string) ($snap['title'] ?? ''),
                    'created_at' => $row->created_at,
                ];
            })
            ->values();

        return $this->successResponse([
            'revisions' => $revisions,
            'has_original_backup' => !empty($page->original_html_backup),
        ]);
    }

    public function restorePageRevision(int $id, int $revisionId)
    {
        $page = Page::findOrFail($id);
        $rev = \Illuminate\Support\Facades\DB::table('page_revisions')
            ->where('page_id', $page->id)
            ->where('id', $revisionId)
            ->first();

        if (!$rev) {
            return $this->errorResponse(translate('Revision not found.'), 404);
        }

        $snap = json_decode((string) $rev->snapshot, true);
        if (!is_array($snap)) {
            return $this->errorResponse(translate('Invalid revision snapshot.'), 422);
        }

        $this->recordPageRevision($page, 'Before restore');

        $page->title = (string) ($snap['title'] ?? $page->title);
        $page->content = CmsHtmlSanitizer::clean((string) ($snap['content'] ?? ''));
        $page->meta_title = (string) ($snap['meta_title'] ?? $page->meta_title);
        $page->meta_description = (string) ($snap['meta_description'] ?? $page->meta_description);
        $page->keywords = (string) ($snap['keywords'] ?? $page->keywords);
        if (array_key_exists('meta_image', $snap)) {
            $page->meta_image = $snap['meta_image'] ?: null;
        }
        if (array_key_exists('style_config', $snap)) {
            $page->style_config = $snap['style_config'] ? json_encode($snap['style_config']) : null;
        }
        $page->draft_payload = null;
        $page->save();

        PageTranslation::where('page_id', $page->id)->where('lang', 'en')->update([
            'title' => $page->title,
            'content' => $page->content ?? '',
        ]);

        if (array_key_exists('title_ar', $snap) || array_key_exists('content_ar', $snap)) {
            PageTranslation::updateOrCreate(
                ['page_id' => $page->id, 'lang' => 'sa'],
                [
                    'title' => (string) ($snap['title_ar'] ?? $page->title),
                    'content' => CmsHtmlSanitizer::clean((string) ($snap['content_ar'] ?? '')),
                ]
            );
        }

        if (array_key_exists('title_bd', $snap) || array_key_exists('content_bd', $snap)) {
            $this->saveBanglaPage($page, [
                'title_bd' => (string) ($snap['title_bd'] ?? ''),
                'content_bd' => CmsHtmlSanitizer::clean((string) ($snap['content_bd'] ?? '')),
            ]);
        }

        $this->clearWebsiteCaches();

        return $this->successResponse([
            'restored_revision_id' => (int) $rev->id,
        ], translate('Version restored successfully.'));
    }

    private function recordPageRevision(Page $page, string $label): void
    {
        if (!\Illuminate\Support\Facades\Schema::hasTable('page_revisions')) {
            return;
        }
        $page->loadMissing('page_translations');
        $ar = $page->page_translations->firstWhere('lang', 'sa') ?: $page->page_translations->firstWhere('lang', 'ar');
        $bd = $page->page_translations->firstWhere('lang', 'bd');
        $styleConfig = is_string($page->style_config) ? json_decode($page->style_config, true) : $page->style_config;

        \Illuminate\Support\Facades\DB::table('page_revisions')->insert([
            'page_id' => $page->id,
            'user_id' => auth()->id(),
            'label' => substr($label, 0, 140),
            'snapshot' => json_encode([
                'title' => $page->title,
                'title_ar' => $ar?->title ?? '',
                'title_bd' => $bd?->title ?? '',
                'content' => $page->content ?? '',
                'content_ar' => $ar?->content ?? '',
                'content_bd' => $bd?->content ?? '',
                'meta_title' => $page->meta_title ?? '',
                'meta_description' => $page->meta_description ?? '',
                'keywords' => $page->keywords ?? '',
                'meta_image' => $page->meta_image ?? null,
                'style_config' => is_array($styleConfig) ? $styleConfig : null,
            ]),
            'created_at' => now(),
        ]);

        // Keep at most 30 recent revisions per page
        $keepIds = \Illuminate\Support\Facades\DB::table('page_revisions')
            ->where('page_id', $page->id)
            ->orderByDesc('id')
            ->limit(30)
            ->pluck('id');
        if ($keepIds->isNotEmpty()) {
            \Illuminate\Support\Facades\DB::table('page_revisions')
                ->where('page_id', $page->id)
                ->whereNotIn('id', $keepIds)
                ->delete();
        }
    }

    public function deletePage(int $id)
    {
        $page = Page::findOrFail($id);
        if ($page->type !== 'custom_page') {
            return $this->errorResponse(translate('System pages cannot be deleted.'), 422);
        }

        PageTranslation::where('page_id', $page->id)->delete();
        $page->delete();
        $this->clearWebsiteCaches();

        return $this->successResponse(null, translate('Page deleted successfully.'));
    }
}
