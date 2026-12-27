<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Clean factory Saudi/automotive seed copy in website_footer_settings (only if it matches automotive seed)
        $footerRow = DB::table('business_settings')->where('type', 'website_footer_settings')->first();
        if ($footerRow && is_string($footerRow->value)) {
            $footer = json_decode($footerRow->value, true);
            if (is_array($footer)) {
                $changed = false;
                if (isset($footer['about_en']) && preg_match('/automotive|spare parts|workshops|Saudi Arabia/i', (string) $footer['about_en'])) {
                    $footer['about_en'] = 'ecomerceNext is a modern multi-vendor online marketplace connecting shoppers with verified electronics, fashion, home & living, beauty, and lifestyle brands.';
                    $changed = true;
                }
                if (isset($footer['about_ar']) && preg_match('/قطع غيار|السيارات|السعودية/u', (string) $footer['about_ar'])) {
                    $footer['about_ar'] = 'إيكوميرس نكست هو متجر إلكتروني حديث متعدد البائعين يجمع أبرز العلامات التجارية في الإلكترونيات والأزياء والمنزل والجمال مع شحن سريع ودفع آمن.';
                    $changed = true;
                }
                if (isset($footer['about_bd']) && preg_match('/স্বয়ংচালিত|খুচরা যন্ত্রাংশ|সৌদি/u', (string) $footer['about_bd'])) {
                    $footer['about_bd'] = 'ecomerceNext হলো একটি আধুনিক মাল্টি-ভেন্ডর ই-কমার্স মার্কেটপ্লেস যেখানে ইলেকট্রনিক্স, ফ্যাশন, হোম ও লাইফস্টাইলের আসল পণ্য দ্রুত ডেলিভারিসহ পাওয়া যায়।';
                    $changed = true;
                }
                if ($changed) {
                    DB::table('business_settings')
                        ->where('id', $footerRow->id)
                        ->update(['value' => json_encode($footer, JSON_UNESCAPED_UNICODE)]);
                }
            }
        }

        // 2. Clean factory Riyadh/SAR seed copy in website_header_settings
        $headerRow = DB::table('business_settings')->where('type', 'website_header_settings')->first();
        if ($headerRow && is_string($headerRow->value)) {
            $header = json_decode($headerRow->value, true);
            if (is_array($header)) {
                $changed = false;
                if (isset($header['topbar_banner_text_en']) && preg_match('/Riyadh|SAR|auto|spare/i', (string) $header['topbar_banner_text_en'])) {
                    $header['topbar_banner_text_en'] = 'Fast nationwide & international shipping on curated marketplace collections';
                    $changed = true;
                }
                if (isset($header['topbar_banner_text_ar']) && preg_match('/الرياض|ريال|قطع غيار/u', (string) $header['topbar_banner_text_ar'])) {
                    $header['topbar_banner_text_ar'] = 'شحن سريع محلي ودولي لمجموعات المتجر المختارة';
                    $changed = true;
                }
                if (isset($header['topbar_banner_text_bd']) && preg_match('/রিয়াদ|SAR/u', (string) $header['topbar_banner_text_bd'])) {
                    $header['topbar_banner_text_bd'] = 'দেশব্যাপী এবং আন্তর্জাতিক দ্রুত ডেলিভারিসহ সেরা মার্কেটপ্লেস কালেকশন';
                    $changed = true;
                }
                if ($changed) {
                    DB::table('business_settings')
                        ->where('id', $headerRow->id)
                        ->update(['value' => json_encode($header, JSON_UNESCAPED_UNICODE)]);
                }
            }
        }

        // 3. Clean factory automotive slides & OEM subtitle in homepage_sections (key = 'hero')
        $heroRow = DB::table('homepage_sections')->where('key', 'hero')->first();
        if ($heroRow) {
            $update = [];
            if (preg_match('/OEM|auto|spare|vehicle/i', (string) ($heroRow->subtitle_en ?? ''))) {
                $update['subtitle_en'] = 'Primary editorial showcase with smart catalog search and featured collections';
                $update['subtitle_ar'] = 'العرض الرئيسي للمتجر مع البحث الذكي وأبرز المجموعات المختارة';
                $update['subtitle_bd'] = 'স্মার্ট ক্যাটালগ সার্চ এবং বাছাইকৃত কালেকশনসহ প্রধান হিরো শোকেস';
            }

            $cfg = is_string($heroRow->config) ? json_decode($heroRow->config, true) : null;
            if (is_array($cfg) && !empty($cfg['slides']) && preg_match('/AUTO PARTS|Workshops|ZATCA|Toyota|spare parts/i', (string) $heroRow->config)) {
                $cfg['slides'] = [
                    [
                        'badge_en' => 'CURATED MULTI-VENDOR MARKETPLACE',
                        'badge_ar' => 'متجر إلكتروني حديث متعدد البائعين',
                        'badge_bd' => 'আধুনিক মাল্টি-ভেন্ডর মার্কেটপ্লেস',
                        'title_en' => 'Discover Electronics, Fashion & Everyday Essentials',
                        'title_ar' => 'اكتشف الإلكترونيات والأزياء والأساسيات اليومية',
                        'title_bd' => 'ইলেকট্রনিক্স, ফ্যাশন এবং দৈনন্দিন সেরা পণ্য খুঁজুন',
                        'desc_en' => 'Shop verified brands and independent sellers with fast tracked shipping, multi-currency checkout, and live stock availability.',
                        'desc_ar' => 'تسوق من العلامات التجارية الموثوقة والبائعين المعتمدين مع شحن سريع وخيارات دفع مرنة وتوفر فوري للمخزون.',
                        'desc_bd' => 'যাচাইকৃত ব্র্যান্ড ও বিক্রেতাদের কাছ থেকে দ্রুত ডেলিভারি এবং নিরাপদ পেমেন্টসহ কেনাকাটা করুন।',
                        'cta1_label_en' => 'Explore Catalog',
                        'cta1_label_ar' => 'تصفح الكتالوج',
                        'cta1_label_bd' => 'ক্যাটালগ দেখুন',
                        'cta1_url' => '/search',
                        'cta2_label_en' => 'Browse Categories',
                        'cta2_label_ar' => 'تصفح الأقسام',
                        'cta2_label_bd' => 'ক্যাটাগরি দেখুন',
                        'cta2_url' => '/categories',
                        'image' => null,
                    ],
                    [
                        'badge_en' => 'SEASONAL DROPS & BULK SAVINGS',
                        'badge_ar' => 'عروض موسمية وأسعار الجملة',
                        'badge_bd' => 'সিজনাল অফার ও হোলসেল সাশ্রয়',
                        'title_en' => 'Shop Flash Deals or Request Wholesale Quotes in Seconds',
                        'title_ar' => 'تسوق العروض السريعة أو اطلب تسعير جملة في ثوانٍ',
                        'title_bd' => 'ফ্ল্যাশ ডিল কিনুন অথবা মুহূর্তেই হোলসেল কোটেশন নিন',
                        'desc_en' => 'Compare multi-vendor listings, unlock member vouchers, or open a business account for bulk orders.',
                        'desc_ar' => 'قارن عروض البائعين واستفد من الكوبونات الحصرية أو افتح حساب أعمال لطلبات الكميات.',
                        'desc_bd' => 'ভেন্ডরদের অফার তুলনা করুন, মেম্বার ভাউচার ব্যবহার করুন অথবা বাল্ক অর্ডারের জন্য বিজনেস অ্যাকাউন্ট খুলুন।',
                        'cta1_label_en' => 'Shop Flash Deals',
                        'cta1_label_ar' => 'تسوق العروض السريعة',
                        'cta1_label_bd' => 'ফ্ল্যাশ ডিল দেখুন',
                        'cta1_url' => '/flash-deals',
                        'cta2_label_en' => 'Request Bulk Quote',
                        'cta2_label_ar' => 'اطلب تسعير جملة',
                        'cta2_label_bd' => 'বাল্ক কোটেশন নিন',
                        'cta2_url' => '/rfq',
                        'image' => null,
                    ],
                ];
                $update['config'] = json_encode($cfg, JSON_UNESCAPED_UNICODE);
            }

            if (!empty($update)) {
                DB::table('homepage_sections')->where('id', $heroRow->id)->update($update);
            }
        }

        // Surgical cache clears only
        Cache::forget('business_settings');
        Cache::forget('api_v1_homepage_sections_v1');
        if (class_exists(\App\Services\HomepageService::class)) {
            \App\Services\HomepageService::clearCache();
        }
        if (class_exists(\App\Services\ContentTranslations::class)) {
            \App\Services\ContentTranslations::forgetSettings();
        }
    }

    public function down(): void
    {
        // Non-destructive seed cleanup
    }
};
