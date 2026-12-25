<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class GeneralHomepageRefreshSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();

        // 1. Clean & refresh ALL Homepage + Header + Footer + About + Contact settings in business_settings
        $settings = [
            'website_name' => 'MarketHub',
            'site_name' => 'MarketHub',
            'site_motto' => 'Bangladesh & Global Multi-Vendor Marketplace',
            'meta_title' => 'MarketHub | Bangladesh & Global Multi-Vendor Marketplace',
            'meta_description' => 'Shop Electronics, Fashion, Home & Living, Beauty, and Sports from verified sellers across Bangladesh and worldwide.',
            'about_us_description' => 'MarketHub is a modern multi-vendor online marketplace serving Bangladesh and international shoppers with authentic electronics, fashion, home & living, beauty, and lifestyle brands.',
            'frontend_copyright_text' => '© 2026 MarketHub. All rights reserved.',
            'contact_address' => 'House 42, Road 11, Banani, Dhaka 1213, Bangladesh',
            'contact_phone' => '+880 1700-000000',
            'contact_email' => 'support@markethub.com',
            'helpline_number' => '+880 1700-000000',
            'show_vehicle_finder' => '0',
            'show_select_vehicle' => '0',
            'footer_widget_one_title' => 'Shop Categories',
            'footer_widget_two_title' => 'Customer Care',
            'footer_widget_three_title' => 'About MarketHub',
        ];

        foreach ($settings as $type => $value) {
            $exists = DB::table('business_settings')->where('type', $type)->exists();
            if ($exists) {
                DB::table('business_settings')->where('type', $type)->update([
                    'value' => $value,
                    'updated_at' => $now,
                ]);
            } else {
                DB::table('business_settings')->insert([
                    'type' => $type,
                    'value' => $value,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // Scrub any remaining Saudi / ecomerceNext / Auto Parts strings from JSON or text business_settings
        $dirtySettings = DB::table('business_settings')
            ->where(function ($q) {
                $q->where('value', 'like', '%Saudi%')
                    ->orWhere('value', 'like', '%Riyadh%')
                    ->orWhere('value', 'like', '%Jeddah%')
                    ->orWhere('value', 'like', '%ecomerceNext%')
                    ->orWhere('value', 'like', '%ecomerceNext%')
                    ->orWhere('value', 'like', '%Auto Parts%')
                    ->orWhere('value', 'like', '%OEM%')
                    ->orWhere('value', 'like', '%+966%');
            })
            ->get();

        foreach ($dirtySettings as $row) {
            $val = (string) $row->value;
            $val = str_ireplace(
                [
                    'ecomerceNext',
                    'ecomerceNext',
                    'ecomerceNext',
                    'ecomerceNext',
                    'Saudi Arabia',
                    'Kingdom-wide',
                    'Saudi Workshops',
                    'Riyadh',
                    'Jeddah',
                    'Dammam',
                    'Auto Parts',
                    'auto parts',
                    'spare parts',
                    'Spare Parts',
                    '+966 11 510 8420',
                    'sales@ecomercenext.com',
                ],
                [
                    'MarketHub',
                    'MarketHub',
                    'MarketHub',
                    'MarketHub',
                    'Bangladesh & Global',
                    'Nationwide & Global',
                    'Modern Shoppers',
                    'Dhaka',
                    'Chattogram',
                    'Sylhet',
                    'Marketplace',
                    'products',
                    'products',
                    'Products',
                    '+880 1700-000000',
                    'support@markethub.com',
                ],
                $val
            );
            DB::table('business_settings')->where('id', $row->id)->update([
                'value' => $val,
                'updated_at' => $now,
            ]);
        }

        // 2. Disable vehicle_finder & vehicle_manufacturers in homepage_sections and clean titles
        if (Schema::hasTable('homepage_sections')) {
            $secCols = Schema::getColumnListing('homepage_sections');
            $flagCol = in_array('is_active', $secCols, true)
                ? 'is_active'
                : (in_array('is_enabled', $secCols, true) ? 'is_enabled' : (in_array('status', $secCols, true) ? 'status' : null));
            if ($flagCol) {
                DB::table('homepage_sections')
                    ->whereIn('key', ['vehicle_finder', 'vehicle_manufacturers'])
                    ->update([$flagCol => 0, 'updated_at' => $now]);
            }

            $sections = DB::table('homepage_sections')->get();
            foreach ($sections as $sec) {
                $updates = [];
                foreach (['title_en', 'subtitle_en', 'title_ar', 'subtitle_ar'] as $col) {
                    if (isset($sec->$col) && is_string($sec->$col)) {
                        $cleaned = str_ireplace(
                            [
                                'ecomerceNext', 'ecomerceNext', 'Saudi Arabia', 'Saudi', 'Riyadh',
                                'Auto Parts', 'Spare Parts', 'OEM Brands', 'Vehicle', 'Workshops',
                            ],
                            [
                                'MarketHub', 'MarketHub', 'Bangladesh & Global', 'Global', 'Dhaka',
                                'Marketplace', 'Featured Products', 'Top Brands', 'Featured', 'Shoppers',
                            ],
                            $sec->$col
                        );
                        if ($cleaned !== $sec->$col) {
                            $updates[$col] = $cleaned;
                        }
                    }
                }
                if (!empty($updates)) {
                    $updates['updated_at'] = $now;
                    DB::table('homepage_sections')->where('id', $sec->id)->update($updates);
                }
            }
        }

        // 3. Refresh top_banners if table exists
        if (Schema::hasTable('top_banners')) {
            DB::table('top_banners')->truncate();
            $bannerCols = Schema::getColumnListing('top_banners');
            $banners = [
                [
                    'title_en' => 'Discover Electronics, Fashion & Everyday Essentials',
                    'subtitle_en' => 'Verified sellers across Bangladesh & worldwide with fast delivery.',
                    'badge_en' => 'BANGLADESH & GLOBAL',
                    'cta_label_en' => 'Explore Catalog',
                    'cta_url' => '/search',
                    'image' => 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=85',
                    'is_active' => 1,
                    'sort_order' => 1,
                ],
                [
                    'title_en' => 'Tech & Audio Flash Offers — Up to 40% Off',
                    'subtitle_en' => 'Shop Sony, Apple, Samsung & Bose with official warranty.',
                    'badge_en' => 'FLASH DEALS',
                    'cta_label_en' => 'Shop Flash Deals',
                    'cta_url' => '/flash-deals',
                    'image' => 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1600&q=85',
                    'is_active' => 1,
                    'sort_order' => 2,
                ],
            ];
            foreach ($banners as $b) {
                $row = array_intersect_key($b, array_flip($bannerCols));
                if (in_array('created_at', $bannerCols, true)) {
                    $row['created_at'] = $now;
                    $row['updated_at'] = $now;
                }
                if (!empty($row)) {
                    DB::table('top_banners')->insert($row);
                }
            }
        }

        // 4. Refresh testimonials if table exists
        if (Schema::hasTable('testimonials')) {
            DB::table('testimonials')->truncate();
            $cols = Schema::getColumnListing('testimonials');
            $items = [
                [
                    'name' => 'Tanvir Ahmed',
                    'role' => 'Verified Buyer · Dhaka',
                    'quote_en' => 'Ordered Sony headphones and a mechanical keyboard — delivered inside Dhaka in under 24 hours with authentic seal.',
                    'rating' => 5,
                    'is_active' => 1,
                ],
                [
                    'name' => 'Nusrat Jahan',
                    'role' => 'Verified Buyer · Chattogram',
                    'quote_en' => 'Love the clean checkout with bKash and Cash on Delivery. The Dyson & Philips home appliances arrived well-packaged.',
                    'rating' => 5,
                    'is_active' => 1,
                ],
                [
                    'name' => 'Liam Chen',
                    'role' => 'International Buyer · Singapore',
                    'quote_en' => 'Seamless USD checkout with Stripe and fast DHL Express tracking. Great multi-vendor selection.',
                    'rating' => 5,
                    'is_active' => 1,
                ],
            ];
            foreach ($items as $it) {
                $row = array_intersect_key($it, array_flip($cols));
                if (in_array('created_at', $cols, true)) {
                    $row['created_at'] = $now;
                    $row['updated_at'] = $now;
                }
                if (!empty($row)) {
                    DB::table('testimonials')->insert($row);
                }
            }
        }

        // 5. Refresh blogs if table exists (remove auto-parts blogs)
        if (Schema::hasTable('blogs')) {
            $dirtyBlogs = DB::table('blogs')
                ->where('title', 'like', '%Brake%')
                ->orWhere('title', 'like', '%OEM%')
                ->orWhere('title', 'like', '%Oil%')
                ->orWhere('title', 'like', '%Car%')
                ->orWhere('title', 'like', '%Saudi%')
                ->orWhere('title', 'like', '%Vehicle%')
                ->pluck('id')
                ->all();
            if (!empty($dirtyBlogs)) {
                DB::table('blogs')->whereIn('id', $dirtyBlogs)->delete();
            }
        }

        // 6. Clean pages table (About, Terms, Privacy, Return Policy)
        if (Schema::hasTable('pages')) {
            $pages = DB::table('pages')->get();
            foreach ($pages as $pg) {
                if (is_string($pg->content) && (stripos($pg->content, 'ecomerceNext') !== false || stripos($pg->content, 'Saudi') !== false || stripos($pg->content, 'auto parts') !== false)) {
                    $clean = str_ireplace(
                        ['ecomerceNext', 'ecomerceNext', 'Saudi Arabia', 'Riyadh', 'auto parts', 'spare parts', 'SAR'],
                        ['MarketHub', 'MarketHub', 'Bangladesh & Global', 'Dhaka', 'products', 'products', 'BDT'],
                        $pg->content
                    );
                    DB::table('pages')->where('id', $pg->id)->update(['content' => $clean, 'updated_at' => $now]);
                }
            }
        }

        Cache::flush();
    }
}
