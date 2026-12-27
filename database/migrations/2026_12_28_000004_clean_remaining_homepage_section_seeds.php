<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $updates = [
            'featured_products' => [
                'subtitle_en' => 'Curated top-rated electronics, fashion, home & lifestyle essentials.',
                'subtitle_ar' => 'مجموعة مختارة من أبرز المنتجات في الإلكترونيات والأزياء والمنزل.',
                'subtitle_bd' => 'ইলেকট্রনিক্স, ফ্যাশন এবং লাইফস্টাইলের বাছাইকৃত সেরা পণ্যসমূহ।',
            ],
            'parts_manufacturers' => [
                'subtitle_en' => 'Shop official and verified global marketplace brands.',
                'subtitle_ar' => 'تسوق من العلامات التجارية العالمية المعتمدة والموثوقة.',
                'subtitle_bd' => 'বিশ্বস্ত ও অনুমোদিত আন্তর্জাতিক ব্র্যান্ড থেকে কেনাকাটা করুন।',
            ],
            'testimonials' => [
                'title_en' => 'Trusted by Shoppers Nationwide & Globally',
                'title_ar' => 'آراء عملائنا حول تجربة التسوق',
                'title_bd' => 'ক্রেতাদের অভিজ্ঞতা ও মতামত',
                'subtitle_en' => 'Verified feedback from customers and business buyers shopping on our marketplace.',
                'subtitle_ar' => 'تجارب حقيقية لعملائنا الأفراد والشركات في المتجر.',
                'subtitle_bd' => 'আমাদের মার্কেটপ্লেসে কেনাকাটা করা ক্রেতাদের প্রকৃত মতামত।',
            ],
            'newsletter' => [
                'title_en' => 'Get Early Access to Flash Drops & Seasonal Offers',
                'title_ar' => 'احصل على أحدث العروض السريعة والتخفيضات الموسمية',
                'title_bd' => 'ফ্ল্যাশ ডিল এবং সিজনাল অফারের আগাম আপডেট পান',
                'subtitle_en' => 'Subscribe for curated brand launches, member vouchers, and weekly deal alerts.',
                'subtitle_ar' => 'اشترك لتصلك أحدث المجموعات وكوبونات الأعضاء والعروض الأسبوعية.',
                'subtitle_bd' => 'নতুন ব্র্যান্ড লঞ্চ, ভাউচার এবং সাপ্তাহিক ডিলের আপডেট পেতে সাবস্ক্রাইব করুন।',
            ],
        ];

        foreach ($updates as $key => $fields) {
            $row = DB::table('homepage_sections')->where('key', $key)->first();
            if ($row && preg_match('/OEM|OES|automotive|workshop|spare|Saudi|Riyadh|ZATCA/i', (string) ($row->subtitle_en ?? ''))) {
                DB::table('homepage_sections')->where('id', $row->id)->update($fields);
            }
        }

        // Clean why_ecomercenext automotive/Saudi/ZATCA pillars
        $whyRow = DB::table('homepage_sections')->where('key', 'why_ecomercenext')->first();
        if ($whyRow && preg_match('/OEM|OES|Saudi|Riyadh|ZATCA|automotive/i', json_encode($whyRow))) {
            DB::table('homepage_sections')->where('id', $whyRow->id)->update([
                'subtitle_en' => 'Built for modern shoppers and wholesale buyers with verified sellers and reliable delivery.',
                'subtitle_ar' => 'مصمم للمتسوقين وطلبات الجملة مع بائعين موثوقين وتوصيل سريع وآمن.',
                'subtitle_bd' => 'যাচাইকৃত বিক্রেতা এবং নির্ভরযোগ্য ডেলিভারিসহ আধুনিক কেনাকাটার জন্য তৈরি।',
                'config' => json_encode([
                    'pillars' => [
                        [
                            'icon' => 'shield-check',
                            'title_en' => 'Verified Multi-Vendor Brands',
                            'title_ar' => 'بائعون وماركات موثوقون',
                            'title_bd' => 'যাচাইকৃত ব্র্যান্ড ও বিক্রেতা',
                            'desc_en' => 'Every seller and catalog listing is reviewed for authenticity and transparent pricing.',
                            'desc_ar' => 'نراجع جميع البائعين والمنتجات لضمان الجودة والشفافية في الأسعار.',
                            'desc_bd' => 'আসল পণ্য ও স্বচ্ছ মূল্যের নিশ্চয়তায় প্রতিটি বিক্রেতা ও তালিকা যাচাই করা হয়।',
                        ],
                        [
                            'icon' => 'truck',
                            'title_en' => 'Fast Tracked Delivery',
                            'title_ar' => 'شحن سريع مع تتبع مباشر',
                            'title_bd' => 'দ্রুত ও ট্র্যাকযোগ্য ডেলিভারি',
                            'desc_en' => 'Reliable nationwide courier dispatch and international shipping with real-time updates.',
                            'desc_ar' => 'شحن محلي ودولي موثوق مع تحديثات فورية لحالة الطلب.',
                            'desc_bd' => 'দেশব্যাপী এবং আন্তর্জাতিক কুরিয়ারের মাধ্যমে রিয়েল-টাইম ট্র্যাকিংসহ ডেলিভারি।',
                        ],
                        [
                            'icon' => 'layers',
                            'title_en' => 'Retail & Wholesale Ready',
                            'title_ar' => 'تجزئة وجملة في مكان واحد',
                            'title_bd' => 'রিটেইল ও হোলসেল সুবিধা',
                            'desc_en' => 'Order single items or unlock tiered bulk pricing and custom RFQ quotes.',
                            'desc_ar' => 'اطلب بالتجزئة أو استفد من أسعار الجملة وعروض الأسعار المخصصة.',
                            'desc_bd' => 'একক পণ্য কিনুন অথবা বাল্ক অর্ডার ও RFQ কোটেশনের মাধ্যমে বিশেষ মূল্য পান।',
                        ],
                        [
                            'icon' => 'check-circle',
                            'title_en' => 'Flexible Multi-Currency Checkout',
                            'title_ar' => 'دفع آمن متعدد العملات',
                            'title_bd' => 'নিরাপদ মাল্টি-কারেন্সি পেমেন্ট',
                            'desc_en' => 'Pay securely with bKash, Nagad, SSLCommerz, Cash on Delivery, Stripe, or PayPal.',
                            'desc_ar' => 'خيارات دفع مرنة ومحمية بالبطاقات والمحافظ الإلكترونية والدفع عند الاستلام.',
                            'desc_bd' => 'বিকাশ, নগদ, SSLCommerz, ক্যাশ অন ডেলিভারি, স্ট্রাইপ বা পেপ্যালে নিরাপদে পেমেন্ট করুন।',
                        ],
                    ],
                ], JSON_UNESCAPED_UNICODE),
            ]);
        }

        Cache::forget('api_v1_homepage_sections_v1');
        if (class_exists(\App\Services\HomepageService::class)) {
            \App\Services\HomepageService::clearCache();
        }
    }

    public function down(): void
    {
        // Non-destructive seed cleanup
    }
};
