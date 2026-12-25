<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use App\Models\Brand;
use App\Models\BrandTranslation;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\CategoryTranslation;
use App\Models\Currency;
use App\Models\CustomerGroup;
use App\Models\FlashDeal;
use App\Models\FlashDealProduct;
use App\Models\HeaderMenuItem;
use App\Models\HomepageSection;
use App\Models\Partner;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductStock;
use App\Models\ProductTax;
use App\Models\ProductTranslation;
use App\Models\ProductVehicleFitment;
use App\Models\Shop;
use App\Models\Tax;
use App\Models\Testimonial;
use App\Models\TopBanner;
use App\Models\Translation;
use App\Models\Upload;
use App\Models\User;
use App\Models\VehicleEngine;
use App\Models\VehicleMake;
use App\Models\VehicleModel;
use App\Models\VehicleYear;
use App\Models\WholesalePrice;

class EcomerceNextDemoSeeder extends Seeder
{
    private int $adminUserId = 1;

    public function run(): void
    {
        $admin = User::where('user_type', 'admin')->first();
        $this->adminUserId = $admin ? $admin->id : 1;

        // 1. Register local uploaded assets in uploads table
        $logoId = $this->registerUpload('uploads/all/ecomercenext-logo.png', 'ecomercenext-logo.png', 'png');
        $logoWhiteId = $this->registerUpload('uploads/all/ecomercenext-logo-white.png', 'ecomercenext-logo-white.png', 'png');
        $faviconId = $this->registerUpload('uploads/all/ecomercenext-favicon.png', 'ecomercenext-favicon.png', 'png');

        $photoIds = [];
        foreach (glob(public_path('uploads/all/ecomercenext/*.jpg')) ?: [] as $file) {
            $name = basename($file);
            $key = pathinfo($name, PATHINFO_FILENAME);
            $photoIds[$key] = $this->registerUpload('uploads/all/ecomercenext/' . $name, $name, 'jpg');
        }
        $svgIds = [];
        foreach (glob(public_path('uploads/all/ecomercenext/logos/*.svg')) ?: [] as $file) {
            $name = basename($file);
            $key = pathinfo($name, PATHINFO_FILENAME);
            $svgIds[$key] = $this->registerUpload('uploads/all/ecomercenext/logos/' . $name, $name, 'svg');
        }

        // 2. Configure Saudi Riyal (SAR) as Default Currency & Saudi Arabia + 15% VAT
        $sar = Currency::updateOrCreate(
            ['code' => 'SAR'],
            [
                'name' => 'Saudi Riyal',
                'symbol' => 'ر.س',
                'exchange_rate' => 1.00,
                'status' => 1,
            ]
        );
        // Normalize USD rate relative to SAR (1 SAR ~ 0.2667 USD)
        Currency::where('code', 'USD')->update(['exchange_rate' => 0.2667]);

        DB::table('countries')->where('code', 'SA')->update(['status' => 1]);
        DB::table('languages')->where('code', 'sa')->update(['status' => 1, 'rtl' => 1, 'name' => 'العربية']);
        DB::table('languages')->where('code', 'en')->update(['status' => 1, 'rtl' => 0, 'name' => 'English']);

        $vatTax = Tax::updateOrCreate(
            ['name' => 'Saudi VAT 15%'],
            ['tax_status' => 1]
        );

        // 3. Configure ecomerceNext Business Settings
        $settings = [
            'website_name' => 'ecomerceNext',
            'site_motto' => 'Saudi Arabia B2B Automotive Spare Parts Marketplace',
            'meta_title' => 'ecomerceNext | سوق قطع غيار السيارات بالجملة في السعودية',
            'meta_description' => 'ecomerceNext – Saudi Arabia premier B2B marketplace for genuine OEM and aftermarket automotive spare parts with wholesale tiered pricing and Kingdom-wide delivery.',
            'meta_keywords' => 'ecomercenext, auto parts saudi arabia, b2b spare parts, oem parts ksa, قطع غيار سيارات, قطع غيار جملة السعودية',
            'system_default_currency' => (string) $sar->id,
            'header_logo' => (string) $logoId,
            'footer_logo' => (string) $logoWhiteId,
            'system_logo_black' => (string) $logoId,
            'system_logo_white' => (string) $logoWhiteId,
            'site_icon' => (string) $faviconId,
            'meta_image' => (string) ($photoIds['hero-1'] ?? $logoId),
            'base_color' => '#E31824',
            'base_hov_color' => '#B9121C',
            'secondary_base_color' => '#111111',
            'secondary_base_hov_color' => '#262930',
            'show_language_switcher' => 'on',
            'show_currency_switcher' => 'on',
            'homepage_select' => 'metro',
            'contact_phone' => '+966 11 510 8420',
            'contact_email' => 'sales@ecomercenext.com',
            'contact_address' => 'Al-Sulay Industrial District, Riyadh, Saudi Arabia',
            'contact_address_ar' => 'المنطقة الصناعية بالسلي، الرياض، المملكة العربية السعودية',
            'saudi_cr_number' => '1010849201',
            'saudi_vat_number' => '310482910400003',
            'no_of_decimals' => '2',
            'decimal_separator' => '1',
            'symbol_format' => '3',
        ];
        foreach ($settings as $type => $val) {
            BusinessSetting::updateOrCreate(['type' => $type], ['value' => $val]);
        }

        // 4. Customer Groups + Demo Approved B2B Account
        $groupsData = [
            ['slug' => 'retail', 'name_en' => 'Retail Buyer', 'name_ar' => 'مشتري أفراد', 'discount_percent' => 0, 'min_order_amount' => 0, 'is_default' => true],
            ['slug' => 'workshop', 'name_en' => 'Automotive Workshop', 'name_ar' => 'ورشة صيانة سيارات', 'discount_percent' => 8, 'min_order_amount' => 500, 'is_default' => false],
            ['slug' => 'retailer', 'name_en' => 'Auto Parts Retailer', 'name_ar' => 'تاجر تجزئة قطع غيار', 'discount_percent' => 12, 'min_order_amount' => 1500, 'is_default' => false],
            ['slug' => 'wholesaler', 'name_en' => 'Wholesaler', 'name_ar' => 'تاجر جملة', 'discount_percent' => 16, 'min_order_amount' => 5000, 'is_default' => false],
            ['slug' => 'distributor', 'name_en' => 'Authorized Distributor', 'name_ar' => 'موزع معتمد', 'discount_percent' => 22, 'min_order_amount' => 15000, 'is_default' => false],
        ];
        $groups = [];
        foreach ($groupsData as $g) {
            $groups[$g['slug']] = CustomerGroup::updateOrCreate(['slug' => $g['slug']], array_merge($g, ['status' => true]));
        }

        User::updateOrCreate(
            ['email' => 'b2b@ecomercenext.com'],
            [
                'name' => 'Faisal Al-Harbi',
                'password' => Hash::make('password123'),
                'user_type' => 'customer',
                'email_verified_at' => now(),
                'phone' => '+966551234567',
                'country' => 'Saudi Arabia',
                'city' => 'Riyadh',
                'account_type' => 'business',
                'company_name' => 'Al-Harbi Auto Workshops Co.',
                'commercial_registration_no' => '1010459921',
                'vat_number' => '310291847200003',
                'business_type' => 'workshop',
                'b2b_status' => 'approved',
                'customer_group_id' => $groups['wholesaler']->id,
            ]
        );

        // 5. Unfeature legacy non-automotive categories & unpublish legacy non-automotive products (preserve rows safely)
        $autoCatSlugs = [
            'engine-parts', 'brakes-rotors', 'suspension-steering', 'filters-fluids',
            'electrical-ignition', 'cooling-system', 'body-lighting', 'transmission-clutch',
            'batteries-starters', 'wheels-tires',
        ];
        Category::whereNotIn('slug', $autoCatSlugs)->update(['featured' => 0, 'top' => 0]);

        // 6. Seed Automotive Categories + Subcategories (AR + EN)
        $categoriesDef = [
            ['slug' => 'engine-parts', 'en' => 'Engine Parts', 'ar' => 'قطع المحرك', 'img' => 'cat-engine', 'subs' => [
                ['slug' => 'pistons-rings', 'en' => 'Pistons & Rings', 'ar' => 'البساتم والشنابر'],
                ['slug' => 'timing-belts-kits', 'en' => 'Timing Belts & Kits', 'ar' => 'سيور التايمنج والأطقم'],
            ]],
            ['slug' => 'brakes-rotors', 'en' => 'Brakes & Rotors', 'ar' => 'الفرامل والهوبات', 'img' => 'cat-brakes', 'subs' => [
                ['slug' => 'brake-pads', 'en' => 'Ceramic Brake Pads', 'ar' => 'فحمات الفرامل السيراميك'],
                ['slug' => 'brake-discs', 'en' => 'Brake Discs & Rotors', 'ar' => 'هوبات وأقراص الفرامل'],
            ]],
            ['slug' => 'suspension-steering', 'en' => 'Suspension & Steering', 'ar' => 'نظام التعليق والتوجيه', 'img' => 'cat-susp', 'subs' => [
                ['slug' => 'shock-absorbers', 'en' => 'Shock Absorbers', 'ar' => 'المساعدات'],
                ['slug' => 'control-arms', 'en' => 'Control Arms & Bushings', 'ar' => 'المقصات والجلب'],
            ]],
            ['slug' => 'filters-fluids', 'en' => 'Filters & Oils', 'ar' => 'الفلاتر والزيوت', 'img' => 'cat-filters', 'subs' => [
                ['slug' => 'oil-air-filters', 'en' => 'Oil & Air Filters', 'ar' => 'فلاتر الزيت والهواء'],
                ['slug' => 'synthetic-oils', 'en' => 'Synthetic Motor Oils', 'ar' => 'الزيوت التخليقية'],
            ]],
            ['slug' => 'electrical-ignition', 'en' => 'Electrical & Ignition', 'ar' => 'الكهرباء والإشعال', 'img' => 'cat-elec', 'subs' => [
                ['slug' => 'spark-plugs-coils', 'en' => 'Spark Plugs & Coils', 'ar' => 'البواجي والكويلات'],
                ['slug' => 'sensors-alternators', 'en' => 'Sensors & Alternators', 'ar' => 'الحساسات والدينمو'],
            ]],
            ['slug' => 'cooling-system', 'en' => 'Cooling & AC System', 'ar' => 'نظام التبريد والتكييف', 'img' => 'cat-cooling', 'subs' => [
                ['slug' => 'radiators-fans', 'en' => 'Radiators & Fans', 'ar' => 'الرديترات والمراوح'],
                ['slug' => 'ac-compressors', 'en' => 'AC Compressors', 'ar' => 'كمبروسرات المكيف'],
            ]],
            ['slug' => 'body-lighting', 'en' => 'Body & LED Lighting', 'ar' => 'الهيكل والإضاءة', 'img' => 'cat-lighting', 'subs' => [
                ['slug' => 'headlights-taillights', 'en' => 'Headlights & Tail Lights', 'ar' => 'الشمعات والاسطبات'],
            ]],
            ['slug' => 'transmission-clutch', 'en' => 'Transmission & Clutch', 'ar' => 'القير والكلتش', 'img' => 'cat-trans', 'subs' => [
                ['slug' => 'clutch-kits', 'en' => 'Clutch Kits & Flywheels', 'ar' => 'أطقم الكلتش والدسك'],
            ]],
            ['slug' => 'batteries-starters', 'en' => 'Batteries & Starters', 'ar' => 'البطاريات والسلف', 'img' => 'cat-battery', 'subs' => [
                ['slug' => 'agm-batteries', 'en' => 'AGM & Heavy Duty Batteries', 'ar' => 'بطاريات AGM والخدمة الشاقة'],
            ]],
            ['slug' => 'wheels-tires', 'en' => 'Wheels, Hubs & Bearings', 'ar' => 'العجلات والرمانات', 'img' => 'cat-wheels', 'subs' => [
                ['slug' => 'wheel-bearings', 'en' => 'Wheel Hub Bearings', 'ar' => 'رمانات الفلنجة'],
            ]],
        ];

        $categoryMap = [];
        $orderLevel = 100;
        foreach ($categoriesDef as $c) {
            $imgId = $photoIds[$c['img']] ?? ($photoIds['cat-engine'] ?? null);
            $cat = Category::updateOrCreate(
                ['slug' => $c['slug']],
                [
                    'parent_id' => 0,
                    'level' => 0,
                    'name' => $c['en'],
                    'order_level' => $orderLevel--,
                    'banner' => $imgId,
                    'icon' => $imgId,
                    'cover_image' => $imgId,
                    'featured' => 1,
                    'top' => 1,
                    'digital' => 0,
                    'meta_title' => $c['en'] . ' | ecomerceNext',
                    'meta_description' => 'Wholesale ' . $c['en'] . ' in Saudi Arabia.',
                ]
            );
            CategoryTranslation::updateOrCreate(['category_id' => $cat->id, 'lang' => 'en'], ['name' => $c['en']]);
            CategoryTranslation::updateOrCreate(['category_id' => $cat->id, 'lang' => 'sa'], ['name' => $c['ar']]);
            $categoryMap[$c['slug']] = $cat;

            foreach ($c['subs'] as $sub) {
                $subCat = Category::updateOrCreate(
                    ['slug' => $sub['slug']],
                    [
                        'parent_id' => $cat->id,
                        'level' => 1,
                        'name' => $sub['en'],
                        'order_level' => 10,
                        'banner' => $imgId,
                        'icon' => $imgId,
                        'cover_image' => $imgId,
                        'featured' => 0,
                        'top' => 0,
                        'digital' => 0,
                    ]
                );
                CategoryTranslation::updateOrCreate(['category_id' => $subCat->id, 'lang' => 'en'], ['name' => $sub['en']]);
                CategoryTranslation::updateOrCreate(['category_id' => $subCat->id, 'lang' => 'sa'], ['name' => $sub['ar']]);
                $categoryMap[$sub['slug']] = $subCat;
            }
        }

        // 7. Seed Vehicle Makes, Models, Years & Engines
        $vehiclesDef = [
            'toyota' => ['name' => 'Toyota', 'models' => [
                'camry' => ['Camry', 2012, 2025, ['2.5L I4', '3.5L V6']],
                'hilux' => ['Hilux', 2015, 2025, ['2.7L Petrol', '2.8L Diesel']],
                'land-cruiser' => ['Land Cruiser', 2012, 2025, ['4.0L V6', '3.5L Twin-Turbo']],
                'corolla' => ['Corolla', 2014, 2025, ['1.6L I4', '2.0L I4']],
            ]],
            'hyundai' => ['name' => 'Hyundai', 'models' => [
                'elantra' => ['Elantra', 2014, 2025, ['1.6L I4', '2.0L I4']],
                'sonata' => ['Sonata', 2015, 2025, ['2.5L I4']],
                'tucson' => ['Tucson', 2016, 2025, ['2.0L I4', '1.6L Turbo']],
            ]],
            'nissan' => ['name' => 'Nissan', 'models' => [
                'patrol' => ['Patrol', 2013, 2025, ['4.0L V6', '5.6L V8']],
                'altima' => ['Altima', 2015, 2025, ['2.5L I4']],
                'navara' => ['Navara', 2016, 2025, ['2.5L Petrol']],
            ]],
            'gmc' => ['name' => 'GMC', 'models' => [
                'yukon' => ['Yukon', 2015, 2025, ['5.3L V8', '6.2L V8']],
                'sierra' => ['Sierra 1500', 2015, 2025, ['5.3L V8']],
            ]],
            'chevrolet' => ['name' => 'Chevrolet', 'models' => [
                'tahoe' => ['Tahoe', 2015, 2025, ['5.3L V8']],
                'silverado' => ['Silverado', 2015, 2025, ['5.3L V8']],
            ]],
            'ford' => ['name' => 'Ford', 'models' => [
                'f-150' => ['F-150', 2015, 2025, ['3.5L EcoBoost', '5.0L V8']],
                'expedition' => ['Expedition', 2016, 2025, ['3.5L EcoBoost']],
                'taurus' => ['Taurus', 2016, 2025, ['2.0L EcoBoost']],
            ]],
            'honda' => ['name' => 'Honda', 'models' => [
                'accord' => ['Accord', 2014, 2025, ['1.5L Turbo', '2.4L I4']],
                'cr-v' => ['CR-V', 2015, 2025, ['1.5L Turbo']],
            ]],
            'kia' => ['name' => 'Kia', 'models' => [
                'k5' => ['K5 / Optima', 2016, 2025, ['2.5L I4']],
                'sportage' => ['Sportage', 2016, 2025, ['2.0L I4']],
            ]],
            'lexus' => ['name' => 'Lexus', 'models' => [
                'lx570' => ['LX570 / LX600', 2014, 2025, ['5.7L V8', '3.5L V6 TT']],
                'es350' => ['ES350', 2015, 2025, ['3.5L V6']],
            ]],
            'mercedes-benz' => ['name' => 'Mercedes-Benz', 'models' => [
                'e-class' => ['E-Class', 2016, 2025, ['2.0L Turbo']],
                'g-class' => ['G-Class', 2018, 2025, ['4.0L V8 Biturbo']],
            ]],
        ];

        $makeMap = [];
        $modelMap = [];
        $sort = 1;
        foreach ($vehiclesDef as $slug => $mData) {
            $logoPath = 'uploads/all/ecomercenext/logos/make-' . $slug . '.svg';
            $make = VehicleMake::updateOrCreate(
                ['slug' => $slug],
                [
                    'name' => $mData['name'],
                    'logo' => $logoPath,
                    'status' => 1,
                    'sort' => $sort++,
                ]
            );
            $makeMap[$slug] = $make;

            foreach ($mData['models'] as $mSlug => [$mName, $yStart, $yEnd, $engines]) {
                $vModel = VehicleModel::updateOrCreate(
                    ['vehicle_make_id' => $make->id, 'slug' => $mSlug],
                    ['name' => $mName, 'status' => 1]
                );
                $vYear = VehicleYear::updateOrCreate(
                    ['vehicle_model_id' => $vModel->id, 'year_start' => $yStart],
                    ['year_end' => $yEnd]
                );
                $firstEngine = null;
                foreach ($engines as $eng) {
                    $ve = VehicleEngine::updateOrCreate(
                        ['vehicle_model_id' => $vModel->id, 'name' => $eng],
                        ['capacity' => explode(' ', $eng)[0] ?? null, 'fuel_type' => str_contains($eng, 'Diesel') ? 'Diesel' : 'Petrol']
                    );
                    if (!$firstEngine) $firstEngine = $ve;
                }
                $modelMap[$slug . ':' . $mSlug] = [
                    'make_id' => $make->id,
                    'model_id' => $vModel->id,
                    'year_id' => $vYear->id,
                    'engine_id' => $firstEngine?->id,
                ];
            }
        }

        // 8. Seed Spare Parts Manufacturers (Brands)
        $brandsDef = [
            'bosch' => ['Bosch', 'بوش'],
            'denso' => ['Denso', 'دينسو'],
            'ngk' => ['NGK', 'إن جي كي'],
            'brembo' => ['Brembo', 'بريمبو'],
            'acdelco' => ['ACDelco', 'إي سي ديلكو'],
            'kyb' => ['KYB', 'كايابا'],
            'aisin' => ['Aisin', 'أيسن'],
            'mobil-1' => ['Mobil 1', 'موبيل 1'],
            'mann-filter' => ['Mann-Filter', 'مان فلتر'],
            'monroe' => ['Monroe', 'مونرو'],
            'valeo' => ['Valeo', 'فاليو'],
            'gates' => ['Gates', 'جيتس'],
        ];
        Brand::whereNotIn('slug', array_keys($brandsDef))->update(['top' => 0]);
        $brandMap = [];
        foreach ($brandsDef as $slug => [$en, $ar]) {
            $b = Brand::updateOrCreate(
                ['slug' => $slug],
                [
                    'name' => $en,
                    'logo' => $svgIds['brand-' . $slug] ?? null,
                    'top' => 1,
                    'meta_title' => $en . ' Auto Parts | ecomerceNext',
                    'meta_description' => 'Genuine ' . $en . ' spare parts wholesale in Saudi Arabia.',
                ]
            );
            BrandTranslation::updateOrCreate(['brand_id' => $b->id, 'lang' => 'en'], ['name' => $en]);
            BrandTranslation::updateOrCreate(['brand_id' => $b->id, 'lang' => 'sa'], ['name' => $ar]);
            $brandMap[$slug] = $b;
        }

        // 9. Seed Verified Saudi B2B Sellers & Shops
        $sellersDef = [
            ['email' => 'riyadh.oem@ecomercenext.com', 'name' => 'Al-Riyadh Genuine Parts Co.', 'shop' => 'Al-Riyadh Genuine Parts', 'slug' => 'al-riyadh-genuine-parts', 'city' => 'Riyadh, Al-Sulay Industrial', 'phone' => '+966114829100'],
            ['email' => 'jeddah.brakes@ecomercenext.com', 'name' => 'Red Sea Auto Components', 'shop' => 'Red Sea Auto Components', 'slug' => 'red-sea-auto-components', 'city' => 'Jeddah, Kilo 2 Auto Market', 'phone' => '+966126391820'],
            ['email' => 'dammam.fleet@ecomercenext.com', 'name' => 'Eastern Province Fleet Supply', 'shop' => 'Eastern Fleet Parts Hub', 'slug' => 'eastern-fleet-parts-hub', 'city' => 'Dammam, 2nd Industrial City', 'phone' => '+966138472290'],
            ['email' => 'gulf.lubricants@ecomercenext.com', 'name' => 'Gulf Filters & Lubricants Est.', 'shop' => 'Gulf Filters & Lubricants', 'slug' => 'gulf-filters-lubricants', 'city' => 'Al-Khobar, King Fahd Rd', 'phone' => '+966138945112'],
        ];
        $sellerUsers = [];
        foreach ($sellersDef as $s) {
            $u = User::updateOrCreate(
                ['email' => $s['email']],
                [
                    'name' => $s['name'],
                    'password' => Hash::make('password123'),
                    'user_type' => 'seller',
                    'email_verified_at' => now(),
                    'phone' => $s['phone'],
                    'country' => 'Saudi Arabia',
                    'city' => $s['city'],
                ]
            );
            Shop::updateOrCreate(
                ['user_id' => $u->id],
                [
                    'name' => $s['shop'],
                    'slug' => $s['slug'],
                    'logo' => $logoId,
                    'phone' => $s['phone'],
                    'address' => $s['city'],
                    'rating' => 4.9,
                    'num_of_reviews' => 48,
                    'num_of_sale' => 320,
                    'verification_status' => 1,
                    'registration_approval' => 1,
                    'cash_on_delivery_status' => 1,
                ]
            );
            $sellerUsers[] = $u;
        }

        // 10. Seed 24 Realistic Automotive Spare Parts Products with Wholesale Tiers & Fitment
        // Unpublish legacy non-automotive products so storefront stays pure ecomerceNext automotive
        Product::whereNull('oem_number')->update(['published' => 0, 'featured' => 0, 'todays_deal' => 0]);

        $productsDef = [
            // Brakes
            ['slug' => 'brembo-ceramic-front-brake-pads-camry', 'en' => 'Brembo Ceramic Front Brake Pads Set', 'ar' => 'طقم فحمات فرامل أمامية سيراميك بريمبو', 'cat' => 'brakes-rotors', 'brand' => 'brembo', 'oem' => '04465-33471', 'part' => 'BRM-P83142', 'sku' => 'SG-BRM-001', 'type' => 'OEM', 'price' => 245, 'discount' => 12, 'sales' => 420, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'cat-brakes', 'fits' => ['toyota:camry', 'lexus:es350']],
            ['slug' => 'bosch-ventilated-front-brake-rotor-pair', 'en' => 'Bosch QuietCast Ventilated Brake Rotor Pair', 'ar' => 'زوج هوبات فرامل أمامية مهواة بوش', 'cat' => 'brakes-rotors', 'brand' => 'bosch', 'oem' => '43512-06150', 'part' => 'BSH-500112', 'sku' => 'SG-BSH-002', 'type' => 'OES', 'price' => 490, 'discount' => 15, 'sales' => 315, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'part-brake1', 'fits' => ['toyota:camry', 'toyota:corolla']],
            ['slug' => 'acdelco-heavy-duty-brake-pads-yukon-tahoe', 'en' => 'ACDelco Heavy-Duty Front Brake Pads (Yukon / Tahoe)', 'ar' => 'فحمات فرامل أمامية للخدمة الشاقة إي سي ديلكو (يوكن / تاهو)', 'cat' => 'brakes-rotors', 'brand' => 'acdelco', 'oem' => '84582192', 'part' => 'ACD-17D1363', 'sku' => 'SG-ACD-003', 'type' => 'OEM', 'price' => 360, 'discount' => 10, 'sales' => 280, 'featured' => 1, 'deal' => 0, 'min_qty' => 2, 'img' => 'part-brake2', 'fits' => ['gmc:yukon', 'chevrolet:tahoe', 'gmc:sierra']],
            // Engine
            ['slug' => 'aisin-engine-water-pump-land-cruiser', 'en' => 'Aisin Original Engine Water Pump Assembly', 'ar' => 'طرمبة ماء محرك أصلية أيسن للاندكروزر', 'cat' => 'engine-parts', 'brand' => 'aisin', 'oem' => '16100-39456', 'part' => 'AIS-WPT190', 'sku' => 'SG-AIS-004', 'type' => 'OEM', 'price' => 415, 'discount' => 8, 'sales' => 260, 'featured' => 1, 'deal' => 1, 'min_qty' => 1, 'img' => 'cat-engine', 'fits' => ['toyota:land-cruiser', 'lexus:lx570']],
            ['slug' => 'gates-timing-belt-tensioner-kit-hilux', 'en' => 'Gates PowerGrip Timing Belt & Tensioner Kit', 'ar' => 'طقم سير تايمنج وبكرة شداد جيتس للهايلوكس', 'cat' => 'engine-parts', 'brand' => 'gates', 'oem' => '13568-09131', 'part' => 'GTS-TCK257', 'sku' => 'SG-GTS-005', 'type' => 'OES', 'price' => 320, 'discount' => 14, 'sales' => 210, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'part-engine1', 'fits' => ['toyota:hilux', 'toyota:land-cruiser']],
            ['slug' => 'denso-high-pressure-fuel-injector-set', 'en' => 'Denso OEM Fuel Injector Set (4 Pieces)', 'ar' => 'طقم بخاخات وقود أصلية دينسو (٤ قطع)', 'cat' => 'engine-parts', 'brand' => 'denso', 'oem' => '23250-0T020', 'part' => 'DNS-297500', 'sku' => 'SG-DNS-006', 'type' => 'OEM', 'price' => 780, 'discount' => 10, 'sales' => 165, 'featured' => 0, 'deal' => 0, 'min_qty' => 1, 'img' => 'part-engine2', 'fits' => ['toyota:corolla', 'toyota:camry']],
            // Suspension
            ['slug' => 'kyb-excel-g-front-shock-absorber-pair', 'en' => 'KYB Excel-G Gas Front Shock Absorbers (Pair)', 'ar' => 'طقم مساعدات أمامية غاز كايابا Excel-G', 'cat' => 'suspension-steering', 'brand' => 'kyb', 'oem' => '48510-80498', 'part' => 'KYB-339282', 'sku' => 'SG-KYB-007', 'type' => 'OEM', 'price' => 540, 'discount' => 12, 'sales' => 340, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'cat-susp', 'fits' => ['toyota:camry', 'hyundai:sonata']],
            ['slug' => 'monroe-heavy-duty-rear-shocks-patrol', 'en' => 'Monroe Magnum Heavy-Duty Rear Shocks (Patrol)', 'ar' => 'مساعدات خلفية للخدمة الشاقة مونرو (باترول)', 'cat' => 'suspension-steering', 'brand' => 'monroe', 'oem' => '56200-1LA0B', 'part' => 'MNR-34768', 'sku' => 'SG-MNR-008', 'type' => 'Aftermarket', 'price' => 620, 'discount' => 15, 'sales' => 195, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'cat-susp', 'fits' => ['nissan:patrol', 'nissan:navara']],
            ['slug' => 'aisin-lower-control-arm-assembly-elantra', 'en' => 'Lower Control Arm with Ball Joint (Elantra / Tucson)', 'ar' => 'مقص سفلي مع جوزة كامل (إلنترا / توسان)', 'cat' => 'suspension-steering', 'brand' => 'aisin', 'oem' => '54500-F2000', 'part' => 'AIS-LCA440', 'sku' => 'SG-AIS-009', 'type' => 'OES', 'price' => 285, 'discount' => 0, 'sales' => 150, 'featured' => 0, 'deal' => 0, 'min_qty' => 2, 'img' => 'part-shop1', 'fits' => ['hyundai:elantra', 'hyundai:tucson', 'kia:sportage']],
            // Filters & Fluids
            ['slug' => 'mann-filter-oil-filter-case-10pcs', 'en' => 'Mann-Filter Spin-On Oil Filter Wholesale Pack (10 Pcs)', 'ar' => 'كرتون فلاتر زيت مان فلتر للجملة (١٠ حبات)', 'cat' => 'filters-fluids', 'brand' => 'mann-filter', 'oem' => '90915-YZZD2', 'part' => 'MNN-W71283', 'sku' => 'SG-MNN-010', 'type' => 'OEM', 'price' => 185, 'discount' => 10, 'sales' => 580, 'featured' => 1, 'deal' => 1, 'min_qty' => 1, 'img' => 'cat-filters', 'fits' => ['toyota:camry', 'toyota:hilux', 'toyota:land-cruiser']],
            ['slug' => 'mobil-1-5w30-full-synthetic-carton', 'en' => 'Mobil 1 5W-30 Advanced Full Synthetic (Carton 12x1L)', 'ar' => 'كرتون زيت محرك موبيل ١ تخليقي بالكامل 5W-30 (١٢ لتر)', 'cat' => 'filters-fluids', 'brand' => 'mobil-1', 'oem' => 'M1-5W30-12L', 'part' => 'MOB-124311', 'sku' => 'SG-MOB-011', 'type' => 'OEM', 'price' => 440, 'discount' => 18, 'sales' => 640, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'part-oil1', 'fits' => ['toyota:camry', 'hyundai:elantra', 'gmc:yukon', 'ford:f-150']],
            ['slug' => 'bosch-cabin-engine-air-filter-bundle', 'en' => 'Bosch HEPA Cabin & Engine Air Filter Kit', 'ar' => 'طقم فلتر مكيف وفلتر هواء محرك بوش HEPA', 'cat' => 'filters-fluids', 'brand' => 'bosch', 'oem' => '17801-0P051', 'part' => 'BSH-AF9204', 'sku' => 'SG-BSH-012', 'type' => 'OES', 'price' => 135, 'discount' => 5, 'sales' => 290, 'featured' => 0, 'deal' => 0, 'min_qty' => 5, 'img' => 'cat-filters', 'fits' => ['toyota:land-cruiser', 'lexus:lx570', 'nissan:patrol']],
            // Electrical & Ignition
            ['slug' => 'ngk-laser-iridium-spark-plugs-set-4', 'en' => 'NGK Laser Iridium Spark Plugs (Box of 4)', 'ar' => 'بواجي ليزر إيريديوم إن جي كي (طقم ٤ حبات)', 'cat' => 'electrical-ignition', 'brand' => 'ngk', 'oem' => '90919-01253', 'part' => 'NGK-ILKAR7B11', 'sku' => 'SG-NGK-013', 'type' => 'OEM', 'price' => 195, 'discount' => 10, 'sales' => 510, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'cat-elec', 'fits' => ['toyota:camry', 'toyota:corolla', 'honda:accord']],
            ['slug' => 'denso-ignition-coil-pack-v6-v8', 'en' => 'Denso Direct Ignition Coil Pack Assembly', 'ar' => 'كويل إشعال أصلي دينسو لمحركات V6 و V8', 'cat' => 'electrical-ignition', 'brand' => 'denso', 'oem' => '90919-02255', 'part' => 'DNS-6731309', 'sku' => 'SG-DNS-014', 'type' => 'OEM', 'price' => 210, 'discount' => 8, 'sales' => 245, 'featured' => 0, 'deal' => 0, 'min_qty' => 4, 'img' => 'cat-elec', 'fits' => ['toyota:land-cruiser', 'lexus:es350', 'lexus:lx570']],
            ['slug' => 'valeo-150a-alternator-assembly', 'en' => 'Valeo 150A High-Output Alternator', 'ar' => 'دينمو شحن فاليو عالي القدرة ١٥٠ أمبير', 'cat' => 'electrical-ignition', 'brand' => 'valeo', 'oem' => '37300-2E721', 'part' => 'VLO-439821', 'sku' => 'SG-VLO-015', 'type' => 'OES', 'price' => 890, 'discount' => 12, 'sales' => 130, 'featured' => 1, 'deal' => 0, 'min_qty' => 1, 'img' => 'part-engine1', 'fits' => ['hyundai:elantra', 'hyundai:sonata', 'kia:k5']],
            // Cooling & AC
            ['slug' => 'denso-desert-spec-ac-compressor', 'en' => 'Denso Gulf-Spec AC Compressor Assembly', 'ar' => 'كمبروسر مكيف أصلي دينسو مواصفات الخليج', 'cat' => 'cooling-system', 'brand' => 'denso', 'oem' => '88310-06440', 'part' => 'DNS-4711022', 'sku' => 'SG-DNS-016', 'type' => 'OEM', 'price' => 1350, 'discount' => 15, 'sales' => 390, 'featured' => 1, 'deal' => 1, 'min_qty' => 1, 'img' => 'cat-cooling', 'fits' => ['toyota:camry', 'toyota:hilux', 'toyota:land-cruiser']],
            ['slug' => 'valeo-aluminum-radiator-gulf-cooling', 'en' => 'Valeo Heavy-Duty Aluminum Radiator (Gulf Cooling)', 'ar' => 'رديتر ألمنيوم للخدمة الشاقة فاليو (تبريد خليجي)', 'cat' => 'cooling-system', 'brand' => 'valeo', 'oem' => '21460-1LA0A', 'part' => 'VLO-735610', 'sku' => 'SG-VLO-017', 'type' => 'OES', 'price' => 760, 'discount' => 10, 'sales' => 205, 'featured' => 0, 'deal' => 1, 'min_qty' => 1, 'img' => 'cat-cooling', 'fits' => ['nissan:patrol', 'nissan:altima', 'ford:f-150']],
            // Lighting
            ['slug' => 'valeo-full-led-headlight-assembly', 'en' => 'Valeo OEM Full-LED Headlight Assembly (Right)', 'ar' => 'شمعة أمامية LED كاملة أصلية فاليو (يمين)', 'cat' => 'body-lighting', 'brand' => 'valeo', 'oem' => '81110-06C40', 'part' => 'VLO-047512', 'sku' => 'SG-VLO-018', 'type' => 'OEM', 'price' => 1180, 'discount' => 10, 'sales' => 145, 'featured' => 1, 'deal' => 0, 'min_qty' => 1, 'img' => 'cat-lighting', 'fits' => ['toyota:camry', 'mercedes-benz:e-class']],
            ['slug' => 'bosch-led-fog-lamp-kit-pair', 'en' => 'Bosch High-Beam LED Fog Lamp Kit (Pair)', 'ar' => 'طقم كشافات ضباب LED عالية السطوع بوش (زوج)', 'cat' => 'body-lighting', 'brand' => 'bosch', 'oem' => '81210-48051', 'part' => 'BSH-031820', 'sku' => 'SG-BSH-019', 'type' => 'Aftermarket', 'price' => 295, 'discount' => 20, 'sales' => 225, 'featured' => 0, 'deal' => 1, 'min_qty' => 2, 'img' => 'part-light1', 'fits' => ['toyota:hilux', 'toyota:land-cruiser', 'gmc:yukon']],
            // Transmission
            ['slug' => 'aisin-complete-clutch-kit-hilux-diesel', 'en' => 'Aisin Complete 3-Piece Clutch Kit (Hilux 2.8D)', 'ar' => 'طقم كلتش كامل ٣ قطع أيسن (هايلوكس ديزل 2.8)', 'cat' => 'transmission-clutch', 'brand' => 'aisin', 'oem' => '31210-0K280', 'part' => 'AIS-KT326R', 'sku' => 'SG-AIS-020', 'type' => 'OEM', 'price' => 940, 'discount' => 12, 'sales' => 178, 'featured' => 1, 'deal' => 1, 'min_qty' => 1, 'img' => 'cat-trans', 'fits' => ['toyota:hilux', 'nissan:navara']],
            ['slug' => 'acdelco-automatic-transmission-filter-kit', 'en' => 'ACDelco 10-Speed Automatic Transmission Filter & Gasket', 'ar' => 'فلتر قير أوتوماتيك مع وجيه أصلي إي سي ديلكو', 'cat' => 'transmission-clutch', 'brand' => 'acdelco', 'oem' => '24295812', 'part' => 'ACD-TF937', 'sku' => 'SG-ACD-021', 'type' => 'OEM', 'price' => 220, 'discount' => 0, 'sales' => 160, 'featured' => 0, 'deal' => 0, 'min_qty' => 3, 'img' => 'part-engine2', 'fits' => ['gmc:yukon', 'chevrolet:tahoe', 'chevrolet:silverado']],
            // Batteries & Starters
            ['slug' => 'acdelco-agm-80ah-gulf-battery', 'en' => 'ACDelco AGM 80Ah High-Heat Gulf Spec Battery', 'ar' => 'بطارية إي سي ديلكو AGM 80 أمبير مقاومة للحرارة العالية', 'cat' => 'batteries-starters', 'brand' => 'acdelco', 'oem' => '48AGM-80AH', 'part' => 'ACD-LN4AGM', 'sku' => 'SG-ACD-022', 'type' => 'OEM', 'price' => 560, 'discount' => 14, 'sales' => 460, 'featured' => 1, 'deal' => 1, 'min_qty' => 2, 'img' => 'cat-battery', 'fits' => ['gmc:yukon', 'chevrolet:tahoe', 'ford:expedition', 'mercedes-benz:e-class']],
            ['slug' => 'bosch-heavy-duty-starter-motor', 'en' => 'Bosch Heavy-Duty Gear Reduction Starter Motor', 'ar' => 'سلف تشغيل للخدمة الشاقة بوش', 'cat' => 'batteries-starters', 'brand' => 'bosch', 'oem' => '28100-31070', 'part' => 'BSH-SR3294X', 'sku' => 'SG-BSH-023', 'type' => 'OES', 'price' => 680, 'discount' => 8, 'sales' => 140, 'featured' => 0, 'deal' => 0, 'min_qty' => 1, 'img' => 'cat-battery', 'fits' => ['toyota:land-cruiser', 'lexus:lx570']],
            // Wheels & Bearings
            ['slug' => 'kyb-front-wheel-hub-bearing-assembly', 'en' => 'OEM Sealed Front Wheel Hub & Bearing Assembly', 'ar' => 'فلنجة ورمان كفر أمامي أصلي مغلق', 'cat' => 'wheels-tires', 'brand' => 'kyb', 'oem' => '43550-06040', 'part' => 'KYB-WHB910', 'sku' => 'SG-KYB-024', 'type' => 'OEM', 'price' => 310, 'discount' => 10, 'sales' => 270, 'featured' => 1, 'deal' => 0, 'min_qty' => 2, 'img' => 'cat-wheels', 'fits' => ['toyota:camry', 'honda:accord', 'ford:taurus']],
        ];

        $seededProducts = [];
        foreach ($productsDef as $idx => $p) {
            $seller = $sellerUsers[$idx % count($sellerUsers)];
            $cat = $categoryMap[$p['cat']];
            $brand = $brandMap[$p['brand']];
            $imgId = $photoIds[$p['img']] ?? ($photoIds['cat-engine'] ?? null);
            $galleryIds = implode(',', array_filter([
                $imgId,
                $photoIds['part-shop1'] ?? null,
                $photoIds['part-engine2'] ?? null,
            ]));

            $product = Product::updateOrCreate(
                ['slug' => $p['slug']],
                [
                    'name' => $p['en'],
                    'added_by' => 'seller',
                    'user_id' => $seller->id,
                    'category_id' => $cat->id,
                    'brand_id' => $brand->id,
                    'photos' => $galleryIds,
                    'thumbnail_img' => $imgId,
                    'tags' => implode(',', [$p['oem'], $p['part'], $p['sku'], $brand->name, $cat->name]),
                    'description' => '<p>Genuine ' . $brand->name . ' ' . $p['en'] . ' engineered for Gulf climate durability and Saudi B2B fleet reliability. Direct OEM replacement (' . $p['oem'] . ') backed by 12-month supplier warranty and ZATCA-compliant VAT invoicing.</p>',
                    'unit_price' => $p['price'],
                    'purchase_price' => round($p['price'] * 0.68, 2),
                    'variant_product' => 0,
                    'attributes' => '[]',
                    'choice_options' => '[]',
                    'colors' => '[]',
                    'todays_deal' => $p['deal'],
                    'published' => 1,
                    'approved' => 1,
                    'stock_visibility_state' => 'quantity',
                    'cash_on_delivery' => 1,
                    'featured' => $p['featured'],
                    'current_stock' => 140 + ($idx * 15),
                    'unit' => 'pc',
                    'min_qty' => $p['min_qty'],
                    'low_stock_quantity' => 10,
                    'discount' => $p['discount'],
                    'discount_type' => 'percent',
                    'shipping_type' => 'flat_rate',
                    'shipping_cost' => 25,
                    'est_shipping_days' => 2,
                    'num_of_sale' => $p['sales'],
                    'meta_title' => $p['en'] . ' (' . $p['oem'] . ') | ecomerceNext',
                    'meta_description' => 'Order ' . $p['en'] . ' OEM ' . $p['oem'] . ' wholesale in Saudi Arabia with fast Kingdom-wide delivery.',
                    'meta_img' => $imgId,
                    'rating' => 4.8,
                    'oem_number' => $p['oem'],
                    'part_number' => $p['part'],
                    'part_condition' => 'new',
                    'part_type' => $p['type'],
                    'warranty_text' => '12 Months Saudi Distributor Warranty',
                    'wholesale_product' => 1,
                    'digital' => 0,
                    'auction_product' => 0,
                ]
            );

            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => 'en'],
                [
                    'name' => $p['en'],
                    'unit' => 'pc',
                    'description' => '<p>Genuine ' . $brand->name . ' ' . $p['en'] . ' engineered for Gulf climate durability. Direct OEM fitment (' . $p['oem'] . ') with tiered B2B wholesale pricing and ZATCA VAT invoicing.</p>',
                ]
            );
            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => 'sa'],
                [
                    'name' => $p['ar'],
                    'unit' => 'قطعة',
                    'description' => '<p>قطعة غيار أصلية ' . $p['ar'] . ' مطابقة لمواصفات المصنع برقم OEM (' . $p['oem'] . ') ومصممة لتحمل الأجواء الخليجية، مع أسعار جملة متدرجة وفواتير ضريبية متوافقة مع هيئة الزكاة والضريبة والجمارك.</p>',
                ]
            );

            DB::table('product_categories')->updateOrInsert(
                ['product_id' => $product->id, 'category_id' => $cat->id],
                ['product_id' => $product->id, 'category_id' => $cat->id]
            );

            $stock = ProductStock::updateOrCreate(
                ['product_id' => $product->id, 'variant' => ''],
                [
                    'sku' => $p['sku'],
                    'price' => $p['price'],
                    'qty' => 140 + ($idx * 15),
                ]
            );

            // Seed 3 B2B Wholesale Quantity Tiers
            WholesalePrice::where('product_stock_id', $stock->id)->delete();
            $tiers = [
                ['min_qty' => 5, 'max_qty' => 19, 'price' => round($p['price'] * 0.90, 2)],
                ['min_qty' => 20, 'max_qty' => 49, 'price' => round($p['price'] * 0.82, 2)],
                ['min_qty' => 50, 'max_qty' => 9999, 'price' => round($p['price'] * 0.74, 2)],
            ];
            foreach ($tiers as $t) {
                WholesalePrice::create([
                    'product_stock_id' => $stock->id,
                    'min_qty' => $t['min_qty'],
                    'max_qty' => $t['max_qty'],
                    'price' => $t['price'],
                ]);
            }

            // 15% Saudi VAT mapping
            ProductTax::updateOrCreate(
                ['product_id' => $product->id, 'tax_id' => $vatTax->id],
                ['tax' => 15, 'tax_type' => 'percent']
            );

            // Vehicle fitments
            ProductVehicleFitment::where('product_id', $product->id)->delete();
            foreach ($p['fits'] as $fitKey) {
                if (!isset($modelMap[$fitKey])) continue;
                $fm = $modelMap[$fitKey];
                ProductVehicleFitment::create([
                    'product_id' => $product->id,
                    'vehicle_make_id' => $fm['make_id'],
                    'vehicle_model_id' => $fm['model_id'],
                    'vehicle_year_id' => $fm['year_id'],
                    'vehicle_engine_id' => $fm['engine_id'],
                ]);
            }

            $seededProducts[] = $product;
        }

        // 11. Active B2B Wholesale Flash Deal
        $flashDeal = FlashDeal::updateOrCreate(
            ['slug' => 'saudi-b2b-wholesale-deals'],
            [
                'title' => 'Saudi B2B Wholesale Deals',
                'start_date' => now()->subDay()->timestamp,
                'end_date' => now()->addDays(14)->timestamp,
                'status' => 1,
                'featured' => 1,
                'background_color' => '#111111',
                'text_color' => 'white',
                'banner' => $photoIds['hero-2'] ?? null,
            ]
        );
        foreach (array_slice($seededProducts, 0, 8) as $fp) {
            FlashDealProduct::updateOrCreate(
                ['flash_deal_id' => $flashDeal->id, 'product_id' => $fp->id],
                ['discount' => max(10, (int) $fp->discount), 'discount_type' => 'percent']
            );
        }

        // 12. Top Announcement Bars (AR + EN)
        TopBanner::query()->delete();
        $topBanners = [
            [
                'badge_en' => 'B2B WHOLESALE',
                'badge_ar' => 'جملة الأعمال',
                'content' => 'Same-day dispatch from Riyadh, Jeddah & Dammam warehouses — Tiered wholesale pricing up to 26% off.',
                'content_ar' => 'شحن في نفس اليوم من مستودعات الرياض وجدة والدمام — أسعار جملة متدرجة بخصم يصل إلى ٢٦٪ للورش والموزعين.',
                'link' => '/business/register',
                'sort_order' => 1,
            ],
            [
                'badge_en' => 'ZATCA VAT',
                'badge_ar' => 'فواتير ضريبية',
                'content' => '100% genuine OEM & OES spare parts with ZATCA-compliant e-invoices and bulk SKU ordering.',
                'content_ar' => 'قطع غيار أصلية ١٠٠٪ مع فواتير ضريبية إلكترونية متوافقة مع الزكاة والضريبة وطلب سريع برقم القطعة.',
                'link' => '/quick-order',
                'sort_order' => 2,
            ],
        ];
        foreach ($topBanners as $tb) {
            TopBanner::create(array_merge($tb, ['is_active' => true]));
        }

        // 13. Testimonials (Saudi Workshops & Wholesalers)
        Testimonial::query()->delete();
        $testimonials = [
            [
                'author_name_en' => 'Eng. Khalid Al-Otaibi',
                'author_name_ar' => 'م. خالد العتيبي',
                'company_en' => 'Al-Otaibi Modern Auto Service – Riyadh',
                'company_ar' => 'مراكز العتيبي الحديثة لصيانة السيارات – الرياض',
                'role_en' => 'Operations Director',
                'role_ar' => 'مدير التشغيل',
                'quote_en' => 'ecomerceNext cut our daily part sourcing time in half. Searching by OEM number and ordering bulk brake and filter packs directly with instant VAT invoices transformed our workshop purchasing.',
                'quote_ar' => 'وفّرت لنا إيكوميرس نكست نصف وقت البحث اليومي عن القطع. البحث برقم OEM وطلب كراتين الفلاتر والفحمات بأسعار الجملة مع الفواتير الضريبية الفورية أحدث فرقاً كبيراً في ورشتنا.',
                'rating' => 5,
                'sort_order' => 1,
            ],
            [
                'author_name_en' => 'Abdullah Al-Ghamdi',
                'author_name_ar' => 'عبدالله الغامدي',
                'company_en' => 'Western Region Auto Parts Wholesale – Jeddah',
                'company_ar' => 'مؤسسة الغربية لقطع غيار السيارات بالجملة – جدة',
                'role_en' => 'Procurement Manager',
                'role_ar' => 'مدير المشتريات',
                'quote_en' => 'Consistent stock availability on Toyota, Hyundai, and GMC fast-moving parts plus transparent quantity tiers let us replenish our branches across Jeddah and Makkah without delays.',
                'quote_ar' => 'توفّر المخزون المستمر لقطع تويوتا وهيونداي وجمس مع وضوح شرائح أسعار الجملة ساعدنا على تغذية فروعنا في جدة ومكة بدون أي تأخير.',
                'rating' => 5,
                'sort_order' => 2,
            ],
            [
                'author_name_en' => 'Tariq Al-Dosari',
                'author_name_ar' => 'طارق الدوسري',
                'company_en' => 'Eastern Fleet Maintenance Group – Dammam',
                'company_ar' => 'مجموعة الشرقية لصيانة الأساطيل – الدمام',
                'role_en' => 'Fleet Maintenance Lead',
                'role_ar' => 'رئيس صيانة الأساطيل',
                'quote_en' => 'The vehicle fitment verification and Quick Order by SKU feature eliminated wrong-part returns for our 180-vehicle commercial fleet. Reliable B2B support team.',
                'quote_ar' => 'ميزة التحقق من توافق المركبة والطلب السريع برقم SKU أنهت مشكلة المرتجعات لأسطولنا المكوّن من ١٨٠ مركبة. فريق دعم أعمال احترافي وسريع الاستجابة.',
                'rating' => 5,
                'sort_order' => 3,
            ],
        ];
        foreach ($testimonials as $t) {
            Testimonial::create(array_merge($t, ['is_active' => true]));
        }

        // 14. Business Partners
        Partner::query()->delete();
        $partnersDef = [
            ['slug' => 'al-jazirah-fleet', 'en' => 'Al-Jazirah Fleet KSA', 'ar' => 'أسطول الجزيرة السعودية'],
            ['slug' => 'riyadh-pro-service', 'en' => 'Riyadh Pro Service Centers', 'ar' => 'مراكز الرياض برو للصيانة'],
            ['slug' => 'gulf-express-cargo', 'en' => 'Gulf Express Logistics', 'ar' => 'الخليج إكسبريس للوجستيات'],
            ['slug' => 'jeddah-auto-group', 'en' => 'Jeddah Auto Distribution', 'ar' => 'مجموعة جدة لتوزيع القطع'],
            ['slug' => 'eastern-fleet-co', 'en' => 'Eastern Fleet Co.', 'ar' => 'شركة أسطول الشرقية'],
            ['slug' => 'saudi-heavy-motors', 'en' => 'Saudi Heavy Workshops', 'ar' => 'ورش السعودية للمركبات'],
        ];
        foreach ($partnersDef as $i => $pr) {
            Partner::create([
                'name_en' => $pr['en'],
                'name_ar' => $pr['ar'],
                'logo' => 'uploads/all/ecomercenext/logos/partner-' . $pr['slug'] . '.svg',
                'url' => '#',
                'sort_order' => $i + 1,
                'is_active' => true,
            ]);
        }

        // 15. Seed Dynamic 17-Section Homepage Configuration (managed via Admin Panel)
        $sections = [
            [
                'key' => 'hero',
                'title_en' => 'Automotive Hero Banner',
                'title_ar' => 'البانر الرئيسي للسيارات',
                'subtitle_en' => 'Primary hero showcase with slides and OEM lookup',
                'subtitle_ar' => 'العرض الرئيسي مع شرائح الترويج والبحث السريع برقم OEM',
                'sort_order' => 1,
                'config' => [
                    'slides' => [
                        [
                            'badge_en' => 'SAUDI ARABIA B2B AUTO PARTS MARKETPLACE',
                            'badge_ar' => 'سوق الجملة الأول لقطع غيار السيارات في السعودية',
                            'title_en' => 'Genuine OEM & Wholesale Auto Parts Built for Saudi Workshops',
                            'title_ar' => 'قطع غيار أصلية وجملة مصممة لورش وموزعي السيارات في السعودية',
                            'desc_en' => 'Source verified spare parts by OEM number, SKU, or vehicle fitment with instant tiered wholesale pricing and Kingdom-wide express dispatch.',
                            'desc_ar' => 'اطلب قطع الغيار المعتمدة برقم OEM أو SKU أو نوع المركبة مع أسعار جملة متدرجة وشحن سريع لجميع مناطق المملكة.',
                            'cta1_label_en' => 'Explore Catalog',
                            'cta1_label_ar' => 'تصفح الكتالوج',
                            'cta1_url' => '/search',
                            'cta2_label_en' => 'Open B2B Account',
                            'cta2_label_ar' => 'سجّل حساب أعمال',
                            'cta2_url' => '/business/register',
                            'image' => $photoIds['hero-1'] ?? null,
                        ],
                        [
                            'badge_en' => 'BULK FLEET & WHOLESALE PRICING',
                            'badge_ar' => 'أسعار جملة متدرجة للأساطيل والموزعين',
                            'title_en' => 'Order 50+ SKUs in Seconds with Tiered Discounts up to 26%',
                            'title_ar' => 'اطلب عشرات القطع في ثوانٍ مع خصومات جملة تصل إلى ٢٦٪',
                            'desc_en' => 'Dedicated wholesale tiers for Toyota, Hyundai, Nissan, GMC, and Ford fast-moving maintenance parts with ZATCA VAT invoicing.',
                            'desc_ar' => 'شرائح أسعار جملة مخصصة لقطع تويوتا وهيونداي ونيسان وجمس وفورد الأكثر طلباً مع فواتير ضريبية إلكترونية.',
                            'cta1_label_en' => 'Quick Order by SKU',
                            'cta1_label_ar' => 'طلب سريع برقم القطعة',
                            'cta1_url' => '/quick-order',
                            'cta2_label_en' => 'Request Quotation (RFQ)',
                            'cta2_label_ar' => 'اطلب عرض سعر',
                            'cta2_url' => '/rfq',
                            'image' => $photoIds['hero-2'] ?? null,
                        ],
                    ],
                ],
            ],
            [
                'key' => 'vehicle_finder',
                'title_en' => 'Find Parts by Vehicle',
                'title_ar' => 'ابحث عن القطع حسب مركبتك',
                'subtitle_en' => 'Select make, model, year, and engine to view guaranteed compatible spare parts.',
                'subtitle_ar' => 'اختر الشركة المصنعة والموديل وسنة الصنع والمحرك لعرض القطع المتوافقة بدقة.',
                'sort_order' => 2,
                'config' => [],
            ],
            [
                'key' => 'categories',
                'title_en' => 'Shop by Categories',
                'title_ar' => 'تسوّق حسب الأقسام',
                'subtitle_en' => 'Fast-moving mechanical, electrical, and maintenance spare parts stocked in KSA.',
                'subtitle_ar' => 'أقسام قطع الغيار الميكانيكية والكهربائية وقطع الصيانة الدورية الجاهزة للشحن في المملكة.',
                'sort_order' => 3,
                'config' => ['limit' => 10, 'selected_ids' => []],
            ],
            [
                'key' => 'vehicle_manufacturers',
                'title_en' => 'Shop by Vehicle Manufacturers',
                'title_ar' => 'تسوّق حسب مصنّعي السيارات',
                'subtitle_en' => 'Direct OEM and OES spare parts coverage for the Kingdom’s top vehicle makes.',
                'subtitle_ar' => 'تغطية شاملة لقطع الغيار الأصلية والبديلة المعتمدة لأكثر السيارات انتشاراً في السعودية.',
                'sort_order' => 4,
                'config' => ['limit' => 10, 'selected_ids' => []],
            ],
            [
                'key' => 'featured_products',
                'title_en' => 'Featured Spare Parts',
                'title_ar' => 'القطع المميزة',
                'subtitle_en' => 'High-demand OEM and OES components with tiered B2B wholesale pricing.',
                'subtitle_ar' => 'أبرز قطع الغيار الأصلية والبديلة المعتمدة بأسعار جملة متدرجة.',
                'sort_order' => 5,
                'config' => ['limit' => 8, 'selected_ids' => []],
            ],
            [
                'key' => 'wholesale_deals',
                'title_en' => 'Special Offers & Wholesale Deals',
                'title_ar' => 'العروض الخاصة وصفقات الجملة',
                'subtitle_en' => 'Limited-time bulk discounts for Saudi workshops, retailers, and fleet operators.',
                'subtitle_ar' => 'خصومات كميات لفترة محدودة لورش الصيانة وتجار التجزئة ومديري الأساطيل.',
                'sort_order' => 6,
                'config' => ['limit' => 6],
            ],
            [
                'key' => 'best_selling',
                'title_en' => 'Best-Selling Products',
                'title_ar' => 'الأكثر مبيعاً',
                'subtitle_en' => 'Most reordered maintenance and repair parts across our Saudi B2B network.',
                'subtitle_ar' => 'أكثر قطع الصيانة والإصلاح طلباً وإعادة طلب عبر شبكة عملائنا في المملكة.',
                'sort_order' => 7,
                'config' => ['limit' => 8],
            ],
            [
                'key' => 'new_arrivals',
                'title_en' => 'New Arrivals',
                'title_ar' => 'وصل حديثاً',
                'subtitle_en' => 'Latest warehouse stock additions ready for immediate dispatch.',
                'subtitle_ar' => 'أحدث الإضافات في مستودعاتنا الجاهزة للشحن الفوري.',
                'sort_order' => 8,
                'config' => ['limit' => 8],
            ],
            [
                'key' => 'parts_manufacturers',
                'title_en' => 'Shop by Spare Parts Manufacturers',
                'title_ar' => 'تسوّق حسب مصنّعي قطع الغيار',
                'subtitle_en' => 'Authorized global OEM and aftermarket brands trusted by professionals.',
                'subtitle_ar' => 'علامات تجارية عالمية أصلية ومعتمدة يثق بها المختصون.',
                'sort_order' => 9,
                'config' => ['limit' => 12, 'selected_ids' => []],
            ],
            [
                'key' => 'why_ecomercenext',
                'title_en' => 'Why Choose ecomerceNext',
                'title_ar' => 'لماذا تختار إيكوميرس نكست؟',
                'subtitle_en' => 'Built specifically for automotive wholesalers, workshops, and fleet procurement teams in Saudi Arabia.',
                'subtitle_ar' => 'منصة مصممة خصيصاً لتجار الجملة وورش الصيانة وفرق مشتريات الأساطيل في المملكة العربية السعودية.',
                'sort_order' => 10,
                'config' => [
                    'pillars' => [
                        ['icon' => 'la-shield-alt', 'title_en' => 'Verified OEM & OES Sourcing', 'title_ar' => 'مصادر أصلية ومعتمدة ١٠٠٪', 'desc_en' => 'Every SKU is cross-checked by OEM part number and backed by Saudi distributor warranty.', 'desc_ar' => 'كل قطعة مطابقة لرقم OEM الأصلي ومغطاة بضمان الموزع المعتمد داخل المملكة.'],
                        ['icon' => 'la-layer-group', 'title_en' => 'Tiered Wholesale Pricing', 'title_ar' => 'أسعار جملة متدرجة وشفافة', 'desc_en' => 'Automatic volume price breaks for 5+, 20+, and 50+ units plus approved B2B group rates.', 'desc_ar' => 'خصومات كميات تلقائية بدءاً من ٥ و ٢٠ و ٥٠ قطعة مع أسعار خاصة لحسابات الأعمال المعتمدة.'],
                        ['icon' => 'la-shipping-fast', 'title_en' => 'Kingdom-Wide Express Dispatch', 'title_ar' => 'توصيل سريع لجميع مناطق المملكة', 'desc_en' => 'Same-day fulfillment from Riyadh, Jeddah, and Dammam logistics hubs.', 'desc_ar' => 'تجهيز وشحن في نفس اليوم من مراكزنا اللوجستية في الرياض وجدة والدمام.'],
                        ['icon' => 'la-file-invoice-dollar', 'title_en' => 'ZATCA VAT & PO Support', 'title_ar' => 'فواتير زكاة وضريبة وأوامر شراء', 'desc_en' => 'Instant 15% VAT e-invoices, Purchase Order (PO) tracking, and dedicated RFQ desk.', 'desc_ar' => 'فواتير ضريبية إلكترونية فورية، دعم أرقام أوامر الشراء PO، ومكتب مخصص لعروض الأسعار.'],
                    ],
                ],
            ],
            [
                'key' => 'b2b_cta',
                'title_en' => 'Grow Your Automotive Business with a ecomerceNext B2B Account',
                'title_ar' => 'طوّر أعمالك مع حساب الأعمال المعتمد في إيكوميرس نكست',
                'subtitle_en' => 'Register with your Saudi Commercial Registration (CR) and VAT number to unlock wholesale pricing, bulk SKU ordering, and priority dispatch.',
                'subtitle_ar' => 'سجّل بالسجل التجاري والرقم الضريبي لتفعيل أسعار الجملة، الطلب السريع بالكميات، وأولوية الشحن.',
                'sort_order' => 11,
                'config' => [],
            ],
            [
                'key' => 'testimonials',
                'title_en' => 'Trusted by Saudi Workshops & Wholesalers',
                'title_ar' => 'شهادات شركائنا من الورش وتجار الجملة',
                'subtitle_en' => 'Hear from procurement leaders and workshop directors purchasing daily on ecomerceNext.',
                'subtitle_ar' => 'آراء مديري المشتريات وورش الصيانة الذين يعتمدون يومياً على إيكوميرس نكست.',
                'sort_order' => 12,
                'config' => ['limit' => 3],
            ],
            [
                'key' => 'partners',
                'title_en' => 'Our Business Partners',
                'title_ar' => 'شركاء النجاح والأعمال',
                'subtitle_en' => 'Supplying leading Saudi fleet operators, service networks, and regional distributors.',
                'subtitle_ar' => 'نخدم أبرز مشغلي الأساطيل ومراكز الصيانة والموزعين الإقليميين في المملكة.',
                'sort_order' => 13,
                'config' => ['limit' => 6],
            ],
            [
                'key' => 'newsletter',
                'title_en' => 'Receive Weekly Wholesale Price Lists & New Stock Alerts',
                'title_ar' => 'احصل على قوائم أسعار الجملة الأسبوعية وتنبيهات المخزون الجديد',
                'subtitle_en' => 'Join 2,400+ Saudi automotive buyers receiving direct B2B promotions and arrival sheets.',
                'subtitle_ar' => 'انضم إلى أكثر من ٢٬٤٠٠ مشترٍ في قطاع السيارات للحصول على عروض الجملة المباشرة.',
                'sort_order' => 14,
                'config' => [],
            ],
        ];
        foreach ($sections as $sec) {
            HomepageSection::updateOrCreate(
                ['key' => $sec['key']],
                [
                    'title_en' => $sec['title_en'],
                    'title_ar' => $sec['title_ar'],
                    'subtitle_en' => $sec['subtitle_en'],
                    'subtitle_ar' => $sec['subtitle_ar'],
                    'sort_order' => $sec['sort_order'],
                    'is_enabled' => true,
                    'config' => $sec['config'],
                ]
            );
        }

        // 16. Update Header Menu Items to Automotive Navigation
        HeaderMenuItem::query()->delete();
        $menuRows = [
            ['label' => 'Home', 'type' => 'custom', 'link' => '/', 'sort_order' => 1],
            ['label' => 'Catalog', 'type' => 'custom', 'link' => '/search', 'sort_order' => 2],
            ['label' => 'Brands', 'type' => 'custom', 'link' => '/brands', 'sort_order' => 3],
            ['label' => 'Wholesale Deals', 'type' => 'custom', 'link' => '/flash-deals', 'sort_order' => 4],
            ['label' => 'Quick Order', 'type' => 'custom', 'link' => '/quick-order', 'sort_order' => 5],
            ['label' => 'Request Quote (RFQ)', 'type' => 'custom', 'link' => '/rfq', 'sort_order' => 6],
        ];
        foreach ($menuRows as $mr) {
            HeaderMenuItem::create(array_merge($mr, ['parent_id' => 0, 'is_active' => 1, 'show_children' => 1, 'target' => '_self']));
        }

        // 17. Seed Key Arabic (sa) UI Translations
        $arTranslations = [
            'Home' => 'الرئيسية',
            'Catalog' => 'الكتالوج',
            'All Categories' => 'جميع الأقسام',
            'Categories' => 'الأقسام',
            'Brands' => 'العلامات التجارية',
            'Wholesale Deals' => 'صفقات الجملة',
            'Quick Order' => 'طلب سريع (SKU)',
            'Quick Order by SKU' => 'طلب سريع برقم القطعة',
            'Request Quote' => 'طلب عرض سعر',
            'Request Quote (RFQ)' => 'طلب عرض سعر (RFQ)',
            'Request Bulk Quote' => 'اطلب عرض سعر للكميات',
            'B2B Registration' => 'تسجيل حساب أعمال',
            'Open B2B Account' => 'افتح حساب أعمال',
            'Search by Part Name, SKU or OEM Number...' => 'ابحث باسم القطعة أو رقم SKU أو رقم OEM...',
            'Search' => 'بحث',
            'Login' => 'تسجيل الدخول',
            'Registration' => 'إنشاء حساب',
            'My Account' => 'حسابي',
            'Dashboard' => 'لوحة التحكم',
            'Purchase History' => 'سجل الطلبات',
            'Logout' => 'تسجيل الخروج',
            'Wishlist' => 'المفضلة',
            'Compare' => 'المقارنة',
            'Cart' => 'السلة',
            'Add to Cart' => 'أضف للسلة',
            'Added to cart' => 'تمت الإضافة إلى السلة',
            'In Stock' => 'متوفر بالمخزون',
            'Out of Stock' => 'غير متوفر',
            'View All' => 'عرض الكل',
            'View Details' => 'عرض التفاصيل',
            'Make' => 'الشركة المصنعة',
            'Model' => 'الموديل',
            'Year' => 'سنة الصنع',
            'Engine' => 'المحرك',
            'Select Make' => 'اختر الشركة المصنعة',
            'Select Model' => 'اختر الموديل',
            'Select Year' => 'اختر السنة',
            'Any Engine' => 'أي محرك',
            'Find Compatible Parts' => 'عرض القطع المتوافقة',
            'Clear vehicle' => 'مسح المركبة',
            'Parts' => 'قطعة',
            'Wholesale from' => 'سعر الجملة من',
            'MOQ' => 'الحد الأدنى',
            'pcs' => 'قطعة',
            'Wholesale Tier Pricing' => 'شرائح أسعار الجملة',
            'Quantity' => 'الكمية',
            'Unit Price' => 'سعر الوحدة',
            'Savings' => 'التوفير',
            'SKU' => 'رمز SKU',
            'OEM Number' => 'رقم OEM الأصلي',
            'Part Number' => 'رقم القطعة',
            'Part Specifications' => 'مواصفات القطعة',
            'Vehicle Compatibility' => 'توافق المركبات',
            'Compatible Vehicles' => 'المركبات المتوافقة',
            'Check Vehicle Compatibility' => 'تحقق من توافق المركبة',
            'Check Compatibility' => 'تحقق من التوافق',
            'Compatible' => 'متوافقة',
            'Not confirmed' => 'غير مؤكد التوافق',
            'Related Products' => 'قطع غيار مشابهة',
            'Filters' => 'تصفية النتائج',
            'Sort by' => 'ترتيب حسب',
            'Newest' => 'الأحدث',
            'Price low to high' => 'السعر: من الأقل للأعلى',
            'Price high to low' => 'السعر: من الأعلى للأقل',
            'In Stock Only' => 'المتوفر بالمخزون فقط',
            'Part Type' => 'نوع القطعة',
            'Condition' => 'الحالة',
            'Warranty' => 'الضمان',
            'Brand' => 'العلامة التجارية',
            'Subscribe' => 'اشترك الآن',
            'Enter your business email address' => 'أدخل بريدك الإلكتروني للأعمال',
            'Approved B2B Account' => 'حساب أعمال معتمد',
            'Pending B2B Approval' => 'حساب أعمال قيد المراجعة',
            'Business Account' => 'حساب أعمال B2B',
            'Purchase Order (PO) Number' => 'رقم أمر الشراء (PO)',
            'Reorder' => 'إعادة الطلب',
            'Days' => 'يوم',
            'Hrs' => 'ساعة',
            'Min' => 'دقيقة',
            'Sec' => 'ثانية',
            'Genuine Parts' => 'قطع أصلية',
            'Verified Suppliers' => 'موردون معتمدون',
            'Same-Day Dispatch' => 'شحن بنفس اليوم',
            'Instant OEM / SKU Lookup' => 'بحث فوري برقم OEM أو SKU',
            'Enter an OEM reference or SKU to jump straight to stock & wholesale pricing.' => 'أدخل رقم OEM أو رمز SKU للوصول المباشر للمخزون وأسعار الجملة.',
            'VAT Included (15%)' => 'شامل ضريبة القيمة المضافة ١٥٪',
        ];
        foreach ($arTranslations as $key => $val) {
            $tKey = preg_replace('/[^A-Za-z0-9\_]/', '', str_replace(' ', '_', strtolower($key)));
            Translation::updateOrCreate(
                ['lang' => 'sa', 'lang_key' => $tKey],
                ['lang_value' => $val]
            );
        }

        Cache::flush();
    }

    private function registerUpload(string $relativePath, string $originalName, string $ext): int
    {
        $existing = Upload::where('file_name', $relativePath)->first();
        if ($existing) {
            return (int) $existing->id;
        }
        $fullPath = public_path($relativePath);
        $size = file_exists($fullPath) ? filesize($fullPath) : 0;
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
}
