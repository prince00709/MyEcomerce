<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class HeaderCategoryHierarchySeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $topCategories = DB::table('categories')
            ->where('parent_id', 0)
            ->get()
            ->keyBy('slug');

        // 3 Subcategories (level 1) + 2 Sub-subcategories (level 2) for all 10 Header Categories
        $hierarchy = [
            'electronics-audio' => [
                'Headphones & Earbuds' => ['Over-Ear ANC Headphones', 'True Wireless Earbuds', 'Studio Monitor Headphones'],
                'Speakers & Soundbars' => ['Portable Bluetooth Speakers', 'Dolby Atmos Soundbars', 'Smart Home Speakers'],
                'Cameras & Microphones' => ['Mirrorless Cameras', 'Studio USB Microphones'],
            ],
            'smartphones-tablets' => [
                'Flagship Smartphones' => ['iPhone Series', 'Samsung Galaxy S & Ultra', 'Google Pixel & OnePlus'],
                'Tablets & iPads' => ['iPad Pro & Air', 'Android AMOLED Tablets'],
                'Mobile Accessories' => ['MagSafe Chargers & Docks', 'Protective Cases & Glass'],
            ],
            'computers-laptops' => [
                'Laptops & Ultrabooks' => ['MacBook Air & Pro', 'Creator & Gaming Laptops', 'Business Ultrabooks'],
                'Monitors & Storage' => ['4K OLED Monitors', 'NVMe M.2 SSD Drives'],
                'Keyboards & Mice' => ['Mechanical Keyboards', 'Ergonomic Wireless Mice', '4K Pro Webcams'],
            ],
            'fashion-apparel' => [
                'Outerwear & Tailoring' => ['Tailored Blazers', 'Trench & Overcoats', 'Denim Jackets'],
                'Knitwear & Hoodies' => ['Merino Wool Sweaters', 'Tech Fleece Hoodies'],
                'Everyday Essentials' => ['Organic Cotton Tees', 'Tailored Wool Trousers'],
            ],
            'footwear-sneakers' => [
                'Running & Performance' => ['Marathon Carbon Racers', 'Daily Running Shoes'],
                'Lifestyle Sneakers' => ['Classic Leather Low-Tops', 'Retro Suede Sneakers'],
                'Boots & Formal' => ['Chelsea Leather Boots', 'Smart Casual Loafers'],
            ],
            'home-living' => [
                'Smart Home Tech' => ['Cordless Stick Vacuums', 'HEPA Air Purifiers'],
                'Lighting & Decor' => ['Smart Ambient Lamps', 'Ceramic Vases & Accents'],
                'Furniture & Bedding' => ['Accent Lounge Chairs', '600TC Cotton Bedding', 'Hand-Tufted Rugs'],
            ],
            'kitchen-appliances' => [
                'Coffee & Beverage' => ['Espresso Machines', 'Smart Gooseneck Kettles'],
                'Cooking Appliances' => ['Digital Airfryers', 'Stand Mixers & Blenders', 'Smart Toasters'],
                'Cookware & Knives' => ['Enameled Dutch Ovens', 'Damascus Chef Knives'],
            ],
            'beauty-personal-care' => [
                'Hair Styling Tools' => ['Ionic Hair Dryers', 'Multi-Stylers'],
                'Skincare & Serums' => ['Vitamin C & Hyaluronic Serums', 'Barrier Repair Creams'],
                'Fragrance & Grooming' => ['Botanical Eau de Parfum', 'Sonic Electric Toothbrushes'],
            ],
            'watches-accessories' => [
                'Smartwatches' => ['Apple Watch Series', 'Galaxy Watch Ultra', 'Watch Straps & Bands'],
                'Classic Watches' => ['Automatic Dress Watches', 'Chronograph Watches'],
                'Bags & Eyewear' => ['Commuter Backpacks', 'Polarized Sunglasses', 'RFID Leather Wallets'],
            ],
            'sports-fitness' => [
                'Strength & Gym' => ['Adjustable Dumbbells', 'Cast Iron Kettlebells', 'Cross-Training Shoes'],
                'Yoga & Recovery' => ['Natural Rubber Yoga Mats', 'Deep Tissue Massage Guns'],
                'Cardio & Hydration' => ['GPS Running Watches', 'Insulated Hydro Flasks'],
            ],
        ];

        $subCreated = 0;
        $subSubCreated = 0;
        $linksCreated = 0;

        foreach ($hierarchy as $parentSlug => $subs) {
            $parent = $topCategories->get($parentSlug);
            if (!$parent) {
                continue;
            }

            // Get existing published products in this top-level category so every sub & sub-sub has real products
            $parentProductIds = DB::table('products')
                ->where('category_id', $parent->id)
                ->where('published', 1)
                ->pluck('id')
                ->toArray();

            $subIndex = 0;
            foreach ($subs as $subName => $subSubs) {
                $subSlug = Str::slug($parentSlug . '-' . $subName);
                $subId = DB::table('categories')->where('slug', $subSlug)->value('id');

                if (!$subId) {
                    $subId = DB::table('categories')->insertGetId([
                        'parent_id' => $parent->id,
                        'level' => 1,
                        'name' => $subName,
                        'order_level' => 50 - $subIndex,
                        'commision_rate' => 5,
                        'banner' => $parent->banner,
                        'icon' => $parent->icon,
                        'cover_image' => $parent->cover_image,
                        'featured' => 0,
                        'top' => 0,
                        'digital' => 0,
                        'slug' => $subSlug,
                        'meta_title' => $subName,
                        'meta_description' => "Shop {$subName} in {$parent->name}.",
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    if (Schema::hasTable('category_translations')) {
                        DB::table('category_translations')->insert([
                            'category_id' => $subId,
                            'name' => $subName,
                            'lang' => 'en',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                    $subCreated++;
                }

                // Link parent products to this subcategory in product_categories pivot
                if (Schema::hasTable('product_categories') && count($parentProductIds) > 0) {
                    foreach ($parentProductIds as $pid) {
                        DB::table('product_categories')->updateOrInsert(
                            ['product_id' => $pid, 'category_id' => $subId],
                            ['product_id' => $pid, 'category_id' => $subId]
                        );
                        $linksCreated++;
                    }
                }

                // Create level 2 sub-subcategories
                foreach ($subSubs as $leafIdx => $leafName) {
                    $leafSlug = Str::slug($subSlug . '-' . $leafName);
                    $leafId = DB::table('categories')->where('slug', $leafSlug)->value('id');

                    if (!$leafId) {
                        $leafId = DB::table('categories')->insertGetId([
                            'parent_id' => $subId,
                            'level' => 2,
                            'name' => $leafName,
                            'order_level' => 20 - $leafIdx,
                            'commision_rate' => 5,
                            'banner' => $parent->banner,
                            'icon' => $parent->icon,
                            'cover_image' => $parent->cover_image,
                            'featured' => 0,
                            'top' => 0,
                            'digital' => 0,
                            'slug' => $leafSlug,
                            'meta_title' => $leafName,
                            'meta_description' => "Shop {$leafName} under {$subName}.",
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                        if (Schema::hasTable('category_translations')) {
                            DB::table('category_translations')->insert([
                                'category_id' => $leafId,
                                'name' => $leafName,
                                'lang' => 'en',
                                'created_at' => $now,
                                'updated_at' => $now,
                            ]);
                        }
                        $subSubCreated++;
                    }

                    // Link products to each sub-subcategory
                    if (Schema::hasTable('product_categories') && count($parentProductIds) > 0) {
                        foreach ($parentProductIds as $pid) {
                            DB::table('product_categories')->updateOrInsert(
                                ['product_id' => $pid, 'category_id' => $leafId],
                                ['product_id' => $pid, 'category_id' => $leafId]
                            );
                            $linksCreated++;
                        }
                    }
                }

                $subIndex++;
            }
        }

        Cache::flush();
        $this->command?->info(
            "HeaderCategoryHierarchySeeder created {$subCreated} subcategories, {$subSubCreated} sub-subcategories, and {$linksCreated} product links."
        );
    }
}
