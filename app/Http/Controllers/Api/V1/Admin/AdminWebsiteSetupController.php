<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\BusinessSetting;
use App\Models\Page;
use App\Models\PageTranslation;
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
                    'id' => 'ecomercenext_default',
                    'name' => 'ecomerceNext (Default)',
                    'name_ar' => 'إيكوميرس نكست للسيارات (الافتراضي)',
                    'badge' => 'Recommended',
                    'preview_image' => '/images/homepage-templates/ecomercenext-default.png',
                    'description' => 'Full B2B & retail automotive spare parts layout with Vehicle Finder, OEM brands, and multi-seller offers.',
                    'description_ar' => 'تصميم متكامل لقطع غيار السيارات مع محدد المركبات والماركات الأصلية وعروض الموردين.',
                ],
                [
                    'id' => 'ecomercenext_motion',
                    'name' => 'ecomerceNext — Motion Pro',
                    'name_ar' => 'إيكوميرس نكست للسيارات — موشن برو',
                    'badge' => 'Motion Pro',
                    'preview_image' => '/images/homepage-templates/ltr/ecomercenext-motion.png',
                    'description' => 'Modern Framer Motion automotive showcase with scroll-linked parallax hero, interactive product tabs, OEM brand marquee, and lazy-load skeletons.',
                    'description_ar' => 'تصميم حديث بتأثيرات Framer Motion وهيرو متفاعل وتبويبات منتجات متحركة وشريط ماركات وتحميل كسول سلس.',
                ],
                [
                    'id' => 'napa_pro',
                    'name' => 'NAPA Pro — Royal Blue & Gold',
                    'name_ar' => 'نابا برو — الأزرق الملكي والذهبي',
                    'badge' => 'New • Blue & Gold',
                    'preview_image' => '/images/homepage-templates/ltr/napa-pro.png',
                    'description' => 'High-trust automotive parts layout inspired by NAPA Auto Parts: Royal Navy (#0B1B7A) & Gold (#F6BE13) palette, floating vehicle finder, 5-column Shop by Part Type grid, chevron split banner, brand strip, and gold newsletter band.',
                    'description_ar' => 'تصميم احترافي لقطع الغيار باللون الأزرق الملكي والذهبي مع محدد مركبات عائم وشبكة أقسام من 5 أعمدة وشريط ماركات ونشرة بريدية ذهبية.',
                ],
                [
                    'id' => 'classic',
                    'name' => 'Homepage 1 - Classic',
                    'name_ar' => 'الصفحة الرئيسية 1 - كلاسيك',
                    'badge' => 'Balanced',
                    'preview_image' => '/images/homepage-templates/home-classic.png',
                    'description' => 'Traditional e-commerce storefront with prominent hero banner, category strips, and featured product grids.',
                    'description_ar' => 'متجر تقليدي متوازن مع بانر رئيسي وشريط أقسام وشبكة منتجات مميزة.',
                ],
                [
                    'id' => 'metro',
                    'name' => 'Homepage 2 - Metro',
                    'name_ar' => 'الصفحة الرئيسية 2 - مترو',
                    'badge' => 'Modern Grid',
                    'preview_image' => '/images/homepage-templates/home-metro.png',
                    'description' => 'High-density tile-based metro layout ideal for large spare parts catalogs and quick category browsing.',
                    'description_ar' => 'تصميم شبكي عصري عالي الكثافة مثالي لكتالوجات قطع الغيار الكبيرة.',
                ],
                [
                    'id' => 'minima',
                    'name' => 'Homepage 3 - Minima',
                    'name_ar' => 'الصفحة الرئيسية 3 - مينيما',
                    'badge' => 'Clean',
                    'preview_image' => '/images/homepage-templates/home-minima.png',
                    'description' => 'Minimalist editorial layout with generous whitespace, crisp typography, and focused product showcases.',
                    'description_ar' => 'تصميم بسيط وهادئ بمساحات مريحة وعرض مركّز للمنتجات.',
                ],
                [
                    'id' => 'megamart',
                    'name' => 'Homepage 4 - Megamart',
                    'name_ar' => 'الصفحة الرئيسية 4 - ميغامارت',
                    'badge' => 'High Volume',
                    'preview_image' => '/images/homepage-templates/home-megamart.png',
                    'description' => 'Marketplace powerhouse with flash deals, promotional banners, and multi-column category blocks.',
                    'description_ar' => 'واجهة سوق ضخم مع عروض سريعة وبانرات ترويجية وكتل أقسام متعددة الأعمدة.',
                ],
                [
                    'id' => 'reclassic',
                    'name' => 'Homepage 5 - Re-Classic',
                    'name_ar' => 'الصفحة الرئيسية 5 - ري كلاسيك',
                    'badge' => 'Refreshed',
                    'preview_image' => '/images/homepage-templates/home-reclassic.png',
                    'description' => 'Refreshed classic layout with bold contrast headers, trust badges, and streamlined B2B calls-to-action.',
                    'description_ar' => 'نسخة محدثة من الكلاسيك مع تباين واضح وشارات ثقة ودعوات إجراءات B2B.',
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
                    'name' => 'Header 3 - Dark Automotive Bar',
                    'name_ar' => 'الهيدر 3 - شريط السيارات الداكن',
                    'badge' => 'High Contrast',
                    'preview_image' => '/images/header-templates/ltr/header-mega-bar.png',
                    'description' => 'Bold dark-surface navigation bar with red accent highlights and prominent B2B quick-order & RFQ links.',
                    'description_ar' => 'شريط تنقل داكن بتباين عالٍ ولمسات حمراء مع روابط سريعة لطلبات الجملة و RFQ.',
                ],
                [
                    'id' => 'split_search',
                    'name' => 'Header 4 - Split Search & Helpline',
                    'name_ar' => 'الهيدر 4 - بحث مقسم وخط مساعدة',
                    'badge' => 'B2B Focus',
                    'preview_image' => '/images/header-templates/ltr/header-split-search.png',
                    'description' => 'Centered search bar with dedicated KSA support helpline badge and direct category dropdown.',
                    'description_ar' => 'بحث مركزي مع شارة خط المساعدة المباشر وقائمة أقسام منسدلة.',
                ],
                [
                    'id' => 'centered_brand',
                    'name' => 'Header 5 - Centered Editorial Brand',
                    'name_ar' => 'الهيدر 5 - شعار مركزي أنيق',
                    'badge' => 'Editorial',
                    'preview_image' => '/images/header-templates/ltr/header-centered-brand.png',
                    'description' => 'Symmetrical luxury layout with centered brand logo, left quick-nav, right account & cart, and centered search & category strip.',
                    'description_ar' => 'تصميم متناسق بشعار مركزي وروابط سريعة يساراً وأيقونات الحساب والسلة يميناً مع شريط بحث وأقسام متمركز.',
                ],
                [
                    'id' => 'glass_floating',
                    'name' => 'Header 6 - Floating Glass Pill Bar',
                    'name_ar' => 'الهيدر 6 - شريط زجاجي عائم',
                    'badge' => 'Modern Glass',
                    'preview_image' => '/images/header-templates/ltr/header-glass-floating.png',
                    'description' => 'Modern floating frosted-glass capsule header over a soft light-gradient backdrop with pill search and clean B2B links.',
                    'description_ar' => 'شريط علوي زجاجي عائم فوق خلفية متدرجة ناعمة مع بحث دائري وروابط سريعة للأعمال.',
                ],
                [
                    'id' => 'napa_pro',
                    'name' => 'Header 7 — NAPA Pro Blue & Gold',
                    'name_ar' => 'الهيدر 7 — نابا برو الأزرق والذهبي',
                    'badge' => 'New • Blue & Gold',
                    'preview_image' => '/images/header-templates/ltr/header-napa-pro.png',
                    'description' => 'Deep Royal Navy (#0B1B7A) header with centered white search bar, gold search CTA, and full-width NAPA Gold (#F6BE13) category navigation bar.',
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
            'show_vehicle_finder' => true,
            'show_featured_categories' => true,
            'show_flash_deals' => true,
            'show_best_selling' => true,
            'show_top_brands' => true,
            'show_promo_banners' => true,
            'show_b2b_banner' => true,
            'featured_products_limit' => 12,
            'best_selling_limit' => 8,
            'home_banner1_image' => '',
            'home_banner1_link' => '/search',
            'home_banner2_image' => '',
            'home_banner2_link' => '/flash-deals',
            'motion_hero_media_type' => 'video',
            'motion_hero_video_url' => '',
            'motion_hero_image_url' => '',
            'motion_hero_show_search' => true,
            'motion_hero_badge' => '',
            'motion_hero_title' => '',
            'motion_hero_subtitle' => '',
            'home_meta_title_en' => get_setting('meta_title', 'ecomerceNext — Genuine OEM & OES Parts'),
            'home_meta_title_ar' => 'إيكوميرس نكست لقطع غيار السيارات — قطع أصلية ومعتمدة',
            'home_meta_description_en' => get_setting('meta_description', 'Shop genuine automotive spare parts across Saudi Arabia with fast delivery and B2B wholesale pricing.'),
            'home_meta_description_ar' => 'تسوق قطع غيار السيارات الأصلية في المملكة العربية السعودية مع توصيل سريع وأسعار جملة للأعمال.',
            'home_slides' => [],
            'todays_deal_large_banner' => '',
            'todays_deal_small_banner' => '',
            'todays_deal_bg_color' => '#111111',
            'todays_deal_text_color' => 'light',
            'banner_level_1' => [],
            'banner_level_2' => [],
            'banner_level_3' => [],
            'coupon_bg_color' => '#E31824',
            'coupon_title' => 'Unlock Exclusive B2B & OEM Coupons',
            'coupon_subtitle' => 'Save up to 20% on bulk brake pads, filters, and engine oil orders.',
        ];

        $saved = $this->getJsonSetting('website_homepage_settings', []);

        return $this->successResponse([
            'settings' => array_merge($defaults, $saved),
            'homepage_select' => get_setting('homepage_select', 'ecomercenext_default'),
        ]);
    }

    public function updateHomepageSettings(Request $request)
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.show_hero_slider' => ['boolean'],
            'settings.show_vehicle_finder' => ['boolean'],
            'settings.show_featured_categories' => ['boolean'],
            'settings.show_flash_deals' => ['boolean'],
            'settings.show_best_selling' => ['boolean'],
            'settings.show_top_brands' => ['boolean'],
            'settings.show_promo_banners' => ['boolean'],
            'settings.show_b2b_banner' => ['boolean'],
            'settings.featured_products_limit' => ['integer', 'min:4', 'max:24'],
            'settings.best_selling_limit' => ['integer', 'min:4', 'max:24'],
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
        ]);

        $this->saveSettingsMap([
            'website_homepage_settings' => $validated['settings'],
        ]);

        return $this->successResponse([
            'settings' => $validated['settings'],
        ], translate('Homepage settings saved successfully.'));
    }

    // -------------------------------------------------------------------------
    // 4. Authentication Layout & Settings
    // -------------------------------------------------------------------------
    public function getAuthLayout()
    {
        return $this->successResponse([
            'authentication_layout_select' => get_setting('authentication_layout_select', 'boxed'),
            'images' => [
                'customer_login_page_image' => (string) (get_setting('customer_login_page_image', '') ?? ''),
                'customer_register_page_image' => (string) (get_setting('customer_register_page_image', '') ?? ''),
                'seller_login_page_image' => (string) (get_setting('seller_login_page_image', '') ?? ''),
                'forgot_password_page_image' => (string) (get_setting('forgot_password_page_image', '') ?? ''),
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
                    'name' => 'Authentication Layout 2 - Split Free',
                    'name_ar' => 'تخطيط المصادقة 2 - منقسم حر',
                    'description' => 'Full-height 50/50 split screen pairing a full-bleed automotive banner with the form.',
                    'description_ar' => 'شاشة منقسمة بالكامل تجمع بين صورة بصرية عريضة ونموذج تسجيل الدخول.',
                ],
                [
                    'id' => 'focused',
                    'name' => 'Authentication Layout 3 - Focused',
                    'name_ar' => 'تخطيط المصادقة 3 - مركّز',
                    'description' => 'Distraction-free single-column card with subtle surface backdrop for fastest sign-in.',
                    'description_ar' => 'بطاقة عمود واحد خالية من التشتيت لتسجيل دخول سريع ومباشر.',
                ],
            ],
        ]);
    }

    public function updateAuthLayout(Request $request)
    {
        $validated = $request->validate([
            'authentication_layout_select' => ['required', 'string', 'in:boxed,free,focused'],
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
            'topbar_banner_text_en' => 'Free delivery across Riyadh on orders over 500 SAR',
            'topbar_banner_text_ar' => 'توصيل مجاني داخل الرياض للطلبات فوق 500 ريال',
            'topbar_banner_link' => '/search',
            'helpline_number' => (string) (get_setting('helpline_number', get_setting('contact_phone', '+966 11 510 8420')) ?? '+966 11 510 8420'),
            'show_wishlist_icon' => true,
            'show_compare_icon' => true,
            'show_vehicle_selector' => true,
            'header_bg_color' => '#FFFFFF',
            'header_text_color' => '#0F172A',
            'header_accent_color' => '#E31824',
            'topbar_bg_color' => '#111111',
            'topbar_text_color' => '#FFFFFF',
        ];

        $saved = $this->getJsonSetting('website_header_settings', []);

        return $this->successResponse([
            'settings' => array_merge($defaults, $saved),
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
            'settings.show_vehicle_selector' => ['boolean'],
            'settings.header_bg_color' => ['nullable', 'string', 'max:32'],
            'settings.header_text_color' => ['nullable', 'string', 'max:32'],
            'settings.header_accent_color' => ['nullable', 'string', 'max:32'],
            'settings.topbar_bg_color' => ['nullable', 'string', 'max:32'],
            'settings.topbar_text_color' => ['nullable', 'string', 'max:32'],
        ]);

        $s = $validated['settings'];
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
            ['id' => 'flash-deals', 'label_en' => 'Flash Deals', 'label_ar' => 'العروض السريعة', 'url' => '/flash-deals', 'badge' => 'Hot', 'new_tab' => false, 'enabled' => false],
            ['id' => 'garages', 'label_en' => 'Garages', 'label_ar' => 'الورش', 'url' => '/garages', 'badge' => '', 'new_tab' => false, 'enabled' => false],
            ['id' => 'blogs', 'label_en' => 'Blog', 'label_ar' => 'المدونة', 'url' => '/blogs', 'badge' => '', 'new_tab' => false, 'enabled' => false],
            ['id' => 'contact', 'label_en' => 'Contact', 'label_ar' => 'اتصل بنا', 'url' => '/contact', 'badge' => '', 'new_tab' => false, 'enabled' => false],
        ];

        $items = $this->getJsonSetting('header_menu_items', $defaultMenu);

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
                'childrenCategories.childrenCategories.childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
                'childrenCategories.childrenCategories.childrenCategories.category_translations',
            ])
            ->get();

        $mapNode = function ($node) use (&$mapNode, $counts) {
            $iconId = $node->icon ?: $node->banner;
            $iconUrl = $iconId ? uploaded_asset($iconId) : null;
            $children = $node->relationLoaded('childrenCategories')
                ? $node->childrenCategories->map(fn ($ch) => $mapNode($ch))->values()->all()
                : [];

            return [
                'id' => (int) $node->id,
                'name' => $node->getTranslation('name'),
                'slug' => $node->slug,
                'icon' => $iconUrl,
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
            'show_shop_by_brand' => true,
            'show_quick_order' => true,
            'show_rfq' => true,
            'show_select_vehicle' => true,
            'show_custom_links' => true,
        ];

        $savedConfig = $this->getJsonSetting('header_mega_menu_config', []);
        $config = array_merge($defaultConfig, is_array($savedConfig) ? $savedConfig : []);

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
                'show_shop_by_brand' => (bool) ($validated['config']['show_shop_by_brand'] ?? true),
                'show_quick_order' => (bool) ($validated['config']['show_quick_order'] ?? true),
                'show_rfq' => (bool) ($validated['config']['show_rfq'] ?? true),
                'show_select_vehicle' => (bool) ($validated['config']['show_select_vehicle'] ?? true),
                'show_custom_links' => (bool) ($validated['config']['show_custom_links'] ?? true),
            ];
        }

        $this->saveSettingsMap($toSave);
        Cache::forget('api_v1_mega_categories_v4_en');
        Cache::forget('api_v1_mega_categories_v4_sa');
        Cache::forget('api_v1_mega_categories_v4_ar');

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
            'about_en' => "ecomerceNext is Saudi Arabia's dedicated B2B automotive spare parts marketplace connecting workshops, retailers, and fleet operators with genuine OEM & OES inventory.",
            'about_ar' => 'منصة إيكوميرس نكست لتجارة قطع غيار السيارات بالجملة والأعمال في المملكة العربية السعودية. قطع غيار أصلية وبديلة معتمدة، أسعار جملة متدرجة، وشحن سريع لكافة المناطق.',
            'contact_address' => get_setting('contact_address', 'Al-Sulay Industrial District, Riyadh, Saudi Arabia'),
            'contact_phone' => get_setting('contact_phone', '+966 11 510 8420'),
            'contact_email' => get_setting('contact_email', 'sales@ecomercenext.com'),
            'cr_number' => '1010849201',
            'vat_number' => '310482910400003',
            'widget_one_title_en' => 'Quick Links',
            'widget_one_title_ar' => 'روابط سريعة',
            'widget_one_links' => [
                ['label_en' => 'Track Your Order', 'label_ar' => 'تتبع طلبك', 'url' => '/track-your-order'],
                ['label_en' => 'Request a Quote (RFQ)', 'label_ar' => 'طلب تسعير RFQ', 'url' => '/rfq'],
                ['label_en' => 'Become a Seller', 'label_ar' => 'انضم كمورد', 'url' => '/seller/register'],
                ['label_en' => 'Contact Us', 'label_ar' => 'تواصل معنا', 'url' => '/contact'],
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
            'footer_accent_color' => '#E31824',
        ];

        $saved = $this->getJsonSetting('website_footer_settings', []);

        return $this->successResponse([
            'settings' => array_merge($defaults, $saved),
            'templates' => [
                [
                    'id' => 'classic_dark',
                    'name' => 'Footer 1 — Classic Automotive',
                    'name_ar' => 'تذييل 1 — كلاسيك للسيارات',
                    'badge' => 'Default',
                    'description' => '4-column automotive footer with logo, KSA CR/VAT badges, categories, B2B links, and wholesale desk.',
                    'description_ar' => 'تذييل من 4 أعمدة مع الشعار وشارات السجل والضريبة والأقسام وروابط الأعمال.',
                ],
                [
                    'id' => 'modern_newsletter',
                    'name' => 'Footer 2 — Newsletter Spotlight',
                    'name_ar' => 'تذييل 2 — شريط النشرة البريدية',
                    'badge' => 'High Conversion',
                    'description' => 'Elevated newsletter & wholesale CTA bar above a clean 4-column directory.',
                    'description_ar' => 'شريط اشتراك بارز في الأعلى متبوع بأعمدة منظمة للروابط والتواصل.',
                ],
                [
                    'id' => 'compact_minimal',
                    'name' => 'Footer 3 — Compact Minimal',
                    'name_ar' => 'تذييل 3 — مدمج وبسيط',
                    'badge' => 'Clean',
                    'description' => 'Streamlined single-band footer with logo, inline navigation links, and copyright bar.',
                    'description_ar' => 'تذييل مدمج من صف واحد للشعار والروابط السريعة وحقوق النشر.',
                ],
                [
                    'id' => 'enterprise_b2b',
                    'name' => 'Footer 4 — Enterprise B2B Desk',
                    'name_ar' => 'تذييل 4 — مكتب أعمال B2B',
                    'badge' => 'B2B Pro',
                    'description' => 'Highlights a dedicated KSA Wholesale & Fleet Support card alongside full category links.',
                    'description_ar' => 'يبرز بطاقة دعم الجملة والأساطيل بجانب جميع الروابط والأقسام.',
                ],
                [
                    'id' => 'napa_pro',
                    'name' => 'Footer 5 — NAPA Pro Gold & White',
                    'name_ar' => 'تذييل 5 — نابا برو الذهبي والأبيض',
                    'badge' => 'New • Blue & Gold',
                    'description' => 'Signature NAPA Gold (#F6BE13) newsletter band above a crisp white multi-column directory with Royal Navy (#0B1B7A) headings.',
                    'description_ar' => 'شريط اشتراك ذهبي بارز فوق تذييل أبيض منظم بعناوين زرقاء ملكية.',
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
            'settings.footer_template' => ['nullable', 'string', 'in:classic_dark,modern_newsletter,compact_minimal,enterprise_b2b,napa_pro'],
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
                'site_motto' => (string) (get_setting('site_motto', 'Genuine Auto Parts Across Saudi Arabia') ?? ''),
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
                'cookies_agreement_text' => (string) (get_setting('cookies_agreement_text', 'We use cookies to improve your browsing experience and provide personalized vehicle fitment recommendations.') ?? ''),
                'show_website_popup' => (bool) get_setting('show_website_popup', '0'),
                'website_popup_title' => 'Welcome to ecomerceNext B2B',
                'website_popup_content' => (string) (get_setting('website_popup_content', 'Register your workshop or business account to unlock wholesale tiered pricing.') ?? ''),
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

                return [
                    'id' => $page->id,
                    'type' => $page->type,
                    'title' => $page->title,
                    'title_ar' => $ar?->title ?? '',
                    'slug' => $page->slug,
                    'content' => $page->content ?? '',
                    'content_ar' => $ar?->content ?? '',
                    'meta_title' => $page->meta_title ?? '',
                    'meta_description' => $page->meta_description ?? '',
                    'keywords' => $page->keywords ?? '',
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
        ]);

        $baseSlug = $validated['slug'] ? Str::slug($validated['slug']) : Str::slug($validated['title']);
        $slug = $baseSlug ?: 'page-' . time();
        $counter = 1;
        while (Page::where('slug', $slug)->exists()) {
            $slug = $baseSlug . '-' . $counter++;
        }

        $page = new Page();
        $page->type = 'custom_page';
        $page->title = $validated['title'];
        $page->slug = $slug;
        $page->content = $validated['content'] ?? '';
        $page->meta_title = $validated['meta_title'] ?? $validated['title'];
        $page->meta_description = $validated['meta_description'] ?? '';
        $page->keywords = $validated['keywords'] ?? '';
        $page->save();

        if (!empty($validated['title_ar']) || !empty($validated['content_ar'])) {
            PageTranslation::updateOrCreate(
                ['page_id' => $page->id, 'lang' => 'sa'],
                [
                    'title' => $validated['title_ar'] ?: $page->title,
                    'content' => $validated['content_ar'] ?: $page->content,
                ]
            );
        }

        $this->saveBanglaPage($page, $validated);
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
        ]);

        $page->title = $validated['title'];
        if ($page->type === 'custom_page' && !empty($validated['slug'])) {
            $newSlug = Str::slug($validated['slug']);
            if ($newSlug && !Page::where('slug', $newSlug)->where('id', '!=', $page->id)->exists()) {
                $page->slug = $newSlug;
            }
        }
        $page->content = $validated['content'] ?? '';
        $page->meta_title = $validated['meta_title'] ?? $page->title;
        $page->meta_description = $validated['meta_description'] ?? '';
        $page->keywords = $validated['keywords'] ?? '';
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
                    'content' => $validated['content_ar'] ?: $page->content,
                ]
            );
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
