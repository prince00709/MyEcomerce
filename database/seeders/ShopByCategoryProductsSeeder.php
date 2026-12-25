<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class ShopByCategoryProductsSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $adminUserId = DB::table('users')->where('user_type', 'admin')->value('id') ?: 1;

        $categories = DB::table('categories')->pluck('id', 'slug')->toArray();
        $brands = DB::table('brands')->pluck('id', 'slug')->toArray();
        $defaultBrandId = reset($brands) ?: null;

        $registerPhoto = function (string $key, string $url) use ($now, $adminUserId): int {
            $existing = DB::table('uploads')->where('file_original_name', $key)->value('id');
            if ($existing) {
                return (int) $existing;
            }
            return (int) DB::table('uploads')->insertGetId([
                'file_original_name' => $key,
                'file_name' => $url,
                'user_id' => $adminUserId,
                'file_size' => 128000,
                'extension' => 'jpg',
                'type' => 'image',
                'external_link' => $url,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        };

        // 8 curated products per category across all 10 Shop by Category categories
        $catalog = [
            'electronics-audio' => [
                ['name' => 'Sony WH-1000XM5 Wireless Noise-Canceling Headphones', 'brand' => 'sony', 'price' => 38500, 'stock' => 34, 'img' => 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'JBL Charge 5 Portable Waterproof Bluetooth Speaker', 'brand' => 'sony', 'price' => 16900, 'stock' => 52, 'img' => 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Sennheiser Momentum 4 Studio Wireless Over-Ear', 'brand' => 'bose', 'price' => 34200, 'stock' => 24, 'img' => 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Marshall Stanmore III Home Acoustic Speaker', 'brand' => 'bose', 'price' => 42500, 'stock' => 18, 'img' => 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Apple AirPods Pro 2nd Gen USB-C MagSafe', 'brand' => 'apple', 'price' => 28900, 'stock' => 65, 'img' => 'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Sony Bravia Theatre Bar 8 Dolby Atmos Soundbar', 'brand' => 'sony', 'price' => 78000, 'stock' => 14, 'img' => 'https://images.unsplash.com/photo-1558089687-f282ffcbc126?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Blue Yeti Pro Studio USB Condenser Microphone', 'brand' => 'logitech', 'price' => 19500, 'stock' => 38, 'img' => 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=900&q=80'],
            ],
            'smartphones-tablets' => [
                ['name' => 'Google Pixel 9 Pro XL 256GB Obsidian 5G', 'brand' => 'samsung', 'price' => 128000, 'stock' => 20, 'img' => 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Samsung Galaxy Tab S10 Ultra 14.6" AMOLED', 'brand' => 'samsung', 'price' => 136000, 'stock' => 15, 'img' => 'https://images.unsplash.com/photo-1561154464-82e9adf32764?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'OnePlus 13 5G 16GB/512GB Midnight Ocean', 'brand' => 'samsung', 'price' => 98500, 'stock' => 28, 'img' => 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Apple iPhone 16 128GB Ultramarine 5G', 'brand' => 'apple', 'price' => 109000, 'stock' => 40, 'img' => 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Xiaomi 15 Ultra Leica Quad-Camera 512GB', 'brand' => 'samsung', 'price' => 118000, 'stock' => 22, 'img' => 'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Apple iPad Pro M4 13-inch Ultra Retina XDR', 'brand' => 'apple', 'price' => 149000, 'stock' => 12, 'img' => 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=900&q=80'],
            ],
            'computers-laptops' => [
                ['name' => 'Apple MacBook Pro 14" M4 Pro 24GB / 1TB', 'brand' => 'apple', 'price' => 245000, 'stock' => 12, 'img' => 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Dell XPS 15 OLED Core Ultra 9 32GB Laptop', 'brand' => 'samsung', 'price' => 218000, 'stock' => 14, 'img' => 'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'LG UltraGear 32" 4K 240Hz OLED Gaming Monitor', 'brand' => 'samsung', 'price' => 112000, 'stock' => 19, 'img' => 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'ASUS ROG Zephyrus G16 RTX 4080 Creator Laptop', 'brand' => 'samsung', 'price' => 264000, 'stock' => 10, 'img' => 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Logitech Brio 4K Ultra HD Pro Business Webcam', 'brand' => 'logitech', 'price' => 18500, 'stock' => 45, 'img' => 'https://images.unsplash.com/photo-1587825140708-dfaf72ae4b04?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 SSD', 'brand' => 'samsung', 'price' => 21900, 'stock' => 60, 'img' => 'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=80'],
            ],
            'fashion-apparel' => [
                ['name' => 'Zara Merino Wool Crewneck Knit Sweater', 'brand' => 'zara', 'price' => 4800, 'stock' => 75, 'img' => 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Relaxed Selvedge Japanese Denim Jacket', 'brand' => 'zara', 'price' => 7200, 'stock' => 48, 'img' => 'https://images.unsplash.com/photo-1576995853123-5a10305d93c0?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Essential Heavyweight Organic Cotton Tee Pack', 'brand' => 'zara', 'price' => 2950, 'stock' => 110, 'img' => 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Tailored Pleated Charcoal Wool Trousers', 'brand' => 'zara', 'price' => 5400, 'stock' => 58, 'img' => 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Adidas Originals Adicolor Track Jacket', 'brand' => 'adidas', 'price' => 6900, 'stock' => 50, 'img' => 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Cashmere Blend Double-Breasted Overcoat', 'brand' => 'zara', 'price' => 14900, 'stock' => 26, 'img' => 'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=80'],
            ],
            'footwear-sneakers' => [
                ['name' => 'Nike Air Force 1 ’07 Triple White Leather', 'brand' => 'nike', 'price' => 12900, 'stock' => 68, 'img' => 'https://images.unsplash.com/photo-1600185365483-26d7a4cc7519?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Adidas Samba OG Classic Gum Sole Sneakers', 'brand' => 'adidas', 'price' => 11800, 'stock' => 72, 'img' => 'https://images.unsplash.com/photo-1551107696-a4b0c5a0d9a2?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Nike Dunk Low Retro Panda Edition', 'brand' => 'nike', 'price' => 13600, 'stock' => 45, 'img' => 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'New Balance 990v6 Made in USA Grey Suede', 'brand' => 'nike', 'price' => 22400, 'stock' => 29, 'img' => 'https://images.unsplash.com/photo-1539185441755-769473a23570?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Adidas Gazelle Indoor Collegiate Green', 'brand' => 'adidas', 'price' => 13200, 'stock' => 40, 'img' => 'https://images.unsplash.com/photo-1560769629-975ec94e6a86?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Chelsea Full-Grain Italian Leather Boots', 'brand' => 'zara', 'price' => 16500, 'stock' => 34, 'img' => 'https://images.unsplash.com/photo-1638247025967-b4e38f787b76?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Nike Vaporfly 3 Carbon Marathon Racers', 'brand' => 'nike', 'price' => 26800, 'stock' => 20, 'img' => 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80'],
            ],
            'home-living' => [
                ['name' => 'Dyson Purifier Cool Formaldehyde Air Purifier', 'brand' => 'dyson', 'price' => 72000, 'stock' => 16, 'img' => 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Hand-Tufted Moroccan Wool Living Room Rug', 'brand' => 'zara', 'price' => 18500, 'stock' => 28, 'img' => 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Nordic Solid Walnut Floating Nightstand', 'brand' => 'zara', 'price' => 14200, 'stock' => 25, 'img' => 'https://images.unsplash.com/photo-1538688525198-9b88f6f53126?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Egyptian Cotton 600-Thread-Count Duvet Set', 'brand' => 'zara', 'price' => 11900, 'stock' => 54, 'img' => 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Minimalist Matte Ceramic Table Vase Trio', 'brand' => 'zara', 'price' => 3800, 'stock' => 82, 'img' => 'https://images.unsplash.com/photo-1578500494198-246f612d3b3d?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Philips Smart Wi-Fi LED Ambient Floor Lamp', 'brand' => 'philips', 'price' => 15600, 'stock' => 35, 'img' => 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80'],
            ],
            'kitchen-appliances' => [
                ['name' => 'Breville Barista Express Espresso Coffee Machine', 'brand' => 'kitchenaid', 'price' => 76000, 'stock' => 14, 'img' => 'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'KitchenAid K400 Variable Speed Countertop Blender', 'brand' => 'kitchenaid', 'price' => 28500, 'stock' => 30, 'img' => 'https://images.unsplash.com/photo-1570222094114-d054a817e56b?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Philips Viva Collection 2-Slice Smart Toaster', 'brand' => 'philips', 'price' => 6400, 'stock' => 58, 'img' => 'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Cast Iron Enameled Dutch Oven 5.5 Quart', 'brand' => 'kitchenaid', 'price' => 14800, 'stock' => 36, 'img' => 'https://images.unsplash.com/photo-1584990347449-a2d4c2c044c9?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Japanese Damascus 7-Piece Chef Knife Block', 'brand' => 'kitchenaid', 'price' => 19900, 'stock' => 26, 'img' => 'https://images.unsplash.com/photo-1593618998160-e34014e67546?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Smart Temperature-Control Gooseneck Electric Kettle', 'brand' => 'philips', 'price' => 8900, 'stock' => 48, 'img' => 'https://images.unsplash.com/photo-1594385208974-2e75f8d7bb48?auto=format&fit=crop&w=900&q=80'],
            ],
            'beauty-personal-care' => [
                ['name' => 'Dyson Airwrap Multi-Styler Complete Long', 'brand' => 'dyson', 'price' => 64500, 'stock' => 18, 'img' => 'https://images.unsplash.com/photo-1522338242992-e1a54906a8da?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Hyaluronic Acid Deep Hydration Facial Serum', 'brand' => 'philips', 'price' => 2850, 'stock' => 120, 'img' => 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Luxury Botanical Eau de Parfum 100ml', 'brand' => 'zara', 'price' => 8900, 'stock' => 64, 'img' => 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Philips Sonicare DiamondClean Smart Toothbrush', 'brand' => 'philips', 'price' => 18400, 'stock' => 35, 'img' => 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Velvet Matte 6-Shade Lip & Cheek Collector Kit', 'brand' => 'zara', 'price' => 4200, 'stock' => 80, 'img' => 'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Ceramide Barrier Repair Night Cream 50ml', 'brand' => 'philips', 'price' => 3200, 'stock' => 92, 'img' => 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80'],
            ],
            'watches-accessories' => [
                ['name' => 'Samsung Galaxy Watch Ultra 47mm Titanium', 'brand' => 'samsung', 'price' => 68000, 'stock' => 24, 'img' => 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Automatic Sapphire Dress Watch — Leather Strap', 'brand' => 'zara', 'price' => 18900, 'stock' => 30, 'img' => 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Polarized Acetate Aviator Sunglasses', 'brand' => 'zara', 'price' => 5400, 'stock' => 70, 'img' => 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Full-Grain Italian Leather RFID Bifold Wallet', 'brand' => 'zara', 'price' => 3900, 'stock' => 88, 'img' => 'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Minimalist Waterproof Commuter Laptop Backpack', 'brand' => 'zara', 'price' => 7600, 'stock' => 54, 'img' => 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Titanium Milanese Loop Smartwatch Band', 'brand' => 'apple', 'price' => 6200, 'stock' => 62, 'img' => 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80'],
            ],
            'sports-fitness' => [
                ['name' => 'Nike Metcon 9 Cross-Training Gym Shoes', 'brand' => 'nike', 'price' => 15400, 'stock' => 42, 'img' => 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Pro Non-Slip Eco Natural Rubber Yoga Mat 6mm', 'brand' => 'adidas', 'price' => 4600, 'stock' => 85, 'img' => 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Smart Percussive Deep Tissue Massage Gun', 'brand' => 'philips', 'price' => 12800, 'stock' => 38, 'img' => 'https://images.unsplash.com/photo-1599058917212-d750089bc07e?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Insulated Stainless Steel Hydro Flask 1L', 'brand' => 'nike', 'price' => 3200, 'stock' => 110, 'img' => 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Weighted Jump Rope & Resistance Band Pro Set', 'brand' => 'adidas', 'price' => 2950, 'stock' => 94, 'img' => 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Garmin Forerunner 265 GPS Running Smartwatch', 'brand' => 'samsung', 'price' => 51000, 'stock' => 19, 'img' => 'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=900&q=80'],
                ['name' => 'Cast Iron Powder-Coated Kettlebell 16kg', 'brand' => 'adidas', 'price' => 5800, 'stock' => 45, 'img' => 'https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=900&q=80'],
            ],
        ];

        $inserted = 0;
        $skuCounter = 500;

        foreach ($catalog as $catSlug => $items) {
            $catId = $categories[$catSlug] ?? null;
            if (!$catId) {
                continue;
            }

            foreach ($items as $idx => $p) {
                $slug = Str::slug($p['name']);
                if (DB::table('products')->where('slug', $slug)->exists()) {
                    continue;
                }

                $photoId = $registerPhoto("cat-prod-{$slug}", $p['img']);
                $brandId = $brands[$p['brand']] ?? $defaultBrandId;
                $sku = 'MH-' . str_pad((string) (++$skuCounter), 4, '0', STR_PAD_LEFT);

                $productId = DB::table('products')->insertGetId([
                    'name' => $p['name'],
                    'added_by' => 'admin',
                    'user_id' => $adminUserId,
                    'category_id' => $catId,
                    'brand_id' => $brandId,
                    'photos' => (string) $photoId,
                    'thumbnail_img' => (string) $photoId,
                    'tags' => implode(',', [$p['brand'], $catSlug, 'markethub', 'shop-by-category']),
                    'description' => "<p>Authentic <strong>{$p['name']}</strong> with official warranty and express nationwide delivery.</p>",
                    'unit_price' => $p['price'],
                    'purchase_price' => round($p['price'] * 0.78),
                    'variant_product' => 0,
                    'attributes' => '[]',
                    'choice_options' => '[]',
                    'colors' => '[]',
                    'todays_deal' => $idx === 0 ? 1 : 0,
                    'published' => 1,
                    'approved' => 1,
                    'stock_visibility_state' => 'quantity',
                    'cash_on_delivery' => 1,
                    'featured' => $idx < 2 ? 1 : 0,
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
                    'num_of_sale' => rand(15, 190),
                    'meta_title' => $p['name'],
                    'meta_description' => "Buy {$p['name']} online with fast delivery.",
                    'slug' => $slug,
                    'rating' => round(rand(45, 50) / 10, 1),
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
                        'description' => "<p>Authentic {$p['name']} with fast doorstep delivery.</p>",
                        'lang' => 'en',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }

                if (Schema::hasTable('product_categories')) {
                    DB::table('product_categories')->updateOrInsert(
                        ['product_id' => $productId, 'category_id' => $catId],
                        ['product_id' => $productId, 'category_id' => $catId]
                    );
                }

                $inserted++;
            }
        }

        Cache::flush();
        $this->command?->info("ShopByCategoryProductsSeeder inserted {$inserted} products across all categories.");
    }
}
