<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class GeneralMarketplaceRefreshSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();

        // 1. Currencies: BDT default (rate 1.0), International USD/EUR/GBP active, SAR disabled
        DB::table('currencies')->where('code', 'BDT')->update([
            'name' => 'Bangladeshi Taka',
            'symbol' => '৳',
            'exchange_rate' => 1,
            'status' => 1,
        ]);
        DB::table('currencies')->where('code', 'USD')->update(['exchange_rate' => 0.0083, 'status' => 1]);
        DB::table('currencies')->where('code', 'EUR')->update(['exchange_rate' => 0.0077, 'status' => 1]);
        DB::table('currencies')->where('code', 'GBP')->update(['exchange_rate' => 0.0066, 'status' => 1]);
        DB::table('currencies')->where('code', 'SAR')->update(['status' => 0]);

        $bdtId = DB::table('currencies')->where('code', 'BDT')->value('id') ?: 27;

        // 2. Business Settings: Site branding, Bangladesh default + International gateways & shipping
        $settings = [
            'website_name' => 'MarketHub',
            'site_name' => 'MarketHub',
            'site_motto' => 'Bangladesh & Global Multi-Vendor Marketplace',
            'meta_title' => 'MarketHub | Bangladesh & Global Multi-Vendor Marketplace',
            'meta_description' => 'Shop Electronics, Fashion, Home & Living, Beauty, and Sports from verified sellers across Bangladesh and worldwide.',
            'system_default_currency' => (string) $bdtId,
            'currency_format' => 'symbol_first',
            'contact_address' => 'House 42, Road 11, Banani, Dhaka 1213, Bangladesh',
            'contact_phone' => '+880 1700-000000',
            'contact_email' => 'support@markethub.com',
            'guest_checkout_activation' => '1',
            // Disable Saudi-only gateways & couriers
            'myfatoorah' => '0',
            'tap_payment' => '0',
            'shipping_provider_smsa_active' => '0',
            'shipping_provider_aramex_active' => '0',
            // Enable Bangladesh + International payment gateways
            'sslcommerz_payment' => '1',
            'bkash' => '1',
            'nagad' => '1',
            'cash_payment' => '1',
            'bank_transfer_payment' => '1',
            'stripe_payment' => '1',
            'paypal_payment' => '1',
            // Enable Bangladesh + International shipping
            'shipping_provider_pathao_active' => '1',
            'shipping_provider_steadfast_active' => '1',
            'shipping_provider_redx_active' => '1',
            'shipping_provider_dhl_active' => '1',
            'shipping_provider_local_ksa_active' => '1',
            'LOCAL_KSA_DELIVERY_LABEL' => 'Standard Express Delivery',
            // Bank details (Bangladesh / International)
            'SAUDI_BANK_NAME' => 'BRAC Bank — Bangladesh',
            'SAUDI_BANK_BENEFICIARY' => 'MarketHub Commerce Ltd.',
            'SAUDI_BANK_IBAN' => 'BRAKBDDH / Routing 060261726',
            'SAUDI_BANK_ACCOUNT_NUMBER' => '1501204488990001',
            'flat_rate_shipping_cost' => '80',
        ];

        foreach ($settings as $type => $value) {
            $exists = DB::table('business_settings')->where('type', $type)->exists();
            if ($exists) {
                DB::table('business_settings')->where('type', $type)->update(['value' => $value, 'updated_at' => $now]);
            } else {
                DB::table('business_settings')->insert(['type' => $type, 'value' => $value, 'created_at' => $now, 'updated_at' => $now]);
            }
        }

        // 3. Countries, Carriers & Delivery Zones: Bangladesh Default + International (remove Saudi zones/carrier)
        if (Schema::hasTable('countries')) {
            DB::table('countries')->where('code', 'SA')->update(['status' => 0]);
            DB::table('countries')->whereIn('code', ['BD', 'US', 'GB', 'CA', 'AU', 'DE', 'SG', 'MY', 'IN'])->update(['status' => 1]);
        }

        if (Schema::hasTable('zones') && Schema::hasTable('carriers')) {
            $saudiZoneNames = [
                'Central Region (Riyadh)',
                'Western Region (Jeddah & Makkah)',
                'Eastern Province (Dammam & Khobar)',
                'Southern Region (Asir, Jazan & Najran)',
                'Northern Region (Tabuk, Hail & Al-Jouf)',
            ];
            $oldZoneIds = DB::table('zones')->whereIn('name', $saudiZoneNames)->pluck('id')->all();
            if (!empty($oldZoneIds)) {
                if (Schema::hasTable('carrier_range_prices')) {
                    DB::table('carrier_range_prices')->whereIn('zone_id', $oldZoneIds)->delete();
                }
                DB::table('zones')->whereIn('id', $oldZoneIds)->delete();
            }

            $oldCarriers = DB::table('carriers')->where('name', 'like', '%Saudi%')->orWhere('name', 'like', '%SMSA%')->pluck('id')->all();
            if (!empty($oldCarriers)) {
                if (Schema::hasTable('carrier_range_prices')) {
                    DB::table('carrier_range_prices')->whereIn('carrier_id', $oldCarriers)->delete();
                }
                if (Schema::hasTable('carrier_ranges')) {
                    DB::table('carrier_ranges')->whereIn('carrier_id', $oldCarriers)->delete();
                }
                DB::table('carriers')->whereIn('id', $oldCarriers)->delete();
            }

            $bdCarrierId = DB::table('carriers')->where('name', 'Pathao / Steadfast Express (Bangladesh)')->value('id');
            if (!$bdCarrierId) {
                $bdCarrierId = DB::table('carriers')->insertGetId([
                    'name' => 'Pathao / Steadfast Express (Bangladesh)',
                    'logo' => null,
                    'transit_time' => '1-3 Business Days',
                    'free_shipping' => 0,
                    'status' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $rangeId = DB::table('carrier_ranges')->where('carrier_id', $bdCarrierId)->value('id');
            if (!$rangeId) {
                $rangeId = DB::table('carrier_ranges')->insertGetId([
                    'carrier_id' => $bdCarrierId,
                    'billing_type' => 'price_based',
                    'delimiter1' => 0,
                    'delimiter2' => 9999999,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $zones = [
                ['name' => 'Inside Dhaka Metro', 'price' => 70],
                ['name' => 'Dhaka Suburbs (Savar / Gazipur / Narayanganj)', 'price' => 110],
                ['name' => 'Chattogram & Sylhet Division', 'price' => 130],
                ['name' => 'Outside Dhaka (All 64 Districts)', 'price' => 150],
                ['name' => 'International Air Express (Global)', 'price' => 1800],
            ];

            foreach ($zones as $z) {
                $zoneId = DB::table('zones')->where('name', $z['name'])->value('id');
                if (!$zoneId) {
                    $zoneId = DB::table('zones')->insertGetId([
                        'name' => $z['name'],
                        'status' => 1,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
                if (Schema::hasTable('carrier_range_prices')) {
                    $exists = DB::table('carrier_range_prices')
                        ->where('carrier_id', $bdCarrierId)
                        ->where('carrier_range_id', $rangeId)
                        ->where('zone_id', $zoneId)
                        ->exists();
                    if (!$exists) {
                        DB::table('carrier_range_prices')->insert([
                            'carrier_id' => $bdCarrierId,
                            'carrier_range_id' => $rangeId,
                            'zone_id' => $zoneId,
                            'price' => $z['price'],
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
            }
        }

        // 4. Clear vehicle fitment & old auto-parts catalog cleanly
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        foreach ([
            'product_vehicle_fitments',
            'vehicle_engines',
            'vehicle_years',
            'vehicle_models',
            'vehicle_makes',
            'product_stocks',
            'product_taxes',
            'product_translations',
            'product_categories',
            'products',
            'brand_translations',
            'brands',
            'category_translations',
            'categories',
        ] as $tbl) {
            if (Schema::hasTable($tbl)) {
                DB::table($tbl)->truncate();
            }
        }
        DB::statement('SET FOREIGN_KEY_CHECKS=1');

        // Helper to register external high-res Unsplash photo in uploads table
        $registerPhoto = function (string $slug, string $url) use ($now): int {
            $existing = DB::table('uploads')->where('external_link', $url)->first();
            if ($existing) {
                return (int) $existing->id;
            }
            return (int) DB::table('uploads')->insertGetId([
                'file_original_name' => $slug,
                'file_name' => "uploads/all/{$slug}.jpg",
                'user_id' => 1,
                'file_size' => 120000,
                'extension' => 'jpg',
                'type' => 'image',
                'external_link' => $url,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        };

        // Helper to generate crisp SVG brand logo
        $logoDir = public_path('uploads/all/markethub/logos');
        if (!is_dir($logoDir)) {
            mkdir($logoDir, 0755, true);
        }
        $registerBrandLogo = function (string $slug, string $wordmark, string $sub, string $accent) use ($logoDir, $now): int {
            $relPath = "uploads/all/markethub/logos/brand-{$slug}.svg";
            $absPath = public_path($relPath);
            $safeWord = htmlspecialchars(strtoupper($wordmark), ENT_XML1, 'UTF-8');
            $safeSub = htmlspecialchars(strtoupper($sub), ENT_XML1, 'UTF-8');
            $fontSize = strlen($wordmark) > 9 ? 22 : 27;
            $svg = <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 96" width="240" height="96">
  <rect width="240" height="96" rx="14" fill="#FFFFFF"/>
  <rect x="0" y="18" width="6" height="60" rx="3" fill="{$accent}"/>
  <text x="122" y="51" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="{$fontSize}" fill="#111827" letter-spacing="1.2">{$safeWord}</text>
  <text x="122" y="73" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="10" fill="#6B7280" letter-spacing="1.6">{$safeSub}</text>
</svg>
SVG;
            file_put_contents($absPath, $svg);
            $existing = DB::table('uploads')->where('file_name', $relPath)->first();
            if ($existing) {
                return (int) $existing->id;
            }
            return (int) DB::table('uploads')->insertGetId([
                'file_original_name' => "brand-{$slug}",
                'file_name' => $relPath,
                'user_id' => 1,
                'file_size' => strlen($svg),
                'extension' => 'svg',
                'type' => 'image',
                'external_link' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        };

        // 5. Seed 10 General Marketplace Categories with proper images
        $categorySpecs = [
            ['slug' => 'electronics-audio', 'name' => 'Electronics & Audio', 'img' => 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'smartphones-tablets', 'name' => 'Smartphones & Tablets', 'img' => 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'computers-laptops', 'name' => 'Computers & Laptops', 'img' => 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'fashion-apparel', 'name' => 'Fashion & Apparel', 'img' => 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'footwear-sneakers', 'name' => 'Footwear & Sneakers', 'img' => 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'home-living', 'name' => 'Home & Living', 'img' => 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'kitchen-appliances', 'name' => 'Kitchen & Appliances', 'img' => 'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'beauty-personal-care', 'name' => 'Beauty & Personal Care', 'img' => 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'watches-accessories', 'name' => 'Watches & Accessories', 'img' => 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80'],
            ['slug' => 'sports-fitness', 'name' => 'Sports & Fitness', 'img' => 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80'],
        ];

        $catIds = [];
        foreach ($categorySpecs as $i => $cat) {
            $imgId = $registerPhoto("cat-{$cat['slug']}", $cat['img']);
            $id = DB::table('categories')->insertGetId([
                'parent_id' => 0,
                'level' => 0,
                'name' => $cat['name'],
                'order_level' => 100 - $i,
                'commision_rate' => 5,
                'banner' => $imgId,
                'icon' => $imgId,
                'cover_image' => $imgId,
                'featured' => 1,
                'top' => 1,
                'digital' => 0,
                'slug' => $cat['slug'],
                'meta_title' => $cat['name'],
                'meta_description' => "Shop top-rated {$cat['name']} across Bangladesh and worldwide.",
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $catIds[$cat['slug']] = $id;
            if (Schema::hasTable('category_translations')) {
                DB::table('category_translations')->insert([
                    'category_id' => $id,
                    'name' => $cat['name'],
                    'lang' => 'en',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // 6. Seed 12 General Marketplace Brands with clean logos
        $brandSpecs = [
            ['slug' => 'apple', 'name' => 'Apple', 'sub' => 'CONSUMER TECH', 'accent' => '#111827'],
            ['slug' => 'samsung', 'name' => 'Samsung', 'sub' => 'ELECTRONICS', 'accent' => '#1D4ED8'],
            ['slug' => 'sony', 'name' => 'Sony', 'sub' => 'AUDIO & IMAGING', 'accent' => '#0F172A'],
            ['slug' => 'nike', 'name' => 'Nike', 'sub' => 'SPORTSWEAR', 'accent' => '#EA580C'],
            ['slug' => 'adidas', 'name' => 'Adidas', 'sub' => 'ATHLETICS', 'accent' => '#111827'],
            ['slug' => 'dyson', 'name' => 'Dyson', 'sub' => 'HOME TECH', 'accent' => '#7C3AED'],
            ['slug' => 'philips', 'name' => 'Philips', 'sub' => 'LIVING & CARE', 'accent' => '#0284C7'],
            ['slug' => 'bose', 'name' => 'Bose', 'sub' => 'SOUND SYSTEMS', 'accent' => '#334155'],
            ['slug' => 'canon', 'name' => 'Canon', 'sub' => 'CAMERAS', 'accent' => '#DC2626'],
            ['slug' => 'logitech', 'name' => 'Logitech', 'sub' => 'PERIPHERALS', 'accent' => '#0D9488'],
            ['slug' => 'zara', 'name' => 'Zara', 'sub' => 'MODERN FASHION', 'accent' => '#18181B'],
            ['slug' => 'kitchenaid', 'name' => 'KitchenAid', 'sub' => 'CULINARY', 'accent' => '#B91C1C'],
        ];

        $brandIds = [];
        foreach ($brandSpecs as $b) {
            $logoId = $registerBrandLogo($b['slug'], $b['name'], $b['sub'], $b['accent']);
            $id = DB::table('brands')->insertGetId([
                'name' => $b['name'],
                'logo' => $logoId,
                'top' => 1,
                'slug' => $b['slug'],
                'meta_title' => $b['name'],
                'meta_description' => "Official {$b['name']} products on MarketHub.",
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $brandIds[$b['slug']] = $id;
            if (Schema::hasTable('brand_translations')) {
                DB::table('brand_translations')->insert([
                    'brand_id' => $id,
                    'name' => $b['name'],
                    'lang' => 'en',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // 7. Seed 24 General Marketplace Products with proper high-res images & realistic BDT pricing
        $adminUserId = DB::table('users')->where('user_type', 'admin')->value('id') ?: 1;

        $productSpecs = [
            ['name' => 'Sony WH-1000XM5 Wireless Noise Canceling Headphones', 'cat' => 'electronics-audio', 'brand' => 'sony', 'price' => 38500, 'stock' => 45, 'img' => 'https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Bose QuietComfort Ultra Bluetooth Earbuds', 'cat' => 'electronics-audio', 'brand' => 'bose', 'price' => 29900, 'stock' => 60, 'img' => 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Canon EOS R50 Mirrorless Camera Kit', 'cat' => 'electronics-audio', 'brand' => 'canon', 'price' => 89000, 'stock' => 18, 'img' => 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Apple iPhone 16 Pro Max 256GB — Natural Titanium', 'cat' => 'smartphones-tablets', 'brand' => 'apple', 'price' => 154000, 'stock' => 24, 'img' => 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Samsung Galaxy S25 Ultra 512GB 5G', 'cat' => 'smartphones-tablets', 'brand' => 'samsung', 'price' => 142000, 'stock' => 30, 'img' => 'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Apple iPad Air M3 11-inch Wi-Fi 128GB', 'cat' => 'smartphones-tablets', 'brand' => 'apple', 'price' => 76500, 'stock' => 22, 'img' => 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Apple MacBook Air M3 13.6" 16GB / 512GB', 'cat' => 'computers-laptops', 'brand' => 'apple', 'price' => 148000, 'stock' => 16, 'img' => 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Logitech MX Master 3S Wireless Ergonomic Mouse', 'cat' => 'computers-laptops', 'brand' => 'logitech', 'price' => 11800, 'stock' => 75, 'img' => 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Logitech G Pro X Mechanical Gaming Keyboard', 'cat' => 'computers-laptops', 'brand' => 'logitech', 'price' => 14500, 'stock' => 50, 'img' => 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Zara Structured Linen Blend Tailored Blazer', 'cat' => 'fashion-apparel', 'brand' => 'zara', 'price' => 6800, 'stock' => 80, 'img' => 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Zara Minimalist Cotton Oversized Trench Coat', 'cat' => 'fashion-apparel', 'brand' => 'zara', 'price' => 9400, 'stock' => 42, 'img' => 'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Nike Dri-FIT Tech Fleece Zip Hoodie', 'cat' => 'fashion-apparel', 'brand' => 'nike', 'price' => 8900, 'stock' => 64, 'img' => 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Nike Air Zoom Pegasus 41 Running Shoes', 'cat' => 'footwear-sneakers', 'brand' => 'nike', 'price' => 14200, 'stock' => 55, 'img' => 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Adidas Ultraboost Light Performance Sneakers', 'cat' => 'footwear-sneakers', 'brand' => 'adidas', 'price' => 15800, 'stock' => 48, 'img' => 'https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Dyson V15 Detect Cordless Stick Vacuum', 'cat' => 'home-living', 'brand' => 'dyson', 'price' => 84500, 'stock' => 15, 'img' => 'https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Scandinavian Oak & Bouclé Accent Lounge Chair', 'cat' => 'home-living', 'brand' => 'zara', 'price' => 26500, 'stock' => 20, 'img' => 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Philips Hue Smart Ambient Table Lamp', 'cat' => 'home-living', 'brand' => 'philips', 'price' => 9800, 'stock' => 70, 'img' => 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'KitchenAid Artisan 5-Quart Stand Mixer', 'cat' => 'kitchen-appliances', 'brand' => 'kitchenaid', 'price' => 52000, 'stock' => 19, 'img' => 'https://images.unsplash.com/photo-1594385208974-2e75f8d7bb48?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Philips Essential Digital Airfryer XXL 6.2L', 'cat' => 'kitchen-appliances', 'brand' => 'philips', 'price' => 18900, 'stock' => 44, 'img' => 'https://images.unsplash.com/photo-1585515320310-259814833e62?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Dyson Supersonic Ionic Hair Dryer', 'cat' => 'beauty-personal-care', 'brand' => 'dyson', 'price' => 49500, 'stock' => 25, 'img' => 'https://images.unsplash.com/photo-1522338242992-e1a54906a8da?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Botanical Vitamin C Brightening Skincare Set', 'cat' => 'beauty-personal-care', 'brand' => 'philips', 'price' => 3450, 'stock' => 95, 'img' => 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Apple Watch Series 10 GPS 46mm Aluminum', 'cat' => 'watches-accessories', 'brand' => 'apple', 'price' => 54000, 'stock' => 32, 'img' => 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Minimalist Stainless Steel Chronograph Watch', 'cat' => 'watches-accessories', 'brand' => 'zara', 'price' => 7900, 'stock' => 60, 'img' => 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80'],
            ['name' => 'Adidas Pro Adjustable Dumbbell & Mat Fitness Kit', 'cat' => 'sports-fitness', 'brand' => 'adidas', 'price' => 11200, 'stock' => 40, 'img' => 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=900&q=80'],
        ];

        foreach ($productSpecs as $idx => $p) {
            $slug = Str::slug($p['name']);
            $photoId = $registerPhoto("prod-{$slug}", $p['img']);
            $catId = $catIds[$p['cat']];
            $brandId = $brandIds[$p['brand']];
            $sku = 'MH-' . str_pad((string) ($idx + 101), 4, '0', STR_PAD_LEFT);

            $productId = DB::table('products')->insertGetId([
                'name' => $p['name'],
                'added_by' => 'admin',
                'user_id' => $adminUserId,
                'category_id' => $catId,
                'brand_id' => $brandId,
                'photos' => (string) $photoId,
                'thumbnail_img' => (string) $photoId,
                'tags' => implode(',', [$p['brand'], $p['cat'], 'markethub', 'featured']),
                'description' => "<p>Genuine <strong>{$p['name']}</strong> with official warranty, fast doorstep delivery across Bangladesh, and international shipping availability.</p>",
                'unit_price' => $p['price'],
                'purchase_price' => round($p['price'] * 0.78),
                'variant_product' => 0,
                'attributes' => '[]',
                'choice_options' => '[]',
                'colors' => '[]',
                'todays_deal' => $idx < 6 ? 1 : 0,
                'published' => 1,
                'approved' => 1,
                'stock_visibility_state' => 'quantity',
                'cash_on_delivery' => 1,
                'featured' => $idx < 12 ? 1 : 0,
                'seller_featured' => 0,
                'current_stock' => $p['stock'],
                'unit' => 'pc',
                'min_qty' => 1,
                'low_stock_quantity' => 5,
                'discount' => $idx % 3 === 0 ? 10 : 0,
                'discount_type' => 'percent',
                'shipping_type' => 'flat_rate',
                'shipping_cost' => 80,
                'est_shipping_days' => 2,
                'num_of_sale' => rand(12, 185),
                'meta_title' => $p['name'],
                'meta_description' => "Buy {$p['name']} online at MarketHub with fast delivery.",
                'slug' => $slug,
                'rating' => round(rand(44, 50) / 10, 1),
                'digital' => 0,
                'wholesale_product' => 0,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            if (Schema::hasTable('product_stocks')) {
                DB::table('product_stocks')->insert([
                    'product_id' => $productId,
                    'variant' => '',
                    'sku' => $sku,
                    'price' => $p['price'],
                    'qty' => $p['stock'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            if (Schema::hasTable('product_translations')) {
                DB::table('product_translations')->insert([
                    'product_id' => $productId,
                    'name' => $p['name'],
                    'unit' => 'pc',
                    'description' => "<p>Genuine {$p['name']} available with fast delivery across Bangladesh and worldwide.</p>",
                    'lang' => 'en',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        Cache::flush();
    }
}
